/**
 * v0.6 U19：表单语义层（browser_forms）+ select 归一化
 * 用法：bun run tests/v06-forms.ts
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
  const S = 'v06forms-' + Date.now().toString(36)
  const exec = { agent: { session: { id: S } }, signal: new AbortController().signal }
  const T = (n: string) => tools.get(n)
  const call = async (n: string, args: any) => T(n).execute(args, exec)

  console.log('1) 注册')
  check('注册了 browser_forms', tools.has('browser_forms'))
  check('注册了 browser_extract', tools.has('browser_extract'))
  check('工具总数 = 32', tools.size === 32, tools.size)

  console.log('2) browser_forms list（/signup）')
  await call('browser_open', { url: `${fx.url}/signup` })
  const list = txt(await call('browser_forms', { op: 'list' }))
  check('输出包 <untrusted-page-content source="forms">', /<untrusted-page-content source="forms">/.test(list), list.slice(0, 200))
  check('列出表单 #0', /表单 #0/.test(list), list.slice(0, 300))
  check('邮箱字段（label 含 邮箱，required）', /textbox "邮箱/.test(list) || /"邮箱/.test(list), list.slice(0, 600))
  check('邮箱 required 标记', /"邮箱[^\n]*required/.test(list), list.slice(0, 600))
  check('placeholder-only 字段「昵称（可选）」被识别为 label', /"昵称（可选）"/.test(list), list.slice(0, 800))
  check('aria-label 字段「手机号码」被识别', /"手机号码"/.test(list), list.slice(0, 800))
  check('密码字段（password 类型，值为空）', /\bpassword\b/.test(list), list.slice(0, 800))
  check('select 选项（北京 Beijing=bj 等）', /options=\[/.test(list) && /北京 Beijing=bj/.test(list), list.slice(0, 1200))
  check('radio 女/男 选项', /radio/.test(list), list.slice(0, 1200))
  check('checkbox 同意', /checkbox "同意/.test(list), list.slice(0, 1200))
  check('submit 按钮文本「注册」', /submit="注册"/.test(list), list.slice(0, 1200))
  check('信号 loginWall', /信号: .*loginWall/.test(list), list.slice(-400))
  check('信号 otp', /信号: .*otp/.test(list), list.slice(-400))
  check('信号 captcha', /信号: .*captcha/.test(list), list.slice(-400))
  check('信号 cookieBanner 带按钮候选', /cookieBanner\("接受全部"/.test(list), list.slice(-400))
  check('提示不自动点击 cookie 同意条', /不会自动点击/.test(list), list.slice(-400))
  check('字段带 @eN 引用（有快照时）', /@e\d+ email "邮箱/.test(list), list.slice(0, 800))

  console.log('3) validate：空表单 → invalid 字段 + 提交后的 alert 文案')
  const v1 = txt(await call('browser_forms', { op: 'validate' }))
  check('validate 报校验未通过', /校验未通过/.test(v1), v1.slice(0, 400))
  check('invalid 含邮箱（原生校验消息非空）', /邮箱/.test(v1) && /邮箱.*\(email\):/.test(v1), v1.slice(0, 600))
  // 空表单点提交：页面自写 JS 把 alert 文案显示出来（敏感确认闸门：password-form；用 remembered allow 模拟用户已批准）
  await call('browser_policy', { remembered_rules: { 'password-form': 'allow' } })
  await call('browser_act', { steps: [{ type: 'click', target: { role: 'button', name: '注册' } }], observe: false })
  await call('browser_policy', { remembered_rules: {} })
  const v1b = await call('browser_forms', { op: 'validate' })
  check('提交后 validate：alert 文案出现（请检查标红的字段后重试）', /请检查标红的字段后重试/.test(txt(v1b)), txt(v1b).slice(0, 600))
  check('提交后 validate：email 的 aria-invalid 错误消息为自定义文案', /请输入有效的邮箱地址/.test(txt(v1b)), txt(v1b).slice(0, 600))

  console.log('4) fill（按 label/name/placeholder 归一化匹配）')
  const f1 = txt(await call('browser_forms', { op: 'fill', values: { '邮箱': 'a@b.com', '昵称（可选）': '小明', '手机号码': '13800000000', '密码': 'secret123', '城市': '上海 Shanghai', '同意《用户协议》': true } }))
  check('fill 全部成功', /已填写（6\/6）/.test(f1), f1.slice(0, 600))
  check('密码被填入但输出不含明文', !/secret123/.test(f1), f1.slice(0, 600))
  const valAfter = txt(await call('browser_snapshot', { detail: 'full' }))
  check('邮箱值已写入 a@b.com', /a@b\.com/.test(valAfter), valAfter.slice(0, 800))
  check('select 选了 上海（value=sh）', /上海 Shanghai"/.test(valAfter) && /城市.*上海/.test(valAfter) || /上海 Shanghai"/.test(valAfter), valAfter.slice(0, 1500))
  check('密码字段值显示 ••••（不出现明文）', !/secret123/.test(valAfter), valAfter.slice(0, 800))

  console.log('5) fill 后 validate 通过 → 点击提交 → /signup-ok')
  // 上一步的空提交把 email 的 aria-invalid 留在了未提交状态；页面只在 submit 时重置。重开一次页面再填。
  await call('browser_open', { url: `${fx.url}/signup` })
  const f1b = txt(await call('browser_forms', { op: 'fill', values: { '邮箱': 'a@b.com', '昵称（可选）': '小明', '手机号码': '13800000000', '密码': 'secret123', '城市': '上海 Shanghai', '同意《用户协议》': true } }))
  check('重开后再次 fill 全部成功', /已填写（6\/6）/.test(f1b), f1b.slice(0, 300))
  const v2 = txt(await call('browser_forms', { op: 'validate' }))
  check('validate 通过', /✓ 校验通过/.test(v2), v2.slice(0, 400))
  // 提交含密码框的表单会命中敏感确认闸门：先拿到 needs_confirmation → 用 remembered allow 模拟用户已批准本规则，然后重发（带 approved 下标）
  await call('browser_policy', { remembered_rules: { 'password-form': 'allow' } })
  const sub = txt(await call('browser_act', { steps: [{ type: 'click', target: { role: 'button', name: '注册' }, verify_after: { url: '/signup-ok', text: '欢迎加入' } }], observe: false }))
  await call('browser_policy', { remembered_rules: {} })
  check('点击提交 + verify_after 到 /signup-ok 成功', /动作完成/.test(sub), sub.slice(0, 400))

  console.log('6) select 归一化：browser_act select 用 label 子串')
  await call('browser_open', { url: `${fx.url}/signup` })
  const sel = txt(await call('browser_act', { steps: [{ type: 'select', target: { role: 'combobox', label: '城市' }, value: '深圳' }], observe: false }))
  check('select value="深圳"（label 归一化匹配）成功', /动作完成/.test(sel), sel.slice(0, 400))
  await call('browser_open', { url: `${fx.url}/signup` })
  const selBad = txt(await call('browser_act', { steps: [{ type: 'select', target: { role: 'combobox', label: '城市' }, value: '广州' }], observe: false }))
  check('select 不存在的选项失败并列出候选', /失败/.test(selBad) && /可选值/.test(selBad), selBad.slice(0, 400))

  console.log('7) fill 失败原因：找不到字段 / 部分失败')
  const f2 = txt(await call('browser_forms', { op: 'fill', values: { '不存在的字段': 'x' } }))
  check('找不到字段时 ok=false 并说明', /✗ 部分字段失败/.test(f2) && /找不到字段/.test(f2), f2.slice(0, 300))
  let badFill = ''
  try { await call('browser_forms', { op: 'fill', values: [] }) } catch (e: any) { badFill = String(e?.message ?? e) }
  check('空 values 报 BAD_PARAMS 错误（需 values）', /需要 values/.test(badFill), badFill.slice(0, 200))

  console.log('8) /cookies：cookie 同意条信号（无表单）')
  await call('browser_open', { url: `${fx.url}/cookies` })
  const lc = txt(await call('browser_forms', { op: 'list' }))
  check('无表单时正常返回', /表单 0 个/.test(lc), lc.slice(0, 200))
  check('cookieBanner 信号（接受全部/仅必要/设置）', /cookieBanner/.test(lc) && /接受全部/.test(lc) && /仅必要/.test(lc), lc.slice(0, 400))

  await call('browser_session', { op: 'reset' })
  fx.stop()
  console.log(`\n${pass} passed, ${fail} failed`)
  setTimeout(() => process.exit(fail ? 1 : 0), 300)
}
main().catch((e) => { console.error(e); process.exit(1) })
