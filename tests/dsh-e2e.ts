/**
 * DSH 形态端到端冒烟：加载**打包产物** packages/plugin/lib/index.js（不是 src），
 * 用真实 Node http server 按 DSH webServer 的 prefix 约定挂载 /ai-browser 路由，
 * 并走 ctx.inject(['webServer'], ...) 的嵌套注入路径。
 *
 * 覆盖：browser_open → browser_snapshot → browser_act → 面板只读路由（panel/timeline/sessions/downloads/frame）
 *      → POST /nav → POST /input → /cmd pause/resume → browser_handoff（面板可见 → /cmd resume 带备注）
 *      → /cmd closeTab → closeSession；未知路由/动作的 404/400。
 * 用法：bun run tests/dsh-e2e.ts（需先 bun run build:plugin）
 */
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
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
const toolText = (v: any) => typeof v === 'string' ? v : String(v?.text ?? JSON.stringify(v))

async function main() {
  const fx = await startFixture()
  await ensureDaemon({ home: HOME })
  const mod = await import('../packages/plugin/lib/index.js')

  // fake ctx：只实现插件用到的 API，webServer 走 inject(['webServer'], hostCtx) 的嵌套注入路径
  let route: { path: string; handler: any } | undefined
  const tools = new Map<string, any>()
  let skillRegs = 0
  const wsObj = {
    register(o: any) { route = { path: String(o.path ?? ''), handler: o.handler }; return () => {} },
  }
  const hostCtx: any = {
    get(n: string) { return n === 'webServer' ? wsObj : undefined },
    effect(fn: any) { try { fn() } catch { /* ignore */ } },
    logger: { warn: () => {}, info: () => {} },
  }
  let injected = 0
  const ctx: any = {
    effect(fn: any) { try { fn() } catch { /* ignore */ } },
    tools: { register(d: any) { tools.set(d.name, d); return () => {} } },
    commands: { register() { return () => {} } },
    get(n: string) { return n === 'skills' ? { register() { skillRegs++; return () => {} } } : undefined },
    inject(names: string[], cb: any) { if (names.includes('webServer')) { injected++; cb(hostCtx) } return { dispose() {} } },
    on() {},
    logger: { warn: (m: string) => console.log('  [warn]', m), info: () => {} },
  }
  mod.apply(ctx, { root: ROOT, home: HOME })
  check('打包产物 apply：32 个 browser_* 工具', tools.size === 32, [...tools.keys()])
  check('打包产物含 v0.4 新工具 browser_inspect / browser_trace', tools.has('browser_inspect') && tools.has('browser_trace'))
  check('通过 ctx.inject(["webServer"]) 注册了 /ai-browser 路由', injected === 1 && route?.handler !== undefined && route?.path === '/ai-browser', { injected, path: route?.path })
  check('内嵌技能注册', skillRegs >= 1)

  const srv = createServer((req, res) => {
    const u = new URL(req.url ?? '/', 'http://aib.internal')
    if (route && (u.pathname === route.path || u.pathname.startsWith(route.path + '/'))) {
      Promise.resolve(route.handler(req, res)).catch((e: any) => { try { res.writeHead(500); res.end(String(e?.message ?? e)) } catch { /* ignore */ } })
    } else {
      res.writeHead(404); res.end('not an ai-browser route')
    }
  })
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${(srv.address() as any).port}`
  const jget = async (p: string) => { const r = await fetch(base + p); let j: any = null; try { j = await r.json() } catch { /* ignore */ } return { status: r.status, body: j } }
  const jpost = async (p: string, body: any) => { const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); let j: any = null; try { j = await r.json() } catch { /* ignore */ } return { status: r.status, body: j } }

  const S = 'e2e-' + Date.now().toString(36)
  const exec = { agent: { session: { id: S } }, signal: new AbortController().signal }
  const call = (name: string, args: any) => tools.get(name).execute(args, exec)

  console.log('1) browser_open（走打包插件 → 客户端 ensureDaemon → daemon）')
  const opened = toolText(await call('browser_open', { url: `${fx.url}/s1` }))
  check('browser_open 打开 /s1（标题：夹具：简单页）', opened.includes('夹具：简单页'), opened.slice(0, 160))

  console.log('2) GET /ai-browser/panel 反映会话')
  const p1 = (await jget(`/ai-browser/panel?sessionId=${S}`)).body
  check('panel：exists/sessionId/一个标签/idle', p1?.exists === true && p1?.sessionId === S && Array.isArray(p1?.tabs) && p1.tabs.length === 1 && p1.status === 'idle', p1)
  check('panel 含 viewport 与时间线', p1?.viewport?.width > 0 && Array.isArray(p1?.timeline), { vp: p1?.viewport })
  const tabId = p1?.activeTab

  console.log('3) browser_snapshot → browser_act（页面跳转到第二页）')
  const snap = toolText(await call('browser_snapshot', { detail: 'full' }))
  const m = snap.match(/(@e\d+) link "第二个页面"/)
  check('snapshot 文本含 @eN link "第二个页面"', !!m, snap.slice(0, 240))
  const clicked = toolText(await call('browser_act', { steps: [{ type: 'click', ref: m?.[1] ?? '@e1' }] }))
  check('browser_act 点击后进入第二页', clicked.includes('第二页'), clicked.slice(0, 200))
  const p2 = (await jget(`/ai-browser/panel?sessionId=${S}`)).body
  check('panel 反映 URL 已变到 /s2', JSON.stringify(p2).includes('/s2'), p2?.tabs)

  console.log('4) 面板只读路由：timeline / sessions / downloads / frame')
  const tl = await jget(`/ai-browser/timeline?sessionId=${S}`)
  check('GET /timeline 返回 items', tl.status === 200 && Array.isArray(tl.body?.items) && tl.body.items.length > 0, { status: tl.status, body: tl.body && Object.keys(tl.body) })
  const sessions = await jget('/ai-browser/sessions')
  check('GET /sessions 列出当前会话', sessions.status === 200 && Array.isArray(sessions.body?.sessions) && sessions.body.sessions.some((x: any) => x.sessionId === S), sessions.body && Object.keys(sessions.body))
  const dl = await jget(`/ai-browser/downloads?sessionId=${S}`)
  check('GET /downloads 返回 items 数组', dl.status === 200 && Array.isArray(dl.body?.items), dl.body && Object.keys(dl.body))
  let gotFrame = false
  let lastFrame = 0
  for (let i = 0; i < 40 && !gotFrame; i++) {
    const r = await fetch(`${base}/ai-browser/frame?sessionId=${S}`)
    lastFrame = r.status
    if (r.status === 200) gotFrame = true
    else await sleep(100)
  }
  check('GET /frame 最终出 JPEG（200）', gotFrame, { lastFrame })

  console.log('5) POST /nav（goto）→ POST /input（鼠标移动记入 humanActions）')
  const nav = await jpost('/ai-browser/nav', { sessionId: S, op: 'goto', url: `${fx.url}/s1` })
  check('POST /nav goto 返回 ok', nav.status === 200 && nav.body?.ok === true, nav.body)
  const p3 = (await jget(`/ai-browser/panel?sessionId=${S}`)).body
  check('goto 回到简单页', JSON.stringify(p3?.tabs ?? '').includes('/s1'), p3?.tabs)
  const beforeHuman = p3?.humanActions ?? 0
  const inp = await jpost('/ai-browser/input', { sessionId: S, tab: p3?.activeTab ?? tabId, events: [{ type: 'mouse', action: 'move', x: 30, y: 30 }] })
  check('POST /input 被处理（handled>=1）', inp.status === 200 && Number(inp.body?.handled ?? 0) >= 1, inp.body)
  const p4 = (await jget(`/ai-browser/panel?sessionId=${S}`)).body
  check('面板 humanActions 递增', (p4?.humanActions ?? 0) > beforeHuman, { beforeHuman, after: p4?.humanActions })

  console.log('6) /cmd pause → resume')
  const c1 = await jpost('/ai-browser/cmd', { sessionId: S, action: 'pause' })
  check('POST /cmd pause', c1.status === 200 && c1.body?.ok === true, c1.body)
  const pp = (await jget(`/ai-browser/panel?sessionId=${S}`)).body
  check('panel.paused === true 且 status===paused', pp?.paused === true && pp?.status === 'paused', { paused: pp?.paused, status: pp?.status })
  const c2 = await jpost('/ai-browser/cmd', { sessionId: S, action: 'resume' })
  check('POST /cmd resume', c2.status === 200 && c2.body?.ok === true, c2.body)
  const pr = (await jget(`/ai-browser/panel?sessionId=${S}`)).body
  check('panel.paused === false', pr?.paused === false, pr?.paused)

  console.log('7) browser_handoff → 面板可见 → /cmd resume 带备注')
  const hp: Promise<any> = call('browser_handoff', { reason: '请完成验证码', note: '在面板里点一下', timeout_ms: 15000 })
  let hs: any = null
  for (let i = 0; i < 60 && !hs; i++) {
    await sleep(150)
    const st = (await jget(`/ai-browser/panel?sessionId=${S}`)).body
    if (st?.handoff) hs = st
  }
  check('panel 显示 handoff（reason）且 status===handoff', !!hs && hs.status === 'handoff' && hs.handoff?.reason === '请完成验证码', hs && { status: hs.status, handoff: hs.handoff })
  const rr = await jpost('/ai-browser/cmd', { sessionId: S, action: 'resume', note: '已完成验证码' })
  check('POST /cmd resume 带 note', rr.status === 200 && rr.body?.ok === true, rr.body)
  const hout = await Promise.race([hp.then(toolText), sleep(4000).then(() => 'TIMEOUT')])
  check('browser_handoff 返回「用户已接管」并带备注', typeof hout === 'string' && hout.includes('用户已接管') && hout.includes('已完成验证码'), String(hout).slice(0, 200))
  const ph = (await jget(`/ai-browser/panel?sessionId=${S}`)).body
  check('handoff 已清除且 paused===false', ph?.handoff === null && ph?.paused === false, { handoff: ph?.handoff, paused: ph?.paused })

  console.log('8) /cmd closeTab → closeSession；未知动作/路由')
  const ct = await jpost('/ai-browser/cmd', { sessionId: S, action: 'closeTab', tab: ph?.activeTab ?? tabId })
  check('POST /cmd closeTab 成功', ct.status === 200 && ct.body?.ok === true, ct.body)
  const pc = (await jget(`/ai-browser/panel?sessionId=${S}`)).body
  check('panel 显示 0 个标签（no-tabs）', Array.isArray(pc?.tabs) && pc.tabs.length === 0, pc?.tabs)
  const bad = await jpost('/ai-browser/cmd', { sessionId: S, action: 'no-such-action' })
  check('未知 /cmd 动作 → 400', bad.status === 400 && bad.body?.ok === false, bad.body)
  const nf = await fetch(`${base}/ai-browser/no-such-route`)
  check('未知 /ai-browser 路由 → 404', nf.status === 404, nf.status)
  const cs = await jpost('/ai-browser/cmd', { sessionId: S, action: 'closeSession' })
  check('POST /cmd closeSession', cs.status === 200 && cs.body?.ok === true, cs.body)

  try { srv.close() } catch { /* ignore */ }
  fx.stop()
  console.log(`\n${pass} passed, ${fail} failed`)
  process.exit(fail ? 1 : 0)
}
main().catch((e) => { console.error(e); process.exit(1) })
