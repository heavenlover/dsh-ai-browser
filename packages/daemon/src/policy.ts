/**
 * 策略层（README 第 10 节 / M2）：
 *  - 域名白名单/黑名单（当白名单非空时只允许匹配；黑名单总是拒绝）
 *  - 敏感动作确认闸门：命中规则的动作返回 NEEDS_CONFIRMATION + request_id，
 *    由用户（客户端面板 / /browser confirm 命令）批准后重发或由 browser_confirm 继续
 *  - 凭据保护：密码框值永不回显（注入层已做）；trace 脱敏（trace.ts 已做）
 *
 * 默认规则（可用 browser_policy 修改）：
 *  - 点击文案匹配 删除|支付|购买|下单|提交订单|Delete|Pay|Buy|Purchase|Unsubscribe|Cancell
 *  - 提交含密码框的表单（click 落在 <form> 内且 form 有 input[type=password]）
 *  - 下载类链接（.zip/.exe/.dmg/.msi/.apk/.pdf 或 download 属性）
 *  - upload 步骤（上传文件）
 *  - eval（页面内执行 JS 的逃生口）
 */
import { BrowserError, ErrorCodes } from '@dsh-ai-browser/protocol'

export interface PolicyConfig {
  allowDomains: string[]
  denyDomains: string[]
  /** 是否启用确认闸门（默认开）。 */
  confirmSensitive: boolean
  /** 在默认敏感文案上追加（正则源字符串）。 */
  extraSensitiveText?: string[]
  /** 会话内“记住的决定”：rule → 'allow' | 'deny'。命中即直接放行/直接拒绝，不再询问。 */
  rememberedRules: Record<string, 'allow' | 'deny'>
  /** 确认等待超时（毫秒，默认 60000）。 */
  confirmTimeoutMs: number
}

export const DEFAULT_SENSITIVE_TEXT = [
  '删除', '删除账户', '注销', '支付', '付款', '购买', '下单', '提交订单', '确认支付', '立即支付',
  'Delete', 'Remove account', 'Close account', 'Pay', 'Purchase', 'Buy now', 'Checkout', 'Place order', 'Unsubscribe', 'Cancel subscription',
]

export function defaultPolicy(): PolicyConfig {
  return { allowDomains: [], denyDomains: [], confirmSensitive: true, rememberedRules: {}, confirmTimeoutMs: 60000 }
}

export function hostOf(url: string): string | undefined {
  try {
    const u = new URL(url)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return undefined
    return u.hostname.toLowerCase()
  } catch {
    return undefined
  }
}

/** 域名匹配：精确，或 `.example.com` / `example.com` 匹配其子域。白名单非空时要求匹配。 */
export function domainAllowed(host: string, policy: PolicyConfig): boolean {
  const h = host.toLowerCase()
  for (const d of policy.denyDomains) {
    if (matchDomain(h, d)) return false
  }
  if (policy.allowDomains.length === 0) return true
  return policy.allowDomains.some((d) => matchDomain(h, d))
}

function matchDomain(host: string, pattern: string): boolean {
  const p = pattern.toLowerCase().replace(/^\*\./, '').replace(/^\./, '')
  if (!p) return false
  return host === p || host.endsWith('.' + p)
}

export function assertUrlAllowed(url: string, policy: PolicyConfig): void {
  const host = hostOf(url)
  if (!host) throw new BrowserError(ErrorCodes.BLOCKED_BY_POLICY, `只允许 http/https：${url.slice(0, 80)}`)
  if (!domainAllowed(host, policy)) {
    const denied = policy.denyDomains.find((d) => matchDomain(host, d))
    throw new BrowserError(
      ErrorCodes.BLOCKED_BY_POLICY,
      denied ? `域名 ${host} 在拒绝列表中` : `域名 ${host} 不在白名单中（/browser allow <domain> 可添加）`,
      { host },
    )
  }
}

export interface ConfirmableAction {
  type: string
  /** 用于显示的摘要，如 `点击 "删除账户"`。 */
  summary: string
  /** 触发的规则名，如 `text:删除` / `password-form` / `download` / `upload` / `eval`。 */
  rule: string
}

const DOWNLOAD_EXT = /\.(zip|exe|msi|dmg|pkg|apk|tar|gz|7z|rar|pdf|docx?|xlsx?|pptx?)(\?|#|$)/i

/**
 * 判断一个动作是否命中确认闸门。需要页面上下文时传 hints：
 *  - click: { name, href?, target?: 'download', inPasswordForm?: boolean }
 *  - upload / eval 总是敏感
 */
export function checkSensitive(step: any, hints?: { name?: string; href?: string; download?: boolean; inPasswordForm?: boolean }, extraSensitiveText?: string[]): ConfirmableAction | undefined {
  const type = String(step?.type ?? '')
  if (type === 'upload') {
    return { type, summary: `上传文件 ${Array.isArray(step.paths) ? step.paths.length : 0} 个到 ${step.ref}`, rule: 'upload' }
  }
  if (type === 'eval') {
    return { type, summary: `在页面执行 JS：${String(step.code ?? '').slice(0, 60)}`, rule: 'eval' }
  }
  if (type === 'select' && hints?.name && DEFAULT_SENSITIVE_TEXT.some((t) => hints.name!.includes(t))) {
    // 选择敏感选项（通常配合后面的点击，这里不重复确认——由 click 触发）
    return undefined
  }
  if (type === 'click' || type === 'type' || type === 'press') {
    const name = hints?.name ?? ''
    const text = type === 'press' && step.key === 'Enter' ? `${name} [Enter]` : name
    const rule = sensitiveTextRule(hints?.name ?? '', extraSensitiveText)
    if (rule) return { type, summary: `点击/提交 "${text}"（触发规则 ${rule}）`, rule }
    if (hints?.download || (hints?.href && DOWNLOAD_EXT.test(hints.href))) {
      return { type, summary: `下载 ${hints?.href ?? hints?.name ?? ''}`.slice(0, 120), rule: 'download' }
    }
    if (hints?.inPasswordForm && (type === 'click' || (type === 'press' && step.key === 'Enter'))) {
      return { type, summary: `提交包含密码框的表单（${hints.name || '按钮'}）`, rule: 'password-form' }
    }
  }
  return undefined
}

export function sensitiveTextRule(name: string, extra?: string[]): string | undefined {
  if (!name) return undefined
  for (const t of [...DEFAULT_SENSITIVE_TEXT, ...(extra ?? [])]) {
    if (t && name.includes(t)) return `text:${t}`
  }
  return undefined
}
