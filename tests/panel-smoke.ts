/**
 * 面板路由冒烟：用模拟 ctx 加载插件，拿到 /ai-browser 路由 handler，起本地 **Node http** server 验证
 * （Node IncomingMessage 形态 —— DSH webServer 就是这种；旧测试用 Bun Request 形态漏掉了 body 读不到的问题）：
 *  panel.state / frame（screencast 幂等出帧 / 无标签页 409）/ timeline / cmd（pause/resume+note/confirm/switchTab/closeTab/newTab/goto）
 *  /input（人类点击/输入/滚轮）/ handoff（挂起→面板显示→resume 带备注）
 * 用法：bun run tests/panel-smoke.ts
 */
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { ensureDaemon, RpcClient } from '@dsh-ai-browser/client'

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
  const dInfo: any = await ensureDaemon({ home: HOME })
  // 直连 daemon 的 RPC（读页面状态用，不经过插件的 withResumeNote 消费）
  const rpc = new RpcClient(dInfo)
  await rpc.connect()
  const rpcSnap = async (sid: string) => { const r: any = await rpc.call('session.snapshot', { sessionId: sid, detail: 'full' }); return String(r?.text ?? '') }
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

  // 真实 Node http server（IncomingMessage / ServerResponse），与 DSH webServer 同形态
  const srv = createServer((req, res) => { handler(req, res).catch((e: any) => { try { res.writeHead(500); res.end(String(e?.message ?? e)) } catch { /* ignore */ } }) })
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${(srv.address() as any).port}`
  const jget = async (p: string) => { const r = await fetch(base + p); let j: any = null; try { j = await r.json() } catch { /* ignore */ } return { status: r.status, body: j, headers: r.headers } }
  const jpost = async (p: string, body: any) => { const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); let j: any = null; try { j = await r.json() } catch { /* ignore */ } return { status: r.status, body: j } }

  const S = 'panel-' + Date.now().toString(36)
  const exec = { agent: { session: { id: S } }, signal: new AbortController().signal }
  const open = await tools.get('browser_open').execute({ url: `${fx.url}/s1` }, exec)
  check('browser_open 建立会话', typeof open === 'string' && open.includes('夹具：简单页'))

  console.log('1) GET /ai-browser/panel')
  const panel = await jget(`/ai-browser/panel?sessionId=${S}`)
  const p0 = panel.body
  check('panel 返回 exists 与会话 id', p0.exists === true && p0.sessionId === S, p0)
  check('panel 含 tabs/paused/timeline', Array.isArray(p0.tabs) && p0.tabs.length === 1 && p0.paused === false && Array.isArray(p0.timeline), p0)
  check('panel 含 viewport（人类坐标映射用）', p0.viewport && p0.viewport.width > 0 && p0.viewport.height > 0, p0.viewport)
  check('panel 含 status / screencast / handoff 字段', p0.status === 'idle' && typeof p0.screencast === 'object' && p0.handoff === null, { status: p0.status, sc: p0.screencast })

  const latest = await jget(`/ai-browser/panel`)
  check('不传 sessionId 回退到最近活跃会话', latest.body.exists === true && latest.body.sessionId === S, latest.body.sessionId)

  console.log('2) GET /ai-browser/frame（首次 202/204 并开启 screencast；随后出 JPEG；幂等不涨 refCount）')
  let jpg: Response | undefined
  let firstStatus = 0
  for (let i = 0; i < 40 && !jpg; i++) {
    const r = await fetch(`${base}/ai-browser/frame?sessionId=${S}`)
    if (!firstStatus) firstStatus = r.status
    if (r.status === 200) { jpg = r; break }
    await sleep(120)
  }
  check('frame 启动期返回 202（非永远 204）', firstStatus === 202 || firstStatus === 200, firstStatus)
  check('frame 返回 200 image/jpeg', !!jpg && jpg.status === 200 && (jpg.headers.get('content-type') || '').startsWith('image/jpeg'), jpg?.headers.get('content-type'))
  const buf = jpg ? Buffer.from(await jpg.arrayBuffer()) : Buffer.alloc(0)
  check('帧是 JPEG 且非空', buf.length > 2000 && buf[0] === 0xff && buf[1] === 0xd8, buf.length)
  check('frame 带 x-aib-tab 头', !!jpg && String(jpg.headers.get('x-aib-tab') || '').startsWith('t'), jpg?.headers.get('x-aib-tab'))
  const seq = Number(jpg?.headers.get('x-aib-seq') || 0)
  check('带 x-aib-seq 头', seq > 0, seq)
  const same = await fetch(`${base}/ai-browser/frame?sessionId=${S}&seq=${seq}`)
  check('相同 seq 返回 204', same.status === 204, same.status)
  // 再轮询若干次：screencast refCount 不应增长（幂等）
  for (let i = 0; i < 5; i++) await fetch(`${base}/ai-browser/frame?sessionId=${S}`)
  const pAfter = (await jget(`/ai-browser/panel?sessionId=${S}`)).body
  check('多次轮询后 screencast 仍 active（幂等）', pAfter.screencast && pAfter.screencast.active === true, pAfter.screencast)

  console.log('3) GET /ai-browser/timeline')
  const tl = (await jget(`/ai-browser/timeline?sessionId=${S}`)).body
  check('timeline 有导航事件', tl.items?.some((e: any) => e.kind === 'navigate'), tl.items?.slice(0, 2))

  console.log('4) POST /ai-browser/cmd pause / resume（Node IncomingMessage body —— 旧实现这里 400）')
  const c1 = await jpost(`/ai-browser/cmd`, { sessionId: S, action: 'pause' })
  check('pause 成功（不再 400）', c1.status === 200 && c1.body.paused === true, c1)
  const st1 = (await jget(`/ai-browser/panel?sessionId=${S}`)).body
  check('panel 显示 paused', st1.paused === true)
  // 暂停时 AI 的 act 被拒
  let pausedErr = ''
  try { await tools.get('browser_act').execute({ steps: [{ type: 'scroll', dy: 100 }] }, exec) } catch (e: any) { pausedErr = String(e?.message ?? e) }
  check('暂停时 AI 动作被拒绝（PAUSED）', /暂停|PAUSED/.test(pausedErr), pausedErr)
  const c2 = await jpost(`/ai-browser/cmd`, { sessionId: S, action: 'resume', note: '用户已登录' })
  check('resume 成功并带备注', c2.status === 200 && c2.body.paused === false, c2)

  console.log('5) 人类接管输入 /input（暂停时也可操作）')
  // 先看 form 页（不暂停）拿输入框坐标，再暂停用 /input 真实点击输入 —— 模拟用户在面板画面里操作
  await jpost(`/ai-browser/cmd`, { sessionId: S, action: 'goto', url: `${fx.url}/form` })
  const pForm = (await jget(`/ai-browser/panel?sessionId=${S}`)).body
  check('goto 导航成功', pForm.tabs.some((t: any) => String(t.url).includes('/form')), pForm.tabs)
  // 输入框中心坐标（夹具 /form 第一个 input#u）：先确保确认闸门关闭（grant eval），用 eval 读坐标
  await jpost(`/ai-browser/cmd`, { sessionId: S, action: "confirmSensitive", value: false })
  const evalRes: any = await tools.get("browser_eval").execute({ code: "(() => { const r = document.getElementById('u').getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2 }; })()" }, exec)
  const evalText = (v: any) => (typeof v === 'string' ? v : (v && v.text) || '')
  let rect: any = null
  try { rect = JSON.parse(evalText(evalRes)) } catch { /* ignore */ }
  check("取得输入框坐标", !!rect && rect.x > 0 && rect.y > 0, rect)
  await jpost(`/ai-browser/cmd`, { sessionId: S, action: "confirmSensitive", value: true })
  // 暂停 → 人类在面板里点击输入框并打字
  await jpost(`/ai-browser/cmd`, { sessionId: S, action: "pause" })
  const click = await jpost(`/ai-browser/input`, { sessionId: S, tab: pForm.activeTab, events: [
    { type: "mouse", action: "down", x: rect?.x ?? 0, y: rect?.y ?? 0, button: "left", buttons: 1, clickCount: 1 },
    { type: "mouse", action: "up", x: rect?.x ?? 0, y: rect?.y ?? 0, button: "left", buttons: 0, clickCount: 1 },
  ] })
  check("/input 点击 handled", click.status === 200 && click.body.handled === 2, click)
  const typed = await jpost(`/ai-browser/input`, { sessionId: S, tab: pForm.activeTab, events: [{ type: "text", text: "alice 人类" }] })
  check("/input 文本输入 handled", typed.status === 200 && typed.body.handled === 1, typed)
  // 回归：面板只传 key（不带 text）也必须能输入字母（CDP keyDown 无 text 不插字符）
  const keyOnly = await jpost(`/ai-browser/input`, { sessionId: S, tab: pForm.activeTab, events: [{ type: 'key', action: 'down', key: 'x', code: 'KeyX', vk: 88, modifiers: [] }, { type: 'key', action: 'up', key: 'x', code: 'KeyX', vk: 88, modifiers: [] }] })
  check('/input key(无 text) handled', keyOnly.status === 200 && keyOnly.body.handled === 2, keyOnly)
  const snapKey = await rpcSnap(S)
  check('key 事件（无 text）打出的字符进了输入框', snapKey.includes('alice 人类x'), snapKey.slice(0, 200))
  // Backspace 键：删掉刚打的 x
  await jpost(`/ai-browser/input`, { sessionId: S, tab: pForm.activeTab, events: [{ type: 'key', action: 'down', key: 'Backspace', code: 'Backspace', vk: 8, modifiers: [] }, { type: 'key', action: 'up', key: 'Backspace', code: 'Backspace', vk: 8, modifiers: [] }] })
  const snapBs = await rpcSnap(S)
  check('Backspace 键删除生效', snapBs.includes('alice 人类') && !snapBs.includes('alice 人类x'), snapBs.slice(0, 200))
  const pAfterInput = (await jget(`/ai-browser/panel?sessionId=${S}`)).body
  check('暂停时人类输入不被拒绝、计数增加', pAfterInput.paused === true && (pAfterInput.humanActions ?? 0) >= 2, { paused: pAfterInput.paused, n: pAfterInput.humanActions })
  check('人工输入进入 timeline（kind=human，不含明文）', (pAfterInput.timeline || []).some((e: any) => e.kind === 'human') && !JSON.stringify(pAfterInput.timeline).includes('alice 人类'), (pAfterInput.timeline || []).slice(-3))
  const wheel = await jpost(`/ai-browser/input`, { sessionId: S, tab: pForm.activeTab, events: [{ type: 'mouse', action: 'wheel', x: 200, y: 200, dx: 0, dy: 300 }] })
  check('/input 滚轮 handled', wheel.status === 200 && wheel.body.handled === 1, wheel)
  await jpost(`/ai-browser/cmd`, { sessionId: S, action: 'resume' })
  // 验证人类输入确实进了页面：读页面 innerText / 输入框值
  const snapAfterTyping: any = await tools.get('browser_snapshot').execute({ detail: 'outline' }, exec)
  check('恢复后首次工具结果注入用户备注（resume note）', typeof snapAfterTyping === 'string' && snapAfterTyping.includes('用户已登录'), String(snapAfterTyping).slice(0, 140))
  await jpost(`/ai-browser/cmd`, { sessionId: S, action: "confirmSensitive", value: false })
  const valRes: any = await tools.get("browser_eval").execute({ code: "document.getElementById('u').value" }, exec).catch((e: any) => "ERR " + e.message)
  check("人类在画面里的点击+打字真的写进了页面输入框", evalText(valRes).includes("alice 人类"), evalText(valRes).slice(0, 120))
  await jpost(`/ai-browser/cmd`, { sessionId: S, action: "confirmSensitive", value: true })

  console.log('6) 确认流程（面板批准）：act 挂起 → panel 显示 pendingConfirms → cmd confirm → act 继续')
  const danger = await tools.get('browser_open').execute({ url: `${fx.url}/danger` }, exec)
  const delRef = (danger.match(/@e\d+ button "删除账户"/) ?? [''])[0].split(' ')[0]
  const actPromise = tools.get('browser_act').execute({ steps: [{ type: 'click', ref: delRef }] }, exec)
  let pend: any
  for (let i = 0; i < 40 && !pend; i++) {
    await sleep(150)
    const st = (await jget(`/ai-browser/panel?sessionId=${S}`)).body
    pend = st.pendingConfirms?.[0]
  }
  check('panel 显示 pendingConfirms', !!pend && String(pend.summary).includes('删除账户'), pend)
  const c3 = await jpost(`/ai-browser/cmd`, { sessionId: S, action: 'confirm', requestId: pend.requestId, approve: true })
  check('cmd confirm 批准成功', c3.body.ok === true && c3.body.found === true, c3.body)
  const actOut = await actPromise
  check('批准后 browser_act 继续并成功', typeof actOut === 'string' && actOut.includes('动作完成') && actOut.includes('已删除'), String(actOut).slice(0, 200))

  console.log('7) cmd switchTab / newTab / closeTab / 未知 action')
  const newTab = await jpost(`/ai-browser/cmd`, { sessionId: S, action: 'newTab', url: `${fx.url}/form` })
  check('newTab 成功', newTab.status === 200 && Array.isArray(newTab.body.tabs) && newTab.body.tabs.length >= 2, newTab.body)
  const p2 = (await jget(`/ai-browser/panel?sessionId=${S}`)).body
  const firstTab = p2.tabs.find((t: any) => t.id !== p2.activeTab)
  const sw = await jpost(`/ai-browser/cmd`, { sessionId: S, action: 'switchTab', tab: firstTab?.id })
  check('switchTab 成功', Array.isArray(sw.body.tabs) && sw.body.tabs.some((t: any) => t.active && t.id === firstTab?.id), sw.body)
  // 弹窗（window.open）自动纳入的标签：先全部清掉，再测「关掉所有标签」
  let remaining = (await jget(`/ai-browser/panel?sessionId=${S}`)).body.tabs.map((t: any) => t.id)
  for (const id of remaining) {
    const cl = await jpost(`/ai-browser/cmd`, { sessionId: S, action: 'closeTab', tab: id })
    if (cl.status !== 200) continue
    const left = cl.body.tabs || []
    if (!left.some((t: any) => t.id === id)) { check(`closeTab ${id} 成功`, true); continue }
    // 并发弹窗可能新增了标签；稍后重试一次
    await sleep(200)
    const again = await jpost(`/ai-browser/cmd`, { sessionId: S, action: 'closeTab', tab: id })
    check(`closeTab ${id} 成功（重试）`, again.status === 200 && !again.body.tabs.some((t: any) => t.id === id), again.body)
  }
  // 若关的过程中又出现了新标签，再清一轮（最多 2 轮）
  for (let round = 0; round < 2; round++) {
    const rest = (await jget(`/ai-browser/panel?sessionId=${S}`)).body.tabs.map((t: any) => t.id)
    if (!rest.length) break
    for (const id of rest) await jpost(`/ai-browser/cmd`, { sessionId: S, action: 'closeTab', tab: id })
  }
  const pEmpty = (await jget(`/ai-browser/panel?sessionId=${S}`)).body
  check('全部关闭后 tabs 为空、status=no-tabs', pEmpty.exists === true && pEmpty.tabs.length === 0 && pEmpty.status === 'no-tabs', { tabs: pEmpty.tabs, status: pEmpty.status })
  const fr = await fetch(`${base}/ai-browser/frame?sessionId=${S}`)
  check('无标签页时 /frame 返回 409 NO_TABS（客户端据此清帧）', fr.status === 409 && fr.headers.get('x-aib-error') === 'NO_TABS', { s: fr.status, e: fr.headers.get('x-aib-error') })
  const noSess = await fetch(`${base}/ai-browser/frame?sessionId=no-such-session-xyz`)
  check('不存在的会话 /frame 返回 404 NO_SESSION', noSess.status === 404 && noSess.headers.get('x-aib-error') === 'NO_SESSION', noSess.status)
  const bad = await jpost(`/ai-browser/cmd`, { sessionId: S, action: 'nope' })
  check('未知 action → 400', bad.status === 400, bad.status)

  console.log('8) browser_handoff：暂停 → 面板显示 handoff → resume 带备注 → 工具返回备注')
  await jpost(`/ai-browser/cmd`, { sessionId: S, action: 'newTab', url: `${fx.url}/s1` })
  const handoffPromise = tools.get('browser_handoff').execute({ reason: '请完成验证码', note: '在面板里点一下', timeout_ms: 15000 }, exec)
  let hs: any
  for (let i = 0; i < 40 && !hs; i++) {
    await sleep(100)
    hs = (await jget(`/ai-browser/panel?sessionId=${S}`)).body
    if (!hs.handoff) hs = undefined
  }
  check('panel 显示 handoff 与 paused', !!hs && hs.status === 'handoff' && hs.paused === true && hs.handoff?.reason === '请完成验证码', hs && { status: hs.status, handoff: hs.handoff })
  const rres = await jpost(`/ai-browser/cmd`, { sessionId: S, action: 'resume', note: '已完成验证码' })
  check('handoff 中 resume 成功', rres.status === 200 && rres.body.paused === false, rres.body)
  const hout = await Promise.race([handoffPromise, sleep(3000).then(() => 'TIMEOUT')])
  const houtText = typeof hout === 'string' ? hout : (hout && (hout as any).text) || ''
  check('browser_handoff 返回 resumed + 用户备注', houtText.includes('用户已接管') && houtText.includes('已完成验证码'), houtText.slice(0, 160))
  const pAfterH = (await jget(`/ai-browser/panel?sessionId=${S}`)).body
  check('handoff 结束后面板不再显示', !pAfterH.handoff && pAfterH.paused === false, pAfterH && { h: pAfterH.handoff, p: pAfterH.paused })

  console.log('9) U28 panel.state.diag：console 错误/失败请求计数 + recentConsole')
  const Sd = 'paneld-' + Date.now().toString(36)
  const execD = { agent: { session: { id: Sd } }, signal: new AbortController().signal }
  await tools.get('browser_open').execute({ url: `${fx.url}/verify` }, execD)
  const pd0 = (await jget(`/ai-browser/panel?sessionId=${Sd}`)).body
  check('panel.state 含 diag（初始干净）', pd0.diag && pd0.diag.consoleErrors === 0 && pd0.diag.failedRequests === 0 && Array.isArray(pd0.diag.recentConsole), pd0.diag)
  check('diag 含 inflightRequests / exceptions / consoleWarnings', typeof pd0.diag.inflightRequests === 'number' && typeof pd0.diag.exceptions === 'number' && typeof pd0.diag.consoleWarnings === 'number', pd0.diag)
  await tools.get('browser_act').execute({ steps: [{ type: 'click', target: { role: 'button', name: '出个错' } }], observe: false }, execD)
  const pd1 = (await jget(`/ai-browser/panel?sessionId=${Sd}`)).body
  check('点击出个错后 diag.consoleErrors ≥ 1', pd1.diag.consoleErrors >= 1, pd1.diag)
  check('diag.recentConsole 含 boom', (pd1.diag.recentConsole ?? []).some((c: any) => /boom/.test(c.text)), pd1.diag.recentConsole)
  await tools.get('browser_act').execute({ steps: [{ type: 'click', target: { role: 'button', name: '坏请求' } }], observe: false, settle: 'network' }, execD)
  await sleep(300)
  const pd2 = (await jget(`/ai-browser/panel?sessionId=${Sd}`)).body
  check('点击坏请求后 diag.failedRequests ≥ 1', pd2.diag.failedRequests >= 1, pd2.diag)
  check('diag.recentConsole 含 level/loc', (pd2.diag.recentConsole ?? []).length > 0 && pd2.diag.recentConsole[0].level && 'loc' in pd2.diag.recentConsole[0], pd2.diag.recentConsole[0])

  console.log('10) U15 pick：POST /ai-browser/cmd { action: pick, x, y } → @eN + selector')
  const Sp = 'panelp-' + Date.now().toString(36)
  const execP = { agent: { session: { id: Sp } }, signal: new AbortController().signal }
  await tools.get('browser_open').execute({ url: `${fx.url}/s1` }, execP)
  await tools.get('browser_snapshot').execute({ detail: 'outline' }, execP)
  // 拿按钮 #b1 的坐标（来自快照里的 rect 或直接 evaluate 拿）
  const snapP = await tools.get('browser_snapshot').execute({ detail: 'full' }, execP)
  const refB1 = ((snapP.match(/@e\d+ button "点我"/) ?? [''])[0]).split(' ')[0]
  check('快照里有按钮 @eN', !!refB1, snapP.slice(0, 300))
  // 用 page.inspect 获取 rect 中心
  const inspRaw: any = await tools.get('browser_inspect').execute({ selector: '#b1' }, execP)
  const inspText = typeof inspRaw === 'string' ? inspRaw : String(inspRaw?.text ?? '')
  let jr: any = {}
  try { jr = JSON.parse(inspText) } catch { jr = { rect: { x: 0, y: 0, w: 0, h: 0 } } }
  const cx = jr.rect.x + jr.rect.w / 2, cy = jr.rect.y + jr.rect.h / 2
  const pick = await jpost(`/ai-browser/cmd`, { sessionId: Sp, action: 'pick', x: cx, y: cy })
  check('pick 返回 200 与 found:true', pick.status === 200 && pick.body.found === true, pick.body)
  check('pick 返回 @eN（与快照对上）', pick.body.ref === refB1, { got: pick.body.ref, want: refB1 })
  check('pick 返回 selector/role/name/tag', !!pick.body.selector && pick.body.role === 'button' && pick.body.name === '点我' && pick.body.tag === 'a' || pick.body.tag === 'button', pick.body)
  check('pick 返回 rect', pick.body.rect && typeof pick.body.rect.w === 'number', pick.body.rect)
  const pickBad = await jpost(`/ai-browser/cmd`, { sessionId: Sp, action: 'pick', x: 99999, y: 99999 })
  check('越界坐标 → found:false（不报错）', pickBad.status === 200 && pickBad.body.found === false, pickBad.body)
  const pickNoSnap = (() => { /* 用全新会话、无快照（open 自动有快照，所以这里 reset 后直接 pick 走另一会话） */ return null })()
  void pickNoSnap
  const Sp2 = 'panelp2-' + Date.now().toString(36)
  const execP2 = { agent: { session: { id: Sp2 } }, signal: new AbortController().signal }
  await tools.get('browser_open').execute({ url: `${fx.url}/s1` }, execP2)
  // 手动清快照：做一次 browser_act back/reload 不行；改为直接验证：pick 后不带 ref 也有 selector（当快照 sid 与元素不匹配时）
  const pick2 = await jpost(`/ai-browser/cmd`, { sessionId: Sp2, action: 'pick', x: cx, y: cy })
  check('pick 在相同坐标返回 selector（无论 ref 是否有）', pick2.status === 200 && pick2.body.found === true && !!pick2.body.selector, pick2.body)
  const pickSess = await jpost(`/ai-browser/cmd`, { sessionId: 'no-such-session-pick', action: 'pick', x: 10, y: 10 })
  check('pick 在不存在会话上报错（不崩溃）', pickSess.status >= 400 || pickSess.body.ok === false, { s: pickSess.status, b: pickSess.body })

  await fetch(`${base}/ai-browser/cmd`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionId: S, action: 'screencast', on: false }) })

  console.log('11) v0.7 人机协同：browser_ask 挂起 → 面板显示 ask → /cmd answer → 工具返回回答')
  const askPromise = tools.get('browser_ask').execute({ question: '有三个同名链接，打开哪个？', options: ['第一个', '第二个', '第三个'], timeout_ms: 15000 }, exec)
  let pa: any
  for (let i = 0; i < 60 && !pa; i++) { await sleep(100); const st = (await jget(`/ai-browser/panel?sessionId=${S}`)).body; if (st && st.ask) pa = st }
  check('panel 显示 ask（question/options/allow_text）', !!pa && pa.ask.question.includes('三个同名链接') && pa.ask.options?.length === 3 && pa.ask.allow_text === true, pa && pa.ask)
  check('panel.status = ask', !!pa && pa.status === 'ask', pa && pa.status)
  check('ask 不暂停会话（paused 仍 false）', !!pa && pa.paused === false, pa && pa.paused)
  const ansr = await jpost(`/ai-browser/cmd`, { sessionId: S, action: 'answer', requestId: pa.ask.requestId, choice: '第二个', text: '用这个吧' })
  check('/cmd answer 返回 found:true', ansr.status === 200 && ansr.body.found === true, ansr.body)
  const aout: any = await Promise.race([askPromise, sleep(4000).then(() => 'TIMEOUT')])
  const atxt = typeof aout === 'string' ? aout : (aout && (aout as any).text) || ''
  check('browser_ask 返回 选择 + 补充', atxt.includes('用户已回答') && atxt.includes('第二个') && atxt.includes('用这个吧'), atxt.slice(0, 200))
  const pa2 = (await jget(`/ai-browser/panel?sessionId=${S}`)).body
  check('回答后 panel 不再显示 ask', !pa2.ask, pa2.ask)
  const ansAgain = await jpost(`/ai-browser/cmd`, { sessionId: S, action: 'answer', requestId: 'nope', choice: 'x' })
  check('重复/无效 answer 返回 found:false（不报错）', ansAgain.status === 200 && ansAgain.body.found === false, ansAgain.body)

  console.log('12) browser_ask 超时 → answered=false, timedOut=true；multi 多选')
  const askTimeout: any = await tools.get('browser_ask').execute({ question: '超时题', options: ['A', 'B'], timeout_ms: 800 }, exec)
  const atxt2 = typeof askTimeout === 'string' ? askTimeout : (askTimeout && askTimeout.text) || ''
  check('超时后不抛错，返回未回答提示', /未在 .* 内回答/.test(atxt2) && /超时/.test(atxt2), atxt2.slice(0, 200))
  const askMulti = tools.get('browser_ask').execute({ question: '多选', options: ['甲', '乙', '丙'], multi: true, allow_text: false, timeout_ms: 15000 }, exec)
  let pm: any
  for (let i = 0; i < 60 && !pm; i++) { await sleep(100); const st = (await jget(`/ai-browser/panel?sessionId=${S}`)).body; if (st && st.ask) pm = st }
  check('multi 题：ask.multi=true, allow_text=false', !!pm && pm.ask.multi === true && pm.ask.allow_text === false, pm && pm.ask)
  await jpost(`/ai-browser/cmd`, { sessionId: S, action: 'answer', requestId: pm.ask.requestId, choices: ['甲', '丙'] })
  const mout: any = await Promise.race([askMulti, sleep(4000).then(() => 'TIMEOUT')])
  const mtxt = typeof mout === 'string' ? mout : (mout && (mout as any).text) || ''
  check('多选返回 甲 / 丙', /选择：甲 \/ 丙/.test(mtxt), mtxt.slice(0, 200))

  console.log('13) browser_highlight：框元素 → panel.state.spotlight → ttl 过期')
  await jpost(`/ai-browser/cmd`, { sessionId: S, action: 'newTab', url: `${fx.url}/s1` })
  const hl1: any = await tools.get('browser_highlight').execute({ target: { role: 'button', name: '点我' }, label: '要点这个' }, exec)
  const hl1t = typeof hl1 === 'string' ? hl1 : (hl1 && hl1.text) || ''
  check('browser_highlight 成功（1 个框 + 标签）', /已在面板高亮 1 个元素/.test(hl1t) && /要点这个/.test(hl1t), hl1t.slice(0, 200))
  const psc = (await jget(`/ai-browser/panel?sessionId=${S}`)).body
  check('panel.spotlight 有 1 个框（带 rect）与 ttlMs', !!psc.spotlight && psc.spotlight.boxes?.length === 1 && psc.spotlight.boxes[0].rect.w > 0 && psc.spotlight.ttlMs > 0, psc.spotlight)
  check('spotlight box 带 label 与角色信息', psc.spotlight.boxes[0].label === '要点这个' && (psc.spotlight.boxes[0].role === 'button' || psc.spotlight.boxes[0].name === '点我'), psc.spotlight.boxes[0])
  const hl2: any = await tools.get('browser_highlight').execute({ selector: '#b1', refs: ['@e999'], ttl_ms: 600 }, exec)
  const hl2t = typeof hl2 === 'string' ? hl2 : (hl2 && hl2.text) || ''
  check('selector 高亮成功且无效 @eN 不致命（带 errors/部分成功）', /✓ 已在面板高亮/.test(hl2t) && /@e999/.test(hl2t), hl2t.slice(0, 200))
  await sleep(900)
  const psc2 = (await jget(`/ai-browser/panel?sessionId=${S}`)).body
  check('ttl 过期后 panel.spotlight 消失', !psc2.spotlight, psc2.spotlight)
  const hl3: any = await tools.get('browser_highlight').execute({ target: { role: 'button', name: '不存在的按钮' } }, exec)
  const hl3t = typeof hl3 === 'string' ? hl3 : (hl3 && hl3.text) || ''
  check('找不到元素时返回不成功（不抛错）', /没有可高亮/.test(hl3t), hl3t.slice(0, 200))
  const hl4: any = await tools.get('browser_highlight').execute({}, exec)
  const hl4t = typeof hl4 === 'string' ? hl4 : (hl4 && hl4.text) || ''
  check('空参数 → 清空高亮', /没有可高亮/.test(hl4t) && psc.spotlight, hl4t.slice(0, 120))
  const phl = (await jget(`/ai-browser/panel?sessionId=${S}`)).body
  check('清空后 panel.spotlight 为 null', !phl.spotlight, phl.spotlight)
  await tools.get('browser_session').execute({ op: 'reset' }, exec)
  srv.close(); fx.stop()
  console.log(`\n${pass} passed, ${fail} failed`)
  setTimeout(() => process.exit(fail ? 1 : 0), 300)
}
main().catch((e) => { console.error(e); process.exit(1) })
