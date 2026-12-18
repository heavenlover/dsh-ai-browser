/**
 * @dsh-ai-browser/client —— 连接 daemon 的轻量客户端（供 CLI / 插件 / 测试共用）。
 *  - ensureDaemon()：读 <AIB_HOME>/daemon.json；不在线则自动拉起 daemon 并等待就绪。
 *  - RpcClient：WebSocket JSON-RPC，自动重连、请求超时、取消（AbortSignal）。
 */
import { spawn } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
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

/** 项目根：AIB_ROOT > 从本文件向上找 dsh-ai-browser-workspace 或 .browsers > 向上 3 层。 */
function projectRoot(): string {
  if (process.env.AIB_ROOT) return process.env.AIB_ROOT
  let dir = dirname(fileURLToPath(import.meta.url))
  for (let i = 0; i < 8; i++) {
    try {
      if (existsSync(join(dir, '.browsers'))) return dir
      const pj = join(dir, 'package.json')
      if (existsSync(pj) && (JSON.parse(readFileSync(pj, 'utf8')) as any).name === 'dsh-ai-browser-workspace') return dir
    } catch { /* ignore */ }
    const up = dirname(dir)
    if (up === dir) break
    dir = up
  }
  return resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
}

/**
 * daemon 入口解析（按优先级）：
 *  1. opts.daemonEntry / AIB_DAEMON_ENTRY
 *  2. 与插件同包的 daemon bundle（插件打包环境）：<lib 目录>/../daemon/daemon.js（node 目标、含 ws，任何运行时都能跑）
 *  3. <root>/packages/daemon/dist/daemon.js（构建产物）
 *  4. <root>/packages/daemon/src/main.ts（源码环境，需 bun / node>=22.6 类型剥离）
 */
function resolveDaemonEntry(opts: ClientOptions): string {
  if (opts.daemonEntry) return opts.daemonEntry
  if (process.env.AIB_DAEMON_ENTRY) return process.env.AIB_DAEMON_ENTRY
  const here = dirname(fileURLToPath(import.meta.url))
  for (const rel of ['../daemon/daemon.js', '../../daemon/daemon.js', './daemon/daemon.js']) {
    const c = resolve(here, rel)
    if (existsSync(c)) return c
  }
  const root = projectRoot()
  const dist = join(root, 'packages', 'daemon', 'dist', 'daemon.js')
  if (existsSync(dist)) return dist
  return join(root, 'packages', 'daemon', 'src', 'main.ts')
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

interface RuntimeChoice { kind: 'bun' | 'node'; bin: string; env?: Record<string, string> }

function isFile(p: string): boolean { try { return existsSync(p) && statSync(p).isFile() } catch { return false } }

/** 在 PATH 里找一个可执行文件（Windows 会加 .exe / .cmd）。 */
function which(name: string): string | undefined {
  const pathEnv = process.env.PATH || process.env.Path || ''
  const exts = process.platform === 'win32' ? ['.exe', '.cmd', '.bat', ''] : ['']
  for (const dir of pathEnv.split(process.platform === 'win32' ? ';' : ':')) {
    if (!dir) continue
    for (const ext of exts) {
      const c = join(dir, name + ext)
      if (isFile(c)) return c
    }
  }
  return undefined
}

function globDshNode(): string | undefined {
  const dshHome = process.env.DSH_HOME || join(process.env.USERPROFILE || process.env.HOME || '.', '.dsh')
  const cands: string[] = []
  const rtDir = join(dshHome, 'dsh-runtimes')
  try {
    for (const d of readdirSync(rtDir)) cands.push(join(rtDir, d, 'dependencies', 'node', 'bin', 'node.exe'), join(rtDir, d, 'dependencies', 'node', 'bin', 'node'))
  } catch { /* ignore */ }
  for (const c of cands) if (isFile(c)) return c
  return undefined
}

function resolveRuntime(): RuntimeChoice {
  const explicit = process.env.AIB_RUNTIME
  if (explicit && isFile(explicit)) return { kind: /bun/i.test(explicit) ? 'bun' : 'node', bin: explicit }
  const v: any = (process as any).versions || {}
  if (v.bun) return { kind: 'bun', bin: process.execPath }
  if (v.node && !v.electron && v.node) return { kind: 'node', bin: process.execPath }
  const dshNode = globDshNode()
  if (dshNode) return { kind: 'node', bin: dshNode }
  const bun = which('bun')
  if (bun) return { kind: 'bun', bin: bun }
  const node = which('node')
  if (node) return { kind: 'node', bin: node }
  // Electron 宿主：以 node 模式运行（ELECTRON_RUN_AS_NODE=1）
  if (v.electron) return { kind: 'node', bin: process.execPath, env: { ELECTRON_RUN_AS_NODE: '1' } }
  return { kind: 'node', bin: process.execPath }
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
  // 运行时无关：daemon 是 node 目标 bundle（含 ws），node 与 bun 都能跑。
  // DSH 桌面端里 process.execPath 是 Electron（不是 node）——必须找一个能跑 JS 的运行时：
  //  1. 当前进程是 bun → 直接用 bun
  //  2. 当前进程是 node → node
  //  3. AIB_RUNTIME 环境变量指定
  //  4. DSH 自带 node（$DSH_HOME/dsh-runtimes/*/dependencies/node/bin/node[.exe] 或 runtime/primary-runtime 下）
  //  5. PATH 上的 bun / node
  //  6. 最后回退到 process.execPath + ELECTRON_RUN_AS_NODE=1（Electron 以 node 模式跑脚本）
  const rt = resolveRuntime()
  const args = rt.kind === 'bun' ? ['run', entry] : [entry]
  const child = spawn(rt.bin, args, {
    detached: true,
    stdio: 'ignore',
    env: { ...process.env, AIB_HOME: aiBrowserHome(opts), ...(rt.env ?? {}) },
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
    this.connecting = new Promise<void>((resolve, reject) => {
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
  snapshot(sessionId: string, extra: Record<string, any> = {}, opts: { timeoutMs?: number; signal?: AbortSignal } = {}) {
    return this.call<any>('session.snapshot', { sessionId, ...extra }, opts)
  }
  act(sessionId: string, extra: Record<string, any> = {}, opts: { timeoutMs?: number; signal?: AbortSignal } = {}) {
    return this.call<any>('page.act', { sessionId, ...extra }, { timeoutMs: (extra.timeoutMs ?? 15000) * Math.max(1, (extra.steps?.length ?? 1)) + 5000, signal: opts.signal })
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
