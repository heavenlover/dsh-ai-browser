/**
 * M2 专项测试：策略（域名白名单/黑名单）、敏感动作确认闸门与 confirm 回应、标注截图、network 空闲。
 * 用法：bun run tests/m2.ts
 */
import { spawn } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { connect, ensureDaemon } from '@dsh-ai-browser/client'

const ROOT = join(import.meta.dir, '..')
const HOME = join(ROOT, '.data')
let pass = 0
let fail = 0
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) { pass++; console.log(`  ✓ ${name}`) } else { fail++; console.log(`  ✗ ${name}${detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 400) : ''}`) }
}

function startFixture(): Promise<{ url: string; port: number; stop: () => void }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['run', join(ROOT, 'tests/fixtures/server.ts')], { stdio: ['ignore', 'pipe', 'inherit'] })
    let buf = ''
    child.stdout.on('data', (d) => {
      buf += String(d)
      const line = buf.split('\n').find((l) => l.startsWith('{'))
      if (line) { const j = JSON.parse(line); resolve({ url: j.url, port: j.port, stop: () => child.kill() }) }
    })
    child.on('exit', (c) => reject(new Error(`fixture exited ${c}`)))
  })
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function main() {
  const fx = await startFixture()
  await ensureDaemon({ home: HOME })
  const { client } = await connect({ home: HOME })
  const S = 'm2-' + Date.now().toString(36)
  const call = (m: string, p: any = {}, o: any = {}) => client.call(m, { sessionId: S, ...p }, o)
  const callErr = async (m: string, p: any = {}, o: any = {}) => { try { return await call(m, p, o) } catch (e: any) { return { code: e?.code, message: e?.message } } }
  const refsOf = (text: string) => Object.fromEntries([...text.matchAll(/@e(\d+) ([\w-]+) "([^"]*)"/g)].map((m) => [`${m[2]}|${m[3]}`, `@e${m[1]}`]))

  try {
    console.log('1) 域名白名单 / 黑名单')
    await call('session.ensure')
    const pol0 = await call('policy.get')
    check('默认策略：无白名单/黑名单、确认闸门开', pol0.policy && pol0.policy.allowDomains.length === 0 && pol0.policy.confirmSensitive === true, pol0.policy)
    // 白名单只允许 127.0.0.1
    await call('policy.set', { policy: { allowDomains: ['127.0.0.1'] } })
    const okOpen = await call('page.open', { url: `${fx.url}/s1` })
    check('白名单内允许打开', typeof okOpen.tab === 'string' && okOpen.tab === 't1', okOpen.tab)
    const blocked = await callErr('page.open', { url: 'https://example.com/' })
    check('白名单外拒绝 BLOCKED_BY_POLICY', blocked.code === 'BLOCKED_BY_POLICY' && String(blocked.message).includes('白名单'), blocked)
    // 黑名单：拒绝 127.0.0.1 即使白名单有
    await call('policy.set', { policy: { denyDomains: ['127.0.0.1'] } })
    const denied = await callErr('page.open', { url: `${fx.url}/s2` })
    check('黑名单拒绝 BLOCKED_BY_POLICY', denied.code === 'BLOCKED_BY_POLICY' && String(denied.message).includes('拒绝'), denied)
    // 清空恢复
    await call('policy.set', { policy: { allowDomains: [], denyDomains: [] } })
    const reopened = await call('page.open', { url: `${fx.url}/s1` })
    check('清空策略后恢复可访问', reopened.tab === 't1', reopened)

    console.log('2) 敏感动作确认闸门：文本规则 → needs_confirmation → confirm 批准')
    const s2 = await call('page.open', { url: `${fx.url}/danger` })
    const r2 = refsOf(s2.text)
    // 先做一个不敏感的动作（应该直接成功）
    const safe = await call('page.act', { steps: [{ type: 'click', ref: r2['button|新增'] }] })
    check('非敏感动作不需要确认', safe.ok === true && safe.status === 'ok', safe.steps)
    // 另开一个连接模拟「客户端面板 / 用户命令」：它负责查看待确认与回应
    const { client: client2 } = await connect({ home: HOME, noSpawn: true })
    const waitPending = async (): Promise<any> => {
      for (let i = 0; i < 60; i++) {
        await sleep(100)
        const pg = await client2.call('policy.get', { sessionId: S })
        if (pg.pendingConfirms?.length) return pg.pendingConfirms[0]
      }
      return undefined
    }

    // 2a) 点击「删除账户」→ 挂起 → 另一连接看到 → 拒绝
    const p1 = call('page.act', { steps: [{ type: 'click', ref: r2['button|删除账户'] }] })
    const pend1 = await waitPending()
    check('敏感点击挂起并在另一连接可见', !!pend1 && String(pend1.rule).startsWith('text:') && pend1.summary.includes('删除账户'), pend1)
    const deny1 = await client2.call('confirm.respond', { sessionId: S, requestId: pend1.requestId, approve: false })
    check('confirm.respond 拒绝生效', deny1.ok === true && deny1.found === true, deny1)
    const needP = await p1
    check('拒绝后 act 返回 needs_confirmation', needP.status === 'needs_confirmation' && needP.confirm.requestId === pend1.requestId && needP.ok === false && needP.steps.length === 0, { status: needP.status, confirm: needP.confirm, steps: needP.steps })
    const snapAfterDeny = await call('session.snapshot', { detail: 'full' })
    check('被拒绝后页面未变化（没有「已删除」）', !snapAfterDeny.text.includes('已删除'), snapAfterDeny.text.slice(0, 200))

    console.log('3) 批准路径（act 挂起中，由另一连接 confirm）')
    const p2 = call('page.act', { steps: [{ type: 'click', ref: r2['button|删除账户'] }] })
    const pend2 = await waitPending()
    check('再次触发得到新 request_id', !!pend2 && pend2.requestId !== pend1.requestId, pend2)
    const okResp = await client2.call('confirm.respond', { sessionId: S, requestId: pend2.requestId, approve: true })
    check('另一连接批准成功', okResp.ok === true && okResp.found === true, okResp)
    const actRes = await p2
    check('批准后同一次 act 继续执行并成功', actRes.ok === true && actRes.status === 'ok', { status: actRes.status, diff: actRes.diff })
    check('执行后出现「已删除」', JSON.stringify(actRes.diff ?? {}).includes('已删除') || /已删除/.test(actRes.text ?? ''), actRes.diff)

    console.log('4) 密码表单提交需确认；取消后表单未提交')
    const s4 = await call('page.open', { url: `${fx.url}/form` })
    const r4 = refsOf(s4.text)
    const { client: client3 } = await connect({ home: HOME, noSpawn: true })
    const waitPending3 = async () => { for (let i = 0; i < 60; i++) { await sleep(100); const pg = await client3.call('policy.get', { sessionId: S }); if (pg.pendingConfirms?.length) return pg.pendingConfirms[0] } }
    const pwAct = call('page.act', {
      steps: [
        { type: 'fill', ref: r4['textbox|用户名'], text: 'bob' },
        { type: 'fill', ref: r4['textbox|密码'], text: 'pw123' },
        { type: 'click', ref: r4['button|提交'] },
      ],
    })
    const pendPw = await waitPending3()
    check('提交密码表单 → 挂起且 rule=password-form', !!pendPw && pendPw.rule === 'password-form', pendPw)
    await client3.call('confirm.respond', { sessionId: S, requestId: pendPw.requestId, approve: false })
    const needPw = await pwAct
    check('拒绝后返回 needs_confirmation', needPw.status === 'needs_confirmation', needPw.status)
    check('前两步 fill 已执行，第 3 步未执行', needPw.steps.length === 2 && needPw.steps.every((x: any) => x.ok), needPw.steps)
    const snapForm = await call('session.snapshot', { detail: 'full' })
    check('表单未提交（无「欢迎 bob」）', !snapForm.text.includes('欢迎 bob'), snapForm.text.slice(0, 200))

    console.log('5) upload 步骤需确认')
    const upAct = call('page.act', { steps: [{ type: 'upload', ref: r4['textbox|用户名'], paths: [join(ROOT, 'package.json')] }] })
    const pendUp = await waitPending3()
    check('upload 步骤挂起且 rule=upload', !!pendUp && pendUp.rule === 'upload', pendUp)
    await client3.call('confirm.respond', { sessionId: S, requestId: pendUp.requestId, approve: false })
    const needUp = await upAct
    check('拒绝后 upload 返回 needs_confirmation', needUp.status === 'needs_confirmation' && needUp.confirm.rule === 'upload', needUp.confirm)
    client3.close()

    console.log('6) confirm_sensitive=false 关闭闸门')
    await call('policy.set', { policy: { confirmSensitive: false } })
    const noGate = await call('page.act', { steps: [{ type: 'click', ref: r4['button|提交'] }] })
    check('关闭闸门后直接执行', noGate.ok === true && noGate.status === 'ok', noGate.steps)
    await call('policy.set', { policy: { confirmSensitive: true } })

    console.log('7) 标注截图 annotate')
    const s7 = await call('page.open', { url: `${fx.url}/s1` })
    const shot1 = await call('page.shot', { annotate: true })
    check('annotate 截图文件存在', existsSync(shot1.path) && statSync(shot1.path).size > 1000, shot1)
    // eval 需用户确认（M4）：挂起 → 另一连接批准 → 同一次调用继续返回结果
    const { client: cEval } = await connect({ home: HOME, noSpawn: true })
    const evalP = call('page.eval', { code: `document.getElementById('__aib_ann') ? 'still-there' : 'removed'` })
    let evalReq: any
    for (let i = 0; i < 60 && !evalReq; i++) { await sleep(100); const pg = await cEval.call('policy.get', { sessionId: S }); evalReq = pg.pendingConfirms?.find((x: any) => x.rule === 'eval') }
    check('eval 触发确认（rule=eval）', !!evalReq && evalReq.rule === 'eval', evalReq)
    await cEval.call('confirm.respond', { sessionId: S, requestId: evalReq.requestId, approve: true })
    const after = await evalP
    cEval.close()
    check('截图后覆盖层被移除', after.value === 'removed', after)
    // 标注后页面仍可正常快照/动作
    const s7b = await call('session.snapshot', { detail: 'outline' })
    check('标注后快照正常（覆盖层不在模型里）', !s7b.text.includes('__aib_ann') && s7b.text.includes('点我'), s7b.text.slice(0, 200))

    console.log('8) network 空闲等待')
    const s8 = await call('page.open', { url: `${fx.url}/slow` })
    check('打开 slow 页（首屏有延迟请求）', s8.tab === 't1' && s8.elementCount > 0, s8.elementCount)
    const t0 = Date.now()
    const r8 = await call('page.act', { steps: [{ type: 'click', ref: refsOf(s8.text)['button|触发延迟请求'] }], settle: 'network', timeoutMs: 6000 })
    const dt = Date.now() - t0
    check('settle:network 等到延迟请求完成（结果出现）', r8.ok === true && (JSON.stringify(r8.diff ?? {}).includes('延迟完成') || /延迟完成/.test(r8.text ?? '')), { dt, diff: r8.diff })
    check('等待时长合理（>= 首屏延迟）', dt >= 300, dt)

    console.log('9) wait for network')
    const w9 = await call('page.wait', { for: 'network', timeoutMs: 3000 })
    check('wait network 返回 ok', w9.ok === true, w9)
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
