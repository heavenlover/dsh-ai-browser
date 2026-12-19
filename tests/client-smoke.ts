/**
 * 客户端模块冒烟：在一个假的 window.__ModuleLoader__ 里加载 packages/plugin/client/client.js，
 * 用模拟 ctx（slots / sidebarRightTabs / sidebarRight / inject）验证：
 *  - 模块导出 name/inject/apply/openSidebarTab
 *  - apply 后注册了原生右侧栏 tab 类型（id=dsh-ai-browser, kind=ai-browser, guide 1 条）
 *  - 注册了 sidebar.right.pane.tab / sidebar.right.pane.tab.title 两个插槽（key 与 tab id 一致）
 *  - 不注册 shell.overlay 浮层（已移除右下角浮层）
 *  - openSidebarTab(ctx) 调用了 sidebarRight.openTab('ai-browser')
 *  - 两个插槽组件在假 React 下能 render 不抛错
 * 用法：bun run tests/client-smoke.ts
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(import.meta.dir, '..')
let pass = 0, fail = 0
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) { pass++; console.log(`  ✓ ${name}`) } else { fail++; console.log(`  ✗ ${name}${detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 300) : ''}`) }
}

// 极简 React 假实现：createElement 返回普通对象；useState/useRef/useEffect 有最小行为。
function makeReact() {
  const React = {
    createElement(type: any, props: any, ...kids: any[]) {
      // 模拟函数组件调用（返回 element 时也接受）
      return { $$el: true, type, props: props ?? {}, children: kids }
    },
    useState(init: any) { return [typeof init === 'function' ? init() : init, () => {}] },
    useRef(init: any) { return { current: init } },
    useEffect() {},
    useCallback(fn: any) { return fn },
    useMemo(fn: any) { return fn() },
    Fragment: 'Fragment',
  }
  return React
}

function loadClient() {
  const src = readFileSync(join(ROOT, 'packages/plugin/client/client.js'), 'utf8')
  let exports: any
  const fakeWindow: any = {
    __ModuleLoader__: {
      load(mod: any) {
        exports = mod.factory((name: string) => {
          if (name === 'react') return makeReact()
          return {}
        })
      },
    },
  }
  // 用 Function 模拟 window 全局：client.js 只用到 window.__ModuleLoader__.load
  // eslint-disable-next-line no-new-func
  new Function('window', src)(fakeWindow)
  return exports
}

async function main() {
  console.log('1) 模块加载与导出')
  const mod = loadClient()
  check('factory 导出 name/inject/apply/openSidebarTab', mod && mod.name === 'dsh-ai-browser' && Array.isArray(mod.inject) && typeof mod.apply === 'function' && typeof mod.openSidebarTab === 'function', Object.keys(mod ?? {}))
  check('TAB_ID / TAB_KIND 导出', mod.TAB_ID === 'dsh-ai-browser' && mod.TAB_KIND === 'ai-browser', { id: mod.TAB_ID, kind: mod.TAB_KIND })

  console.log('2) apply 注册原生侧栏 tab + 插槽 + 浮层')
  const registeredTabs: any[] = []
  const registeredSlots: any[] = []
  const sidebarRight = { openTab: (kind: string, opts: any) => { openedKind = kind; openedOpts = opts } }
  let openedKind = ''
  let openedOpts: any
  const sidebarRightTabs = { register(def: any) { registeredTabs.push(def); return () => {} } }
  const slots = {
    inject(_name: string, cb: any) { return cb() },
    register(def: any, comp: any) { registeredSlots.push({ def, comp }); return () => {} },
  }
  const ctx: any = {
    slots,
    inject(names: string[], cb: any) {
      const scoped = { get: (n: string) => (n === 'sidebarRightTabs' ? sidebarRightTabs : n === 'sidebarRight' ? sidebarRight : undefined) }
      return cb(scoped)
    },
    get(n: string) { return n === 'sidebarRight' ? sidebarRight : n === 'sidebarRightTabs' ? sidebarRightTabs : undefined },
    effect(fn: any) { const d = fn(); return d },
  }
  mod.apply(ctx)

  check('注册了 1 个 sidebarRightTabs 类型', registeredTabs.length === 1, registeredTabs.length)
  const tab = registeredTabs[0] ?? {}
  check('tab id=dsh-ai-browser / kind=ai-browser / priority=extension / keepMounted', tab.id === 'dsh-ai-browser' && tab.kind === 'ai-browser' && tab.priority === 'extension' && tab.keepMounted === true, { id: tab.id, kind: tab.kind, priority: tab.priority, keepMounted: tab.keepMounted })
  check('guide 卡片存在（id/order/title/description/icon）', Array.isArray(tab.guide) && tab.guide.length === 1 && tab.guide[0].id === 'dsh-ai-browser' && typeof tab.guide[0].title === 'function' && typeof tab.guide[0].description === 'function' && typeof tab.guide[0].icon === 'function', tab.guide)
  check('title 函数返回「AI 浏览器」', typeof tab.title === 'function' && tab.title('') === 'AI 浏览器', tab.title?.(''))
  check('patterns 含 dsh-resource://ai-browser/**，canOpen 只认该前缀', Array.isArray(tab.patterns) && tab.patterns.includes('dsh-resource://ai-browser/**') && tab.canOpen('dsh-resource://ai-browser/x') === true && tab.canOpen('dsh-resource://file/x') === false, { patterns: tab.patterns })

  const names = registeredSlots.map((s) => s.def.name)
  check('注册了 sidebar.right.pane.tab 与 sidebar.right.pane.tab.title 插槽', names.includes('sidebar.right.pane.tab') && names.includes('sidebar.right.pane.tab.title'), names)
  const bodySlot = registeredSlots.find((s) => s.def.name === 'sidebar.right.pane.tab')
  const titleSlot = registeredSlots.find((s) => s.def.name === 'sidebar.right.pane.tab.title')
  check('两个插槽的 key 都是 dsh-ai-browser（与 tab id 一致）', bodySlot?.def.key === 'dsh-ai-browser' && titleSlot?.def.key === 'dsh-ai-browser', { b: bodySlot?.def.key, t: titleSlot?.def.key })
  check('插槽 inject 返回 sessionId', typeof bodySlot?.def.inject === 'function' && bodySlot.def.inject('sess-123').sessionId === 'sess-123', bodySlot?.def.inject?.('sess-123'))
  check('不再注册 shell.overlay 浮层（避免遮挡输入框）', !names.includes('shell.overlay'), names)

  console.log('3) openSidebarTab 调 sidebarRight.openTab(kind)')
  const ok = mod.openSidebarTab(ctx)
  check('openSidebarTab 返回 true 并调用 sidebarRight.openTab("ai-browser")', ok === true && openedKind === 'ai-browser', { ok, openedKind, openedOpts })

  console.log('4) 插槽组件 render 不抛错（假 React）')
  try {
    const body = bodySlot.comp({ sessionId: 'sess-1', useTabInfo: () => ({ tab: { visible: true, contentId: 'c', id: 't', kind: 'ai-browser', title: 'AI 浏览器', navigation: { address: '', params: undefined, revision: 0 }, signal: new AbortController().signal } }) })
    check('SidebarBody 渲染返回 element', !!body && body.$$el === true, Object.keys(body ?? {}))
  } catch (e: any) { check('SidebarBody 渲染不抛错', false, String(e?.message ?? e)) }
  try {
    const t = titleSlot.comp({ sessionId: 'sess-1' })
    check('SidebarTitle 渲染返回 element', !!t && t.$$el === true, Object.keys(t ?? {}))
  } catch (e: any) { check('SidebarTitle 渲染不抛错', false, String(e?.message ?? e)) }

  console.log('5) U28 面板源码：拾取模式 / diag 徽标 / 时间线筛选')
  const src = readFileSync(join(import.meta.dir, '../packages/plugin/client/client.js'), 'utf8')
  check('源码含 pick 动作调用（action: pick）', /action: 'pick'/.test(src))
  check('源码含拾取模式状态与按钮（aria-label 拾取元素）', /aria-label': '拾取元素'/.test(src) && /pickMode/.test(src))
  check('源码含十字光标类（aib-pick）', /aib-pick/.test(src) && /cursor:crosshair/.test(src))
  check('源码含 diag 徽标（JS 错误 / 请求失败）', /aib-diag/.test(src) && /JS 错误/.test(src) && /请求失败/.test(src))
  check('源码含时间线筛选（kinds chips + 搜索框）', /aib-tl-chip/.test(src) && /aib-tl-q/.test(src))
  check('源码含 Esc 退出拾取模式', /Escape/.test(src) && /setPickMode\(false\)/.test(src))
  check('拾取时复制 @eN/选择器到剪贴板', /navigator\.clipboard && navigator\.clipboard\.writeText\(r\.ref/.test(src))

  console.log('8) 终端风主题（v0.8）')
  {
    check('等宽字体 + 近黑背景', /ui-monospace/.test(src) && /--aib-bg:#0a0c0b/.test(src))
    check('青绿主色 + 方角', /--aib-acc:#3fdc9a/.test(src) && /--aib-radius:2px/.test(src))
    check('扫描线纹理', /repeating-linear-gradient\(0deg/.test(src))
    check('顶栏 logo 带 > 提示符、地址栏 $ 提示符', src.includes(".aib-head .logo::before{content:'>'") && src.includes("className: 'ps'"))
    check('状态胶囊 [ ] 包裹 + 大写', src.includes(".aib-pill::before{content:'['") && /text-transform:uppercase/.test(src))
    check('不再有蓝色旧主题（#5b8cff / #0f1117）', !/#5b8cff/.test(src) && !/#0f1117/.test(src))
  }

  console.log('7) 键盘输入：点画面聚焦隐藏 textarea（u0.x 回归）')
  {
    const src2 = readFileSync(join(import.meta.dir, '../packages/plugin/client/client.js'), 'utf8')
    check('onDown 里把焦点给 textarea（ta.focus）', /if \(ta\) ta\.focus\(\{ preventScroll: true \}\)/.test(src2))
    check('不再只把焦点给 stage div（el.focus 不再无条件）', !/try \{ el\.focus\(\{ preventScroll: true \}\) \} catch/.test(src2))
    check('textarea 有 onFocus/onBlur 驱动「键盘已聚焦」徽标', /ref: taRef[\s\S]{0,400}onFocus: \(\) => setFocused\(true\)/.test(src2))
    check('stage 上的 keydown 兵底转焦到 textarea', /onKeyDown: \(e\) => \{ const ta = taRef\.current; if \(ta && e\.target !== ta\)/.test(src2))
  }

  console.log('6) v0.7 人机协同源码：ask 卡片 / spotlight 高亮框')
  check('源码含 ask 卡片（aib-ask）与 answer 动作', /aib-ask/.test(src) && /cmd\('answer',/.test(src))
  check('ask 卡片支持多选 / 文本 / 跳过', /ask\.multi/.test(src) && /ask\.allow_text/.test(src) && /'跳过'/.test(src))
  check('statusView 有 ask 状态（等你回答）', /等你回答/.test(src))
  check('源码含 spotlight 高亮层（aib-spot + 脉冲动画）', /aib-spot/.test(src) && /aibpulse/.test(src) && /spotlight/.test(src))
  check('高亮框按 viewport 百分比定位（与指针转发同一套映射）', /\.aib-spot\{position:absolute/.test(src) && /spotlight\.boxes/.test(src))

  console.log(`\n${pass} passed, ${fail} failed`)
  process.exit(fail ? 1 : 0)
}
main().catch((e) => { console.error(e); process.exit(1) })
