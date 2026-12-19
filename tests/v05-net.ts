/**
 * v0.5 网络可控性（U12）：browser_net detail{with_body} / mock / unmock / mock-clear / rewrite
 * 用法：bun run tests/v05-net.ts
 */
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { ensureDaemon } from '@dsh-ai-browser/client'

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
  await ensureDaemon({ home: HOME })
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
  const S = 'v05net-' + Date.now().toString(36)
  const exec = { agent: { session: { id: S } }, signal: new AbortController().signal }
  const clickGo = async () => {
    const snap = txt(await tools.get('browser_snapshot').execute({ detail: 'outline' }, exec))
    const go = (snap.match(/@e\d+ button "拉取"/) ?? [''])[0].split(' ')[0]
    await tools.get('browser_act').execute({ steps: [{ type: 'click', ref: go, wait_for: { text: '拉取' } }], observe: false, settle: 'dom' }, exec)
    await sleep(300)
  }

  console.log('1) detail：列表带 #seq；detail 拿到完整信息 + 响应体')
  await tools.get('browser_open').execute({ url: `${fx.url}/api-page` }, exec)
  await clickGo()
  const list = txt(await tools.get('browser_net').execute({ op: 'list' }, exec))
  check('list 行带 #seq（#n）', /#\d+ 200 GET/.test(list), list.slice(0, 300))
  check('list 里有 /api/json', /\/api\/json/.test(list), list.slice(0, 400))
  const seqMatch = list.match(/#(\d+) 200 GET [^\n]*\/api\/json/)
  const seq = seqMatch?.[1] ?? ''
  const detail = txt(await tools.get('browser_net').execute({ op: 'detail', id: seq, with_body: true }, exec))
  check('detail 含 status=200 与 mime=application/json', /status=200/.test(detail) && /mime=application\/json/.test(detail), detail.slice(0, 300))
  check('detail 含响应体 JSON（"source":"real"）', /"source"\s*:\s*"real"/.test(detail), detail.slice(0, 500))
  check('detail 响应体在 untrusted 围栏里', /<untrusted-page-content source="http-body">/.test(detail), detail.slice(0, 200))
  check('detail 有 resp headers', /resp headers:/.test(detail), detail.slice(0, 400))
  const detailBad = await tools.get('browser_net').execute({ op: 'detail', id: 'no-such-id-xyz' }, exec).then((v: any) => txt(v)).catch((e: any) => 'ERR ' + String(e.code ?? ''))
  check('detail 对不存在 id 报错', /ERR|找不到/.test(detailBad) || /NOT_FOUND/.test(detailBad), detailBad.slice(0, 200))

  console.log('2) mock：命中 /api/json 返回假响应')
  const mk = txt(await tools.get('browser_net').execute({ op: 'mock', pattern: '/api/json', status: 200, body: JSON.stringify({ ok: true, source: 'mocked', items: ['x'] }) }, exec))
  check('mock 规则已设置', /mock 规则（1）/.test(mk), mk.slice(0, 200))
  await clickGo()
  const out1 = txt(await tools.get('browser_snapshot').execute({ detail: 'full' }, exec))
  check('页面拿到 mock 响应（"source":"mocked"）', /"source":"mocked"|\"source\": \"mocked\"/.test(out1), out1.slice(0, 400))
  check('页面结果里出现 x 项', /"items":\["x"\]|\"items\": \[\s*\"x\"/.test(out1), out1.slice(0, 400))
  const listAfterMock = txt(await tools.get('browser_net').execute({ op: 'list' }, exec))
  check('列表里该请求标 [mock]', /\[mock\]/.test(listAfterMock), listAfterMock.slice(0, 400))

  console.log('3) unmock：恢复真实响应')
  await tools.get('browser_net').execute({ op: 'unmock', pattern: '/api/json' }, exec)
  await clickGo()
  const out2 = txt(await tools.get('browser_snapshot').execute({ detail: 'full' }, exec))
  check('unmock 后恢复真实响应（"source":"real"）', /"source":"real"|\"source\": \"real\"/.test(out2), out2.slice(0, 400))

  console.log('4) mock status：mock 500 + headers')
  await tools.get('browser_net').execute({ op: 'mock', pattern: '*api/json*', status: 500, headers: { 'content-type': 'text/plain', 'x-mock': 'yes' }, body: 'boom-mocked' }, exec)
  await clickGo()
  const listMock500 = txt(await tools.get('browser_net').execute({ op: 'list' }, exec))
  check('mock 500 后列表出现 500（且 [mock]）', /500 GET[^\n]*\/api\/json[^\n]*\[mock\]/.test(listMock500), listMock500.slice(0, 500))
  const out3 = txt(await tools.get('browser_snapshot').execute({ detail: 'full' }, exec))
  check('页面 fetch 失败（500 → .json() 抛错）', /fetch 失败/.test(out3), out3.slice(0, 400))
  const mc = txt(await tools.get('browser_net').execute({ op: 'mock-clear' }, exec))
  check('mock-clear 清空', /已清空/.test(mc), mc.slice(0, 100))
  await clickGo()
  const out4 = txt(await tools.get('browser_snapshot').execute({ detail: 'full' }, exec))
  check('清空 mock 后恢复真实响应', /"source":"real"|\"source\": \"real\"/.test(out4), out4.slice(0, 300))

  console.log('5) rewrite：把 /api/json 改写到 /s2（HTML）')
  const rw = txt(await tools.get('browser_net').execute({ op: 'rewrite', pattern: '/api/json', url: `${fx.url}/s2` }, exec))
  check('rewrite 规则已设置', /rewrite 规则（1）/.test(rw), rw.slice(0, 200))
  await clickGo()
  await sleep(400)
  const outRw = txt(await tools.get('browser_snapshot').execute({ detail: 'full' }, exec))
  // 改写后页面拿到的是 /s2 的 HTML（不是 JSON），所以 r.json() 失败 → "fetch 失败"
  check('rewrite 生效（页面拿到 /s2 的 HTML，fetch 解析失败）', /fetch 失败/.test(outRw) && /not valid JSON|Unexpected token/.test(outRw), outRw.slice(0, 400))
  await tools.get('browser_net').execute({ op: 'rewrite-clear' }, exec)

  console.log('6) block/unblock 兼容（原有功能未破坏）')
  const bk = txt(await tools.get('browser_net').execute({ op: 'block', pattern: '/api/json' }, exec))
  check('block 设置成功', /拦截规则/.test(bk), bk.slice(0, 150))
  await clickGo()
  const listBk = txt(await tools.get('browser_net').execute({ op: 'list' }, exec))
  check('block 后列表出现失败（✗）', /✗/.test(listBk), listBk.slice(0, 400))
  await tools.get('browser_net').execute({ op: 'unblock', pattern: '/api/json' }, exec)
  await clickGo()
  const out5 = txt(await tools.get('browser_snapshot').execute({ detail: 'full' }, exec))
  check('unblock 后恢复真实响应', /"source":"real"|\"source\": \"real\"/.test(out5), out5.slice(0, 300))

  await tools.get('browser_session').execute({ op: 'reset' }, exec)
  fx.stop()
  console.log(`\n${pass} passed, ${fail} failed`)
  setTimeout(() => process.exit(fail ? 1 : 0), 300)
}
main().catch((e) => { console.error(e); process.exit(1) })
