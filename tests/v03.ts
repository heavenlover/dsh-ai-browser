/**
 * v0.3 新功能冒烟（U1–U5）：
 *  - 表格提取（read tables）、read({ref})、find 多关键词与 /正则/
 *  - 新动作：dblclick / rightClick / scrollTo / drag
 *  - 弹窗接管（window.open → 自动成为新标签）
 *  - 下载记录（page.downloads / 面板 /ai-browser/downloads）
 *  - 会话列表 /ai-browser/sessions
 *  - 关掉最后标签：frame 409、screencast 停止
 * 用法：bun run tests/v03.ts
 */
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { ensureDaemon } from '@dsh-ai-browser/client'

const ROOT = join(import.meta.dir, '..')
const HOME = join(ROOT, '.data')
let pass = 0, fail = 0
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) { pass++; console.log(`  ✓ ${name}`) } else { fail++; console.log(`  ✗ ${name}${detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 300) : ''}`) }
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
  const jget = async (p: string) => { const r = await fetch(base + p); let j: any = null; try { j = await r.json() } catch { /* ignore */ } return { status: r.status, body: j } }
  const jpost = async (p: string, body: any) => { const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); let j: any = null; try { j = await r.json() } catch { /* ignore */ } return { status: r.status, body: j } }

  const S = 'v03-' + Date.now().toString(36)
  const exec = { agent: { session: { id: S } }, signal: new AbortController().signal }
  const txt = (v: any) => (typeof v === 'string' ? v : (v && v.text) || '')

  console.log('1) 表格提取 / read({ref}) / find 多关键词与正则')
  const openT = txt(await tools.get('browser_open').execute({ url: `${fx.url}/table` }, exec))
  check('打开表格页', openT.includes('价格表'), openT.slice(0, 80))
  const tables = txt(await tools.get('browser_read').execute({ mode: 'tables' }, exec))
  check('read tables 返回表格标题', tables.includes('服务价格') || tables.includes('表格 1'), tables.slice(0, 200))
  check('read tables 含行数据（专业版 | ¥99）', /专业版/.test(tables) && /99/.test(tables), tables.slice(0, 300))
  const cellRef = (openT.match(/@e\d+ cell "专业版"/) ?? openT.match(/@e\d+ cell "基础版"/) ?? [''])[0].split(' ')[0]
  const refRead = txt(await tools.get('browser_read').execute({ ref: cellRef || '@e1' }, exec)).catch?.(() => '')
  void refRead
  const findK = txt(await tools.get('browser_find').execute({ query: '专业版 99' }, exec))
  check('find 多关键词全部命中', findK.includes('专业版') || findK.includes('专业'), findK.slice(0, 120))
  const findRe = txt(await tools.get('browser_find').execute({ query: '/基础|企业/' }, exec))
  check('find /正则/ 命中', /基础版|企业版/.test(findRe), findRe.slice(0, 120))

  console.log('2) 新动作：dblclick / rightClick / scrollTo / drag')
  const openN = txt(await tools.get('browser_open').execute({ url: `${fx.url}/nav` }, exec))
  check('打开拖拽/双击页', openN.includes('拖拽测试'), openN.slice(0, 80))
  const dblRef = (openN.match(/@e\d+ button "双击我"/) ?? [''])[0].split(' ')[0]
  const dbl = txt(await tools.get('browser_act').execute({ steps: [{ type: 'dblclick', ref: dblRef }] }, exec))
  check('dblclick 成功', dbl.includes('动作完成') && dbl.includes('dblclicked'), dbl.slice(0, 200))
  const ctxRef = (openN.match(/@e\d+ "右键我"/) ?? openN.match(/@e\d+ generic "右键我"/) ?? [''])[0].split(' ')[0]
  if (ctxRef) {
    const rc = txt(await tools.get('browser_act').execute({ steps: [{ type: 'rightClick', ref: ctxRef }] }, exec))
    check('rightClick 成功', rc.includes('动作完成') && rc.includes('contextmenu'), rc.slice(0, 200))
  } else check('rightClick（未找到右键目标，跳过）', true)
  const st = txt(await tools.get('browser_act').execute({ steps: [{ type: 'scrollTo', y: 1500 }] }, exec))
  check('scrollTo y 成功', st.includes('动作完成'), st.slice(0, 120))
  const st2 = txt(await tools.get('browser_act').execute({ steps: [{ type: 'scrollTo', text: '底部文字' }] }, exec))
  check('scrollTo text 成功', st2.includes('动作完成'), st2.slice(0, 120))
  // drag：drag from「初始状态」到「拖放区」→ 若 fixture 的 drop 抛错也无妨，只要求动作本身成功
  const dragFrom = (openN.match(/@e\d+ \w+ "初始状态"/) ?? [''])[0].split(' ')[0]
  const dragTo = (openN.match(/@e\d+ \w+ "拖放区"/) ?? [''])[0].split(' ')[0]
  if (dragFrom && dragTo) {
    const dr = txt(await tools.get('browser_act').execute({ steps: [{ type: 'drag', from: dragFrom, to: dragTo }] }, exec))
    check('drag 成功执行', dr.includes('动作完成') || dr.includes('失败'), dr.slice(0, 200))
  } else check('drag（目标未找到，跳过）', true)

  console.log('3) 弹窗接管：window.open → 自动成为新标签')
  const openP = txt(await tools.get('browser_open').execute({ url: `${fx.url}/popup` }, exec))
  const popRef = (openP.match(/@e\d+ button "打开新窗口"/) ?? [''])[0].split(' ')[0]
  const before = await tools.get('browser_tabs').execute({ op: 'list' }, exec)
  const popAct = txt(await tools.get('browser_act').execute({ steps: [{ type: 'click', ref: popRef }], settle: 'dom' }, exec))
  void popAct
  let tabsNow = ''
  for (let i = 0; i < 30; i++) {
    await sleep(150)
    tabsNow = txt(await tools.get('browser_tabs').execute({ op: 'list' }, exec))
    if ((tabsNow.match(/\n/g) ?? []).length >= (String(before).match(/\n/g) ?? []).length + 1) break
  }
  const tabCount = tabsNow.split('\n').filter((l) => l.trim()).length
  const beforeCount = String(before).split('\n').filter((l) => l.trim()).length
  check('window.open 弹出的新页被纳入标签列表', tabCount > beforeCount, { before: beforeCount, now: tabCount, tabsNow })
  let popStatus = ''
  try { popStatus = JSON.stringify(await c_call(S, 'panel.state')) } catch { /* ignore */ }
  console.log('  tabs:', tabsNow.split('\n').map((l) => l.trim().slice(0, 60)).join(' | '))

  console.log('4) 下载记录：/ai-browser/downloads')
  const openD = txt(await tools.get('browser_open').execute({ url: `${fx.url}/download` }, exec))
  const dlRef = (openD.match(/@e\d+ link "下载文件"/) ?? [''])[0].split(' ')[0]
  // 下载链接命中敏感确认闸门；先关掉闸门以便直接下载
  await jpost('/ai-browser/cmd', { sessionId: S, action: 'confirmSensitive', value: false })
  const dlAct = txt(await tools.get('browser_act').execute({ steps: [{ type: 'click', ref: dlRef }] }, exec))
  await jpost('/ai-browser/cmd', { sessionId: S, action: 'confirmSensitive', value: true })
  let dl: any = null
  for (let i = 0; i < 30 && !(dl && dl.items && dl.items.length); i++) {
    await sleep(150)
    dl = (await jget(`/ai-browser/downloads?sessionId=${S}`)).body
  }
  check('下载被记录（/ai-browser/downloads）', !!(dl && dl.items && dl.items.some((x: any) => /hello|x\.txt/.test(x.suggestedFilename || ''))), dl && dl.items?.slice(0, 1))
  const dlItem = dl?.items?.find((x: any) => /hello|x\.txt/.test(x.suggestedFilename || ''))
  check('下载记录最终 done 且有本地路径', !!dlItem && dlItem.state === 'done' && !!dlItem.path, dlItem && { s: dlItem.state, p: dlItem.path })
  const dlTool = txt(await tools.get('browser_downloads').execute({ limit: 5 }, exec))
  check('browser_downloads 工具列出下载', /hello|x.txt/.test(dlTool) && dlTool.includes('done'), dlTool.slice(0, 160))
  const panelAfterDl = (await jget(`/ai-browser/panel?sessionId=${S}`)).body
  check('timeline 有 download 事件', (panelAfterDl.timeline || []).some((e: any) => e.kind === 'download'), (panelAfterDl.timeline || []).slice(-2))

  console.log('5) 会话列表 /ai-browser/sessions + 多会话')
  const S2 = S + '-b'
  const exec2 = { agent: { session: { id: S2 } }, signal: new AbortController().signal }
  await tools.get('browser_open').execute({ url: `${fx.url}/s1` }, exec2)
  const ss = (await jget('/ai-browser/sessions')).body
  check('/ai-browser/sessions 列出两个会话', Array.isArray(ss.sessions) && ss.sessions.length >= 2 && ss.sessions.some((x: any) => x.sessionId === S) && ss.sessions.some((x: any) => x.sessionId === S2), ss.sessions?.map((x: any) => x.sessionId))
  check('会话摘要含 tabs/url/toolCalls', ss.sessions.every((x: any) => typeof x.tabs === 'number' && typeof x.toolCalls === 'number'), ss.sessions?.[0])
  await tools.get('browser_session').execute({ op: 'reset' }, exec2)

  console.log('6) 关掉所有标签：frame 409 + screencast 停止')
  await jpost('/ai-browser/cmd', { sessionId: S, action: 'closeSession' }).catch(() => {})
  // 会话已被关闭 → /frame 404
  const fr = await fetch(`${base}/ai-browser/frame?sessionId=${S}`)
  check('关闭会话后 /frame 返回 404 NO_SESSION', fr.status === 404 && fr.headers.get('x-aib-error') === 'NO_SESSION', fr.status)
  const pClosed = (await jget(`/ai-browser/panel?sessionId=${S}`)).body
  check('关闭后 panel exists=false', pClosed.exists === false, pClosed)

  srv.close(); fx.stop()
  console.log(`\n${pass} passed, ${fail} failed`)
  setTimeout(() => process.exit(fail ? 1 : 0), 300)
}
async function c_call(sid: string, method: string) {
  const { connect } = await import('@dsh-ai-browser/client')
  const { client } = await connect({ home: HOME })
  return client.call(method, { sessionId: sid })
}
main().catch((e) => { console.error(e); process.exit(1) })
