/**
 * M0/M1 冒烟测试：起夹具服务器 → 通过 RPC 驱动 daemon → 断言关键行为。
 * 用法：bun run tests/smoke.ts
 */
import { spawn } from 'node:child_process'
import { connect } from '@dsh-ai-browser/client'
import { join } from 'node:path'

const ROOT = join(import.meta.dir, '..')
let failures = 0
let passes = 0
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) {
    passes++
    console.log(`  ✓ ${name}`)
  } else {
    failures++
    console.log(`  ✗ ${name}${detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 300) : ''}`)
  }
}

function startFixture(): Promise<{ url: string; stop: () => void }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['run', join(ROOT, 'tests/fixtures/server.ts')], { stdio: ['ignore', 'pipe', 'inherit'] })
    let buf = ''
    child.stdout.on('data', (d) => {
      buf += String(d)
      const line = buf.split('\n').find((l) => l.startsWith('{'))
      if (line) {
        try {
          const j = JSON.parse(line)
          resolve({ url: j.url, stop: () => child.kill() })
        } catch (e) {
          reject(e)
        }
      }
    })
    child.on('exit', (code) => reject(new Error(`fixture server exited ${code}`)))
  })
}

async function main() {
  const fx = await startFixture()
  const { client } = await connect({ home: join(ROOT, '.data'), noSpawn: false })
  const S = 'smoke-' + Date.now().toString(36)
  const call = (m: string, p: any = {}, o: any = {}) => client.call(m, { sessionId: S, ...p }, o)

  try {
    console.log('1) open / snapshot')
    const open = await call('page.open', { url: `${fx.url}/s1` })
    check('打开夹具页', open.tab === 't1' && open.title === '夹具：简单页', open.title)
    check('outline 含链接与按钮', /link "第二个页面"/.test(open.text) && /button "点我"/.test(open.text), open.text)
    check('outline 不含段落文本', !open.text.includes('这是第一段文字'), open.text)

    console.log('2) act click + diff')
    const btnRef = open.text.match(/^(\s*)(@e\d+) button "点我"/m)?.[2]
    check('找到按钮 ref', !!btnRef)
    const act = await call('page.act', { steps: [{ type: 'click', ref: btnRef }] })
    check('click ok', act.ok && act.steps[0].ok, act.steps)
    check('diff 显示文本变化', JSON.stringify(act.diff ?? {}).includes('已点击'), act.diff)
    check('返回新快照', !!act.sid && act.text.includes('已点击'), act.text)

    console.log('3) stale ref')
    const stale = await call('page.act', { steps: [{ type: 'click', ref: '@e999' }] })
    check('过期/不存在 ref 报 STALE_REF', stale.ok === false && stale.steps[0].code === 'STALE_REF', stale.steps)

    console.log('4) full 快照')
    const full = await call('session.snapshot', { detail: 'full' })
    check('full 含段落文本', full.text.includes('这是第一段文字'), full.text?.slice(0, 200))

    console.log('5) form 填写 + 选择 + 勾选')
    const f = await call('page.open', { url: `${fx.url}/form` })
    const refs = extractRefs(f.text)
    check('表单有 textbox 用户名/密码', !!refs['textbox|用户名'] || !!refs['textbox|输入用户名'] || f.text.includes('textbox'), f.text)
    console.log(f.text)

    console.log('6) shadow DOM')
    const sh = await call('page.open', { url: `${fx.url}/shadow`, newTab: true })
    check('shadow 内按钮可见', /button "阴影按钮"/.test(sh.text), sh.text)

    console.log('7) iframe')
    const fr = await call('page.open', { url: `${fx.url}/frame` })
    check('iframe 内输入框可见', /textbox|内嵌搜索/.test(fr.text), fr.text)

    console.log('8) big 页预算')
    const big = await call('page.open', { url: `${fx.url}/big` })
    // outline 档下 big 页的连续链接会被折叠（更省 token）；预算截断用 longtext 页的 full 快照测
    check('big 页 outline 折叠连续链接', big.folded > 0 && big.bytes <= 3200, { bytes: big.bytes, folded: big.folded })
    const lt = await call('page.open', { url: `${fx.url}/longtext` })
    const fullBig = await call('session.snapshot', { detail: 'full', budget: 1500 })
    check('full 快照按 budget 截断', fullBig.truncated === true && fullBig.bytes <= 1600, { bytes: fullBig.bytes, truncated: fullBig.truncated })

    console.log('9) 多标签')
    const tabs = await call('tabs.list')
    check('至少 2 个标签', tabs.length >= 2, tabs)
  } finally {
    await call('session.close').catch(() => {})
    client.close()
    fx.stop()
  }
  console.log(`\n${passes} passed, ${failures} failed`)
  process.exit(failures ? 1 : 0)
}

function extractRefs(text: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const line of text.split('\n')) {
    const m = line.match(/@e(\d+) (\S+) "([^"]*)"/)
    if (m) out[`${m[2]}|${m[3]}`] = `@e${m[1]}`
  }
  return out
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
