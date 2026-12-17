/**
 * @dsh-ai-browser/client —— 连接 daemon 的轻量客户端（供 CLI / 插件 / 测试共用）。
 *  - ensureDaemon()：读 <AIB_HOME>/daemon.json；不在线则自动拉起 daemon 并等待就绪。
 *  - RpcClient：WebSocket JSON-RPC，自动重连、请求超时、取消（AbortSignal）。
 */
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BrowserError, ErrorCodes, type OpenResult, type SessionInfo, type TabInfo } from '@dsh-ai-browser/protocol'

export interface DaemonInfo {
  pid: number
  port: number
  token: string
  version: string
  startedAt?: number
}

export interface ClientOptions {
  /** 数据目录（默认 <项目根>/.data）；可用 AIB_HOME 覆盖。 */
  home?: string
  /** 不自动拉起 daemon，只连已有的。 */
  noSpawn?: boolean
  /** daemon 入口脚本路径（默认项目内 packages/daemon/src/main.ts）。 */
  daemonEntry?: string
}

function projectRoot(): string {
  // client 位于 packages/client/src 或打包后同目录；用两级上找 package.json
  return process.env.AIB_ROOT || new URL('../../../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
}

export function aiBrowserHome(opts: ClientOptions = {}): string {
  return opts.home || process.env.AIB_HOME || join(projectRoot(), '.data')
}

export function daemonInfoPath(opts: ClientOptions = {}): string {
  return join(aiBrowserHome(opts), 'daemon.json')
}

export function readDaemonInfo(opts: ClientOptions = {}): DaemonInfo | undefined {
  const f = daemonInfoPath(opts)
  if (!existsSync(f)) return undefined
  try {
    return JSON.parse(readFileSync(f, 'utf8')) as DaemonInfo
  } catch {
    return undefined
  }
}

async function health(info: DaemonInfo): Promise<boolean> {
  try {
    const res = await fetch(`http://127.0.0.1:${info.port}/health`, { signal: AbortSignal.timeout(600) } as any)
    if (!res.ok) return false
    const j: any = await res.json()
    return j.pid === info.pid
  } catch {
    return false
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

/** 确保 daemon 在线。返回 daemon 信息；失败时抛出明确错误（含 KERNEL_MISSING 原因）。 */
export async function ensureDaemon(opts: ClientOptions = {}): Promise<DaemonInfo> {
  const existing = readDaemonInfo(opts)
  if (existing && (await health(existing))) return existing

  const errFile = join(aiBrowserHome(opts), 'daemon.error.json')
  if (opts.noSpawn) {
    if (existsSync(errFile)) {
      try {
        const e = JSON.parse(readFileSync(errFile, 'utf8'))
        throw new BrowserError(e.code ?? ErrorCodes.INTERNAL, e.message ?? 'daemon failed to start')
      } catch (err) {
        if (err instanceof BrowserError) throw err
      }
    }
    throw new BrowserError(ErrorCodes.INTERNAL, 'daemon 不在线，且未允许自动拉起')
  }

  const entry = resolveDaemonEntry(opts)
  if (!existsSync(entry)) throw new BrowserError(ErrorCodes.INTERNAL, `找不到 daemon 入口：${entry}（可设 AIB_ROOT 或 AIB_DAEMON_ENTRY）`)
  // 运行时无关：bun 用 `bun run`；node/electron 用 `node <entry>`（daemon bundle 是 node 目标，含 ws）
  const isBun = !!(process as any).versions?.bun
  const args = isBun ? ['run', entry] : [entry]
  const child = spawn(process.execPath, args, {
    detached: true,
    stdio: 'ignore',
    env: { ...process.env, AIB_HOME: aiBrowserHome(opts) },
    windowsHide: true,
  })
  child.unref()

  const deadline = Date.now() + 30000
  while (Date.now() < deadline) {
    await sleep(150)
    const info = readDaemonInfo(opts)
    if (info && (await health(info))) return info
    if (existsSync(errFile)) {
      try {
        const e = JSON.parse(readFileSync(errFile, 'utf8'))
        throw new BrowserError(e.code ?? ErrorCodes.INTERNAL, e.message ?? 'daemon failed to start')
      } catch (err) {
        if (err instanceof BrowserError) throw err
      }
    }
  }
  throw new BrowserError(ErrorCodes.TIMEOUT, `daemon 在 30s 内未就绪（入口 ${entry}）`)
}

export interface RpcEvent {
  event: string
  params: any
}

type Pending = { resolve: (v: any) => void; reject: (e: any) => void; timer: any; method: string }

export class RpcClient {
  private ws?: WebSocket
  private seq = 0
  private pending = new Map<number, Pending>()
  private listeners = new Set<(ev: RpcEvent) => void>()
  private info: DaemonInfo
  private connecting?: Promise<void>
  private closed = false

  constructor(info: DaemonInfo) {
    this.info = info
  }

  async connect(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return
    if (this.connecting) return this.connecting
    this.connecting = new Promise((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${this.info.port}/ws`, { headers: { authorization: `Bearer ${this.info.token}` } } as any)
      ws.addEventListener('open', () => {
        this.ws = ws
        resolve()
      })
      ws.addEventListener('error', (e: any) => {
        reject(new BrowserError(ErrorCodes.INTERNAL, `无法连接 daemon：${e?.message ?? e}`))
      })
      ws.addEventListener('close', () => {
        this.ws = undefined
        for (const [, p] of this.pending) {
          clearTimeout(p.timer)
          p.reject(new BrowserError(ErrorCodes.INTERNAL, `daemon 连接已关闭（${p.method}）`))
        }
        this.pending.clear()
        if (!this.closed) this.connecting = undefined
      })
      ws.addEventListener('message', (ev: MessageEvent) => {
        let msg: any
        try {
          msg = JSON.parse(String(ev.data))
        } catch {
          return
        }
        if (msg.event) {
          for (const l of this.listeners) {
            try {
              l(msg)
            } catch { /* ignore */ }
          }
          return
        }
        if (msg.id !== undefined && msg.id !== null) {
          const p = this.pending.get(msg.id)
          if (!p) return
          this.pending.delete(msg.id)
          clearTimeout(p.timer)
          if (msg.error) {
            const err = new BrowserError(msg.error.code ?? ErrorCodes.INTERNAL, msg.error.message ?? 'rpc error', msg.error.data)
            p.reject(err)
          } else {
            p.resolve(msg.result)
          }
        }
      })
    }).finally(() => {
      this.connecting = undefined
    })
    return this.connecting
  }

  onEvent(fn: (ev: RpcEvent) => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  async call<T = any>(method: string, params: Record<string, any> = {}, opts: { timeoutMs?: number; signal?: AbortSignal } = {}): Promise<T> {
    await this.connect()
    if (!this.ws) throw new BrowserError(ErrorCodes.INTERNAL, 'daemon 未连接')
    const id = ++this.seq
    const timeoutMs = opts.timeoutMs ?? 60000
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new BrowserError(ErrorCodes.TIMEOUT, `RPC 超时（${method}，${timeoutMs}ms）`))
      }, timeoutMs)
      if (opts.signal) {
        if (opts.signal.aborted) {
          clearTimeout(timer)
          reject(new BrowserError(ErrorCodes.CANCELLED, '已取消'))
          return
        }
        opts.signal.addEventListener('abort', () => {
          const p = this.pending.get(id)
          if (p) {
            this.pending.delete(id)
            clearTimeout(p.timer)
            reject(new BrowserError(ErrorCodes.CANCELLED, '已取消'))
          }
        })
      }
      this.pending.set(id, { resolve, reject, timer, method })
      this.ws!.send(JSON.stringify({ id, method, params }))
    })
  }

  // ---- 便捷方法 ----
  open(sessionId: string, url: string, extra: Record<string, any> = {}) {
    return this.call<OpenResult>('page.open', { sessionId, url, ...extra }, { timeoutMs: (extra.timeoutMs ?? 45000) + 5000 })
  }
  snapshot(sessionId: string, extra: Record<string, any> = {}) {
    return this.call<any>('session.snapshot', { sessionId, ...extra })
  }
  act(sessionId: string, extra: Record<string, any> = {}) {
    return this.call<any>('page.act', { sessionId, ...extra }, { timeoutMs: (extra.timeoutMs ?? 15000) * Math.max(1, (extra.steps?.length ?? 1)) + 5000 })
  }
  tabs(sessionId: string, op: 'list' | 'new' | 'close' | 'switch', extra: Record<string, any> = {}) {
    return this.call<TabInfo[]>(`tabs.${op}`, { sessionId, ...extra })
  }
  sessionState(sessionId: string) {
    return this.call<SessionInfo | null>('session.status', { sessionId })
  }
  stateLine(sessionId: string) {
    return this.call<{ line?: string }>('session.stateLine', { sessionId })
  }
  pause(sessionId: string, paused: boolean) {
    return this.call(paused ? 'session.pause' : 'session.resume', { sessionId })
  }
  close(): void {
    this.closed = true
    try {
      this.ws?.close()
    } catch { /* ignore */ }
    this.ws = undefined
  }
}

/** 一步到位：确保 daemon 在线并返回已连接的客户端。 */
export async function connect(opts: ClientOptions = {}): Promise<{ client: RpcClient; info: DaemonInfo }> {
  const info = await ensureDaemon(opts)
  const client = new RpcClient(info)
  await client.connect()
  return { client, info }
}
