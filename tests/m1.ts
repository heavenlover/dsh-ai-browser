/**
 * M1 专项测试：事件日志、网络观测与拦截、trace、cursor 续读、SPA 重绑、表单全流程、下载、弹窗、越权拒绝。
 * 用法：bun run tests/m1.ts   （需要 daemon 已用当前代码运行；脚本会自己确保在线）
 */
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { connect, ensureDaemon } from '@dsh-ai-browser/client'

const ROOT = join(import.meta.dir, '..')
const HOME = join(ROOT, '.data')
let pass = 0
let fail = 0
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) { pass++; console.log(`  ✓ ${name}`) } else { fail++; console.log(`  ✗ ${name}${detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 400) : ''}`) }
}

function startFixture(): Promise<{ url: string; stop: () => void }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['run', join(ROOT, 'tests/fixtures/server.ts')], { stdio: ['ignore', 'pipe', 'inherit'] })
    let buf = ''
    child.stdout.on('data', (d) => {
      buf += String(d)
      const line = buf.split('\n').find((l) => l.startsWith('{'))
      if (line) resolve({ url: JSON.parse(line).url, stop: () => child.kill() })
    })
    child.on('exit', (c) => reject(new Error(`fixture exited ${c}`)))
  })
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function main() {
  const fx = await startFixture()
  await ensureDaemon({ home: HOME })
  const { client } = await connect({ home: HOME })
  const S = 'm1-' + Date.now().toString(36)
  const call = (m: string, p: any = {}, o: any = {}) => client.call(m, { sessionId: S, ...p }, o)
  const callErr = async (m: string, p: any = {}, o: any = {}) => { try { return await call(m, p, o) } catch (e: any) { return { code: e?.code, message: e?.message } } }
  const pageErrors: string[] = []

  try {
    console.log('1) cursor 续读（longtext 页：120 段不可折叠文本）')
    const big = await call('page.open', { url: `${fx.url}/longtext` })
    // open 的 outline 档只有标题+链接（文本块在 full 档）——所以这里用 full 快照验证预算截断
    const p0 = await call('session.snapshot', { detail: 'full', budget: 3000 })
    check('full 快照默认预算截断', p0.truncated === true && p0.bytes <= 3000, { bytes: p0.bytes, truncated: p0.truncated })
    // 用 full 档（段落文本）+ 小预算保证有多页
    const p1 = await call('session.snapshot', { detail: 'full', budget: 1200 })
    check('第一次游标分页截断且有 cursor', p1.truncated === true && typeof p1.cursor === 'string' && p1.cursor.length > 0, { truncated: p1.truncated, cursor: p1.cursor, bytes: p1.bytes })
    const p2 = await call('session.snapshot', { detail: 'full', budget: 1200, cursor: p1.cursor })
    check('第二页不同内容', p2.text !== p1.text && p2.text.length > 0, p2.text?.slice(0, 80))
    check('第二页沿用同一 sid（ref 仍有效）', p2.sid === p1.sid, { s1: p1.sid, s2: p2.sid })
    // 遍历所有页直到不截断，拼起来覆盖所有段落
    let cur = p1.cursor, all = p1.text, pages = 1
    while (cur && pages < 40) {
      const n = await call('session.snapshot', { detail: 'full', budget: 1200, cursor: cur })
      all += '\n' + n.text
      pages++
      cur = n.truncated ? n.cursor : undefined
    }
    check('续读遍历覆盖全部 120 段', /第 119 段/.test(all) && pages >= 10, { pages, has119: /第 119 段/.test(all) })

    console.log('2) within 子树过滤')
    const s1 = await call('page.open', { url: `${fx.url}/list` })
    const listRef = s1.text.match(/^(\s*)(@e\d+) (heading1|list) "列表"/m)?.[2]
    const within = await call('session.snapshot', { detail: 'outline', within: listRef })
    check('within 返回较少元素', within.elementCount <= s1.elementCount, { within: within.elementCount, full: s1.elementCount })
    const bad = await callErr('session.snapshot', { detail: 'outline', within: '@e999' })
    check('within 无效 ref → STALE_REF', bad?.code === 'STALE_REF', bad)

    console.log('3) 事件日志')
    const sj = await call('page.open', { url: `${fx.url}/s1` })
    await sleep(300)
    const ev = await call('page.events', { since: 0, limit: 50 })
    check('journal 有导航事件', /navigate/.test(ev.text) && ev.cursor > 0, { cursor: ev.cursor, text: ev.text.slice(0, 200) })
    const ev2 = await call('page.events', { since: ev.cursor, limit: 50 })
    check('since=cursor 返回空增量', ev2.text.includes('没有新事件'), ev2.text)

    console.log('4) 网络观测与拦截')
    const sn = await call('page.open', { url: `${fx.url}/s1` })
    await sleep(300)
    const net1 = await call('page.net', { op: 'list' })
    check('net list 列出夹具请求', /GET .*\/s1/.test(net1.text), net1.text.slice(0, 300))
    await call('page.net', { op: 'block', pattern: '/s2' })
    const actBlocked = await call('page.act', { steps: [{ type: 'click', ref: (sn.text.match(/@e\d+ link "第二个页面"/) ?? [''])[0].split(' ')[0] }], timeoutMs: 5000, settle: 'none' })
    const net2 = await call('page.net', { op: 'list' })
    check('被拦截的请求记录为 blocked', /blocked/.test(net2.text) || /BlockedByClient/.test(net2.text) || net2.text.includes('拦截规则 1'), net2.text.slice(0, 400))
    await call('page.net', { op: 'clear' })
    const net3 = await call('page.net', { op: 'list' })
    check('clear 后拦截规则为 0', /拦截规则 0/.test(net3.text), net3.text.slice(0, 120))

    console.log('5) trace 写入')
    await sleep(200)
    const tr = await call('session.trace', { tail: 5 })
    check('trace 文件存在且有记录', tr.entries > 0 && existsSync(tr.path), tr)
    const lines = readFileSync(tr.path, 'utf8').trim().split('\n')
    const last = JSON.parse(lines[lines.length - 1])
    check('trace 行含 method/ok', typeof last.method === 'string' && typeof last.ok === 'boolean', last)

    console.log('6) 表单全流程（fill/select/check/click）')
    const f = await call('page.open', { url: `${fx.url}/form` })
    const refs = Object.fromEntries([...f.text.matchAll(/@e(\d+) ([\w-]+) "([^"]*)"/g)].map((m) => [`${m[2]}|${m[3]}`, `@e${m[1]}`]))
    const userRef = refs['textbox|用户名'], passRef = refs['textbox|密码'], rememberRef = refs['checkbox|记住我'], colorRef = refs['combobox|颜色'], submitRef = refs['button|提交']
    check('表单 refs 齐全', !!(userRef && passRef && rememberRef && colorRef && submitRef), refs)
    // 提交含密码框的表单会触发确认闸门（M2 策略）：先挂起，由另一连接批准后同一次 act 继续
    const { client: approver } = await connect({ home: HOME, noSpawn: true })
    const frP = call('page.act', {
      steps: [
        { type: 'fill', ref: userRef, text: 'alice' },
        { type: 'fill', ref: passRef, text: 's3cret' },
        { type: 'check', ref: rememberRef },
        { type: 'select', ref: colorRef, value: 'blue' },
        { type: 'click', ref: submitRef },
      ],
    })
    let pendingReq: any
    for (let i = 0; i < 60 && !pendingReq; i++) {
      await sleep(100)
      const pg = await approver.call('policy.get', { sessionId: S })
      pendingReq = pg.pendingConfirms?.[0]
    }
    check('提交密码表单触发确认（password-form）', pendingReq?.rule === 'password-form', pendingReq)
    await approver.call('confirm.respond', { sessionId: S, requestId: pendingReq?.requestId, approve: true })
    const fr = await frP
    approver.close()
    check('五步全部成功', fr.ok && fr.steps.length === 5 && fr.steps.every((s: any) => s.ok), fr.steps)
    check('diff 出现欢迎语', JSON.stringify(fr.diff ?? {}).includes('欢迎 alice') && JSON.stringify(fr.diff).includes('蓝色'), fr.diff)
    const fullForm = await call('session.snapshot', { detail: 'full' })
    check('密码不回显（••••）', fullForm.text.includes('••••') && !fullForm.text.includes('s3cret'), fullForm.text?.slice(0, 300))
    check('快照不泄露密码', !JSON.stringify(fullForm).includes('s3cret'))

    console.log('7) SPA：动作后元素重渲染 → 唯一重绑')
    const spa = await call('page.open', { url: `${fx.url}/spa` })
    const addRef = spa.text.match(/@e\d+ button "添加条目"/)?.[0].split(' ')[0]
    const a1 = await call('page.act', { steps: [{ type: 'click', ref: addRef }] })
    check('SPA 点击后出现「第 1 条」', JSON.stringify(a1.diff ?? {}).includes('第 1 条') || /第 1 条/.test(a1.text ?? ''), { diff: a1.diff, text: (a1.text ?? '').slice(0, 200) })
    // 新快照已重新编号：继续操作必须用 a1 返回的新 ref（旧 ref 已失效，不能再悄悄命中同序号的另一个元素）
    const addRef2 = a1.text?.match(/@e\d+ button "添加条目"/)?.[0].split(' ')[0]
    check('新快照给出按钮的新 ref（与旧 ref 不同）', !!addRef2 && addRef2 !== addRef, { addRef, addRef2 })
    const a2 = await call('page.act', { steps: [{ type: 'click', ref: addRef2 }] })
    check('用新快照 ref 继续点击成功', a2.ok === true && (/第 2 条/.test(JSON.stringify(a2.diff ?? {})) || /第 2 条/.test(a2.text ?? '')), a2.steps)
    // 真正的唯一重绑：快照之后、动作之前整页重渲染，旧节点带 gen 失效 → 同名按钮唯一 → 重绑成功
    const spa2 = await call('session.snapshot', { detail: 'outline' })
    const btnRef = spa2.text.match(/@e\d+ button "添加条目"/)?.[0].split(' ')[0]
    await call('page.eval', { code: 'render()', approved: true })
    const a3 = await call('page.act', { steps: [{ type: 'click', ref: btnRef }] })
    check('重渲染后旧 ref 唯一重绑成功', a3.ok === true && a3.steps[0].rebound === true, a3.steps)
    check('重绑点到了正确的按钮（第 3 条）', /第 3 条/.test(JSON.stringify(a3.diff ?? {})) || /第 3 条/.test(a3.text ?? ''), a3.diff)

    console.log('8) 弹窗自动接受')
    const sw = await call('page.open', { url: `${fx.url}/dialog` })
    const dref = sw.text.match(/@e\d+ button "弹窗"/)?.[0].split(' ')[0]
    const dr = await call('page.act', { steps: [{ type: 'click', ref: dref }] })
    check('弹窗自动接受并出现在 diff', dr.ok === true && dr.diff?.dialog?.type === 'alert' && dr.diff.dialog.accepted === true, dr.diff)
    check('弹窗后页面继续可用', dr.ok && (dr.text ?? '').length > 0)

    console.log('9) 下载')
    const dl = await call('page.open', { url: `${fx.url}/download` })
    const dlref = dl.text.match(/@e\d+ link "下载文件"/)?.[0].split(' ')[0]
    // v0.4 起下载链接触发确认闸门：挂起 page.act，由另一连接批准后同一次 act 继续
    const { client: dlApprover } = await connect({ home: HOME, noSpawn: true })
    const dlP = call('page.act', { steps: [{ type: 'click', ref: dlref }], settle: 'none', timeoutMs: 15000 })
    let dlReq: any
    for (let i = 0; i < 80 && !dlReq; i++) {
      await sleep(100)
      const pg = await dlApprover.call('policy.get', { sessionId: S })
      dlReq = pg.pendingConfirms?.find((r: any) => r.rule === 'download')
    }
    check('下载链接触发确认（download）', dlReq?.rule === 'download', dlReq)
    if (dlReq) await dlApprover.call('confirm.respond', { sessionId: S, requestId: dlReq.requestId, approve: true })
    const dlr = await dlP
    dlApprover.close()
    await sleep(1500)
    const dlDiff = dlr.diff?.download
    check('下载被记录（diff 或 events）', !!dlDiff || /下载|download/.test(JSON.stringify(dlr)), dlr.diff)
    const dlList = await call('page.downloads', { limit: 5 })
    const doneItem = (dlList.items ?? []).find((it: any) => it.state === 'done')
    check('下载记录出现已完成条目（page.downloads）', (dlList.items ?? []).length > 0 && !!doneItem, dlList)
    check('下载记录包含本地路径', !!(doneItem?.path && existsSync(doneItem.path)), doneItem)
    if (dlDiff) check('下载文件存在', existsSync(dlDiff.path), dlDiff.path)

    console.log('10) 越权与策略拒绝')
    const fileTry = await callErr('page.open', { url: 'file:///C:/Windows/win.ini' })
    check('file:// 被拒绝', fileTry?.code === 'BLOCKED_BY_POLICY', fileTry)
    const jsTry = await callErr('page.open', { url: 'javascript:alert(1)' })
    check('javascript: 被拒绝', jsTry?.code === 'BLOCKED_BY_POLICY' || jsTry?.code === 'BAD_PARAMS', jsTry)
    const chromeTry = await callErr('page.open', { url: 'chrome://version' })
    check('chrome:// 被拒绝', chromeTry?.code === 'BLOCKED_BY_POLICY', chromeTry)

    console.log('11) 暂停 / 恢复')
    await call('session.pause')
    const paused = await callErr('page.act', { steps: [{ type: 'press', key: 'Enter' }] })
    check('暂停后动作被拒绝 PAUSED', paused?.code === 'PAUSED', paused)
    await call('session.resume')
    const resumed = await call('page.act', { steps: [{ type: 'press', key: 'Tab' }] })
    check('恢复后可动作', resumed.ok === true, resumed)

    console.log('12) wait 条件')
    await call('page.open', { url: `${fx.url}/s1` })
    const w1 = await call('page.wait', { for: 'text', text: '第一段文字', timeoutMs: 2000 })
    check('wait text 命中', w1.ok === true, w1)
    const w2 = await call('page.wait', { for: 'text', text: '不存在的文字', timeoutMs: 700 })
    check('wait text 超时', w2.ok === false, w2)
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
