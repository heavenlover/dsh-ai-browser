/**
 * 页面级辅助方法：read / find / shot / wait / eval / net / events / trace。
 * 通过 SessionManager 的原型挂在 session.ts 上（在 session.ts 模块加载时 import 本文件）。
 */
import { join } from 'node:path'
import { existsSync as existsSyncImpl, unlinkSync as unlinkSyncImpl } from 'node:fs'
import { BrowserError, ErrorCodes } from '@dsh-ai-browser/protocol'
import type { TabId } from '@dsh-ai-browser/protocol'
import type { Handoff } from './session.ts'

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
  const mainFrameId = snap.frames?.find((f: any) => f.depth === 0)?.frameId
  const mainItems = [...snap.refs.values()]
    .filter((e: any) => e.rect && e.frameId === mainFrameId && e.rect.w > 0 && e.rect.h > 0)
    .slice(0, 200)
    .map((e: any) => ({ ref: e.ref, x: e.rect.x, y: e.rect.y, w: e.rect.w, h: e.rect.h }))
  // OOPIF 元素：在各自 frame 内部画（本地坐标），用 Playwright frame 句柄
  const oopifByKey = new Map<string, Array<{ ref: string; x: number; y: number; w: number; h: number }>>()
  for (const e of snap.refs.values() as any) {
    if (!e.frameKey || !e.rect || !(e.rect.w > 0)) continue
    const arr = oopifByKey.get(e.frameKey) ?? []
    arr.push({ ref: e.ref, x: e.rect.x, y: e.rect.y, w: e.rect.w, h: e.rect.h })
    oopifByKey.set(e.frameKey, arr)
  }
  const drawIn = async (evalFn: any, items: any[]) => {
    await evalFn((items: any[]) => {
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
  }
  try { if (mainItems.length) await drawIn(tab.page.evaluate.bind(tab.page), mainItems) } catch { /* ignore */ }
  const cleaned: Array<() => Promise<void>> = []
  try {
    const { frameKey } = await import('./model/oopif.ts')
    for (const f of tab.page.frames()) {
      if (f === tab.page.mainFrame()) continue
      const items = oopifByKey.get(frameKey(f))
      if (!items?.length) continue
      await drawIn(f.evaluate.bind(f), items).catch(() => {})
      cleaned.push(async () => { try { await f.evaluate(() => { const el = document.getElementById('__aib_ann'); if (el) el.remove() }) } catch { /* ignore */ } })
    }
  } catch { /* ignore */ }
  return async () => {
    try { await tab.page.evaluate(() => { const el = document.getElementById('__aib_ann'); if (el) el.remove() }) } catch { /* ignore */ }
    for (const c of cleaned) await c().catch(() => {})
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
    // find 是只读查询：不要用快照 gen 重新给当前 DOM 打标（那会让过期 ref 重新“有效”）
    const { elements } = await collectPageModel({ page: tab.page, cdp: tab.cdp, tab: tab.id, sid: snap.sid, detail: 'full' }, { stamp: false })
    // 用快照的 refs 表把 idx 映射回 @eN（find 返回的引用与当前 sid 一致）；OOPIF 元素按 frameKey 区分（idx 会重叠）
    const idxToRef = new Map<string, string>()
    for (const [ref, entry] of snap.refs) idxToRef.set((entry.frameKey ?? entry.frameId) + '\u0000' + entry.idx, ref)
    const withRefs = elements.map((e, k) => ({ ...e, ref: idxToRef.get((e.frameKey ?? e.frameId) + '\u0000' + e.i) ?? `@e${e.i + 1}` }))
    const matches = findInElements(withRefs as any, opts.query, opts.limit ?? 10)
    s.toolCalls++
    return { query: opts.query, matches, sid: snap.sid }
  }

  proto.shot = async function (sessionId: string, opts: { ref?: string; fullPage?: boolean; tab?: TabId; annotate?: boolean; clip?: { x: number; y: number; w: number; h: number }; grid?: boolean; zoom?: number | { x: number; y: number; w: number; h: number }; quality?: number }) {
    const s = await this.ensure(sessionId)
    const tab = this.tab(s, opts.tab)
    const dir = paths().shots
    ensureDir(dir)
    const jpegish = typeof opts.quality === 'number'
    const out = join(dir, `shot-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${jpegish ? 'jpg' : 'png'}`)
    // 标注模式：在主 frame + OOPIF 画数字标签（纯视觉叠加，不改页面 DOM）
    let restore: (() => Promise<void>) | undefined
    if (opts.annotate) {
      restore = await annotateSnapshot(tab)
    }
    // 网格：在页面主世界叠一层 10% 网格与坐标刻度（截图后移除）
    let restoreGrid: (() => Promise<void>) | undefined
    if (opts.grid) restoreGrid = await drawGrid(tab)
    try {
      return await takeShot(tab, out, opts, s)
    } finally {
      if (restoreGrid) await restoreGrid().catch(() => {})
      if (restore) await restore().catch(() => {})
    }
  }

  async function takeShot(tab: any, out: string, opts: { ref?: string; fullPage?: boolean; annotate?: boolean; clip?: { x: number; y: number; w: number; h: number }; grid?: boolean; zoom?: number | { x: number; y: number; w: number; h: number }; quality?: number }, s: any): Promise<{ path: string; width: number; height: number }> {
    const shotOpts: any = { path: out }
    if (typeof opts.quality === 'number') { shotOpts.type = 'jpeg'; shotOpts.quality = Math.max(10, Math.min(100, Math.round(opts.quality))) }
    let zoomClip: any
    if (opts.zoom) {
      // 局部放大：取一块区域，然后按放大倍数截一张（Playwright 不支持缩放，改用 CSS zoom 后再截 —— 简化：只截更大比例的 clip 区域）
      const z: any = typeof opts.zoom === 'object' ? opts.zoom : undefined
      const scale = typeof opts.zoom === 'number' ? Math.max(1, Math.min(4, opts.zoom)) : 1
      const clip = z ? { x: z.x, y: z.y, width: z.w, height: z.h } : undefined
      if (clip) zoomClip = { ...clip, scale }
    }
    if (opts.ref) {
      const steps = await import('./act/steps.ts')
      const res: any = await steps.resolveRef(tab, opts.ref)
      let clip: any
      if (res.oopif) {
        // OOPIF：用 Playwright handle 的 boundingBox + iframe 偏移换算到页面坐标
        const pt = await steps.oopifPoint(res.oopif)
        const box = await res.oopif.handle.boundingBox().catch(() => null)
        if (!pt || !box) throw new BrowserError(ErrorCodes.NOT_FOUND, `${opts.ref} 不可见，无法截图`)
        clip = { x: pt.x - box.width / 2 + (await pageScroll(tab)).x, y: pt.y - box.height / 2 + (await pageScroll(tab)).y, width: box.width, height: box.height }
      } else {
        const objectId = await steps.getObjectId(tab, res.entry, res.worldId)
        const rect = (await tab.cdp.send('Runtime.callFunctionOn', {
          objectId,
          functionDeclaration: `function(){ const r = this.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height }; }`,
          returnByValue: true,
        } as any)) as any
        clip = rect.result?.value
      }
      if (!clip?.width) throw new BrowserError(ErrorCodes.NOT_FOUND, `${opts.ref} 不可见，无法截图`)
      shotOpts.clip = clip
      await tab.page.screenshot(shotOpts)
      s.toolCalls++
      return { path: out, width: Math.round(clip.width), height: Math.round(clip.height) }
    }
    if (opts.clip) {
      const c = opts.clip
      shotOpts.clip = { x: Number(c.x) || 0, y: Number(c.y) || 0, width: Math.max(1, Number(c.w) || 1), height: Math.max(1, Number(c.h) || 1) }
      await tab.page.screenshot(shotOpts)
      s.toolCalls++
      return { path: out, width: Math.round(shotOpts.clip.width), height: Math.round(shotOpts.clip.height) }
    }
    if (zoomClip) {
      // 放大 = 用 deviceScaleFactor 截图（通过 CDP captureScreenshot 的 clip.scale）
      const b64 = await cdpScreenshot(tab, { x: zoomClip.x, y: zoomClip.y, width: zoomClip.width, height: zoomClip.height, scale: zoomClip.scale })
      const { writeFileSync } = await import('node:fs')
      writeFileSync(out, Buffer.from(b64, 'base64'))
      s.toolCalls++
      return { path: out, width: Math.round(zoomClip.width * zoomClip.scale), height: Math.round(zoomClip.height * zoomClip.scale) }
    }
    shotOpts.fullPage = !!opts.fullPage
    await tab.page.screenshot(shotOpts)
    const vp = (tab.page as any).viewportSize?.() ?? { width: 0, height: 0 }
    s.toolCalls++
    return { path: out, width: vp.width, height: vp.height }
  }

  async function pageScroll(tab: any): Promise<{ x: number; y: number }> {
    try { return await tab.page.evaluate(() => ({ x: window.scrollX || 0, y: window.scrollY || 0 })) } catch { return { x: 0, y: 0 } }
  }

  /** CDP 截图（支持 clip.scale 放大）。 */
  async function cdpScreenshot(tab: any, clip: { x: number; y: number; width: number; height: number; scale: number }): Promise<string> {
    const r = (await tab.cdp.send('Page.captureScreenshot' as any, { format: 'png', clip } as any)) as any
    return String(r?.data ?? '')
  }

  /** 画 10% 网格 + 坐标刻度（截图后移除）。 */
  async function drawGrid(tab: any): Promise<() => Promise<void>> {
    try {
      await tab.page.evaluate(() => {
        const old = document.getElementById('__aib_grid'); if (old) old.remove()
        const root = document.createElement('div')
        root.id = '__aib_grid'
        const w = innerWidth, h = innerHeight
        root.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483646;font:10px/12px monospace;color:#fff;'
        for (let i = 1; i < 10; i++) {
          const v = document.createElement('div'); v.style.cssText = `position:absolute;left:${(w * i) / 10}px;top:0;width:1px;height:100%;background:rgba(255,255,255,.35)`; root.appendChild(v)
          const hl = document.createElement('div'); hl.textContent = String(Math.round((w * i) / 10)); hl.style.cssText = `position:absolute;left:${(w * i) / 10 + 2}px;top:2px;background:rgba(0,0,0,.6);padding:0 2px`; root.appendChild(hl)
          const hz = document.createElement('div'); hz.style.cssText = `position:absolute;left:0;top:${(h * i) / 10}px;width:100%;height:1px;background:rgba(255,255,255,.35)`; root.appendChild(hz)
          const vt = document.createElement('div'); vt.textContent = String(Math.round((h * i) / 10)); vt.style.cssText = `position:absolute;left:2px;top:${(h * i) / 10 + 2}px;background:rgba(0,0,0,.6);padding:0 2px`; root.appendChild(vt)
        }
        document.documentElement.appendChild(root)
      })
    } catch { /* ignore */ }
    return async () => { try { await tab.page.evaluate(() => { const el = document.getElementById('__aib_grid'); if (el) el.remove() }) } catch { /* ignore */ } }
  }

  proto.wait = async function (sessionId: string, opts: { for: 'load' | 'idle' | 'text' | 'ref' | 'gone' | 'network' | 'selector' | 'url' | 'response' | 'js'; text?: string; ref?: string; selector?: string; url?: string; js?: string; status?: number; minStatus?: number; timeoutMs?: number; tab?: TabId }) {
    const s = await this.ensure(sessionId)
    const tab = this.tab(s, opts.tab)
    const t0 = Date.now()
    const deadline = t0 + (opts.timeoutMs ?? 10000)
    const urlMatch = (target: string, pattern: string): boolean => {
      if (!pattern) return true
      const m = pattern.match(/^\/(.*)\/([a-z]*)$/)
      if (m) { try { return new RegExp(m[1], m[2].includes('i') ? m[2] : m[2] + 'i').test(target) } catch { return false } }
      if (pattern.includes('*')) {
        const re = new RegExp('^' + pattern.split('*').map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$')
        return re.test(target)
      }
      return target === pattern || target.includes(pattern)
    }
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
      } else if (opts.for === 'selector') {
        const sel = String(opts.selector ?? '')
        if (!sel) throw new BrowserError(ErrorCodes.BAD_PARAMS, 'wait selector 需要 selector 参数')
        const ok = await tab.page.evaluate((s2: string) => { try { return !!document.querySelector(s2) } catch { return false } }, sel).catch(() => false)
        if (ok) return { ok: true, elapsedMs: Date.now() - t0 }
      } else if (opts.for === 'url') {
        const cur = tab.page.url()
        if (urlMatch(cur, String(opts.url ?? ''))) return { ok: true, elapsedMs: Date.now() - t0, url: cur }
      } else if (opts.for === 'js') {
        const code = String(opts.js ?? '')
        if (!code) throw new BrowserError(ErrorCodes.BAD_PARAMS, 'wait js 需要 js 参数（表达式）')
        const ok = await tab.page.evaluate((c: string) => { try { return !!eval(c) } catch { return false } }, code).catch(() => false)
        if (ok) return { ok: true, elapsedMs: Date.now() - t0 }
      } else if (opts.for === 'response') {
        // 在 journal 的请求表里找一个 URL 匹配且状态码符合的请求（含最近 300 条）
        const pat = String(opts.url ?? '')
        let hit: any
        for (const r of tab.net.order) {
          if (!urlMatch(r.url, pat)) continue
          if (opts.status !== undefined && r.status !== opts.status) continue
          if (opts.minStatus !== undefined && !(typeof r.status === 'number' && r.status >= opts.minStatus)) continue
          hit = r
        }
        if (hit) return { ok: true, elapsedMs: Date.now() - t0, url: hit.url, status: hit.status ?? 0 }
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
    if (!s) {
      const restorable = !!this.hasSavedSession(sessionId)
      return restorable ? { exists: false, restorable: true, sessionId } : { exists: false }
    }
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
      restorable: !!this.hasSavedSession(sessionId),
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

  // ---------- 会话持久化（storageState + tabs） ----------

  function sessionFile(sessionId: string): string {
    const dir = ensureDir(paths().sessions)
    const safe = sessionId.replace(/[^a-zA-Z0-9_.-]/g, '_').slice(0, 80) || 'default'
    return join(dir, safe + '.json')
  }

  /** 把会话的 storageState（cookies/localStorage）与标签列表写入磁盘。 */
  proto.saveSession = async function (sessionId: string) {
    const s = this.sessions.get(sessionId)
    if (!s) return { saved: false, reason: 'no-session' }
    try {
      const state: any = await (s.context as any).storageState()
      const tabs = s.tabs.map((t: any) => ({ url: t.page.url(), title: t.lastTitle ?? (t.page as any)._lastTitle ?? '' }))
      const rec = {
        version: 1, sessionId, savedAt: Date.now(),
        cookies: state.cookies ?? [], origins: state.origins ?? [],
        tabs, activeTab: Math.max(0, s.tabs.indexOf(s.activeTab as any)),
        paused: s.paused, policy: s.policy,
      }
      const { writeFileSync } = await import('node:fs')
      writeFileSync(sessionFile(sessionId), JSON.stringify(rec), 'utf8')
      return { saved: true, file: sessionFile(sessionId), cookies: rec.cookies.length, origins: rec.origins.length, tabs: tabs.length }
    } catch (e: any) {
      return { saved: false, error: String(e?.message ?? e) }
    }
  }

  /** 从磁盘恢复：新建 context（注入 cookies/localStorage）+ 重建标签（每个 tab 导航回上次 URL）。 */
  proto.restoreSession = async function (sessionId: string) {
    const f = sessionFile(sessionId)
    const { existsSync, readFileSync } = await import('node:fs')
    if (!existsSync(f)) return { restored: false, reason: 'no-save' }
    let rec: any
    try { rec = JSON.parse(readFileSync(f, 'utf8')) } catch (e: any) { return { restored: false, reason: 'bad-file', error: String(e?.message ?? e) } }
    if (this.sessions.has(sessionId)) this.close(sessionId).catch(() => {})
    const s = await this.ensure(sessionId)
    // 注入 cookies
    try {
      if (Array.isArray(rec.cookies) && rec.cookies.length) {
        const cookies = rec.cookies.map((c: any) => ({ ...c, sameSite: c.sameSite === 'Lax' || c.sameSite === 'Strict' || c.sameSite === 'None' ? c.sameSite : 'Lax' }))
        await (s.context as any).addCookies(cookies)
      }
    } catch { /* ignore */ }
    // 重建标签（只恢复 http/https）
    const tabs = (Array.isArray(rec.tabs) ? rec.tabs : []).filter((t: any) => /^https?:/i.test(String(t.url || ''))).slice(0, 20)
    const urls: string[] = []
    for (const t of tabs) {
      try { const tab = await this.newTab(s, String(t.url)); urls.push(tab.page.url()) } catch { /* ignore */ }
    }
    // localStorage：origins 需要在对应 origin 页面上下文中执行
    try {
      for (const o of (rec.origins ?? [])) {
        const items = Array.isArray(o.localStorage) ? o.localStorage : []
        if (!items.length) continue
        const tab = s.tabs.find((t: any) => { try { return new URL(t.page.url()).origin === o.origin } catch { return false } })
        if (!tab) continue
        await tab.page.evaluate((arr: any[]) => { for (const it of arr) { try { localStorage.setItem(it.name, it.value) } catch { /* ignore */ } } }, items).catch(() => {})
      }
    } catch { /* ignore */ }
    if (typeof rec.paused === 'boolean') s.paused = rec.paused
    if (rec.policy && typeof rec.policy === 'object') s.policy = { ...s.policy, ...rec.policy }
    if (typeof rec.activeTab === 'number' && s.tabs[rec.activeTab]) s.activeTab = s.tabs[rec.activeTab]
    this.pushEvent?.({ event: 'session.state', params: { sessionId, paused: s.paused, restored: true, tabs: s.tabs.length } })
    return { restored: true, tabs: s.tabs.length, urls, cookies: (rec.cookies ?? []).length }
  }

  /** 删除磁盘存档。 */
  proto.forgetSession = function (sessionId: string) {
    const f = sessionFile(sessionId)
    const existsSync = existsSyncImpl
    if (!existsSync(f)) return { forgotten: false, reason: 'no-save' }
    const unlinkSync = unlinkSyncImpl
    try { unlinkSync(f); return { forgotten: true, file: f } } catch (e: any) { return { forgotten: false, error: String(e?.message ?? e) } }
  }

  /** 磁盘上是否有可恢复存档（panelState 用）。 */
  proto.hasSavedSession = function (sessionId: string): boolean {
    const f = sessionFile(sessionId)
    return existsSyncImpl(f)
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

/** 元素检查（browser_inspect）：返回属性、状态、矩形与推荐选择器。ref 可以是 @eN（当前快照）或 CSS 选择器。 */
proto.inspect = async function (sessionId: string, opts: { ref?: string; selector?: string; tab?: TabId }) {
  const s = await this.ensure(sessionId)
  const tab = this.tab(s, opts.tab)
  const sel = opts.selector || opts.ref || ''
  if (!sel) throw new BrowserError(ErrorCodes.BAD_PARAMS, '需要 ref（@eN）或 selector')
  let r: any
  const src = inspectElementInPage.toString()
  if (String(sel).startsWith('@')) {
    const steps = await import('./act/steps.ts')
    const res: any = await steps.resolveRef(tab, sel)
    let info: any = null
    if (res.oopif) {
      // OOPIF：用 frame.evaluate 以源码参数形式在 iframe 主世界执行
      info = await res.oopif.frame.evaluate((arg: { code: string; el: any }) => {
        try { const fn = (0, eval)('(' + arg.code + ')'); return fn(arg.el) } catch { return null }
      }, { code: src, el: res.oopif.handle }).catch(() => null)
    } else {
      const objectId = await steps.getObjectId(tab, res.entry, res.worldId)
      const rr = await tab.cdp.send('Runtime.callFunctionOn', { objectId, functionDeclaration: `function(){ return (${src})(this); }`, returnByValue: true } as any) as any
      info = rr?.result?.value
    }
    if (!info) throw new BrowserError(ErrorCodes.NOT_FOUND, `无法读取 ${sel} 的元素信息`)
    r = { ref: sel, ...info }
    s.toolCalls++
    return r
  }
  // CSS 选择器：在主世界评估
  r = await tab.page.evaluate((arg: { code: string; selector: string }) => {
    try { const el = document.querySelector(arg.selector); if (!el) return null; const fn = (0, eval)('(' + arg.code + ')'); return fn(el) } catch { return null }
  }, { code: src, selector: String(sel) }).catch(() => null)
  if (!r) throw new BrowserError(ErrorCodes.NOT_FOUND, `找不到元素：${sel}`)
  s.toolCalls++
  return { selector: sel, ...r }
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

/** 在页面里（主世界或隔离世界）执行的元素检查函数：必须自包含。 */
function inspectElementInPage(el: any) {
  const attrs: Record<string, string> = {}
  try { for (const a of Array.from(el.attributes || []) as any[]) attrs[a.name] = String(a.value).slice(0, 200) } catch { /* ignore */ }
  const r = el.getBoundingClientRect ? el.getBoundingClientRect() : { x: 0, y: 0, width: 0, height: 0 }
  const cs = getComputedStyle(el)
  const vis = !(cs.display === 'none' || cs.visibility === 'hidden' || r.width <= 0 || r.height <= 0)
  const tag = String(el.tagName || '').toLowerCase()
  const role = (el.getAttribute && el.getAttribute('role')) || (tag === 'button' ? 'button' : tag === 'a' ? 'link' : (tag === 'input' || tag === 'textarea') ? (el.type === 'password' ? 'password' : el.type === 'checkbox' ? 'checkbox' : el.type === 'radio' ? 'radio' : 'textbox') : '') || ''
  const name = String((el.getAttribute && (el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.getAttribute('name') || el.innerText || el.id)) || '').trim().replace(/\s+/g, ' ').slice(0, 100)
  const escAttr = (v: string) => String(v).replace(/"/g, '&quot;')
  let selector = ''
  const id = el.id || ''
  if (id && /^[A-Za-z_][\w-]*$/.test(id) && document.querySelectorAll('#' + id).length === 1) selector = '#' + id
  else if (attrs['data-testid']) selector = '[data-testid="' + escAttr(attrs['data-testid']) + '"]'
  else if (attrs['data-test']) selector = '[data-test="' + escAttr(attrs['data-test']) + '"]'
  else if (attrs.name && document.querySelectorAll(tag + '[name="' + escAttr(attrs.name) + '"]').length === 1) selector = tag + '[name="' + escAttr(attrs.name) + '"]'
  else if (attrs['aria-label'] && document.querySelectorAll('[aria-label="' + escAttr(attrs['aria-label']) + '"]').length === 1) selector = '[aria-label="' + escAttr(attrs['aria-label']) + '"]'
  else {
    const parts: string[] = []
    let cur: any = el
    let depth = 0
    while (cur && cur.nodeType === 1 && depth < 4 && cur !== document.body) {
      const t = cur.tagName.toLowerCase()
      const cls = String((cur.getAttribute && cur.getAttribute('class')) || '').trim().split(/\s+/).filter((c: string) => c && c.length < 40 && !/\d{3,}|active|hover|focus|selected|open|show|hidden/i.test(c)).slice(0, 1)[0]
      let part = t + (cls ? '.' + cls : '')
      const parent: any = cur.parentElement
      if (parent) {
        const sibs = Array.from(parent.children as any[]).filter((c: any) => c.tagName === cur.tagName)
        if (sibs.length > 1) part += ':nth-of-type(' + (sibs.indexOf(cur) + 1) + ')'
      }
      parts.unshift(part)
      cur = parent
      depth++
    }
    selector = parts.join(' > ')
  }
  let contextText = ''
  try {
    const parent = el.closest && el.closest('label, li, td, th, p, div, section, article')
    contextText = String(((parent ? parent.innerText : el.innerText) || '')).trim().replace(/\s+/g, ' ').slice(0, 120)
  } catch { /* ignore */ }
  const form = el.closest ? el.closest('form') : null
  const focused = el === document.activeElement
  return {
    role, name, tag, id, className: String(attrs.class || '').slice(0, 120), attributes: attrs, type: attrs.type || null, href: attrs.href || null,
    rect: { x: Math.round(r.left * 10) / 10, y: Math.round(r.top * 10) / 10, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 },
    visible: !!vis, disabled: !!el.disabled, required: !!el.required, readonly: !!el.readOnly,
    checked: el.type === 'checkbox' || el.type === 'radio' ? !!el.checked : undefined,
    editable: !!el.isContentEditable, focused: !!focused,
    inForm: !!form, inPasswordForm: !!(form && form.querySelector && form.querySelector('input[type=password]')),
    selector, context: contextText,
  }
}
