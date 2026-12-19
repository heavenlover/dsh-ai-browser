/**
 * Trace 存储：每个会话一个 JSONL 文件，记录所有 RPC 调用（方法、参数摘要、结果摘要、耗时、错误）。
 * 落盘前脱敏：Authorization/Cookie/密码类字段与 `type=password` 的值。
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { paths } from './util/paths.ts'

const SECRET_KEY = /pass(word)?|secret|token|cookie|authorization|api[-_]?key/i

export function tracePath(sessionId: string): string {
  const dir = join(paths().data, 'traces')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  const safe = sessionId.replace(/[^a-zA-Z0-9_.-]/g, '_').slice(0, 80) || 'default'
  return join(dir, `${safe}.jsonl`)
}

export function redact(value: any, depth = 0): any {
  if (depth > 6) return '[deep]'
  if (value === null || value === undefined) return value
  if (typeof value === 'string') {
    if (value.length > 2000) return value.slice(0, 2000) + `…(${value.length})`
    return value
  }
  if (typeof value !== 'object') return value
  if (Array.isArray(value)) return value.slice(0, 40).map((v) => redact(v, depth + 1))
  // ai-browser act 步骤：fill/type 的 text 属于用户输入（可能含密码/个人信息），trace 一律只记长度。
  if (Array.isArray((value as any).steps)) {
    const out: Record<string, any> = {}
    for (const [k, v] of Object.entries(value)) {
      if (k === 'steps') {
        out[k] = (v as any[]).map((st: any) => {
          if (st && (st.type === 'fill' || st.type === 'type') && typeof st.text === 'string') {
            return { ...st, text: '••••(' + st.text.length + ')' }
          }
          return redact(st, depth + 1)
        })
      } else if (SECRET_KEY.test(k) && (typeof v === 'string' || typeof v === 'number')) out[k] = '••••'
      else out[k] = redact(v, depth + 1)
    }
    return out
  }
  const out: Record<string, any> = {}
  for (const [k, v] of Object.entries(value)) {
    if (SECRET_KEY.test(k) && (typeof v === 'string' || typeof v === 'number')) out[k] = '••••'
    // browser_forms 的 values（按 label 填的值，可能含密码）：对象/数组里的字符串一律只记长度，键名不区分语言
    else if (k === 'values' && v && typeof v === 'object') {
      const maskMap = (x: any): any => x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([kk, vv]) => [kk, typeof vv === 'string' ? '••••(' + vv.length + ')' : (Array.isArray(vv) ? vv.map(maskMap) : maskMap(vv))])) : (typeof x === 'string' ? '••••(' + x.length + ')' : x)
      const maskArr = (x: any[]): any[] => x.map((it) => it && typeof it === 'object' ? Object.fromEntries(Object.entries(it).map(([kk, vv]) => [kk, (kk === 'label' || kk === 'name' || kk === 'ref' || kk === 'op') ? vv : (typeof vv === 'string' ? '••••(' + vv.length + ')' : vv)])) : maskMap(it))
      out[k] = Array.isArray(v) ? maskArr(v) : maskMap(v)
    }
    else out[k] = redact(v, depth + 1)
  }
  return out
}

export interface TraceEntry {
  ts: number
  sessionId: string
  method: string
  params?: any
  ok: boolean
  code?: string
  message?: string
  durationMs?: number
  resultSummary?: string
}

export function appendTrace(entry: TraceEntry): void {
  try {
    const p = tracePath(entry.sessionId)
    appendFileSync(p, JSON.stringify({ ...entry, params: redact(entry.params) }) + '\n', 'utf8')
  } catch {
    /* trace 失败不影响主流程 */
  }
}

export function traceInfo(sessionId: string): { path: string; entries: number; bytes: number } {
  const p = tracePath(sessionId)
  let entries = 0
  let bytes = 0
  try {
    if (existsSync(p)) {
      bytes = statSync(p).size
      entries = readFileSync(p, 'utf8').split('\n').filter(Boolean).length
    }
  } catch { /* ignore */ }
  return { path: p, entries, bytes }
}

/** 读取最近 N 条 trace（供 /browser trace 或调试）。 */
export function readTraceTail(sessionId: string, n = 20): string[] {
  const p = tracePath(sessionId)
  try {
    if (!existsSync(p)) return []
    const lines = readFileSync(p, 'utf8').split('\n').filter(Boolean)
    return lines.slice(-n)
  } catch {
    return []
  }
}
