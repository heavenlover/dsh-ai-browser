/**
 * 页面级辅助方法：read / find / shot / wait / eval / net / events / trace。
 * 通过 SessionManager 的原型挂在 session.ts 上（在 session.ts 模块加载时 import 本文件）。
 */
import { join } from 'node:path'
import { existsSync as existsSyncImpl, unlinkSync as unlinkSyncImpl } from 'node:fs'
import { BrowserError, ErrorCodes } from '@dsh-ai-browser/protocol'
import type { TabId } from '@dsh-ai-browser/protocol'
import type { Handoff, PendingAsk } from './session.ts'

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
import { runChecks, buildEvidence, type CheckOpts } from './assert_core.ts'
import * as journalMod from './journal.ts'
import { FORMS_FN, FORM_POINTERS_FN, EXTRACT_JSONLD_FN, EXTRACT_META_FN, EXTRACT_FEEDS_FN, EXTRACT_FIELDS_FN } from './forms/form_fns.ts'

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
      const m = pattern.match(/^\/(.+)\/([dgimsuvy]*)$/)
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

  /** 结构化控制台/异常记录（browser_console）。 */
  proto.consoleLog = function (sessionId: string, opts: { since?: number; level?: string; limit?: number; clear?: boolean; tab?: TabId }) {
    const s = this.sessions.get(sessionId)
    if (!s) return { items: [], total: 0, cursor: 0 }
    const tab = this.tab(s, opts.tab)
    const since = Number(opts.since ?? 0)
    const levels = opts.level ? String(opts.level).split(',').map((x) => x.trim()).filter(Boolean) : undefined
    const list = (tab.journal as any).consoleEntries as Array<{ seq: number; ts: number; level: string; text: string; stack?: string; loc?: string }>
    let items = list.filter((e) => e.seq > since)
    if (levels?.length) items = items.filter((e) => levels.includes(e.level))
    const total = items.length
    const limit = Math.max(1, Math.min(Number(opts.limit ?? 30) || 30, 200))
    items = items.slice(-limit)
    const cursor = list.length ? list[list.length - 1].seq : since
    if (opts.clear) (tab.journal as any).consoleEntries.length = 0
    return { items, total, cursor }
  }

  /** 导出 PDF（browser_pdf）：Page.printToPDF → 写到 <data>/shots/pdf-*.pdf。需无头内核。 */
  proto.pdf = async function (sessionId: string, opts: { format?: string; landscape?: boolean; printBackground?: boolean; scale?: number; tab?: TabId; path?: string }) {
    const s = await this.ensure(sessionId)
    const tab = this.tab(s, opts.tab)
    const dir = paths().shots
    ensureDir(dir)
    const out = opts.path && /^[\w./\\:-]+$/.test(opts.path) ? String(opts.path) : join(dir, `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.pdf`)
    // Page.printToPDF 只在无头模式下可用（有头内核会报 "Printing is not available in non-headless mode"）
    const params: any = { printBackground: opts.printBackground !== false, landscape: !!opts.landscape }
    if (opts.format) params.paperWidth = paperSize(opts.format).w
    if (opts.format) params.paperHeight = paperSize(opts.format).h
    if (typeof opts.scale === 'number') params.scale = Math.max(0.1, Math.min(2, opts.scale))
    let data: string
    try {
      const r: any = await tab.cdp.send('Page.printToPDF' as any, params as any)
      data = String(r?.data ?? '')
    } catch (e: any) {
      throw new BrowserError(ErrorCodes.INTERNAL, `PDF 导出失败：${String(e?.message ?? e).slice(0, 200)}（需无头内核；有头模式不可用）`)
    }
    if (!data) throw new BrowserError(ErrorCodes.INTERNAL, 'PDF 导出失败：Page.printToPDF 没返回数据')
    const buf = Buffer.from(data, 'base64')
    const { writeFileSync } = await import('node:fs')
    writeFileSync(out, buf)
    s.toolCalls++
    return { path: out, bytes: buf.length }
  }

  /** 辅助：纸张尺寸（英寸），Page.printToPDF 的 paperWidth/paperHeight 单位是英寸。 */
  function paperSize(format: string): { w: number; h: number } {
    const f = String(format).toUpperCase()
    if (f === 'A3') return { w: 11.7, h: 16.5 }
    if (f === 'A5') return { w: 5.8, h: 8.3 }
    if (f === 'LETTER') return { w: 8.5, h: 11 }
    if (f === 'LEGAL') return { w: 8.5, h: 14 }
    if (f === 'A4') return { w: 8.27, h: 11.7 }
    return { w: 8.27, h: 11.7 }
  }

  /** 可访问性树（browser_snapshot({ax:true}) 用）：CDP Accessibility.getFullAXTree → 缩进文本。 */
  proto.axTree = async function (sessionId: string, opts: { tab?: TabId; maxLines?: number; budget?: number }) {
    const s = await this.ensure(sessionId)
    const tab = this.tab(s, opts.tab)
    try { await tab.cdp.send('Accessibility.enable' as any) } catch { /* ignore */ }
    const r: any = await tab.cdp.send('Accessibility.getFullAXTree' as any)
    const nodes: any[] = r?.nodes ?? []
    // 建 parent 关系：CDP 返回的 nodes 平铺，每个 node 有 childIds；用 id 映射
    const byId = new Map<string, any>()
    for (const n of nodes) byId.set(n.nodeId, n)
    // 只保留有 parentId 链的顶层（root）；否则按顺序输出
    const lines: string[] = []
    const maxLines = Math.max(10, Math.min(Number(opts.maxLines ?? 300) || 300, 1000))
    const walk = (node: any, depth: number) => {
      if (!node || lines.length >= maxLines) return
      // ignored / 纯容器节点不输出，但子节点要继续下钻（Chromium 的 AX 树里 RootWebArea 下常有一串 ignored 的 none 容器）
      const role = String(node.role?.value ?? '')
      const name = String(node.name?.value ?? '').replace(/\s+/g, ' ').slice(0, 100)
      const skip = node.ignored || role === 'InlineTextBox' || role === 'none' || (role === 'generic' && !name)
      if (skip) {
        for (const cid of node.childIds ?? []) walk(byId.get(cid), depth)
        return
      }
      const props: string[] = []
      for (const p of node.properties ?? []) {
        const k = String(p.name ?? '')
        const v = p.value?.value
        if (k === 'checked' || k === 'disabled' || k === 'expanded' || k === 'selected' || k === 'required' || k === 'focusable') {
          if (v && v !== 'false' && v !== 'undefined') props.push(`${k}=${v}`)
        } else if (k === 'level' && v !== undefined) props.push(`level=${v}`)
      }
      lines.push(' '.repeat(depth * 2) + role + (name ? ` "${name}"` : '') + (props.length ? ' [' + props.join(' ') + ']' : ''))
      for (const cid of node.childIds ?? []) walk(byId.get(cid), depth + 1)
    }
    // 根：没有 parentId 的 node（通常就是 rootWebArea）
    for (const n of nodes) if (!n.parentId) walk(n, 0)
    if (!lines.length) {
      for (const n of nodes.slice(0, maxLines)) walk(n, 0)
    }
    const tr = truncateBytes(lines.join('\n'), Number(opts.budget ?? 8000) || 8000)
    const text = tr.text
    s.toolCalls++
    return { text, lines: lines.length, truncated: lines.length >= maxLines || tr.truncated, nodeCount: nodes.length }
  }

  proto.net = async function (sessionId: string, opts: { op?: 'list' | 'block' | 'unblock' | 'clear' | 'detail' | 'mock' | 'unmock' | 'mock-clear' | 'rewrite' | 'rewrite-clear'; pattern?: string; tab?: TabId; limit?: number; id?: string; with_body?: boolean; status?: number; headers?: Record<string, string>; body?: string; delay_ms?: number; url?: string }) {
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
    // ---- U12：network mock / rewrite / detail ----
    const journalMod = await import('./journal.ts')
    if (op === 'mock') {
      if (!opts.pattern) throw new BrowserError(ErrorCodes.BAD_PARAMS, 'mock 需要 pattern（URL 子串、* 通配或 /正则/）')
      const rule = { pattern: String(opts.pattern), status: opts.status, headers: opts.headers, body: opts.body, delayMs: opts.delay_ms }
      const idx = tab.net.mock.findIndex((m: any) => m.pattern === rule.pattern)
      if (idx >= 0) { tab.net.mock[idx] = rule } else { tab.net.mock.push(rule) }
      await journalMod.syncFetch(tab.cdp, tab.net)
      tab.journal.push('action', `net mock ${rule.pattern} → ${rule.status ?? 200}`)
      s.toolCalls++
      return { text: `mock 规则（${tab.net.mock.length}）：\n` + tab.net.mock.map((m: any) => `- ${m.pattern} → ${m.status ?? 200}${m.body ? ' ' + String(m.body).slice(0, 80) : ''}`).join('\n') }
    }
    if (op === 'unmock') {
      if (!opts.pattern) throw new BrowserError(ErrorCodes.BAD_PARAMS, 'unmock 需要 pattern')
      tab.net.mock = tab.net.mock.filter((m: any) => m.pattern !== opts.pattern)
      await journalMod.syncFetch(tab.cdp, tab.net)
      s.toolCalls++
      return { text: `mock 规则（${tab.net.mock.length}）：${tab.net.mock.map((m: any) => m.pattern).join(', ') || '（无）'}` }
    }
    if (op === 'mock-clear') {
      tab.net.mock = []
      await journalMod.syncFetch(tab.cdp, tab.net)
      s.toolCalls++
      return { text: '已清空所有 mock 规则' }
    }
    if (op === 'rewrite') {
      if (!opts.pattern || !opts.url) throw new BrowserError(ErrorCodes.BAD_PARAMS, 'rewrite 需要 pattern 与 url')
      const idx = tab.net.rewrite.findIndex((r: any) => r.pattern === opts.pattern)
      if (idx >= 0) { tab.net.rewrite[idx] = { pattern: String(opts.pattern), url: String(opts.url) } } else { tab.net.rewrite.push({ pattern: String(opts.pattern), url: String(opts.url) }) }
      await journalMod.syncFetch(tab.cdp, tab.net)
      tab.journal.push('action', `net rewrite ${opts.pattern} → ${opts.url}`)
      s.toolCalls++
      return { text: `rewrite 规则（${tab.net.rewrite.length}）：\n` + tab.net.rewrite.map((r: any) => `- ${r.pattern} → ${r.url}`).join('\n') }
    }
    if (op === 'rewrite-clear') {
      tab.net.rewrite = []
      await journalMod.syncFetch(tab.cdp, tab.net)
      s.toolCalls++
      return { text: '已清空所有 rewrite 规则' }
    }
    if (op === 'detail') {
      const id = String(opts.id ?? '')
      if (!id) throw new BrowserError(ErrorCodes.BAD_PARAMS, 'detail 需要 id（browser_net list 里的请求 id 可用 seq；也可用序号）')
      // 支持：完整 requestId 或 seq 数字
      let req = tab.net.requests.get(id)
      if (!req) { const n = Number(id); if (Number.isFinite(n)) req = tab.net.order.find((r: any) => r.seq === n) }
      if (!req) throw new BrowserError(ErrorCodes.NOT_FOUND, `找不到网络请求 ${id}（请求表最多保留最近 ${tab.net.order.length} 条）`)
      let body = req.body
      let bodyTruncated = false
      if (opts.with_body && body === undefined) {
        try {
          const r: any = await tab.cdp.send('Network.getResponseBody' as any, { requestId: req.id } as any)
          let t = String(r?.body ?? '')
          if (r?.base64Encoded) { try { t = Buffer.from(t, 'base64').toString('utf8') } catch { /* ignore */ } }
          if (t.length > 8192) { t = t.slice(0, 8192); bodyTruncated = true }
          body = t
          req.body = t; req.bodyTruncated = bodyTruncated
        } catch (e: any) {
          throw new BrowserError(ErrorCodes.NOT_FOUND, `取不到响应体（可能已被浏览器丢弃或尚未完成）；${String(e?.message ?? e).slice(0, 120)}`)
        }
      }
      s.toolCalls++
      return {
        id: req.id, seq: req.seq, url: req.url, method: req.method, resourceType: req.resourceType, status: req.status ?? null, mime: req.mime ?? null,
        failed: !!req.failed, error: req.error, durationMs: req.durationMs ?? null, mocked: !!req.mocked,
        reqHeaders: req.reqHeaders, respHeaders: req.respHeaders, postData: req.postData,
        ...(opts.with_body ? { body: body ?? null, bodyTruncated } : {}),
      }
    }
    s.toolCalls++
    return { text: journalMod.formatNet(tab.net, opts.limit ?? 30) }
  }

  /** 媒体资源清单（browser_media）：网络观察到的媒体请求 + 当前页面 DOM 里的 media/img/source 元素。 */
  proto.media = async function (sessionId: string, opts: { kinds?: string[]; tab?: TabId; limit?: number; in_page?: boolean; net?: boolean }) {
    const s = await this.ensure(sessionId)
    const tab = this.tab(s, opts.tab)
    const kinds = (opts.kinds?.length ? opts.kinds : ['audio', 'video', 'image']).map((k) => String(k).toLowerCase())
    const isAudioUrl = (u: string, mime?: string, rt?: string) => {
      const m = String(mime ?? '').toLowerCase()
      if (m.startsWith('audio/')) return true
      if (rt && /audio/i.test(rt)) return true
      return /\.(mp3|m4a|aac|ogg|oga|wav|flac|opus|wma)(\?|#|$)/i.test(u)
    }
    const isVideoUrl = (u: string, mime?: string, rt?: string) => {
      const m = String(mime ?? '').toLowerCase()
      if (m.startsWith('video/')) return true
      if (rt && /video/i.test(rt)) return true
      return /\.(mp4|webm|mov|mkv|m3u8|ts|flv|avi)(\?|#|$)/i.test(u)
    }
    const isImageUrl = (u: string, mime?: string, rt?: string) => {
      const m = String(mime ?? '').toLowerCase()
      if (m.startsWith('image/')) return true
      if (rt && /image/i.test(rt)) return true
      return /\.(png|jpe?g|gif|webp|svg|bmp|ico|avif)(\?|#|$)/i.test(u)
    }
    const want = (u: string, mime?: string, rt?: string) => {
      if (kinds.includes('audio') && isAudioUrl(u, mime, rt)) return 'audio'
      if (kinds.includes('video') && isVideoUrl(u, mime, rt)) return 'video'
      if (kinds.includes('image') && isImageUrl(u, mime, rt)) return 'image'
      return ''
    }
    const items: Array<{ kind: string; url: string; source: string; mime?: string; status?: number; resourceType?: string; title?: string; playing?: boolean; current?: boolean; size?: number }> = []
    const seen = new Set<string>()

    // 1) 网络观察（tab.net 请求表；包含音频流、图片等）
    if (opts.net !== false) {
      for (const r of tab.net.order) {
        if (r.failed) continue
        const k = want(r.url, r.mime, r.resourceType)
        if (!k) continue
        const key = 'net:' + r.url
        if (seen.has(key)) continue
        seen.add(key)
        items.push({ kind: k, url: r.url, source: 'net', mime: r.mime, status: r.status, resourceType: r.resourceType })
      }
    }

    // 2) 页面 DOM：audio/video 元素（含当前播放 / 时长）、source、img
    if (opts.in_page !== false) {
      try {
        const pageItems: any[] = await tab.page.evaluate(() => {
          const out: any[] = []
          const abs = (u: string) => { try { return new URL(u, location.href).href } catch { return u } }
          for (const el of Array.from(document.querySelectorAll('audio, video')) as any[]) {
            const tag = el.tagName.toLowerCase()
            const srcs: string[] = []
            if (el.currentSrc) srcs.push(el.currentSrc)
            if (el.src) srcs.push(el.src)
            for (const s of Array.from(el.querySelectorAll('source')) as any[]) if (s.src) srcs.push(s.src)
            for (const u of srcs) out.push({ kind: tag, url: abs(u), source: 'dom', current: !!el.currentSrc && u === el.currentSrc, playing: !el.paused && !el.ended, title: el.getAttribute('title') || el.getAttribute('aria-label') || '', duration: Number.isFinite(el.duration) ? Math.round(el.duration * 10) / 10 : undefined })
          }
          for (const el of Array.from(document.querySelectorAll('img')) as any[]) {
            const u = el.currentSrc || el.src
            if (u) out.push({ kind: 'image', url: abs(u), source: 'dom', title: el.alt || el.getAttribute('aria-label') || '' })
          }
          for (const el of Array.from(document.querySelectorAll('[data-src], [data-url], [data-audio], [data-video]')) as any[]) {
            for (const a of ['data-src', 'data-url', 'data-audio', 'data-video']) {
              const v = el.getAttribute(a)
              if (v) out.push({ kind: /\.(mp3|m4a|aac|ogg|wav|flac)/i.test(v) ? 'audio' : /\.(mp4|webm|mov|m3u8)/i.test(v) ? 'video' : 'image', url: abs(v), source: 'dom', title: el.getAttribute('alt') || el.getAttribute('aria-label') || '' })
            }
          }
          return out
        }).catch(() => [] as any[])
        for (const it of pageItems) {
          if (!it?.url) continue
          const k = want(it.url, undefined, it.kind) || (['audio', 'video', 'image'].includes(it.kind) ? it.kind : '')
          if (!k || !kinds.includes(k)) continue
          const key = 'dom:' + it.url
          if (seen.has(key)) continue
          seen.add(key)
          items.push({ kind: k, url: it.url, source: 'dom', ...(it.title ? { title: it.title } : {}), ...(it.playing !== undefined ? { playing: it.playing } : {}), ...(it.current !== undefined ? { current: it.current } : {}), ...(it.duration !== undefined ? { size: undefined, duration: it.duration } as any : {}) })
        }
      } catch { /* ignore */ }
    }

    // 去重：同一 URL 同时来自 net 与 dom → 合并（保留 dom 的 playing/current 信息）
    const byUrl = new Map<string, any>()
    for (const it of items) {
      const k = it.url
      const prev = byUrl.get(k)
      if (!prev) { byUrl.set(k, { ...it }); continue }
      byUrl.set(k, { ...prev, ...it, source: prev.source === it.source ? it.source : (prev.source + '+' + it.source), mime: prev.mime ?? it.mime, status: prev.status ?? it.status, resourceType: prev.resourceType ?? it.resourceType })
    }
    let out = [...byUrl.values()]
    if (kinds.length) out = out.filter((x) => kinds.includes(String(x.kind)))
    const limit = Math.max(1, Math.min(Number(opts.limit ?? 50) || 50, 300))
    const total = out.length
    out = out.slice(0, limit)
    s.toolCalls++
    return { items: out, total, url: tab.page.url(), title: await tab.page.title().catch(() => '') }
  }

  /** 用浏览器自己的会话下载 URL（绕过 shell/curl 的 schannel TLS 问题）：page 内 fetch → base64 → 落盘。 */
  proto.downloadVia = async function (sessionId: string, opts: { url?: string; path?: string; tab?: TabId; filename?: string }) {
    const s = await this.ensure(sessionId)
    const tab = this.tab(s, opts.tab)
    const url = String(opts.url ?? '')
    if (!url) throw new BrowserError(ErrorCodes.BAD_PARAMS, 'download 需要 url')
    assertHttpUrl(url)
    const dir = paths().downloads
    ensureDir(dir)
    const guess = (() => { try { const p = new URL(url).pathname; const n = decodeURIComponent(p.split('/').pop() || ''); return n || 'download' } catch { return 'download' } })()
    const safe = String(opts.filename ?? guess).replace(/[\\/:*?"<>|]+/g, '_').slice(0, 120) || 'download'
    const out = opts.path && /^[\w./\\:-]+$/.test(opts.path) ? String(opts.path) : join(dir, `${Date.now()}-${safe}`)
    // 在页面主世界 fetch（同源/跨域均按页面当前的 cookie 与凭据；跨域需 CORS 允许）——拿 base64
    let res: any
    try {
      res = await tab.page.evaluate(async (u: string) => {
        try {
          const r = await fetch(u, { credentials: 'include' })
          const buf = new Uint8Array(await r.arrayBuffer())
          let bin = ''
          const chunk = 0x8000
          for (let i = 0; i < buf.length; i += chunk) bin += String.fromCharCode.apply(null, buf.subarray(i, i + chunk) as any)
          return { ok: r.ok, status: r.status, mime: r.headers.get('content-type') || '', len: buf.length, b64: btoa(bin) }
        } catch (e: any) { return { ok: false, error: String(e?.message ?? e).slice(0, 200) } }
      }, url)
    } catch (e: any) {
      throw new BrowserError(ErrorCodes.INTERNAL, `页面内 fetch 失败：${String(e?.message ?? e).slice(0, 200)}`)
    }
    if (!res?.ok) throw new BrowserError(ErrorCodes.INTERNAL, `下载失败（${res?.status ?? '?'}）：${res?.error ?? 'fetch 未成功'}`, { status: res?.status })
    const buf = Buffer.from(String(res.b64 ?? ''), 'base64')
    if (!buf.length) throw new BrowserError(ErrorCodes.INTERNAL, '下载内容为空')
    const { writeFileSync } = await import('node:fs')
    writeFileSync(out, buf)
    s.toolCalls++
    tab.journal.push('download', `via-page ${safe} → ${out} (${buf.length}B)`)
    return { path: out, bytes: buf.length, status: res.status, mime: res.mime, url }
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
    // U28：诊断计数（自上次导航以来的 console 错误/异常 + 失败请求 + 在途请求）
    let diag: any
    try {
      const jmod: any = journalMod
      if (active) {
        const errs = jmod.consoleErrorsSinceNav(active)
        const fails = jmod.failedRequestsSinceNav(active)
        const recentConsole = active.journal.consoleEntries.filter((c: any) => (c.level === 'error' || c.level === 'exception' || c.level === 'warning') && c.seq > (active.net.navMark?.consoleSeq ?? 0)).slice(-5).map((c: any) => ({ level: c.level, text: String(c.text).slice(0, 200), loc: c.loc, ts: c.ts }))
        diag = {
          consoleErrors: errs.length, consoleWarnings: recentConsole.filter((c: any) => c.level === 'warning').length,
          exceptions: errs.filter((c: any) => c.level === 'exception').length,
          failedRequests: fails.length, inflightRequests: jmod.inflightRequests(active), recentConsole,
        }
      } else diag = { consoleErrors: 0, consoleWarnings: 0, exceptions: 0, failedRequests: 0, inflightRequests: 0, recentConsole: [] }
    } catch { diag = { consoleErrors: 0, consoleWarnings: 0, exceptions: 0, failedRequests: 0, inflightRequests: 0, recentConsole: [] } }
    const pendingConfirms = [...s.pendingConfirms.values()].map((c: any) => ({ requestId: c.requestId, summary: c.summary, rule: c.rule, stepIndex: c.stepIndex, createdAt: c.createdAt }))
    let status = 'idle'
    if (s.paused) status = s.handoff ? 'handoff' : 'paused'
    else if (s.ask) status = 'ask'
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
      // v0.7 人机协同：待回答的问题（browser_ask）+ 最近的画面高亮（browser_highlight，带 ttl 过期）
      ask: s.ask ? { requestId: s.ask.requestId, question: s.ask.question, options: s.ask.options, multi: s.ask.multi, allow_text: s.ask.allow_text, createdAt: s.ask.createdAt, deadlineAt: s.ask.deadlineAt } : null,
      spotlight: active && (active as any).spotlight && Date.now() - (active as any).spotlight.ts < (active as any).spotlight.ttlMs ? (active as any).spotlight : null,
      pendingConfirms,
      policy: s.policy,
      timeline,
      lastClosedAt: (s as any).lastClosedAt,
      kernelRestarts: this.kernelRestarts ?? 0,
      lastKernelDrop: this.lastKernelDrop ?? null,
      restorable: !!this.hasSavedSession(sessionId),
      diag,
    }
  }

  /** ---- U15：面板元素拾取（pickAt）：(x,y) 是页面视口 CSS 像素 → elementFromPoint → @eN（假如当前快照命中）/ 选择器 ---- */
  proto.pickAt = async function (sessionId: string, opts: { x?: number; y?: number; tab?: TabId }) {
    const s = await this.ensure(sessionId)
    const tab = this.tab(s, opts.tab)
    const x = Number(opts.x), y = Number(opts.y)
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new BrowserError(ErrorCodes.BAD_PARAMS, 'pickAt 需要数值坐标 x/y（页面视口 CSS 像素）')
    const vp = (tab.page as any).viewportSize?.() ?? { width: 0, height: 0 }
    if (vp.width && vp.height && (x < 0 || y < 0 || x > vp.width || y > vp.height)) return { found: false, reason: '坐标超出视口', x, y, viewport: vp }
    const frameId = (await tab.cdp.send('Page.getFrameTree')).frameTree.frame.id
    const world = tab.snapshot?.isolatedWorlds.get(frameId) ?? (await tab.cdp.send('Page.createIsolatedWorld', { frameId, worldName: 'dsh-aib-pick', grantUniveralAccess: false } as any)).executionContextId
    const gen = tab.snapshot?.gen ?? -1
    const src = inspectElementInPage.toString()
    const res = (await tab.cdp.send('Runtime.evaluate', {
      contextId: world,
      expression: `(function(x, y, gen, src){
        const hit = document.elementFromPoint(x, y);
        if (!hit) return { found: false };
        let el = hit; let ref = undefined;
        // 向上找带当前代际号 expando 的祖先（点到子元素时也能取到按钮/链接的 ref）
        for (let k = 0; k < 6 && el; k++, el = el.parentElement) { if (el.__aib !== undefined && el.__aibg === gen) { ref = el.__aib; break } }
        const fn = (0, eval)('(' + src + ')');
        const info = fn(el || hit);
        return { found: true, refIdx: ref, info };
      })(${x}, ${y}, ${gen}, ${JSON.stringify(src)})`,
      returnByValue: true,
    } as any)) as any
    const v = res?.result?.value
    if (!v?.found) return { found: false, x, y }
    const info = v.info ?? {}
    let ref: string | undefined
    if (typeof v.refIdx === 'number' && tab.snapshot) {
      for (const e of tab.snapshot.refs.values()) if (e.idx === v.refIdx && e.ref) { ref = e.ref; break }
    }
    s.toolCalls++
    return { found: true, ref, selector: info.selector, role: info.role, name: info.name, tag: info.tag, text: String(info.context || '').slice(0, 80), rect: info.rect, sid: tab.snapshot?.sid }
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
        const mods = mask(ev.modifiers)
        // 可打印字符：面板可能只传了 key 不传 text（例如 'a'、'中'）——CDP 的 keyDown 不带 text 不会插入字符。
        // 只在无修饰键，或仅 Shift（key 已是最终字符如 'A'）时补；Ctrl/Meta/Alt 组合是快捷键，不补。
        const k = keyCode
        const nonPrint = k.length === 0 || k === 'Enter' || k === 'Tab' || k === 'Backspace' || k === 'Delete' || k === 'Escape' || k === 'Insert' || k === 'Home' || k === 'End' || k === 'PageUp' || k === 'PageDown' || k === 'ContextMenu' || k === 'Dead' || k === 'Process' || k.startsWith('Arrow') || /^F\d{1,2}$/.test(k) || ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(k)
        const modsNoShift = mods & ~8
        let text = down && ev.text ? String(ev.text) : undefined
        if (!text && down && modsNoShift === 0 && !nonPrint) text = k
        await tab.cdp.send('Input.dispatchKeyEvent' as any, {
          type: down ? 'keyDown' : 'keyUp', key: keyCode, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk,
          text: text, unmodifiedText: text,
          modifiers: mods, autoRepeat: !!ev.repeat, location: 0, isKeypad: false,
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

  // ---------- 人机协同（v0.7）：browser_ask（向用户提问） + browser_highlight（画面高亮） ----------

  /** browser_ask：在面板里向用户提一个问题（选项 / 文本），挂起等待回答；超时/取消 answered=false（不抛错）。
   *  不设 s.paused（用户回答问题不需要拦 AI；但同一会话的其它 action 不挂起）。 */
  proto.ask = async function (sessionId: string, opts: { question?: string; options?: string[]; multi?: boolean; allow_text?: boolean; timeoutMs?: number }) {
    const s = await this.ensure(sessionId)
    const question = String(opts.question ?? '').trim().slice(0, 500)
    if (!question) throw new BrowserError(ErrorCodes.BAD_PARAMS, 'browser_ask 需要 question')
    const options = Array.isArray(opts.options) ? opts.options.map((x) => String(x).slice(0, 200)).filter(Boolean).slice(0, 12) : undefined
    const multi = !!opts.multi
    const allow_text = opts.allow_text !== false
    if (s.ask) this.settleAsk(s, { answered: false, timedOut: true })
    const requestId = Math.random().toString(36).slice(2, 10)
    const timeoutMs = Math.max(500, Math.min(Number(opts.timeoutMs ?? 120000) || 120000, 3600000))
    const deadlineAt = Date.now() + timeoutMs
    const answers: { n: number } = { n: 0 }
    const result = await new Promise<{ answered: boolean; choice?: string | null; choices?: string[]; text?: string; elapsedMs: number; timedOut?: boolean }>((resolve) => {
      const a: PendingAsk = { requestId, question, options, multi, allow_text, createdAt: Date.now(), deadlineAt, answers: 0, resolve }
      a.timer = setTimeout(() => { this.settleAsk(s, { answered: false, timedOut: true }) }, timeoutMs)
      s.ask = a
      this.pushEvent?.({ event: 'session.ask', params: { sessionId, requestId, question, options, multi, allow_text, deadlineAt } })
    })
    void answers
    s.lastAsk = { question, answer: result, ts: Date.now() }
    this.pushEvent?.({ event: 'session.state', params: { sessionId, paused: s.paused } })
    return result
  }

  /** 面板回答 browser_ask：{ requestId, choice?, choices?, text? } → 结束挂起的提问。 */
  proto.answer = function (sessionId: string, opts: { requestId?: string; choice?: string | null; choices?: string[]; text?: string }) {
    const s = this.sessions.get(sessionId)
    if (!s?.ask) return { ok: false, found: false }
    if (opts.requestId && opts.requestId !== s.ask.requestId) return { ok: false, found: false }
    const choices = Array.isArray(opts.choices) ? opts.choices.map(String) : undefined
    const choice = opts.choice === undefined ? (choices ? choices[0] ?? null : null) : opts.choice === null ? null : String(opts.choice)
    const text = opts.text === undefined ? undefined : String(opts.text).slice(0, 2000)
    this.settleAsk(s, { answered: true, choice, ...(choices ? { choices } : {}), ...(text !== undefined ? { text } : {}) })
    return { ok: true, found: true }
  }

  /** 当前挂起的提问（panelState 用）。 */
  proto.pendingAsk = function (sessionId: string) {
    const s = this.sessions.get(sessionId)
    const a = s?.ask
    if (!a) return null
    return { requestId: a.requestId, question: a.question, options: a.options, multi: a.multi, allow_text: a.allow_text, createdAt: a.createdAt, deadlineAt: a.deadlineAt }
  }

  /** browser_highlight：把元素框高亮给用户看（滚动到视口内）——写入 tab.spotlight，面板 polls panel.state.spotlight 后画。
   *  目标：ref（@eN）/ target（语义定位器）/ selector；refs 可以多框；不传任何目标 → 清空高亮。 */
  proto.highlight = async function (sessionId: string, opts: { ref?: string; target?: any; selector?: string; refs?: string[]; label?: string; scroll?: boolean; ttlMs?: number; tab?: TabId }) {
    const s = await this.ensure(sessionId)
    const tab = this.tab(s, opts.tab)
    const ttlMs = Math.max(500, Math.min(Number(opts.ttlMs ?? 6000) || 6000, 60000))
    const boxes: any[] = []
    const steps = await import('./act/steps.ts')
    // ref 路径的 resolveTarget 返回 entry/worldId（不是 objectId）——统一转成 objectId
    const oidOf = async (rt: any): Promise<string | undefined> => {
      if (rt?.objectId) return rt.objectId
      if (rt?.entry) return steps.getObjectId(tab, rt.entry, rt.worldId).catch(() => undefined)
      return undefined
    }
    const addFromState = async (getState: () => Promise<{ x: number; y: number; w: number; h: number } | undefined>, meta: any) => {
      const r = await getState()
      if (!r || !(r.w > 0) || !(r.h > 0)) return
      // 视口内的部分（面板画在 stage 上，坐标是视口 CSS 像素）
      boxes.push({ ...meta, rect: { x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10, w: Math.round(r.w * 10) / 10, h: Math.round(r.h * 10) / 10 } })
    }
    const scrollIntoViewIfNeeded = async (objectId: string) => {
      await tab.cdp.send('Runtime.callFunctionOn', { objectId, functionDeclaration: `function(){ const r = this.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth) this.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); }` } as any).catch(() => {})
    }
    const rectOf = async (objectId: string): Promise<{ x: number; y: number; w: number; h: number } | undefined> => {
      const rr = (await tab.cdp.send('Runtime.callFunctionOn', { objectId, functionDeclaration: `function(){ const r = this.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height } }`, returnByValue: true } as any).catch(() => null)) as any
      return rr?.result?.value
    }
    const targets: Array<{ ref?: string; target?: any; selector?: string; label?: string }> = []
    if (Array.isArray(opts.refs)) for (const r of opts.refs) targets.push({ ref: String(r) })
    if (opts.ref) targets.push({ ref: opts.ref, label: opts.label })
    if (opts.target) targets.push({ target: opts.target, label: opts.label })
    if (opts.selector) targets.push({ selector: opts.selector, label: opts.label })
    const errors: string[] = []
    for (const t of targets) {
      try {
        if (t.ref) {
          const rt: any = await steps.resolveTarget(tab, { type: 'click', ref: t.ref }, { timeoutMs: 600 })
          if (rt.oopif) { const b = await rt.oopif.handle.boundingBox().catch(() => null); const pt = await steps.oopifPoint(rt.oopif).catch(() => null); if (b && pt) boxes.push({ ref: t.ref, label: t.label, rect: { x: Math.round(pt.x - b.width / 2), y: Math.round(pt.y - b.height / 2), w: Math.round(b.width), h: Math.round(b.height) } }) }
          else { const oid = await oidOf(rt); if (oid) { if (opts.scroll !== false) { await scrollIntoViewIfNeeded(oid); await sleep(60) } await addFromState(() => rectOf(oid), { ref: t.ref, label: t.label ?? rt.matched?.name }) } }
        } else if (t.target) {
          const rt: any = await steps.resolveTarget(tab, { type: 'click', target: t.target }, { timeoutMs: 800 })
          if (rt.oopif) { const b = await rt.oopif.handle.boundingBox().catch(() => null); const pt = await steps.oopifPoint(rt.oopif).catch(() => null); if (b && pt) boxes.push({ label: t.label, rect: { x: Math.round(pt.x - b.width / 2), y: Math.round(pt.y - b.height / 2), w: Math.round(b.width), h: Math.round(b.height) } }) }
          else { const oid = await oidOf(rt); if (oid) { if (opts.scroll !== false) { await scrollIntoViewIfNeeded(oid); await sleep(60) } await addFromState(() => rectOf(oid), { label: t.label, role: rt.matched?.role, name: rt.matched?.name, ref: rt.matched?.ref }) } }
        } else if (t.selector) {
          const w = await tab.page.evaluate((sel: string) => { let el: any = null; try { el = document.querySelector(sel) } catch { el = null } if (!el) return null; const r = el.getBoundingClientRect(); if (r.width <= 0 || r.height <= 0) return null; el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); const r2 = el.getBoundingClientRect(); return { x: r2.left, y: r2.top, w: r2.width, h: r2.height } }, t.selector).catch(() => null)
          if (w) boxes.push({ selector: t.selector, label: t.label, rect: { x: Math.round(w.x * 10) / 10, y: Math.round(w.y * 10) / 10, w: Math.round(w.w * 10) / 10, h: Math.round(w.h * 10) / 10 } })
          else errors.push(`selector: ${t.selector}`)
        }
      } catch (e: any) { errors.push(`${t.ref ?? (t.target ? 'target' : 'selector')}: ${String(e?.message ?? e).slice(0, 120)}`) }
    }
    const ts = Date.now()
    const sp = boxes.length ? { boxes, ts, ttlMs } : undefined
    ;(tab as any).spotlight = sp
    if (sp) this.pushEvent?.({ event: 'page.spotlight', params: { sessionId, tab: tab.id, boxes: sp.boxes, ts, ttlMs } })
    s.toolCalls++
    return { ok: boxes.length > 0, count: boxes.length, boxes: sp?.boxes ?? [], ttlMs, ...(errors.length ? { errors } : {}) }
  }

  // ---------- 用户接管（browser_handoff）：暂停并等用户点「继续」 ----------

  /** 接管前的检查点：URL / 标题 / 标签 / 已填字段（非密码）/ 最近人类动作。只存内存，不写盘。 */
  async function buildCheckpoint(s: any, tab: any) {
    const cp: any = { ts: Date.now(), url: '', title: '', tab: tab?.id, tabs: s.tabs.length, fields: [] as Array<{ label: string; value: string }>, humanActions: s.humanActions ?? 0, recentHuman: [] as string[] }
    try { cp.url = tab?.page.url() ?? '' } catch { /* ignore */ }
    try { cp.title = (tab?.page as any)?._lastTitle ?? '' } catch { /* ignore */ }
    try {
      // 已填字段：从真实 DOM 采集 input/textarea/select 的非空值（跳过 password/hidden）。只作断点摘要，不做持久化。
      cp.fields = []
      if (tab) {
        const vals: any[] = await tab.page.evaluate(() => {
          const arr: any[] = []
          for (const el of Array.from(document.querySelectorAll('input, textarea, select')) as any[]) {
            if (el.type === 'password' || el.type === 'hidden') continue
            const label = el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.getAttribute('name') || el.id || ''
            if (!label) continue
            const v = el.value
            if (v) arr.push({ label: String(label).slice(0, 60), value: String(v).slice(0, 120) })
          }
          return arr
        })
        cp.fields = vals
      }
    } catch { /* 字段采集失败不影响接管 */ }
    try {
      // 最近的人类动作摘要（来自 journal，不记明文）
      const j = tab?.journal?.entries ?? []
      cp.recentHuman = j.filter((e: any) => e.kind === 'human').slice(-5).map((e: any) => e.text.slice(0, 200))
    } catch { /* ignore */ }
    return cp
  }

  proto.handoff = async function (sessionId: string, opts: { reason?: string; note?: string; timeoutMs?: number }) {
    const s = await this.ensure(sessionId)
    const reason = String(opts.reason ?? '需要你接管浏览器').slice(0, 300)
    const note = String(opts.note ?? '').slice(0, 1000)
    // 已有挂起的接管：先结束旧的（以超时方式），再挂新的
    if (s.handoff) this.settleHandoff(s, { resumed: false, timedOut: true })
    const requestId = Math.random().toString(36).slice(2, 10)
    const timeoutMs = Math.max(500, Math.min(Number(opts.timeoutMs ?? 300000) || 300000, 3600000))
    s.paused = true
    // 断点：挂起前把当前页面上下文（URL/标题/已填字段/最近人类动作）存到 session 上；恢复后随结果返回
    try { s.handoffCheckpoint = await buildCheckpoint(s, s.activeTab) } catch { /* ignore */ }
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
    // 恢复后收集「现在」的上下文并和挂起前的 checkpoint 对比（人可能已导航/填表）
    let checkpoint: any = s.handoffCheckpoint
    if (result.resumed && checkpoint) {
      try {
        const now = await buildCheckpoint(s, s.activeTab)
        checkpoint = { ...checkpoint, after: { url: now.url, title: now.title, fields: now.fields, humanActions: now.humanActions } }
        checkpoint.urlChanged = !!now.url && now.url !== s.handoffCheckpoint?.url
      } catch { /* ignore */ }
    }
    // checkpoint 只是断点摘要，只保留最近一次（避免 session 上堆积数据）
    s.handoffCheckpoint = undefined
    if (result.resumed) s.resumeNote = { note: result.note ?? '', elapsedMs: result.elapsedMs, ts: Date.now() }
    this.pushEvent?.({ event: 'session.state', params: { sessionId, paused: false } })
    const out: any = { ...result }
    if (result.note) out.note = result.note
    if (checkpoint) out.checkpoint = checkpoint
    return out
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

/** ---- U16：DevTools 面板视图（Elements / Application / Performance）---- */

/** 取元素（ref=@eN 或 selector）：返回 { el 函数求值 } 的包装——用 Playwright evaluate 处理。 */
function resolveDomTarget(tab: any, sel: string): Promise<any | null> {
  // ref=@eN：用 snapshot.refs 拿到 index/frameId，再走隔离世界已不可行（inspectElementInPage 用主世界）
  return (async () => {
    const s = tab.snapshot
    if (!s) return null
    if (sel.startsWith('@')) {
      const entry = s.refs.get(sel)
      if (!entry) throw new BrowserError(ErrorCodes.STALE_REF, `快照 ${s.sid} 中没有 ${sel}；请重新调用 browser_snapshot`)
      // 通过快照的 idx 在注入世界的 expando 找元素不行（主世界无 __aib）。改用 el.matches 兜底：用 key 里存的 role|name 找——
      // 实测更稳的方式：tab.lastElements 里找到该 ref 的 idx → 对应 DOM 元素不确定。这里退回到用 selector（若 entry 有）？
      return null
    }
    return null
  })()
}

const DOM_STYLE_KEYS = ['display', 'position', 'visibility', 'opacity', 'z-index', 'overflow', 'pointer-events', 'color', 'background-color', 'font-size', 'font-weight', 'font-family', 'margin', 'padding', 'border', 'flex-direction', 'grid-template-columns', 'transform', 'cursor']

/** browser_dom：Elements 面板视图（html / styles / rules / outline）。 */
proto.dom = async function (sessionId: string, opts: { op?: 'html' | 'styles' | 'rules' | 'outline'; ref?: string; selector?: string; depth?: number; maxLength?: number; tab?: TabId }) {
  const s = await this.ensure(sessionId)
  const tab = this.tab(s, opts.tab)
  const op = opts.op ?? 'html'
  const sel = opts.selector || opts.ref || ''
  if (!sel) throw new BrowserError(ErrorCodes.BAD_PARAMS, '需要 ref（@eN）或 selector')
  // 解析目标元素：selector 直接 querySelector；@eN 先在快照里查 index，再用注入函数（叫 page.evaluate 找）。
  // 对于 @eN：用快照的 refs 表拿 idx（隔离世界的 __aib 索引），但这里在主世界查询不到 —— 所以统一走「inspect 的 objectId 路径」拿到 handle。
  let resolved: { via: 'selector' | 'ref'; objectId?: string; entry?: any; worldId?: number } | undefined
  if (sel.startsWith('@')) {
    const steps = await import('./act/steps.ts')
    const res: any = await steps.resolveRef(tab, sel)
    if (res.oopif) throw new BrowserError(ErrorCodes.BAD_PARAMS, 'browser_dom 暂不支持跨域 iframe 内元素（OOPIF 请用 browser_inspect）')
    const objectId = await steps.getObjectId(tab, res.entry, res.worldId)
    resolved = { via: 'ref', objectId, entry: res.entry, worldId: res.worldId }
    const rr = await tab.cdp.send('Runtime.callFunctionOn', { objectId, functionDeclaration: `function(){ return { tag: this.tagName ? this.tagName.toLowerCase() : '', id: this.id || '', cls: this.className || '' } }`, returnByValue: true } as any) as any
    const tag = rr?.result?.value?.tag ?? ''
    if (op !== 'html' && op !== 'outline') {
      // styles/rules 需要在主世界用 selector 定位；用 @eN 时用 objectId 的 element 句柄，不能直接 querySelector。
      // 用一个承载函数在页面里通过 el 句柄调用（callFunctionOn，返回 JSON）。
      const fnSrc = op === 'styles' ? STYLES_FN_SRC : RULES_FN_SRC
      const out: any = await tab.cdp.send('Runtime.callFunctionOn', { objectId, functionDeclaration: `function(){ return (${fnSrc})(this) }`, returnByValue: true } as any) as any
      s.toolCalls++
      return { op, ref: sel, ...(out?.result?.value ?? { note: '无法读取' }) }
    }
    if (op === 'html') {
      const out: any = await tab.cdp.send('Runtime.callFunctionOn', { objectId, functionDeclaration: `function(){ return (${HTML_FN_SRC})(this) }`, returnByValue: true } as any) as any
      s.toolCalls++
      return { op, ref: sel, html: out?.result?.value?.html ?? '', truncated: !!out?.result?.value?.truncated, tag: out?.result?.value?.tag }
    }
    // outline（@eN）
    const depth = Math.max(0, Math.min(Number(opts.depth ?? 3) || 3, 8))
    const out: any = await tab.cdp.send('Runtime.callFunctionOn', { objectId, functionDeclaration: `function(){ return (${OUTLINE_FN_SRC})(this, ${depth}) }`, returnByValue: true } as any) as any
    s.toolCalls++
    return { op, ref: sel, ...(out?.result?.value ?? { lines: [] }) }
  }
  // selector 路径：主世界 evaluate
  if (op === 'html') {
    const r = await tab.page.evaluate((arg: { sel: string; fn: string }) => {
      const el = document.querySelector(arg.sel); if (!el) return null
      const f = (0, eval)('(' + arg.fn + ')'); return f(el)
    }, { sel, fn: HTML_FN_SRC }).catch(() => null)
    if (!r) throw new BrowserError(ErrorCodes.NOT_FOUND, `找不到元素：${sel}`)
    s.toolCalls++
    return { op, selector: sel, ...r }
  }
  if (op === 'styles' || op === 'rules') {
    const fn = op === 'styles' ? STYLES_FN_SRC : RULES_FN_SRC
    const r = await tab.page.evaluate((arg: { sel: string; fn: string }) => {
      const el = document.querySelector(arg.sel); if (!el) return null
      const f = (0, eval)('(' + arg.fn + ')'); return f(el)
    }, { sel, fn }).catch(() => null)
    if (!r) throw new BrowserError(ErrorCodes.NOT_FOUND, `找不到元素：${sel}`)
    s.toolCalls++
    return { op, selector: sel, ...r }
  }
  // outline
  const depth = Math.max(0, Math.min(Number(opts.depth ?? 3) || 3, 8))
  const r = await tab.page.evaluate((arg: { sel: string; fn: string; depth: number }) => {
    const el = document.querySelector(arg.sel); if (!el) return null
    const f = (0, eval)('(' + arg.fn + ')'); return f(el, arg.depth)
  }, { sel, fn: OUTLINE_FN_SRC, depth }).catch(() => null)
  if (!r) throw new BrowserError(ErrorCodes.NOT_FOUND, `找不到元素：${sel}`)
  s.toolCalls++
  return { op, selector: sel, ...r }
}

/** 页面内函数（序列化为字符串后在主世界/对象句柄上执行）。 */
const HTML_FN_SRC = `function (el) {
  var clone = el.cloneNode(true);
  var inputs = el.querySelectorAll ? el.querySelectorAll('input') : [];
  try {
    var orig = el.querySelectorAll('input');
    for (var i = 0; i < orig.length; i++) {
      var o = orig[i], c = clone.querySelectorAll('input')[i];
      if (!c) continue;
      if ((o.type || '').toLowerCase() === 'password') { c.setAttribute('value', '••••') } else if (o.value) { c.setAttribute('value', String(o.value).slice(0, 200)) }
    }
    if (el.tagName === 'INPUT') { var t = clone; if ((el.type||'').toLowerCase()==='password') t.setAttribute('value','••••'); else if (el.value) t.setAttribute('value', String(el.value).slice(0,200)) }
  } catch (e) {}
  var html = clone.outerHTML || '';
  var truncated = html.length > 2000;
  if (truncated) html = html.slice(0, 2000) + '…（截断，共 ' + (clone.outerHTML || '').length + ' 字）';
  return { html: html, truncated: truncated, tag: String(el.tagName || '').toLowerCase() };
}`

const STYLES_FN_SRC = `function (el) {
  var cs = getComputedStyle(el);
  var keys = ${JSON.stringify(DOM_STYLE_KEYS)};
  var styles = {};
  for (var i = 0; i < keys.length; i++) styles[keys[i]] = cs.getPropertyValue(keys[i]);
  var r = el.getBoundingClientRect();
  var box = { x: Math.round(r.left*10)/10, y: Math.round(r.top*10)/10, w: Math.round(r.width*10)/10, h: Math.round(r.height*10)/10 };
  var extra = {};
  ['padding-top','padding-right','padding-bottom','padding-left','margin-top','margin-right','margin-bottom','margin-left','border-top-width','border-right-width','border-bottom-width','border-left-width'].forEach(function(k){ extra[k] = cs.getPropertyValue(k) });
  return { styles: styles, box: box, boxModel: extra, visible: !(cs.display==='none'||cs.visibility==='hidden'||r.width<=0||r.height<=0) };
}`

const RULES_FN_SRC = `function (el) {
  var out = []; var sheets = 0; var unreadable = 0;
  try { sheets = document.styleSheets.length } catch (e) {}
  for (var i = 0; i < document.styleSheets.length; i++) {
    var rules; try { rules = document.styleSheets[i].cssRules } catch (e) { unreadable++; continue }
    if (!rules) continue;
    (function walk(rs, href) {
      for (var j = 0; j < rs.length; j++) {
        var rule = rs[j];
        if (!rule.selectorText) { if (rule.cssRules) walk(rule.cssRules, href); continue }
        var matched = false; try { matched = el.matches(rule.selectorText) } catch (e) { matched = false }
        if (matched) out.push({ selector: rule.selectorText.slice(0, 160), style: String(rule.style && rule.style.cssText || '').slice(0, 400), sheet: href || ('#' + i) });
      }
    })(rules, document.styleSheets[i].href);
    if (out.length > 40) break;
  }
  return { matchCount: out.length, rules: out.slice(0, 40), sheets: sheets, unreadableSheets: unreadable };
}`

const OUTLINE_FN_SRC = `function (el, depth) {
  var lines = [];
  function tagOf(n) {
    var t = String(n.tagName || '').toLowerCase();
    var id = n.id ? '#' + n.id : '';
    var cls = '';
    try { var c = String(n.getAttribute && n.getAttribute('class') || '').trim().split(/\\s+/).filter(function(x){return x && x.length < 40}).slice(0, 2).join('.'); if (c) cls = '.' + c } catch (e) {}
    var extra = '';
    try { if (n.getAttribute && n.getAttribute('role')) extra += '[role=' + n.getAttribute('role') + ']' } catch (e) {}
    return t + id + cls + extra;
  }
  function walk(n, d) {
    if (lines.length >= 200) return;
    var pad = new Array(d + 1).join('  ');
    var txt = '';
    try { if (n.childElementCount === 0) txt = ' — ' + String(n.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 60) } catch (e) {}
    var r = null; try { r = n.getBoundingClientRect(); } catch (e) {}
    var vis = r ? (r.width > 0 && r.height > 0) : false;
    lines.push(pad + tagOf(n) + (vis ? '' : ' [hidden]') + txt);
    if (d >= depth) return;
    for (var i = 0; i < n.children.length; i++) walk(n.children[i], d + 1);
  }
  walk(el, 0);
  return { lines: lines, total: lines.length };
}`

/** browser_storage：Application 面板视图（cookies / local / session；写操作过确认闸门）。 */
proto.storage = async function (sessionId: string, opts: { op?: 'cookies' | 'local' | 'session' | 'set' | 'delete' | 'clear'; kind?: 'local' | 'session'; key?: string; value?: string; domain?: string; url?: string; tab?: TabId; approved?: boolean }) {
  const s = await this.ensure(sessionId)
  const tab = this.tab(s, opts.tab)
  const op = opts.op ?? 'cookies'
  const clip = (v: any, n = 200) => { const t = String(v ?? ''); return t.length > n ? t.slice(0, n) + '…' : t }
  if (op === 'cookies') {
    const all: any[] = await (s.context as any).cookies(opts.url ? [opts.url] : opts.domain ? ['http://' + opts.domain, 'https://' + opts.domain] : undefined).catch(() => [])
    const items = all.slice(0, 100).map((c: any) => ({ name: String(c.name).slice(0, 80), domain: String(c.domain), path: c.path || '/', httpOnly: !!c.httpOnly, secure: !!c.secure, sameSite: c.sameSite || '', expires: c.expires, value: clip(c.value, 200) }))
    s.toolCalls++
    return { op, count: all.length, items }
  }
  if (op === 'local' || op === 'session') {
    const items = await tab.page.evaluate((k: string) => {
      try { const st = (k === 'session' ? window.sessionStorage : window.localStorage); const out: any[] = []; for (let i = 0; i < st.length; i++) { const key = st.key(i); if (key === null) continue; out.push({ key: key.slice(0, 100), value: String(st.getItem(key) ?? '').slice(0, 200) }) } return out } catch (e) { return [] }
    }, op).catch(() => [])
    s.toolCalls++
    return { op, origin: (() => { try { return new URL(tab.page.url()).origin } catch { return '' } })(), count: items.length, items }
  }
  // 写操作：确认闸门（与 eval 同一条 requestConfirm）
  if (!opts.approved) {
    const hit = { type: 'storage', summary: `修改页面存储：${op}${opts.key ? ' ' + opts.key : ''}${opts.value !== undefined ? ' = ' + clip(opts.value, 60) : ''}`, rule: 'storage-write' }
    const r = await (this as any).requestConfirm(s, hit, 0, { type: 'storage', ...opts })
    if (!r.approved) {
      tab.journal.push('action', `confirm denied: storage ${op}`)
      return { status: 'needs_confirmation', confirm: r.confirm ?? { requestId: '', stepIndex: 0, type: 'storage', summary: hit.summary, rule: hit.rule, remembered: r.auto } }
    }
    tab.journal.push('action', `confirm approved: storage ${op}`)
  }
  const kind = opts.kind ?? 'local'
  if (!opts.key && op !== 'clear') throw new BrowserError(ErrorCodes.BAD_PARAMS, '需要 key')
  const done = await tab.page.evaluate((arg: { op: string; kind: string; key: string; value: string }) => {
    try {
      const st = (arg.kind === 'session' ? window.sessionStorage : window.localStorage)
      if (arg.op === 'set') { st.setItem(arg.key, arg.value); return { ok: true, key: arg.key, value: String(st.getItem(arg.key) ?? '').slice(0, 200) } }
      if (arg.op === 'delete') { st.removeItem(arg.key); return { ok: true, deleted: arg.key } }
      if (arg.op === 'clear') { st.clear(); return { ok: true, cleared: arg.kind } }
      return { ok: false }
    } catch (e: any) { return { ok: false, error: String(e && e.message || e) } }
  }, { op, kind, key: String(opts.key ?? ''), value: String(opts.value ?? '') }).catch((e: any) => ({ ok: false, error: String(e?.message ?? e) }))
  s.toolCalls++
  return { op, kind, ...done }
}

/** browser_perf：Performance 面板视图（metrics / navigation / resources）。 */
proto.perf = async function (sessionId: string, opts: { op?: 'metrics' | 'navigation' | 'resources'; tab?: TabId; top?: number }) {
  const s = await this.ensure(sessionId)
  const tab = this.tab(s, opts.tab)
  const op = opts.op ?? 'metrics'
  if (op === 'metrics') {
    try { if (!(tab as any).perfEnabled) { await tab.cdp.send('Performance.enable' as any, { timeDomain: 'timeTicks' } as any); (tab as any).perfEnabled = true } } catch { /* ignore */ }
    const r: any = await tab.cdp.send('Performance.getMetrics' as any).catch((e: any) => { throw new BrowserError(ErrorCodes.INTERNAL, `Performance.getMetrics 失败：${String(e?.message ?? e).slice(0, 160)}`) })
    const m: Record<string, number> = {}
    for (const x of r?.metrics ?? []) if (typeof x.value === 'number') m[String(x.name)] = Math.round(x.value * 100) / 100
    const pick: Record<string, number> = {}
    for (const k of ['Nodes', 'Documents', 'JSHeapUsedSize', 'JSHeapTotalSize', 'LayoutCount', 'RecalcStyleCount', 'LayoutDuration', 'RecalcStyleDuration', 'ScriptDuration', 'TaskDuration', 'Timestamp']) if (k in m) pick[k] = m[k]
    s.toolCalls++
    return { op, metrics: pick }
  }
  if (op === 'navigation') {
    const r = await tab.page.evaluate(() => {
      const n: any = (performance.getEntriesByType('navigation') as any[])[0] || {}
      const fcp: any = (performance.getEntriesByName('first-contentful-paint') as any[])[0]
      const out: any = {}
      for (const k of ['startTime', 'domContentLoadedEventEnd', 'loadEventEnd', 'responseEnd', 'requestStart', 'domInteractive', 'duration', 'transferSize']) if (typeof n[k] === 'number') out[k] = Math.round(n[k])
      if (fcp) out.firstContentfulPaint = Math.round(fcp.startTime)
      return out
    }).catch(() => ({}))
    s.toolCalls++
    return { op, timing: r }
  }
  // resources
  const top = Math.max(1, Math.min(Number(opts.top ?? 10) || 10, 50))
  const r = await tab.page.evaluate((n: number) => {
    const list: any[] = performance.getEntriesByType('resource') as any[]
    const items = list.map((e: any) => ({ name: String(e.name || '').slice(0, 160), type: String(e.initiatorType || ''), duration: Math.round(e.duration || 0), transferSize: e.transferSize || 0 })).sort((a, b) => (b.duration - a.duration) || (b.transferSize - a.transferSize)).slice(0, n)
    return { total: list.length, items }
  }, top).catch(() => ({ total: 0, items: [] }))
  s.toolCalls++
  return { op, ...r }
}

  /** browser_assert：断言页面状态（不抛错，返回 {ok, checks, message}）。U30：no_console_errors / no_failed_requests / target 定位器；失败时自动生成证据包。 */
  proto.assert = async function (sessionId: string, opts: { ref?: string; selector?: string; target?: any; url?: string; text?: string; value?: string; visible?: boolean; checked?: boolean; count?: number; no_console_errors?: boolean; no_failed_requests?: boolean; include_report?: boolean; tab?: TabId }) {
    const s = await this.ensure(sessionId)
    const tab = this.tab(s, opts.tab)
    const r = await runChecks(tab, { ref: opts.ref, selector: opts.selector, target: opts.target, url: opts.url, text: opts.text, value: opts.value, visible: opts.visible, checked: opts.checked, count: opts.count, no_console_errors: opts.no_console_errors, no_failed_requests: opts.no_failed_requests })
    s.toolCalls++
    if (r.ok || opts.include_report === false) return r
    let report: { path: string; md: string; screenshot?: string } | undefined
    try {
      report = await buildEvidence(tab, { checks: r.checks, message: r.message, sessionId, sid: tab.snapshot?.sid, title: (tab.page as any)._lastTitle ?? '' })
    } catch { /* 证据包失败不影响断言结果 */ }
    return { ...r, ...(report ? { report } : {}) }
  }

  /** browser_env：环境模拟（DevTools 设备/网络/媒体模拟）。无参→当前状态；有参→设置当前 tab。 */
  proto.env = async function (sessionId: string, opts: { viewport?: { width: number; height: number }; user_agent?: string; locale?: string; timezone?: string; color_scheme?: 'light' | 'dark' | 'no-preference'; offline?: boolean; throttle?: { downloadKbps?: number; uploadKbps?: number; latencyMs?: number }; http_auth?: { username: string; password: string }; clear_http_auth?: boolean; tab?: TabId }) {
    const s = await this.ensure(sessionId)
    const tab = this.tab(s, opts.tab)
    const any = ['viewport', 'user_agent', 'locale', 'timezone', 'color_scheme', 'offline', 'throttle', 'http_auth', 'clear_http_auth'].some((k) => (opts as any)[k] !== undefined)
    if (any) {
      try {
        if (opts.viewport) {
          const w = Math.max(100, Math.min(5000, Math.round(Number(opts.viewport.width) || 0)))
          const h = Math.max(100, Math.min(5000, Math.round(Number(opts.viewport.height) || 0)))
          if (w >= 100 && h >= 100) { await (tab.page as any).setViewportSize({ width: w, height: h }); (s as any).envViewport = { width: w, height: h } }
        }
        if (opts.user_agent !== undefined) {
          const ua = String(opts.user_agent)
          if (ua) await tab.cdp.send('Emulation.setUserAgentOverride' as any, { userAgent: ua } as any)
          else await tab.cdp.send('Emulation.setUserAgentOverride' as any, { userAgent: '' } as any).catch(() => {})
          ;(s as any).envUserAgent = ua || undefined
        }
        if (opts.locale !== undefined) {
          try { await tab.cdp.send('Emulation.setLocaleOverride' as any, { locale: String(opts.locale) } as any) } catch (e: any) { throw new BrowserError(ErrorCodes.INTERNAL, `setLocaleOverride 失败：${String(e?.message ?? e).slice(0, 120)}`) }
          ;(s as any).envLocale = String(opts.locale)
        }
        if (opts.timezone !== undefined) {
          try { await tab.cdp.send('Emulation.setTimezoneOverride' as any, { timezoneId: String(opts.timezone) } as any) } catch (e: any) { throw new BrowserError(ErrorCodes.INTERNAL, `setTimezoneOverride 失败：${String(e?.message ?? e).slice(0, 120)}`) }
          ;(s as any).envTimezone = String(opts.timezone)
        }
        if (opts.color_scheme !== undefined) {
          const cs = opts.color_scheme === 'light' || opts.color_scheme === 'dark' ? opts.color_scheme : null
          await tab.page.emulateMedia({ colorScheme: cs as any }).catch(() => {})
        }
        if (opts.offline !== undefined) {
          const off = !!opts.offline
          await tab.cdp.send('Network.emulateNetworkConditions' as any, { offline: off, latency: 0, downloadThroughput: off ? 0 : -1, uploadThroughput: off ? 0 : -1 } as any)
          ;(s as any).envOffline = off
        }
        if (opts.throttle !== undefined) {
          const t = opts.throttle ?? {}
          const dl = Math.max(0, Number(t.downloadKbps ?? 0)) * 1024 / 8
          const ul = Math.max(0, Number(t.uploadKbps ?? 0)) * 1024 / 8
          const lat = Math.max(0, Number(t.latencyMs ?? 0))
          await tab.cdp.send('Network.emulateNetworkConditions' as any, { offline: false, latency: lat, downloadThroughput: dl > 0 ? dl : -1, uploadThroughput: ul > 0 ? ul : -1 } as any)
          ;(s as any).envThrottle = { downloadKbps: t.downloadKbps, uploadKbps: t.uploadKbps, latencyMs: lat }
        }
        if (opts.http_auth) {
          try { await (s.context as any).setHTTPCredentials({ username: String(opts.http_auth.username), password: String(opts.http_auth.password) }) } catch (e: any) { throw new BrowserError(ErrorCodes.INTERNAL, `setHTTPCredentials 失败：${String(e?.message ?? e).slice(0, 120)}`) }
          ;(s as any).envHttpAuth = true
        }
        if (opts.clear_http_auth) {
          try { await (s.context as any).setHTTPCredentials(null) } catch { /* ignore */ }
          ;(s as any).envHttpAuth = false
        }
      } catch (e: any) {
        if (e instanceof BrowserError) throw e
        throw new BrowserError(ErrorCodes.INTERNAL, `browser_env 设置失败：${String(e?.message ?? e).slice(0, 160)}`)
      }
      s.toolCalls++
    }
    const vp = (tab.page as any).viewportSize?.() ?? null
    let ua = ''
    try { ua = await tab.page.evaluate(() => navigator.userAgent) } catch { /* ignore */ }
    let colorScheme = ''
    try { colorScheme = await tab.page.evaluate(() => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) } catch { /* ignore */ }
    let tz = ''
    try { tz = await tab.page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone) } catch { /* ignore */ }
    let locale = ''
    try { locale = await tab.page.evaluate(() => navigator.language) } catch { /* ignore */ }
    return { viewport: vp, userAgent: ua.slice(0, 300), locale, timezone: tz, colorScheme, offline: !!(s as any).envOffline, throttle: (s as any).envThrottle ?? null, httpAuth: !!(s as any).envHttpAuth }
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

  /** ---- U19：表单语义层（browser_forms）---- */
  proto.forms = async function (sessionId: string, opts: { op?: 'list' | 'fill' | 'validate'; values?: any; form?: number; tab?: TabId }) {
    const s = await this.ensure(sessionId)
    const tab = this.tab(s, opts.tab)
    const op = opts.op ?? 'list'
    const frameId = (await tab.cdp.send('Page.getFrameTree')).frameTree.frame.id
    const world = tab.snapshot?.isolatedWorlds.get(frameId) ?? (await tab.cdp.send('Page.createIsolatedWorld', { frameId, worldName: 'dsh-aib-forms', grantUniveralAccess: false } as any)).executionContextId
    const evalIn = async (expr: string, returnByValue = true) => {
      const r = (await tab.cdp.send('Runtime.evaluate', { contextId: world, expression: expr, returnByValue, awaitPromise: true } as any)) as any
      if (r?.exceptionDetails) throw new BrowserError(ErrorCodes.INTERNAL, `表单脚本出错：${String(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text ?? '').slice(0, 300)}`)
      return r?.result
    }
    // @eN 匹配：见 attachRefs（按快照 refs 的 role + name）
    const info: any = (await evalIn(`(${FORMS_FN})(${JSON.stringify(op === 'fill' ? 'list' : op)})`))?.value ?? { forms: [], signals: {}, hints: [] }
    // 给字段挂 @eN：按「快照 role + 归一化 name 子串」匹配；同名时先用 phrase 精确”，再用同序号兜底
    const attachRefs = (fields: any[]) => {
      if (!tab.snapshot) return
      const refs = [...tab.snapshot.refs.values()]
      const used = new Set<string>()
      const nrm = (s: any) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase().replace(/[:：]\s*$/, '')
      const roleOfField = (f: any) => f.tag === 'select' ? (f.multiple ? 'listbox' : 'combobox') : f.tag === 'textarea' ? 'textbox' : f.type === 'checkbox' ? 'checkbox' : f.type === 'radio' ? 'radio' : f.type === 'submit' || f.type === 'button' ? 'button' : 'textbox'
      for (const f of fields) {
        const role = roleOfField(f)
        const cands = refs.filter((e) => e.role === role && !used.has(e.ref))
        const keys = [f.label, f.placeholder, f.name, f.id].filter(Boolean).map(nrm).filter(Boolean)
        let hit: string | undefined
        for (const k of keys) { const m = cands.filter((e) => { const n = nrm(e.name); return n && (n === k || n.startsWith(k)) }); if (m.length === 1) { hit = m[0].ref; break } }
        if (!hit) for (const k of keys) { const m = cands.filter((e) => nrm(e.name).includes(k)); if (m.length === 1) { hit = m[0].ref; break } }
        if (hit) { f.ref = hit; used.add(hit) }
      }
    }
    for (const f of info.forms ?? []) attachRefs(f.fields ?? [])
    if (op === 'list' || op === 'validate') {
      s.toolCalls++
      return { op, ...info }
    }
    // op === 'fill'：按 label/name 匹配，归一化比对（精确优先，其次包含）
    const valuesIn: any = opts.values ?? {}
    const entries: Array<{ key: string; value: any }> = Array.isArray(valuesIn)
      ? valuesIn.map((x: any) => ({ key: String(x.label ?? x.name ?? x.ref ?? ''), value: x.value }))
      : Object.entries(valuesIn).map(([k, v]) => ({ key: String(k), value: v }))
    if (!entries.length) throw new BrowserError(ErrorCodes.BAD_PARAMS, 'browser_forms fill 需要 values（{label: value} 或 [{label|name|ref, value}]）')
    // 取句柄（隔离世界 window.__aibf[i]）+ 字段描述
    const ptrs: any[] = (await evalIn(`(${FORM_POINTERS_FN})()`))?.value ?? []
    const normL = (x: any) => String(x ?? '').replace(/\s+/g, ' ').trim().toLowerCase().replace(/[:：]$/, '')
    const filled: Array<{ label?: string; name?: string; key: string; ok: boolean; reason?: string }> = []
    const steps = await import('./act/steps.ts')
    for (const e of entries) {
      const k = normL(e.key)
      // 匹配顺序：label 精确 → name/id 精确 → label 包含（双向）→ label 首段包含
      const kBase = k.replace(/\s*[*＊]$/, '').trim()
      const labelHit = (p: any) => { const L = normL(p.label); return L && (L === k || L === kBase) }
      let idx = ptrs.findIndex(labelHit)
      if (idx < 0) idx = ptrs.findIndex((p) => normL(p.name) === k || normL(p.id) === k)
      if (idx < 0) idx = ptrs.findIndex((p) => { const L = normL(p.label); return L && k && (L.includes(k) || k.includes(L)) })
      if (idx < 0) idx = ptrs.findIndex((p) => { const L = normL(p.label).replace(/\s*[*＊].*$/, ''); return L && kBase && (L === kBase || L.includes(kBase)) })
      if (idx < 0) { filled.push({ key: e.key, ok: false, reason: '找不到字段' }); continue }
      const p = ptrs[idx]
      const objRes = (await evalIn(`window.__aibf[${idx}]`, false))
      const objectId: string | undefined = objRes?.objectId
      if (!objectId) { filled.push({ label: p.label, name: p.name, key: e.key, ok: false, reason: '无法取得字段句柄' }); continue }
      try {
        if (p.type === 'checkbox' || p.type === 'radio') {
          await steps.checkObjectByHandle(tab, objectId, !!e.value)
        } else if (p.type === 'select') {
          await steps.selectObjectByHandle(tab, objectId, String(e.value ?? ''))
        } else {
          await steps.fillObjectByHandle(tab, objectId, String(e.value ?? ''), 'fill')
        }
        filled.push({ label: p.label || undefined, name: p.name || undefined, key: e.key, ok: true })
      } catch (err: any) {
        filled.push({ label: p.label || undefined, name: p.name || undefined, key: e.key, ok: false, reason: String(err?.message ?? err).slice(0, 200) })
      }
    }
    s.toolCalls++
    return { op, ok: filled.every((x) => x.ok), filled, url: tab.page.url() }
  }

  /** ---- U26：语义数据抽取（browser_extract）---- */
  proto.extract = async function (sessionId: string, opts: { op?: 'jsonld' | 'meta' | 'feeds' | 'tables' | 'table' | 'fields'; index?: number; fields?: any; within?: string; save?: boolean | string; format?: 'json' | 'csv'; tab?: TabId }) {
    const s = await this.ensure(sessionId)
    const tab = this.tab(s, opts.tab)
    const op = opts.op ?? 'meta'
    const frameId = (await tab.cdp.send('Page.getFrameTree')).frameTree.frame.id
    const world = tab.snapshot?.isolatedWorlds.get(frameId) ?? (await tab.cdp.send('Page.createIsolatedWorld', { frameId, worldName: 'dsh-aib-extract', grantUniveralAccess: false } as any)).executionContextId
    const evalIn = async (expr: string) => {
      const r = (await tab.cdp.send('Runtime.evaluate', { contextId: world, expression: expr, returnByValue: true, awaitPromise: true } as any)) as any
      if (r?.exceptionDetails) throw new BrowserError(ErrorCodes.INTERNAL, `抽取脚本出错：${String(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text ?? '').slice(0, 300)}`)
      return r?.result?.value
    }
    const clip = (v: any, n = 16384) => { const j = JSON.stringify(v); if (j.length <= n) return v; return { truncated: true, preview: j.slice(0, n) } }
    let data: any
    if (op === 'jsonld') data = await evalIn(`(${EXTRACT_JSONLD_FN})()`)
    else if (op === 'meta') data = await evalIn(`(${EXTRACT_META_FN})()`)
    else if (op === 'feeds') data = await evalIn(`(${EXTRACT_FEEDS_FN})()`)
    else if (op === 'tables') {
      const t: any = await evalIn(`(${EXTRACT_TABLES_FN})()`)
      data = (t ?? []).map((x: any, i: number) => ({ index: i, caption: x.caption || '', headers: x.rows?.[0] ?? [], rows: Math.max(0, (x.rows?.length ?? 0) - 1), cols: (x.rows?.[0]?.length ?? 0) }))
    } else if (op === 'table') {
      const within = opts.within ? String(opts.within).replace(/^@.*$/, '__NAV__') : ''
      if (opts.within && String(opts.within).startsWith('@')) throw new BrowserError(ErrorCodes.BAD_PARAMS, 'table 的 within 暂只支持 CSS 选择器')
      const t: any = await evalIn(`(() => { const t = (${EXTRACT_TABLES_FN})(); ${within ? `const root = document.querySelector(${JSON.stringify(within)}); if (!root) return null;` : ''} return t[${Number(opts.index ?? 0)}] ?? null })()`)
      if (within && t === null) throw new BrowserError(ErrorCodes.NOT_FOUND, `找不到 within 选择器：${opts.within}`)
      if (!t) throw new BrowserError(ErrorCodes.NOT_FOUND, `没有第 ${Number(opts.index ?? 0)} 个表格（共 ${((await evalIn(`(${EXTRACT_TABLES_FN})()`)) ?? []).length} 个）`)
      data = { headers: t.rows?.[0] ?? [], rows: (t.rows ?? []).slice(1), caption: t.caption || '' }
    } else if (op === 'fields') {
      if (!opts.fields || typeof opts.fields !== 'object') throw new BrowserError(ErrorCodes.BAD_PARAMS, 'fields 抽取需要 fields：{name: {selector, attr?, regex?, all?}}')
      if (opts.within && String(opts.within).startsWith('@')) throw new BrowserError(ErrorCodes.BAD_PARAMS, 'fields 的 within 暂只支持 CSS 选择器')
      const r = await evalIn(`(${EXTRACT_FIELDS_FN})(${JSON.stringify({ fields: opts.fields, within: opts.within ? String(opts.within) : '' })})`)
      if (!r?.ok) throw new BrowserError(r?.reason?.startsWith('bad selector') ? ErrorCodes.BAD_PARAMS : ErrorCodes.NOT_FOUND, `fields 抽取失败：${r?.reason ?? '未知'}${r?.field ? `（字段 ${r.field}）` : ''}`)
      data = { rows: r.rows, counts: r.counts }
    } else throw new BrowserError(ErrorCodes.BAD_PARAMS, `未知 op：${op}`)
    const out: any = { op, url: tab.page.url(), data: clip(data) }
    // 落盘（save）：<data>/exports/<op>-<ts>.<ext> 或用户文件名（净化路径分隔符）
    if (opts.save) {
      let rows: any[] | undefined, headers: string[] | undefined
      if (op === 'table') { headers = data.headers; rows = [data.headers, ...data.rows] }
      else if (op === 'fields') { rows = data.rows; const ks = new Set<string>(); for (const r of rows ?? []) for (const k of Object.keys(r ?? {})) ks.add(k); headers = [...ks] }
      else if (op === 'tables') { rows = data; headers = ['index', 'caption', 'headers', 'rows', 'cols'] }
      const csv = (opts.format ?? (op === 'table' || op === 'fields' || op === 'tables' ? 'json' : 'json')) === 'csv'
      const ext = csv ? 'csv' : 'json'
      let fname: string
      if (typeof opts.save === 'string' && opts.save.trim()) {
        // 去路径分隔符、去前导点（避免隐藏文件 / `..`），保留中英文数字与 -_.
        fname = opts.save.trim().replace(/[^\w.\-]+/g, '_').replace(/^\.+/, '').slice(0, 80) || op
        if (!/\.(json|csv)$/i.test(fname)) fname += '.' + ext
      } else fname = `${op}-${Date.now()}.${ext}`
      const dir = ensureDir(paths().exports)
      if (fname.includes('..')) fname = fname.replace(/\.\.+/g, '.')
      const outPath = join(dir, fname)
      let content = ''
      if (csv && rows) {
        const esc = (v: any) => { const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s }
        const head = headers && headers.length ? headers : [...new Set((rows as any[]).flatMap((r: any) => Object.keys(r ?? {})))]
        content = (head.length ? [head, ...(rows as any[]).map((r: any) => Array.isArray(r) ? r : head.map((h) => r?.[h]))] : (rows as any[])).map((r: any[]) => (Array.isArray(r) ? r : [r]).map(esc).join(',')).join('\n')
      } else content = JSON.stringify(data, null, 1)
      if (Buffer.byteLength(content, 'utf8') > 2 * 1024 * 1024) throw new BrowserError(ErrorCodes.BAD_PARAMS, '导出内容超过 2MB 上限；先用 index / within / fields 限定范围')
      const { writeFileSync } = await import('node:fs')
      writeFileSync(outPath, content, 'utf8')
      out.saved = { path: outPath, bytes: Buffer.byteLength(content, 'utf8'), format: csv ? 'csv' : 'json' }
    }
    s.toolCalls++
    return out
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
