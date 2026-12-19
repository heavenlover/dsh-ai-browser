/**
 * v0.5 动作层（U11）：step 级 wait_for / timeout_ms / optional / type.delay_ms + browser_assert
 * 用法：bun run tests/v05-act.ts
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
  const S = 'v05act-' + Date.now().toString(36)
  const exec = { agent: { session: { id: S } }, signal: new AbortController().signal }

  console.log('1) 注册：browser_assert')
  check('注册了 browser_assert', tools.has('browser_assert'))
  check('工具总数 = 32', tools.size === 32, tools.size)

  console.log('2) U11 wait_for：点击后等 #later 出现（异步 900ms）')
  await tools.get('browser_open').execute({ url: `${fx.url}/async-btn` }, exec)
  const snap = txt(await tools.get('browser_snapshot').execute({ detail: 'outline' }, exec))
  const goRef = (snap.match(/@e\d+ button "开始"/) ?? [''])[0].split(' ')[0]
  const t0 = Date.now()
  const r1 = txt(await tools.get('browser_act').execute({ steps: [{ type: 'click', ref: goRef, wait_for: { selector: '#later' } }], observe: false }, exec))
  const el = Date.now() - t0
  check('click+wait_for 成功', /动作完成/.test(r1), r1.slice(0, 200))
  check('wait_for 真正等了（≥ 900ms，耗时 ' + el + 'ms）', el >= 850, el)
  check('wait_for 不报超时警告', !/wait_for 超时/.test(r1), r1.slice(0, 200))
  const snapAfter = txt(await tools.get('browser_snapshot').execute({ detail: 'outline' }, exec))
  check('点击后 #later 按钮已出现（"后来才出现"）', /后来才出现/.test(snapAfter), snapAfter.slice(0, 300))

  console.log('3) U11 wait_for 超时：不算失败，只记 warning')
  await tools.get('browser_open').execute({ url: `${fx.url}/s1` }, exec)
  const snap2 = txt(await tools.get('browser_snapshot').execute({ detail: 'outline' }, exec))
  const b1 = (snap2.match(/@e\d+ button "点我"/) ?? [''])[0].split(' ')[0]
  const t1 = Date.now()
  const r2 = txt(await tools.get('browser_act').execute({ steps: [{ type: 'click', ref: b1, wait_for: { selector: '#never-appears' }, timeout_ms: 600 }], observe: false }, exec))
  const el2 = Date.now() - t1
  check('wait_for 超时后动作仍算成功', /动作完成/.test(r2), r2.slice(0, 200))
  check('输出带 wait_for 超时的 ⚠ 警告', /wait_for 超时/.test(r2), r2.slice(0, 300))
  check('超时在 timeout_ms 附近（600–2500ms，实测 ' + el2 + 'ms）', el2 >= 500 && el2 < 3000, el2)

  console.log('4) U11 optional:true：失败不中止后续，总 ok 仍为 true')
  const snap3 = txt(await tools.get('browser_snapshot').execute({ detail: 'outline' }, exec))
  const b1b = (snap3.match(/@e\d+ button "点我"/) ?? [''])[0].split(' ')[0]
  const r3 = txt(await tools.get('browser_act').execute({ steps: [
    { type: 'click', ref: '@e999', optional: true },      // 必失败（不存在的 ref）
    { type: 'click', ref: b1b },                           // 应该照常执行
  ], observe: false }, exec))
  check('optional 失败后仍执行后续步骤且总 ok（动作完成）', /动作完成/.test(r3), r3.slice(0, 300))
  check('输出提到已跳过 optional 步骤', /optional/.test(r3), r3.slice(0, 300))
  const after3 = txt(await tools.get('browser_snapshot').execute({ detail: 'full' }, exec))
  check('optional 后面的点击生效（点我 → 已点击 1）', /已点击/.test(after3), after3.slice(0, 300))

  console.log('5) U11 type.delay_ms：逐字输入触发多次 input')
  await tools.get('browser_open').execute({ url: `${fx.url}/typing` }, exec)
  const snapT = txt(await tools.get('browser_snapshot').execute({ detail: 'outline' }, exec))
  const inp = (snapT.match(/@e\d+ textbox[^\n]*/) ?? [''])[0].split(' ')[0]
  const r4 = txt(await tools.get('browser_act').execute({ steps: [{ type: 'type', ref: inp, text: 'abcde', delay_ms: 30 }], observe: false }, exec))
  check('type delay_ms 成功', /动作完成/.test(r4), r4.slice(0, 200))
  const valT = txt(await tools.get('browser_snapshot').execute({ detail: 'full' }, exec))
  check('输入值 = abcde', /abcde/.test(valT), valT.slice(0, 300))
  check('逐字输入触发了多次 input 事件（不是 1 次）', /input 事件 5 次/.test(valT), valT.slice(0, 300))

  console.log('6) U11 browser_assert：组合条件 / 通过与失败')
  await tools.get('browser_open').execute({ url: `${fx.url}/s1` }, exec)
  const a1 = txt(await tools.get('browser_assert').execute({ url: '/s1', text: '这是第一段文字', selector: 'button#b1', visible: true }, exec))
  check('browser_assert 真：url/text/visible 全过', /^✓ 断言通过/.test(a1), a1.slice(0, 300))
  const a2 = txt(await tools.get('browser_assert').execute({ text: '不存在的句子' }, exec))
  check('browser_assert 假：text 不过（✗ 断言失败）', /^✗ 断言失败/.test(a2), a2.slice(0, 300))
  check('失败结果给出 期望/实际', /期望/.test(a2) && /实际/.test(a2), a2.slice(0, 300))
  const a3 = txt(await tools.get('browser_assert').execute({ selector: 'button#b1', value: 'x' }, exec))
  check('value 断言失败（按钮没有 value）', /^✗ 断言失败/.test(a3), a3.slice(0, 300))
  const a4 = txt(await tools.get('browser_assert').execute({ selector: 'button', count: 1 }, exec))
  check('count 断言通过（1 个 button）', /^✓ 断言通过/.test(a4), a4.slice(0, 300))
  const a5 = txt(await tools.get('browser_assert').execute({ url: 'http://127.0.0.1:*' }, exec))
  check('url 通配 * 匹配通过', /^✓ 断言通过/.test(a5), a5.slice(0, 300))

  await tools.get('browser_session').execute({ op: 'reset' }, exec)
  fx.stop()
  console.log(`\n${pass} passed, ${fail} failed`)
  setTimeout(() => process.exit(fail ? 1 : 0), 300)
}
main().catch((e) => { console.error(e); process.exit(1) })
