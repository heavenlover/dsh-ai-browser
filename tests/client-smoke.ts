/**
 * 客户端模块冒烟：在一个假的 window.__ModuleLoader__ 里加载 packages/plugin/client/client.js，
 * 用模拟 ctx（slots / sidebarRightTabs / sidebarRight / inject）验证：
 *  - 模块导出 name/inject/apply/openSidebarTab
 *  - apply 后注册了原生右侧栏 tab 类型（id=dsh-ai-browser, kind=ai-browser, guide 1 条）
 *  - 注册了 sidebar.right.pane.tab / sidebar.right.pane.tab.title 两个插槽（key 与 tab id 一致）
 *  - 注册了 shell.overlay 浮层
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
  check('注册了 shell.overlay 浮层', names.includes('shell.overlay'), names)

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
  const overlay = registeredSlots.find((s) => s.def.name === 'shell.overlay')
  try {
    const o = overlay.comp()
    check('OverlayPanel 渲染返回 element', !!o && o.$$el === true, Object.keys(o ?? {}))
  } catch (e: any) { check('OverlayPanel 渲染不抛错', false, String(e?.message ?? e)) }

  console.log(`\n${pass} passed, ${fail} failed`)
  process.exit(fail ? 1 : 0)
}
main().catch((e) => { console.error(e); process.exit(1) })
