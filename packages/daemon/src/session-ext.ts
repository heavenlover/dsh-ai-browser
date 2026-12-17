/**
 * 页面级辅助方法：read / find / shot / wait / eval / net / events / trace。
 * 通过 SessionManager 的原型挂在 session.ts 上（在 session.ts 模块加载时 import 本文件）。
 */
import { join } from 'node:path'
import { BrowserError, ErrorCodes } from '@dsh-ai-browser/protocol'
import type { TabId } from '@dsh-ai-browser/protocol'

/** 面板导航只允许 http/https（file:/chrome:/javascript: 等一律拒结）。 */
function assertHttpUrl(url: string): void {
  let u: URL
  try { u = new URL(url) } catch { throw new BrowserError(ErrorCodes.BAD_PARAMS, `不是合法的 URL：${url}`) }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `只允许 http/https，拒结 ${u.protocol}`)
}
import { paths, ensureDir } from './util/paths.ts'
import { collectPageModel } from './model/snapshot.ts'
import { FIND_BY_INDEX_FN, type RefEntry } from './model/inject.ts'
import { EXTRACT_ARTICLES_FN, EXTRACT_LINKS_FN, EXTRACT_TABLES_FN, EXTRACT_TEXT_FN, findInElements, formatTables } from './read/extract.ts'

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

function truncateBytes(text: string, budget: number): { text: string; truncated: boolean } {
  const total = Buffer.byteLength(text, 'utf8')
  if (total <= budget) return { text, truncated: false }
  const buf = Buffer.from(text, 'utf8')
  let end = budget
  while (end > 0 && (buf[end] & 0xc0) === 0x80) end--
  return { text: buf.subarray(0, end).toString('utf8'), truncated: true }
}

const SHOT_FIND_DECL = FIND_BY_INDEX_FN.trim().replace(/^\(idx\)\s*=>/, 'function(idx)')

/**
 * 标注截图：在主世界加一个 pointer-events:none 的覆盖层，给当前快照的每个可见元素画一个数字标签（@eN → N）与描边。
 * 返回 restore() 用于移除覆盖层（截图后调用）。不修改页面原有 DOM。
 */
async function annotateSnapshot(tab: any): Promise<() => Promise<void>> {
  const snap = tab.snapshot
  if (!snap) return async () => {}
  // 只在主 frame 内标注（iframe 内元素坐标不同，跳过）
  const mainFrameId = snap.frames?.find((f: any) => f.depth === 0)?.frameId
  const items = [...snap.refs.values()]
    .filter((e: any) => e.rect && e.frameId === mainFrameId && e.rect.w > 0 && e.rect.h > 0)
    .slice(0, 200)
    .map((e: any) => ({ ref: e.ref, x: e.rect.x, y: e.rect.y, w: e.rect.w, h: e.rect.h }))
  try {
    await tab.page.evaluate((items: any[]) => {
      const old = document.getElementById('__aib_ann'); if (old) old.remove()
      const root = document.createElement('div')
      root.id = '__aib_ann'
      root.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647;'
      for (const it of items) {
        const box = document.createElement('div')
        box.style.cssText = `position:absolute;left:${it.x}px;top:${it.y}px;width:${it.w}px;height:${it.h}px;border:2px solid #ff2d55;box-sizing:border-box;border-radius:2px;`
        const tag = document.createElement('span')
        tag.textContent = it.ref.replace('@', '')
        tag.style.cssText = 'position:absolute;left:-2px;top:-16px;background:#ff2d55;color:#fff;font:bold 11px/14px sans-serif;padding:0 3px;border-radius:2px;white-space:nowrap;'
        box.appendChild(tag)
        root.appendChild(box)
      }
      document.documentElement.appendChild(root)
    }, items)
  } catch { /* ignore */ }
  return async () => {
    try { await tab.page.evaluate(() => { const el = document.getElementById('__aib_ann'); if (el) el.remove() }) } catch { /* ignore */ }
  }
}

export function installSessionExt(SessionManager: any): void {
  const proto = SessionManager.prototype

  proto.read = async function (sessionId: string, opts: { mode?: 'text' | 'links' | 'articles' | 'tables'; ref?: string; tab?: TabId; budget?: number }) {
    const s = await this.ensure(sessionId)
    const tab = this.tab(s, opts.tab)
    const mode = opts.mode ?? 'text'
    const frameId = (await tab.cdp.send('Page.getFrameTree')).frameTree.frame.id
    const world = (await tab.cdp.send('Page.createIsolatedWorld', { frameId, worldName: 'dsh-aib-read' })).executionContextId
    let value = ''
    if (mode === 'links') {
      const r = (await tab.cdp.send('Runtime.evaluate', { contextId: world, expression: `(${EXTRACT_LINKS_FN})()`, returnByValue: true } as any)) as any
      const links = r.result?.value ?? []
      value = links.map((l: any) => `- ${l.text} → ${l.href}${l.target === '_blank' ? ' [new]' : ''}`).join('\n')
    } else if (mode === 'articles') {
      const r = (await tab.cdp.send('Runtime.evaluate', { contextId: world, expression: `(${EXTRACT_ARTICLES_FN})()`, returnByValue: true } as any)) as any
      const items = r.result?.value ?? []
      value = items.map((x: any) => (x.tag.startsWith('h') ? `\n## ${x.text}` : x.text)).join('\n').trim()
    } else if (mode === 'tables') {
      const r = (await tab.cdp.send('Runtime.evaluate', { contextId: world, expression: `(${EXTRACT_TABLES_FN})()`, returnByValue: true } as any)) as any
      value = formatTables(r.result?.value ?? [])
    } else if (opts.ref) {
      // ref 模式：只提取该元素（及其子树）的正文（先滚进视口；过期 ref 会报 STALE_REF）
      const steps = await import('./act/steps.ts')
      const { entry, worldId } = await steps.resolveRef(tab, opts.ref)
      const decl = FIND_BY_INDEX_FN.trim().replace(/^\(idx(?:,\s*gen)?\)\s*=>/, 'function(idx, gen)')
      const res = (await tab.cdp.send('Runtime.callFunctionOn', {
        functionDeclaration: decl, executionContextId: worldId,
        arguments: [{ value: entry.idx }, { value: tab.snapshot?.gen ?? 0 }], returnByValue: false,
      } as any)) as any
      const objectId = res?.result?.objectId
      if (!objectId) throw new BrowserError(ErrorCodes.NOT_FOUND, `${opts.ref} 已不在页面上；请重新 snapshot`)
      const txt = (await tab.cdp.send('Runtime.callFunctionOn', {
        objectId,
        functionDeclaration: `function(){ return (this.innerText || this.textContent || '').trim(); }`, returnByValue: true,
      } as any)) as any
      value = String(txt?.result?.value ?? '')
    } else {
      const r = (await tab.cdp.send('Runtime.evaluate', { contextId: world, expression: `(${EXTRACT_TEXT_FN})()`, returnByValue: true } as any)) as any
      value = String(r.result?.value ?? '')
    }
    const { text, truncated } = truncateBytes(value, opts.budget ?? 8000)
    s.toolCalls++
    return { url: tab.page.url(), text, truncated, bytes: Buffer.byteLength(text, 'utf8') }
  }

  proto.find = async function (sessionId: string, opts: { query: string; limit?: number; tab?: TabId }) {
    const s = await this.ensure(sessionId)
    const tab = this.tab(s, opts.tab)
    const snap = tab.snapshot ?? (await this.observe(s, tab, 'full'))
    const { elements } = await collectPageModel({ page: tab.page, cdp: tab.cdp, tab: tab.id, sid: snap.sid, detail: 'full' })
    // 用快照的 refs 表把 idx 映射回 @eN（find 返回的引用与当前 sid 一致）
    const idxToRef = new Map<number, string>()
    for (const [ref, entry] of snap.refs) idxToRef.set(entry.idx, ref)
    const withRefs = elements.map((e, k) => ({ ...e, ref: idxToRef.get(e.i) ?? `@e${e.i + 1}` }))
    const matches = findInElements(withRefs as any, opts.query, opts.limit ?? 10)
    s.toolCalls++
    return { query: opts.query, matches, sid: snap.sid }
  }

  proto.shot = async function (sessionId: string, opts: { ref?: string; fullPage?: boolean; tab?: TabId; annotate?: boolean }) {
    const s = await this.ensure(sessionId)
    const tab = this.tab(s, opts.tab)
    const dir = paths().shots
    ensureDir(dir)
    const out = join(dir, `shot-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`)
    // 标注模式：在隔离世界给当前快照的可见元素画左上角数字标签（纯视觉叠加，不改页面 DOM）
    let restore: (() => Promise<void>) | undefined
    if (opts.annotate) {
      restore = await annotateSnapshot(tab)
    }
    try {
      return await takeShot(tab, out, opts, s)
    } finally {
      if (restore) await restore().catch(() => {})
    }
  }

  async function takeShot(tab: any, out: string, opts: { ref?: string; fullPage?: boolean; annotate?: boolean }, s: any): Promise<{ path: string; width: number; height: number }> {
    if (opts.ref) {
      const steps = await import('./act/steps.ts')
      const { entry, worldId } = await steps.resolveRef(tab, opts.ref)
      const res = (await tab.cdp.send('Runtime.callFunctionOn', {
        functionDeclaration: SHOT_FIND_DECL,
        executionContextId: worldId,
        arguments: [{ value: entry.idx }, { value: tab.snapshot?.gen ?? 0 }],
        returnByValue: false,
      } as any)) as any
      const objectId = res.result?.objectId
      const rect = (await tab.cdp.send('Runtime.callFunctionOn', {
        objectId,
        functionDeclaration: `function(){ const r = this.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height }; }`,
        returnByValue: true,
      } as any)) as any
      const clip = rect.result?.value
      if (!clip?.width) throw new BrowserError(ErrorCodes.NOT_FOUND, `${opts.ref} 不可见，无法截图`)
      await tab.page.screenshot({ path: out, clip } as any)
      s.toolCalls++
      return { path: out, width: Math.round(clip.width), height: Math.round(clip.height) }
    }
    await tab.page.screenshot({ path: out, fullPage: !!opts.fullPage } as any)
    const vp = (tab.page as any).viewportSize?.() ?? { width: 0, height: 0 }
    s.toolCalls++
    return { path: out, width: vp.width, height: vp.height }
  }

  proto.wait = async function (sessionId: string, opts: { for: 'load' | 'idle' | 'text' | 'ref' | 'gone' | 'network'; text?: string; ref?: string; timeoutMs?: number; tab?: TabId }) {
    const s = await this.ensure(sessionId)
    const tab = this.tab(s, opts.tab)
    const t0 = Date.now()
    const deadline = t0 + (opts.timeoutMs ?? 10000)
    while (Date.now() < deadline) {
      if (opts.for === 'load') {
        const ready = await tab.page.evaluate(() => document.readyState).catch(() => 'loading')
        if (ready === 'complete') return { ok: true, elapsedMs: Date.now() - t0 }
      } else if (opts.for === 'idle') {
        await sleep(300)
        return { ok: true, elapsedMs: Date.now() - t0 }
      } else if (opts.for === 'network') {
        const ok = await (this as any).waitNetworkIdle(tab, 300, Math.max(200, deadline - Date.now()))
        return { ok, elapsedMs: Date.now() - t0 }
      } else if (opts.for === 'text') {
        const has = await tab.page.evaluate((t: string) => (document.body?.innerText ?? '').includes(t), opts.text ?? '').catch(() => false)
        if (has) return { ok: true, elapsedMs: Date.now() - t0 }
      } else if (opts.for === 'ref' || opts.for === 'gone') {
        await this.observe(s, tab, 'outline')
        const exists = !!tab.snapshot?.refs.get(opts.ref ?? '')
        if (opts.for === 'ref' ? exists : !exists) return { ok: true, elapsedMs: Date.now() - t0 }
      }
      await sleep(150)
    }
    return { ok: false, elapsedMs: Date.now() - t0 }
  }

  proto.evalPage = async function (sessionId: string, opts: { code: string; ref?: string; tab?: TabId; approved?: boolean }) {
    const s = await this.ensure(sessionId)
    const tab = this.tab(s, opts.tab)
    // eval 是“页面内执行 JS”的逃生口：与其他敏感动作一样过确认闸门（rule=eval）
    if (!opts.approved) {
      const { checkSensitive } = await import('./policy.ts')
      const hit = checkSensitive({ type: 'eval', code: opts.code })
      if (hit) {
        const r = await (this as any).requestConfirm(s, hit, 0, { type: 'eval', code: opts.code })
        if (!r.approved) {
          tab.journal.push('action', `confirm denied: eval ${String(opts.code).slice(0, 40)}`)
          return { status: 'needs_confirmation', confirm: r.confirm ?? { requestId: '', stepIndex: 0, type: 'eval', summary: hit.summary, rule: hit.rule, remembered: r.auto } }
        }
        tab.journal.push('action', 'confirm approved: eval')
      }
    }
    const res = (await tab.cdp.send('Runtime.evaluate', { expression: opts.code, returnByValue: true, userGesture: true, awaitPromise: true } as any)) as any
    if (res.exceptionDetails) {
      throw new BrowserError(ErrorCodes.INTERNAL, `页面脚本异常：${res.exceptionDetails.exception?.description ?? res.exceptionDetails.text}`)
    }
    let v = res.result?.value
    if (typeof v === 'string' && v.length > 4000) v = v.slice(0, 4000) + '…(截断)'
    s.toolCalls++
    return { value: v }
  }

  proto.net = async function (sessionId: string, opts: { op?: 'list' | 'block' | 'unblock' | 'clear'; pattern?: string; tab?: TabId; limit?: number }) {
    const s = await this.ensure(sessionId)
    const tab = this.tab(s, opts.tab)
    const op = opts.op ?? 'list'
    if (op === 'block' || op === 'unblock' || op === 'clear') {
      if ((op === 'block' || op === 'unblock') && !opts.pattern) throw new BrowserError(ErrorCodes.BAD_PARAMS, '需要 pattern（URL 子串）')
      const { setBlockPattern } = await import('./journal.ts')
      await setBlockPattern(tab.cdp, tab.net, op, opts.pattern)
      s.toolCalls++
      return { text: `拦截规则：${tab.net.blocked.length ? tab.net.blocked.join(', ') : '（无）'}` }
    }
    s.toolCalls++
    const { formatNet } = await import('./journal.ts')
    return { text: formatNet(tab.net, opts.limit ?? 30) }
  }

  proto.events = async function (sessionId: string, opts: { since?: number; limit?: number; tab?: TabId; kinds?: string[] }) {
    const s = await this.ensure(sessionId)
    const tab = this.tab(s, opts.tab)
    const since = opts.since ?? 0
    const { items, total } = tab.journal.since(since, opts.limit ?? 20, opts.kinds)
    const cursor = items.length ? items[items.length - 1].seq : Math.max(since, tab.journal.cursor)
    s.toolCalls++
    const lines = items.map((e: any) => `#${e.seq} [${e.kind}] ${e.text}`)
    if (total > items.length) lines.push(`… 还有 ${total - items.length} 条，用 since=${cursor} 继续`)
    return { text: lines.join('\n') || '（没有新事件）', cursor }
  }

  proto.trace = async function (sessionId: string) {
    const { traceInfo } = await import('./trace.ts')
    return traceInfo(sessionId)
  }

  // ---------- 面板用：screencast 控制 / 时间线 / 聚合状态 ----------

  proto.screencastStart = async function (sessionId: string, tabId?: string) {
    const s = await this.ensure(sessionId)
    const tab = this.tab(s, tabId)
    // 幂等：已开就不重开、不涨 refCount（旧实现每次轮询都 acquire，导致 refCount 泄漏、永不停止）
    await tab.screencastCtl.ensureStarted()
    return tab
  }

  proto.screencastStop = async function (sessionId: string, tabId?: string) {
    const s = await this.ensure(sessionId)
    const tab = this.tab(s, tabId)
    tab.screencast.refCount = 0
    await tab.screencastCtl.release()
    return tab
  }

  proto.screencastFrame = function (sessionId: string, tabId?: string) {
    const s = this.sessions.get(sessionId)
    if (!s) return { frame: null, absent: true }
    let tab
    try { tab = this.tab(s, tabId) } catch { return { frame: null, absent: true } }
    if (tab.screencast) tab.screencast.lastPollAt = Date.now()
    const f = tab.screencast.frame
    return f ? { frame: f, active: tab.screencast.active, seq: tab.screencast.seq, lastError: tab.screencast.lastError } : { frame: null, active: tab.screencast.active, seq: tab.screencast.seq, lastError: tab.screencast.lastError }
  }

  proto.timeline = function (sessionId: string, since = 0, limit = 50) {
    const s = this.sessions.get(sessionId)
    if (!s) return { items: [], cursor: since }
    const items: any[] = []
    for (const t of s.tabs) {
      for (const e of t.journal.entries) {
        if (e.seq > since && (e.kind === 'action' || e.kind === 'navigate' || e.kind === 'dialog' || e.kind === 'download' || e.kind === 'exception' || e.kind === 'console' || e.kind === 'human')) {
          items.push({ seq: e.seq, ts: e.ts, kind: e.kind, text: e.text, tab: t.id })
        }
      }
    }
    items.sort((a, b) => a.seq - b.seq)
    const cut = items.slice(-limit)
    const cursor = cut.length ? cut[cut.length - 1].seq : since
    return { items: cut, cursor }
  }

  proto.panelState = function (sessionId: string) {
    // 面板拿不到 DSH 会话 id 时：不传就回退到“最近活跃的会话”
    if (!sessionId) {
      let best: any
      for (const x of this.sessions.values()) if (!best || x.lastUsedAt > best.lastUsedAt) best = x
      if (!best) return { exists: false }
      sessionId = best.sessionId
    }
    const s = this.sessions.get(sessionId)
    if (!s) return { exists: false }
    const active = s.activeTab
    let viewport: { width: number; height: number } = { width: 1280, height: 800 }
    try {
      const vp = (active?.page as any)?.viewportSize?.()
      if (vp && vp.width > 0 && vp.height > 0) viewport = { width: vp.width, height: vp.height }
    } catch { /* ignore */ }
    const tabs = s.tabs.map((t: any) => ({
      id: t.id, url: t.page.url(), title: (t.page as any)._lastTitle ?? '', active: t === s.activeTab,
      screencast: { active: t.screencast.active, seq: t.screencast.seq, ts: t.screencast.frame?.ts, width: t.screencast.frame?.width, height: t.screencast.frame?.height, lastError: t.screencast.lastError },
    }))
    const timeline = this.timeline(sessionId, 0, 30).items
    const pendingConfirms = [...s.pendingConfirms.values()].map((c: any) => ({ requestId: c.requestId, summary: c.summary, rule: c.rule, stepIndex: c.stepIndex, createdAt: c.createdAt }))
    let status = 'idle'
    if (s.paused) status = s.handoff ? 'handoff' : 'paused'
    else if (pendingConfirms.length) status = 'confirm'
    else if (!tabs.length) status = 'no-tabs'
    return {
      exists: true,
      sessionId,
      paused: s.paused,
      toolCalls: s.toolCalls,
      humanActions: s.humanActions ?? 0,
      activeTab: s.activeTab?.id,
      tabs,
      viewport,
      screencast: active ? { active: active.screencast.active, seq: active.screencast.seq, lastError: active.screencast.lastError, ts: active.screencast.frame?.ts } : { active: false, seq: 0 },
      status,
      handoff: s.handoff ? { requestId: s.handoff.requestId, reason: s.handoff.reason, note: s.handoff.note, createdAt: s.handoff.createdAt, deadlineAt: s.handoff.deadlineAt } : null,
      pendingConfirms,
      policy: s.policy,
      timeline,
      lastClosedAt: (s as any).lastClosedAt,
      kernelRestarts: this.kernelRestarts ?? 0,
      lastKernelDrop: this.lastKernelDrop ?? null,
    }
  }

  // ---------- 人类接管输入（不拦暂停、不走确认闸门、不计 toolCalls） ----------

  /** 把面板转发的原始输入事件转成 CDP 输入事件（真实鼠标/键盘/滚轮/文本）。 */
  proto.input = async function (sessionId: string, opts: { tab?: TabId; events?: any[] }) {
    const s = await this.ensure(sessionId)
    const tab = this.tab(s, opts.tab)
    const MODS = { alt: 1, ctrl: 2, meta: 4, shift: 8 }
    const mask = (m: any) => (Array.isArray(m) ? m : []).reduce((a: number, k: string) => a | (MODS[k as keyof typeof MODS] ?? 0), 0)
    const BTN = { none: 0, left: 1, middle: 2, right: 3, back: 4, forward: 5 } as Record<string, number>
    const events = Array.isArray(opts.events) ? opts.events.slice(0, 200) : []
    let handled = 0
    for (const ev of events) {
      if (!ev || typeof ev !== 'object') continue
      if (ev.type === 'mouse') {
        const x = Math.max(0, Number(ev.x) || 0), y = Math.max(0, Number(ev.y) || 0)
        const button = String(ev.button ?? 'left')
        const buttons = Number(ev.buttons ?? 0)
        await tab.cdp.send('Input.dispatchMouseEvent' as any, {
          type: ev.action === 'move' ? 'mouseMoved' : ev.action === 'up' ? 'mouseReleased' : ev.action === 'wheel' ? 'mouseWheel' : 'mousePressed',
          x, y, button, buttons, clickCount: Number(ev.clickCount ?? 1), modifiers: mask(ev.modifiers),
          ...(ev.action === 'wheel' ? { deltaX: Number(ev.dx ?? 0), deltaY: Number(ev.dy ?? 0) } : {}),
        } as any)
        handled++
      } else if (ev.type === 'key') {
        const down = ev.action !== 'up'
        const keyCode = String(ev.key ?? '')
        const code = String(ev.code ?? '')
        const vk = Number(ev.windowsVirtualKeyCode ?? ev.vk ?? 0) || keyToVk(keyCode)
        await tab.cdp.send('Input.dispatchKeyEvent' as any, {
          type: down ? 'keyDown' : 'keyUp', key: keyCode, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk,
          text: down && ev.text ? String(ev.text) : undefined, unmodifiedText: down && ev.text ? String(ev.text) : undefined,
          modifiers: mask(ev.modifiers), autoRepeat: !!ev.repeat, location: 0, isKeypad: false,
        } as any)
        handled++
      } else if (ev.type === 'text') {
        const text = String(ev.text ?? '')
        if (text) { await tab.cdp.send('Input.insertText' as any, { text } as any); handled++ }
      }
    }
    s.humanActions = (s.humanActions ?? 0) + handled
    if (handled) tab.journal.push('human', summarizeHumanInput(events))
    this.pushEvent?.({ event: 'page.human', params: { sessionId, tab: tab.id, count: handled, ts: Date.now() } })
    return { ok: true, handled }
  }

  // ---------- 导航（人类从面板地址栏/按钮操作，暂停时也允许） ----------

  proto.nav = async function (sessionId: string, opts: { tab?: TabId; op: 'goto' | 'back' | 'forward' | 'reload'; url?: string }) {
    const s = await this.ensure(sessionId)
    const tab = this.tab(s, opts.tab)
    const before = tab.page.url()
    if (opts.op === 'goto') {
      const url = normalizePanelUrl(String(opts.url ?? ''))
      assertHttpUrl(url)
      await tab.page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 })
    } else if (opts.op === 'back') await tab.page.goBack({ waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => null)
    else if (opts.op === 'forward') await tab.page.goForward({ waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => null)
    else await tab.page.reload({ waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => null)
    const after = tab.page.url()
    tab.journal.push('human', `human: 导航 ${before} → ${after}`)
    s.humanActions = (s.humanActions ?? 0) + 1
    tab.snapshot = undefined
    return { ok: true, url: after, title: await tab.page.title().catch(() => '') }
  }

  // ---------- 用户接管（browser_handoff）：暂停并等用户点「继续」 ----------

  proto.handoff = async function (sessionId: string, opts: { reason?: string; note?: string; timeoutMs?: number }) {
    const s = await this.ensure(sessionId)
    const reason = String(opts.reason ?? '需要你接管浏览器').slice(0, 300)
    const note = String(opts.note ?? '').slice(0, 1000)
    // 已有挂起的接管：先结束旧的（以超时方式），再挂新的
    if (s.handoff) this.settleHandoff(s, { resumed: false, timedOut: true })
    const requestId = Math.random().toString(36).slice(2, 10)
    const timeoutMs = Math.max(500, Math.min(Number(opts.timeoutMs ?? 300000) || 300000, 3600000))
    s.paused = true
    this.pushEvent?.({ event: 'session.state', params: { sessionId, paused: true } })
    const result: { resumed: boolean; note?: string; elapsedMs: number; timedOut?: boolean } = await new Promise((resolve) => {
      const h: Handoff = {
        requestId, reason, note, createdAt: Date.now(), deadlineAt: Date.now() + timeoutMs,
        resolve,
      }
      h.timer = setTimeout(() => { this.settleHandoff(s, { resumed: false, timedOut: true }) }, timeoutMs)
      s.handoff = h
      this.pushEvent?.({ event: 'session.handoff', params: { sessionId, requestId, reason, note, deadlineAt: h.deadlineAt } })
    })
    s.paused = false
    if (result.resumed) s.resumeNote = { note: result.note ?? '', elapsedMs: result.elapsedMs, ts: Date.now() }
    this.pushEvent?.({ event: 'session.state', params: { sessionId, paused: false } })
    if (result.note) return { ...result, note: result.note }
    return result
  }

  proto.consumeResumeNote = function (sessionId: string) {
    const s = this.sessions.get(sessionId)
    const n = s?.resumeNote
    if (s) s.resumeNote = undefined
    return n ?? null
  }

  /** 下载列表（browser_downloads / 面板）。最近的在前。 */
  proto.downloads = function (sessionId: string, limit = 30) {
    const s = this.sessions.get(sessionId)
    if (!s) return { items: [], total: 0 }
    const items = [...(s.downloads ?? [])].slice(-limit).reverse()
    return { items, total: s.downloads?.length ?? 0 }
  }

  /** 所有活跃会话摘要（面板多会话切换器）。 */
  proto.sessionsList = function () {
    const out: any[] = []
    for (const s of this.sessions.values()) {
      let url = '', title = ''
      try { url = s.activeTab?.page.url() ?? '' ; title = (s.activeTab?.page as any)?._lastTitle ?? '' } catch { /* ignore */ }
      out.push({
        sessionId: s.sessionId, paused: s.paused, tabs: s.tabs.length, activeTab: s.activeTab?.id, url, title,
        toolCalls: s.toolCalls, humanActions: s.humanActions ?? 0, lastUsedAt: s.lastUsedAt, createdAt: s.createdAt,
        handoff: s.handoff ? { reason: s.handoff.reason } : null, pendingConfirms: s.pendingConfirms.size,
      })
    }
    out.sort((a, b) => b.lastUsedAt - a.lastUsedAt)
    return { sessions: out, kernelRestarts: this.kernelRestarts ?? 0, active: this.sessions.size }
  }
}

function summarizeHumanInput(events: any[]): string {
  const kinds = new Map<string, number>()
  let chars = 0
  for (const ev of events) {
    if (!ev || typeof ev !== 'object') continue
    if (ev.type === 'text') chars += String(ev.text ?? '').length
    else if (ev.type === 'key') { if (ev.action !== 'up') kinds.set('key', (kinds.get('key') ?? 0) + 1) }
    else if (ev.type === 'mouse') { if (ev.action === 'wheel') kinds.set('wheel', (kinds.get('wheel') ?? 0) + 1); else if (ev.action === 'down' || ev.action === 'up') kinds.set('mouse', (kinds.get('mouse') ?? 0) + 1) }
  }
  const parts: string[] = []
  if (kinds.get('mouse')) parts.push(`点击/拖动×${kinds.get('mouse')}`)
  if (kinds.get('wheel')) parts.push(`滚轮×${kinds.get('wheel')}`)
  if (kinds.get('key')) parts.push(`按键×${kinds.get('key')}`)
  if (chars) parts.push(`输入 ${chars} 字符`)
  return `human: ${parts.join('，') || '输入'}（不记录明文）`
}

/** 面板地址栏输入：无协议时补 https://（localhost/IP 补 http://）；只允许 http/https。 */
function normalizePanelUrl(raw: string): string {
  let u = raw.trim()
  if (!u) throw new BrowserError(ErrorCodes.BAD_PARAMS, 'URL 为空')
  if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) {
    const isLocal = /^(localhost|127\.0\.0\.1|\[::1\]|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(u)
    u = (isLocal ? 'http://' : 'https://') + u
  }
  return u
}

/** 键盘修饰键 windowsVirtualKeyCode 兜底（CDP 需要它才能触发快捷键）。 */
function keyToVk(key: string): number {
  if (key.length === 1) {
    const c = key.toUpperCase().charCodeAt(0)
    if (c >= 48 && c <= 90) return c
  }
  const map: Record<string, number> = {
    Enter: 13, Tab: 9, Escape: 27, Backspace: 8, Delete: 46, ' ': 32, Space: 32,
    ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Home: 36, End: 35, PageUp: 33, PageDown: 34,
    Shift: 16, Control: 17, Alt: 18, Meta: 91,
    F1: 112, F2: 113, F3: 114, F4: 115, F5: 116, F6: 117, F7: 118, F8: 119, F9: 120, F10: 121, F11: 122, F12: 123,
  }
  return map[key] ?? 0
}
