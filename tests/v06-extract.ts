/**
 * v0.6 U26：语义数据抽取（browser_extract：jsonld / meta / feeds / tables / table / fields + save）
 * 用法：bun run tests/v06-extract.ts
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
  const S = 'v06ext-' + Date.now().toString(36)
  const exec = { agent: { session: { id: S } }, signal: new AbortController().signal }
  const call = (n: string, args: any) => tools.get(n).execute(args, exec)
  const raw = async (method: string, params: any) => {
    // 直接走 page.extract（看结构化返回值），与插件输出并用
    const cArg = txt(await call('browser_extract', { ...params }))
    return cArg
  }
  const exportsDir = join(HOME, 'exports')

  console.log('1) 打开 /product 并注册检查')
  check('注册了 browser_extract', tools.has('browser_extract'))
  await call('browser_open', { url: `${fx.url}/product` })

  console.log('2) jsonld：Product + @graph 展开 + 坏 JSON 计数')
  const j = txt(await call('browser_extract', { op: 'jsonld' }))
  check('输出在 untrusted 围栏内', /<untrusted-page-content source="extract">/.test(j), j.slice(0, 120))
  check('包含 Product 名称 机械键盘', /机械键盘/.test(j), j.slice(0, 600))
  check('包含 offers.price 399.00', /399\.00/.test(j), j.slice(0, 800))
  check('包含 aggregateRating ratingValue 4.6', /4\.6/.test(j), j.slice(0, 800))
  check('@graph 展开：WebSite + BreadcrumbList', /WebSite/.test(j) && /BreadcrumbList/.test(j), j.slice(0, 1500))
  check('坏 JSON-LD 计入 invalid: 1', /"invalid": 1/.test(j), j.slice(0, 400))

  console.log('3) meta：title/description/canonical/og/twitter/alternates/icons')
  const m = txt(await call('browser_extract', { op: 'meta' }))
  check('title', /夹具：商品页/.test(m), m.slice(0, 300))
  check('description', /一个用于测试抽取的商品页面/.test(m), m.slice(0, 400))
  check('canonical 绝对化', /"canonical": "http:\/\/127\.0\.0\.1:\d+\/product"/.test(m), m.slice(0, 600))
  check('lang zh-CN', /"lang": "zh-CN"/.test(m), m.slice(0, 500))
  check('og:title / og:image / og:type', /"title": "测试商品"/.test(m) && /og\.png/.test(m) && /"type": "product"/.test(m), m.slice(0, 900))
  check('twitter card', /"card": "summary_large_image"/.test(m), m.slice(0, 900))
  check('alternates 含 hreflang en', /hreflang.*en/.test(m), m.slice(0, 1200))
  check('icons 含 /pixel.png', /pixel\.png/.test(m), m.slice(0, 1200))

  console.log('4) feeds')
  const f = txt(await call('browser_extract', { op: 'feeds' }))
  check('feeds 含 /feed.xml（rss）', /feed\.xml/.test(f) && /rss/.test(f), f.slice(0, 500))
  check('feeds 标题 Feed', /"title": "Feed"/.test(f), f.slice(0, 500))

  console.log('5) tables 概览 + table 全量')
  const t = txt(await call('browser_extract', { op: 'tables' }))
  check('表格概览：1 张表、2 行数据、3 列', /"caption": "规格"/.test(t) && /"rows": 2/.test(t) && /"cols": 3/.test(t), t.slice(0, 500))
  const t0 = txt(await call('browser_extract', { op: 'table', index: 0 }))
  check('table headers 参数/值/备注', /"headers"/.test(t0) && /参数/.test(t0) && /备注/.test(t0), t0.slice(0, 600))
  check('table rows 含 连接/蓝牙/双模 与 重量/520g', /蓝牙/.test(t0) && /520g/.test(t0) && /双模/.test(t0), t0.slice(0, 800))
  let tBad = ''
  try { tBad = txt(await call('browser_extract', { op: 'table', index: 5 })) } catch (e: any) { tBad = String(e?.message ?? e) }
  check('table 越界给明确错误', /没有第 5 个表格|共 1 个|NOT_FOUND/.test(tBad), tBad.slice(0, 300))

  console.log('6) fields：按选择器抽两个卡片（text / href / regex）')
  const fld = txt(await call('browser_extract', { op: 'fields', within: '.cards', fields: {
    title: { selector: '.title' }, price: { selector: '.price', regex: '/\\d+(?:\\.\\d+)?/' }, href: { selector: '.buy', attr: 'href' },
  } }))
  check('fields 两行 rows', /"rows"/.test(fld) && /键盘/.test(fld) && /鼠标/.test(fld), fld.slice(0, 800))
  check('price 正则抽到 12.50 / 88.00', /12\.50/.test(fld) && /88\.00/.test(fld), fld.slice(0, 800))
  check('href 绝对化（/buy?sku=K1）', /buy\?sku=K1/.test(fld) && /buy\?sku=M2/.test(fld), fld.slice(0, 900))
  check('counts：每个字段 2 个', /"title": 2/.test(fld) && /"price": 2/.test(fld) && /"href": 2/.test(fld), fld.slice(0, 800))
  const fldAll = txt(await call('browser_extract', { op: 'fields', fields: { links: { selector: 'a', attr: 'href', all: true } } }))
  check('all:true → 数组', /"links"/.test(fldAll) && /\[/.test(fldAll.slice(fldAll.indexOf('links') - 20)), fldAll.slice(0, 800))
  let fldBad = ''
  try { fldBad = txt(await call('browser_extract', { op: 'fields', fields: { x: { selector: '[[' } } })) } catch (e: any) { fldBad = String(e?.message ?? e) }
  check('坏选择器 → BAD_PARAMS 指出字段名', /bad selector/.test(fldBad) && /x/.test(fldBad), fldBad.slice(0, 300))
  let fldNone = ''
  try { fldNone = txt(await call('browser_extract', { op: 'fields', within: '.nonexistent', fields: { a: { selector: 'a' } } })) } catch (e: any) { fldNone = String(e?.message ?? e) }
  check('within 找不到 → 明确错误', /within not found|找不到/.test(fldNone), fldNone.slice(0, 300))

  console.log('7) save：json 落盘 <data>/exports/ 与 csv 落盘')
  try { rmSync(exportsDir, { recursive: true, force: true }) } catch { /* ignore */ }
  const s1 = txt(await call('browser_extract', { op: 'fields', within: '.cards', fields: { title: { selector: '.title' }, price: { selector: '.price' } }, save: true }))
  const m1 = s1.match(/已导出：(.+?)（(\d+) 字节, json）/)
  check('fields + save:true → 已导出 json', !!m1, s1.slice(-300))
  check('导出文件存在且是合法 JSON', !!m1 && existsSync(m1[1]) && (() => { try { JSON.parse(readFileSync(m1[1], 'utf8')); return true } catch { return false } })())
  const s2 = txt(await call('browser_extract', { op: 'table', index: 0, format: 'csv', save: 'spec.csv' }))
  const m2 = s2.match(/已导出：(.+?)（(\d+) 字节, csv）/)
  check('table + csv + save:"spec.csv" → 已导出 csv', !!m2 && /spec\.csv$/.test(m2[1]), s2.slice(-300))
  const csv = m2 ? readFileSync(m2[1], 'utf8') : ''
  check('CSV 首行是表头（参数,值,备注）', csv.split('\n')[0] === '参数,值,备注', csv.slice(0, 200))
  check('CSV 含 蓝牙 行', /连接,蓝牙,双模/.test(csv), csv.slice(0, 300))
  const s3 = txt(await call('browser_extract', { op: 'meta', save: '../evil/name' }))
  const m3 = s3.match(/已导出：(.+?)（/)
  const normP = (x: string) => x.replace(/\\/g, '/')
  check('save 文件名净化（不含路径分隔符，落在 exports 目录）', !!m3 && normP(m3[1]).startsWith(normP(exportsDir)) && !/evil\//.test(normP(m3[1]).slice(normP(exportsDir).length)) && /evil/.test(normP(m3[1])), s3.slice(-300))
  check('exports 目录里有导出文件', existsSync(exportsDir) && readdirSync(exportsDir).length >= 3, existsSync(exportsDir) ? readdirSync(exportsDir) : 'missing')

  await call('browser_session', { op: 'reset' })
  fx.stop()
  console.log(`\n${pass} passed, ${fail} failed`)
  setTimeout(() => process.exit(fail ? 1 : 0), 300)
}
main().catch((e) => { console.error(e); process.exit(1) })
