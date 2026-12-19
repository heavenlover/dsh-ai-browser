/**
 * 动作层：把 ActStep 映射到原始 CDP 输入事件。
 *
 * 要点（README 7.4）：
 *  - 点击用真实输入事件（Input.dispatchMouseEvent），不是 element.click() —— 更接近用户、触发正确焦点/悬停。
 *  - 输入用 Input.insertText 优先（兼容 React/Vue 受控组件）。
 *  - 每个动作前校验 ref 是否属于当前快照；过期则尝试唯一重绑；滚动进视口中心再执行。
 *  - 元素查找通过隔离世界里的 expando 下标（见 model/inject.ts），只接受可见且未 disabled 的元素。
 */
import { BrowserError, ErrorCodes, type ActStep, type Locator, type StepResult } from '@dsh-ai-browser/protocol'
import type { Session, Tab } from '../session.ts'
import { FIND_BY_INDEX_FN, LOCATE_FN, type RefEntry } from '../model/inject.ts'
import { collectPageModel } from '../model/snapshot.ts'
import { frameKey, oopifElementHandle, oopifPagePoint } from '../model/oopif.ts'

export interface StepContext {
  tab: Tab
  session: Session
  step: ActStep
  timeoutMs: number
}

type Resolved = { entry: RefEntry; rebound: boolean; worldId: number; oopif?: PwFrameHandle }

/** 语义定位器（U23）的解析结果：与 resolveRef 的下半段（scrollIntoViewAndRect / hitTest / click / fill…）共用。 */
export type LocatorTarget =
  | { kind: 'direct'; objectId: string; worldId: number; frameId: string; matched: { role: string; name: string; tag: string } }
  | { kind: 'oopif'; oopif: PwFrameHandle; frameKey: string; matched: { role: string; name: string; tag: string } }

/** 解析后的动作目标：ref 路径给 entry/worldId/oopif；target 路径给 objectId/oopif。 */
export type ActTarget = {
  entry?: RefEntry
  rebound: boolean
  worldId: number
  oopif?: PwFrameHandle
  objectId?: string
  matched?: { role: string; name: string; tag: string; ref?: string }
}

/** 把 Locator 描述成可读文本（用于日志与错误消息）。 */
export function describeLocator(loc: Locator): string {
  const bits: string[] = []
  for (const k of ['role', 'name', 'label', 'text', 'placeholder', 'testid', 'selector'] as const) {
    if ((loc as any)[k] !== undefined && (loc as any)[k] !== '') bits.push(`${k}=${JSON.stringify((loc as any)[k])}`)
  }
  if (loc.nth !== undefined) bits.push(`nth=${loc.nth}`)
  return bits.join(' ') || '(空定位器)'
}

function locatorOf(step: any): Locator | undefined {
  const t = step?.target
  return t && typeof t === 'object' ? (t as Locator) : undefined
}

function refText(step: any): string {
  if (step?.ref) return String(step.ref)
  const loc = locatorOf(step)
  return loc ? `target(${describeLocator(loc)})` : String(step?.key ?? '')
}

/** 当前快照里按对象找 ref（matched.ref 用；只读、不写 expando）：同 role/name 且唯一，且该 ref 仍在页面上。 */
function refOfMatched(tab: Tab, m: { role: string; name: string; tag: string }): string | undefined {
  const snap = tab.snapshot
  if (!snap) return undefined
  const hits = [...snap.refs.values()].filter((e) => e.role === m.role && e.name === m.name)
  return hits.length === 1 ? hits[0].ref : undefined
}

/** 读一个元素的基本信息（主世界，用于 matched / confirmHints）。 */
async function describeObject(tab: Tab, objectId: string): Promise<{ role: string; name: string; tag: string; href?: string; download?: boolean; inPasswordForm?: boolean; disabled?: boolean }> {
  try {
    const r = (await tab.cdp.send('Runtime.callFunctionOn', {
      objectId,
      functionDeclaration: `function(){
        const el = this;
        const tag = String(el.tagName || '').toLowerCase();
        const exp = el.getAttribute && el.getAttribute('role');
        const t = tag === 'input' ? (el.type || 'text').toLowerCase() : '';
        let role = exp ? exp.trim().toLowerCase() : tag === 'a' && el.hasAttribute('href') ? 'link' : tag === 'button' ? 'button' : tag === 'select' ? (el.multiple ? 'listbox' : 'combobox') : tag === 'textarea' ? 'textbox' : tag === 'input' ? (t === 'checkbox' ? 'checkbox' : t === 'radio' ? 'radio' : ['submit','button','reset','image'].includes(t) ? 'button' : 'textbox') : roleGuess(tag);
        const name = (el.getAttribute('aria-label') || (el.labels && el.labels.length ? [...el.labels].map(l => (l.innerText || '').trim()).join(' ') : '') || (el.tagName === 'INPUT' && ['button','submit','reset'].includes(el.type) ? el.value : '') || ((tag === 'a' || tag === 'button') ? ((el.innerText || '').trim().split('\\n')[0]) : '') || el.getAttribute('placeholder') || (el.innerText || '').trim().split('\\n')[0] || '').trim().replace(/\\s+/g, ' ').slice(0, 200);
        const a = el.closest ? el.closest('a') : null;
        const f = el.closest ? el.closest('form') : null;
        return { role, name, tag, href: a ? (a.href || '') : '', download: !!(a && a.hasAttribute('download')) || !!el.hasAttribute('download'), inPasswordForm: !!(f && f.querySelector('input[type=password]')), disabled: !!el.disabled };
      }`,
      returnByValue: true,
    } as any)) as any
    return r?.result?.value ?? { role: '', name: '', tag: '' }
  } catch {
    return { role: '', name: '', tag: '' }
  }
}

/** 主世界里的 role 猜测（describeObject 用）。 */
function roleGuess(tag: string): string {
  if (/^h[1-6]$/.test(tag)) return 'heading'
  if (tag === 'img') return 'image'
  if (tag === 'option') return 'option'
  if (tag === 'summary') return 'button'
  if (tag === 'p') return 'paragraph'
  if (tag === 'li') return 'listitem'
  if (tag === 'table') return 'table'
  if (tag === 'tr') return 'row'
  if (tag === 'td' || tag === 'th') return 'cell'
  if (tag === 'dialog') return 'dialog'
  if (['span', 'strong', 'b', 'em', 'i'].includes(tag)) return 'text'
  return 'generic'
}

const LOCATE_DECL = LOCATE_FN.trim().replace(/^\(loc,\s*gen\)\s*=>/, 'function(loc, gen)')

/** 在单个隔离世界（主 frame 或同进程 iframe）里跑一次 LOCATE_FN。 */
async function locateInWorld(tab: Tab, frameId: string, loc: Locator): Promise<any> {
  const worldId = await ensureWorld(tab, frameId)
  const res = (await tab.cdp.send('Runtime.callFunctionOn', {
    functionDeclaration: LOCATE_DECL,
    executionContextId: worldId,
    arguments: [{ value: loc }, { value: tab.snapshot?.gen ?? -1 }],
    returnByValue: false,
  } as any)) as any
  if (res?.exceptionDetails) return { errors: 'EVAL', message: String(res.exceptionDetails.exception?.description ?? res.exceptionDetails.text ?? '') }
  if (res?.result?.objectId) {
    // LOCATE_FN 返回的是包装对象 { el?: Element, matches?: [...] }，不是元素本身——再取一次 .el 的真实 objectId
    const wrapId = res.result.objectId
    const elId = await (async () => {
      try {
        const r2 = (await tab.cdp.send('Runtime.callFunctionOn', {
          objectId: wrapId,
          functionDeclaration: `function(){ return (this && typeof this === 'object' && !this.nodeType && this.el && this.el.nodeType === 1) ? this.el : null }`,
          returnByValue: false,
        } as any)) as any
        return r2?.result?.objectId as string | undefined
      } catch { return undefined }
    })()
    if (elId) return { el: elId, worldId, frameId }
    // 不是包装对象（兼容旧调用方）：按值读回描述符
    const val = (await tab.cdp.send('Runtime.callFunctionOn', {
      objectId: wrapId,
      functionDeclaration: `function(){ const o = this || {}; return { matches: Array.isArray(o.matches) ? o.matches : [], total: typeof o.total === 'number' ? o.total : undefined, errors: o.errors } }`,
      returnByValue: true,
    } as any).catch(() => null)) as any
    return val?.result?.value ?? { matches: [] }
  }
  if (res?.result?.value && typeof res.result.value === 'object') return res.result.value
  return { matches: [] }
}

/** 把 LOCATE_FN 的 objectId 结果展开成 { objectId, matched }。 */
async function locatedToTarget(tab: Tab, frameId: string, loc: Locator): Promise<{ found: true; target: LocatorTarget } | { found: false; matches: any[]; badSelector?: boolean }> {
  const r = await locateInWorld(tab, frameId, loc)
  if (r.errors === 'BAD_SELECTOR') return { found: false, matches: [], badSelector: true }
  if (r.el) {
    const info = await describeObject(tab, r.el)
    return { found: true, target: { kind: 'direct', objectId: r.el, worldId: r.worldId, frameId, matched: { role: info.role, name: info.name, tag: info.tag } } }
  }
  return { found: false, matches: Array.isArray(r.matches) ? r.matches : [], ...(typeof r.total === 'number' ? { total: r.total } : {}), ...(r.errors ? { errors: r.errors } : {}) }
}

/** 只取数量：按 Locator 匹配个数（不取 objectId）。 */
export async function countLocator(tab: Tab, loc: Locator): Promise<number> {
  if (!loc || typeof loc !== 'object') return 0
  const frameId = (await tab.cdp.send('Page.getFrameTree')).frameTree.frame.id
  const r = await locateInWorld(tab, frameId, loc).catch(() => null)
  if (!r) return 0
  if (r.el) return 1
  if (typeof r.total === 'number') return r.total
  return Array.isArray(r.matches) ? r.matches.length : 0
}

/** OOPIF 里用 Playwright 定位器（getByRole/getByLabel/getByText/getByPlaceholder/getByTestId）。 */
async function locateInOopif(tab: Tab, loc: Locator): Promise<{ found: true; target: LocatorTarget } | { found: false; matches: any[] }> {
  for (const fr of tab.page.frames()) {
    if (fr === tab.page.mainFrame()) continue
    const key = frameKey(fr)
    if (!key) continue
    try {
      const frames: Array<{ ln: any; desc: (m: any) => any }> = []
      if (loc.testid) frames.push({ ln: (fr as any).getByTestId(loc.testid), desc: (m: any) => m })
      if (loc.selector) frames.push({ ln: fr.locator(loc.selector), desc: (m: any) => m })
      if (loc.role) frames.push({ ln: (fr as any).getByRole(loc.role, loc.name ? { name: loc.name } : undefined), desc: (m: any) => m })
      if (loc.label) frames.push({ ln: (fr as any).getByLabel(loc.label), desc: (m: any) => m })
      if (loc.placeholder) frames.push({ ln: (fr as any).getByPlaceholder(loc.placeholder), desc: (m: any) => m })
      if (loc.text) frames.push({ ln: (fr as any).getByText(loc.text), desc: (m: any) => m })
      if (!frames.length) continue
      // 取最具体的那个定位器（第一个给出的），逐个 count
      for (const f of frames) {
        const n = await f.ln.count().catch(() => 0)
        if (!n) continue
        if (n > 1 && (loc.nth === undefined || loc.nth === null)) {
          const arr: any[] = []
          for (let i = 0; i < Math.min(n, 8); i++) {
            const item = f.ln.nth(i)
            const info = await item.evaluate((el: any) => ({ tag: String(el.tagName || '').toLowerCase(), role: el.getAttribute('role') || '', name: (el.getAttribute('aria-label') || el.innerText || el.value || '').trim().slice(0, 100) })).catch(() => ({ tag: '', role: '', name: '' }))
            arr.push({ ...info, frameKey: key })
          }
          return { found: false, matches: arr }
        }
        const item = loc.nth !== undefined && loc.nth !== null ? f.ln.nth(Number(loc.nth)) : f.ln.first()
        const h = await item.elementHandle({ timeout: 1500 }).catch(() => null)
        if (!h) continue
        const info = await h.evaluate((el: any) => ({ tag: String(el.tagName || '').toLowerCase(), role: el.getAttribute('role') || (el.tagName === 'BUTTON' ? 'button' : el.tagName === 'A' ? 'link' : el.tagName === 'INPUT' ? (el.type === 'checkbox' ? 'checkbox' : el.type === 'radio' ? 'radio' : 'textbox') : ''), name: (el.getAttribute('aria-label') || el.innerText || el.value || '').trim().slice(0, 200) })).catch(() => ({ tag: '', role: '', name: '' }))
        return { found: true, target: { kind: 'oopif', oopif: { frame: fr, handle: h }, frameKey: key, matched: info } }
      }
    } catch { /* 这个 frame 上定位器不可用，试下一个 */ }
  }
  return { found: false, matches: [] }
}

/**
 * 语义定位器解析（U23）：在超时内轮询直到唯一命中 / 返回候选（坏。）
 *  - 0 命中 → 轮询重试（等异步渲染）；超时后 NOT_FOUND（带相似候选）
 *  - >1 命中且无 nth → AMBIGUOUS（data.candidates）
 *  - CSS 语法错 → BAD_PARAMS
 */
export async function resolveLocator(tab: Tab, loc: Locator, timeoutMs = 1500): Promise<LocatorTarget> {
  if (!loc || typeof loc !== 'object' || !Object.keys(loc).some((k) => k !== 'nth' && (loc as any)[k] !== undefined && (loc as any)[k] !== '')) {
    throw new BrowserError(ErrorCodes.BAD_PARAMS, 'target 为空：需要 role / name / label / text / placeholder / testid / selector 至少一个')
  }
  const deadline = Date.now() + Math.max(0, Math.min(Number(timeoutMs) || 0, 15000))
  let lastMatches: any[] = []
  let triedOopif = false
  for (;;) {
    const frameId = (await tab.cdp.send('Page.getFrameTree')).frameTree.frame.id
    const main = await locatedToTarget(tab, frameId, loc)
    if (main.found) {
      const m = main.target.matched
      return { ...main.target, matched: { ...m, ref: refOfMatched(tab, m) } } as any
    }
    if (main.badSelector) throw new BrowserError(ErrorCodes.BAD_PARAMS, `target.selector 不是合法的 CSS 选择器：${loc.selector}`)
    if (main.matches.length === 1) {
      // 唯一候选但返回的是描述符（例如 nth 越界）→ 候选列表路径
      lastMatches = main.matches
    } else if (main.matches.length > 1) {
      // 多命中：若没有显式 nth → AMBIGUOUS（不轮询）
      if (loc.nth === undefined || loc.nth === null) {
        throw new BrowserError(ErrorCodes.AMBIGUOUS, `定位器 ${describeLocator(loc)} 命中 ${main.matches.length} 个元素；请加 nth、更精确的 name，或先 browser_snapshot 用 ref`, { candidates: main.matches.slice(0, 5), locator: loc })
      }
      lastMatches = main.matches
    } else if (!triedOopif) {
      triedOopif = true
      const oo = await locateInOopif(tab, loc)
      if (oo.found) return oo.target
      if (oo.matches.length > 1 && (loc.nth === undefined || loc.nth === null)) {
        throw new BrowserError(ErrorCodes.AMBIGUOUS, `定位器 ${describeLocator(loc)} 在跨域 iframe 里命中 ${oo.matches.length} 个元素；请加 nth 或更精确的 name`, { candidates: oo.matches.slice(0, 5), locator: loc })
      }
      if (oo.matches.length) lastMatches = oo.matches
    }
    if (Date.now() >= deadline) break
    await sleep(100)
  }
  // 超时：给相似候选（同 role，或同 selector 以外的）
  if (lastMatches.length === 1) {
    const m = lastMatches[0]
    throw new BrowserError(ErrorCodes.NOT_FOUND, `定位器 ${describeLocator(loc)} 的 nth 越界（只有 1 个候选：${m.role} ${JSON.stringify(m.name)}）`, { candidates: lastMatches, locator: loc })
  }
  let candidates = lastMatches
  if (!candidates.length && loc.role) {
    // 同 role 的可见元素作为相似候选
    const frameId = (await tab.cdp.send('Page.getFrameTree')).frameTree.frame.id
    const r = await locateInWorld(tab, frameId, { role: loc.role } as Locator).catch(() => null)
    if (r && Array.isArray(r.matches)) candidates = r.matches
  }
  throw new BrowserError(ErrorCodes.NOT_FOUND, `找不到元素：${describeLocator(loc)}${candidates.length ? `（相似候选 ${candidates.length} 个，见 data.candidates）` : ''}`, candidates.length ? { candidates: candidates.slice(0, 5), locator: loc } : { locator: loc })
}

/** 解析一步的目标：ref 或 target（二选一）。 */
export async function resolveTarget(tab: Tab, step: any, opts: { timeoutMs?: number } = {}): Promise<ActTarget> {
  const hasRef = typeof step.ref === 'string' && step.ref !== ''
  const loc = locatorOf(step)
  if (hasRef && loc) throw new BrowserError(ErrorCodes.BAD_PARAMS, '同一步不能同时给 ref 和 target：选一个（target 为语义定位器，ref 为当前快照的 @eN）')
  if (!hasRef && !loc) {
    if (step.type === 'press' || step.type === 'scroll' || step.type === 'scrollTo' || step.type === 'clickAt' || step.type === 'moveTo' || step.type === 'back' || step.type === 'forward' || step.type === 'reload') return { rebound: false, worldId: -1 }
    throw new BrowserError(ErrorCodes.BAD_PARAMS, `${step.type} 需要 ref（@eN）或 target（语义定位器）`)
  }
  if (loc) {
    const lt = await resolveLocator(tab, loc, opts.timeoutMs ?? 1500)
    if (lt.kind === 'direct') return { rebound: false, worldId: lt.worldId, objectId: lt.objectId, frameId: lt.frameId, matched: lt.matched } as any
    return { rebound: false, worldId: -1, oopif: lt.oopif, matched: lt.matched } as any
  }
  const res = await resolveRef(tab, step.ref)
  const ref = step.ref
  if (res.oopif) return { entry: res.entry, rebound: res.rebound, worldId: -1, oopif: res.oopif, matched: { role: res.entry.role, name: res.entry.name, tag: '', ref } }
  return { entry: res.entry, rebound: res.rebound, worldId: res.worldId, matched: { role: res.entry.role, name: res.entry.name, tag: '', ref } }
}

/** 从一个已解析的 target 取 objectId（ref 路径按 entry 查；direct 路径直接给）。 */
async function objectIdFor(tab: Tab, t: ActTarget): Promise<string> {
  if (t.objectId) return t.objectId
  if (!t.entry) throw new BrowserError(ErrorCodes.NOT_FOUND, '无法定位元素（既没有 objectId 也没有 ref entry）')
  return getObjectId(tab, t.entry, t.worldId)
}

/** 读一个主世界 objectId 的 visible/checked/value（browser_assert / verify_after 用）。 */
export async function elementStateByObjectId(tab: Tab, objectId: string): Promise<{ visible: boolean; checked?: boolean; value?: string }> {
  const r = (await tab.cdp.send('Runtime.callFunctionOn', {
    objectId,
    functionDeclaration: `function(){ const r = this.getBoundingClientRect(); const cs = getComputedStyle(this);
      const vis = !(cs.display === 'none' || cs.visibility === 'hidden' || r.width <= 0 || r.height <= 0);
      const c = (this.type === 'checkbox' || this.type === 'radio') ? !!this.checked : undefined;
      const v = (this.value !== undefined && this.value !== null && String(this.tagName).match(/INPUT|TEXTAREA|SELECT/)) ? String(this.value) : undefined;
      return { visible: vis, ...(c !== undefined ? { checked: c } : {}), ...(v !== undefined ? { value: v } : {}) }; }`,
    returnByValue: true,
  } as any)) as any
  return r?.result?.value ?? { visible: false }
}

/** 给 confirmHints 用：已解析的 target（direct 路径）→ 元素名/href/下载/在密码表单下。 */
export async function describeTargetForConfirm(tab: Tab, t: any): Promise<{ name?: string; href?: string; download?: boolean; inPasswordForm?: boolean } | undefined> {
  if (!t?.objectId) return undefined
  const d = await describeObject(tab, t.objectId)
  return { name: d.name || t.matched?.name, href: d.href, download: d.download, inPasswordForm: d.inPasswordForm }
}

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
async function scrollIntoViewAndRect(tab: Tab, entryOrObject: RefEntry | string, worldId: number): Promise<{ x: number; y: number; w: number; h: number; disabled: boolean }> {
  const objectId = typeof entryOrObject === 'string' ? entryOrObject : await getObjectId(tab, entryOrObject, worldId)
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

/** 填充一个已聚焦的输入元素（主世界 objectId）：fill 先清空，type 追加；delay_ms 逐字。 */
async function fillObject(tab: Tab, objectId: string, text: string, mode: 'fill' | 'type', delayMs?: number): Promise<void> {
  const isEditable = await (async () => {
    const r = (await tab.cdp.send('Runtime.callFunctionOn', {
      objectId,
      functionDeclaration: `function(){ return !!(this.isContentEditable || (this.getAttribute && this.getAttribute('contenteditable') !== null)); }`,
      returnByValue: true,
    } as any)) as any
    return !!r?.result?.value
  })()
  if (mode === 'fill') {
    if (isEditable) {
      // contenteditable：全选内容后删除（不依赖 select()）
      await tab.cdp.send('Runtime.callFunctionOn', {
        objectId,
        functionDeclaration: `function(){ this.focus(); const sel = getSelection(); const r = document.createRange(); r.selectNodeContents(this); sel.removeAllRanges(); sel.addRange(r); }`,
      } as any).catch(() => {})
      await pressKey(tab, 'Backspace')
    } else {
      // 聚焦后全选并删除原内容：优先用元素自身的 select()，否则用键盘 Ctrl+A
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
  if (mode === 'type' && delayMs && delayMs > 0) {
    // 逐字输入（delay_ms）：每个字符一次 keyDown/char/keyUp，带文本；模拟人工打字（触发 input 事件逐个到达）
    for (const ch of Array.from(text)) {
      await tab.cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: ch, text: ch, unmodifiedText: ch } as any).catch(() => {})
      await tab.cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ch } as any).catch(() => {})
      await sleep(Math.max(1, Math.min(Number(delayMs) || 0, 2000)))
    }
  } else if (text) await tab.cdp.send('Input.insertText', { text } as any)
}

/** 对一个已进视口的主世界元素点击（真实输入事件）；被遮挡时先滚一次重试，仍被遮挡报 BLOCKED_BY_POLICY。 */
async function clickObject(tab: Tab, objectId: string, label: string, button: 'left' | 'right' | 'middle' = 'left'): Promise<{ retried?: boolean }> {
  const r = await scrollIntoViewAndRect(tab, objectId, -1)
  if (r.disabled) throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `${label} 处于 disabled 状态，无法点击`)
  // 可操作性诊断：被遮挡时先再滚一次重试，仍被遮挡则报 OBSCURED
  let hit = await hitTest(tab, r.x, r.y, objectId)
  let retried = false
  if (!hit.ok) {
    await tab.cdp.send('Runtime.callFunctionOn', { objectId, functionDeclaration: 'function(){ this.scrollIntoView({ block: "center", inline: "center", behavior: "instant" }) }' } as any).catch(() => {})
    await sleep(80)
    const r2 = await scrollIntoViewAndRect(tab, objectId, -1)
    hit = await hitTest(tab, r2.x, r2.y, objectId)
    if (hit.ok) { await clickAt(tab, r2.x, r2.y, button); return { retried: true } }
    throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `${label} 被遮挡：点击位置上方是 ${hit.top || '其他元素'}。可用 browser_snapshot(within) 查看遮挡层，或先关闭遮罩/弹层`, { obscured: true, ref: label, top: hit.top })
  }
  await clickAt(tab, r.x, r.y, button)
  return { retried }
}

/** 暴露给 browser_forms（U19）的公共 fill：滚动可见 → 点击聚焦 → fill/type。 */
export async function fillObjectByHandle(tab: Tab, objectId: string, text: string, mode: 'fill' | 'type' = 'fill'): Promise<void> {
  const r = await scrollIntoViewAndRect(tab, objectId, -1)
  if (r.disabled) throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, '元素处于 disabled 状态')
  await clickAt(tab, r.x, r.y)
  await sleep(20)
  await fillObject(tab, objectId, text, mode)
}

/** 对一个 objectId 设置 checkbox/radio（want=true 勾选）。 */
export async function checkObjectByHandle(tab: Tab, objectId: string, want: boolean): Promise<void> {
  await tab.cdp.send('Runtime.callFunctionOn', {
    objectId,
    functionDeclaration: `function(want){ if (this.checked === want) return; this.click(); }`,
    arguments: [{ value: want }],
    returnByValue: true,
  } as any)
}

/** 对一个 objectId 的 <select> 选值（归一化匹配 value / label）；失败抛 NOT_FOUND 并附候选。 */
export async function selectObjectByHandle(tab: Tab, objectId: string, value: string): Promise<string | undefined> {
  const out = (await tab.cdp.send('Runtime.callFunctionOn', {
    objectId,
    functionDeclaration: `function(val){
      const dbgInfo = () => ({ tag: String(this && this.tagName), ty: typeof this, isSel: !!(this && this.options) });
      if (!(this && String(this.tagName).toUpperCase() === 'SELECT')) return Object.assign({ ok: false, reason: 'not a select' }, dbgInfo());
      {
        const norm = (s) => String(s == null ? '' : s).replace(/\\s+/g, ' ').trim().toLowerCase();
        const opts = [...this.options];
        const v = norm(val);
        const want = String(val).trim();
        const opt = opts.find(o => o.value === want)
          || opts.find(o => norm(o.label || o.textContent || '') === v)
          || opts.find(o => norm(o.value) === v)
          || opts.find(o => norm(o.label || o.textContent || '').includes(v));
        if (!opt) return { ok: false, options: opts.slice(0, 30).map(o => ({ value: o.value, label: (o.label || o.textContent || '').trim() })) };
        this.value = opt.value;
        // 触发 React/Vue 受控组件：用原生 setter 赋值后再派发事件（直接 this.value= 在受控组件上会被忽略）
        try {
          const desc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
          if (desc && desc.set) desc.set.call(this, opt.value); else this.value = opt.value;
        } catch (e) { this.value = opt.value; }
        this.dispatchEvent(new Event('input', { bubbles: true }));
        this.dispatchEvent(new Event('change', { bubbles: true }));
        return { ok: true, value: this.value, label: (opt.label || opt.textContent || '').trim() };
      }
    }`,
    arguments: [{ value }],
    returnByValue: true,
  } as any)) as any
  const v = out.result?.value
  if (!v?.ok) {
    throw new BrowserError(ErrorCodes.NOT_FOUND, `无法在下拉框选择 ${JSON.stringify(value)}；${v?.options ? '可选值 ' + JSON.stringify(v.options) : v?.reason ?? ''}（可用 browser_forms({op:"list"}) 看字段选项）`)
  }
  return v.label
}

export async function performStep(ctx: StepContext): Promise<Partial<StepResult>> {
  const { tab, step } = ctx
  const t0 = Date.now()
  // 语义定位器的搜索预算：最多等到该步超时，且不超过 1500ms（页面上根本没有这个元素时不要空等）
  const locateMs = Math.max(0, Math.min(1500, ctx.timeoutMs - (Date.now() - t0)))
  const res = await resolveTarget(tab, step, { timeoutMs: locateMs })
  const matched = res.matched
  const rebound = res.rebound
  const label = res.matched?.ref ?? (res.matched ? `target(${res.matched.role} ${JSON.stringify(res.matched.name)})` : refText(step))
  const withMatched = (r: Partial<StepResult>): Partial<StepResult> => ({ ...r, ...(matched ? { matched } : {}) })
  switch (step.type) {
    case 'click': {
      if (res.oopif) {
        const dis = await res.oopif.handle.evaluate((el: any) => !!el.disabled).catch(() => false)
        if (dis) throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `${label} 处于 disabled 状态，无法点击`)
        await oopifClickAct(res.oopif, { button: step.button ?? 'left' })
        return withMatched({ rebound })
      }
      const oid = await objectIdFor(tab, res)
      const r = await clickObject(tab, oid, label, step.button ?? 'left')
      return withMatched({ rebound, ...(r.retried ? { retried: true } : {}) })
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
      if (res.oopif) { await oopifClickAct(res.oopif, { clickCount: 2 }); return withMatched({ rebound }) }
      const oid = await objectIdFor(tab, res)
      const r = await scrollIntoViewAndRect(tab, oid, -1)
      if (r.disabled) throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `${label} 处于 disabled 状态，无法双击`)
      await clickAt(tab, r.x, r.y, 'left', 1)
      await sleep(40)
      await clickAt(tab, r.x, r.y, 'left', 2)
      return withMatched({ rebound })
    }
    case 'rightClick': {
      if (res.oopif) { await oopifClickAct(res.oopif, { button: 'right' }); return withMatched({ rebound }) }
      const oid = await objectIdFor(tab, res)
      const r = await scrollIntoViewAndRect(tab, oid, -1)
      await clickAt(tab, r.x, r.y, 'right')
      return withMatched({ rebound })
    }
    case 'scrollTo': {
      // 滚动到指定元素 / 页面 y / 文本（scrollIntoView）
      if ((step as any).ref) {
        const sres = await resolveRef(tab, (step as any).ref)
        if (sres.oopif) { try { await sres.oopif.handle.scrollIntoViewIfNeeded({ timeout: 1500 }) } catch { /* ignore */ } return {} }
        await scrollIntoViewAndRect(tab, sres.entry, sres.worldId)
        return {}
      }
      if ((step as any).text) {
        const text = (step as any).text
        const ok = await tab.page.evaluate((t: string) => {
          const all = document.querySelectorAll('p,li,h1,h2,h3,h4,h5,h6,span,a,div,td,th,article,section')
          for (const el of all) {
            const r = (el as HTMLElement).getBoundingClientRect()
            if (r.width > 0 && r.height > 0 && (el as HTMLElement).innerText && (el as HTMLElement).innerText.includes(t)) {
              el.scrollIntoView({ block: 'center', behavior: 'instant' }); return true
            }
          }
          return false
        }, text).catch(() => false)
        if (!ok) throw new BrowserError(ErrorCodes.NOT_FOUND, `页面上找不到包含 ${JSON.stringify(text)} 的可见元素`)
        return {}
      }
      const y = Number((step as any).y ?? 0), x = Number((step as any).x ?? 0)
      await tab.page.evaluate((pos: { x: number; y: number }) => window.scrollTo(pos.x, pos.y), { x, y }).catch(() => {})
      return {}
    }
    case 'drag': {
      // 从 from 拖到 to：鼠标按下→多次 move（带 buttons=1）→松开；可用于滑块/拖放
      const a = await resolveRef(tab, (step as any).from)
      if (a.oopif) {
        const b = await resolveRef(tab, (step as any).to)
        if (!b.oopif || b.oopif.frame !== a.oopif.frame) throw new BrowserError(ErrorCodes.BAD_PARAMS, 'drag 暂不支持跨 iframe/主页面拖拽；同 iframe 内或先用坐标 click/scroll 组合')
        await a.oopif.handle.dragTo(b.oopif.handle, { timeout: 8000, force: true })
        return { rebound: a.rebound || b.rebound }
      }
      const b = await resolveRef(tab, (step as any).to)
      const ra = await scrollIntoViewAndRect(tab, a.entry, a.worldId)
      // to 也滚动进可见区域（滚动后 from 可能偏移，所以再取一次 from 坐标）
      const rb0 = await scrollIntoViewAndRect(tab, b.entry, b.worldId)
      const ra2 = await scrollIntoViewAndRect(tab, a.entry, a.worldId)
      const rb2 = await scrollIntoViewAndRect(tab, b.entry, b.worldId)
      void ra; void rb0; void ra2
      const steps = Math.max(2, Math.min(Number((step as any).steps ?? 12), 40))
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
      const text = String((step as any).text ?? '')
      const delayMs = (step as any).delay_ms
      const submit = (step as any).submit
      if (res.oopif) {
        const h = res.oopif.handle
        const dis = await h.evaluate((el: any) => !!el.disabled).catch(() => false)
        if (dis) throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `${label} 处于 disabled 状态`)
        await oopifClickAct(res.oopif)
        const editable = await oopifFocusEditable(res.oopif)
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
        if (step.type === 'type' && delayMs && delayMs > 0 && text) await h.type(text, { delay: Math.max(1, Math.min(Number(delayMs) || 0, 2000)) }).catch(() => {})
        else if (text) await h.evaluate((el: any, t: string) => { document.execCommand && document.execCommand('insertText', false, t) }, text).catch(() => {})
        if (step.type === 'type' && submit) await h.press('Enter').catch(() => {})
        return withMatched({ rebound })
      }
      const oid = await objectIdFor(tab, res)
      const r = await scrollIntoViewAndRect(tab, oid, -1)
      if (r.disabled) throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `${label} 处于 disabled 状态`)
      await clickAt(tab, r.x, r.y)
      await sleep(30)
      await fillObject(tab, oid, text, step.type === 'fill' ? 'fill' : 'type', delayMs)
      if (step.type === 'type' && submit) await pressKey(tab, 'Enter')
      return withMatched({ rebound })
    }
    case 'select': {
      const value = String((step as any).value ?? '')
      if (res.oopif) {
        try { await res.oopif.handle.selectOption(value, { timeout: 5000 }) } catch (e: any) {
          throw new BrowserError(ErrorCodes.NOT_FOUND, `无法在该 iframe 的下拉框 ${label} 选择 ${JSON.stringify(value)}：${e?.message ?? e}`)
        }
        return withMatched({ rebound })
      }
      const objectId = await objectIdFor(tab, res)
      await selectObjectByHandle(tab, objectId, value)
      return withMatched({ rebound })
    }
    case 'check':
    case 'uncheck': {
      const want = step.type === 'check'
      if (res.oopif) {
        const cur = await res.oopif.handle.isChecked().catch(() => null)
        if (cur !== want) await res.oopif.handle.click({ timeout: 5000 })
        return withMatched({ rebound })
      }
      const objectId = await objectIdFor(tab, res)
      await checkObjectByHandle(tab, objectId, want)
      return withMatched({ rebound })
    }
    case 'hover': {
      if (res.oopif) { try { await res.oopif.handle.hover({ timeout: 4000 }) } catch { /* ignore */ } return withMatched({ rebound }) }
      const oid = await objectIdFor(tab, res)
      const r = await scrollIntoViewAndRect(tab, oid, -1)
      await tab.cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x, y: r.y, button: 'none', buttons: 0 } as any)
      return withMatched({ rebound })
    }
    case 'press': {
      const key = String((step as any).key)
      if ((step as any).ref || (step as any).target) {
        if (res.oopif) { await oopifClickAct(res.oopif); await res.oopif.handle.press(key, { timeout: 4000 }).catch(() => {}); return withMatched({ rebound }) }
        const oid = await objectIdFor(tab, res)
        const r = await scrollIntoViewAndRect(tab, oid, -1)
        await clickAt(tab, r.x, r.y)
        await pressKey(tab, key)
        return withMatched({ rebound })
      }
      await pressKey(tab, key)
      return {}
    }
    case 'scroll': {
      if ((step as any).ref) {
        const sres = await resolveRef(tab, (step as any).ref)
        if (sres.oopif) { try { await sres.oopif.handle.scrollIntoViewIfNeeded({ timeout: 1500 }) } catch { /* ignore */ } return {} }
        await scrollIntoViewAndRect(tab, sres.entry, sres.worldId)
        if (!(step as any).dy && !(step as any).dx) return {}
      }
      await tab.cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 640, y: 400, deltaX: (step as any).dx ?? 0, deltaY: (step as any).dy ?? 0 } as any)
      return {}
    }
    case 'upload': {
      const paths = (step as any).paths
      const ures = await resolveRef(tab, (step as any).ref)
      if (ures.oopif) {
        try { await ures.oopif.handle.setInputFiles(paths, { timeout: 5000 }) } catch (e: any) { throw new BrowserError(ErrorCodes.NOT_FOUND, `无法在该 iframe 的文件输入框设置文件：${e?.message ?? e}`) }
        return { rebound: ures.rebound }
      }
      const objectId = await getObjectId(tab, ures.entry, ures.worldId)
      const desc = (await tab.cdp.send('DOM.describeNode', { objectId } as any)) as any
      const backendNodeId = desc?.node?.backendNodeId
      if (!backendNodeId) throw new BrowserError(ErrorCodes.NOT_FOUND, '无法定位文件输入框')
      await tab.cdp.send('DOM.setFileInputFiles', { files: paths, backendNodeId } as any)
      return { rebound: ures.rebound }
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
