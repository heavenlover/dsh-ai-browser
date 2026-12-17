/**
 * 面板路由冒烟：用模拟 ctx 加载插件，拿到 /ai-browser 路由 handler，起本地 HTTP 验证：
 *  panel.state / frame（screencast 出帧）/ timeline / cmd（pause/resume/confirm/switchTab）
 * 用法：bun run tests/panel-smoke.ts
 */
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { ensureDaemon } from '@dsh-ai-browser/client'

const ROOT = join(import.meta.dir, '..')
const HOME = join(ROOT, '.data')
let pass = 0, fail = 0
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) { pass++; console.log(`  ✓ ${name}`) } else { fail++; console.log(`  ✗ ${name}${detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 300) : ''}`) }
}
function startFixture(): Promise<{ url: string; stop: () => void }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['run', join(ROOT, 'tests/fixtures/server.ts')], { stdio: ['ignore', 'pipe', 'inherit'] })
    let buf = ''
    child.stdout.on('data', (d) => { buf += String(d); const l = buf.split('\n').find((x) => x.startsWith('{')); if (l) resolve({ url: JSON.parse(l).url, stop: () => child.kill() }) })
    child.on('exit', (c) => reject(new Error('fixture exited ' + c)))
  })
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function main() {
  const fx = await startFixture()
  await ensureDaemon({ home: HOME })
  const mod = await import('../packages/plugin/src/index.ts')

  // fake ctx: capture the /ai-browser route handler
  let handler: any
  const tools = new Map<string, any>()
  const ctx = {
    effect(fn: () => any) { try { fn() } catch { /* ignore */ } },
    tools: { register(d: any) { tools.set(d.name, d); return () => {} } },
    commands: { register() { return () => {} } },
    get(name: string) {
      if (name === 'skills') return { register() { return () => {} } }
      if (name === 'webServer') return { register(o: any) { handler = o.handler; return () => {} } }
      return undefined
    },
    on() {},
    logger: { warn: (m: string) => console.log('  [warn]', m), info: () => {} },
  }
  mod.apply(ctx, { home: HOME })
  check('插件注册了 /ai-browser 路由 handler', typeof handler === 'function')

  // local HTTP server that forwards to handler
  const srv = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch(req) { return new Promise((resolve) => { const chunks: any[] = []; const res = { writeHead(code: number, headers?: any) { this._code = code; this._h = headers }, end(body?: any) { resolve(new Response(body ?? '', { status: this._code ?? 200, headers: this._h })) } }; handler(req, res) }) } })
  const base = `http://127.0.0.1:${srv.port}`

  const S = 'panel-' + Date.now().toString(36)
  const exec = { agent: { session: { id: S } }, signal: new AbortController().signal }
  // use the tool to open a page (creates session)
  const open = await tools.get('browser_open').execute({ url: `${fx.url}/s1` }, exec)
  check('browser_open 建立会话', typeof open === 'string' && open.includes('夹具：简单页'))

  console.log('1) GET /ai-browser/panel')
  const panel = await (await fetch(`${base}/ai-browser/panel?sessionId=${S}`)).json()
  check('panel 返回 exists 与会话 id', panel.exists === true && panel.sessionId === S, panel)
  check('panel 含 tabs/paused/timeline', Array.isArray(panel.tabs) && panel.tabs.length === 1 && panel.paused === false && Array.isArray(panel.timeline), panel)

  const latest = await (await fetch(`${base}/ai-browser/panel`)).json()
  check('不传 sessionId 回退到最近活跃会话', latest.exists === true && latest.sessionId === S, latest.sessionId)

  console.log('2) GET /ai-browser/frame（首次 204 并开启 screencast；随后出 JPEG）')
  let jpg: Response | undefined
  for (let i = 0; i < 30 && !jpg; i++) {
    const r = await fetch(`${base}/ai-browser/frame?sessionId=${S}`)
    if (r.status === 200) { jpg = r; break }
    await sleep(150)
  }
  check('frame 返回 200 image/jpeg', !!jpg && jpg.status === 200 && (jpg.headers.get('content-type') || '').startsWith('image/jpeg'), jpg?.headers.get('content-type'))
  const buf = jpg ? Buffer.from(await jpg.arrayBuffer()) : Buffer.alloc(0)
  check('帧是 JPEG 且非空', buf.length > 2000 && buf[0] === 0xff && buf[1] === 0xd8, buf.length)
  const seq = Number(jpg?.headers.get('x-aib-seq') || 0)
  check('带 x-aib-seq 头', seq > 0, seq)
  const same = await fetch(`${base}/ai-browser/frame?sessionId=${S}&seq=${seq}`)
  check('相同 seq 返回 204', same.status === 204, same.status)

  console.log('3) GET /ai-browser/timeline')
  const tl = await (await fetch(`${base}/ai-browser/timeline?sessionId=${S}`)).json()
  check('timeline 有导航事件', tl.items?.some((e: any) => e.kind === 'navigate'), tl.items?.slice(0, 2))

  console.log('4) POST /ai-browser/cmd pause / resume')
  const c1 = await (await fetch(`${base}/ai-browser/cmd`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionId: S, action: 'pause' }) })).json()
  check('pause 成功', c1.paused === true, c1)
  const st1 = await (await fetch(`${base}/ai-browser/panel?sessionId=${S}`)).json()
  check('panel 显示 paused', st1.paused === true)
  await fetch(`${base}/ai-browser/cmd`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionId: S, action: 'resume' }) })

  console.log('5) 确认流程（面板批准）：act 挂起 → panel 显示 pendingConfirms → cmd confirm → act 继续')
  const danger = await tools.get('browser_open').execute({ url: `${fx.url}/danger` }, exec)
  const delRef = (danger.match(/@e\d+ button "删除账户"/) ?? [''])[0].split(' ')[0]
  const actPromise = tools.get('browser_act').execute({ steps: [{ type: 'click', ref: delRef }] }, exec)
  let pend: any
  for (let i = 0; i < 40 && !pend; i++) {
    await sleep(150)
    const st = await (await fetch(`${base}/ai-browser/panel?sessionId=${S}`)).json()
    pend = st.pendingConfirms?.[0]
  }
  check('panel 显示 pendingConfirms', !!pend && String(pend.summary).includes('删除账户'), pend)
  const c2 = await (await fetch(`${base}/ai-browser/cmd`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionId: S, action: 'confirm', requestId: pend.requestId, approve: true }) })).json()
  check('cmd confirm 批准成功', c2.ok === true && c2.found === true, c2)
  const actOut = await actPromise
  check('批准后 browser_act 继续并成功', typeof actOut === 'string' && actOut.includes('动作完成') && actOut.includes('已删除'), String(actOut).slice(0, 200))

  console.log('6) cmd switchTab / unknown action')
  const newTab = await tools.get('browser_tabs').execute({ op: 'new', url: `${fx.url}/form` }, exec)
  const p2 = await (await fetch(`${base}/ai-browser/panel?sessionId=${S}`)).json()
  const firstTab = p2.tabs.find((t: any) => t.id !== p2.activeTab)
  const sw = await (await fetch(`${base}/ai-browser/cmd`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionId: S, action: 'switchTab', tab: firstTab?.id }) })).json()
  check('switchTab 成功', Array.isArray(sw.tabs) && sw.tabs.some((t: any) => t.active && t.id === firstTab?.id), sw)
  const bad = await fetch(`${base}/ai-browser/cmd`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionId: S, action: 'nope' }) })
  check('未知 action → 400', bad.status === 400, bad.status)

  await fetch(`${base}/ai-browser/cmd`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionId: S, action: 'screencast', on: false }) })
  await tools.get('browser_session').execute({ op: 'reset' }, exec)
  srv.stop(true); fx.stop()
  console.log(`\n${pass} passed, ${fail} failed`)
  setTimeout(() => process.exit(fail ? 1 : 0), 200)
}
main().catch((e) => { console.error(e); process.exit(1) })
