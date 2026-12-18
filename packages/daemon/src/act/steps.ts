/**
 * 动作层：把 ActStep 映射到原始 CDP 输入事件。
 *
 * 要点（README 7.4）：
 *  - 点击用真实输入事件（Input.dispatchMouseEvent），不是 element.click() —— 更接近用户、触发正确焦点/悬停。
 *  - 输入用 Input.insertText 优先（兼容 React/Vue 受控组件）。
 *  - 每个动作前校验 ref 是否属于当前快照；过期则尝试唯一重绑；滚动进视口中心再执行。
 *  - 元素查找通过隔离世界里的 expando 下标（见 model/inject.ts），只接受可见且未 disabled 的元素。
 */
import { BrowserError, ErrorCodes, type ActStep, type StepResult } from '@dsh-ai-browser/protocol'
import type { Session, Tab } from '../session.ts'
import { FIND_BY_INDEX_FN, type RefEntry } from '../model/inject.ts'
import { collectPageModel } from '../model/snapshot.ts'
import { frameKey, oopifElementHandle, oopifPagePoint } from '../model/oopif.ts'

export interface StepContext {
  tab: Tab
  session: Session
  step: ActStep
  timeoutMs: number
}

type Resolved = { entry: RefEntry; rebound: boolean; worldId: number; oopif?: PwFrameHandle }

/** OOPIF（跨域 iframe）解析结果：用 Playwright ElementHandle 直接操作（主 CDP 看不到 OOPIF 文档）。 */
export interface PwFrameHandle { frame: any; handle: any }

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

function keyOf(e: { role: string; name: string; extra?: Record<string, any> }): string {
  const href = e.extra?.href ? `|${e.extra.href}` : ''
  return `${e.role}|${e.name}${href}`
}

async function ensureWorld(tab: Tab, frameId: string): Promise<number> {
  const cached = tab.snapshot?.isolatedWorlds.get(frameId)
  if (cached !== undefined) return cached
  const res = (await tab.cdp.send('Page.createIsolatedWorld', { frameId, worldName: 'dsh-aib', grantUniveralAccess: false } as any)) as any
  const id: number = res.executionContextId
  if (tab.snapshot) tab.snapshot.isolatedWorlds.set(frameId, id)
  return id
}

const FIND_DECL = FIND_BY_INDEX_FN.trim().replace(/^\(idx\)\s*=>/, 'function(idx)')
  // FIND_BY_INDEX_FN 是 `(idx) => {...}`，转成可复用的 function 声明。

/** 找 OOPIF 的 Playwright frame（按快照里的 frameKey）。 */
export function oopifFrame(tab: Tab, key?: string): any | undefined {
  if (!key) return undefined
  for (const f of tab.page.frames()) {
    if (f === tab.page.mainFrame()) continue
    if (frameKey(f) === key) return f
  }
  return undefined
}

/** OOPIF ref：返回 Playwright ElementHandle（找不到返回 undefined）。 */
export async function resolveOopifHandle(tab: Tab, entry: RefEntry, gen: number): Promise<PwFrameHandle | undefined> {
  const fr = oopifFrame(tab, entry.frameKey)
  if (!fr) return undefined
  const h = await oopifElementHandle(fr, entry.idx, gen)
  if (!h) return undefined
  return { frame: fr, handle: h }
}

/** 在当前快照里按 ref 找元素；过期时尝试唯一重绑。 */
export async function resolveRef(tab: Tab, ref: string): Promise<Resolved> {
  const snap = tab.snapshot
  if (!snap) throw new BrowserError(ErrorCodes.STALE_REF, '还没有快照；先调用 browser_snapshot 或 browser_open')
  let entry = snap.refs.get(ref)
  if (!entry) {
    throw new BrowserError(ErrorCodes.STALE_REF, `快照 ${snap.sid} 中没有 ${ref}；请重新调用 browser_snapshot`)
  }
  if (entry.frameKey) {
    // OOPIF：用 Playwright handle 校验存在性；过期 → 重绑（同 key 唯一）
    const h = await resolveOopifHandle(tab, entry, snap.gen)
    if (h) return { entry, rebound: false, worldId: -1, oopif: h }
    const fresh = await findUniqueByKey(tab, entry.key, snap.gen)
    if (fresh?.frameKey) {
      const h2 = await resolveOopifHandle(tab, fresh, snap.gen)
      if (h2) return { entry: fresh, rebound: true, worldId: -1, oopif: h2 }
    }
    throw new BrowserError(ErrorCodes.STALE_REF, `${ref} 已不在该跨域 iframe 页面上（页面已重渲染）；请重新调用 browser_snapshot`, { ref })
  }
  let worldId = await ensureWorld(tab, entry.frameId)
  const exists = await objectIdOf(tab, entry, worldId).then(Boolean).catch(() => false)
  if (!exists) {
    // 唯一重绑：用新的代际号重新采集，若新 DOM 里恰好只有一个同 key 元素 → 重绑到它（并打上当前快照的 gen）
    const fresh = await findUniqueByKey(tab, entry.key, snap.gen)
    if (!fresh) {
      throw new BrowserError(ErrorCodes.STALE_REF, `${ref} 已不在页面上（页面已重渲染）；请重新调用 browser_snapshot`, { ref })
    }
    entry = fresh
    worldId = await ensureWorld(tab, entry.frameId)
    return { entry, rebound: true, worldId }
  }
  return { entry, rebound: false, worldId }
}

async function findUniqueByKey(tab: Tab, key: string, gen: number): Promise<RefEntry | undefined> {
  const { elements, isolatedWorlds } = await collectPageModel({ page: tab.page, cdp: tab.cdp, tab: tab.id, sid: '', detail: 'outline' }, { gen })
  const hits = elements.filter((e) => keyOf(e) === key)
  if (hits.length !== 1) return undefined
  const e = hits[0]
  if (tab.snapshot) for (const [fid, wid] of isolatedWorlds) tab.snapshot.isolatedWorlds.set(fid, wid)
  return { ref: '@rebind', idx: e.i, role: e.role, name: e.name, frameId: e.frameId, framePath: e.framePath, key, ...(e.frameKey ? { frameKey: e.frameKey } : {}) }
}

/** 隔离世界里按 idx 取元素，返回 objectId；找不到返回 undefined。 */
async function objectIdOf(tab: Tab, entry: RefEntry, worldId: number, gen?: number): Promise<string | undefined> {
  const g = gen ?? tab.snapshot?.gen ?? 0
  const res = (await tab.cdp.send('Runtime.callFunctionOn', {
    functionDeclaration: FIND_DECL,
    executionContextId: worldId,
    arguments: [{ value: entry.idx }, { value: g }],
    returnByValue: false,
  } as any)) as any
  return res?.result?.objectId
}

export async function getObjectId(tab: Tab, entry: RefEntry, worldId: number): Promise<string> {
  const id = await objectIdOf(tab, entry, worldId)
  if (!id) throw new BrowserError(ErrorCodes.NOT_FOUND, `无法在页面里定位元素（${entry.role} ${entry.name}）；请重新 snapshot`)
  return id
}

/** OOPIF 元素的中心点在主页面坐标系里的位置（用于诊断/坐标动作）。 */
export async function oopifPoint(o: PwFrameHandle): Promise<{ x: number; y: number } | undefined> {
  return oopifPagePoint(o)
}

/** 用 Playwright handle 在 OOPIF 内做真实点击（button: left/right/middle；clickCount 2 = 双击）。 */
async function oopifClickAct(o: PwFrameHandle, opts: { button?: string; clickCount?: number } = {}): Promise<void> {
  const btn = opts.button === 'right' ? 'right' : opts.button === 'middle' ? 'middle' : 'left'
  try { await o.handle.scrollIntoViewIfNeeded({ timeout: 1500 }) } catch { /* ignore */ }
  if (opts.clickCount === 2) await o.handle.dblclick({ button: btn, timeout: 5000 })
  else await o.handle.click({ button: btn, timeout: 5000 })
}

/** 用 Playwright handle 在 OOPIF 内聚焦输入（返回是否 contenteditable）。 */
async function oopifFocusEditable(o: PwFrameHandle): Promise<boolean> {
  return await o.handle.evaluate((el: any) => !!(el.isContentEditable || el.getAttribute('contenteditable') !== null))
}

/**
 * 可操作性诊断：在点的位置上 elementFromPoint 命中的是不是目标本身（或其后代/祖先）。
 * 被别的元素盖住时返回遮挡者信息（用于 OBSCURED 错误与提示）。
 */
export async function hitTest(tab: Tab, x: number, y: number, objectIdInWorld?: string): Promise<{ ok: boolean; top?: string }> {
  try {
    const r = (await tab.cdp.send('Runtime.callFunctionOn', {
      objectId: objectIdInWorld,
      functionDeclaration: `function(x, y){
        const top = document.elementFromPoint(x, y);
        if (!top) return { ok: false, top: '(页面外)' };
        if (top === this || this.contains(top) || top.contains(this)) return { ok: true };
        const d = (el) => { const t = (el.innerText || el.getAttribute('aria-label') || el.id || '').trim().replace(/\s+/g, ' ').slice(0, 30); return el.tagName.toLowerCase() + (t ? ' "' + t + '"' : '') };
        return { ok: false, top: d(top) };
      }`,
      arguments: [{ value: x }, { value: y }],
      returnByValue: true,
    } as any)) as any
    return r?.result?.value ?? { ok: true }
  } catch {
    return { ok: true }
  }
}

/** 滚进视口中心，返回中心坐标与可见/禁用状态。 */
async function scrollIntoViewAndRect(tab: Tab, entry: RefEntry, worldId: number): Promise<{ x: number; y: number; w: number; h: number; disabled: boolean }> {
  const objectId = await getObjectId(tab, entry, worldId)
  await tab.cdp.send('Runtime.callFunctionOn', {
    objectId,
    functionDeclaration: `function(){ const r = this.getBoundingClientRect();
      if (r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth) this.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); }`,
  } as any)
  await sleep(60)
  const res = (await tab.cdp.send('Runtime.callFunctionOn', {
    objectId,
    functionDeclaration: `function(){ const r = this.getBoundingClientRect();
      return { x: r.left + r.width/2, y: r.top + r.height/2, w: r.width, h: r.height, disabled: !!this.disabled, visible: r.width > 0 && r.height > 0 }; }`,
    returnByValue: true,
  } as any)) as any
  const v = res.result?.value
  if (!v?.visible) throw new BrowserError(ErrorCodes.NOT_FOUND, '元素不可见或被隐藏；请重新 snapshot')
  return v
}

async function clickAt(tab: Tab, x: number, y: number, button: 'left' | 'right' | 'middle' = 'left', clickCount = 1): Promise<void> {
  const buttons = button === 'left' ? 1 : button === 'right' ? 2 : 4
  await tab.cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 } as any)
  await tab.cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button, buttons, clickCount } as any)
  await tab.cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button, buttons: 0, clickCount } as any)
}

async function pressKey(tab: Tab, key: string, modifiers = 0): Promise<void> {
  const m = KEY_MAP[key] ?? { key, code: key, keyCode: key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0 }
  await tab.cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: m.key, code: m.code, windowsVirtualKeyCode: m.keyCode, nativeVirtualKeyCode: m.keyCode, text: key === 'Enter' ? '\r' : undefined, modifiers } as any)
  await tab.cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: m.key, code: m.code, windowsVirtualKeyCode: m.keyCode, nativeVirtualKeyCode: m.keyCode, modifiers } as any)
}

const KEY_MAP: Record<string, { key: string; code: string; keyCode: number }> = {
  Enter: { key: 'Enter', code: 'Enter', keyCode: 13 },
  Tab: { key: 'Tab', code: 'Tab', keyCode: 9 },
  Escape: { key: 'Escape', code: 'Escape', keyCode: 27 },
  Backspace: { key: 'Backspace', code: 'Backspace', keyCode: 8 },
  ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 },
  ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', keyCode: 38 },
  ArrowLeft: { key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 },
  ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 },
  PageDown: { key: 'PageDown', code: 'PageDown', keyCode: 34 },
  PageUp: { key: 'PageUp', code: 'PageUp', keyCode: 33 },
  Home: { key: 'Home', code: 'Home', keyCode: 36 },
  End: { key: 'End', code: 'End', keyCode: 35 },
  Delete: { key: 'Delete', code: 'Delete', keyCode: 46 },
}

export async function performStep(ctx: StepContext): Promise<Partial<StepResult>> {
  const { tab, step } = ctx
  switch (step.type) {
    case 'click': {
      const res = await resolveRef(tab, step.ref)
      if (res.oopif) {
        const dis = await res.oopif.handle.evaluate((el: any) => !!el.disabled).catch(() => false)
        if (dis) throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `${step.ref} 处于 disabled 状态，无法点击`)
        await oopifClickAct(res.oopif, { button: step.button ?? 'left' })
        return { rebound: res.rebound }
      }
      const { entry, rebound, worldId } = res
      const r = await scrollIntoViewAndRect(tab, entry, worldId)
      if (r.disabled) throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `${step.ref} 处于 disabled 状态，无法点击`)
      // 可操作性诊断：被遮挡时先再滚一次重试，仍被遮挡则报 OBSCURED
      const oid = await getObjectId(tab, entry, worldId)
      let hit = await hitTest(tab, r.x, r.y, oid)
      if (!hit.ok) {
        await tab.cdp.send('Runtime.callFunctionOn', { objectId: oid, functionDeclaration: 'function(){ this.scrollIntoView({ block: "center", inline: "center", behavior: "instant" }) }' } as any).catch(() => {})
        await sleep(80)
        const r2 = await scrollIntoViewAndRect(tab, entry, worldId)
        hit = await hitTest(tab, r2.x, r2.y, oid)
        if (hit.ok) { await clickAt(tab, r2.x, r2.y, step.button ?? 'left'); return { rebound, retried: true } }
      }
      if (!hit.ok) {
        throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `${step.ref} 被遮挡：点击位置上方是 ${hit.top || '其他元素'}。可用 browser_snapshot(within) 查看遮挡层，或先关闭遮罩/弹层`, { obscured: true, ref: step.ref, top: hit.top })
      }
      await clickAt(tab, r.x, r.y, step.button ?? 'left')
      return { rebound }
    }
    case 'clickAt': {
      const x = Number(step.x), y = Number(step.y)
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new BrowserError(ErrorCodes.BAD_PARAMS, 'clickAt 需要数值坐标 x/y')
      await clickAt(tab, x, y, step.button ?? 'left')
      return {}
    }
    case 'moveTo': {
      const x = Number(step.x), y = Number(step.y)
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new BrowserError(ErrorCodes.BAD_PARAMS, 'moveTo 需要数值坐标 x/y')
      await tab.cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 } as any)
      return {}
    }
    case 'dblclick': {
      const res = await resolveRef(tab, step.ref)
      if (res.oopif) { await oopifClickAct(res.oopif, { clickCount: 2 }); return { rebound: res.rebound } }
      const { entry, rebound, worldId } = res
      const r = await scrollIntoViewAndRect(tab, entry, worldId)
      if (r.disabled) throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `${step.ref} 处于 disabled 状态，无法双击`)
      await clickAt(tab, r.x, r.y, 'left', 1)
      await sleep(40)
      await clickAt(tab, r.x, r.y, 'left', 2)
      return { rebound }
    }
    case 'rightClick': {
      const res = await resolveRef(tab, step.ref)
      if (res.oopif) { await oopifClickAct(res.oopif, { button: 'right' }); return { rebound: res.rebound } }
      const { entry, rebound, worldId } = res
      const r = await scrollIntoViewAndRect(tab, entry, worldId)
      await clickAt(tab, r.x, r.y, 'right')
      return { rebound }
    }
    case 'scrollTo': {
      // 滚动到指定元素 / 页面 y / 文本（scrollIntoView）
      if (step.ref) {
        const sres = await resolveRef(tab, step.ref)
        if (sres.oopif) { try { await sres.oopif.handle.scrollIntoViewIfNeeded({ timeout: 1500 }) } catch { /* ignore */ } return {} }
        const { entry, worldId } = sres
        await scrollIntoViewAndRect(tab, entry, worldId)
        return {}
      }
      if (step.text) {
        const ok = await tab.page.evaluate((t: string) => {
          const all = document.querySelectorAll('p,li,h1,h2,h3,h4,h5,h6,span,a,div,td,th,article,section')
          for (const el of all) {
            const r = (el as HTMLElement).getBoundingClientRect()
            if (r.width > 0 && r.height > 0 && (el as HTMLElement).innerText && (el as HTMLElement).innerText.includes(t)) {
              el.scrollIntoView({ block: 'center', behavior: 'instant' }); return true
            }
          }
          return false
        }, step.text).catch(() => false)
        if (!ok) throw new BrowserError(ErrorCodes.NOT_FOUND, `页面上找不到包含 ${JSON.stringify(step.text)} 的可见元素`)
        return {}
      }
      const y = Number(step.y ?? 0), x = Number(step.x ?? 0)
      await tab.page.evaluate((pos: { x: number; y: number }) => window.scrollTo(pos.x, pos.y), { x, y }).catch(() => {})
      return {}
    }
    case 'drag': {
      // 从 from 拖到 to：鼠标按下→多次 move（带 buttons=1）→松开；可用于滑块/拖放
      const a = await resolveRef(tab, step.from)
      if (a.oopif) {
        const b = await resolveRef(tab, step.to)
        if (!b.oopif || b.oopif.frame !== a.oopif.frame) throw new BrowserError(ErrorCodes.BAD_PARAMS, 'drag 暂不支持跨 iframe/主页面拖拽；同 iframe 内或先用坐标 click/scroll 组合')
        await a.oopif.handle.dragTo(b.oopif.handle, { timeout: 8000, force: true })
        return { rebound: a.rebound || b.rebound }
      }
      const b = await resolveRef(tab, step.to)
      const ra = await scrollIntoViewAndRect(tab, a.entry, a.worldId)
      // to 也滚动进可见区域（滚动后 from 可能偏移，所以再取一次 from 坐标）
      const rb0 = await scrollIntoViewAndRect(tab, b.entry, b.worldId)
      const ra2 = await scrollIntoViewAndRect(tab, a.entry, a.worldId)
      const rb2 = await scrollIntoViewAndRect(tab, b.entry, b.worldId)
      void ra; void rb0; void ra2
      const steps = Math.max(2, Math.min(Number(step.steps ?? 12), 40))
      const sx = ra2.x, sy = ra2.y, ex = rb2.x, ey = rb2.y
      await tab.cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: sx, y: sy, button: 'none', buttons: 0 } as any)
      await tab.cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: sx, y: sy, button: 'left', buttons: 1, clickCount: 1 } as any)
      for (let i = 1; i <= steps; i++) {
        const t = i / steps
        await tab.cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: sx + (ex - sx) * t, y: sy + (ey - sy) * t, button: 'left', buttons: 1 } as any)
        await sleep(12)
      }
      await tab.cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: ex, y: ey, button: 'left', buttons: 0, clickCount: 1 } as any)
      return { rebound: a.rebound || b.rebound }
    }
    case 'fill':
    case 'type': {
      const fres = await resolveRef(tab, step.ref)
      if (fres.oopif) {
        const h = fres.oopif.handle
        const dis = await h.evaluate((el: any) => !!el.disabled).catch(() => false)
        if (dis) throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `${step.ref} 处于 disabled 状态`)
        await oopifClickAct(fres.oopif)
        const editable = await oopifFocusEditable(fres.oopif)
        if (step.type === 'fill') {
          if (editable) {
            await h.evaluate((el: any) => { el.focus(); const sel = getSelection(); if (!sel) return; const r = document.createRange(); r.selectNodeContents(el); sel.removeAllRanges(); sel.addRange(r) }).catch(() => {})
            await h.press('Backspace').catch(() => {})
          } else {
            await h.evaluate((el: any) => { if (typeof el.select === 'function') el.select() }).catch(() => {})
            await h.press(process.platform === 'darwin' ? 'Meta+a' : 'Control+a').catch(() => {})
            await h.press('Backspace').catch(() => {})
          }
        }
        if (step.text) await h.evaluate((el: any, t: string) => { document.execCommand && document.execCommand('insertText', false, t) }, step.text).catch(() => {})
        if (step.type === 'type' && step.submit) await h.press('Enter').catch(() => {})
        return { rebound: fres.rebound }
      }
      const { entry, rebound, worldId } = fres
      const r = await scrollIntoViewAndRect(tab, entry, worldId)
      if (r.disabled) throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `${step.ref} 处于 disabled 状态`)
      await clickAt(tab, r.x, r.y)
      await sleep(30)
      // contenteditable：主世界用选区替换（React/Vue 的富文本常用）；普通 input 走 select()+insertText
      const isEditable = await (async () => {
        const objectId = await getObjectId(tab, entry, worldId)
        const r = (await tab.cdp.send('Runtime.callFunctionOn', {
          objectId,
          functionDeclaration: `function(){ return !!(this.isContentEditable || this.getAttribute && this.getAttribute('contenteditable') !== null); }`,
          returnByValue: true,
        } as any)) as any
        return !!r?.result?.value
      })()
      if (step.type === 'fill') {
        if (isEditable) {
          // contenteditable：全选内容后删除（不依赖 select()）
          const objectId = await getObjectId(tab, entry, worldId)
          await tab.cdp.send('Runtime.callFunctionOn', {
            objectId,
            functionDeclaration: `function(){ this.focus(); const sel = getSelection(); const r = document.createRange(); r.selectNodeContents(this); sel.removeAllRanges(); sel.addRange(r); }`,
          } as any).catch(() => {})
          await pressKey(tab, 'Backspace')
        } else {
          // 聚焦后全选并删除原内容：优先用元素自身的 select()，否则用键盘 Ctrl+A
          const objectId = await getObjectId(tab, entry, worldId)
          const selected = (await tab.cdp.send('Runtime.callFunctionOn', {
            objectId,
            functionDeclaration: `function(){ if (typeof this.select === 'function' && (this.tagName === 'INPUT' || this.tagName === 'TEXTAREA')) { this.select(); return true; } return false; }`,
            returnByValue: true,
          } as any)) as any
          if (!selected?.result?.value) {
            await tab.cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, modifiers: 2 } as any)
            await tab.cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, modifiers: 2 } as any)
          }
          await pressKey(tab, 'Backspace')
        }
      }
      if (step.text) await tab.cdp.send('Input.insertText', { text: step.text } as any)
      if (step.type === 'type' && step.submit) await pressKey(tab, 'Enter')
      return { rebound }
    }
    case 'select': {
      const sres = await resolveRef(tab, step.ref)
      if (sres.oopif) {
        try { await sres.oopif.handle.selectOption(step.value, { timeout: 5000 }) } catch (e: any) {
          throw new BrowserError(ErrorCodes.NOT_FOUND, `无法在该 iframe 的下拉框 ${step.ref} 选择 ${JSON.stringify(step.value)}：${e?.message ?? e}`)
        }
        return { rebound: sres.rebound }
      }
      const { entry, rebound, worldId } = sres
      const objectId = await getObjectId(tab, entry, worldId)
      const res = (await tab.cdp.send('Runtime.callFunctionOn', {
        objectId,
        functionDeclaration: `function(val){
          if (this.tagName === 'SELECT') {
            const opts = [...this.options];
            const opt = opts.find(o => o.value === val) || opts.find(o => (o.label || o.textContent || '').trim() === val);
            if (!opt) return { ok: false, options: opts.slice(0, 20).map(o => o.value) };
            this.value = opt.value;
            this.dispatchEvent(new Event('input', { bubbles: true }));
            this.dispatchEvent(new Event('change', { bubbles: true }));
            return { ok: true, value: this.value };
          }
          return { ok: false, reason: 'not a select' };
        }`,
        arguments: [{ value: step.value }],
        returnByValue: true,
      } as any)) as any
      const v = res.result?.value
      if (!v?.ok) throw new BrowserError(ErrorCodes.NOT_FOUND, `无法在下拉框 ${step.ref} 选择 ${JSON.stringify(step.value)}；${v?.options ? '可选值 ' + JSON.stringify(v.options) : v?.reason ?? ''}`)
      return { rebound }
    }
    case 'check':
    case 'uncheck': {
      const res = await resolveRef(tab, step.ref)
      if (res.oopif) {
        const want = step.type === 'check'
        const cur = await res.oopif.handle.isChecked().catch(() => null)
        if (cur !== want) await res.oopif.handle.click({ timeout: 5000 })
        return { rebound: res.rebound }
      }
      const { entry, rebound, worldId } = res
      const objectId = await getObjectId(tab, entry, worldId)
      const want = step.type === 'check'
      await tab.cdp.send('Runtime.callFunctionOn', {
        objectId,
        functionDeclaration: `function(want){ if (this.checked === want) return; this.click(); }`,
        arguments: [{ value: want }],
        returnByValue: true,
      } as any)
      return { rebound }
    }
    case 'hover': {
      const res = await resolveRef(tab, step.ref)
      if (res.oopif) { try { await res.oopif.handle.hover({ timeout: 4000 }) } catch { /* ignore */ } return { rebound: res.rebound } }
      const { entry, rebound, worldId } = res
      const r = await scrollIntoViewAndRect(tab, entry, worldId)
      await tab.cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x, y: r.y, button: 'none', buttons: 0 } as any)
      return { rebound }
    }
    case 'press': {
      if (step.ref) {
        const res = await resolveRef(tab, step.ref)
        if (res.oopif) { await oopifClickAct(res.oopif); await res.oopif.handle.press(step.key, { timeout: 4000 }).catch(() => {}); return { rebound: res.rebound } }
        const { entry, rebound, worldId } = res
        const r = await scrollIntoViewAndRect(tab, entry, worldId)
        await clickAt(tab, r.x, r.y)
        await pressKey(tab, step.key)
        return { rebound }
      }
      await pressKey(tab, step.key)
      return {}
    }
    case 'scroll': {
      if (step.ref) {
        const sres = await resolveRef(tab, step.ref)
        if (sres.oopif) { try { await sres.oopif.handle.scrollIntoViewIfNeeded({ timeout: 1500 }) } catch { /* ignore */ } return {} }
        const { entry, worldId } = sres
        await scrollIntoViewAndRect(tab, entry, worldId)
        if (!step.dy && !step.dx) return {}
      }
      await tab.cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 640, y: 400, deltaX: step.dx ?? 0, deltaY: step.dy ?? 0 } as any)
      return {}
    }
    case 'upload': {
      const ures = await resolveRef(tab, step.ref)
      if (ures.oopif) {
        try { await ures.oopif.handle.setInputFiles(step.paths, { timeout: 5000 }) } catch (e: any) { throw new BrowserError(ErrorCodes.NOT_FOUND, `无法在该 iframe 的文件输入框设置文件：${e?.message ?? e}`) }
        return { rebound: ures.rebound }
      }
      const { entry, rebound, worldId } = ures
      const objectId = await getObjectId(tab, entry, worldId)
      const desc = (await tab.cdp.send('DOM.describeNode', { objectId } as any)) as any
      const backendNodeId = desc?.node?.backendNodeId
      if (!backendNodeId) throw new BrowserError(ErrorCodes.NOT_FOUND, '无法定位文件输入框')
      await tab.cdp.send('DOM.setFileInputFiles', { files: step.paths, backendNodeId } as any)
      return { rebound }
    }
    case 'back':
    case 'forward':
    case 'reload': {
      if (step.type === 'back') await tab.page.goBack({ waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {})
      else if (step.type === 'forward') await tab.page.goForward({ waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {})
      else await tab.page.reload({ waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {})
      tab.snapshot = undefined
      return {}
    }
    default:
      throw new BrowserError(ErrorCodes.BAD_PARAMS, `未知动作类型：${(step as any).type}`)
  }
}
