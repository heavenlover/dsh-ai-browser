/**
 * dsh-ai-browser daemon 入口：
 *  - 启动开源 Chromium 内核（缺失时写 daemon.error.json 并以 KERNEL_MISSING 退出）
 *  - 本机 WebSocket JSON-RPC 服务（token 鉴权，127.0.0.1 随机端口）
 *  - 写 <AIB_HOME>/daemon.json：{ pid, port, token, version, startedAt }
 *  - SIGINT/SIGTERM/stdin "shutdown" 优雅退出并清理 daemon.json
 */
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { createServer } from 'node:http'
import { WebSocketServer as WsServer } from 'ws'
import { PROTOCOL_VERSION, BrowserError, ErrorCodes } from '@dsh-ai-browser/protocol'
import { paths, ensureDir } from './util/paths.ts'
import { Kernel, writeKernelInfo } from './kernel/kernel.ts'
import { resolveKernel } from './kernel/locate.ts'
import { SessionManager } from './session.ts'
import { appendTrace } from './trace.ts'

/** 写入 trace 的方法（查询类不算）。 */
const TRACED_METHODS = new Set([
  'page.open', 'page.act', 'page.read', 'page.shot', 'page.wait', 'page.eval', 'page.net', 'page.find',
  'session.snapshot', 'session.pause', 'session.resume', 'session.close', 'tabs.new', 'tabs.close', 'tabs.switch',
  'page.input', 'page.nav', 'page.handoff', 'page.downloads', 'page.inspect',
  'session.save', 'session.restore', 'session.forget',
])

function summarize(result: any): string {
  if (result === null || result === undefined) return ''
  if (typeof result === 'string') return result.slice(0, 200)
  if (typeof result !== 'object') return String(result)
  const bits: string[] = []
  if (result.sid) bits.push(`sid=${result.sid}`)
  if (result.tab) bits.push(`tab=${result.tab}`)
  if (result.ok !== undefined) bits.push(`ok=${result.ok}`)
  if (result.url) bits.push(`url=${String(result.url).slice(0, 100)}`)
  if (result.bytes !== undefined) bits.push(`bytes=${result.bytes}`)
  if (result.text && typeof result.text === 'string') bits.push(`text=${result.text.length}字符`)
  if (result.path) bits.push(`path=${String(result.path).slice(0, 120)}`)
  if (result.steps) bits.push(`steps=${result.steps.length}`)
  if (result.diff && typeof result.diff === 'object') {
    const d = result.diff
    const db: string[] = []
    if (d.url) db.push('url')
    if (d.title) db.push('title')
    if (d.appeared?.length) db.push('appeared=' + d.appeared.length)
    if (d.disappeared?.length) db.push('disappeared=' + d.disappeared.length)
    if (d.addedText?.length) db.push('addedText=' + d.addedText.length)
    if (d.dialog) db.push('dialog')
    if (d.download) db.push('download')
    if (db.length) bits.push('diff=' + db.join(','))
  }
  return bits.join(' ').slice(0, 300)
}

const VERSION = '0.4.0'

interface RpcRequest {
  id?: string | number
  method: string
  params?: Record<string, any>
}

interface Client {
  send: (data: string) => void
}

const clients = new Set<Client>()

function log(...args: any[]): void {
  process.stderr.write(`[daemon] ${args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ')}\n`)
}

function daemonFile(): string {
  return join(paths().data, 'daemon.json')
}

function readDaemonInfo(): { pid: number; port: number; token: string; version: string } | undefined {
  try {
    const f = daemonFile()
    if (!existsSync(f)) return undefined
    return JSON.parse(readFileSync(f, 'utf8'))
  } catch {
    return undefined
  }
}

async function pingDaemon(info: { pid: number; port: number; version?: string }): Promise<boolean> {
  try {
    const res = await fetch(`http://127.0.0.1:${info.port}/health`, { signal: AbortSignal.timeout(800) } as any)
    if (!res.ok) return false
    const j: any = await res.json()
    return j.pid === info.pid && j.version === info.version
  } catch {
    return false
  }
}

async function main(): Promise<void> {
  const p = paths()
  ensureDir(p.data)
  ensureDir(p.shots)
  ensureDir(p.downloads)
  ensureDir(p.traces)

  const existing = readDaemonInfo()
  if (existing && (await pingDaemon(existing))) {
    log(`daemon already running pid=${existing.pid} port=${existing.port}`)
    process.stdout.write(JSON.stringify({ ok: true, alreadyRunning: true, ...existing }) + '\n')
    return
  }

  let kernel: Kernel
  let resolution
  try {
    resolution = resolveKernel()
    kernel = new Kernel({ headless: process.env.AIB_HEADLESS !== '0' })
    await kernel.ensure()
  } catch (e: any) {
    writeFileSync(join(p.data, 'daemon.error.json'), JSON.stringify({ code: e?.code ?? 'INTERNAL', message: String(e?.message ?? e) }, null, 2))
    log('failed to start kernel:', e?.message ?? e)
    process.exit(2)
  }

  const token = randomBytes(24).toString('hex')
  const events = (ev: any) => {
    const data = JSON.stringify(ev)
    for (const c of clients) {
      try {
        c.send(data)
      } catch { /* ignore */ }
    }
  }
  const manager = new SessionManager(kernel, events)

  // 运行时无关：node:http + ws（Bun 里同样可用；DSH 桌面端以 node/Electron 运行时启动 daemon 时也能跑）
  const httpServer = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    if (url.pathname === '/health') {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ ok: true, version: VERSION, pid: process.pid, kernel: kernel.info }))
      return
    }
    res.writeHead(404)
    res.end('not found')
  })
  const wss = new WsServer({ noServer: true })
  httpServer.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    if (url.pathname !== '/ws') { socket.destroy(); return }
    const auth = req.headers['authorization'] ?? url.searchParams.get('token')
    if (auth !== `Bearer ${token}` && auth !== token) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n')
      socket.destroy()
      return
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req))
  })
  wss.on('connection', (ws: any) => {
    const client: Client = { send: (data: string) => { try { ws.send(data) } catch { /* ignore */ } } }
    clients.add(client)
    ws.on('close', () => clients.delete(client))
    ws.on('error', () => clients.delete(client))
    ws.on('message', async (raw: any) => {
      let msg: RpcRequest
      try {
        msg = JSON.parse(String(raw))
      } catch {
        try { ws.send(JSON.stringify({ id: null, error: { code: ErrorCodes.BAD_PARAMS, message: 'invalid JSON' } })) } catch { /* ignore */ }
        return
      }
      const reply = (body: any) => {
        try { ws.send(JSON.stringify(body)) } catch { /* ignore */ }
      }
      if (!msg || typeof msg.method !== 'string') {
        reply({ id: msg?.id ?? null, error: { code: ErrorCodes.BAD_PARAMS, message: 'missing method' } })
        return
      }
      const t0 = Date.now()
      const sessionId = String(msg.params?.sessionId ?? 'default')
      try {
        const result = await dispatch(msg, manager, kernel)
        reply({ id: msg.id ?? null, result })
        if (TRACED_METHODS.has(msg.method)) {
          appendTrace({ ts: t0, sessionId, method: msg.method, params: msg.params, ok: true, durationMs: Date.now() - t0, resultSummary: summarize(result) })
        }
      } catch (e: any) {
        const err = e instanceof BrowserError ? e.toJSON() : { code: ErrorCodes.INTERNAL, message: String(e?.message ?? e) }
        reply({ id: msg.id ?? null, error: err })
        if (TRACED_METHODS.has(msg.method)) {
          appendTrace({ ts: t0, sessionId, method: msg.method, params: msg.params, ok: false, code: err.code, message: err.message, durationMs: Date.now() - t0 })
        }
      }
    })
  })
  await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve))
  const port = (httpServer.address() as any).port
  const info = { pid: process.pid, port, token, version: VERSION, startedAt: Date.now() }
  writeFileSync(daemonFile(), JSON.stringify(info, null, 2))
  writeKernelInfo(kernel.info!)

  log(`ready pid=${process.pid} port=${port} kernel=${resolution.flavor} ${kernel.info?.version}`)
  process.stdout.write(JSON.stringify({ ok: true, pid: process.pid, port, version: VERSION, kernel: kernel.info, protocol: PROTOCOL_VERSION }) + '\n')

  let shuttingDown = false
  const shutdown = async (code = 0) => {
    if (shuttingDown) return
    shuttingDown = true
    log('shutting down')
    try {
      await manager.closeAll()
      await kernel.close()
    } catch { /* ignore */ }
    try { wss.close() } catch { /* ignore */ }
    try { httpServer.close() } catch { /* ignore */ }
    try {
      const f = daemonFile()
      if (existsSync(f)) {
        const cur = JSON.parse(readFileSync(f, 'utf8'))
        if (cur.pid === process.pid) unlinkSync(f)
      }
    } catch { /* ignore */ }
    process.exit(code)
  }
  process.on('SIGINT', () => void shutdown(0))
  process.on('SIGTERM', () => void shutdown(0))
  if (process.stdin && !process.stdin.isTTY && process.env.AIB_STDIN_SHUTDOWN === "1") {
    process.stdin.setEncoding('utf8')
    process.stdin.on('data', (d: string) => {
      if (String(d).includes('shutdown')) void shutdown(0)
    })
    process.stdin.resume()
  }
}

async function dispatch(msg: RpcRequest, manager: SessionManager, kernel: Kernel): Promise<any> {
  const p = msg.params ?? {}
  switch (msg.method) {
    case 'daemon.info':
      return { version: VERSION, protocol: PROTOCOL_VERSION, pid: process.pid, kernel: kernel.info, kernelAlive: kernel.isAlive(), kernelRestarts: manager.kernelRestarts, sessions: manager.list().length }
    case 'daemon.shutdown':
      setTimeout(() => process.exit(0), 50)
      return { ok: true }
    case 'session.ensure':
      return manager.info(await manager.ensure(p.sessionId))
    case 'session.status': {
      const s = manager.get(p.sessionId)
      return s ? manager.info(s) : null
    }
    case 'session.close':
      return { closed: await manager.close(p.sessionId) }
    case 'session.pause':
      await manager.setPaused(p.sessionId, true)
      return { paused: true }
    case 'session.resume': {
      const note = p.note !== undefined ? String(p.note) : undefined
      await manager.setPaused(p.sessionId, false, note)
      return { paused: false, ...(note ? { note } : {}) }
    }
    case 'session.stateLine':
      return { line: await manager.stateLine(p.sessionId) }
    case 'session.snapshot': {
      const snap = await manager.snapshot(p.sessionId, p)
      return {
        sid: snap.sid, tab: snap.tab, url: snap.url, title: snap.title, status: snap.status, text: snap.text,
        truncated: snap.truncated, cursor: snap.cursor, elementCount: snap.elementCount, bytes: snap.bytes, folded: snap.folded,
      }
    }
    case 'page.open':
      return manager.open({ sessionId: p.sessionId, url: p.url, newTab: p.newTab, waitUntil: p.waitUntil ?? 'load', timeoutMs: p.timeoutMs })
    case 'page.act': {
      const r = await manager.act(p.sessionId, { tab: p.tab, steps: p.steps ?? [], observe: p.observe, settle: p.settle, detail: p.detail, timeoutMs: p.timeoutMs, approved: p.approved })
      return {
        ok: r.ok,
        steps: r.steps,
        status: r.status ?? 'ok',
        confirm: r.confirm,
        diff: r.diff,
        sid: r.snapshot?.sid,
        pageStatus: r.snapshot?.status,
        text: r.snapshot?.text,
        truncated: r.snapshot?.truncated,
        bytes: r.snapshot?.bytes,
        elementCount: r.snapshot?.elementCount,
        cursor: r.snapshot?.cursor,
        folded: r.snapshot?.folded,
      }
    }
    case 'confirm.respond': {
      const remember = p.remember === 'allow' || p.remember === 'deny' ? p.remember : undefined
      return manager.confirm(p.sessionId, String(p.requestId ?? ''), !!p.approve, remember)
    }
    case 'policy.remember': {
      return { rememberedRules: manager.setRememberedRule(p.sessionId, String(p.rule ?? ''), p.decision === 'allow' || p.decision === 'deny' ? p.decision : null) }
    }
    case 'policy.get': {
      const s = manager.get(p.sessionId)
      return s ? { policy: s.policy, pendingConfirms: [...s.pendingConfirms.values()].map((c) => ({ requestId: c.requestId, summary: c.summary, rule: c.rule, stepIndex: c.stepIndex, createdAt: c.createdAt })) } : { policy: null, pendingConfirms: [] }
    }
    case 'policy.set': {
      const s = await manager.ensure(p.sessionId)
      const pol = p.policy ?? {}
      if (Array.isArray(pol.allowDomains)) s.policy.allowDomains = pol.allowDomains.map(String)
      if (Array.isArray(pol.denyDomains)) s.policy.denyDomains = pol.denyDomains.map(String)
      if (typeof pol.confirmSensitive === 'boolean') s.policy.confirmSensitive = pol.confirmSensitive
      if (Array.isArray(pol.extraSensitiveText)) s.policy.extraSensitiveText = pol.extraSensitiveText.map(String)
      if (typeof pol.confirmTimeoutMs === 'number' && pol.confirmTimeoutMs > 0) s.policy.confirmTimeoutMs = Math.floor(pol.confirmTimeoutMs)
      if (pol.rememberedRules && typeof pol.rememberedRules === 'object') {
        const r: Record<string, 'allow' | 'deny'> = {}
        for (const [k, v] of Object.entries(pol.rememberedRules)) if (v === 'allow' || v === 'deny') r[String(k)] = v
        s.policy.rememberedRules = r
      }
      return { policy: s.policy }
    }
    case 'page.read': {
      const r = await (manager as any).read(p.sessionId, { mode: p.mode, ref: p.ref, tab: p.tab, budget: p.budget })
      return r
    }
    case 'page.find': {
      const r = await (manager as any).find(p.sessionId, { query: String(p.query ?? ''), limit: p.limit, tab: p.tab })
      return { query: r.query, matches: r.matches, sid: r.sid }
    }
    case 'page.shot': {
      return await (manager as any).shot(p.sessionId, { ref: p.ref, fullPage: p.fullPage, annotate: p.annotate, clip: p.clip, grid: p.grid, zoom: p.zoom, quality: p.quality, tab: p.tab })
    }
    case 'page.inspect': {
      return await (manager as any).inspect(p.sessionId, { ref: p.ref, selector: p.selector, tab: p.tab })
    }
    case 'page.wait': {
      return await (manager as any).wait(p.sessionId, { for: p.for, text: p.text, ref: p.ref, selector: p.selector, url: p.url, js: p.js, status: p.status, minStatus: p.minStatus, timeoutMs: p.timeoutMs, tab: p.tab })
    }
    case 'page.eval': {
      const code = String(p.code ?? '')
      if (code.length > 20000) throw new BrowserError(ErrorCodes.BAD_PARAMS, 'eval 代码过长')
      return await (manager as any).evalPage(p.sessionId, { code, ref: p.ref, tab: p.tab, approved: !!p.approved })
    }
    case 'page.net': {
      return await (manager as any).net(p.sessionId, { op: p.op, pattern: p.pattern, tab: p.tab, limit: p.limit })
    }
    case 'page.events': {
      return await (manager as any).events(p.sessionId, { since: p.since, limit: p.limit, tab: p.tab, kinds: p.kinds })
    }
    case 'session.trace': {
      const { traceInfo, readTraceTail } = await import('./trace.ts')
      const info = traceInfo(p.sessionId)
      return p.tail ? { ...info, tail: readTraceTail(p.sessionId, p.tail) } : info
    }    case 'screencast.start': {
      const t = await (manager as any).screencastStart(p.sessionId, p.tab)
      return { ok: true, active: t.screencast.active, refCount: t.screencast.refCount, seq: t.screencast.seq, lastError: t.screencast.lastError }
    }
    case 'screencast.stop': {
      const t = await (manager as any).screencastStop(p.sessionId, p.tab)
      return { ok: true, active: t.screencast.active, refCount: t.screencast.refCount }
    }
    case 'screencast.frame': {
      const t = (manager as any).screencastFrame(p.sessionId, p.tab)
      return t
    }
    case 'session.timeline': {
      return (manager as any).timeline(p.sessionId, Number(p.since ?? 0), Number(p.limit ?? 50))
    }
    case 'panel.state': {
      return (manager as any).panelState(p.sessionId)
    }
    case 'page.input': {
      return await (manager as any).input(p.sessionId, { tab: p.tab, events: p.events })
    }
    case 'page.nav': {
      return await (manager as any).nav(p.sessionId, { tab: p.tab, op: p.op, url: p.url })
    }
    case 'page.handoff': {
      // 长等待（默认 300s）：取消/客户端断开不应丢掉挂起状态，由超时或 resume 收尾
      return await (manager as any).handoff(p.sessionId, { reason: p.reason, note: p.note, timeoutMs: p.timeoutMs })
    }
    case 'session.save': {
      return await (manager as any).saveSession(p.sessionId)
    }
    case 'session.restore': {
      return await (manager as any).restoreSession(p.sessionId)
    }
    case 'session.forget': {
      return (manager as any).forgetSession(p.sessionId)
    }
    case 'session.consumeResumeNote': {
      return { note: (manager as any).consumeResumeNote(p.sessionId) }
    }
    case 'page.downloads': {
      return (manager as any).downloads(p.sessionId, Number(p.limit ?? 30))
    }
    case 'sessions.list': {
      return (manager as any).sessionsList()
    }
    case 'tabs.list':
      return manager.tabs(p.sessionId, 'list')
    case 'tabs.new':
      return manager.tabs(p.sessionId, 'new', { url: p.url })
    case 'tabs.close':
      return manager.tabs(p.sessionId, 'close', { tab: p.tab })
    case 'tabs.switch':
      return manager.tabs(p.sessionId, 'switch', { tab: p.tab })
    default:
      throw new BrowserError(ErrorCodes.BAD_PARAMS, `unknown method: ${msg.method}`)
  }
}

main().catch((e) => {
  log('fatal:', e?.message ?? e)
  process.exit(1)
})
