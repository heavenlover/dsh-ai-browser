/**
 * 会话管理：每个 DSH 会话一个 BrowserContext（Cookie/存储隔离），里面多个标签页。
 *
 * 一个 Session 持有：
 *  - PwContext（隔离）
 *  - Tab 列表：每个 Tab = PwPage + 页面级 CDP session + 当前快照状态
 *  - 暂停标志、工具调用计数、创建/最后使用时间
 */
import { BrowserError, ErrorCodes, type ActDiff, type ActStep, type Detail, type OpenParams, type OpenResult, type SessionInfo, type StepResult, type TabId, type TabInfo } from '@dsh-ai-browser/protocol'
import type { Kernel, PwCdp, PwContext, PwPage } from './kernel/kernel.ts'
import { buildModel, buildStatusLine, collectPageModel, takeSnapshot, takeSnapshotWithElements, toProtocolSnapshot, type ModelElement, type SnapshotState } from './model/snapshot.ts'
import { performStep } from './act/steps.ts'
import { attachTabEvents, createJournal, createNetState, formatNet, setBlockPattern, type Journal, type NetState } from './journal.ts'
import { createScreencast, installScreencast, type ScreencastCtl, type ScreencastState } from './screencast.ts'
import { assertUrlAllowed, checkSensitive, defaultPolicy, type ConfirmableAction, type PolicyConfig } from './policy.ts'
import { paths, ensureDir } from './util/paths.ts'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'

export interface Tab {
  id: TabId
  page: PwPage
  cdp: PwCdp
  snapshot?: SnapshotState
  /** 上次观察时的页面模型（用于 diff）。 */
  lastElements?: ModelElement[]
  lastUrl?: string
  lastTitle?: string
  /** 累计作用：窗口/对话框事件缓冲，供 diff 使用。 */
  pendingDialog?: { type: string; message: string; accepted: boolean }
  pendingDownload?: { suggestedFilename: string; path: string }
  /** 事件日志（导航/弹窗/下载/报错/网络摘要） */
  journal: Journal
  net: NetState
  /** 实时画面（按需开启） */
  screencast: ScreencastState
  screencastCtl: ScreencastCtl
  /** 最近一次被关闭的时间（面板用来提示/清理）。 */
  closedAt?: number
}

export interface PendingConfirm {
  requestId: string
  stepIndex: number
  step: ActStep
  summary: string
  rule: string
  createdAt: number
  resolve: (approved: boolean) => void
}

export interface Handoff {
  requestId: string
  reason: string
  note: string
  createdAt: number
  deadlineAt?: number
  resolve: (r: { resumed: boolean; note?: string; elapsedMs: number; timedOut?: boolean }) => void
  timer?: any
}

/** browser_ask（v0.7）：面板里等用户回答的一个问题。 */
export interface PendingAsk {
  requestId: string
  question: string
  options?: string[]
  multi?: boolean
  allow_text?: boolean
  createdAt: number
  deadlineAt?: number
  answers: number
  resolve: (r: { answered: boolean; choice?: string | null; choices?: string[]; text?: string; elapsedMs: number; timedOut?: boolean }) => void
  timer?: any
}

export interface DownloadRecord {
  id: string
  ts: number
  tab: TabId
  suggestedFilename: string
  path?: string
  url?: string
  state: 'pending' | 'done' | 'failed'
  error?: string
  bytes?: number
}

export interface Session {
  sessionId: string
  context: PwContext
  tabs: Tab[]
  activeTab?: Tab
  paused: boolean
  createdAt: number
  lastUsedAt: number
  toolCalls: number
  tabCounter: number
  policy: PolicyConfig
  /** 待用户确认的动作（browser_confirm / 面板 / /browser confirm 回应）。 */
  pendingConfirms: Map<string, PendingConfirm>
  /** 用户接管请求（browser_handoff 挂起在这里；用户 resume 后 resolve）。 */
  handoff?: Handoff
  /** 待用户回答的问题（browser_ask 挂起在这里；面板回答后 resolve）。 */
  ask?: PendingAsk
  /** 最近一次提问的答案（下一次工具结果带上，避免面板回答没人看到）。 */
  lastAsk?: { question: string; answer: { answered: boolean; choice?: string | null; choices?: string[]; text?: string; elapsedMs: number; timedOut?: boolean }; ts: number }
  /** 用户上次接管恢复时留下的备注（下次状态头/工具结果带给 AI，读后清除）。 */
  resumeNote?: { note: string; elapsedMs: number; ts: number }
  /** 人工接管操作计数（不算 AI 的 toolCalls）。 */
  humanActions: number
  /** 本会话的下载记录（环形，最多 100 条）。 */
  downloads: DownloadRecord[]
  /** 最近一次关闭时间（面板可提示）。 */
  lastClosedAt?: number
  /** 已关闭的标签（id → 简要信息，最多 32 个）：旧 ref 指向它们时报 TAB_CLOSED。 */
  closedTabs?: Map<string, { url: string; closedAt: number }>
  /** 上一次有标签被关闭的时间。 */
  lastTabClosedAt?: number
  /** handoff 挂起时的检查点（URL/标题/已填字段/最近人类动作）；恢复后随结果返回并清除。 */
  handoffCheckpoint?: any
}

export class SessionManager {
  private sessions = new Map<string, Session>()
  private kernel: Kernel
  private pushEvent?: (ev: any) => void

  /** 内核重启次数（浏览器被杀的恢复计数，给 daemon.info 展示）。 */
  kernelRestarts = 0
  /** 最近一次内核断连时间与原因。 */
  lastKernelDrop?: { ts: number; reason: string }

  constructor(kernel: Kernel, events?: (ev: any) => void) {
    this.kernel = kernel
    this.pushEvent = events
    // 浏览器进程意外退出（被杀/崩溃）：所有 Context 都随进程消失 → 清空会话表，下次工具调用按 sessionId 自动重建
    kernel.onDisconnected = () => {
      this.kernelRestarts++
      this.lastKernelDrop = { ts: Date.now(), reason: 'kernel disconnected' }
      const ids = [...this.sessions.keys()]
      // 释放所有挂起的确认 / 接管 / 定时器，避免 Agent 与用户侧永远挂着
      for (const id of ids) {
        const s = this.sessions.get(id)
        if (!s) continue
        for (const [rid, p] of s.pendingConfirms) { try { p.resolve(false) } catch { /* ignore */ } s.pendingConfirms.delete(rid) }
        this.settleHandoff(s, { resumed: false })
        this.settleAsk(s, { answered: false, timedOut: true })
        for (const t of s.tabs) { try { t.screencastCtl.release() } catch { /* ignore */ } }
      }
      this.sessions.clear()
      this.pushEvent?.({ event: 'kernel.state', params: { restarts: this.kernelRestarts, ts: Date.now() } })
      for (const id of ids) this.pushEvent?.({ event: 'session.state', params: { sessionId: id, paused: false, kernelRestarted: true, dropped: true } })
    }
  }

  list(): SessionInfo[] {
    return [...this.sessions.values()].map((s) => this.info(s))
  }

  info(s: Session): SessionInfo {
    return {
      sessionId: s.sessionId,
      tabs: s.tabs.map((t) => ({ id: t.id, url: t.page.url(), title: this.titleOf(t), active: t === s.activeTab })),
      activeTab: s.activeTab?.id,
      paused: s.paused,
      createdAt: s.createdAt,
      lastUsedAt: s.lastUsedAt,
      toolCalls: s.toolCalls,
    }
  }

  get(sessionId: string): Session | undefined {
    return this.sessions.get(sessionId)
  }

  /** 取或建会话。 */
  async ensure(sessionId: string): Promise<Session> {
    const existing = this.sessions.get(sessionId)
    if (existing) {
      existing.lastUsedAt = Date.now()
      return existing
    }
    await this.kernel.ensure()
    const context = await this.kernel.newContext()
    const s: Session = {
      sessionId,
      context,
      tabs: [],
      paused: false,
      createdAt: Date.now(),
      lastUsedAt: Date.now(),
      toolCalls: 0,
      tabCounter: 0,
      policy: defaultPolicy(),
      pendingConfirms: new Map(),
      humanActions: 0,
      downloads: [],
    }
    this.sessions.set(sessionId, s)
    return s
  }

  async close(sessionId: string): Promise<boolean> {
    const s = this.sessions.get(sessionId)
    if (!s) return false
    this.sessions.delete(sessionId)
    // 释放挂起的确认与接管请求，避免 Agent 一侧永远挂着
    for (const [id, p] of s.pendingConfirms) {
      try { p.resolve(false) } catch { /* ignore */ }
      s.pendingConfirms.delete(id)
    }
    this.settleHandoff(s, { resumed: false })
    this.settleAsk(s, { answered: false })
    for (const t of s.tabs) { try { t.screencastCtl.release() } catch { /* ignore */ } }
    s.lastClosedAt = Date.now()
    try {
      await s.context.close()
    } catch {
      /* ignore */
    }
    return true
  }

  /** 结束挂起的接管请求（用户点恢复 / 面板 resume / 会话关闭 / 超时）。 */
  settleHandoff(s: Session, r: { resumed: boolean; note?: string; timedOut?: boolean }): void {
    const h = s.handoff
    if (!h) return
    s.handoff = undefined
    if (h.timer) clearTimeout(h.timer)
    const elapsedMs = Date.now() - h.createdAt
    try { h.resolve({ resumed: r.resumed, note: r.note, elapsedMs, timedOut: r.timedOut }) } catch { /* ignore */ }
  }

  /** 结束挂起的提问（用户回答 / 会话关闭 / 超时）。 */
  settleAsk(s: Session, r: { answered: boolean; choice?: string | null; choices?: string[]; text?: string; timedOut?: boolean }): void {
    const a = s.ask
    if (!a) return
    s.ask = undefined
    if (a.timer) clearTimeout(a.timer)
    const elapsedMs = Date.now() - a.createdAt
    try { a.resolve({ ...r, elapsedMs }) } catch { /* ignore */ }
  }

  private titleOf(t: Tab): string {
    try {
      return (t.page as any)._lastTitle ?? ''
    } catch {
      return ''
    }
  }

  /** 新建标签页并绑定 CDP。 */
  async newTab(s: Session, url?: string): Promise<Tab> {
    const creating: Set<PwPage> = ((this as any).__creatingPages ??= new Set())
    // context 级 'page' 事件可能在 newPage() 的 microtask 之后才触发：先用 context.waitForEvent 拿到并标记
    const pagePromise = this.kernel.newPage(s.context)
    const page = await pagePromise
    creating.add(page)
    setTimeout(() => creating.delete(page), 1500)
    return this.bindPage(s, page, url)
  }

  /** 把一个已存在的 page（例如 window.open 弹出的新窗口）绑定为该会话的新标签。 */
  async adoptPage(s: Session, page: PwPage): Promise<Tab | undefined> {
    if (s.tabs.some((x) => x.page === page)) return undefined
    try {
      if (page.isClosed?.()) return undefined
    } catch { /* ignore */ }
    try {
      return await this.bindPage(s, page)
    } catch {
      return undefined
    }
  }

  async bindPage(s: Session, page: PwPage, url?: string): Promise<Tab> {
    const cdp = await this.kernel.cdp(page)
    await cdp.send('Page.enable')
    await cdp.send('Runtime.enable')
    await cdp.send('DOM.enable' as any)
    // 默认 locale/timezone（从 context 层移到 CDP 逐页设，使 browser_env 运行期可改）；会话级 env 优先
    try { await cdp.send('Emulation.setLocaleOverride' as any, { locale: (s as any).envLocale ?? 'zh-CN' } as any) } catch { /* ignore */ }
    try { await cdp.send('Emulation.setTimezoneOverride' as any, { timezoneId: (s as any).envTimezone ?? 'Asia/Shanghai' } as any) } catch { /* ignore */ }
    if ((s as any).envUserAgent) { try { await cdp.send('Emulation.setUserAgentOverride' as any, { userAgent: (s as any).envUserAgent } as any) } catch { /* ignore */ } }
    const id: TabId = `t${++s.tabCounter}`
    const sc = createScreencast()
    const tab: Tab = {
      id, page, cdp, journal: createJournal(), net: createNetState(),
      screencast: sc,
      screencastCtl: { acquire: async () => {}, release: async () => {}, ensureStarted: async () => {}, isActive: () => false },
    }
    tab.screencastCtl = installScreencast(sc, cdp, (frame) => {
      this.pushEvent?.({ event: 'page.screencast', params: { sessionId: s.sessionId, tab: tab.id, data: frame.data, mime: frame.mime, ts: frame.ts, seq: frame.seq, width: frame.width, height: frame.height } })
    })
    page.on('close', () => {
      // 标签页被关闭（tabs.close 或页面自己关闭）：停掉 screencast 并记录关闭时间
      tab.closedAt = Date.now()
      sc.active = false
      sc.frame = undefined
      sc.refCount = 0
      // 页面自己关掉（window.close / 弹窗关闭）：从标签列表移除，避免幽灵标签残留
      const idx = s.tabs.indexOf(tab)
      if (idx >= 0) {
        s.tabs.splice(idx, 1)
        if (s.activeTab === tab) s.activeTab = s.tabs[s.tabs.length - 1]
        this.pushEvent?.({ event: 'session.state', params: { sessionId: s.sessionId, paused: s.paused, tabs: s.tabs.length } })
      }
    })
    // 页面自己弹出的新窗口（window.open / target=_blank → context 级新 page）：自动纳入该会话的标签列表
    // 每个 session 只挂一个 context 监听（不随每个 tab 重复挂，避免一次 popup 被多次 adopt）
    const onContextPage = (p: PwPage) => {
      if (s.tabs.some((x) => x.page === p)) return
      if ((this as any).__creatingPages?.has(p)) return
      this.adoptPage(s, p).catch(() => { /* ignore */ })
    }
    if (!(s as any).__contextHooked) {
      ;(s as any).__contextHooked = true
      s.context.on?.('page' as any, onContextPage)
      s.context.once?.('close' as any, () => { try { s.context.off?.('page' as any, onContextPage) } catch { /* ignore */ } })
    }
    attachTabEvents({ ...tab, onNavigate: () => { tab.snapshot = undefined } } as any, cdp)
    // 网络观测：主 frame 与其 child frames 都需要 Network 域（Network.enable 作用于整个页面目标的会话）
    try {
      await cdp.send('Network.enable' as any, { maxTotalBufferSize: 8_000_000, maxResourceBufferSize: 4_000_000 } as any)
    } catch { /* ignore */ }
    void setBlockPattern(cdp, tab.net, 'clear')
    page.on('dialog', (d) => {
      // 自动接受并记录，不阻塞模型。
      tab.pendingDialog = { type: d.type(), message: d.message(), accepted: true }
      tab.journal.push('dialog', `${d.type()}: ${d.message().slice(0, 120)}`)
      void d.accept().catch(() => {})
    })
    page.on('download', (d) => {
      void (async () => {
        const rec: DownloadRecord = { id: randomBytes(4).toString('hex'), ts: Date.now(), tab: tab.id, suggestedFilename: d.suggestedFilename(), url: String((d as any).url?.() ?? ''), state: 'pending' }
        s.downloads.push(rec)
        if (s.downloads.length > 100) s.downloads.splice(0, s.downloads.length - 100)
        try {
          // 远程连接（chromium.connect）下 d.path() 不可用：用 saveAs 手动保存到 <data>/downloads
          const base = paths().downloads
          ensureDir(base)
          const safe = String(d.suggestedFilename() || 'download').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 120)
          const out = join(base, `${Date.now()}-${rec.id}-${safe}`)
          let p: string | undefined
          let failure: string | undefined
          try {
            const dl = await (d as any).path?.()
            p = dl ? String(dl) : undefined
          } catch (e1: any) {
            failure = String(e1?.message ?? e1)
          }
          if (!p) {
            await d.saveAs(out)
            p = out
            failure = undefined
          }
          tab.pendingDownload = { suggestedFilename: d.suggestedFilename(), path: p }
          rec.path = p
          rec.state = 'done'
          try { rec.bytes = (await import('node:fs')).statSync(p).size } catch { /* ignore */ }
          tab.journal.push('download', `${d.suggestedFilename()} → ${p}`)
        } catch (e: any) {
          rec.state = 'failed'
          rec.error = String(e?.message ?? e)
          tab.journal.push('download', `${d.suggestedFilename()} 失败：${rec.error}`)
        }
      })()
    })
    page.on('framenavigated', () => {
      tab.snapshot = undefined
    })
    s.tabs.push(tab)
    s.activeTab = tab
    if (url) await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {})
    return tab
  }

  active(s: Session): Tab {
    if (!s.activeTab) {
      // 标签全被关了 vs 还没开过：用是否曾创建过标签/关过标签来区分，Agent 能据此决定重开还是先 open
      const everHad = s.tabCounter > 0 || !!s.lastTabClosedAt
      throw new BrowserError(everHad ? ErrorCodes.TAB_CLOSED : ErrorCodes.NOT_FOUND, everHad
        ? '标签页已关闭（会话里已没有打开的标签页）；需要时重新 browser_open 或 browser_tabs({op:"new"}) 后再操作'
        : '该会话还没有打开的标签页；先调用 browser_open')
    }
    return s.activeTab
  }

  tab(s: Session, id?: TabId): Tab {
    if (!id) return this.active(s)
    const t = s.tabs.find((x) => x.id === id)
    if (!t) {
      // 明确区分「标签被关了」与「标签 id 不存在」：前者给出可恢复提示
      const closed = s.closedTabs?.get(id)
      if (closed) {
        throw new BrowserError(ErrorCodes.TAB_CLOSED, `标签页 ${id} 已关闭（${closed.url || 'about:blank'}）；请重新 browser_open 或用 browser_tabs({op:"list"}) 看当前标签`, { tab: id, url: closed.url, closedAt: closed.closedAt })
      }
      throw new BrowserError(ErrorCodes.NOT_FOUND, `找不到标签页 ${id}`)
    }
    return t
  }

  /** 打开 URL 或切换标签。 */
  async open(p: OpenParams): Promise<OpenResult> {
    const s = await this.ensure(p.sessionId)
    assertHttpUrl(p.url)
    assertUrlAllowed(p.url, s.policy)
    let tab: Tab
    if (p.newTab) {
      tab = await this.newTab(s)
    } else if (s.activeTab && s.activeTab.page.url() === 'about:blank' && s.tabs.length === 1) {
      tab = s.activeTab
    } else if (!s.activeTab) {
      tab = await this.newTab(s)
    } else {
      tab = s.activeTab
    }
    await tab.page.goto(p.url, {
      waitUntil: p.waitUntil === 'domcontentloaded' ? 'domcontentloaded' : 'load',
      timeout: p.timeoutMs ?? 45000,
    })
    if (p.waitUntil === 'network') {
      await this.settle(tab, 'dom')
      await this.waitNetworkIdle(tab, 500, Math.min(15000, (p.timeoutMs ?? 45000) - 1000))
    } else {
      await this.settle(tab, 'dom')
    }
    const snap = await this.observe(s, tab, 'outline', undefined, 3000)
    s.toolCalls++
    return {
      tab: tab.id,
      sid: snap.sid,
      url: snap.url,
      title: snap.title,
      status: snap.status,
      text: snap.text,
      truncated: snap.truncated,
      bytes: snap.bytes,
      elementCount: snap.elementCount,
      folded: snap.folded,
    }
  }

  /** 采集快照并记住为当前。 */
  async observe(s: Session, tab: Tab, detail: Detail = 'outline', within?: string, budget?: number, cursor?: string, delta = false): Promise<SnapshotState> {
    const { snap, elements } = await takeSnapshotWithElements({ page: tab.page, cdp: tab.cdp, tab: tab.id, detail, within, budget, previous: tab.snapshot, cursor, delta } as any)
    // cursor 续读不替换当前快照（ref 仍属于首次快照的 sid），只返回续读片段
    if (!cursor) {
      tab.snapshot = snap
      tab.lastElements = elements
    }
    try {
      tab.lastUrl = tab.page.url()
      tab.lastTitle = await tab.page.title()
      ;(tab.page as any)._lastTitle = tab.lastTitle
    } catch {
      /* ignore */
    }
    return snap
  }

  /** 重新观察（工具 browser_snapshot）。delta=true：与上一次快照逐行对比，只输出差异（无上次 / 换了 URL / 不同 detail → 自动退回全量）。 */
  async snapshot(sessionId: string, opts: { detail?: Detail; within?: string; tab?: TabId; budget?: number; cursor?: string; delta?: boolean } = {}): Promise<SnapshotState> {
    const s = await this.ensure(sessionId)
    const tab = this.tab(s, opts.tab)
    s.toolCalls++
    const snap = await this.observe(s, tab, opts.detail ?? 'outline', opts.within, opts.budget, opts.cursor, !!opts.delta)
    if (opts.cursor) {
      // 续读片段沿用当前快照的 sid（ref 仍指向首次快照）
      return { ...snap, sid: tab.snapshot?.sid ?? snap.sid }
    }
    return snap
  }
  /** 动作后等待页面稳定：dom=DOM 变更静默；network=DOM 静默后再等网络空闲。 */
  async settle(tab: Tab, mode: 'dom' | 'network' | 'none' = 'dom', quietMs = 300, timeoutMs = 5000): Promise<void> {
    if (mode === 'none') return
    try {
      await tab.page.evaluate(
        `(async (quiet, max) => {
          const t0 = performance.now();
          let last = t0;
          const obs = new MutationObserver(() => { last = performance.now(); });
          obs.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
          while (performance.now() - last < quiet && performance.now() - t0 < max) { await new Promise(r => setTimeout(r, 50)); }
          obs.disconnect();
        })(${quietMs}, ${timeoutMs})`,
      )
    } catch {
      /* 页面可能正在导航，忽略 */
    }
    if (mode === 'network') await this.waitNetworkIdle(tab, quietMs + 200, timeoutMs)
  }

  /** 等待网络空闲：最近一次请求活动后静默 quietMs，或超时。基于 tab.net 请求表的时间戳。 */
  async waitNetworkIdle(tab: Tab, quietMs = 500, timeoutMs = 5000): Promise<boolean> {
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
      const last = tab.net.lastActivityAt ?? 0
      const inflight = tab.net.order.filter((r) => !r.finished && !r.failed && Date.now() - r.ts < 30000).length
      if (inflight === 0 && Date.now() - last >= quietMs) return true
      await new Promise((r) => setTimeout(r, 60))
    }
    return false
  }

  /** 为一组步骤预取确认信息（元素名/href/是否在密码表单下）。 */
  private async confirmHints(tab: Tab, step: ActStep): Promise<{ name?: string; href?: string; download?: boolean; inPasswordForm?: boolean } | undefined> {
    const ref = (step as any).ref
    const loc = (step as any).target
    if (!ref && loc && typeof loc === 'object') {
      // U23：target 定位器——先解析出元素（失败就返回 undefined；真正的解析在 performStep 里，会让这一步以对应错误失败）
      try {
        const steps = await import('./act/steps.ts')
        const t: any = await steps.resolveLocator(tab, loc, 800)
        if (t.kind === 'oopif') {
          const h = await t.oopif.handle.evaluate((el: any) => {
            const a = el.closest ? el.closest('a') : null
            const f = el.closest ? el.closest('form') : null
            return { name: String(el.innerText || el.getAttribute('aria-label') || el.getAttribute('value') || '').trim().slice(0, 80), href: a ? (a.href || '') : '', download: !!(a && a.hasAttribute('download')) || !!el.hasAttribute('download'), inPasswordForm: !!(f && f.querySelector('input[type=password]')) }
          }).catch(() => undefined)
          return h ?? { name: t.matched?.name }
        }
        return await steps.describeTargetForConfirm(tab, t)
      } catch {
        return undefined
      }
    }
    if (!ref) {
      if (step.type === 'press' && (step as any).key === 'Enter' && tab.snapshot) {
        // Enter 提交：看当前焦点元素所在表单
        try {
          const r = await tab.page.evaluate(() => {
            const el = document.activeElement as HTMLElement | null
            if (!el) return undefined
            const f = el.closest && el.closest('form')
            return { name: (el as any).innerText?.slice(0, 60) || el.getAttribute('placeholder') || el.getAttribute('aria-label') || '', inPasswordForm: !!(f && f.querySelector('input[type=password]')) }
          })
          return r
        } catch { return undefined }
      }
      return undefined
    }
    if (!tab.snapshot) return undefined
    const entry = tab.snapshot.refs.get(ref)
    if (!entry) return undefined
    try {
      const { FIND_BY_INDEX_FN } = await import('./model/inject.ts')
      const decl = FIND_BY_INDEX_FN.trim().replace(/^\(idx,\s*gen\)\s*=>/, 'function(idx, gen)')
      const objectId = (await tab.cdp.send('Runtime.callFunctionOn', {
        functionDeclaration: decl,
        executionContextId: tab.snapshot.isolatedWorlds.get(entry.frameId),
        arguments: [{ value: entry.idx }, { value: tab.snapshot.gen }],
        returnByValue: false,
      } as any)) as any
      const id = objectId?.result?.objectId
      // 元素已不在页面上（旧 ref，待会 resolveRef 会报 STALE_REF/重绑）→ 不拿旧名去触发确认
      if (!id) return undefined
      const r = (await tab.cdp.send('Runtime.callFunctionOn', {
        objectId: id,
        functionDeclaration: `function(){
          const el = this;
          const a = el.closest ? el.closest('a') : null;
          const f = el.closest ? el.closest('form') : null;
          const name = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('value') || '').trim().slice(0, 80);
          return { name, href: a ? (a.href || '') : '', download: !!(a && a.hasAttribute('download')) || !!el.hasAttribute('download'), inPasswordForm: !!(f && f.querySelector('input[type=password]')) };
        }`,
        returnByValue: true,
      } as any)) as any
      return r?.result?.value ?? { name: entry.name }
    } catch {
      return { name: entry.name }
    }
  }

  /** 执行一组动作（browser_act）。命中的敏感动作会挂起等用户确认（status=needs_confirmation）。 */
  async act(sessionId: string, params: { tab?: TabId; steps: ActStep[]; observe?: boolean; settle?: 'dom' | 'network' | 'none'; detail?: Detail; timeoutMs?: number; approved?: string[] }): Promise<{
    ok: boolean
    steps: StepResult[]
    status?: 'ok' | 'needs_confirmation'
    confirm?: { requestId: string; stepIndex: number; type: string; summary: string; rule: string }
    diff?: ActDiff
    snapshot?: SnapshotState
  }> {
    const s = await this.ensure(sessionId)
    if (s.paused) throw new BrowserError(ErrorCodes.PAUSED, '浏览器已暂停；用户需要先恢复（/browser resume 或面板里的恢复按钮）')
    const tab = this.tab(s, params.tab)
    const approved = new Set(params.approved ?? [])
    const before = await this.captureDiffBase(tab)
    const results: StepResult[] = []
    let ok = true
    for (let i = 0; i < params.steps.length; i++) {
      const step = params.steps[i]
      const t0 = Date.now()
      s.toolCalls++
      // 确认闸门：命中敏感规则且该步尚未批准 → 挂起并返回 needs_confirmation（这一步不执行）
      if (s.policy.confirmSensitive) {
        const hints = await this.confirmHints(tab, step)
        const hit = checkSensitive(step, hints, s.policy.extraSensitiveText)
        if (hit && !approved.has(`${i}`)) {
          const remembered = s.policy.rememberedRules?.[hit.rule]
          if (remembered === 'allow') {
            tab.journal.push('action', `confirm auto-approved (remembered): ${hit.summary}`)
          } else if (remembered === 'deny') {
            tab.journal.push('action', `confirm auto-denied (remembered): ${hit.summary}`)
            return { ok: false, steps: results, status: 'needs_confirmation', confirm: { requestId: '', stepIndex: i, type: hit.type, summary: hit.summary, rule: hit.rule, remembered: 'deny' } as any }
          } else {
            const requestId = randomBytes(6).toString('hex')
            const confirm = { requestId, stepIndex: i, type: hit.type, summary: hit.summary, rule: hit.rule }
            this.pushEvent?.({ event: 'session.confirm', params: { sessionId, requestId, summary: hit.summary, rule: hit.rule } })
            const approvedNow = await this.askConfirm(s, i, step, hit, requestId)
            if (!approvedNow) {
              tab.journal.push('action', `confirm denied: ${hit.summary}`)
              return { ok: false, steps: results, status: 'needs_confirmation', confirm }
            }
            tab.journal.push('action', `confirm approved: ${hit.summary}`)
          }
        }
      }
      const stepTimeout = Number((step as any).timeout_ms ?? params.timeoutMs ?? 15000) || 15000
      try {
        const r = await performStep({ tab, session: s, step, timeoutMs: stepTimeout })
        const res: StepResult = { index: i, type: step.type, ok: true, durationMs: Date.now() - t0, ...r }
        // 步骤级 wait_for：该步成功后等条件满足；超时不算失败，只记 waitTimedOut + warning
        const wf = (step as any).wait_for
        if (wf && typeof wf === 'object') {
          const w = await this.waitAfterStep(tab, wf, stepTimeout)
          if (w.timedOut) res.waitTimedOut = true
          if (w.okDesc) res.waitOk = w.okDesc
        }
        // U30 verify_after：该步成功后必须满足的断言（不满足则这一步 ok:false + ASSERT_FAILED，并生成证据包）
        const va = (step as any).verify_after
        if (va && typeof va === 'object') {
          const v = await this.verifyAfterStep(tab, va, stepTimeout, sessionId)
          res.verify = v
          if (!v.ok) {
            res.ok = false
            res.code = ErrorCodes.ASSERT_FAILED as any
            res.message = `verify_after 未通过：${v.message}`
            if (v.report) res.report = v.report
            if ((step as any).optional === true) res.optional = true
          }
        }
        results.push(res)
        this.pushEvent?.({ event: 'page.action', params: { sessionId, tab: tab.id, step, result: res, ts: Date.now() } })
        await this.settle(tab, params.settle ?? 'dom')
        const tgt = (step as any).target
        const refLabel = (step as any).ref ?? (tgt ? 'target(' + (tgt.role ?? '') + ' ' + (tgt.name ?? tgt.label ?? tgt.text ?? '') + ')' : (step as any).key ?? '')
        tab.journal.push('action', `${step.type} ${JSON.stringify(refLabel)} ${res.ok ? 'ok' : 'verify_after 未通过'}`)
        if (!res.ok) {
          if ((step as any).optional === true) continue
          ok = false
          break
        }
      } catch (e: any) {
        const code = e?.code ?? ErrorCodes.INTERNAL
        const optional = (step as any).optional === true
        const res: StepResult = { index: i, type: step.type, ok: false, code, message: String(e?.message ?? e), durationMs: Date.now() - t0, ...(optional ? { optional: true } : {}) }
        // 语义定位器：把错误附带的信息（候选列表/定位器）带回结果（不抛到 RPC 层）
        if (e?.data && typeof e.data === 'object') {
          if (Array.isArray((e.data as any).candidates)) (res as any).candidates = (e.data as any).candidates
          if ((e.data as any).locator) (res as any).locator = (e.data as any).locator
          if ((e.data as any).obscured) (res as any).obscured = true
        }
        tab.journal.push('action', `${step.type} failed [${code}]${optional ? ' (optional)' : ''}`)
        results.push(res)
        this.pushEvent?.({ event: 'page.action', params: { sessionId, tab, step, result: res, ts: Date.now() } })
        if (optional) continue
        ok = false
        break
      }
    }
    const diff = await this.computeDiff(tab, before, s)
    let snapshot: SnapshotState | undefined
    if (params.observe !== false) {
      const changed = !!diff && (!!diff.url || !!diff.title || !!diff.addedText || !!diff.appeared || !!diff.disappeared)
      snapshot = await this.observe(s, tab, params.detail ?? (changed ? 'full' : 'outline'))
    }
    return { ok, steps: results, status: 'ok', diff, snapshot }
  }

  /** U30 verify_after：在该步成功后必须满足的断言（超时内轮询）；失败时生成证据包（同一套 buildEvidence）。 */
  private async verifyAfterStep(tab: Tab, va: any, stepTimeout: number, sessionId: string): Promise<{ ok: boolean; checks: Array<{ name: string; ok: boolean; expected: any; actual: any }>; message: string; report?: { path: string; md: string; screenshot?: string } }> {
    const { runChecksUntil, buildEvidence } = await import('./assert_core.ts')
    const timeout = Number(va.timeout_ms ?? Math.min(stepTimeout, 5000)) || 5000
    const r = await runChecksUntil(tab, va, timeout)
    if (r.ok) return r
    let report: { path: string; md: string; screenshot?: string } | undefined
    try {
      report = await buildEvidence(tab, { checks: r.checks, message: r.message, sessionId, sid: tab.snapshot?.sid, title: tab.lastTitle ?? '' })
    } catch { /* ignore */ }
    return { ...r, ...(report ? { report } : {}) }
  }

  /** 步骤级 wait_for（browser_act 每步的 wait_for）：按 ms/selector/text/url/js 判定，全部满足才 ok；超时返回 timedOut。 */
  private async waitAfterStep(tab: Tab, wf: { selector?: string; text?: string; url?: string; js?: string; ms?: number }, timeoutMs: number): Promise<{ ok: boolean; timedOut: boolean; okDesc?: string }> {
    if (wf.ms !== undefined && wf.ms > 0) {
      await new Promise((r) => setTimeout(r, Math.min(Number(wf.ms) || 0, Math.max(100, timeoutMs))))
      return { ok: true, timedOut: false, okDesc: `ms ${wf.ms}` }
    }
    const deadline = Date.now() + Math.max(100, Math.min(Number(timeoutMs) || 15000, 60000))
    const urlMatch = (target: string, pattern: string): boolean => {
      if (!pattern) return true
      const m = pattern.match(/^\/(.*)\/([a-z]*)$/)
      if (m) { try { return new RegExp(m[1], m[2].includes('i') ? m[2] : m[2] + 'i').test(target) } catch { return false } }
      if (pattern.includes('*')) {
        const esc = pattern.split('*').map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')
        return new RegExp('^' + esc + '$').test(target)
      }
      return target === pattern || target.includes(pattern)
    }
    while (Date.now() < deadline) {
      let ok = true
      let desc: string | undefined
      if (wf.selector) {
        ok = await tab.page.evaluate((s2: string) => { try { return !!document.querySelector(s2) } catch { return false } }, wf.selector).catch(() => false)
        desc = `selector ${wf.selector}`
      }
      if (ok && wf.text) {
        ok = await tab.page.evaluate((t: string) => (document.body?.innerText ?? '').includes(t), wf.text).catch(() => false)
        desc = `text ${JSON.stringify(wf.text)}`
      }
      if (ok && wf.url) {
        ok = urlMatch(tab.page.url(), String(wf.url))
        desc = `url ${wf.url}`
      }
      if (ok && wf.js) {
        ok = await tab.page.evaluate((c: string) => { try { return !!eval(c) } catch { return false } }, wf.js).catch(() => false)
        desc = `js ${wf.js.slice(0, 40)}`
      }
      if (ok) return { ok: true, timedOut: false, okDesc: desc }
      await new Promise((r) => setTimeout(r, 120))
    }
    return { ok: false, timedOut: true }
  }

  /** 等待用户对某个敏感动作的决定（browser_confirm / 面板 / /browser confirm）。默认 60s 超时视为拒绝。 */
  private askConfirm(s: Session, stepIndex: number, step: ActStep, hit: ConfirmableAction, requestId: string): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      const pending: PendingConfirm = {
        requestId, stepIndex, step, summary: hit.summary, rule: hit.rule, createdAt: Date.now(),
        resolve: (approved: boolean) => {
          clearTimeout(timeout)
          s.pendingConfirms.delete(requestId)
          resolve(approved)
        },
      }
      s.pendingConfirms.set(requestId, pending)
      const timeoutMs = Math.max(1000, Number(s.policy.confirmTimeoutMs ?? 60000))
      const timeout = setTimeout(() => {
        if (s.pendingConfirms.delete(requestId)) resolve(false)
      }, timeoutMs)
    })
  }

  /**
   * 通用确认闸门（eval 等非 act 步骤也用）：命中规则后按 rememberedRules 决定自动放行/拒绝，否则挂起等 confirm.respond。
   * 返回 { approved, auto?: 'allow'|'deny', confirm? }（deny 时 confirm 给出 rule/remembered 标记）。
   */
  async requestConfirm(s: Session, hit: ConfirmableAction, stepIndex = 0, step: any = { type: 'eval' }): Promise<{ approved: boolean; auto?: 'allow' | 'deny'; confirm?: { requestId: string; stepIndex: number; type: string; summary: string; rule: string; remembered?: string } }> {
    if (s.paused) throw new BrowserError(ErrorCodes.PAUSED, '浏览器已暂停；用户需要先恢复（/browser resume 或面板里的恢复按钮）')
    if (!s.policy.confirmSensitive) return { approved: true }
    const remembered = s.policy.rememberedRules?.[hit.rule]
    if (remembered === 'allow') return { approved: true, auto: 'allow' }
    if (remembered === 'deny') return { approved: false, auto: 'deny', confirm: { requestId: '', stepIndex, type: hit.type, summary: hit.summary, rule: hit.rule, remembered: 'deny' } }
    const requestId = randomBytes(6).toString('hex')
    const confirm = { requestId, stepIndex, type: hit.type, summary: hit.summary, rule: hit.rule }
    this.pushEvent?.({ event: 'session.confirm', params: { sessionId: s.sessionId, requestId, summary: hit.summary, rule: hit.rule } })
    const approved = await this.askConfirm(s, stepIndex, step, hit, requestId)
    return { approved, confirm }
  }

  /** 回应确认请求（browser_confirm / 面板）。remember: 'allow'|'deny' 把决定按 rule 记入会话策略，后续同规则不再询问。 */
  confirm(sessionId: string, requestId: string, approve: boolean, remember?: 'allow' | 'deny'): { ok: boolean; found: boolean; remembered?: string } {
    const s = this.sessions.get(sessionId)
    const p = s?.pendingConfirms.get(requestId)
    if (!p) return { ok: false, found: false }
    if (remember === 'allow' || remember === 'deny') {
      s!.policy.rememberedRules[p.rule] = remember
    }
    p.resolve(approve)
    return { ok: true, found: true, ...(remember ? { remembered: `${p.rule}=${remember}` } : {}) }
  }

  /** 清除/设置“记住的决定”（会话级）。 */
  setRememberedRule(sessionId: string, rule: string, decision: 'allow' | 'deny' | null): Record<string, string> {
    const s = this.sessions.get(sessionId)
    if (!s) return {}
    if (decision === null) delete s.policy.rememberedRules[rule]
    else s.policy.rememberedRules[rule] = decision
    return { ...s.policy.rememberedRules }
  }

  private async captureDiffBase(tab: Tab): Promise<{ url: string; title: string; elements: ModelElement[]; textKeys: Set<string>; bodyText: string }> {
    let url = ''
    let title = ''
    try {
      url = tab.page.url()
      title = tab.lastTitle ?? (await tab.page.title())
    } catch { /* ignore */ }
    // diff 只读采集：不能把当前 DOM 重新盖上快照 gen（否则重渲染后的新节点会被误判为旧 ref 仍有效）
    const { elements } = await collectPageModel({ page: tab.page, cdp: tab.cdp, tab: tab.id, sid: '', detail: 'full' }, { stamp: false })
    const textKeys = new Set<string>()
    for (const e of elements) if (e.isText && e.text) { const k = normSpace(e.text); if (k) textKeys.add(k) }
    let bodyText = ''
    try { bodyText = normSpace(await tab.page.evaluate(() => document.body?.innerText ?? '')) } catch { /* ignore */ }
    return { url, title, elements, textKeys, bodyText }
  }

  private async computeDiff(tab: Tab, base: { url: string; title: string; elements: ModelElement[]; textKeys: Set<string>; bodyText: string }, _s: Session): Promise<ActDiff> {
    const diff: ActDiff = {}
    let url = ''
    let title = ''
    try {
      url = tab.page.url()
      title = await tab.page.title()
      ;(tab.page as any)._lastTitle = title
    } catch { /* ignore */ }
    if (url && url !== base.url) diff.url = url
    if (title && title !== base.title) diff.title = title
    const { elements } = await collectPageModel({ page: tab.page, cdp: tab.cdp, tab: tab.id, sid: '', detail: 'full' }, { stamp: false })
    const baseKeys = new Set(base.elements.map((e) => `${e.role}|${e.name}`))
    const nowKeys = new Set(elements.map((e) => `${e.role}|${e.name}`))
    const isInteractiveKey = (k: string) => !['paragraph', 'heading1', 'heading2', 'heading3', 'heading4', 'heading5', 'heading6', 'listitem', 'generic'].includes(k.split('|')[0])
    const appeared = [...nowKeys].filter((k) => !baseKeys.has(k) && !baseKeys.has(k.replace(/,/g, ''))).slice(0, 8)
    const disappeared = [...baseKeys].filter((k) => !nowKeys.has(k)).slice(0, 8)
    if (appeared.length) diff.appeared = appeared
    if (disappeared.length) diff.disappeared = disappeared
    const newTexts: string[] = []
    for (const e of elements) {
      if (e.isText && e.text) {
        const k = normSpace(e.text)
        if (k && !base.textKeys.has(k)) newTexts.push(k.slice(0, 160))
      }
    }
    // 内联文本（span 等）与属性变化：比较 body.innerText 的行集合（多重集）
    try {
      const nowText = normSpace(await tab.page.evaluate(() => document.body?.innerText ?? ''))
      const cnt = (str: string, sub: string) => str.split(sub).length - 1
      if (nowText !== base.bodyText) {
        const before = base.bodyText.split(/(?<=[。！？.!?;；]) |\n/).map((x) => x.trim()).filter(Boolean)
        const now = nowText.split(/(?<=[。！？.!?;；]) |\n/).map((x) => x.trim()).filter(Boolean)
        const counts = new Map<string, number>()
        for (const l of before) counts.set(l, (counts.get(l) ?? 0) + 1)
        for (const l of now) {
          const c = counts.get(l) ?? 0
          if (c > 0) counts.set(l, c - 1)
          else if (l.length <= 200 && !newTexts.some((t) => t.includes(l) || l.includes(t))) newTexts.push(l.slice(0, 160))
        }
      }
    } catch { /* ignore */ }
    if (newTexts.length) diff.addedText = newTexts.slice(0, 6)
    if (tab.pendingDialog) {
      diff.dialog = tab.pendingDialog
      tab.pendingDialog = undefined
    }
    if (tab.pendingDownload) {
      diff.download = tab.pendingDownload
      tab.pendingDownload = undefined
    }
    return diff
  }

  async tabs(sessionId: string, op: 'list' | 'new' | 'close' | 'switch', arg?: { tab?: TabId; url?: string }): Promise<TabInfo[]> {
    const s = await this.ensure(sessionId)
    if (op === 'new') await this.newTab(s, arg?.url)
    else if (op === 'close') {
      const t = this.tab(s, arg?.tab)
      s.tabs = s.tabs.filter((x) => x !== t)
      if (s.activeTab === t) { s.activeTab = s.tabs[s.tabs.length - 1]; if (s.activeTab) { try { await s.activeTab.page.bringToFront() } catch { /* ignore */ } } }
      t.closedAt = Date.now()
      // 记住被关闭的标签（最多 32 个）：之后对旧 ref 操作时报 TAB_CLOSED 而非笼统 STALE_REF
      ;((s as any).closedTabs ??= new Map()).set(t.id, { url: t.lastUrl ?? '', closedAt: t.closedAt })
      const ct = (s as any).closedTabs as Map<string, any>
      while (ct.size > 32) { const first = ct.keys().next().value as string; if (first !== undefined) ct.delete(first) }
      ;(s as any).lastTabClosedAt = t.closedAt
      // 关掉最后一个标签：直接停掉 screencast（不发无意义的轮询】，同时清理残留帧
      try { t.screencastCtl.release() } catch { /* ignore */ }
      t.screencast.frame = undefined
      t.screencast.refCount = 0
      t.screencast.active = false
      try { await t.page.close() } catch { /* ignore */ }
      if (s.tabs.length === 0) this.pushEvent?.({ event: 'session.state', params: { sessionId, paused: s.paused, tabs: 0 } })
    } else if (op === 'switch') {
      const t = this.tab(s, arg?.tab)
      s.activeTab = t
      try { await t.page.bringToFront() } catch { /* ignore */ }
    }
    return this.info(s).tabs
  }

  async setPaused(sessionId: string, paused: boolean, note?: string): Promise<void> {
    const s = await this.ensure(sessionId)
    s.paused = paused
    if (note) s.resumeNote = { note: String(note), elapsedMs: s.handoff ? Date.now() - s.handoff.createdAt : 0, ts: Date.now() }
    if (!paused) this.settleHandoff(s, { resumed: true, note: note ? String(note) : undefined })
    this.pushEvent?.({ event: 'session.state', params: { sessionId, paused, ...(note ? { note: String(note) } : {}) } })
  }

  /** 状态行（给 system-prompt 动态段用）。 */
  async stateLine(sessionId: string): Promise<string | undefined> {
    const s = this.sessions.get(sessionId)
    if (!s) return undefined
    const tab = s.activeTab
    let url: string | undefined
    let title: string | undefined
    try {
      url = tab?.page.url()
      title = tab ? await tab.page.title() : undefined
    } catch { /* ignore */ }
    return [
      url, title ? JSON.stringify(title) : '', `标签 ${s.tabs.length}`,
      s.paused ? '已暂停' : '',
      s.handoff ? `等待用户接管：${s.handoff.reason}` : '',
      s.resumeNote ? `用户已接管并恢复（${s.resumeNote.elapsedMs}ms${s.resumeNote.note ? `，备注：${s.resumeNote.note}` : ''}）` : '',
    ].filter(Boolean).join(' · ')
  }

  async closeAll(): Promise<void> {
    for (const id of [...this.sessions.keys()]) await this.close(id)
  }
}

export function assertHttpUrl(url: string): void {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    throw new BrowserError(ErrorCodes.BAD_PARAMS, `不是合法的 URL：${url}`)
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') {
    throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `只允许 http/https，拒绝 ${u.protocol}`)
  }
}

/** 空白归一化（diff 比较文本时用）。 */
function normSpace(s: string): string {
  return s.split(/\s+/).join(' ').trim()
}

import { installSessionExt } from './session-ext.ts'
installSessionExt(SessionManager)
