/**
 * @dsh-ai-browser/protocol — 插件 / CLI 与 daemon 之间的共享类型与常量。
 *
 * 传输：127.0.0.1 上的 WebSocket，JSON-RPC 2.0 风格（{ id, method, params } → { id, result | error }）。
 * 无请求 ID 的消息是事件推送：{ event: "page.action" | "page.screencast" | "page.dialog" | "page.download" | "session.confirm", params }。
 */

export const PROTOCOL_VERSION = 1

/** 稳定错误码（模型和 UI 都按这个分支）。 */
export const ErrorCodes = {
  STALE_REF: 'STALE_REF',
  TAB_CLOSED: 'TAB_CLOSED',
  NOT_FOUND: 'NOT_FOUND',
  AMBIGUOUS: 'AMBIGUOUS',
  ASSERT_FAILED: 'ASSERT_FAILED',
  TIMEOUT: 'TIMEOUT',
  PAUSED: 'PAUSED',
  NEEDS_CONFIRMATION: 'NEEDS_CONFIRMATION',
  BLOCKED_BY_POLICY: 'BLOCKED_BY_POLICY',
  NEEDS_HUMAN: 'NEEDS_HUMAN',
  KERNEL_MISSING: 'KERNEL_MISSING',
  CANCELLED: 'CANCELLED',
  BAD_PARAMS: 'BAD_PARAMS',
  INTERNAL: 'INTERNAL',
} as const
export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes]

export class BrowserError extends Error {
  code: ErrorCode
  data?: Record<string, unknown>
  constructor(code: ErrorCode, message: string, data?: Record<string, unknown>) {
    super(message)
    this.name = 'BrowserError'
    this.code = code
    this.data = data
  }
  toJSON() {
    return { code: this.code, message: this.message, ...(this.data ? { data: this.data } : {}) }
  }
}

/** 快照细节档位（详见 README 7.2 / 7.6）。 */
export type Detail = 'outline' | 'full' | 'focus'

export interface SnapshotOptions {
  detail?: Detail
  /** 仅看某个子树（focus 档默认要求）。 */
  within?: string
  /** 从上次输出来继续读的游标。 */
  cursor?: string
  /** 输出字节预算，daemon 会按预算截断并给续读游标。 */
  budget?: number
}

export interface Snapshot {
  sid: string
  tab: string
  url: string
  title: string
  /** 状态头（L0），一行文本。 */
  status: string
  /** 语义树文本（已按预算截断）。 */
  text: string
  /** 是否被截断，以及续读游标。 */
  truncated: boolean
  cursor?: string
  /** 本次快照元素数（截断前）。 */
  elementCount: number
  bytes: number
  /** 本次渲染被折叠掉的条目数（大列表）。 */
  folded?: number
  untrusted: true
}

export type TabId = string // "t1", "t2"...

export interface TabInfo {
  id: TabId
  url: string
  title: string
  active: boolean
}

export interface OpenParams {
  sessionId: string
  url: string
  newTab?: boolean
  /** 等待策略：load（默认）/ domcontentloaded / network（再等网络空闲）。 */
  waitUntil?: 'load' | 'domcontentloaded' | 'network'
  timeoutMs?: number
}

export interface OpenResult {
  tab: TabId
  sid: string
  url: string
  title: string
  status: string
  text: string
  truncated: boolean
  bytes: number
  elementCount: number
  /** 本次渲染被折叠掉的条目数（大列表）。 */
  folded?: number
}

/** 步骤级等待条件（browser_act 每步的 wait_for）：满足即可继续；超时不算失败，只记 waitTimedOut。 */
export interface StepWaitFor {
  selector?: string
  text?: string
  url?: string
  js?: string
  /** 简单延时（毫秒）。 */
  ms?: number
}

/** 语义定位器（browser_act step 的 target / browser_assert 的 target）：按含义定位元素，不依赖 @eN 代际号。 */
export interface Locator {
  /** 可访问性角色（与快照中的 role 同口径：button/link/textbox/checkbox/combobox/heading…）。 */
  role?: string
  /** 可访问名：字符串 = 归一化空白 + 大小写不敏感子串；"=精确" = 精确匹配；/正则/ = 正则。 */
  name?: string
  /** 表单字段标签：<label for> / 包裹 label / aria-label / aria-labelledby。 */
  label?: string
  /** 元素可见文本（取最内层可见命中）。 */
  text?: string
  /** placeholder 属性。 */
  placeholder?: string
  /** data-testid / data-test-id / data-cy / data-qa 的精确值。 */
  testid?: string
  /** CSS 选择器兑底。 */
  selector?: string
  /** 多个命中时的 0-based 下标；缺省要求唯一（不唯一报 AMBIGUOUS + 候选）。 */
  nth?: number
}

/** 选中元素的定位方式：ref（@eN，当前快照）或 target（语义定位器，动作时现算）。 */
export type StepTarget = { ref: string; target?: undefined } | { ref?: undefined; target: Locator }

/** verify_after（browser_act 步骤）：必须满足的断言条件（不满足则 step ok:false + ASSERT_FAILED）。 */
export interface StepVerify {
  url?: string
  text?: string
  selector?: string
  target?: Locator
  visible?: boolean
  checked?: boolean
  value?: string
  count?: number
  no_console_errors?: boolean
  no_failed_requests?: boolean
  /** 轮询超时（默认 5000）；在超时内反复检查直到全部满足。 */
  timeout_ms?: number
}

/** 所有步骤共有的可选字段。 */
export interface StepCommon {
  /** 该步成功后等条件满足（超时只记 waitTimedOut，不失败）。 */
  wait_for?: StepWaitFor
  /** 该步成功后必须满足的断言（不满足则失败 ASSERT_FAILED 并生成证据包）；与 wait_for 叠加时先 wait_for 再 verify_after。 */
  verify_after?: StepVerify
  /** 覆盖该步默认超时（毫秒）。 */
  timeout_ms?: number
  /** true：该步失败不中止后续步骤，也不让总 ok 变 false。 */
  optional?: boolean
}

/** `browser_act` 的步骤类型。可交互单元素步骤可用 target（语义定位器）代替 ref。 */
export type ActStep = StepCommon & (
  | ({ type: 'click'; button?: 'left' | 'right' | 'middle' } & StepTarget)
  | ({ type: 'dblclick' } & StepTarget)
  | ({ type: 'rightClick' } & StepTarget)
  | ({ type: 'fill'; text: string } & StepTarget)
  | ({ type: 'type'; text: string; submit?: boolean; delay_ms?: number } & StepTarget)
  | ({ type: 'select'; value: string } & StepTarget)
  | ({ type: 'check' | 'uncheck' } & StepTarget)
  | ({ type: 'hover' } & StepTarget)
  | ({ type: 'press'; key: string; ref?: string; target?: Locator })
  | { type: 'scroll'; ref?: string; dy?: number; dx?: number }
  | { type: 'scrollTo'; ref?: string; y?: number; x?: number; text?: string }
  | { type: 'drag'; from: string; to: string; steps?: number }
  | { type: 'clickAt'; x: number; y: number; button?: 'left' | 'right' | 'middle' }
  | { type: 'moveTo'; x: number; y: number }
  | { type: 'upload'; ref: string; paths: string[] }
  | { type: 'back' | 'forward' | 'reload' }
)

export interface ActParams {
  sessionId: string
  tab?: TabId
  steps: ActStep[]
  observe?: boolean
  settle?: 'dom' | 'network' | 'none'
  detail?: Detail
  timeoutMs?: number
}

export interface StepResult {
  index: number
  type: ActStep['type']
  ok: boolean
  /** 失败时给出错误码和可执行的下一步建议。 */
  code?: ErrorCode
  message?: string
  rebound?: boolean
  /** 点击被瞬时遮挡时自动重试了一次。 */
  retried?: boolean
  /** 该步 optional:true（失败不中止后续）。 */
  optional?: boolean
  /** wait_for 超时（不算失败）。 */
  waitTimedOut?: boolean
  /** wait_for 满足描述（如 "selector #x 已出现"）。 */
  waitOk?: string
  /** target 定位器命中时的描述 { role, name, tag, ref? }。 */
  matched?: { role: string; name: string; tag: string; ref?: string }
  /** verify_after 结果（assert 格式，不抛错）。 */
  verify?: { ok: boolean; checks: Array<{ name: string; ok: boolean; expected: any; actual: any }>; message: string; report?: { path: string; md: string; screenshot?: string } }
  /** 失败 evidence 报告路径（verify_after 失败 / 证据包）。 */
  report?: { path: string; md: string; screenshot?: string }
  durationMs: number
}

export interface ActDiff {
  url?: string
  title?: string
  addedText?: string[]
  appeared?: string[]
  disappeared?: string[]
  dialog?: { type: string; message: string; accepted: boolean }
  download?: { suggestedFilename: string; path: string }
}

/** browser_ask（v0.7）：在面板里向用户提一个问题（选项 / 文本），阻塞等待回答。 */
export interface AskRequest {
  requestId: string
  question: string
  options?: string[]
  multi?: boolean
  allow_text?: boolean
  createdAt: number
  deadlineAt?: number
}

/** browser_ask 的回答（超时/取消时 answered=false，不抛错）。 */
export interface AskAnswer {
  answered: boolean
  choice?: string | null
  choices?: string[]
  text?: string
  elapsedMs: number
  timedOut?: boolean
}

/** browser_highlight：面板画面上的一块高亮区（视口 CSS 像素坐标，与 pickAt 同口径）。 */
export interface SpotlightBox {
  ref?: string
  selector?: string
  label?: string
  role?: string
  name?: string
  rect: { x: number; y: number; w: number; h: number }
}

export interface ConfirmRequest {
  requestId: string
  stepIndex: number
  type: string
  summary: string
  rule: string
}

export interface ActResult {
  ok: boolean
  steps: StepResult[]
  /** 需要用户确认时返回（status = "needs_confirmation"）；动作未执行。 */
  status?: 'ok' | 'needs_confirmation'
  confirm?: ConfirmRequest
  diff?: ActDiff
  sid?: string
  /** 动作后快照的页面状态头（与上面的 status 区分）。 */
  pageStatus?: string
  text?: string
  truncated?: boolean
  cursor?: string
  bytes?: number
  elementCount?: number
}

export interface SessionInfo {
  sessionId: string
  tabs: TabInfo[]
  activeTab?: TabId
  paused: boolean
  createdAt: number
  lastUsedAt: number
  toolCalls: number
}

/** 推送事件（daemon → 客户端）。 */
export type PushEvent =
  | { event: 'page.screencast'; params: { sessionId: string; tab: TabId; data: string; mime: string; ts: number } }
  | { event: 'page.action'; params: { sessionId: string; tab: TabId; step: ActStep; result: StepResult; ts: number } }
  | { event: 'session.confirm'; params: { sessionId: string; requestId: string; summary: string } }
  | { event: 'session.state'; params: { sessionId: string; paused: boolean } }
  | { event: 'session.handoff'; params: { sessionId: string; requestId: string; reason: string; note?: string; deadlineAt?: number } }
  | { event: 'session.ask'; params: { sessionId: string; requestId: string; question: string; options?: string[]; multi?: boolean; allow_text?: boolean; deadlineAt?: number } }
  | { event: 'page.spotlight'; params: { sessionId: string; tab: TabId; boxes: SpotlightBox[]; ts: number; ttlMs: number } }
  | { event: 'page.human'; params: { sessionId: string; tab: TabId; count: number; ts: number } }
  | { event: 'kernel.state'; params: { restarts: number; ts: number } }

/** 渲染给模型的状态头（用于 system-prompt/assemble 动态段）。 */
export function formatStateLine(info: {
  url?: string
  title?: string
  tabs?: number
  paused?: boolean
  busy?: boolean
}): string {
  const parts: string[] = []
  if (info.url) parts.push(info.url)
  if (info.title) parts.push(`"${info.title}"`)
  if (info.tabs !== undefined) parts.push(`标签 ${info.tabs}`)
  if (info.paused) parts.push('已暂停')
  if (info.busy) parts.push('执行中')
  return parts.join(' · ')
}
