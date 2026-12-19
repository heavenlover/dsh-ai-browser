/**
 * v0.7 人机协同组：browser_ask（向用户提问）+ browser_highlight（画面高亮）
 * 直接走 daemon RPC（另一条连接回应 answer），不依赖面板 HTTP。
 * 用法：bun run tests/v07-collab.ts
 */
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { ensureDaemon, RpcClient } from '@dsh-ai-browser/client'

const ROOT = join(import.meta.dir, '..')
const HOME = join(ROOT, '.data')
let pass = 0, fail = 0
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) { pass++; console.log(`  ✓ ${name}`) } else { fail++; console.log(`  ✗ ${name}${detail !== undefined ? ' — ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 500) : ''}`) }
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
  const info: any = await ensureDaemon({ home: HOME })
  const mod = await import('../packages/plugin/src/index.ts')
  const tools = new Map<string, any>()
  const ctx = {
    effect(fn: () => any) { try { fn() } catch { /* ignore */ } },
    tools: { register(d: any) { tools.set(d.name, d); return () => {} } },
    commands: { register() { return () => {} } },
    get(name: string) { if (name === 'skills') return { register() { return () => {} } }; return undefined },
    on() {}, logger: { warn: (m: string) => console.log('  [warn]', m), info: () => {} },
  }
  mod.apply(ctx, { home: HOME })
  const txt = (v: any) => (typeof v === 'string' ? v : (v && v.text) || '')
  const S = 'v07col-' + Date.now().toString(36)
  const exec = { agent: { session: { id: S } }, signal: new AbortController().signal }
  const call = (n: string, args: any) => tools.get(n).execute(args, exec)
  // 第二条 RPC 连接：模拟面板回答（与挂起的 browser_ask 并发）
  const c2 = new RpcClient(info as any)
  await c2.connect()

  console.log('1) 注册与工具数')
  check('注册了 browser_ask', tools.has('browser_ask'))
  check('注册了 browser_highlight', tools.has('browser_highlight'))
  check('工具总数 = 32', tools.size === 32, tools.size)
  await call('browser_open', { url: `${fx.url}/s1` })

  console.log('2) browser_ask：挂起 → 另一连接 page.answer → 返回选择')
  const p1 = call('browser_ask', { question: '用哪个账号登录？', options: ['主账号', '测试账号'] })
  let pend: any
  for (let i = 0; i < 50 && !pend; i++) { await sleep(100); pend = await c2.call('panel.state', { sessionId: S }).catch(() => null); if (pend && !pend.ask) pend = null }
  check('panel.state 显示 ask', !!pend && pend.ask?.question === '用哪个账号登录？' && pend.ask.options?.length === 2, pend && pend.ask)
  check('panel.state.status = ask', pend?.status === 'ask', pend?.status)
  const ans = await c2.call('page.answer', { sessionId: S, requestId: pend.ask.requestId, choice: '主账号', text: '以后都用这个' })
  check('page.answer found:true', ans?.found === true, ans)
  const out1 = txt(await p1)
  check('browser_ask 返回 选择 + 补充', /用户已回答/.test(out1) && /主账号/.test(out1) && /以后都用这个/.test(out1), out1.slice(0, 200))
  const p1b: any = await c2.call('panel.state', { sessionId: S })
  check('回答后 ask 清空、status 回 idle', !p1b.ask && p1b.status !== 'ask', { ask: p1b.ask, status: p1b.status })

  console.log('3) 直接调 RPC 看结构化返回值（answered/choice/text/elapsedMs）')
  const rawP = c2.call('page.ask', { sessionId: S, question: 'RPC 问答', options: ['是', '否'], timeoutMs: 10000 })
  await sleep(300)
  const st3: any = await c2.call('panel.state', { sessionId: S })
  await c2.call('page.answer', { sessionId: S, requestId: st3.ask.requestId, choice: '否' })
  const raw: any = await rawP
  check('结构化：answered=true / choice=否 / elapsedMs ≥ 0', raw.answered === true && raw.choice === '否' && typeof raw.elapsedMs === 'number', raw)

  console.log('4) 超时：answered=false, timedOut=true（不抛错）')
  const to: any = await c2.call('page.ask', { sessionId: S, question: '没人答', timeoutMs: 600 })
  check('超时返回 answered=false + timedOut=true', to.answered === false && to.timedOut === true, to)

  console.log('5) 新提问顶掉旧提问（旧的 answered=false；新的正常）')
  const oldP = c2.call('page.ask', { sessionId: S, question: '旧问题', timeoutMs: 10000 })
  await sleep(250)
  const newP = c2.call('page.ask', { sessionId: S, question: '新问题', timeoutMs: 10000 })
  const oldR: any = await oldP
  check('旧提问被顶掉（answered=false, timedOut=true）', oldR.answered === false && oldR.timedOut === true, oldR)
  await sleep(250)
  const st5: any = await c2.call('panel.state', { sessionId: S })
  check('面板只剩新问题', st5.ask?.question === '新问题', st5.ask)
  await c2.call('page.answer', { sessionId: S, requestId: st5.ask.requestId, choice: 'ok' })
  const newR: any = await newP
  check('新提问正常回答', newR.answered === true && newR.choice === 'ok', newR)

  console.log('6) multi 多选 / allow_text=false / 无 options 只问答 / 错误参数')
  const mp = c2.call('page.ask', { sessionId: S, question: '选多个', options: ['甲', '乙', '丙'], multi: true, allow_text: false, timeoutMs: 10000 })
  await sleep(250)
  const st6: any = await c2.call('panel.state', { sessionId: S })
  check('multi=true, allow_text=false 传到面板', st6.ask?.multi === true && st6.ask?.allow_text === false, st6.ask)
  await c2.call('page.answer', { sessionId: S, requestId: st6.ask.requestId, choices: ['甲', '丙'] })
  const mr: any = await mp
  check('多选返回 choices=[甲,丙]', Array.isArray(mr.choices) && mr.choices.length === 2 && mr.choices[0] === '甲' && mr.choices[1] === '丙', mr)
  let badMsg = ''
  try { await c2.call('page.ask', { sessionId: S, question: '' }) } catch (e: any) { badMsg = String(e?.message ?? e) }
  check('空 question → BAD_PARAMS', /需要 question/.test(badMsg), badMsg.slice(0, 200))

  console.log('7) browser_highlight：ref / target / selector / refs 多框')
  const snap = txt(await call('browser_snapshot', { detail: 'outline' }))
  const btnRef = ((snap.match(/@e\d+ button "点我"/) ?? [''])[0]).split(' ')[0]
  check('快照里有 @eN 按钮', !!btnRef, snap.slice(0, 200))
  const h1 = txt(await call('browser_highlight', { ref: btnRef, label: '这个按钮' }))
  check('highlight ref 成功', /已在面板高亮 1 个元素/.test(h1) && /这个按钮/.test(h1), h1.slice(0, 200))
  const tabSpot: any = await c2.call('panel.state', { sessionId: S })
  check('panel.state.spotlight 1 框', tabSpot.spotlight?.boxes?.length === 1 && tabSpot.spotlight.boxes[0].label === '这个按钮', tabSpot.spotlight)
  check('框坐标在视口内（x≥0, y≥0, w>0, h>0）', tabSpot.spotlight.boxes[0].rect.x >= 0 && tabSpot.spotlight.boxes[0].rect.y >= 0 && tabSpot.spotlight.boxes[0].rect.w > 0, tabSpot.spotlight.boxes[0].rect)
  const h2 = txt(await call('browser_highlight', { refs: [btnRef], label: '多框', ttl_ms: 500 }))
  check('refs 数组形式成功', /已在面板高亮 1 个元素/.test(h2), h2.slice(0, 200))
  const h3 = txt(await call('browser_highlight', { selector: 'h1', label: '标题' }))
  check('selector 形式成功（h1 标题）', /已在面板高亮 1 个元素/.test(h3) && /标题/.test(h3), h3.slice(0, 200))
  const h3s: any = await c2.call('panel.state', { sessionId: S })
  check('selector 框 name/role 为空也可（label 必存）', h3s.spotlight?.boxes?.[0].label === '标题', h3s.spotlight)
  const h4 = txt(await call('browser_highlight', { target: { role: 'button', name: '不存在' } }))
  check('找不到 → 没有可高亮（不抛错）', /没有可高亮/.test(h4), h4.slice(0, 200))
  await sleep(700)
  const h5s: any = await c2.call('panel.state', { sessionId: S })
  check('ttl 过期后 spotlight 为 null', !h5s.spotlight, h5s.spotlight)

  console.log('8) highlight 多个 target / 滚动到视口内（长页面）')
  await call('browser_open', { url: `${fx.url}/longtext` })
  const h6 = txt(await call('browser_highlight', { selector: 'h1', label: '长页标题', scroll: true }))
  check('长页 highlight 成功', /已在面板高亮 1 个元素/.test(h6), h6.slice(0, 160))
  // 页面底部是否有元素可滚到可见？longtext 页 content 很长：滚到底后 check spotlight rect 落在视口
  const h7 = txt(await call('browser_highlight', { selector: 'a', label: '第一个链接' }))
  void h7
  const h7s: any = await c2.call('panel.state', { sessionId: S })
  const r7 = h7s.spotlight?.boxes?.[0]?.rect
  check('highlight 后框坐标在视口范围内（0 ≤ y ≤ viewport.height）', !!r7 && r7.y >= 0 && r7.y <= (h7s.viewport?.height ?? 800), { rect: r7, vp: h7s.viewport })

  console.log('9) 会话关闭时挂起的 ask 被收尾（不挂死）')
  const Sp = 'v07col-close-' + Date.now().toString(36)
  const c3 = new RpcClient(info as any)
  await c3.connect()
  const hangP = c3.call('page.ask', { sessionId: Sp, question: '会被关闭', timeoutMs: 30000 }).catch((e: any) => ({ err: String(e?.message ?? e) }))
  await sleep(300)
  await c3.call('session.close', { sessionId: Sp })
  const hangR: any = await Promise.race([hangP, sleep(3000).then(() => ({ TIMEOUT: true }))])
  check('关闭会话后挂起的 ask 返回（不挂死，answered=false）', hangR && hangR.answered === false && !hangR.TIMEOUT, hangR)

  c2.close(); c3.close()
  await call('browser_session', { op: 'reset' })
  fx.stop()
  console.log(`\n${pass} passed, ${fail} failed`)
  setTimeout(() => process.exit(fail ? 1 : 0), 300)
}
main().catch((e) => { console.error(e); process.exit(1) })
