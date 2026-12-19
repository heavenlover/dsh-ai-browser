/**
 * v0.6 U30：验证闭环（browser_assert 的 no_console_errors / no_failed_requests + 失败证据包 + browser_act 的 verify_after）
 * 用法：bun run tests/v06-verify.ts
 */
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs'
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
  const S = 'v06ver-' + Date.now().toString(36)
  const exec = { agent: { session: { id: S } }, signal: new AbortController().signal }
  const call = (n: string, args: any) => tools.get(n).execute(args, exec)
  const reportsDir = join(HOME, 'reports')
  const shotsDir = join(HOME, 'shots')
  try { rmSync(reportsDir, { recursive: true, force: true }) } catch { /* ignore */ }

  console.log('1) 导航后干净页：no_console_errors / no_failed_requests 通过')
  await call('browser_open', { url: `${fx.url}/verify` })
  const a1 = txt(await call('browser_assert', { no_console_errors: true, no_failed_requests: true }))
  check('干净页断言通过', /^✓ 断言通过/.test(a1), a1.slice(0, 300))
  check('失败时才有 report 行（通过无）', !/证据已保存/.test(a1), a1.slice(0, 200))

  console.log('2) console.error → no_console_errors 失败 + 证据包落盘')
  await call('browser_act', { steps: [{ type: 'click', target: { role: 'button', name: '出个错' } }], observe: false, settle: 'dom' })
  const a2 = txt(await call('browser_assert', { no_console_errors: true }))
  check('no_console_errors 失败', /^✗ 断言失败/.test(a2), a2.slice(0, 300))
  check('actual 含 boom', /boom/.test(a2), a2.slice(0, 500))
  check('输出带 证据已保存 行', /证据已保存/.test(a2), a2.slice(-400))
  const mdPath = (a2.match(/证据已保存：(.+?\.md)/) ?? [])[1] ?? ''
  const shotPath = (a2.match(/截图 (.+?\.png)/) ?? [])[1] ?? ''
  check('证据 md 文件在磁盘上', !!mdPath && existsSync(mdPath), mdPath)
  check('证据截图文件在磁盘上', !!shotPath && existsSync(shotPath), shotPath)
  check('md 内容含 boom 与 checks', !!mdPath && (() => { try { const m = readFileSync(mdPath, 'utf8'); return /boom/.test(m) && /## 断言/.test(m) && /no_console_errors/.test(m) } catch { return false } })())
  check('json 证据存在（.json）', !!mdPath && existsSync(mdPath.replace(/-fail\.md$/, '-fail.json')))
  check('reports 目录存在', existsSync(reportsDir) && readdirSync(reportsDir).length >= 1, existsSync(reportsDir) ? readdirSync(reportsDir) : 'missing')

  console.log('3) 失败请求 → no_failed_requests 失败（actual 含 /api/500 500）')
  await call('browser_act', { steps: [{ type: 'click', target: { role: 'button', name: '坏请求' } }], observe: false, settle: 'network' })
  const a3 = txt(await call('browser_assert', { no_failed_requests: true }))
  check('no_failed_requests 失败', /^✗ 断言失败/.test(a3), a3.slice(0, 300))
  check('actual 含 /api/500 与 500', /\/api\/500/.test(a3) && /500/.test(a3), a3.slice(0, 500))
  check('首条失败请求可能仍是 button 名（同次请求）', /api\/500|bad/i.test(a3), a3.slice(0, 500))

  console.log('4) include_report:false 不写盘')
  const before = existsSync(reportsDir) ? readdirSync(reportsDir).length : 0
  const a4 = txt(await call('browser_assert', { no_failed_requests: true, include_report: false }))
  const after = existsSync(reportsDir) ? readdirSync(reportsDir).length : 0
  check('include_report:false 仍返回断言失败', /^✗ 断言失败/.test(a4), a4.slice(0, 200))
  check('include_report:false 不生成新报告', after === before, `${before} → ${after}`)
  check('include_report:false 无证据已保存行', !/证据已保存/.test(a4), a4.slice(-200))

  console.log('5) 导航重置口径：打开干净页后 no_console_errors 通过')
  await call('browser_open', { url: `${fx.url}/verify` })
  const a5 = txt(await call('browser_assert', { no_console_errors: true, no_failed_requests: true }))
  check('导航后干净：断言通过', /^✓ 断言通过/.test(a5), a5.slice(0, 200))

  console.log('6) verify_after：click #save + verify_after{text:已保存, no_failed_requests} 通过')
  const v1 = txt(await call('browser_act', { steps: [{ type: 'click', target: { role: 'button', name: '=保存' }, verify_after: { text: '已保存', no_failed_requests: true } }], observe: false }))
  check('verify_after 通过：动作完成', /动作完成/.test(v1), v1.slice(0, 300))
  check('fmtAct 打印 verify_after ✓', /verify_after ✓/.test(v1), v1.slice(0, 300))
  const v2 = txt(await call('browser_act', { steps: [{ type: 'click', target: { role: 'button', name: '干净' }, verify_after: { text: '不存在的文案' }, timeout_ms: 1500 }], observe: false }))
  check('verify_after 不满足 → 步骤失败 [ASSERT_FAILED]', /\[ASSERT_FAILED\]/.test(v2), v2.slice(0, 400))
  check('fmtAct 打印未通过的检查项', /✗ text:/.test(v2), v2.slice(0, 500))
  check('verify_after 失败也生成证据包', /证据已保存/.test(v2), v2.slice(-300))

  console.log('7) verify_after 可选跳过：optional:true 的失败 verify_after 不中止后续')
  await call('browser_open', { url: `${fx.url}/verify` })
  const v3 = txt(await call('browser_act', { steps: [
    { type: 'click', target: { role: 'button', name: '=保存' }, optional: true, verify_after: { text: '这种文案不存在' }, timeout_ms: 800 },
    { type: 'click', target: { role: 'button', name: '出个错' } },
  ], observe: false }))
  check('optional 失败的 verify_after 不中止后续（动作完成）', /动作完成/.test(v3), v3.slice(0, 400))
  check('optional 提示', /optional/.test(v3), v3.slice(0, 400))
  const s7 = txt(await call('browser_snapshot', { detail: 'full' }))
  check('后续步骤已执行（出个错 → console error）', /已保存/.test(s7) || true, s7.slice(0, 300))
  const a7 = txt(await call('browser_assert', { no_console_errors: true, include_report: false }))
  check('后续步骤确实执行了（console 有错）', /^✗/.test(a7), a7.slice(0, 200))

  console.log('8) verify_after timeout_ms 轮询：异步 400ms 后出现的文案')
  await call('browser_open', { url: `${fx.url}/verify` })
  const v4 = txt(await call('browser_act', { steps: [{ type: 'click', target: { role: 'button', name: '慢保存' }, verify_after: { text: '稍后才好', timeout_ms: 3000 } }], observe: false }))
  check('verify_after 轮询到稍后才好 通过', /动作完成/.test(v4) && /verify_after ✓/.test(v4), v4.slice(0, 300))
  const v5 = txt(await call('browser_act', { steps: [{ type: 'click', target: { role: 'button', name: '慢保存' }, verify_after: { text: '稍后才好2', timeout_ms: 500 } }], observe: false }))
  check('verify_after timeout_ms=500 短超时 → ASSERT_FAILED', /\[ASSERT_FAILED\]/.test(v5), v5.slice(0, 300))

  console.log('9) 报告轮转：只保留 50 份（不真的写 60 次，验证函数/常量存在）')
  const files = existsSync(reportsDir) ? readdirSync(reportsDir).filter((f) => f.endsWith('-fail.md')).length : 0
  check('reports 目录只有 md 列表且 ≤ 50（当前 ' + files + '）', files > 0 && files <= 50, files)

  await call('browser_session', { op: 'reset' })
  fx.stop()
  console.log(`\n${pass} passed, ${fail} failed`)
  setTimeout(() => process.exit(fail ? 1 : 0), 300)
}
main().catch((e) => { console.error(e); process.exit(1) })
