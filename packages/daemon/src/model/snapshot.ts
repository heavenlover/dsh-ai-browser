/**
 * PageModel：快照采集、ref 分配、状态头。
 *
 * 数据来源（全部原始 CDP）：
 *  1. Page.getFrameTree：拿到全部 frame（same-process iframe，OOPIF 见 frame.ts 的 Target 挂载）。
 *  2. Runtime.evaluate（隔离世界）执行 INJECT_FN：文档顺序 + open shadow root 深遍历，给出
 *     角色/名称/几何/可见性/href/input 状态/选项/label；主导元素不够时由 AX 树兜底补全。
 *  3. 结果融合成 RawElement 列表 → 分配 @eN ref → 渲染成紧凑文本。
 *
 * 隔离世界：通过 Page.createIsolatedWorld 拿到一个专属 worldId，主世界看不到任何痕迹。
 * expando（el.__aib）只在隔离世界可见；动作层按 (frameId, worldName, idx) 找回元素。
 */
import { createHash } from 'node:crypto'
import type { Detail, Snapshot } from '@dsh-ai-browser/protocol'
import { BrowserError, ErrorCodes } from '@dsh-ai-browser/protocol'
import { INJECT_FN, type RawElement, type RefEntry } from './inject.ts'
import type { PwCdp, PwPage } from '../kernel/kernel.ts'
import { collectOopifElements, frameKey, framePathOf } from './oopif.ts'

export const WORLD_NAME = 'dsh-aib'
export const DEFAULT_BUDGET = 8192

export interface FrameInfo {
  frameId: string
  url: string
  name?: string
  parentId?: string
  depth: number
}

export interface SnapshotState {
  sid: string
  tab: string
  url: string
  title: string
  detail: Detail
  createdAt: number
  /** ref → 元素位置 */
  refs: Map<string, RefEntry>
  /** 元素键 → ref（唯一重绑用） */
  byKey: Map<string, RefEntry[]>
  /** 快照代际号：元素 expando __aibg 的值；重渲染后新元素不具备该值 → 旧 ref 失效 */
  gen: number
  /** 本次使用的隔离世界 id（async，动作时按需重新创建同名世界） */
  isolatedWorlds: Map<string, number>
  frames: FrameInfo[]
  /** 渲染好的完整文本（已按 budget 截断） */
  text: string
  truncated: boolean
  cursor?: string
  elementCount: number
  bytes: number
  /** 本次渲染被折叠掉的条目数（大列表）。 */
  folded?: number
  status: string
  /** 渲染前的完整行（不含预算截断）：delta 模式对比用。 */
  lines?: string[]
  /** delta 模式对比结果（有值说明本次是 delta 输出）。 */
  delta?: { kind: 'full' | 'unchanged' | 'delta'; changes?: Array<{ op: 'add' | 'remove' | 'replace'; line: string; old?: string }>; removed?: string[]; added?: string[] }
}

export interface CollectContext {
  page: PwPage
  cdp: PwCdp
  tab: string
  sid: string
  detail: Detail
  within?: string
  previous?: SnapshotState
}

let sidCounter = 0
let genCounter = 0
/** 新的快照代际号（单调递增）。 */
export function nextGen(): number { return ++genCounter }
function nextSid(): string {
  sidCounter = (sidCounter + 1) % 1e6
  return `s${Date.now().toString(36)}${sidCounter.toString(36)}`
}

/** 获取 frame 树（扁平化）。 */
export async function getFrames(cdp: PwCdp): Promise<FrameInfo[]> {
  const { frameTree } = (await cdp.send('Page.getFrameTree')) as any
  const out: FrameInfo[] = []
  const walk = (node: any, depth: number, parentId?: string) => {
    const f = node.frame
    out.push({ frameId: f.id, url: f.url || '', name: f.name || undefined, parentId, depth })
    for (const child of node.childFrames ?? []) walk(child, depth + 1, f.id)
  }
  walk(frameTree, 0)
  return out
}

/** 在 frame 中确保隔离世界存在并执行 INJECT_FN。返回描述符列表（空数组表示该 frame 不可注入）。 */
export async function collectFrameElements(cdp: PwCdp, frameId: string, gen = 0, stamp = true): Promise<{ elements: RawElement[]; worldId: number } | undefined> {
  let worldId: number
  try {
    const res = (await cdp.send('Page.createIsolatedWorld', {
      frameId,
      worldName: WORLD_NAME,
      grantUniveralAccess: false,
    } as any)) as any
    worldId = res.executionContextId
  } catch {
    return undefined
  }
  try {
    const res = (await cdp.send('Runtime.evaluate', {
      expression: `(${INJECT_FN})(${gen}, ${stamp !== false})`,
      contextId: worldId,
      returnByValue: true,
      awaitPromise: false,
    } as any)) as any
    if (res.exceptionDetails) return { elements: [], worldId }
    const value = res.result?.value
    return { elements: Array.isArray(value) ? (value as RawElement[]) : [], worldId }
  } catch {
    return { elements: [], worldId }
  }
}

/** 清理 expando（可选；同一隔离世界复用 expando，不清也不会泄漏到主世界）。 */
export async function cleanupFrame(cdp: PwCdp, frameId: string): Promise<void> {
  try {
    const { executionContextId } = (await cdp.send('Page.createIsolatedWorld', { frameId, worldName: WORLD_NAME } as any)) as any
    await cdp.send('Runtime.evaluate', {
      expression: 'document.querySelectorAll("*").forEach(el => { if (el.__aib !== undefined) delete el.__aib })',
      contextId: executionContextId,
    } as any)
  } catch {
    /* ignore */
  }
}

/** 按 UTF-8 字节预算截断（按行边界对齐），返回 text、bytes 与截断标记。 */
function truncateAtBoundary(text: string, budget: number): { text: string; truncated: boolean; bytes: number } {
  const total = Buffer.byteLength(text, 'utf8')
  if (total <= budget) return { text, truncated: false, bytes: total }
  const buf = Buffer.from(text, 'utf8')
  let end = Math.max(1, Math.min(budget, buf.length))
  const nl = buf.lastIndexOf(0x0a, end)
  if (nl > end >> 1) end = nl
  // 退到 UTF-8 字符边界（续字节形如 10xxxxxx）
  while (end > 0 && (buf[end] & 0xc0) === 0x80) end--
  const out = buf.subarray(0, end).toString('utf8')
  return { text: out, truncated: true, bytes: Buffer.byteLength(out, 'utf8') }
}

function frameLabel(f: FrameInfo): string {
  return f.name ? `[iframe name=${JSON.stringify(f.name)}]` : `[iframe ${f.depth} 层]`
}

/** 渲染一个元素的紧凑一行。 */
export function renderElement(e: RawElement, ref: string, headingLevel?: number): string {
  const parts: string[] = [ref, e.role]
  if (headingLevel) parts[1] = `heading${headingLevel}`
  const name = e.name ? JSON.stringify(e.name) : '""'
  parts.push(name)
  const ex = e.extra || {}
  if (ex.href) parts.push(`→ ${shortHref(ex.href)}`)
  if (ex.inputType && e.role === 'textbox' && ex.inputType !== 'text') parts.push(`(${ex.inputType})`)
  if (e.role === 'textbox' || e.role === 'searchbox' || e.role === 'combobox' && e.tag !== 'SELECT') {
    if (ex.placeholder) parts.push(`placeholder=${JSON.stringify(ex.placeholder)}`)
    if (ex.value !== undefined && ex.value !== '') parts.push(`value=${JSON.stringify(String(ex.value).slice(0, 40))}`)
  }
  if (ex.required) parts.push('required')
  if (ex.disabled) parts.push('disabled')
  if (ex.readonly) parts.push('readonly')
  if (ex.checked !== undefined) parts.push(ex.checked ? 'checked' : 'unchecked')
  if (ex.expanded) parts.push(`expanded=${ex.expanded}`)
  if (ex.selected) parts.push(`selected=${ex.selected}`)
  if (ex.target === '_blank') parts.push('[new]')
  if (ex.options) parts.push(`options=[${ex.options.map((o: any) => JSON.stringify(o.label)).join(', ').slice(0, 200)}]`)
  return parts.join(' ')
}

function shortHref(href: string): string {
  if (href.startsWith('http://') || href.startsWith('https://')) {
    try {
      const u = new URL(href)
      const path = u.pathname + u.search + u.hash
      return (u.hostname + (path === '/' ? '' : path)).slice(0, 100)
    } catch {
      /* fallthrough */
    }
  }
  return href.slice(0, 100)
}

/** 分配 ref、渲染文本。input: 按 frame 归并后的元素列表（已带 frameId/framePath）。 */
export interface ModelElement extends RawElement {
  frameId: string
  framePath: string
  /** OOPIF（跨域 iframe）的本地 frame key；同进程 iframe 为 undefined。 */
  frameKey?: string
}

export function buildModel(
  elements: ModelElement[],
  opts: { detail: Detail; within?: string; budget: number; previous?: SnapshotState; cursor?: string },
): { refs: Map<string, RefEntry>; byKey: Map<string, RefEntry[]>; list: RefEntry[]; text: string; truncated: boolean; elementCount: number; bytes: number; cursor?: string; folded: number } {
  const refs = new Map<string, RefEntry>()
  const byKey = new Map<string, RefEntry[]>()
  const list: RefEntry[] = []
  let n = 0
  for (const e of elements) {
    const interactive = e.interactive || isInteractiveRole(e.role)
    const keepForOutline =
      interactive ||
      e.role === 'heading' ||
      e.landmark ||
      e.role === 'dialog' ||
      e.role === 'alertdialog'
    const keepForFull = keepForOutline || e.isText
    const keep = opts.detail === 'outline' ? keepForOutline : keepForFull
    if (!keep) continue
    // 文本块至少要有字
    if (e.isText && !e.interactive && !(e.text && e.text.trim())) continue
    n++
    const ref = `@e${n}`
    const key = elementKey(e)
    const entry: RefEntry = { ref, idx: e.i, role: e.role, name: e.name, frameId: e.frameId, framePath: e.framePath, key, rect: e.rect, ...(e.frameKey ? { frameKey: e.frameKey } : {}) }
    refs.set(ref, entry)
    list.push(entry)
    const arr = byKey.get(key) ?? []
    arr.push(entry)
    byKey.set(key, arr)
  }

  // within 过滤：只看某个 ref 的**真实子树**（靠注入脚本记录的 owner=最近进入模型的祖先下标沿链回追）。
  // 找不到祖先信息（老数据）时退化为“同 frame 内 idx 区间”。
  let visible = list
  if (opts.within) {
    const w = refs.get(opts.within)
    if (!w) throw new BrowserError(ErrorCodes.STALE_REF, `当前快照里没有 ${opts.within}；请先调用 browser_snapshot 重新观察`)
    const ownerOf = new Map<number, number | undefined>()
    for (const e of elements) if (e.frameId === w.frameId && (e.frameKey ?? '') === (w.frameKey ?? '')) ownerOf.set(e.i, e.owner)
    const inSubtree = (idx: number): boolean => {
      let cur = ownerOf.get(idx)
      const seen = new Set<number>()
      while (cur !== undefined && cur >= 0 && !seen.has(cur)) {
        if (cur === w.idx) return true
        seen.add(cur)
        cur = ownerOf.get(cur)
      }
      return false
    }
    const hasOwnerInfo = ownerOf.size > 0 && [...ownerOf.values()].some((v) => v !== undefined)
    if (hasOwnerInfo) {
      visible = list.filter((r) => r.frameId === w.frameId && (r.frameKey ?? '') === (w.frameKey ?? '') && (r.idx === w.idx || inSubtree(r.idx)))
    } else {
      visible = list.filter((r) => r.frameId === w.frameId && (r.frameKey ?? '') === (w.frameKey ?? '') && r.idx >= w.idx && r.idx <= w.idx + 60)
    }
  }

  // 渲染为逐行文本（与 visible 一一对应，便于 cursor 续读）
  const byKey2 = new Map<string, ModelElement>()
  for (const e of elements) byKey2.set(`${e.frameId}\u0000${e.frameKey ?? ''}\u0000${e.i}`, e)
  // 大列表折叠：同一 frame 内连续同角色（link/listitem/option/row/menuitem）超过 FOLD_KEEP+5 条时，
  // 只保留前 FOLD_KEEP 条 + “… 折叠 N 条同类”一行 + 最后一条。折叠只影响渲染，ref 仍完整（折叠掉的也能直接引用）。
  const FOLD_KEEP = 20
  const FOLD_ROLES = new Set(['link', 'listitem', 'option', 'row', 'menuitem'])
  let folded = 0
  const lines: string[] = []
  const lineOf = (x: RefEntry) => ' ' + renderEntry(x, byKey2.get(`${x.frameId}\u0000${x.frameKey ?? ''}\u0000${x.idx}`), opts.detail)
  let vi = 0
  while (vi < visible.length) {
    const r = visible[vi]
    let vj = vi + 1
    if (FOLD_ROLES.has(r.role)) {
      while (vj < visible.length && visible[vj].frameId === r.frameId && visible[vj].role === r.role) vj++
    }
    const runLen = vj - vi
    if (runLen > FOLD_KEEP + 5) {
      for (let k = vi; k < vi + FOLD_KEEP; k++) lines.push(lineOf(visible[k]))
      const hidden = runLen - FOLD_KEEP - 1
      folded += hidden
      lines.push(` …（折叠 ${hidden} 条同类「${r.role}」；最后一条 ${visible[vj - 1].ref}）`)
      lines.push(lineOf(visible[vj - 1]))
    } else {
      for (let k = vi; k < vj; k++) lines.push(lineOf(visible[k]))
    }
    vi = vj
  }

  // cursor 分页：cursor = 抽行偏移（base64），从该行开始按预算继续输出
  let startLine = 0
  if (opts.cursor) {
    const n = Number(Buffer.from(opts.cursor, 'base64').toString('utf8'))
    if (Number.isFinite(n) && n >= 0) startLine = Math.min(n, lines.length)
  }
  const restLines = lines.slice(startLine)

  // delta 模式（browser_snapshot delta=true）：对比上一次快照的行，只输出变化（add / remove / replace）。
  // 取空：上一次不同 detail / 页面换了 URL / 无上一次 → 退回全量。
  let delta: { kind: 'full' | 'unchanged' | 'delta'; changes?: Array<{ op: 'add' | 'remove' | 'replace'; line: string }>; removed?: string[]; added?: string[] } | undefined
  const deltaWanted = (opts as any).delta === true
  const prevLines: string[] | undefined = (opts.previous as any)?.lines
  if (deltaWanted && opts.previous && Array.isArray(prevLines) && opts.previous.url === (opts as any).__url && opts.previous.detail === opts.detail && !opts.within && !opts.cursor && startLine === 0) {
    const prevArr = prevLines
    const curArr = lines
    // 简单前缀/后缀对齐：中间不同的块记为 remove（旧）/ add（新）
    let pfx = 0
    while (pfx < prevArr.length && pfx < curArr.length && prevArr[pfx] === curArr[pfx]) pfx++
    let sfx = 0
    while (sfx < prevArr.length - pfx && sfx < curArr.length - pfx && prevArr[prevArr.length - 1 - sfx] === curArr[curArr.length - 1 - sfx]) sfx++
    const removed = prevArr.slice(pfx, prevArr.length - sfx)
    const added = curArr.slice(pfx, curArr.length - sfx)
    if (!removed.length && !added.length) {
      delta = { kind: 'unchanged' }
    } else {
      const changes: Array<{ op: 'add' | 'remove' | 'replace'; line: string }> = []
      const n = Math.max(removed.length, added.length)
      for (let i = 0; i < n; i++) {
        if (i < removed.length && i < added.length && removed[i] !== added[i]) changes.push({ op: 'replace', line: added[i], old: removed[i] } as any)
        else if (i < removed.length) changes.push({ op: 'remove', line: removed[i], old: removed[i] } as any)
        else changes.push({ op: 'add', line: added[i], old: '' } as any)
      }
      delta = { kind: 'delta', changes, removed, added }
    }
  }

  const full = restLines.join('\n')
  const { text, truncated, bytes } = delta && delta.kind !== 'full'
    ? renderDeltaText(delta, lines, opts.budget)
    : truncateAtBoundary(full, opts.budget)
  let cursor: string | undefined
  if (truncated && !(delta && delta.kind !== 'full')) {
    // 截断发生在第 k 行之后：找到 text 中最后一个换行的行下标
    const kept = text.split('\n').length
    cursor = Buffer.from(String(startLine + kept), 'utf8').toString('base64')
  }
  return { refs, byKey, list, text, truncated, bytes, cursor, startLine, totalLines: lines.length, elementCount: visible.length, folded, lines, delta } as any
}

/** delta 模式的文本渲染：unchanged → 一行提示；delta → 变化列表（带 @eN 引用的完整行）。 */
function renderDeltaText(delta: any, allLines: string[], budget: number): { text: string; truncated: boolean; bytes: number } {
  if (delta.kind === 'unchanged') {
    const t = '（与上次快照相同，无变化）'
    return { text: t, truncated: false, bytes: Buffer.byteLength(t, 'utf8') }
  }
  const out: string[] = [`（delta：仅列出与上次快照的差异；共 ${allLines.length} 行，当前完整快照可用 browser_snapshot 重新获取）`]
  for (const c of delta.changes as Array<{ op: string; line: string }>) {
    if (c.op === 'add') out.push(`+ ${c.line}`)
    else if (c.op === 'remove') out.push(`- ${c.line}`)
    else out.push(`~ ${c.line}`)
  }
  const full = out.join('\n')
  const r = truncateAtBoundary(full, budget)
  return { text: r.text, truncated: r.truncated, bytes: r.bytes }
}

function renderEntry(r: RefEntry, e: ModelElement | undefined, detail: Detail): string {
  if (!e) return `${r.ref} ${r.role} ${JSON.stringify(r.name)}`
  const line = renderElement(e, r.ref, e.headingLevel)
  if (detail !== 'outline' && e.isText && e.text) {
    const t = e.text.replace(/\s+/g, ' ').trim().slice(0, 300)
    return `${line} ｜ ${t}`
  }
  return line
}

function isInteractiveRole(role: string): boolean {
  return [
    'button', 'link', 'textbox', 'searchbox', 'combobox', 'listbox', 'option', 'checkbox', 'radio', 'switch',
    'slider', 'spinbutton', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'tab', 'treeitem', 'gridcell',
    'dialog', 'alertdialog', 'summary',
  ].includes(role)
}

function elementKey(e: { role: string; name: string; extra?: Record<string, any> }): string {
  const href = e.extra?.href ? `|${e.extra.href}` : ''
  return `${e.role}|${e.name}${href}`
}

/** 状态头（L0）。 */
export async function buildStatusLine(page: PwPage, extra: { paused?: boolean; tabs?: number } = {}): Promise<string> {
  let url = ''
  let title = ''
  try {
    url = page.url()
    title = await page.title()
  } catch {
    /* ignore */
  }
  let scroll = ''
  try {
    scroll = await page.evaluate('[Math.round(scrollY), Math.round(document.documentElement.scrollHeight)]').then((v: any) => `${v[0]}/${v[1]}`)
  } catch {
    /* ignore */
  }
  let vp = ''
  try {
    vp = await page.evaluate('[innerWidth, innerHeight]').then((v: any) => `${v[0]}×${v[1]}`)
  } catch {
    /* ignore */
  }
  let focus = ''
  try {
    focus = await page.evaluate(() => {
      const el = document.activeElement
      if (!el || el === document.body || el === document.documentElement) return ''
      const name = (el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.getAttribute('name') || (el as HTMLElement).innerText || el.id || '').trim().replace(/s+/g, ' ').slice(0, 40)
      return `${el.tagName.toLowerCase()}${name ? ' ' + JSON.stringify(name) : ''}`
    }).then((v: any) => String(v ?? ''))
  } catch { /* ignore */ }
  let ready = ''
  try {
    ready = await page.evaluate(() => document.readyState).then((v: any) => String(v ?? ''))
  } catch { /* ignore */ }
  const bits = [url, title ? JSON.stringify(title) : '', `视口 ${vp}`, `滚动 ${scroll}`]
  if (focus) bits.push(`焦点 ${focus}`)
  if (ready && ready !== 'complete') bits.push(`加载中(${ready})`)
  if (extra.tabs !== undefined) bits.push(`标签 ${extra.tabs}`)
  if (extra.paused) bits.push('已暂停')
  // 轻量启发式：页面看起来需要人类（验证码/滑块/人机验证/密码框）→ 提示 AI 考虑 browser_handoff
  try {
    const hint = await page.evaluate(detectHumanHint).then((v: any) => String(v ?? '')).catch(() => '')
    if (hint) bits.push(`needs_human:${hint}（可 browser_handoff 请用户接管）`)
  } catch { /* ignore */ }
  return bits.filter(Boolean).join(' · ')
}

/** 在页面主世界里运行：检测“需要人类”的轻量信号（只看可见/存在的元素与少量文案）。 */
function detectHumanHint(): string {
  try {
    const has = (sel: string) => !!document.querySelector(sel)
    if (document.querySelector('input[type="password"]:not([disabled])')) return '密码框'
    for (const f of Array.from(document.querySelectorAll('iframe'))) {
      const s = (f.getAttribute('src') || '') + ' ' + (f.getAttribute('title') || '')
      if (/captcha|recaptcha|hcaptcha|turnstile|challenge|验证/i.test(s)) return '验证组件'
    }
    if (has('input[autocomplete="one-time-code"], input[name*="otp" i], input[name*="captcha" i], input[name*="verify" i], input[name*="vcode" i], input[id*="captcha" i]')) return '验证码输入框'
    if (has('[class*="captcha" i], [id*="captcha" i], [class*="verify-slider" i], [class*="geetest" i], [class*="nc_wrapper" i], [class*="slide-verify" i]')) return '验证码/滑块'
    if (has('[class*="turnstile" i], [class*="cf-challenge" i], [class*="challenge-form" i]')) return '人机验证'
    const t = (document.body && document.body.innerText ? document.body.innerText : '').slice(0, 20000)
    if (/(人机验证|安全验证|滑块验证|请完成验证|输入验证码|短信验证码|扫码登录|二维码已过期|拖动滑块|Verify you are human|Complete the CAPTCHA|I'm not a robot|安全验证|验证你的身份)/i.test(t)) return '验证提示文案'
  } catch { /* ignore */ }
  return ''
}

function frameDepth(f: any): number {
  try { let d = 0, cur = f; const main = f.page().mainFrame(); while (cur && cur !== main) { d++; cur = cur.parentFrame() } return d } catch { return 1 }
}

/** 采集整个页面的模型（所有 frame）。 */
export async function collectPageModel(
  ctx: CollectContext,
  opts: { maxFrames?: number; gen?: number; stamp?: boolean } = {},
): Promise<{ elements: ModelElement[]; frames: FrameInfo[]; isolatedWorlds: Map<string, number> }> {
  const frames = await getFrames(ctx.cdp)
  const elements: ModelElement[] = []
  const isolatedWorlds = new Map<string, number>()
  const main = frames.find((f) => f.depth === 0) ?? frames[0]
  const mainOrigin = (() => { try { return new URL(main?.url || '').origin } catch { return '' } })()
  // 新版 Chromium / headless-shell 的 Page.getFrameTree 会直接列出 OOPIF（跨进程 iframe）。
  // 这类 frame 虽然能用主 CDP 的隔离世界采集，但 Input.dispatchMouseEvent 用的是主页面坐标系，
  // 拿 frame 内坐标去点会点偏。所以跨域子 frame 统一交给 Playwright Frame 句柄路径（oopif.ts）。
  const isCrossOriginFrame = (u: string): boolean => {
    try { const o = new URL(u).origin; return !!mainOrigin && !!o && o !== mainOrigin } catch { return false }
  }
  for (const f of frames.slice(0, opts.maxFrames ?? 20)) {
    if (f.url.startsWith('about:') && f.depth > 0) continue
    if (f.depth > 0 && isCrossOriginFrame(f.url)) continue
    const res = await collectFrameElements(ctx.cdp, f.frameId, opts.gen ?? 0, opts.stamp !== false)
    if (!res) continue
    isolatedWorlds.set(f.frameId, res.worldId)
    const framePath = f.frameId === main?.frameId ? '' : f.frameId
    for (const el of res.elements) {
      elements.push({ ...el, frameId: f.frameId, framePath })
    }
  }
  // 跨域 iframe（OOPIF）：主 CDP 的 frameTree 看不到它们，用 Playwright frame 句柄采集。
  // 判定：page.frames() 里名字/url 与已采集 frameTree 条目不匹配的（且不是主 frame）视为 OOPIF。
  try {
    const treeKeys = new Set(frames.map((fr) => (fr.url || '') + '|' + (fr.name ?? '') + '|' + fr.depth))
    const seen = new Set<string>()
    for (const f of ctx.page.frames()) {
      if (f === ctx.page.mainFrame()) continue
      const url = String(f.url() || '')
      if (url.startsWith('about:blank')) continue
      const name = String(f.name() || '')
      if (!isCrossOriginFrame(url) && treeKeys.has(url + '|' + name + '|' + frameDepth(f))) continue // 已在主 CDP 采集（同进程 iframe）
      const key = frameKey(f)
      if (seen.has(key)) continue
      const els = await collectOopifElements(f, opts.gen ?? 0, opts.stamp !== false)
      if (!els.length) continue
      seen.add(key)
      const fpath = framePathOf(f)
      for (const el of els) {
        elements.push({ ...el, frameId: `oo:${key}`, framePath: `[iframe ${fpath}]`, frameKey: key })
      }
    }
  } catch { /* OOPIF 采集失败不影响主流程 */ }
  return { elements, frames, isolatedWorlds }
}

/** buildModel 的选项（delta 模式另外带 previous / __url）。 */
function buildOptsWithDelta(ctx: any, detail: Detail): any {
  const o: any = { detail, within: ctx.within, budget: ctx.budget ?? DEFAULT_BUDGET, previous: ctx.previous, cursor: ctx.cursor }
  if (ctx.delta === true && ctx.previous) {
    let curUrl = ''
    try { curUrl = ctx.page.url() } catch { /* ignore */ }
    o.delta = true; o.__url = curUrl
  }
  return o
}

/** 完整快照流程：采集 → 分配 ref → 渲染 → 返回 SnapshotState。 */
export async function takeSnapshot(
  ctx: Omit<CollectContext, 'sid' | 'detail'> & { detail?: Detail; within?: string; budget?: number; cursor?: string },
): Promise<SnapshotState> {
  const detail = ctx.detail ?? 'outline'
  const sid = nextSid()
  const gen = ctx.cursor ? (ctx.previous?.gen ?? nextGen()) : nextGen()
  const { elements, frames, isolatedWorlds } = await collectPageModel({ ...ctx, sid, detail }, { gen })
  const built = buildModel(elements, buildOptsWithDelta(ctx, detail))
  let url = ''
  try {
    url = ctx.page.url()
  } catch { /* ignore */ }
  let title = ''
  try {
    title = await ctx.page.title()
  } catch { /* ignore */ }
  const status = await buildStatusLine(ctx.page)
  return {
    gen,
    sid,
    tab: ctx.tab,
    url,
    title,
    detail,
    createdAt: Date.now(),
    refs: built.refs,
    byKey: built.byKey,
    isolatedWorlds,
    frames,
    text: built.text,
    truncated: built.truncated,
    cursor: (built as any).cursor,
    elementCount: built.elementCount,
    bytes: built.bytes,
    folded: (built as any).folded,
    status,
    lines: (built as any).lines,
    delta: (built as any).delta,
  }
}

/** 把 SnapshotState 转成协议里的 Snapshot（供工具输出）。 */
export function toProtocolSnapshot(s: SnapshotState): Snapshot {
  return {
    sid: s.sid,
    tab: s.tab,
    url: s.url,
    title: s.title,
    status: s.status,
    text: s.text,
    truncated: s.truncated,
    cursor: s.cursor,
    elementCount: s.elementCount,
    bytes: s.bytes,
    folded: s.folded,
    untrusted: true,
  }
}

export function hashKey(s: string): string {
  return createHash('sha1').update(s).digest('hex').slice(0, 12)
}

/** 返回 SnapshotState + 本次采集到的元素（供 diff 使用，避免重复采集）。 */
export async function takeSnapshotWithElements(
  ctx: Omit<CollectContext, 'sid' | 'detail'> & { detail?: Detail; within?: string; budget?: number; cursor?: string },
): Promise<{ snap: SnapshotState; elements: ModelElement[] }> {
  const detail = ctx.detail ?? 'outline'
  const sid = nextSid()
  const gen = ctx.cursor ? (ctx.previous?.gen ?? nextGen()) : nextGen()
  const { elements, frames, isolatedWorlds } = await collectPageModel({ ...ctx, sid, detail }, { gen })
  const built = buildModel(elements, buildOptsWithDelta(ctx, detail))
  let url = ''
  try { url = ctx.page.url() } catch { /* ignore */ }
  let title = ''
  try { title = await ctx.page.title() } catch { /* ignore */ }
  const status = await buildStatusLine(ctx.page)
  const snap: SnapshotState = {
    gen,
    sid, tab: ctx.tab, url, title, detail, createdAt: Date.now(),
    refs: built.refs, byKey: built.byKey, isolatedWorlds, frames,
    text: built.text, truncated: built.truncated, cursor: (built as any).cursor, elementCount: built.elementCount,
    bytes: built.bytes ?? Buffer.byteLength(built.text, 'utf8'), folded: (built as any).folded, status,
    lines: (built as any).lines, delta: (built as any).delta,
  }
  return { snap, elements }
}
