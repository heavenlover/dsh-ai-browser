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
import type { PwCdp } from '../kernel/kernel.ts'

export interface JournalEntry {
  seq: number
  ts: number
  kind: 'navigate' | 'dialog' | 'download' | 'console' | 'exception' | 'network' | 'dom' | 'action' | 'human'
  text: string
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
}

export interface NetState {
  requests: Map<string, NetRequest>
  order: NetRequest[]
  /** 拦截规则（URL 子串匹配，来自 browser_net block） */
  blocked: string[]
  /** 最近一次请求活动（发出/响应/完成/失败）的时间戳，用于 network 空闲等待。 */
  lastActivityAt: number
}

const JOURNAL_MAX = 500
const NET_MAX = 300

export function createJournal() {
  const entries: JournalEntry[] = []
  let seq = 0
  return {
    entries,
    push(kind: JournalEntry['kind'], text: string) {
      seq++
      entries.push({ seq, ts: Date.now(), kind, text })
      if (entries.length > JOURNAL_MAX) entries.splice(0, entries.length - JOURNAL_MAX)
      return seq
    },
    get cursor() {
      return seq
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
  return { requests: new Map(), order: [], blocked: [], lastActivityAt: 0 }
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
    tab.onNavigate?.()
  })
  cdp.on('Page.navigatedWithinDocument' as any, (e: any) => {
    const p = e.params ?? e
    j.push('navigate', `# ${cleanUrl(p.url)}`)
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
    if (p.type !== 'error' && p.type !== 'warning') return
    const text = (p.args ?? []).map((a: any) => a.value ?? a.description ?? '').join(' ').slice(0, 160)
    j.push('console', `${p.type}: ${text}`)
  })
  cdp.on('Runtime.exceptionThrown' as any, (e: any) => {
    const p = e.params ?? e
    const d = p.exceptionDetails ?? {}
    const text = String(d.exception?.description ?? d.text ?? '').split('\n')[0].slice(0, 160)
    j.push('exception', text)
  })
  cdp.on('DOM.documentUpdated' as any, () => {
    j.push('dom', 'DOM updated')
  })
  cdp.on('Fetch.requestPaused' as any, async (e: any) => {
    const p = e.params ?? e
    const url = String(p.request?.url ?? '')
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
  try {
    if (net.blocked.length) {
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
    return `${st} ${r.method} ${r.url}${r.resourceType ? ` (${r.resourceType})` : ''}`
  })
  const failed = net.order.filter((r) => r.failed).length
  const errs = net.order.filter((r) => (r.status ?? 0) >= 400).length
  const head = `最近 ${list.length} 条（共 ${net.order.length} 条，失败 ${failed}，HTTP≥400 ${errs}，拦截规则 ${net.blocked.length}）`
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
