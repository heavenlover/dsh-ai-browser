/**
 * v0.5 观测批次（U14 + U16）：
 *  U14 · browser_console（结构化控制台/异常堆栈）+ browser_snapshot({ax:true}) + browser_pdf
 *  U16 · browser_dom（html/styles/rules/outline）+ browser_storage（读 + 写确认闸门）+ browser_perf（metrics/navigation/resources）
 * 用法：bun run tests/v05-obs.ts（需先起 daemon；测试会 ensureDaemon）
 */
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { existsSync, readFileSync } from 'node:fs'
import { ensureDaemon, connect } from '@dsh-ai-browser/client'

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
  const S = 'v05obs-' + Date.now().toString(36)
  const exec = { agent: { session: { id: S } }, signal: new AbortController().signal }
  const { client: helper } = await connect({ home: HOME, noSpawn: true })

  console.log('1) 注册：新增 5 个工具（console / pdf / dom / storage / perf）')
  for (const n of ['browser_console', 'browser_pdf', 'browser_dom', 'browser_storage', 'browser_perf']) check(`注册了 ${n}`, tools.has(n))
  check('工具总数 = 32', tools.size === 32, tools.size)

  console.log('2) U14 browser_console：level / text / stack / loc')
  await tools.get('browser_open').execute({ url: `${fx.url}/console` }, exec)
  const c1 = txt(await tools.get('browser_console').execute({}, exec))
  check('页面加载的 console.log 被记录（on-load-log）', /on-load-log/.test(c1), c1.slice(0, 300))
  check('文本包在 untrusted 围栏里', /<untrusted-page-content source="console">/.test(c1), c1.slice(0, 120))
  // 点击按钮触发：console.error + console.log + 未捕获异常
  const snap: any = await tools.get('browser_snapshot').execute({ detail: 'outline' }, exec)
  const btn = (String(snap).match(/@e\d+ button "触发"/) ?? [''])[0].split(' ')[0]
  await tools.get('browser_act').execute({ steps: [{ type: 'click', ref: btn }], observe: false }, exec)
  await sleep(400)
  const c2 = txt(await tools.get('browser_console').execute({ level: 'error,exception' }, exec))
  check('console.error 被记录（err-from-click）', /err-from-click/.test(c2), c2.slice(0, 400))
  check('未捕获异常被记录为 exception（boom-from-click）', /exception.*boom-from-click|boom-from-click/.test(c2), c2.slice(0, 400))
  check('异常带堆栈（at ...）', /at\s/.test(c2), c2.slice(0, 400))
  const c3 = txt(await tools.get('browser_console').execute({ level: 'log' }, exec))
  check('level 过滤生效：log 只有 log（含 log-from-click，不含 err-from-click）', /log-from-click/.test(c3) && !/err-from-click/.test(c3), c3.slice(0, 400))
  const r1: any = await tools.get('browser_console').execute({}, exec)
  check('返回 cursor 游标', typeof r1.cursor === 'number' && r1.cursor > 0, r1.cursor)

  console.log('3) U14 browser_snapshot({ax:true})：可访问性树')
  await tools.get('browser_open').execute({ url: `${fx.url}/s1` }, exec)
  const ax = txt(await tools.get('browser_snapshot').execute({ ax: true }, exec))
  check('AX 树头部标 AX', /^# AX 树/.test(ax), ax.slice(0, 100))
  check('AX 树含 heading "简单页面"', /heading "简单页面"\[?|heading "简单页面"/.test(ax.replace(/\s+\[.*\]/, '')), ax.slice(0, 500))
  check('AX 树含 button "点我"', /button "点我"/.test(ax), ax.slice(0, 500))
  check('AX 树含 link "第二个页面"', /link "第二个页面"/.test(ax), ax.slice(0, 700))
  check('AX 树有缩进层级（至少 2 层）', /\n  +\S/.test(ax), ax.slice(0, 300))
  // 不应破坏当前 DOM 快照引用
  const afterAx = txt(await tools.get('browser_snapshot').execute({ detail: 'outline' }, exec))
  check('ax 之后普通快照仍然可用（@eN 引用完好）', /@e\d+ button "点我"/.test(afterAx), afterAx.slice(0, 200))

  console.log('4) U14 browser_pdf')
  const pdf: any = await tools.get('browser_pdf').execute({ format: 'A4' }, exec)
  const pdfPath = String(txt(pdf)).match(/PDF 已导出：([^\s（]+)/)?.[1] ?? ''
  check('browser_pdf 返回已导出', /PDF 已导出/.test(txt(pdf)), txt(pdf).slice(0, 160))
  check('PDF 文件落盘', pdfPath !== '' && existsSync(pdfPath), pdfPath)
  check('文件头是 %PDF-', pdfPath !== '' && existsSync(pdfPath) && readFileSync(pdfPath).subarray(0, 5).toString() === '%PDF-', pdfPath)

  console.log('5) U16 browser_dom：html / styles / rules / outline')
  await tools.get('browser_open').execute({ url: `${fx.url}/styled` }, exec)
  const html = txt(await tools.get('browser_dom').execute({ op: 'html', selector: '#sb' }, exec))
  check('dom html 返回 outerHTML（<button）', /<button[^>]*id="sb"/.test(html), html.slice(0, 200))
  check('dom html 包在 untrusted 围栏', /<untrusted-page-content source="dom">/.test(html), html.slice(0, 80))
  const styles = txt(await tools.get('browser_dom').execute({ op: 'styles', selector: '#sb' }, exec))
  check('dom styles 含 display', /"display"/.test(styles), styles.slice(0, 200))
  check('dom styles 含 computed 的 color（rgb(220, 20, 60)）', /rgb\(220,\s*20,\s*60\)/.test(styles), styles.slice(0, 400))
  check('dom styles 含 box / visible', /"box"/.test(styles) && /"visible"/.test(styles), styles.slice(0, 300))
  const rules = txt(await tools.get('browser_dom').execute({ op: 'rules', selector: '#sb' }, exec))
  check('dom rules 命中 #sb 的 CSS 规则', /#sb/.test(rules) && /rgb\(220, 20, 60\)/.test(rules), rules.slice(0, 300))
  const outline = txt(await tools.get('browser_dom').execute({ op: 'outline', selector: '.box', depth: 2 }, exec))
  check('dom outline 含子元素（button#sb）', /button#sb/.test(outline), outline.slice(0, 200))
  // @eN 路径
  const snap2: any = await tools.get('browser_snapshot').execute({ detail: 'outline' }, exec)
  const sbRef = (String(snap2).match(/@e\d+ button "样式按钮"/) ?? [''])[0].split(' ')[0]
  const htmlRef = txt(await tools.get('browser_dom').execute({ op: 'html', ref: sbRef }, exec))
  check('dom（@eN）html 可用', /<button[^>]*id="sb"/.test(htmlRef), htmlRef.slice(0, 200))
  const stylesRef = txt(await tools.get('browser_dom').execute({ op: 'styles', ref: sbRef }, exec))
  check('dom（@eN）styles 可用', /rgb\(220,\s*20,\s*60\)/.test(stylesRef), stylesRef.slice(0, 300))

  console.log('6) U16 browser_storage：读 + 写确认闸门')
  await tools.get('browser_open').execute({ url: `${fx.url}/storage` }, exec)
  const l1 = txt(await tools.get('browser_storage').execute({ op: 'local' }, exec))
  check('local 读到预置 key（preset: preset-value）', /preset: preset-value/.test(l1), l1.slice(0, 200))
  // 写操作：不带 approved → 挂起等待用户确认（requestConfirm）；用 helper 客户端走真正的 confirm.respond 批准
  const pending = tools.get('browser_storage').execute({ op: 'set', kind: 'local', key: 'k-ai', value: 'v-ai' }, exec)
  let requestId = ''
  for (let i = 0; i < 30 && !requestId; i++) {
    await sleep(100)
    const ps: any = await helper.call('panel.state', { sessionId: S })
    const pc = (ps?.pendingConfirms ?? []).find((x: any) => x.rule === 'storage-write')
    if (pc) requestId = pc.requestId
  }
  check('未批准时挂起，panel.state 出现 storage-write 待确认请求', !!requestId, requestId)
  const lPending = txt(await tools.get('browser_storage').execute({ op: 'local' }, exec))
  check('未批准前没有写入 k-ai', !/k-ai/.test(lPending), lPending.slice(0, 200))
  if (requestId) {
    await helper.call('confirm.respond', { sessionId: S, requestId, approve: true })
    const res = txt(await pending)
    check('confirm.respond 批准后写入生效', /k-ai/.test(res) && /v-ai/.test(res), res.slice(0, 200))
  } else { await pending.catch(() => {}); }
  const l2 = txt(await tools.get('browser_storage').execute({ op: 'local' }, exec))
  check('写入后 local 含 k-ai: v-ai', /k-ai: v-ai/.test(l2), l2.slice(0, 300))
  const del = txt(await tools.get('browser_storage').execute({ op: 'delete', kind: 'local', key: 'k-ai', approved: true }, exec))
  const l3 = txt(await tools.get('browser_storage').execute({ op: 'local' }, exec))
  check('approved delete 后 k-ai 消失', !/k-ai/.test(l3), l3.slice(0, 300))
  const clean = txt(await tools.get('browser_storage').execute({ op: 'clear', kind: 'local', approved: true }, exec))
  const l4 = txt(await tools.get('browser_storage').execute({ op: 'local' }, exec))
  check('approved clear 后 localStorage 为空', /为空/.test(l4), l4.slice(0, 200))
  // 设置一个 cookie（通过 eval）后用 storage cookies 读回
  await helper.call('page.eval', { sessionId: S, code: "document.cookie='aibcookie=abc123; path=/'; 'ok'", approved: true })
  const ck = txt(await tools.get('browser_storage').execute({ op: 'cookies' }, exec))
  check('cookies 读到 aibcookie=abc123', /aibcookie=abc123/.test(ck), ck.slice(0, 300))

  console.log('7) U16 browser_perf：metrics / navigation / resources')
  await tools.get('browser_open').execute({ url: `${fx.url}/styled` }, exec)
  const m = txt(await tools.get('browser_perf').execute({ op: 'metrics' }, exec))
  check('perf metrics 含 JSHeapUsedSize', /JSHeapUsedSize: \d+/.test(m), m.slice(0, 300))
  check('perf metrics 含 Nodes', /Nodes: \d+/.test(m), m.slice(0, 300))
  const nav = txt(await tools.get('browser_perf').execute({ op: 'navigation' }, exec))
  check('perf navigation 含 domContentLoadedEventEnd', /domContentLoadedEventEnd: \d+ms/.test(nav), nav.slice(0, 300))
  check('perf navigation 含 firstContentfulPaint', /firstContentfulPaint/.test(nav), nav.slice(0, 300))
  const res = txt(await tools.get('browser_perf').execute({ op: 'resources', top: 20 }, exec))
  check('perf resources 含 /fixture.js', /fixture\.js/.test(res), res.slice(0, 400))
  check('perf resources 含 /pixel.png', /pixel\.png/.test(res), res.slice(0, 400))

  await tools.get('browser_session').execute({ op: 'reset' }, exec)
  helper.close(); fx.stop()
  console.log(`\n${pass} passed, ${fail} failed`)
  setTimeout(() => process.exit(fail ? 1 : 0), 300)
}
main().catch((e) => { console.error(e); process.exit(1) })
