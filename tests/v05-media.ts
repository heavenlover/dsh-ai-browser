/**
 * v0.5 补丁：媒体信息读取（browser_media）+ 浏览器会话下载（browser_download）
 * 背景：页面里播放的音频地址来自运行时资源请求（带 sign= 的 /d/本地/music/…），不在公开设置接口里；
 *       且用 shell 的 curl.exe 下载会遇到 schannel TLS 错误。browser_media 把「运行时能找到的媒体地址」都列出来，
 *       browser_download 用浏览器自己的会话 fetch 下载。
 * 用法：bun run tests/v05-media.ts
 */
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { existsSync, readFileSync, statSync } from 'node:fs'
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
  const S = 'v05media-' + Date.now().toString(36)
  const exec = { agent: { session: { id: S } }, signal: new AbortController().signal }

  console.log('1) 注册 browser_media / browser_download')
  check('注册了 browser_media', tools.has('browser_media'))
  check('注册了 browser_download', tools.has('browser_download'))
  check('工具总数 = 32', tools.size === 32, tools.size)

  console.log('2) 打开 /media-page：从 DOM 发现媒体（audio/video/img/data-src）')
  await tools.get('browser_open').execute({ url: `${fx.url}/media-page` }, exec)
  const m1 = txt(await tools.get('browser_media').execute({}, exec))
  check('发现蓝牙签名音频（Blueming-IU.mp3?sign=abc123）', /Blueming-IU\.mp3\?sign=abc123/.test(m1), m1.slice(0, 500))
  check('该地址是绝对 URL（http://...）', /audio\s+http:\/\/[^\s]+\/d\/[^\s]*Blueming-IU\.mp3/.test(m1), m1.slice(0, 500))
  check('标为 audio', /audio\s+http:\/\/[^\s]*Blueming-IU/.test(m1), m1.slice(0, 500))
  check('发现 video（movie.mp4）', /video\s+http:\/\/[^\s]*movie\.mp4/.test(m1), m1.slice(0, 600))
  check('发现 image（pixel.png）', /image\s+http:\/\/[^\s]*pixel\.png/.test(m1), m1.slice(0, 600))
  check('发现 data-src 里的 Always Online 音频', /Always Online-林俊杰\.mp3/.test(decodeURIComponent(m1)), decodeURIComponent(m1).slice(0, 900))
  check('包在 untrusted 围栏里', /<untrusted-page-content source="media">/.test(m1), m1.slice(0, 80))

  console.log('3) 点击播放 → 运行时出现音频请求（net 观察）')
  const snap = txt(await tools.get('browser_snapshot').execute({ detail: 'outline' }, exec))
  const play = (snap.match(/@e\d+ button "播放"/) ?? [''])[0].split(' ')[0]
  await tools.get('browser_act').execute({ steps: [{ type: 'click', ref: play }] }, exec)
  await sleep(500)
  const m2 = txt(await tools.get('browser_media').execute({ kinds: ['audio'], limit: 50 }, exec))
  check('media 仍能看到两首音频', /Blueming-IU\.mp3/.test(decodeURIComponent(m2)) && /Always Online-林俊杰\.mp3/.test(decodeURIComponent(m2)), decodeURIComponent(m2).slice(0, 600))

  console.log('4) kinds 过滤')
  const onlyImg = txt(await tools.get('browser_media').execute({ kinds: ['image'] }, exec))
  check('kinds=[image] 只返回图片（含 pixel.png，不含 mp3）', /pixel\.png/.test(onlyImg) && !/\.mp3/.test(onlyImg), onlyImg.slice(0, 400))

  console.log('5) browser_download：用浏览器会话下载（页面内 fetch）')
  const d1 = txt(await tools.get('browser_download').execute({ url: `${fx.url}/d/本地/music/Blueming-IU.mp3?sign=abc123` }, exec))
  const p1 = d1.match(/已下载：([^（]+)（(\d+) 字节/)?.[1]?.trim() ?? ''
  const b1 = d1.match(/（(\d+) 字节/)?.[1] ?? ''
  check('browser_download 返回已下载', /已下载：/.test(d1), d1.slice(0, 200))
  check('文件落盘且字节数一致', p1 !== '' && existsSync(p1) && String(statSync(p1).size) === b1, { p1, b1, d1: d1.slice(0, 200) })
  check('内容像 ID3 头（ID3）', p1 !== '' && readFileSync(p1).subarray(0, 3).toString() === 'ID3', p1)
  check('默认保存到 <data>/downloads', p1.includes('downloads'), p1)
  // 带 sign 的 URL 也能下（同源）
  const d2 = txt(await tools.get('browser_download').execute({ url: `${fx.url}/video/movie.mp4`, filename: 'movie.mp4' }, exec))
  check('download 视频 URL 成功（movie.mp4）', /已下载：/.test(d2) && /movie\.mp4/.test(d2), d2.slice(0, 200))

  console.log('6) 错误处理')
  const e1 = await tools.get('browser_download').execute({ url: 'file:///etc/passwd' }, exec).then((v: any) => txt(v)).catch((e: any) => 'ERR ' + String(e?.code ?? ''))
  check('非 http(s) URL 被拒绝', /ERR|BLOCKED|只允许/.test(e1), String(e1).slice(0, 120))

  await tools.get('browser_session').execute({ op: 'reset' }, exec)
  fx.stop()
  console.log(`\n${pass} passed, ${fail} failed`)
  setTimeout(() => process.exit(fail ? 1 : 0), 300)
}
main().catch((e) => { console.error(e); process.exit(1) })
