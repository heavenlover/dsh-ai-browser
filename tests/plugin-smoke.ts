/**
 * 插件壳冒烟：用最小模拟 ctx（与 DSH Cordis 插件接口同形）加载 packages/plugin/src/index.ts，
 * 检查：工具注册数、命令注册、提示段装配、内嵌技能、工具实际执行到 daemon。
 *
 * 用法：bun run tests/plugin-smoke.ts
 */
import { spawn } from 'node:child_process'
import { join } from 'node:path'

const ROOT = join(import.meta.dir, '..')
let pass = 0
let fail = 0
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) { pass++; console.log(`  ✓ ${name}`) } else { fail++; console.log(`  ✗ ${name}${detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 300) : ''}`) }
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

async function main() {
  const fx = await startFixture()
  const mod = await import('../packages/plugin/src/index.ts')
  check('导出 name/inject/apply', mod.name === 'dsh-ai-browser' && Array.isArray(mod.inject) && typeof mod.apply === 'function', { name: mod.name, inject: mod.inject })

  const registeredTools = new Map<string, any>()
  const registeredCommands = new Map<string, any>()
  const registeredSkills: any[] = []
  const promptHooks: Function[] = []
  const disposers: Array<() => void> = []

  // 模拟 Cordis：读取未 declare inject 的服务属性（ctx.webServer）会抛错；
  // ctx.inject(['webServer'], cb) 记录回调，等测试稍后触发（webServer 晚就绪）。
  const injectCalls: string[][] = []
  const injectCallbacks: Array<() => void> = []
  const routeRegs: any[] = []
  const ctx: any = {
    effect(fn: () => any) { const d = fn(); if (typeof d === 'function') disposers.push(d) },
    tools: { register(def: any) { registeredTools.set(def.name, def); return () => registeredTools.delete(def.name) } },
    commands: { register(def: any) { registeredCommands.set(def.name, def); return () => registeredCommands.delete(def.name) } },
    get(name: string) {
      if (name === 'skills') return { register(def: any) { registeredSkills.push(def); return () => {} } }
      return undefined
    },
    inject(names: string[], cb: (scoped: any) => any) {
      injectCalls.push(names)
      if (names.includes('webServer')) {
        injectCallbacks.push(() => cb({ get: (n: string) => (n === 'webServer' ? { register: (o: any) => { routeRegs.push(o); return () => {} } } : undefined), effect: (fn: any) => fn() }))
      }
      return { dispose() {} }
    },
    on(event: string, fn: Function) { if (event === 'system-prompt/assemble') promptHooks.push(fn) },
    logger: { warn: (m: string) => console.log('  [warn]', m), info: () => {} },
  }
  Object.defineProperty(ctx, 'webServer', { get() { throw new Error('cannot get property "webServer" without inject') } })
  mod.apply(ctx, { home: join(ROOT, '.data') })
  check('apply 在未注入 webServer（属性读取抛错）时不抛异常', true)
  check("用 ctx.inject(['webServer'], ...) 等 webServer 就绪", injectCalls.some((n) => n.includes('webServer')), injectCalls)
  check('webServer 未就绪前没有注册 /ai-browser 路由', routeRegs.length === 0, routeRegs.length)
  for (const cb of injectCallbacks) cb()
  check('webServer 就绪后注册了 /ai-browser 路由（prefix）', routeRegs.length === 1 && routeRegs[0].path === '/ai-browser' && typeof routeRegs[0].handler === 'function', routeRegs.map((r) => r.path))

  check("注册了 19 个 browser_* 工具", registeredTools.size === 19, [...registeredTools.keys()])
  check('注册了 /browser 命令', registeredCommands.has('browser'))
  check('注册了内嵌技能 ai-browser', registeredSkills.some((s) => s.name === 'ai-browser' && String(s.content).includes('browser_act')), registeredSkills.map((s) => s.name))
  check('注册了 system-prompt/assemble 钩子', promptHooks.length === 1)

  // 工具执行（带模拟 exec：exec.agent.session.id + signal）
  const S = 'plugin-smoke-' + Date.now().toString(36)
  const exec = { agent: { session: { id: S } }, signal: new AbortController().signal }
  const open = registeredTools.get('browser_open')
  const r1: any = await open.execute({ url: `${fx.url}/s1` }, exec)
  check('browser_open 实际执行到 daemon', typeof r1 === 'string' && r1.includes('夹具：简单页') && r1.includes('@e'), String(r1).slice(0, 200))
  check('输出带不可信围栏', r1.includes('<untrusted-page-content'))

  // 取 ref 并 act
  const refs = Object.fromEntries([...r1.matchAll(/@e(\d+) (\w+) "([^"]*)"/g)].map((m) => [`${m[2]}|${m[3]}`, `@e${m[1]}`]))
  const btn = refs['button|点我']
  check('快照里解析出按钮 ref', !!btn, refs)
  const act = registeredTools.get('browser_act')
  const r2: any = await act.execute({ steps: [{ type: 'click', ref: btn }] }, exec)
  check('browser_act 返回 diff 与新快照', typeof r2 === 'string' && r2.includes('动作完成') && r2.includes('已点击'), String(r2).slice(0, 300))

  // 失败路径
  const r3: any = await act.execute({ steps: [{ type: 'click', ref: '@e999' }] }, exec)
  check('失败提示 STALE_REF 并给出下一步', typeof r3 === 'string' && r3.includes('STALE_REF') && r3.includes('browser_snapshot'), String(r3).slice(0, 200))

  // read / find
  const read: any = await registeredTools.get('browser_read').execute({ mode: 'text' }, exec)
  check('browser_read 返回正文', typeof read === 'string' && read.includes('这是第一段文字'))
  const find: any = await registeredTools.get('browser_find').execute({ query: '第二个' }, exec)
  check('browser_find 返回 @eN 引用', typeof find === 'string' && /@e\d+ link/.test(find), String(find).slice(0, 200))

  // 提示段装配（此时 rpc 已连接，应带动态状态行）
  const assembled = await promptHooks[0]({}, { agent: { session: { id: S } } }, async () => ({ sections: [] }))
  const secNames = assembled.sections.map((s: any) => s.name)
  check('提示段含 ai-browser 静态段', secNames.includes('ai-browser'))
  check('提示段含 ai-browser-state 动态段', secNames.includes('ai-browser-state'), secNames)
  const stateSec = assembled.sections.find((s: any) => s.name === 'ai-browser-state')
  check('动态段包含当前 URL', !!stateSec && stateSec.text.includes('/s1') && typeof stateSec.order === 'number', stateSec?.text)

  // 命令
  const cmd = registeredCommands.get('browser')
  const c1 = await cmd.handler({ rawInput: 'status', agent: { session: { id: S } } })
  check('/browser status 返回会话状态', c1.kind === 'success' && c1.text.includes('标签'), c1)

  // 断开/清理
  await registeredTools.get('browser_session').execute({ op: 'reset' }, exec)
  for (const d of disposers) { try { d() } catch { /* ignore */ } }
  // 插件里的 rpc 连接保持打开；关闭以便进程退出
  const clientMod = await import('@dsh-ai-browser/client')
  void clientMod
  fx.stop()
  console.log(`\n${pass} passed, ${fail} failed`)
  // 强制退出（插件内 rpc WebSocket 仍打开）
  setTimeout(() => process.exit(fail ? 1 : 0), 200)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
