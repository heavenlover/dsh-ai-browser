/**
 * v0.4.2 增量更新冒烟（借鉴 chrome-devtools-mcp / BrowserSkill / agent-browser 三点）：
 *  A. daemon 空闲自动退出（AIB_IDLE_MS>0）→ 之后自动拉起（独立 AIB_HOME，不影响其他测试）
 *  B. TAB_CLOSED：标签被关后再对旧 tab id 操作 → 明确 TAB_CLOSED（不是笼统 NOT_FOUND/STALE_REF）
 *  C. handoff 检查点：挂起前记 URL/已填字段 → 恢复后结果带 checkpoint（含 urlChanged）
 *  D. snapshot delta：首次全量，第二次 delta 只输出变化（unchanged / add / remove / replace）
 * 用法：bun run tests/v042.ts
 */
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { mkdtempSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { ensureDaemon, connect } from '@dsh-ai-browser/client'

const ROOT = join(import.meta.dir, '..')
const HOME = join(ROOT, '.data')
let pass = 0, fail = 0
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) { pass++; console.log(`  ✓ ${name}`) } else { fail++; console.log(`  ✗ ${name}${detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 400) : ''}`) }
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
  const srv = createServer((req, res) => { handler(req, res).catch((e: any) => { try { res.writeHead(500); res.end(String(e?.message ?? e)) } catch { /* ignore */ } }) })
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${(srv.address() as any).port}`
  const txt = (v: any) => (typeof v === 'string' ? v : (v && v.text) || '')
  const S = 'v042-' + Date.now().toString(36)
  const exec = { agent: { session: { id: S } }, signal: new AbortController().signal }

  console.log('A) daemon 空闲自动退出（AIB_IDLE_MS）→ 下次调用自动拉起')
  {
    const home = mkdtempSync(join(tmpdir(), 'aib-idle-'))
    // 直接起一个带 AIB_IDLE_MS 的 daemon（用源码 daemon 入口）
    const entry = join(ROOT, 'packages/daemon/src/main.ts')
    const child = spawn(process.execPath, ['run', entry], { env: { ...process.env, AIB_HOME: home, AIB_IDLE_MS: '1500', AIB_HEADLESS: '1', AIB_KERNEL_PREF: 'headless' }, stdio: ['ignore', 'pipe', 'pipe'] })
    let out = ''
    child.stdout!.on('data', (d) => { out += String(d) })
    const t0 = Date.now()
    while (Date.now() - t0 < 20000 && !out.includes('"pid"')) await sleep(100)
    const info = existsSync(join(home, 'daemon.json')) ? JSON.parse(readFileSync(join(home, 'daemon.json'), 'utf8')) : undefined
    check('A1 隔离 daemon 起来了（daemon.json 有 port）', !!info?.port, { info, out: out.slice(0, 200) })
    if (info?.port) {
      const health = async (): Promise<number> => { try { const r = await fetch(`http://127.0.0.1:${info.port}/health`, { signal: AbortSignal.timeout(500) as any }); return r.status } catch { return 0 } }
      check('A2 AIB_IDLE_MS 下 /health 返回 idleMs', (await (await fetch(`http://127.0.0.1:${info.port}/health`)).json()).idleMs === 1500)
      // 等它空闲退出（阈值 1.5s → 最多 4s 内退出）
      let gone = false
      for (let i = 0; i < 40; i++) { await sleep(250); if ((await health()) === 0) { gone = true; break } }
      check('A3 空闲 1.5s 后 daemon 自动退出（/health 不再可达）', gone)
      check('A4 退出后 daemon.json 被清理', !existsSync(join(home, 'daemon.json')))
      if (gone) {
        // 之后 ensureDaemon 应该能把新 daemon 拉起来（不带 idle，默认环境）
        const prev = process.env.AIB_IDLE_MS; delete process.env.AIB_IDLE_MS
        const prevPref = process.env.AIB_KERNEL_PREF; process.env.AIB_KERNEL_PREF = 'headless'  // 本机完整 Chromium 在当前 ACL 下起不来（ProcessSingleton），统一用 headless-shell
        let again: any
        try { again = await ensureDaemon({ home }) } catch (e: any) { check('A5 退出后再调用会自动拉起新 daemon（新 pid）', false, String(e?.message ?? e).slice(0, 200)) }
        if (again) check('A5 退出后再调用会自动拉起新 daemon（新 pid）', again.pid !== info.pid && again.port > 0, { old: info.pid, now: again.pid })
        if (again) try { const c = new (await import('../packages/client/src/index.ts')).RpcClient(again); await c.connect(); await c.call('daemon.shutdown'); c.close() } catch { /* ignore */ }
        if (prev !== undefined) process.env.AIB_IDLE_MS = prev
        if (prevPref === undefined) delete process.env.AIB_KERNEL_PREF; else process.env.AIB_KERNEL_PREF = prevPref
      }
    }
    try { child.kill() } catch { /* ignore */ }
    try { rmSync(home, { recursive: true, force: true }) } catch { /* ignore */ }
  }

  console.log('B) TAB_CLOSED：标签被关后再操作旧 tab id')
  {
    const t = txt(await tools.get('browser_open').execute({ url: `${fx.url}/s1`, new_tab: true }, exec))
    const tabId = (t.match(/tab=(t\d+)/) ?? [])[1]
    check('B0 新标签打开（tab id）', !!tabId, t.slice(0, 80))
    // 关掉它
    const listAfter = txt(await tools.get('browser_tabs').execute({ op: 'close', tab: tabId }, exec))
    check('B1 关闭后列表里没有该标签', !listAfter.includes(` ${tabId} `), listAfter.slice(0, 160))
    // 直接对已关 tab 调 snapshot
    let err: any
    try { await tools.get('browser_snapshot').execute({ tab: tabId }, exec) } catch (e: any) { err = e }
    const msg = String(err?.message ?? '')
    check('B2 对已关标签操作 → 异常文本提到「已关闭」', /已关闭/.test(msg), msg.slice(0, 200))
    const code = err?.code ?? err?.data?.code
    check('B3 错误码是 TAB_CLOSED（或消息里带 TAB_CLOSED）', code === 'TAB_CLOSED' || /TAB_CLOSED/.test(msg), { code, msg: msg.slice(0, 120) })
  }

  console.log('C) handoff 检查点：挂起前上下文 + 恢复后 checkpoint')
  {
    await tools.get('browser_open').execute({ url: `${fx.url}/form` }, exec)
    const st: any = await tools.get('browser_snapshot').execute({ detail: 'outline' }, exec)
    const uRef = (String(st).match(/@e\d+ textbox[^\n]*用户名/) ?? [''])[0].split(' ')[0]
    if (uRef) await tools.get('browser_act').execute({ steps: [{ type: 'fill', ref: uRef, text: 'checkpoint-user' }] }, exec)
    // 挂起 handoff（异步），期间用面板 resume
    const hp: Promise<any> = tools.get('browser_handoff').execute({ reason: '请完成验证', timeout_ms: 20000 }, exec)
    await sleep(400)
    // 通过 RPC 直接 resume（带备注），等效于面板点继续
    const { client } = await connect({ home: HOME })
    await client.call('session.resume', { sessionId: S, note: '已处理' })
    const hout = txt(await Promise.race([hp, sleep(4000).then(() => 'TIMEOUT')]))
    check('C1 handoff 返回用户已接管', /用户已接管/.test(hout), hout.slice(0, 200))
    check('C2 返回带「接管断点」', /接管断点/.test(hout), hout.slice(0, 300))
    check('C3 断点里有 URL /form', /接管断点.*\/form/.test(hout.replace(/\n/g, ' ')), hout.slice(0, 300))
    check('C4 断点里有已填字段 checkpoint-user（非密码）', /checkpoint-user/.test(hout), hout.slice(0, 400))
    check('C5 断点不含密码字段', !/pass[:=]/.test(hout), hout.slice(0, 400))
    client.close()
  }

  console.log('D) snapshot delta：只输出变化')
  {
    await tools.get('browser_open').execute({ url: `${fx.url}/spa` }, exec)
    const full1 = txt(await tools.get('browser_snapshot').execute({ detail: 'full' }, exec))
    check('D1 首次（无 delta 参数）输出全量', /SPA/.test(full1) && /添加条目/.test(full1), full1.slice(0, 160))
    const d0 = txt(await tools.get('browser_snapshot').execute({ detail: 'full', delta: true }, exec))
    check('D2 delta=true 且页面没变 → unchanged', /unchanged/.test(d0), d0.slice(0, 200))
    const btn = (full1.match(/@e\d+ button "添加条目"/) ?? [''])[0].split(' ')[0]
    // act 不自动观察（observe:false），保留点击前的快照作为 delta 基准 —— 这才是一直以 delta 方式跟随页面变化的用法
    await tools.get('browser_act').execute({ steps: [{ type: 'click', ref: btn }], observe: false }, exec)
    const d1 = txt(await tools.get('browser_snapshot').execute({ detail: 'full', delta: true }, exec))
    check('D3 点击后 delta 模式：头部标 delta', / delta /.test(d1), d1.slice(0, 200))
    check('D4 delta 文本含变化行（+ 或 ~ 或 -）', /^[+~-] /m.test(d1), d1.slice(0, 500))
    check('D5 delta 文本包含新出现的「第 1 条」', /第 1 条/.test(d1), d1.slice(0, 500))
    check('D6 delta 不含未变化的行（heading1 \"SPA\" 不重出）', /heading1/.test(full1) && !/heading1/.test(d1), d1.slice(0, 200))
    const d2 = txt(await tools.get('browser_snapshot').execute({ detail: 'full', delta: true }, exec))
    check('D7 紧接着再 delta → unchanged', /unchanged/.test(d2), d2.slice(0, 160))
    // 换页 → 自动退回全量（上一次 detail 是 outline，上次 URL 不同 → 退回全量）
    await tools.get('browser_open').execute({ url: `${fx.url}/s2` }, exec)
    const d3 = txt(await tools.get('browser_snapshot').execute({ detail: 'full', delta: true }, exec))
    check('D8 换页后 delta 退回全量（不含 unchanged）', /第二页/.test(d3) && !/unchanged/.test(d3), d3.slice(0, 200))
  }

  await tools.get('browser_session').execute({ op: 'reset' }, exec)
  srv.close(); fx.stop()
  console.log(`\n${pass} passed, ${fail} failed`)
  setTimeout(() => process.exit(fail ? 1 : 0), 300)
}
main().catch((e) => { console.error(e); process.exit(1) })
