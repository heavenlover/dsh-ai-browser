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
  NOT_FOUND: 'NOT_FOUND',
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

/** `browser_act` 的步骤类型。 */
export type ActStep =
  | { type: 'click'; ref: string; button?: 'left' | 'right' | 'middle' }
  | { type: 'dblclick'; ref: string }
  | { type: 'rightClick'; ref: string }
  | { type: 'fill'; ref: string; text: string }
  | { type: 'type'; ref: string; text: string; submit?: boolean }
  | { type: 'select'; ref: string; value: string }
  | { type: 'check' | 'uncheck'; ref: string }
  | { type: 'hover'; ref: string }
  | { type: 'press'; ref?: string; key: string }
  | { type: 'scroll'; ref?: string; dy?: number; dx?: number }
  | { type: 'scrollTo'; ref?: string; y?: number; x?: number; text?: string }
  | { type: 'drag'; from: string; to: string; steps?: number }
  | { type: 'clickAt'; x: number; y: number; button?: 'left' | 'right' | 'middle' }
  | { type: 'moveTo'; x: number; y: number }
  | { type: 'upload'; ref: string; paths: string[] }
  | { type: 'back' | 'forward' | 'reload' }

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
