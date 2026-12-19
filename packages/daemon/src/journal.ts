/**
 * 事件日志（browser journal）与网络观测：每个标签页一个环形缓冲 + 网络请求表。
 *
 * 数据来源（原始 CDP）：
 *  - Network.requestWillBeSent / responseReceived / loadingFailed / loadingFinished：请求列表（browser_net list）与失败/错误计数
 *  - Page.frameNavigated / navigatedWithinDocument：页面跳转
 *  - Page.javascriptDialogOpening：弹窗（同时也被 page.on('dialog') 记录）
 *  - Page.downloadWillBegin：下载开始
 *  - Runtime.consoleAPICalled（error/warning）与 Runtime.exceptionThrown：控制台报错
 *  - DOM.documentUpdated：DOM 更新（只计数，不写每一条）
 *
 * 事件都给 seq 单调递增，browser_events({since}) 返回增量。
 */
import type { PwCdp } from './kernel/kernel.ts'

export interface JournalEntry {
  seq: number
  ts: number
  kind: 'navigate' | 'dialog' | 'download' | 'console' | 'exception' | 'network' | 'dom' | 'action' | 'human'
  text: string
  /** console/exception 的结构化附加信息（browser_console 用）：level、stack 首行、源文件位置。 */
  meta?: { level?: string; stack?: string; loc?: string }
}

export interface NetRequest {
  seq: number
  id: string
  url: string
  method: string
  resourceType?: string
  status?: number
  error?: string
  failed?: boolean
  finished?: boolean
  ts: number
  /** 响应 mime 类型（responseReceived 里拿）。 */
  mime?: string
  /** 响应头（脱敏：set-cookie 掩码）。 */
  respHeaders?: Record<string, string>
  /** 请求头（脱敏：authorization/cookie 掩码）。 */
  reqHeaders?: Record<string, string>
  /** 请求体（POST data，截断 2KB）。 */
  postData?: string
  /** 响应体（detail with_body 时才去取，截断 8KB）。 */
  body?: string
  bodyTruncated?: boolean
  /** 是否被 mock 规则伪造的响应。 */
  mocked?: boolean
  /** 请求到响应头的耗时（ms）。 */
  durationMs?: number
}

/** mock 规则（browser_net mock）：命中则 Fetch.fulfillRequest 返回假响应。 */
export interface MockRule {
  pattern: string
  status?: number
  headers?: Record<string, string>
  body?: string
  delayMs?: number
}

/** rewrite 规则（browser_net rewrite）：命中则 Fetch.continueRequest 改 URL。 */
export interface RewriteRule {
  pattern: string
  url: string
}

/** URL 匹配：子串 / * 通配 / /正则/（与 browser_wait 的 url 匹配同规则）。 */
export function urlMatchPattern(target: string, pattern: string): boolean {
  if (!pattern) return true
  const m = pattern.match(/^\/(.+)\/([dgimsuvy]*)$/)
  if (m) { try { return new RegExp(m[1], m[2].includes('i') ? m[2] : m[2] + 'i').test(target) } catch { return false } }
  if (pattern.includes('*')) {
    const BS = String.fromCharCode(92)
    const esc = pattern.split('*').map((p) => p.replace(/[.+?^${}()|[]\/]/g, BS + '$&')).join('.*')
    return new RegExp('^' + esc + '$').test(target)
  }
  return target === pattern || target.includes(pattern)
}

export interface NetState {
  requests: Map<string, NetRequest>
  order: NetRequest[]
  /** 拦截规则（URL 子串匹配，来自 browser_net block） */
  blocked: string[]
  /** mock 规则（来自 browser_net mock） */
  mock: MockRule[]
  /** 改写规则（来自 browser_net rewrite） */
  rewrite: RewriteRule[]
  /** 最近一次请求活动（发出/响应/完成/失败）的时间戳，用于 network 空闲等待。 */
  lastActivityAt: number
  /** 最近一次主 frame 导航（或软导航）的时刻：U30/U28 用它界定「导航以来」的 console 错误与失败请求。 */
  navMark?: { ts: number; journalSeq: number; consoleSeq: number; netSeq: number }
}

const JOURNAL_MAX = 500
const NET_MAX = 300
const CONSOLE_MAX = 300

/** 一条结构化 console 记录（browser_console 输出）。 */
export interface ConsoleEntry {
  seq: number
  ts: number
  level: 'error' | 'warning' | 'log' | 'info' | 'debug' | 'exception'
  text: string
  /** 异常堆栈（前 4 行，含文件行号）；console 调用为 undefined。 */
  stack?: string
  /** 源位置，如 app.js:120 或 http://host/a.js:10:5。 */
  loc?: string
}

export function createJournal() {
  const entries: JournalEntry[] = []
  let seq = 0
  /** 全量 console 结构化记录（error/warning/log/info/debug 都收；与 journal 的 error/warning 摘要分开）。 */
  const consoleEntries: ConsoleEntry[] = []
  return {
    entries,
    consoleEntries,
    push(kind: JournalEntry['kind'], text: string, meta?: JournalEntry['meta']) {
      seq++
      entries.push(meta ? { seq, ts: Date.now(), kind, text, meta } : { seq, ts: Date.now(), kind, text })
      if (entries.length > JOURNAL_MAX) entries.splice(0, entries.length - JOURNAL_MAX)
      return seq
    },
    /** 记录一条 console 调用（结构化）。最多保留 CONSOLE_MAX 条，seq 与 journal 共享单调计数。 */
    pushConsole(c: Omit<ConsoleEntry, 'seq' | 'ts'>) {
      seq++
      const entry: ConsoleEntry = { seq, ts: Date.now(), ...c }
      consoleEntries.push(entry)
      if (consoleEntries.length > CONSOLE_MAX) consoleEntries.splice(0, consoleEntries.length - CONSOLE_MAX)
      return entry.seq
    },
    get cursor() {
      return seq
    },
    /** 全量 console 记录的当前游标（与 journal cursor 共享单调计数；navMark 用）。 */
    get consoleCursor() {
      return consoleEntries.length ? consoleEntries[consoleEntries.length - 1].seq : 0
    },
    /** 自 since 以来的条目（最多 limit 条）。 */
    since(since: number, limit: number, kinds?: string[]) {
      let items = entries.filter((e) => e.seq > since)
      if (kinds?.length) items = items.filter((e) => kinds.includes(e.kind))
      return { items: items.slice(0, limit), total: items.length }
    },
  }
}

export type Journal = ReturnType<typeof createJournal>

export function createNetState(): NetState {
  return { requests: new Map(), order: [], blocked: [], mock: [], rewrite: [], lastActivityAt: 0 }
}

/** 记录一次「导航」（主 frame 导航或同文档软导航）：U30/U28 的 console 错误 / 失败请求都只算这之后的。 */
function markNavigation(tab: { journal: Journal; net: NetState }): void {
  tab.net.navMark = { ts: Date.now(), journalSeq: tab.journal.cursor, consoleSeq: tab.journal.consoleCursor, netSeq: netSeq }
}

/** 自最近一次导航以来新产生的 console 错误/异常（no_console_errors 用）。 */
export function consoleErrorsSinceNav(tab: { journal: Journal; net: NetState }): ConsoleEntry[] {
  const since = tab.net.navMark?.consoleSeq ?? 0
  return tab.journal.consoleEntries.filter((c) => c.seq > since && (c.level === 'error' || c.level === 'exception'))
}

/** 自最近一次导航以来的失败请求：网络失败（failed）或 HTTP 状态 ≥ 400（mock 的 4xx 也算）。 */
export function failedRequestsSinceNav(tab: { journal: Journal; net: NetState }): NetRequest[] {
  const since = tab.net.navMark?.netSeq ?? 0
  return tab.net.order.filter((r) => r.seq > since && (r.failed || (r.status ?? 0) >= 400))
}

/** 当前在途请求数（发出但未完成/未失败，且 30s 内的）。 */
export function inflightRequests(tab: { net: NetState }): number {
  const now = Date.now()
  return tab.net.order.filter((r) => !r.finished && !r.failed && now - r.ts < 30000).length
}

let netSeq = 0

/** 订阅一个 tab 的 CDP 事件，写入 journal / net / pendingDialog / pendingDownload。 */
export function attachTabEvents(tab: {
  journal: Journal
  net: NetState
  pendingDialog?: { type: string; message: string; accepted: boolean }
  pendingDownload?: { suggestedFilename: string; path: string }
  onNavigate?: () => void
}, cdp: PwCdp): void {
  const j = tab.journal
  const cleanUrl = (u: string) => String(u || '').slice(0, 160)

  cdp.on('Network.requestWillBeSent' as any, (e: any) => {
    const p = e.params ?? e
    const req: NetRequest = {
      seq: ++netSeq,
      id: String(p.requestId ?? ''),
      url: cleanUrl(p.request?.url ?? ''),
      method: String(p.request?.method ?? 'GET'),
      resourceType: p.type,
      ts: Date.now(),
    }
    try {
      if (p.request?.headers) {
        const h: Record<string, string> = {}
        for (const [k, v] of Object.entries(p.request.headers)) {
          const lk = k.toLowerCase()
          h[k] = lk === 'authorization' || lk === 'cookie' ? '••••' : String(v).slice(0, 200)
        }
        req.reqHeaders = h
      }
      if (p.request?.postData) req.postData = String(p.request.postData).slice(0, 2048)
    } catch { /* ignore */ }
    tab.net.requests.set(req.id, req)
    tab.net.order.push(req)
    tab.net.lastActivityAt = Date.now()
    if (tab.net.order.length > NET_MAX) {
      const old = tab.net.order.splice(0, tab.net.order.length - NET_MAX)
      for (const o of old) if (tab.net.requests.get(o.id) === o) tab.net.requests.delete(o.id)
    }
    // 拦截规则：在请求发出前让代理回退（由 daemon 的 Fetch 层处理；这里只记一条）
    if (tab.net.blocked.some((pat) => req.url.includes(pat))) {
      j.push('network', `blocked ${req.method} ${req.url}`)
    }
  })
  cdp.on('Network.responseReceived' as any, (e: any) => {
    const p = e.params ?? e
    const req = tab.net.requests.get(String(p.requestId ?? ''))
    if (!req) return
    req.status = Number(p.response?.status ?? 0)
    req.resourceType = req.resourceType ?? p.type
    try {
      req.mime = String(p.response?.mimeType ?? '') || undefined
      req.durationMs = Date.now() - req.ts
      const rh: Record<string, string> = {}
      for (const [k, v] of Object.entries(p.response?.headers ?? {})) {
        rh[k] = k.toLowerCase() === 'set-cookie' ? '••••' : String(v).slice(0, 200)
      }
      req.respHeaders = rh
    } catch { /* ignore */ }
    tab.net.lastActivityAt = Date.now()
    if (req.status >= 400) j.push('network', `HTTP ${req.status} ${req.method} ${req.url}`)
  })
  cdp.on('Network.loadingFailed' as any, (e: any) => {
    const p = e.params ?? e
    const req = tab.net.requests.get(String(p.requestId ?? ''))
    if (!req) return
    req.failed = true
    req.error = String(p.errorText ?? 'failed')
    tab.net.lastActivityAt = Date.now()
    // 被拦截（Fetch 回退）与正常取消分开记
    if (req.error === 'Failed') j.push('network', `failed ${req.method} ${req.url} (${req.error})`)
  })
  cdp.on('Network.loadingFinished' as any, (e: any) => {
    const p = e.params ?? e
    const req = tab.net.requests.get(String(p.requestId ?? ''))
    if (req) req.finished = true
    tab.net.lastActivityAt = Date.now()
  })
  cdp.on('Page.frameNavigated' as any, (e: any) => {
    const p = e.params ?? e
    const frame = p.frame ?? {}
    if (frame.parentId) return // 只记主 frame 导航
    j.push('navigate', `→ ${cleanUrl(frame.url)}`)
    markNavigation(tab)
    tab.onNavigate?.()
  })
  cdp.on('Page.navigatedWithinDocument' as any, (e: any) => {
    const p = e.params ?? e
    j.push('navigate', `# ${cleanUrl(p.url)}`)
    markNavigation(tab)
  })
  cdp.on('Page.javascriptDialogOpening' as any, (e: any) => {
    const p = e.params ?? e
    j.push('dialog', `${p.type}: ${String(p.message ?? '').slice(0, 120)}`)
  })
  cdp.on('Page.downloadWillBegin' as any, (e: any) => {
    const p = e.params ?? e
    j.push('download', `${p.suggestedFilename ?? 'download'}`)
  })
  cdp.on('Runtime.consoleAPICalled' as any, (e: any) => {
    const p = e.params ?? e
    const level = String(p.type ?? 'log')
    const text = (p.args ?? []).map((a: any) => a.value ?? a.description ?? '').join(' ').slice(0, 400)
    // 结构化记录（browser_console 用）：所有级别
    let loc: string | undefined
    try {
      const st = p.stackTrace?.callFrames?.[0]
      if (st) loc = `${st.url || st.scriptId}:${st.lineNumber + 1}:${st.columnNumber + 1}`
    } catch { /* ignore */ }
    j.pushConsole({ level: level as any, text, ...(loc ? { loc } : {}) })
    // journal 摘要：只记 error/warning（browser_events 的 console 类）
    if (level === 'error' || level === 'warning') j.push('console', `${level}: ${text.slice(0, 160)}`)
  })
  cdp.on('Runtime.exceptionThrown' as any, (e: any) => {
    const p = e.params ?? e
    const d = p.exceptionDetails ?? {}
    const full = String(d.exception?.description ?? d.text ?? '')
    const lines = full.split('\n')
    const text = lines[0].slice(0, 400)
    const stack = lines.slice(1, 5).map((l: string) => l.trim()).filter(Boolean).join(' | ').slice(0, 500) || undefined
    let loc: string | undefined
    try { if (d.url) loc = `${d.url}:${(d.lineNumber ?? 0) + 1}:${(d.columnNumber ?? 0) + 1}` } catch { /* ignore */ }
    j.pushConsole({ level: 'exception', text, ...(stack ? { stack } : {}), ...(loc ? { loc } : {}) })
    j.push('exception', text.slice(0, 160))
  })
  cdp.on('DOM.documentUpdated' as any, () => {
    j.push('dom', 'DOM updated')
  })
  cdp.on('Fetch.requestPaused' as any, async (e: any) => {
    const p = e.params ?? e
    const url = String(p.request?.url ?? '')
    // 1) mock：命中则返回假响应
    const mk = tab.net.mock.find((m) => urlMatchPattern(url, m.pattern))
    if (mk) {
      try {
        if (mk.delayMs && mk.delayMs > 0) await new Promise((r) => setTimeout(r, Math.min(Number(mk.delayMs) || 0, 30000)))
        const headers: Record<string, string> = { 'content-type': 'application/json; charset=utf-8' }
        if (mk.headers) for (const [k, v] of Object.entries(mk.headers)) headers[k.toLowerCase()] = String(v)
        if (mk.headers && !Object.keys(mk.headers).some((k) => k.toLowerCase() === 'content-type')) headers['content-type'] = 'text/plain; charset=utf-8'
        await cdp.send('Fetch.fulfillRequest' as any, {
          requestId: p.requestId,
          responseCode: Number(mk.status ?? 200),
          responseHeaders: Object.entries(headers).map(([name, value]) => ({ name, value })),
          body: Buffer.from(String(mk.body ?? ''), 'utf8').toString('base64'),
        } as any)
        j.push('network', `mocked ${p.request?.method ?? 'GET'} ${url}`)
        // 标记对应 NetRequest（按 URL 找最近的未 finished 请求）
        try { for (const r of tab.net.order) if (r.url === p.request?.url?.slice(0, 160) && !r.finished) r.mocked = true } catch { /* ignore */ }
      } catch { /* ignore */ }
      return
    }
    // 2) rewrite：改 URL 后继续
    const rw = tab.net.rewrite.find((r) => urlMatchPattern(url, r.pattern))
    if (rw) {
      try { await cdp.send('Fetch.continueRequest' as any, { requestId: p.requestId, url: rw.url } as any) } catch { /* ignore */ }
      return
    }
    // 3) block
    if (tab.net.blocked.some((pat) => url.includes(pat))) {
      try {
        await cdp.send('Fetch.failRequest' as any, { requestId: p.requestId, errorReason: 'BlockedByClient' } as any)
      } catch { /* ignore */ }
    } else {
      try {
        await cdp.send('Fetch.continueRequest' as any, { requestId: p.requestId } as any)
      } catch { /* ignore */ }
    }
  })
}

/** 开/关拦截：始终开 Fetch，拦截时用 pattern 或 '*' 全部暂停。 */
export async function setBlockPattern(cdp: PwCdp, net: NetState, op: 'block' | 'unblock' | 'clear', pattern?: string): Promise<void> {
  if (op === 'block' && pattern) {
    if (!net.blocked.includes(pattern)) net.blocked.push(pattern)
  } else if (op === 'unblock' && pattern) {
    net.blocked = net.blocked.filter((p) => p !== pattern)
  } else if (op === 'clear') {
    net.blocked = []
  }
  await syncFetch(cdp, net)
}

/** 是否有任何 Fetch 级规则（block / mock / rewrite）。 */
export function hasFetchRules(net: NetState): boolean {
  return net.blocked.length > 0 || net.mock.length > 0 || net.rewrite.length > 0
}

/** 统一开关 Fetch：有规则就 enable（拦截全部请求再逐条决定），没规则就 disable。 */
export async function syncFetch(cdp: PwCdp, net: NetState): Promise<void> {
  try {
    if (hasFetchRules(net)) {
      await cdp.send('Fetch.enable' as any, { patterns: [{ urlPattern: '*', requestStage: 'Request' }] } as any)
    } else {
      await cdp.send('Fetch.disable' as any)
    }
  } catch { /* ignore */ }
}

/** 生成 browser_net list 的紧凑文本。 */
export function formatNet(net: NetState, limit = 30): string {
  const list = net.order.slice(-limit).reverse()
  if (!list.length) return '（没有网络请求）'
  const lines = list.map((r) => {
    const st = r.failed ? `✗ ${r.error}` : r.status ? String(r.status) : r.finished ? '…' : '…'
    return `#${r.seq} ${st} ${r.method} ${r.url}${r.resourceType ? ` (${r.resourceType})` : ''}${r.mocked ? ' [mock]' : ''}`
  })
  const failed = net.order.filter((r) => r.failed).length
  const errs = net.order.filter((r) => (r.status ?? 0) >= 400).length
  const head = `最近 ${list.length} 条（共 ${net.order.length} 条，失败 ${failed}，HTTP≥400 ${errs}，拦截规则 ${net.blocked.length}，mock ${net.mock?.length ?? 0}，rewrite ${net.rewrite?.length ?? 0}）`
  return head + '\n' + lines.join('\n')
}

/**
 * 记录 "值变化"：在动作前对页面做一次轻量快照（文本节点、输入值、选中态），动作后比较，
 * 得出 valueChanged：{ from, to }。补足 diff 的文本块比较（内联文本、input.value 变化看不到）。
 */
export interface ValueWatch {
  texts: Record<string, string>
  inputs: Record<string, string>
}

export function installValueWatch(): void {
  // 占位：实际逻辑由 session 的 captureDiffBase/computeDiff 在隔离世界执行（见下）。
}
