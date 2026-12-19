import { writeFileSync, readdirSync, statSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { paths, ensureDir } from './util/paths.ts'
import { consoleErrorsSinceNav, failedRequestsSinceNav } from './journal.ts'

export interface CheckRow { name: string; ok: boolean; expected: any; actual: any }
export interface CheckOpts {
  ref?: string; selector?: string; target?: any; url?: string; text?: string; value?: string
  visible?: boolean; checked?: boolean; count?: number
  no_console_errors?: boolean; no_failed_requests?: boolean
}
export interface CheckResult { ok: boolean; checks: CheckRow[]; message: string }

function urlMatch(target: string, pattern: string): boolean {
  if (!pattern) return true
  const m = pattern.match(/^\/(.+)\/([dgimsuvy]*)$/)
  if (m) { try { return new RegExp(m[1], m[2].includes('i') ? m[2] : m[2] + 'i').test(target) } catch { return false } }
  if (pattern.includes('*')) {
    const esc = pattern.split('*').map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')
    return new RegExp('^' + esc + '$').test(target)
  }
  return target === pattern || target.includes(pattern)
}

function hasCheck(o: CheckOpts): boolean {
  return ['url', 'text', 'selector', 'ref', 'target', 'visible', 'checked', 'value', 'count', 'no_console_errors', 'no_failed_requests'].some((k) => (o as any)[k] !== undefined && (o as any)[k] !== '')
}

/** 在目标元素上读 visible/checked/value：selector 走主世界，@eN 走快照 ref（隔离世界 objectId 的 callFunctionOn），target 走定位器。 */
async function readElementState(tab: any, o: CheckOpts): Promise<{ found: boolean; visible?: boolean; checked?: boolean; value?: string; matched?: any }> {
  const loc = o.target && typeof o.target === 'object' ? o.target : undefined
  if (loc) {
    const steps = await import('./act/steps.ts')
    const t: any = await steps.resolveLocator(tab, loc, 1200).catch((e: any) => e)
    if (t instanceof Error || !t) return { found: false }
    try {
      if (t.kind === 'oopif') {
        const info = await t.oopif.handle.evaluate((el: any) => {
          const r = el.getBoundingClientRect(); const cs = getComputedStyle(el)
          return { visible: !(cs.display === 'none' || cs.visibility === 'hidden' || r.width <= 0 || r.height <= 0), checked: (el.type === 'checkbox' || el.type === 'radio') ? !!el.checked : undefined, value: (el.value !== undefined && el.value !== null && String(el.tagName).match(/INPUT|TEXTAREA|SELECT/)) ? String(el.value) : undefined }
        }).catch(() => ({ found: false }))
        return { found: true, ...info, matched: t.matched }
      }
      const state = await steps.elementStateByObjectId(tab, t.objectId)
      return { found: true, ...state, matched: t.matched }
    } catch {
      return { found: false }
    }
  }
  const sel = o.selector || o.ref || ''
  if (!sel) return { found: false }
  if (sel.startsWith('@')) {
    try {
      const steps = await import('./act/steps.ts')
      const res: any = await steps.resolveRef(tab, sel)
      if (res.oopif) {
        const info = await res.oopif.handle.evaluate((el: any) => {
          const r = el.getBoundingClientRect(); const cs = getComputedStyle(el)
          return { visible: !(cs.display === 'none' || cs.visibility === 'hidden' || r.width <= 0 || r.height <= 0), checked: (el.type === 'checkbox' || el.type === 'radio') ? !!el.checked : undefined, value: (el.value !== undefined && el.value !== null && String(el.tagName).match(/INPUT|TEXTAREA|SELECT/)) ? String(el.value) : undefined }
        }).catch(() => ({ found: false }))
        return { found: true, ...info }
      }
      const state = await steps.elementStateByObjectId(tab, await steps.getObjectId(tab, res.entry, res.worldId))
      return { found: true, ...state }
    } catch {
      return { found: false }
    }
  }
  const res = await tab.page.evaluate((arg: { sel: string }) => {
    let el: any = null
    try { el = document.querySelector(arg.sel) } catch { el = null }
    if (!el) return { found: false }
    const r = el.getBoundingClientRect()
    const cs = getComputedStyle(el)
    const vis = !(cs.display === 'none' || cs.visibility === 'hidden' || r.width <= 0 || r.height <= 0)
    return { found: true, visible: vis, checked: (el.type === 'checkbox' || el.type === 'radio') ? !!el.checked : undefined, value: (el.value !== undefined && el.value !== null && String(el.tagName).match(/INPUT|TEXTAREA|SELECT/)) ? String(el.value) : undefined }
  }, { sel }).catch(() => ({ found: false } as any))
  return res
}

/**
 * 断言核心（browser_assert 与 browser_act 的 verify_after 共用）。
 * 不抛错；返回 { ok, checks, message }。条件至少一个，否则 BAD_PARAMS。
 */
export async function runChecks(tab: any, o: CheckOpts): Promise<CheckResult> {
  if (!hasCheck(o)) throw Object.assign(new Error('需要至少一个条件（text / url / selector / target / visible / checked / value / count / no_console_errors / no_failed_requests）'), { code: 'BAD_PARAMS' })
  const checks: CheckRow[] = []
  const add = (name: string, ok: boolean, expected: any, actual: any) => { checks.push({ name, ok, expected, actual }) }
  if (o.url !== undefined) {
    const cur = tab.page.url()
    add('url', urlMatch(cur, String(o.url)), o.url, cur)
  }
  if (o.text !== undefined) {
    const t = String(o.text)
    const has = await tab.page.evaluate((x: string) => (document.body?.innerText ?? '').includes(x), t).catch(() => false)
    add('text', has, t, has ? 'found' : 'not found')
  }
  const wantState = o.visible !== undefined || o.checked !== undefined || o.value !== undefined
  const selAny = o.selector || o.ref || o.target
  if (selAny && wantState) {
    const res = await readElementState(tab, o)
    if (o.visible !== undefined) add('visible', !!res.found && !!res.visible === !!o.visible, o.visible, res.found ? !!res.visible : 'element not found')
    if (o.checked !== undefined) add('checked', !!res.found && !!res.checked === !!o.checked, o.checked, res.found ? !!res.checked : 'element not found')
    if (o.value !== undefined) add('value', !!res.found && String(res.value ?? '') === String(o.value), o.value, res.found ? res.value : 'element not found')
  }
  if (o.count !== undefined) {
    let n = 0
    if (o.target && typeof o.target === 'object') {
      const steps = await import('./act/steps.ts')
      n = await steps.countLocator(tab, o.target).catch(() => 0)
    } else if (o.selector) {
      n = await tab.page.evaluate((x: string) => { try { return document.querySelectorAll(x).length } catch { return 0 } }, o.selector).catch(() => 0)
    }
    add('count', n === Number(o.count), Number(o.count), n)
  }
  if (o.no_console_errors) {
    const errs = consoleErrorsSinceNav(tab)
    add('no_console_errors', errs.length === 0, 0, errs.slice(-3).map((e) => ({ level: e.level, text: e.text.slice(0, 200), loc: e.loc })))
  }
  if (o.no_failed_requests) {
    const fails = failedRequestsSinceNav(tab)
    add('no_failed_requests', fails.length === 0, 0, fails.slice(-5).map((r) => ({ status: r.status ?? r.error, method: r.method, url: r.url })))
  }
  const ok = checks.every((c) => c.ok)
  const fmt = (v: any) => { try { const s = JSON.stringify(v); return s === undefined ? 'undefined' : s } catch { return String(v) } }
  return { ok, checks, message: ok ? '✓ 全部通过' : checks.filter((c) => !c.ok).map((c) => `✗ ${c.name}: 期望 ${fmt(c.expected)}，实际 ${fmt(c.actual).slice(0, 300)}`).join('；') }
}

/** 在超时内轮询 runChecks 直到 ok（verify_after 用）。 */
export async function runChecksUntil(tab: any, o: CheckOpts, timeoutMs = 5000): Promise<CheckResult> {
  const deadline = Date.now() + Math.max(0, Math.min(Number(timeoutMs) || 0, 60000))
  for (;;) {
    const r = await runChecks(tab, o)
    if (r.ok || Date.now() >= deadline) return r
    await new Promise((res) => setTimeout(res, 120))
  }
}

/** 证据包轮转：只保留最近 50 份 fail-*.md。 */
function rotateReports(dir: string, keep = 50): void {
  try {
    const files = readdirSync(dir).filter((f) => f.endsWith('-fail.md')).map((f) => ({ f, t: statSync(join(dir, f)).mtimeMs })).sort((a, b) => b.t - a.t)
    for (const x of files.slice(keep)) { try { unlinkSync(join(dir, x.f)); const j = join(dir, x.f.replace(/-fail\.md$/, '-fail.json')); try { unlinkSync(j) } catch { /* ignore */ } } catch { /* ignore */ } }
  } catch { /* ignore */ }
}

/**
 * U30 失败证据包：截图 + <data>/reports/<ts>-fail.md + .json。
 * 内容：checks、自上次导航以来的 console 错误与失败请求、最近 journal 摘要、当前 sid/status。
 */
export async function buildEvidence(tab: any, opts: { checks: CheckRow[]; message: string; sessionId?: string; sid?: string; title?: string }): Promise<{ path: string; md: string; screenshot?: string }> {
  const dirs = paths()
  ensureDir(dirs.reports); ensureDir(dirs.shots)
  const ts = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 15)
  const base = `${ts}-${Math.random().toString(36).slice(2, 6)}`
  const mdPath = join(dirs.reports, `${base}-fail.md`)
  const jsonPath = join(dirs.reports, `${base}-fail.json`)
  const shotPath = join(dirs.shots, `evidence-${base}.png`)
  let screenshot: string | undefined
  try { await tab.page.screenshot({ path: shotPath, type: 'png', timeout: 5000 }); screenshot = shotPath } catch { /* ignore */ }
  const consoleErrs = consoleErrorsSinceNav(tab).slice(-20).map((e: any) => ({ level: e.level, text: e.text.slice(0, 300), loc: e.loc, stack: e.stack?.slice(0, 300) }))
  const failedReqs = failedRequestsSinceNav(tab).slice(-20).map((r: any) => ({ status: r.status ?? r.error, method: r.method, url: r.url, resourceType: r.resourceType }))
  const recent = tab.journal.entries.slice(-10).map((e: any) => ({ seq: e.seq, kind: e.kind, text: e.text }))
  const url = tab.page.url()
  const report = {
    ts: Date.now(), sessionId: opts.sessionId, tab: tab.id, sid: opts.sid, url, title: opts.title ?? '', checks: opts.checks, message: opts.message,
    consoleErrors: consoleErrs, failedRequests: failedReqs, recentJournal: recent, screenshot,
  }
  try { writeFileSync(jsonPath, JSON.stringify(report, null, 2), 'utf8') } catch { /* ignore */ }
  const lines: string[] = []
  lines.push(`# 断言失败证据包 ${new Date(report.ts).toISOString()}`)
  lines.push(`URL: ${url}`)
  if (opts.title) lines.push(`标题: ${opts.title}`)
  lines.push(`tab=${tab.id} sid=${opts.sid ?? ''} session=${opts.sessionId ?? ''}`)
  lines.push('', '## 断言', ...opts.checks.map((c) => `- ${c.ok ? '✓' : '✗'} ${c.name}: 期望 ${JSON.stringify(c.expected)}，实际 ${JSON.stringify(c.actual).slice(0, 200)}`))
  lines.push('', `## Console 错误（自上次导航以来，${consoleErrs.length} 条）`)
  if (!consoleErrs.length) lines.push('- （无）')
  for (const e of consoleErrs) lines.push(`- [${e.level}] ${e.text.slice(0, 200)}${e.loc ? ` (${e.loc})` : ''}`)
  lines.push('', `## 失败请求（自上次导航以来，${failedReqs.length} 条）`)
  if (!failedReqs.length) lines.push('- （无）')
  for (const r of failedReqs) lines.push(`- ${r.method} ${r.url} → ${r.status}`)
  lines.push('', '## 最近事件')
  for (const e of recent) lines.push(`- #${e.seq} [${e.kind}] ${e.text.slice(0, 200)}`)
  if (screenshot) lines.push('', `截图: ${screenshot}`)
  const md = lines.join('\n')
  try { writeFileSync(mdPath, md, 'utf8') } catch { /* ignore */ }
  rotateReports(dirs.reports, 50)
  return { path: mdPath, md, ...(screenshot ? { screenshot } : {}) }
}
