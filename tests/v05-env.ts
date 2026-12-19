/**
 * v0.5 环境模拟（U13）：browser_env（viewport / user_agent / locale / timezone / color_scheme / offline / throttle / http_auth）
 * 用法：bun run tests/v05-env.ts
 */
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { join } from 'node:path'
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
  // 额外起一个需要 HTTP Basic Auth 的 server
  const authSrv = createServer((req, res) => {
    const h = req.headers['authorization'] ?? ''
    const ok = h === 'Basic ' + Buffer.from('alice:secret').toString('base64')
    if (!ok) { res.writeHead(401, { 'www-authenticate': 'Basic realm="t"', 'content-type': 'text/html' }); res.end('auth required'); return }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end('<!doctype html><title>auth-ok</title><h1>已通过认证</h1>')
  })
  await new Promise<void>((r) => authSrv.listen(0, '127.0.0.1', r))
  const authBase = `http://127.0.0.1:${(authSrv.address() as any).port}`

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
  const S = 'v05env-' + Date.now().toString(36)
  const exec = { agent: { session: { id: S } }, signal: new AbortController().signal }
  const { client: helper } = await connect({ home: HOME, noSpawn: true })
  const ev = async (code: string) => {
    const r: any = await helper.call('page.eval', { sessionId: S, code, approved: true })
    return String(r?.value ?? '')
  }

  console.log('1) 注册 + 无参数读取当前环境')
  check('注册了 browser_env', tools.has('browser_env'))
  await tools.get('browser_open').execute({ url: `${fx.url}/s1` }, exec)
  const e0 = txt(await tools.get('browser_env').execute({}, exec))
  check('返回视口 1280×800', /视口: 1280×800/.test(e0), e0.slice(0, 200))
  check('返回 UA / locale / timezone / colorScheme', /UA:/.test(e0) && /locale:/.test(e0) && /timezone:/.test(e0) && /colorScheme:/.test(e0), e0.slice(0, 300))

  console.log('2) viewport')
  const e1 = txt(await tools.get('browser_env').execute({ viewport: { width: 480, height: 800 } }, exec))
  check('设置后返回 480×800', /视口: 480×800/.test(e1), e1.slice(0, 160))
  check('页面 innerWidth = 480', (await ev('innerWidth')).trim() === '480', await ev('innerWidth'))
  const snap1 = txt(await tools.get('browser_snapshot').execute({ detail: 'outline' }, exec))
  check('快照状态行视口也变为 480×800', /视口 480×800/.test(snap1), snap1.slice(0, 200))

  console.log('3) user_agent')
  await tools.get('browser_env').execute({ user_agent: 'AIB-Test-UA/1.0' }, exec)
  check('navigator.userAgent 含自定义 UA', /AIB-Test-UA\/1\.0/.test(await ev('navigator.userAgent')), await ev('navigator.userAgent'))

  console.log('4) color_scheme')
  await tools.get('browser_env').execute({ color_scheme: 'dark' }, exec)
  check('prefers-color-scheme: dark 为真', (await ev("matchMedia('(prefers-color-scheme: dark)').matches")).trim() === 'true', await ev("matchMedia('(prefers-color-scheme: dark)').matches"))
  const e2 = txt(await tools.get('browser_env').execute({ color_scheme: 'light' }, exec))
  check('切回 light 后 colorScheme=light', /colorScheme: light/.test(e2), e2.slice(0, 200))
  check('matchMedia dark 为假', (await ev("matchMedia('(prefers-color-scheme: dark)').matches")).trim() === 'false', await ev("matchMedia('(prefers-color-scheme: dark)').matches"))

  console.log('5) timezone / locale')
  const e3 = txt(await tools.get('browser_env').execute({ timezone: 'America/New_York' }, exec))
  check('timezone 变为 America/New_York', /timezone: America\/New_York/.test(e3), e3.slice(0, 200))
  check('页面 Intl 时区是 America/New_York', /America\/New_York/.test(await ev('Intl.DateTimeFormat().resolvedOptions().timeZone')), await ev('Intl.DateTimeFormat().resolvedOptions().timeZone'))
  const e4 = txt(await tools.get('browser_env').execute({ locale: 'en-US' }, exec))
  check('locale 变为 en-US', /locale: en-US/.test(e4), e4.slice(0, 200))

  console.log('6) offline：断网后导航失败，恢复后可访问')
  await tools.get('browser_env').execute({ offline: true }, exec)
  const offErr: any = await tools.get('browser_open').execute({ url: `${fx.url}/s2` }, exec).then((v: any) => txt(v)).catch((e: any) => 'ERR ' + String(e?.message ?? e).slice(0, 200))
  check('offline=true 后打开新页面失败/报错', /ERR|失败|ERR_|net::|网络/.test(offErr), String(offErr).slice(0, 200))
  const e5 = txt(await tools.get('browser_env').execute({ offline: false }, exec))
  check('offline 恢复为 false', /offline: false/.test(e5), e5.slice(0, 200))
  const back = txt(await tools.get('browser_open').execute({ url: `${fx.url}/s2` }, exec))
  check('offline=false 后可正常打开页面', /第二页/.test(back), back.slice(0, 160))

  console.log('7) throttle：限速下页面仍能完成（只是慢）')
  await tools.get('browser_env').execute({ throttle: { downloadKbps: 500, uploadKbps: 500, latencyMs: 50 } }, exec)
  const e6 = txt(await tools.get('browser_env').execute({}, exec))
  check('返回 throttle 配置', /throttle:/.test(e6) && /500/.test(e6), e6.slice(0, 200))
  const tb = txt(await tools.get('browser_open').execute({ url: `${fx.url}/s1` }, exec))
  check('限速下页面仍可打开（简单页）', /简单页面/.test(tb), tb.slice(0, 160))
  // 还原：throttle 0 即不限制
  await tools.get('browser_env').execute({ throttle: {} }, exec)

  console.log('8) http_auth：Basic Auth')
  const e7 = txt(await tools.get('browser_env').execute({ http_auth: { username: 'alice', password: 'secret' } }, exec))
  check('httpAuth 状态为 true', /httpAuth: true/.test(e7), e7.slice(0, 200))
  const au = txt(await tools.get('browser_open').execute({ url: `${authBase}/` }, exec))
  check('HTTP Basic Auth 通过（已通过认证）', /已通过认证/.test(au), au.slice(0, 200))
  const e8 = txt(await tools.get('browser_env').execute({ clear_http_auth: true }, exec))
  check('clear_http_auth 后 httpAuth=false', /httpAuth: false/.test(e8), e8.slice(0, 200))

  console.log('9) 还原默认环境（viewport/UA/时区）')
  await tools.get('browser_env').execute({ viewport: { width: 1280, height: 800 }, color_scheme: 'light' }, exec)
  const e9 = txt(await tools.get('browser_env').execute({}, exec))
  check('viewport 还原 1280×800', /视口: 1280×800/.test(e9), e9.slice(0, 160))

  await tools.get('browser_session').execute({ op: 'reset' }, exec)
  helper.close()
  authSrv.close(); fx.stop()
  console.log(`\n${pass} passed, ${fail} failed`)
  setTimeout(() => process.exit(fail ? 1 : 0), 300)
}
main().catch((e) => { console.error(e); process.exit(1) })
