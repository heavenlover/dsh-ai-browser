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

/**
 * 从 WebSocket 的 error 事件里抽出一段非空、可读的诊断文本。
 *
 * 宿主差异（实测）：
 *  - 浏览器 / Bun / undici：ErrorEvent.message 是空格串（如 "Expected 101 status code"），真错误在 ErrorEvent.error。
 *  - Electron / Node 24 的 global WebSocket：握手 401 或 ECONNREFUSED 时 message === ""，error 是个只有
 *    code 的 TypeError（fetch failed），close 才是 1006 —— 旧代码取 e.message 就得到「无法连接 daemon：」（空）。
 * 所以这里按 candidate 逐层取，全部取不到才回退到 close code。
 */
function describeWsError(e: any): string {
  const pick = (v: any, depth = 0): string => {
    if (v === undefined || v === null || depth > 4) return ''
    const m = typeof v === 'string' ? v : v.message !== undefined ? v.message : ''
    const s = String(m ?? '').trim()
    if (s && s !== 'TypeError' && s !== 'undefined') return s
    const code = v.code ? String(v.code) : ''
    if (code) return code
    // fetch failed 把真原因藏在 cause 里（undici / Node 原生 WebSocket 都是）
    if (v.cause) {
      const c = pick(v.cause, depth + 1)
      if (c) return c
    }
    return ''
  }
  const first = pick(e) || pick(e?.error) || pick(e?.error?.cause)
  if (first) return first
  const code = e?.error?.code || e?.code
  if (code) return String(code)
  return ''
}

export class RpcClient {
  private ws?: WebSocket
  private seq = 0
  private pending = new Map<number, Pending>()
  private listeners = new Set<(ev: RpcEvent) => void>()
  private info: DaemonInfo
  private connecting?: Promise<void>
  private closed = false
  /** 最近一次连接失败的原因（给上层错误文本用；成功后清空）。 */
  lastConnectError?: string
  /** 连接被服务端判成 401（token 不匹配）时置真——通常是 daemon 重启换了 token。 */
  private authFailed = false

  /** 最近一次连接错误是否像「token 不对（401）」（日志/展示用）。 */
  get lastAuthFailed(): boolean {
    return this.authFailed
  }

  constructor(info: DaemonInfo) {
    this.info = info
  }

  /** 构造一条能指向自己该做什么的连接错误：带端口/pid、失败原因、以及是否可以重连。 */
  private connectError(reason: string): BrowserError {
    const why = reason || '未知原因（连接被关闭，未拿到具体错误）'
    const hint = this.authFailed
      ? `token 被 daemon 拒绝（401）——daemon 可能已重启换了 token；调用 connect() 会自动重读 daemon.json 重连`
      : 'daemon 可能已退出或换了端口；调用 connect() 会自动重读 daemon.json 并在需要时重新拉起 daemon'
    const msg = `无法连接 daemon（${this.info.port}${this.info.pid ? `, pid ${this.info.pid}` : ''}）：${why}；${hint}`
    return new BrowserError(ErrorCodes.INTERNAL, msg, { port: this.info.port, pid: this.info.pid, reason: why, authFailed: this.authFailed || undefined })
  }

  /** 确认 daemon 还活着且还是同一个进程（/health 里 pid 相同）；否则让上层重新 ensureDaemon。 */
  async healthy(): Promise<boolean> {
    try {
      const res = await fetch(`http://127.0.0.1:${this.info.port}/health`, { signal: AbortSignal.timeout(800) } as any)
      if (!res.ok) return false
      const j: any = await res.json()
      return j?.pid === this.info.pid
    } catch {
      return false
    }
  }

  async connect(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return
    if (this.connecting) return this.connecting
    this.connecting = new Promise<void>((resolve, reject) => {
      this.authFailed = false
      let settled = false
      let errReason = ''
      const finish = (err?: Error) => {
        if (settled) return
        settled = true
        if (err) { this.lastConnectError = err.message; reject(err) } else { this.lastConnectError = undefined; resolve() }
      }
      const ws = new WebSocket(`ws://127.0.0.1:${this.info.port}/ws`, { headers: { authorization: `Bearer ${this.info.token}` } } as any)
      ws.addEventListener('open', () => {
        this.ws = ws
        finish()
      })
      ws.addEventListener('error', (e: any) => {
        // 宿主差异（实测）：
        //  - Bun / 浏览器：ErrorEvent.message = "Expected 101 status code" 等
        //  - Electron / Node 24 原生 WebSocket：ErrorEvent.message === ""，error 是只有 stack/message 的 TypeError（无 code/cause）
        // 后一种情况取不到任何文本 —— 此时不能立刻 reject 成「未知原因」，等 close 事件（1006）用 close code 兑底说明。
        errReason = describeWsError(e)
        if (/401|Unauthorized|status code/i.test(errReason) || /101/.test(errReason)) this.authFailed = true
        if (errReason) finish(this.connectError(errReason))
        else {
          // 极少数运行时 error 后不跟 close：2s 后兜底 reject（正常下 close 先到，settled 后这里空跑）
          setTimeout(() => {
            if (!settled) finish(this.connectError(`连接失败（error 事件不含错误文本）${this.authFailed ? '，疑似 token 被拒（401）' : ''}`))
          }, 2000).unref?.()
        }
      })
      ws.addEventListener('close', (ev: any) => {
        // error 事件先于 close；极端情况（服务端直接 401 断开、没有任何 error）只有 close。
        if (!settled) {
          const code = ev?.code
          // 1006 = 异常关闭（没收到关闭帧）：几乎总是握手失败（端口不对 / token 被拒 / daemon 刚死）
          const reason = this.authFailed
            ? 'token 被 daemon 拒绝（401）'
            : code === 1006
              ? '连接被异常关闭（close 1006，握手失败或 daemon 中途退出）'
              : code ? `连接被关闭（close code ${code}${ev?.reason ? `，${ev.reason}` : ''}）` : '连接被关闭'
          finish(this.connectError(reason))
        }
        this.ws = undefined
        for (const [, p] of this.pending) {
          clearTimeout(p.timer)
          p.reject(new BrowserError(ErrorCodes.INTERNAL, `daemon 连接已关闭（${p.method}）；调用 connect() 重连`))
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
      const onAbort = () => {
        const p = this.pending.get(id)
        if (!p) return
        this.pending.delete(id)
        clearTimeout(p.timer)
        reject(new BrowserError(ErrorCodes.CANCELLED, '已取消'))
      }
      const timer = setTimeout(() => {
        this.pending.delete(id)
        opts.signal?.removeEventListener('abort', onAbort)
        reject(new BrowserError(ErrorCodes.TIMEOUT, `RPC 超时（${method}，${timeoutMs}ms）`))
      }, timeoutMs)
      if (opts.signal) {
        if (opts.signal.aborted) {
          clearTimeout(timer)
          reject(new BrowserError(ErrorCodes.CANCELLED, '已取消'))
          return
        }
        opts.signal.addEventListener('abort', onAbort, { once: true })
      }
      const settle = (fn: (v: any) => void, v: any) => { try { opts.signal?.removeEventListener('abort', onAbort) } catch { /* ignore */ } fn(v) }
      this.pending.set(id, {
        resolve: (v) => settle(resolve, v),
        reject: (e) => settle(reject, e),
        timer,
        method,
      })
      try {
        this.ws!.send(JSON.stringify({ id, method, params }))
      } catch (e: any) {
        this.pending.delete(id)
        clearTimeout(timer)
        opts.signal?.removeEventListener('abort', onAbort)
        reject(new BrowserError(ErrorCodes.INTERNAL, `daemon 连接已断开（发送 ${method} 失败）：${describeWsError(e) || 'send failed'}`))
      }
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
    for (const [, p] of this.pending) {
      clearTimeout(p.timer)
      p.reject(new BrowserError(ErrorCodes.INTERNAL, `daemon 连接已关闭（${p.method}）`))
    }
    this.pending.clear()
  }

  /** 当前是否有一条活着的 WS（或正在建连）。 */
  get alive(): boolean {
    return !!this.ws && this.ws.readyState === WebSocket.OPEN
  }
}

/** 一步到位：确保 daemon 在线并返回已连接的客户端。 */
export async function connect(opts: ClientOptions = {}): Promise<{ client: RpcClient; info: DaemonInfo }> {
  const info = await ensureDaemon(opts)
  const client = new RpcClient(info)
  await client.connect()
  return { client, info }
}

/**
 * 长期持有连接的用法（插件）：返回一个「永远指向当前活着的 daemon」的连接。
 *
 * 之前插件 clientFor 把第一次 connect() 的结果永久缓存，之后不再健康检查——
 * daemon 重启换了 port/token 后，旧 WS 一旦断开就直接「无法连接 daemon」，
 * 必须重启 DSH 才恢复。这里每次取用都：
 *   1) 有活着的 WS 且 /health 的 pid 与缓存的 info.pid 一致 → 直接用；
 *   2) 否则丢弃旧 client，重新 ensureDaemon()（必要时拉起新 daemon）并新建连接。
 * 这样 token/端口变了都能自愈。
 */
export class DaemonLink {
  private client?: RpcClient
  private info?: DaemonInfo
  private opening?: Promise<RpcClient>

  constructor(private readonly opts: ClientOptions = {}) {}

  /** 当前已连上的 client（没有就 undefined；不发起连接）。 */
  peek(): RpcClient | undefined {
    return this.client && this.client.alive ? this.client : undefined
  }

  async get(): Promise<RpcClient> {
    if (this.client && this.client.alive && (await this.client.healthy())) return this.client
    if (this.opening) return this.opening
    this.opening = (async () => {
      // 旧连接（可能指向已死/已换 token 的 daemon）先关掉，失败就失败。
      try { this.client?.close() } catch { /* ignore */ }
      this.client = undefined
      this.info = undefined
      let lastErr: any
      // 最多两轮：第一轮 ensureDaemon → 握手；握手失败（如 daemon 刚重启、token 刚换）→ 再读一次 daemon.json 重试。
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const { client, info } = await connect(this.opts)
          this.client = client
          this.info = info
          return client
        } catch (e: any) {
          lastErr = e
          if (attempt === 0) await new Promise((r) => setTimeout(r, 250))
        }
      }
      throw lastErr
    })().finally(() => { this.opening = undefined })
    return this.opening
  }

  close(): void {
    try { this.client?.close() } catch { /* ignore */ }
    this.client = undefined
    this.info = undefined
  }
}
