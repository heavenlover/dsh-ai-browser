/**
 * 打包产物（lib/index.js）冒烟：用户报过 "resolveDaemonEntry is not defined"，根因是 lib 与 src 不同步。
 * 这个测试加载编译后的 packages/plugin/lib/index.js（不是 src），在模拟 DSH ctx 下走 browser_open，
 * 验证内联进 lib 的 resolveDaemonEntry / resolveRuntime / ensureDaemon 能真正拉起 daemon。
 *
 * 两种运行时各跑一遍（若环境里都有）：
 *   - 当前进程（bun）
 *   - DSH 自带 node 24（~/.dsh/dsh-runtimes/.../node.exe），模拟 DSH 桌面端的 node 宿主
 * 用法：bun run tests/lib-smoke.ts
 */
import { spawn, execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(import.meta.dir, '..')
const HOME = join(ROOT, '.data')
const LIB = join(ROOT, 'packages/plugin/lib/index.js')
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

/** 在给定运行时里跑一段脚本文本，返回 stdout。 */
function runNode(nodeBin: string, script: string, env: Record<string, string>): string {
  try {
    return execFileSync(nodeBin, ['--input-type=module', '-e', script], { env: { ...process.env, ...env }, encoding: 'utf8', timeout: 90000, windowsHide: true })
  } catch (e: any) {
    return 'ERR ' + String(e?.stdout ?? '') + String(e?.stderr ?? e?.message ?? e).slice(0, 800)
  }
}

async function main() {
  console.log('1) lib/index.js 与 src 同步（含 resolveDaemonEntry 定义）')
  const lib = readFileSync(LIB, 'utf8')
  check('lib 存在且非空', lib.length > 10000, lib.length)
  check('lib 里定义了 resolveDaemonEntry（出现在调用点之外）', /function resolveDaemonEntry\s*\(/.test(lib), (lib.match(/resolveDaemonEntry/g) ?? []).length)
  check('lib 里有 resolveRuntime / globDshNode', /function resolveRuntime\s*\(/.test(lib) && /function globDshNode\s*\(/.test(lib))
  check('lib 里没有残留的未定义 webServer 直接读取（try/catch 包裹）', /try\s*\{\s*ws = ctx\.webServer;?\s*\}\s*catch/.test(lib), lib.includes('ws = ctx.webServer'))

  const fx = await startFixture()
  const simScript = (url: string) => `
    process.env.AIB_ROOT = ${JSON.stringify(ROOT)}
    process.env.AIB_HEADLESS = '1'
    const mod = await import(${JSON.stringify('file:///' + LIB.replace(/\\/g, '/'))})
    const tools = new Map()
    let routeCount = 0
    const ctx = {
      effect(fn) { try { fn() } catch {} },
      tools: { register(d) { tools.set(d.name, d); return () => {} } },
      commands: { register() { return () => {} } },
      get(n) { if (n === 'webServer') return { register() { routeCount++; return () => {} } }; return undefined },
      inject(names, cb) { if (names.includes('webServer')) cb({ get: () => ({ register() { routeCount++; return () => {} } }), effect: (f) => f() }); return { dispose() {} } },
      on() {}, logger: { warn: console.warn, info() {} },
    }
    mod.apply(ctx, { root: ${JSON.stringify(ROOT)} })
    const exec = { agent: { session: { id: 'lib-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6) } }, signal: new AbortController().signal }
    try {
      const r = await tools.get('browser_open').execute({ url: ${JSON.stringify(url)} }, exec)
      console.log('OPEN_OK ' + (typeof r === 'string' && r.includes(${JSON.stringify('夹具：')}) ? 'title-ok' : String(r).slice(0, 80).replace(/\\n/g, ' ')))
    } catch (e) {
      console.log('OPEN_ERR ' + (e && e.code || '') + ' ' + String(e && e.message || e).slice(0, 300))
    }
    await tools.get('browser_session').execute({ op: 'reset' }, exec).catch(() => {})
    console.log('TOOLS ' + tools.size)
    process.exit(0)
  `

  console.log('2) 当前运行时（bun）加载 lib 并 browser_open')
  const outBun = runNode(process.execPath, simScript(`${fx.url}/s1`), { AIB_HOME: HOME })
  check('bun: browser_open 成功（自动拉起 daemon）', /OPEN_OK title-ok/.test(outBun), outBun.slice(0, 300))
  check('bun: 15 个工具注册', /TOOLS 15/.test(outBun), outBun.slice(-200))

  console.log('3) DSH 自带 node 24 加载 lib 并 browser_open（模拟 DSH 桌面端 node 宿主）')
  // 停掉 bun 拉起的 daemon，强制 node 自己再拉起一次
  try { execFileSync(process.execPath, ['run', join(ROOT, 'packages/cli/src/main.ts'), 'daemon', 'stop'], { timeout: 15000, stdio: 'ignore' }) } catch { /* ignore */ }
  await new Promise((r) => setTimeout(r, 1500))
  const dshHome = process.env.DSH_HOME || join(process.env.USERPROFILE || process.env.HOME || '.', '.dsh')
  const rtDir = join(dshHome, 'dsh-runtimes')
  let node24: string | undefined
  for (const d of existsSync(rtDir) ? (await import('node:fs')).readdirSync(rtDir) : []) {
    for (const c of [join(rtDir, d, 'dependencies', 'node', 'bin', 'node.exe'), join(rtDir, d, 'dependencies', 'node', 'bin', 'node')]) if (existsSync(c)) node24 = c
  }
  if (!node24) {
    console.log('  (skip) 未找到 DSH 自带 node')
  } else {
    const outNode = runNode(node24, simScript(`${fx.url}/s1`), { AIB_HOME: HOME })
    check('node24: browser_open 成功（resolveRuntime 选了 node）', /OPEN_OK title-ok/.test(outNode), outNode.slice(0, 400))
    check('node24: 15 个工具注册', /TOOLS 15/.test(outNode), outNode.slice(-200))
  }
  try { execFileSync(process.execPath, ['run', join(ROOT, 'packages/cli/src/main.ts'), 'daemon', 'stop'], { timeout: 15000, stdio: 'ignore' }) } catch { /* ignore */ }
  fx.stop()
  console.log(`\n${pass} passed, ${fail} failed`)
  setTimeout(() => process.exit(fail ? 1 : 0), 300)
}
main().catch((e) => { console.error(e); process.exit(1) })
