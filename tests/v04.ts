/**
 * v0.4 新功能冒烟（U6–U10）：
 *  U6 跨域 iframe（OOPIF）：快照能看到、点击/填写生效
 *  U7 会话持久化：save/restore/forget（storageState + tabs）
 *  U8 wait(selector/url/response/js) + clickAt/moveTo + browser_inspect
 *  U9 截图：clip/grid/zoom + annotate
 *  U10 trace tail + browser_trace 工具
 * 用法：bun run tests/v04.ts
 */
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { existsSync } from 'node:fs'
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
  const txt = (v: any) => (typeof v === 'string' ? v : (v && v.text) || '')
  const S = 'v04-' + Date.now().toString(36)
  const exec = { agent: { session: { id: S } }, signal: new AbortController().signal }

  console.log('1) U6 跨域 iframe（OOPIF）')
  const o = txt(await tools.get('browser_open').execute({ url: `${fx.url}/oopif` }, exec))
  check('打开跨域 iframe 页', o.includes('外页'), o.slice(0, 120))
  check('快照能看到跨域 iframe 内的标题', o.includes('跨域子页'), o.slice(0, 400))
  check('快照能看到跨域 iframe 内的按钮与输入框', /button "内层按钮"/.test(o) && /textbox/.test(o), o.slice(0, 500))
  const ibtn = (o.match(/@e\d+ button "内层按钮"/) ?? [''])[0].split(' ')[0]
  const iinp = (o.match(/@e\d+ textbox[^\n]*/) ?? [''])[0].split(' ')[0]
  const oact = txt(await tools.get('browser_act').execute({ steps: [{ type: 'click', ref: ibtn }, { type: 'fill', ref: iinp, text: '跨域输入OK' }] }, exec))
  check('跨域 iframe 内 click+fill 成功', oact.includes('动作完成'), oact.slice(0, 300))
  const oclickSnap = txt(await tools.get('browser_snapshot').execute({ detail: 'full' }, exec))
  check('跨域 iframe 内点击回调生效（内层已点击）', oclickSnap.includes('内层已点击'), oclickSnap.slice(0, 500))
  check('跨域 iframe 内 fill 值生效', oact.includes('跨域输入OK'), oact.slice(0, 400))
  const orel = txt(await tools.get('browser_act').execute({ steps: [{ type: 'click', ref: ibtn }] }, exec))
  check('重复点击（同一 ref）仍可用或明确重绑', orel.includes('动作完成') || orel.includes('STALE_REF'), orel.slice(0, 160))

  console.log('2) U7 会话持久化 save/restore/forget')
  const pid = `persist-${Date.now().toString(36)}`
  const pexec = { agent: { session: { id: pid } }, signal: new AbortController().signal }
  await tools.get('browser_open').execute({ url: `${fx.url}/s1` }, pexec)
  await jpost('/ai-browser/cmd', { sessionId: pid, action: 'confirmSensitive', value: false })
  await tools.get('browser_eval').execute({ code: "document.cookie='aibtest=1; path=/'; localStorage.setItem('aibk','aibv'); 'ok'" }, pexec)
  await jpost('/ai-browser/cmd', { sessionId: pid, action: 'confirmSensitive', value: true })
  const sv = txt(await tools.get('browser_session').execute({ op: 'save' }, pexec))
  check('session save 成功', /已保存|saved/.test(sv), sv.slice(0, 120))
  await tools.get('browser_session').execute({ op: 'reset' }, pexec)
  const rs = txt(await tools.get('browser_session').execute({ op: 'restore' }, pexec))
  check('session restore 成功（恢复标签）', /恢复|restored/.test(rs), rs.slice(0, 200))
  const st2 = txt(await tools.get('browser_session').execute({ op: 'status' }, pexec))
  check('restore 后会话存在且有标签', /tabs|标签/.test(st2), st2.slice(0, 200))
  await jpost('/ai-browser/cmd', { sessionId: pid, action: 'confirmSensitive', value: false })
  const ck: any = await tools.get('browser_eval').execute({ code: "JSON.stringify({c: document.cookie, l: localStorage.getItem('aibk')})" }, pexec)
  const ckT = txt(ck)
  check('restore 恢复 cookie 与 localStorage', ckT.includes('aibtest=1') && ckT.includes('aibv'), ckT.slice(0, 200))
  await jpost('/ai-browser/cmd', { sessionId: pid, action: 'confirmSensitive', value: true })
  const fg = txt(await tools.get('browser_session').execute({ op: 'forget' }, pexec))
  check('session forget 成功', /删除|forget|清除|忘记/.test(fg), fg.slice(0, 120))
  await tools.get('browser_session').execute({ op: 'reset' }, pexec)

  console.log('3) U8 wait(selector/url/js) + moveTo + browser_inspect')
  await tools.get('browser_open').execute({ url: `${fx.url}/s1` }, exec)
  const w1 = txt(await tools.get('browser_wait').execute({ for: 'selector', selector: 'h1' } as any, exec))
  check('wait selector 满足', w1.includes('已满足'), w1.slice(0, 100))
  const w2 = txt(await tools.get('browser_wait').execute({ for: 'url', url: '/s1' } as any, exec))
  check('wait url 满足', w2.includes('已满足'), w2.slice(0, 100))
  const w3 = txt(await tools.get('browser_wait').execute({ for: 'js', js: 'document.title.length > 0' } as any, exec))
  check('wait js 满足', w3.includes('已满足'), w3.slice(0, 100))
  const w4 = txt(await tools.get('browser_wait').execute({ for: 'selector', selector: '#nope-xyz', timeout_ms: 400 } as any, exec))
  check('wait selector 超时报告', w4.includes('超时'), w4.slice(0, 100))
  const sn: any = await tools.get('browser_snapshot').execute({ detail: 'outline' }, exec)
  const linkRef = (String(sn).match(/@e\d+ link /) ?? [''])[0].split(' ')[0]
  const insp = txt(await tools.get('browser_inspect').execute({ ref: linkRef }, exec))
  check('browser_inspect 返回属性与推荐选择器', /selector/.test(insp) && /@e\d+|role/.test(insp), insp.slice(0, 200))
  const ca = txt(await tools.get('browser_act').execute({ steps: [{ type: 'moveTo', x: 10, y: 10 } as any] }, exec))
  check('moveTo 坐标动作成功', ca.includes('动作完成'), ca.slice(0, 120))

  console.log('4) U9 截图：clip/grid + annotate')
  const shot1: any = await tools.get('browser_shot').execute({ annotate: true, clip: { x: 0, y: 0, w: 200, h: 100 } } as any, exec)
  const shotPath = String(txt(shot1)).match(/（文件路径）([^\n]+)/)?.[1] ?? ''
  check('shot clip 成功并落盘', /截图已保存/.test(txt(shot1)) && shotPath !== '' && existsSync(shotPath), txt(shot1).slice(0, 160))
  const shot2: any = await tools.get('browser_shot').execute({ grid: true } as any, exec)
  check('shot grid 成功', /截图已保存/.test(txt(shot2)), txt(shot2).slice(0, 120))

  console.log('5) U10 trace + browser_trace')
  const tr = txt(await tools.get('browser_trace').execute({ tail: 5 }, exec))
  check('browser_trace 返回最近 trace 条目', tr.length > 20 && /page\.|session\.|panel\./.test(tr), tr.slice(0, 200))

  await tools.get('browser_session').execute({ op: 'reset' }, exec)
  srv.close(); fx.stop()
  console.log(`\n${pass} passed, ${fail} failed`)
  setTimeout(() => process.exit(fail ? 1 : 0), 300)
}
main().catch((e) => { console.error(e); process.exit(1) })
