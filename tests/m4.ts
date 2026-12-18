/**
 * M4 加固项测试：
 *  - 确认闸门“记住决定”（confirm 的 remember=allow/deny、policy.remember、自动放行/自动拒绝）
 *  - confirmTimeoutMs 可配（1s 超时自动拒绝）
 *  - open 的 waitUntil: 'network'
 *  - 大列表折叠（/list 60 条链接、/big 100 条链接）
 *  - 内核崩溃恢复（杀 chrome → daemon 自动重启内核并清空会话）
 * 用法：bun run tests/m4.ts
 */
import { spawn, execSync } from 'node:child_process'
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
  const S = 'm4-' + Date.now().toString(36)
  const call = (m: string, p: any = {}, o: any = {}) => client.call(m, { sessionId: S, ...p }, o)
  const callErr = async (m: string, p: any = {}, o: any = {}) => { try { return await call(m, p, o) } catch (e: any) { return { code: e?.code, message: e?.message } } }
  const refsOf = (text: string) => Object.fromEntries([...text.matchAll(/@e(\d+) ([\w-]+) "([^"]*)"/g)].map((m) => [`${m[2]}|${m[3]}`, `@e${m[1]}`]))
  const waitPending = async (c: any, timeoutMs = 6000): Promise<any> => {
    for (let i = 0; i < timeoutMs / 100; i++) {
      await sleep(100)
      const pg = await c.call('policy.get', { sessionId: S })
      if (pg.pendingConfirms?.length) return pg.pendingConfirms[0]
    }
    return undefined
  }

  try {
    console.log('1) 记住决定：allow 后同规则自动放行')
    await call('session.ensure')
    const s1 = await call('page.open', { url: `${fx.url}/danger` })
    const r1 = refsOf(s1.text)
    check('danger 页 refs 齐全', !!r1['button|删除账户'] && !!r1['button|新增'], r1)
    // 第一次：挂起 → 另一连接 remember=allow 批准
    const { client: c2 } = await connect({ home: HOME, noSpawn: true })
    let p1 = call('page.act', { steps: [{ type: 'click', ref: r1['button|删除账户'] }] })
    const pend1 = await waitPending(c2)
    check('首次触发挂起', !!pend1 && String(pend1.rule).startsWith('text:'), pend1)
    const resp1 = await c2.call('confirm.respond', { sessionId: S, requestId: pend1.requestId, approve: true, remember: 'allow' })
    check('remember=allow 记录到策略', typeof resp1.remembered === 'string' && resp1.remembered.endsWith('=allow'), resp1)
    const res1 = await p1
    check('批准后执行成功', res1.ok === true && JSON.stringify(res1.diff ?? {}).includes('已删除'), { status: res1.status, diff: res1.diff })
    const pol1 = await call('policy.get')
    check('策略里 rememberedRules 有该规则', JSON.stringify(pol1.policy.rememberedRules).includes('allow'), pol1.policy.rememberedRules)
    // 第二次：同规则不再挂起，直接放行
    const snap2 = await call('session.snapshot', { detail: 'outline' })
    const delRef2 = refsOf(snap2.text)['button|删除账户']
    // 页面已被点过“已删除”，但按钮仍在（文本没变）。再点一次：应自动放行（不再 needs_confirmation）
    const res2 = await call('page.act', { steps: [{ type: 'click', ref: delRef2 }] })
    check('第二次同规则自动放行（无 needs_confirmation）', res2.ok === true && res2.status === 'ok', { status: res2.status, steps: res2.steps })
    check('无需另一连接回应即可完成', res2.steps.length === 1 && res2.steps[0].ok === true, res2.steps)

    console.log('2) 记住决定：deny 后同规则自动拒绝')
    // 用另一个新规则：先清掉 rememberedRules，然后用点「新增」不敏感不好验证。
    // 换个页面里“敏感文案”的规则：通过 extra_sensitive_text 让「新增」变敏感
    await call('policy.set', { policy: { extraSensitiveText: ['新增'], rememberedRules: {} } })
    // 触发：点「新增」→ 挂起 → 另一连接 remember=deny
    const snap3 = await call('session.snapshot', { detail: 'outline' })
    const addRef = refsOf(snap3.text)['button|新增']
    let p3 = call('page.act', { steps: [{ type: 'click', ref: addRef }] })
    const pend3 = await waitPending(c2)
    check('extra_sensitive_text 生效（「新增」挂起）', !!pend3 && String(pend3.rule).includes('新增'), pend3)
    const resp3 = await c2.call('confirm.respond', { sessionId: S, requestId: pend3.requestId, approve: false, remember: 'deny' })
    check('remember=deny 记录', typeof resp3.remembered === 'string' && resp3.remembered.endsWith('=deny'), resp3)
    await p3
    // 再点「新增」：应直接返回 needs_confirmation（不再挂起等回应），且 steps 为空
    const res4 = await call('page.act', { steps: [{ type: 'click', ref: addRef }] })
    check('deny 后同规则自动拒绝（立刻 needs_confirmation，不等）', res4.status === 'needs_confirmation' && res4.ok === false && res4.steps.length === 0 && res4.confirm?.remembered === 'deny', { status: res4.status, confirm: res4.confirm, steps: res4.steps })
    check('自动拒绝没有执行（页面没变「已新增」）', !JSON.stringify(res4.diff ?? {}).includes('已新增'), res4.diff)
    // policy.remember 清除规则 → 又能挂起
    const clr = await call('policy.remember', { rule: pend3.rule, decision: null })
    check('policy.remember 清除规则', !(pend3.rule in clr.rememberedRules), clr)
    await call('policy.set', { policy: { extraSensitiveText: [] } })

    console.log('3) confirmTimeoutMs 可配（1s 超时自动拒绝）')
    await call('policy.set', { policy: { rememberedRules: {}, confirmTimeoutMs: 1000, extraSensitiveText: [] } })
    const s5 = await call('page.open', { url: `${fx.url}/danger` })
    const r5 = refsOf(s5.text)
    const t0 = Date.now()
    const res5 = await call('page.act', { steps: [{ type: 'click', ref: r5['button|删除账户'] }] })
    const dt = Date.now() - t0
    check('1s 超时后返回 needs_confirmation', res5.status === 'needs_confirmation' && dt >= 800 && dt < 8000, { dt, status: res5.status })
    await call('policy.set', { policy: { confirmTimeoutMs: 60000 } })
    c2.close()

    console.log('4) 大列表折叠')
    const list = await call('page.open', { url: `${fx.url}/list` })
    check('list 页折叠 39 条链接（60 → 20 + 折叠行 + 最后一条）', list.folded === 39 && /折叠 39 条同类/.test(list.text), { folded: list.folded, text: list.text.split('\n').slice(20, 24) })
    check('折叠后仍保留最后一条 ref 可引用', /@e61 link "条目 59"/.test(list.text), list.text.includes('条目 59'))
    check('折叠后字节数很小（<2000）', list.bytes < 2000, list.bytes)
    // big 页 outline 档只有链接（段落不在 outline 里） → 连续链接也会折叠
    const big = await call('page.open', { url: `${fx.url}/big` })
    check('big 页 outline 档折叠连续链接（100 链接 + 标题）', big.folded === 79 && /折叠 79 条同类/.test(big.text), { folded: big.folded })
    // 回到 list；被折叠的 ref 仍可直接动作：@e40 是折叠掉的链接之一（前 20 个 → @e2..@e21，折叠的是 @e22..@e60）
    const listBack = await call('page.open', { url: `${fx.url}/list` })
    check('再开 list 仍折叠', listBack.folded === 39, listBack.folded)
    const listSnap = await call('session.snapshot', { detail: 'outline' })
    const hiddenRef = '@e40'
    check('快照文本里看不到 @e40（被折叠）', !listSnap.text.includes('@e40 '), listSnap.text.slice(0, 120))
    const actHidden = await call('page.act', { steps: [{ type: 'click', ref: hiddenRef }] })
    const wentToItem = JSON.stringify(actHidden.diff ?? {}).includes('/item?id=') || JSON.stringify(actHidden.diff ?? {}).includes('条目页') || /条目页/.test(actHidden.text ?? '')
    check('被折叠的 ref 仍可直接点击（refs 完整）', actHidden.ok === true && wentToItem, { ok: actHidden.ok, diff: actHidden.diff, steps: actHidden.steps })

    console.log('5) open waitUntil: network')
    const t1 = Date.now()
    const slow = await call('page.open', { url: `${fx.url}/slow`, waitUntil: 'network' })
    const dt2 = Date.now() - t1
    check('waitUntil network 等到首屏（无延迟请求时即完成）', typeof slow.tab === 'string' && slow.elementCount > 0, { dt: dt2 })
    // 触发延迟请求页：用 act settle network 已测过（M2）；这里用 open 到带延迟的 URL
    // /slow 页点按钮触发 fetch('/slow-api') 800ms；用 waitUntil network 打开含自动 fetch 的 /autoslow
    const auto = await call('page.open', { url: `${fx.url}/autoslow`, waitUntil: 'network' })
    const dt3 = Date.now() - t1
    check('open waitUntil network 等到了自动延迟请求的结果', /自动完成/.test(auto.text ?? '') || dt3 > 600, { dt: dt3, text: (auto.text ?? '').slice(0, 160) })

    console.log('6) 内核崩溃恢复')
    const before = await call('daemon.info')
    check('内核存活', before.kernelAlive === true, before)
    // 跨平台杀掉内核进程：Windows 上可能是 chrome.exe 或 chrome-headless-shell.exe（AIB_KERNEL_PREF=headless），
    // Linux/macOS 上可能是 chrome-headless-shell 或 chrome。逐个尝试，没装的进程名失败就跳过。
    // 注意别指望在 Linux 上用 taskkill（没有这个命令，会被 catch 吞掉，导致根本没有杀掉浏览器）。
    const killCmds = process.platform === 'win32'
      ? ['taskkill /F /IM chrome.exe', 'taskkill /F /IM chrome-headless-shell.exe']
      : ['pkill -f "[c]hrome-headless-shell"', 'pkill -f "[c]hrome"']
    for (const killCmd of killCmds) {
      try { execSync(killCmd, { stdio: 'ignore' }) } catch { /* 该进程名可能不存在，或浏览器已经退出 */ }
    }
    // 断开事件是异步到达的：Linux CI 上 1.8s 的固定等待可能不够，轮询到最多 6s。
    let mid: any
    for (let i = 0; i < 60; i++) {
      await sleep(100)
      mid = await call('daemon.info')
      if (mid.kernelAlive === false) break
    }
    if (mid.kernelAlive === false) {
      // 给 SessionManager 处理 disconnected 回调留一点时间（清会话 + restarts++）
      for (let i = 0; i < 30 && mid.kernelRestarts <= before.kernelRestarts; i++) {
        await sleep(100)
        mid = await call('daemon.info')
      }
    }
    check('杀掉 chrome 后 daemon 报告 kernelAlive=false', mid.kernelAlive === false, mid)
    check('kernelRestarts 增加', mid.kernelRestarts > before.kernelRestarts, { before: before.kernelRestarts, mid: mid.kernelRestarts })
    check('失效会话被清空', mid.sessions === 0, mid.sessions)
    // 下一次调用自动重启内核 + 重建会话
    const re = await call('page.open', { url: `${fx.url}/s1` })
    check('再次 open 自动重启内核并成功', re.title === '夹具：简单页' && re.tab === 't1', re.title)
    const after = await call('daemon.info')
    check('内核恢复存活', after.kernelAlive === true && after.kernelRestarts === mid.kernelRestarts, { alive: after.kernelAlive, restarts: after.kernelRestarts })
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
