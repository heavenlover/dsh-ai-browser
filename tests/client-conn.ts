/**
 * 连接层回归测试（不需要浏览器内核，几秒钟跑完）：
 *
 *  1) 错误文本：节点原生 WebSocket（Electron / Node 24）握手失败时 error 事件 message === ""（真因在 e.error），
 *     旧代码 `e?.message ?? e` 得到「无法连接 daemon：」空消息。现在必须带端口 + 原因 + 提示，不能再是空串。
 *  2) 鉴权失败：token 不对（401）时给出可读的 401 提示，不是空消息。
 *  3) 自动恢复：DaemonLink 在 daemon 重启（换 port/token）后自动重连，不再永久卡在旧连接上。
 *  4) 插件层：加载真实（已打好的）lib，用假 daemon 走一遍「旧端口死了 → 自动重连到新 daemon」。
 *
 * 假 daemon 用 ws 库（devDependency）起，仅用于测试；产品代码不依赖它。
 * 用法：bun run tests/client-conn.ts
 */
import { createServer } from 'node:http'
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { WebSocketServer } from 'ws'
import { RpcClient, DaemonLink, ensureDaemon } from '../packages/client/src/index.ts'

const ROOT = join(import.meta.dir, '..')
let pass = 0, fail = 0
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) { pass++; console.log(`  ✓ ${name}`) } else { fail++; console.log(`  ✗ ${name}${detail !== undefined ? ' — ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 500) : ''}`) }
}

interface FakeDaemon { port: number; token: string; pid: number; stop: () => Promise<void> }

/** 起一个最小 daemon：/health + /ws（Bearer 鉴权，支持 daemon.info）。dataDir 给了就写 daemon.json。 */
function startFakeDaemon(dataDir?: string, opts: { token?: string; pid?: number } = {}): Promise<FakeDaemon> {
  return new Promise((resolve) => {
    const token = opts.token ?? randomBytes(16).toString('hex')
    const pid = opts.pid ?? process.pid
    const httpServer = createServer((req, res) => {
      if (req.url === '/health') {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ ok: true, version: '0.4.0', pid }))
        return
      }
      res.writeHead(404); res.end()
    })
    const wss = new WebSocketServer({ noServer: true })
    httpServer.on('upgrade', (req, socket, head) => {
      const auth = req.headers['authorization']
      if (auth !== `Bearer ${token}`) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n')
        socket.destroy()
        return
      }
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req))
    })
    wss.on('connection', (ws: any) => {
      ws.on('message', (raw: any) => {
        const msg = JSON.parse(String(raw))
        if (msg.method === 'daemon.info') ws.send(JSON.stringify({ id: msg.id, result: { pid, port: (httpServer.address() as any).port, version: '0.4.0' } }))
        else ws.send(JSON.stringify({ id: msg.id, error: { code: 'BAD_PARAMS', message: 'unknown' } }))
      })
    })
    httpServer.listen(0, '127.0.0.1', () => {
      const port = (httpServer.address() as any).port
      if (dataDir) { mkdirSync(dataDir, { recursive: true }); writeFileSync(join(dataDir, 'daemon.json'), JSON.stringify({ pid, port, token, version: '0.4.0' })) }
      resolve({
        port, token, pid,
        stop: () => new Promise<void>((r) => { try { (wss as any).clients?.forEach((c: any) => c.terminate()) } catch { /* ignore */ } try { wss.close() } catch { /* ignore */ } httpServer.close(() => r()); setTimeout(r, 500) }),
      })
    })
  })
}

function unusedPort(): Promise<number> {
  return new Promise((resolve) => {
    const s = createServer()
    s.listen(0, '127.0.0.1', () => { const p = (s.address() as any).port; s.close(() => resolve(p)) })
  })
}

/** 在当前运行时里，对一个连不上的地址建 WS，看 RpcClient.connect() 抛出的错误文本。 */
async function connectErrText(info: { pid: number; port: number; token: string; version: string }): Promise<{ message: string; data: any } | undefined> {
  const c = new RpcClient(info)
  try {
    await c.connect()
    c.close()
    return undefined
  } catch (e: any) {
    return { message: String(e?.message ?? ''), data: e?.data }
  }
}

async function main() {
  console.log('1) 连接失败时的错误文本（非空、带端口、带原因）')
  const deadPort = await unusedPort()
  {
    const info = { pid: 999999, port: deadPort, token: 'x', version: '0.4.0' }
    const err = await connectErrText(info)
    check('端口无人监听：连接失败', !!err, err)
    const m = err?.message ?? ''
    check('错误文本包含端口', m.includes(String(deadPort)), m)
    check('冒号后不是空的（有原因）', /：\S/.test(m.replace(/\(.*?\)|（.*?）/g, '')), m)
    check('提示带恢复办法（connect() / 重读 daemon.json）', /connect\(\)/.test(m) && /daemon\.json/.test(m), m)
    check('data 里有 port / reason', err?.data?.port === deadPort && !!err?.data?.reason, err?.data)
  }

  console.log('2) 鉴权失败（token 不对 → 401）')
  {
    const d = await startFakeDaemon()
    const err = await connectErrText({ pid: process.pid, port: d.port, token: 'wrong-token', version: '0.4.0' })
    await d.stop()
    check('token 不对：连接失败', !!err, err)
    const m = err?.message ?? ''
    check('错误文本提到 401 / token', /401|token/i.test(m), m)
    check('错误文本非空（不是「无法连接 daemon：」）', m.length > 12 && !/daemon：$/.test(m), m)
    check('data.authFailed = true', err?.data?.authFailed === true, err?.data)
  }

  console.log('3) 正确 token：连接成功并可选 daemon.info')
  {
    const d = await startFakeDaemon()
    const c = new RpcClient({ pid: d.pid, port: d.port, token: d.token, version: '0.4.0' })
    await c.connect()
    check('alive = true', c.alive)
    const r: any = await c.call('daemon.info', {})
    check('daemon.info 返回 pid', r?.pid === d.pid, r)
    check('healthy() = true（/health pid 一致）', await c.healthy())
    c.close()
    check('close() 后 alive = false', !c.alive)
    await d.stop()
  }

  console.log('4) DaemonLink：daemon 重启换 port/token 后自动重连')
  {
    const home = mkdtempSync(join(tmpdir(), 'aib-conn-'))
    const prevHome = process.env.AIB_HOME
    process.env.AIB_HOME = home
    const d1 = await startFakeDaemon(home)
    const link = new DaemonLink({ home })
    const c1 = await link.get()
    const info1: any = await c1.call('daemon.info', {})
    check('第一次连接拿到 d1 的 pid/port', info1?.port === d1.port, info1)
    check('link.peek() 返回同一 client', link.peek() === c1)

    // 「重启」：d1 死掉，d2 在同一 home 写新的 daemon.json（换了 port 与 token）
    await d1.stop()
    check('d1 死后 c1.alive = false', !c1.alive)
    const d2 = await startFakeDaemon(home)
    check('daemon.json 里的端口已换', d2.port !== d1.port || d2.token !== d1.token)
    const c2 = await link.get()
    check('再次 get() 拿到的是新连接', c2 !== c1)
    const info2: any = await c2.call('daemon.info', {})
    check('新连接指向 d2', info2?.port === d2.port, info2)
    link.close()
    if (prevHome === undefined) delete process.env.AIB_HOME; else process.env.AIB_HOME = prevHome
    await d2.stop()
    try { rmSync(home, { recursive: true, force: true }) } catch { /* ignore */ }
  }

  console.log('5) ensureDaemon + connect 对假 daemon 的端到端（lib 与 src 共用这套逻辑）')
  {
    const home = mkdtempSync(join(tmpdir(), 'aib-conn2-'))
    const d = await startFakeDaemon(home)
    const info = await ensureDaemon({ home })
    check('ensureDaemon 复用已在线的 daemon', info.pid === d.pid && info.port === d.port, info)
    const c = new RpcClient(info)
    await c.connect()
    check('connect 成功', c.alive)
    c.close()
    await d.stop()
    try { rmSync(home, { recursive: true, force: true }) } catch { /* ignore */ }
  }

  console.log('6) Node 原生 WebSocket（DSH 桌面端 / Electron 运行时）的真正回归：用 DSH 自带 node24 异步加载打包后的 lib/index.js，针对一个会 401 的假 daemon 调 browser_open')
  {
    const { spawn } = require('node:child_process') as typeof import('node:child_process')
    const dshHome = process.env.DSH_HOME || join(process.env.USERPROFILE || process.env.HOME || '.', '.dsh')
    let node24: string | undefined
    try {
      const { readdirSync, existsSync } = require('node:fs') as typeof import('node:fs')
      const rtDir = join(dshHome, 'dsh-runtimes')
      for (const d of existsSync(rtDir) ? readdirSync(rtDir) : []) {
        for (const c of [join(rtDir, d, 'dependencies', 'node', 'bin', 'node.exe'), join(rtDir, d, 'dependencies', 'node', 'bin', 'node')]) if (existsSync(c)) node24 = c
      }
    } catch { /* ignore */ }
    if (!node24) {
      console.log('  (skip) 未找到 DSH 自带 node24 —— 只能验证 bun 路径')
    } else {
      // 全新 AIB_HOME：一个会 401 的假 daemon（/health 返回当前 pid 让它被认为「已在运行」）
      // 注意：假 daemon 的 pid 填一个不存在的值——否则 ensureDaemon 的 health() 会拿 127.0.0.1:<port> 的 pid 去比进程号，
      // 而本测试里 daemon.json 的 pid 是测试进程自己的 pid（真实 pid 但错配 /health），ensureDaemon 会以为不在线去拉真 daemon。
      const home = mkdtempSync(join(tmpdir(), 'aib-node24-'))
      const d = await startFakeDaemon(home, { token: 'right-token', pid: 0 })
      writeFileSync(join(home, 'daemon.json'), JSON.stringify({ pid: 0, port: d.port, token: 'wrong-token', version: '0.4.0' }))
      // 让 /health 也回 pid 0：startFakeDaemon 的 /health 用 opts.pid
      const script = `
        process.env.AIB_HOME = ${JSON.stringify(home)}
        const mod = await import(${JSON.stringify('file:///' + join(ROOT, 'packages/plugin/lib/index.js').replace(/\\/g, '/'))})
        const tools = new Map()
        const ctx = {
          effect(fn) { try { fn() } catch {} },
          tools: { register(d) { tools.set(d.name, d); return () => {} } },
          commands: { register() { return () => {} } },
          get(n) { if (n === 'webServer') return { register() { return () => {} } }; return undefined },
          inject(names, cb) { try { if (Array.isArray(names) && names.includes('webServer')) cb({ get: () => ({ register() { return () => {} } }), effect: (f) => f() }) } catch {} return { dispose() {} } },
          on() {}, logger: { warn() {}, info() {} },
        }
        mod.apply(ctx, { root: ${JSON.stringify(ROOT)} })
        const exec = { agent: { session: { id: 'n24' + Date.now() } }, signal: new AbortController().signal }
        try {
          await tools.get('browser_open').execute({ url: ${JSON.stringify('http://127.0.0.1:1/x')} }, exec)
          console.log('N24_RESULT OK')
        } catch (e) { console.log('N24_RESULT ' + String(e && e.message || e).replace(/\\s+/g, ' ')) }
        process.exit(0)
      `
      let out = ''
      try {
        // 异步 spawn（不阻塞事件循环）：否则本测试进程里假 daemon 的 server 无法响应子进程的 /health，
        // 子进程会以为 daemon 不在线去拉起真 daemon，这条路在本机还会撞上无关的 Chromium ProcessSingleton。（与真实使用一致：daemon 是另一进程。）
        out = await new Promise<string>((resolve, reject) => {
          const child = spawn(node24!, ['--input-type=module', '-e', script], { env: { ...process.env, AIB_HOME: home, AIB_HEADLESS: '1', DSH_HOME: dshHome, PLAYWRIGHT_BROWSERS_PATH: join(ROOT, '.browsers') }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
          let buf = ''
          const timer = setTimeout(() => { try { child.kill() } catch { /* ignore */ } reject(new Error('node24 probe timeout\n' + buf.slice(0, 400))) }, 60000)
          child.stdout!.on('data', (d) => { buf += String(d) })
          child.stderr!.on('data', (d) => { buf += String(d) })
          child.on('exit', (code) => { clearTimeout(timer); resolve(`exit=${code}\n` + buf) })
          child.on('error', (e) => { clearTimeout(timer); reject(e) })
        })
      } catch (e: any) { out = 'ERR ' + String(e?.message ?? e).slice(0, 600) }
      await d.stop()
      try { rmSync(home, { recursive: true, force: true }) } catch { /* ignore */ }
      const line = (out.match(/N24_RESULT .*/) ?? [out])[0]
      check('node24+lib：连接失败时错误非空（不是「无法连接 daemon：」）', /N24_RESULT /.test(line) && !/daemon：$/.test(line) && line.length > 24, line)
      check('node24+lib：错误文本带端口', /无法连接 daemon（\d+/.test(line), line)
      check('node24+lib：错误文本带原因（1006 / 401 / 关闭）', /1006|401|关闭/.test(line), line)
      // 白治：daemon.json 里 token 就是错的，所以只会 401；如果出了 HTTP 异常（如 401 被当 TypeError）也不能退化成空消息
      check('node24+lib：没有退化成空消息或裸 TypeError', !/daemon：$/.test(line) && !/daemon：TypeError/.test(line), line)
    }
  }

  console.log(`\n${pass} passed, ${fail} failed`)
  setTimeout(() => process.exit(fail ? 1 : 0), 200)
}
main().catch((e) => { console.error(e); process.exit(1) })
