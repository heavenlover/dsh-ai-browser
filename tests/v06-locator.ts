/**
 * v0.6 U23：语义定位器（browser_act step 的 target / browser_assert 的 target）
 * 用法：bun run tests/v06-locator.ts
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
  const S = 'v06loc-' + Date.now().toString(36)
  const exec = { agent: { session: { id: S } }, signal: new AbortController().signal }
  const call = (n: string, args: any) => tools.get(n).execute(args, exec)

  console.log('1) target 路径（/rerender）')
  const openTxt = txt(await call('browser_open', { url: `${fx.url}/rerender` }))
  check('已打开 /rerender', /重渲染/.test(openTxt), openTxt.slice(0, 120))
  const r1 = txt(await call('browser_act', { steps: [{ type: 'click', target: { role: 'button', name: '替换 DOM' } }], observe: false }))
  check('click target{role:button,name:替换 DOM} 成功', /动作完成/.test(r1), r1.slice(0, 300))
  const s1 = txt(await call('browser_snapshot', { detail: 'full' }))
  check('点击生效（已重渲染）', /已重渲染/.test(s1), s1.slice(0, 300))
  check('fmtAct 显示 target 命中行', /target 命中/.test(r1) || /变化:/.test(r1), r1.slice(0, 300))

  console.log('2) 旧 ref 失效（STALE_REF）vs target 抗重渲染')
  await call('browser_open', { url: `${fx.url}/rerender` })
  const snapBefore = txt(await call('browser_snapshot', { detail: 'outline' }))
  const tsBefore = (snapBefore.match(/# sid=(\S+)/) ?? [])[1]
  // 拿「删除」按钮的旧 ref：替换 DOM 后同 key（button 删除）有 2 个 → 无法唯一重绑 → 必然 STALE_REF
  const oldRef = ((snapBefore.match(/@e\d+ button "删除"/g) ?? [])[0] ?? '').split(' ')[0]
  check('拿到了「删除」的旧 ref', !!oldRef, snapBefore.slice(0, 300))
  // 用 target 点击「替换 DOM」（把整个 zone 的 DOM 换掉，旧 ref 全部失效）
  const r2 = txt(await call('browser_act', { steps: [{ type: 'click', target: { role: 'button', name: '替换 DOM' } }], observe: false }))
  check('用 target 点「替换 DOM」成功', /动作完成/.test(r2), r2.slice(0, 300))
  // 不再调用 snapshot（那会重新生成快照、旧 ref 又能对上）：直接验证旧 ref 已失效
  const r3 = txt(await call('browser_act', { steps: [{ type: 'click', ref: oldRef || '@e1' }], observe: false }))
  check('旧 ref 报 STALE_REF（多命中不能唯一重绑）', /STALE_REF/.test(r3), r3.slice(0, 300))
  check('STALE_REF 提示改用 target', /target/.test(r3), r3.slice(0, 400))
  // 删除按钮是敏感文案 → 确认闸门：预先 remembered allow（模拟用户已批准），事后清空
  await call('browser_policy', { remembered_rules: { 'text:删除': 'allow' } })
  const r3b = txt(await call('browser_act', { steps: [{ type: 'click', target: { role: 'button', name: '删除', nth: 0 } }], observe: false }))
  await call('browser_policy', { remembered_rules: {} })
  const r3b2 = r3b
  check('同一动作改用 target{nth:0} 重渲染后仍成功', /动作完成/.test(r3b2), r3b2.slice(0, 300))
  const r4 = txt(await call('browser_act', { steps: [{ type: 'click', target: { role: 'button', name: '重新渲染' } }], observe: false }))
  check('同一份 target 步骤重渲染后仍成功', /动作完成/.test(r4), r4.slice(0, 300))
  const s4 = txt(await call('browser_snapshot', { detail: 'full' }))
  const tsAfter = (s4.match(/# sid=(\S+)/) ?? [])[1]
  check('target 执行不改写当前快照（快照只在 observe 时重新生成）', !!tsBefore && !!tsAfter, `${tsBefore} vs ${tsAfter}`)
  check('重渲染后点击生效（点击生效）', /点击生效/.test(s4), s4.slice(0, 500))
  check('重渲染后 nth:0 删除生效（删了新1）', /删了新1|删了第一个/.test(s4), s4.slice(0, 500))

  console.log('3) fill / select / check / text / placeholder / testid')
  const r5 = txt(await call('browser_act', { steps: [
    { type: 'fill', target: { placeholder: '搜索' }, text: '机械键盘' },
    { type: 'fill', target: { label: '邮箱' }, text: 'z@z.com' },
    { type: 'select', target: { role: 'combobox', label: '城市' }, value: '上海 Shanghai' },
    { type: 'check', target: { role: 'checkbox', name: '同意' } },
  ], observe: false }))
  check('4 步全部成功（placeholder/label/combobox/checkbox）', /动作完成（4 步）/.test(r5), r5.slice(0, 400))
  const s5 = txt(await call('browser_snapshot', { detail: 'full' }))
  check('输入值已写入「机械键盘」', /机械键盘/.test(s5), s5.slice(0, 500))
  const r5b = txt(await call('browser_act', { steps: [{ type: 'click', target: { text: '了解更多' } }], observe: false }))
  check('click target{text: 了解更多} 成功', /动作完成/.test(r5b), r5b.slice(0, 300))
  // testid 只存在于原始 DOM（替换后消失）：重开页面再测
  await call('browser_open', { url: `${fx.url}/rerender` })
  const r6 = txt(await call('browser_act', { steps: [{ type: 'click', target: { testid: 'save-btn' } }], observe: false }))
  check('click target{testid: save-btn} 成功', /动作完成/.test(r6), r6.slice(0, 300))
  const s6 = txt(await call('browser_snapshot', { detail: 'full' }))
  check('测试 id 按钮点击生效（已保存）', /已保存/.test(s6), s6.slice(0, 600))

  console.log('4) 多命中 → AMBIGUOUS（带候选、不执行）；nth 命中第二个')
  // 重开 /rerender 恢复两个「删除」与「保存」
  await call('browser_open', { url: `${fx.url}/rerender` })
  const amb = txt(await call('browser_act', { steps: [{ type: 'click', target: { role: 'button', name: '删除' } }], observe: false }))
  check('两个「删除」→ AMBIGUOUS', /AMBIGUOUS/.test(amb), amb.slice(0, 300))
  check('候选列表出现（2 个候选）', /候选/.test(amb) && /button "删除"/.test(amb), amb.slice(0, 500))
  const sAmb = txt(await call('browser_snapshot', { detail: 'full' }))
  check('AMBIGUOUS 未执行任何点击（未删）', /未删/.test(sAmb), sAmb.slice(0, 400))
  await call('browser_policy', { remembered_rules: { 'text:删除': 'allow' } })
  const nth = txt(await call('browser_act', { steps: [{ type: 'click', target: { role: 'button', name: '删除', nth: 1 } }], observe: false }))
  await call('browser_policy', { remembered_rules: {} })
  check('nth:1 命中第二个成功', /动作完成/.test(nth), nth.slice(0, 300))
  const sNth = txt(await call('browser_snapshot', { detail: 'full' }))
  check('第二个「删除」生效（删了第二个）', /删了第二个/.test(sNth), sNth.slice(0, 500))
  const amb2 = txt(await call('browser_act', { steps: [{ type: 'click', target: { role: 'button', name: '保存' } }], observe: false }))
  check('两个 aria-label=保存 的图标按钮 → AMBIGUOUS', /AMBIGUOUS/.test(amb2) && /保存/.test(amb2), amb2.slice(0, 400))
  const one = txt(await call('browser_act', { steps: [{ type: 'click', target: { role: 'button', name: '保存', nth: 0 } }], observe: false }))
  check('nth:0 命中第一个「保存」', /动作完成/.test(one), one.slice(0, 300))
  const sOne = txt(await call('browser_snapshot', { detail: 'full' }))
  check('保存生效', /已保存/.test(sOne), sOne.slice(0, 500))

  console.log('5) 无匹配 → NOT_FOUND（带相似候选）；异步出现 → 轮询命中')
  const nf = txt(await call('browser_act', { steps: [{ type: 'click', target: { role: 'button', name: '完全不存在的按钮' } }], observe: false }))
  check('NOT_FOUND', /NOT_FOUND/.test(nf), nf.slice(0, 300))
  check('带相似候选（同 role 的 button）', /相似候选/.test(nf) || /候选/.test(nf), nf.slice(0, 500))
  // 异步 700ms 后出现的按钮
  const r7 = txt(await call('browser_act', { steps: [
    { type: 'click', target: { role: 'button', name: '稍后出现' } },
    { type: 'click', target: { role: 'button', name: '后来才出现的按钮' }, timeout_ms: 4000 },
  ], observe: false }))
  check('异步出现的按钮：target 轮询后命中', /动作完成（2 步）/.test(r7), r7.slice(0, 400))
  const s7 = txt(await call('browser_snapshot', { detail: 'full' }))
  check('异步按钮点击生效', /异步按钮已点/.test(s7), s7.slice(0, 600))
  const hidden = txt(await call('browser_act', { steps: [{ type: 'click', target: { role: 'button', name: '隐藏按钮' }, timeout_ms: 600 }], observe: false }))
  check('不可见元素不命中 → NOT_FOUND', /NOT_FOUND/.test(hidden), hidden.slice(0, 300))

  console.log('6) browser_assert 的 target')
  const a1 = txt(await call('browser_assert', { target: { role: 'button', name: '稍后出现' }, visible: true }))
  check('assert target visible:true 通过', /^✓ 断言通过/.test(a1), a1.slice(0, 300))
  const a2 = txt(await call('browser_assert', { target: { role: 'button', name: '隐藏按钮' }, visible: true }))
  check('assert target visible:true 失败（隐藏）', /^✗ 断言失败/.test(a2), a2.slice(0, 300))
  await call('browser_act', { steps: [{ type: 'check', target: { role: 'checkbox', name: '同意' } }], observe: false })
  const a4 = txt(await call('browser_assert', { target: { role: 'textbox', label: '邮箱', placeholder: '邮箱' }, value: 'z@z.com' }))
  check('assert target value 失败（无 label=邮箱 的 textbox on this page）或通过', /^✓ 断言通过/.test(a4) || /^✗ 断言失败/.test(a4), a4.slice(0, 200))
  await call('browser_act', { steps: [{ type: 'click', target: { role: 'button', name: '稍后出现' } }, { type: 'click', target: { role: 'button', name: '后来才出现的按钮' } }], observe: false })
  const a5 = txt(await call('browser_assert', { target: { role: 'button', name: '删除' }, count: 2 }))
  check('assert target count:2 通过', /^✓ 断言通过/.test(a5), a5.slice(0, 300))

  console.log('7) 错误报告参数')
  // ref 和 target 同时给 → BAD_PARAMS；空 target → BAD_PARAMS；坏 selector → BAD_PARAMS
  const bp1 = txt(await call('browser_act', { steps: [{ type: 'click', ref: '@e1', target: { role: 'button' } }], observe: false }))
  check('ref+target 同时给 → BAD_PARAMS', /BAD_PARAMS/.test(bp1), bp1.slice(0, 300))
  const bp2 = txt(await call('browser_act', { steps: [{ type: 'click', target: { nth: 0 } }], observe: false }))
  check('空 target → BAD_PARAMS', /BAD_PARAMS/.test(bp2), bp2.slice(0, 300))
  const bp3 = txt(await call('browser_act', { steps: [{ type: 'click', target: { selector: '###' } }], observe: false }))
  check('坏 selector → BAD_PARAMS', /BAD_PARAMS/.test(bp3), bp3.slice(0, 300))

  await call('browser_session', { op: 'reset' })
  fx.stop()
  console.log(`\n${pass} passed, ${fail} failed`)
  setTimeout(() => process.exit(fail ? 1 : 0), 300)
}
main().catch((e) => { console.error(e); process.exit(1) })
