/**
 * 优化项测试（M4+）：
 *  - eval 确认闸门（page.eval/phide 挂起，批准后同一次调用继续；remember allow/deny；browser_eval 插件提示）
 *  - within 精确子树（owner 链）：只返回该元素真实后代
 *  - contenteditable 的 fill
 *  - 状态头包含焦点元素
 * 用法：bun run tests/m5.ts
 */
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { connect, ensureDaemon } from '@dsh-ai-browser/client'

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
  const { client } = await connect({ home: HOME })
  const S = 'm5-' + Date.now().toString(36)
  const call = (m: string, p: any = {}, o: any = {}) => client.call(m, { sessionId: S, ...p }, o)
  const refsOf = (text: string) => Object.fromEntries([...text.matchAll(/@e(\d+) ([\w-]+) "([^"]*)"/g)].map((m) => [`${m[2]}|${m[3]}`, `@e${m[1]}`]))
  const waitPending = async (c: any, rule?: string, timeoutMs = 6000): Promise<any> => {
    for (let i = 0; i < timeoutMs / 100; i++) {
      await sleep(100)
      const pg = await c.call('policy.get', { sessionId: S })
      const hit = pg.pendingConfirms?.find((x: any) => !rule || x.rule === rule)
      if (hit) return hit
    }
    return undefined
  }

  try {
    console.log('1) eval 确认闸门：首次挂起 → 另一连接批准 → 同一次调用继续')
    await call('session.ensure')
    await call('page.open', { url: `${fx.url}/s1` })
    const { client: c2 } = await connect({ home: HOME, noSpawn: true })
    const p1 = call('page.eval', { code: `1 + 2` })
    const pend1 = await waitPending(c2, 'eval')
    check('eval 挂起且 rule=eval', !!pend1 && pend1.rule === 'eval' && String(pend1.summary).includes('在页面执行 JS'), pend1)
    const r1 = await c2.call('confirm.respond', { sessionId: S, requestId: pend1.requestId, approve: true })
    check('批准成功', r1.ok === true, r1)
    const v1 = await p1
    check('批准后同一次 eval 继续并返回值', v1.value === 3, v1)

    console.log('2) eval 拒绝 → 不执行')
    const p2 = call('page.eval', { code: `window.__x = 42; 'set'` })
    const pend2 = await waitPending(c2, 'eval')
    check('第二次 eval 仍挂起', !!pend2, pend2)
    await c2.call('confirm.respond', { sessionId: S, requestId: pend2.requestId, approve: false })
    const v2 = await p2
    check('拒绝后返回 needs_confirmation', v2.status === 'needs_confirmation' && v2.confirm?.rule === 'eval', v2)
    // 验证代码没执行
    const pCheck = call('page.eval', { code: `typeof window.__x` })
    const pend3 = await waitPending(c2, 'eval')
    await c2.call('confirm.respond', { sessionId: S, requestId: pend3.requestId, approve: true, remember: 'allow' })
    const v3 = await pCheck
    check('拒绝后代码未执行（window.__x 未定义）', v3.value === 'undefined', v3)
    check('remember=allow 记录到策略', (await call('policy.get')).policy.rememberedRules?.eval === 'allow', (await call('policy.get')).policy.rememberedRules)

    console.log('3) remember allow：eval 不再挂起（直接返回）')
    const v4 = await call('page.eval', { code: `window.__x = 7; window.__x` })
    check('记住后 eval 直接执行（无挂起）', v4.value === 7, v4)

    console.log('4) remember deny：eval 直接返回 needs_confirmation（remembered=deny）')
    await call('policy.remember', { rule: 'eval', decision: 'deny' })
    const t0 = Date.now()
    const v5 = await call('page.eval', { code: `1+1` })
    const dt = Date.now() - t0
    check('deny 后立刻返回 needs_confirmation 且 remembered=deny', v5.status === 'needs_confirmation' && v5.confirm?.remembered === 'deny' && dt < 2000, { dt, v5 })
    await call('policy.remember', { rule: 'eval', decision: null })
    c2.close()

    console.log('5) within 精确子树（owner 链）')
    const fr = await call('page.open', { url: `${fx.url}/frame` })
    // 打开 /list 页：标题 + 60 个链接（会被折叠）+ 按钮。within 某个 li 的链接应只包含它（没有子元素）→ 只有它自己
    const list = await call('page.open', { url: `${fx.url}/list` })
    const linkRef = list.text.match(/@e\d+ link "条目 5"/)?.[0].split(' ')[0]
    const w1 = await call('session.snapshot', { detail: 'outline', within: linkRef })
    check('within 一个叶子链接 → 只有它自己', w1.elementCount === 1 && /条目 5/.test(w1.text), { n: w1.elementCount, text: w1.text })
    // within 一个容器：找 list 页里可用的容器（form 类没有；用 /s1 的页面？）→ 用 shadow 页的组件容器
    const shp = await call('page.open', { url: `${fx.url}/shadow` })
    // shadow 页里 shadowRoot 有 h2 + button；容器本身不在模型里（custom element 无 role）。用 /frame 的 iframe 上页：iframe 是元素，within iframe 应不含其内容（跨 frame）
    // 用 /spa 页的 #list 无 role（不在模型）。改用一个带 aria landmark 的页面：/s1 的 h1 后是段落
    const s1 = await call('page.open', { url: `${fx.url}/s1` })
    const h1Ref = s1.text.match(/@e\d+ heading1 "简单页面"/)?.[0].split(' ')[0]
    const w2 = await call('session.snapshot', { detail: 'outline', within: h1Ref })
    check('within 叶子标题 → 只有它自己', w2.elementCount === 1 && /简单页面/.test(w2.text), { n: w2.elementCount, text: w2.text })
    // 容器：/form 的 form 元素（role=form）within 应含其全部子孙（用户名/密码/记住我/颜色/提交）
    const form = await call('page.open', { url: `${fx.url}/form` })
    const formRef = form.text.match(/@e\d+ form /)?.[0].split(' ')[0]
    const w3 = await call('session.snapshot', { detail: 'outline', within: formRef })
    check('within form 容器 → 含其子孙（用户名/密码/记住我/颜色/提交）', /用户名/.test(w3.text) && /记住我/.test(w3.text) && /提交/.test(w3.text) && /密码/.test(w3.text), { n: w3.elementCount, text: w3.text.slice(0, 300) })
    check('within form 不含表单外的标题「登录」', !/heading1 "登录"/.test(w3.text), w3.text.slice(0, 120))

    console.log('6) contenteditable fill')
    const ed = await call('page.open', { url: `${fx.url}/editable` })
    check('editable 页有 contenteditable 元素', ed.elementCount > 0 && /输入…|可编辑/.test(ed.text), ed.text.slice(0, 200))
    const edRef = ed.text.match(/@e\d+ (textbox|generic|text) /)?.[0].split(' ')[0]
    check('找到可编辑元素 ref', !!edRef, ed.text.slice(0, 200))
    const fillEd = await call('page.act', { steps: [{ type: 'fill', ref: edRef, text: '你好 AI' }] })
    check('fill contenteditable 成功', fillEd.ok === true, fillEd.steps)
    const afterEd = await call('session.snapshot', { detail: 'full' })
    check('contenteditable 内容已更新', /你好 AI/.test(afterEd.text), afterEd.text.slice(0, 300))

    console.log('7) 状态头含焦点元素')
    const s7 = await call('page.open', { url: `${fx.url}/form` })
    const refs7 = refsOf(s7.text)
    await call('page.act', { steps: [{ type: 'fill', ref: refs7['textbox|用户名'], text: 'test' }], observe: false })
    const s7b = await call('session.snapshot', { detail: 'outline' })
    check('状态头包含「焦点」', /焦点 (input|textarea)/.test(s7b.status), s7b.status)
    check('状态头包含「视口」「滚动」', /视口/.test(s7b.status) && /滚动/.test(s7b.status), s7b.status)
  } catch (e: any) {
    fail++
    console.log('  ✗ 未捕获异常：', e?.code, e?.message?.slice(0, 300))
  } finally {
    await call('session.close').catch(() => {})
    client.close()
    fx.stop()
  }
  console.log(`\n${pass} passed, ${fail} failed`)
  process.exit(fail ? 1 : 0)
}

main().catch((e) => { console.error(e); process.exit(1) })
