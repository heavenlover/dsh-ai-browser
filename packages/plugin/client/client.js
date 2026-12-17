/**
 * dsh-ai-browser 客户端（DSH Web 客户端模块）。
 *
 * 通过 window.__ModuleLoader__.load 注册；主要做两件事：
 *
 * 1) 原生右侧栏标签「AI 浏览器」（配合 DSH Better Sidebar / 官方右侧栏）
 *    - ctx.inject(['sidebarRightTabs'], ...) 注册一个 tab 类型：
 *      id = 'dsh-ai-browser'，kind = 'ai-browser'，priority 'extension'，keepMounted:true，
 *      guide 卡片（新标签页的「AI 浏览器」入口）。
 *    - 往插槽 sidebar.right.pane.tab 注册主体（key 与 tab id 相同），
 *      sidebar.right.pane.tab.title 注册标题（标签芯片）。
 *    - 提供 openSidebarTab(ctx)：ctx.get('sidebarRight').openTab('ai-browser')。
 *
 * 2) 兜底浮层（shell.overlay）：当右侧栏不可用（无 sidebarRightTabs 服务）时也能看到/控制浏览器。
 *    右下角小窗：状态点、实时画面、标签页、时间线、暂停/恢复、确认卡片。
 *
 * HTTP 用页面同源（document.baseURI）轮询：/ai-browser/panel、/ai-browser/frame、/ai-browser/cmd。
 * 只用 React.createElement（不经 jsx 变换），样式内联，无 CSS 文件。
 */
window.__ModuleLoader__.load({
  id: 'dsh-ai-browser',
  factory: (require) => {
    const React = require('react')
    const h = React.createElement
    const NS = 'dsh-ai-browser'
    const TAB_ID = 'dsh-ai-browser'
    const TAB_KIND = 'ai-browser'
    const name = NS
    const inject = ['slots']

    const POLL_MS = 1200
    const FRAME_MS = 700

    // ---- HTTP helpers (同源：document.baseURI) ----
    function httpBase() {
      const b = typeof document !== 'undefined' ? document.baseURI : ''
      return typeof b === 'string' && b ? b : ''
    }
    async function getJson(path) {
      const r = await fetch(new URL(path, httpBase()).toString(), { cache: 'no-store' })
      if (!r.ok) throw new Error('HTTP ' + r.status)
      return r.json()
    }
    async function postJson(path, body) {
      const r = await fetch(new URL(path, httpBase()).toString(), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
      if (!r.ok) throw new Error('HTTP ' + r.status)
      return r.json()
    }
    function frameUrl(sessionId, tab, seq) {
      const q = new URLSearchParams()
      if (sessionId) q.set('sessionId', sessionId)
      if (tab) q.set('tab', tab)
      if (seq) q.set('seq', String(seq))
      return new URL(`/ai-browser/frame?${q.toString()}`, httpBase()).toString()
    }

    // ---- shared styles ----
    const C = {
      text: '#e6e8ef', dim: '#9ca3af', faint: '#6b7280', bg: '#12141a', bg2: '#1a1d25', line: '#2a2f3a',
    }
    const S = {
      wrap: { position: 'fixed', right: 16, bottom: 16, width: 380, zIndex: 2147483000, background: C.bg, color: C.text, border: '1px solid ' + C.line, borderRadius: 10, boxShadow: '0 10px 30px rgba(0,0,0,.45)', font: '12px/1.45 system-ui,sans-serif', overflow: 'hidden' },
      head: { display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', background: C.bg2, borderBottom: '1px solid ' + C.line, cursor: 'pointer', userSelect: 'none' },
      dot: (on) => ({ width: 8, height: 8, borderRadius: 4, background: on ? '#3ddc84' : C.faint, flex: 'none' }),
      title: { fontWeight: 600, flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
      body: { padding: '8px 10px', maxHeight: 420, overflow: 'auto' },
      bodyTall: { padding: '8px 10px', overflow: 'auto', flex: 1, minHeight: 0 },
      row: { display: 'flex', alignItems: 'center', gap: 6, margin: '4px 0' },
      btn: (danger) => ({ padding: '3px 8px', borderRadius: 6, border: '1px solid ' + (danger ? '#7f1d1d' : C.line), background: danger ? '#3b1212' : '#1e2330', color: C.text, cursor: 'pointer', fontSize: 12 }),
      tab: (active) => ({ padding: '2px 6px', borderRadius: 4, background: active ? '#2b3a55' : 'transparent', color: active ? '#cfe3ff' : C.dim, cursor: 'pointer', border: 'none', fontSize: 12, maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }),
      frame: { width: '100%', height: 'auto', background: '#000', borderRadius: 6, display: 'block', margin: '6px 0' },
      line: (kind) => ({ color: kind === 'action' ? '#9ecbff' : (kind === 'dialog' || kind === 'exception' || kind === 'console') ? '#fca5a5' : kind === 'download' ? '#fcd34d' : C.dim }),
      confirm: { border: '1px solid #7f1d1d', background: '#1f1111', padding: '6px 8px', borderRadius: 6, margin: '6px 0' },
      empty: { color: C.dim, padding: '12px 4px' },
      err: { color: '#fca5a5', margin: '4px 0' },
    }

    // ---- 数据 hook：轮询 /ai-browser/panel（可带固定 sessionId），并轮询帧 ----
    function useBrowserState(opts) {
      // opts: { sessionId?: string, visible?: boolean }
      const fixedSid = opts && opts.sessionId
      const visible = !opts || opts.visible !== false
      const [state, setState] = React.useState(null)
      const [error, setError] = React.useState('')
      const [frame, setFrame] = React.useState(null)
      const seqRef = React.useRef(0)
      const sessionRef = React.useRef(fixedSid || '')
      const sid = fixedSid || sessionRef.current || ''

      React.useEffect(() => {
        if (!visible) return
        let stop = false
        const tick = async () => {
          try {
            const q = sid ? `?sessionId=${encodeURIComponent(sid)}` : ''
            const st = await getJson(`/ai-browser/panel${q}`)
            if (stop) return
            setState(st)
            setError('')
            if (!fixedSid && !sessionRef.current && st && st.sessionId) sessionRef.current = st.sessionId
          } catch (e) {
            if (!stop) setError(String((e && e.message) || e))
          }
        }
        tick()
        const t = setInterval(tick, POLL_MS)
        return () => { stop = true; clearInterval(t) }
      }, [visible, sid])

      React.useEffect(() => {
        if (!visible || !state || !state.exists) return
        let stop = false
        const tab = state.activeTab
        const tick = async () => {
          try {
            const r = await fetch(frameUrl(state.sessionId || sid, tab, seqRef.current), { cache: 'no-store' })
            if (stop) return
            if (r.status === 200) {
              const seq = Number(r.headers.get('x-aib-seq') || 0)
              if (seq && seq !== seqRef.current) {
                seqRef.current = seq
                const blob = await r.blob()
                const obj = URL.createObjectURL(blob)
                setFrame((prev) => { if (prev) URL.revokeObjectURL(prev); return obj })
              }
            }
          } catch { /* ignore */ }
        }
        tick()
        const t = setInterval(tick, FRAME_MS)
        return () => { stop = true; clearInterval(t) }
      }, [visible, state && state.exists, state && state.activeTab, state && state.sessionId, sid])

      React.useEffect(() => () => { if (frame) URL.revokeObjectURL(frame) }, [frame])

      const cmd = async (action, extra) => {
        const target = (state && state.sessionId) || sid
        try { await postJson('/ai-browser/cmd', { sessionId: target, action, ...(extra || {}) }) } catch (e) { setError(String((e && e.message) || e)) }
      }
      return { state, error, frame, cmd }
    }

    // ---- 面板主体（浮层与侧栏共用）----
    function BrowserBody(props) {
      // props: { sessionId?: string, visible?: boolean, tall?: boolean, header?: boolean }
      const { state, error, frame, cmd } = useBrowserState({ sessionId: props.sessionId, visible: props.visible })
      const exists = !!(state && state.exists)
      const paused = !!(state && state.paused)
      const tabs = (state && state.tabs) || []
      const confirms = (state && state.pendingConfirms) || []
      const timeline = (state && state.timeline) || []
      return h('div', { style: props.tall ? { display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 } : null },
        props.header !== false ? h('div', { style: S.row },
          h('span', { style: S.dot(exists && !paused) }),
          h('span', { style: { fontWeight: 600 } }, 'AI 浏览器'),
          h('span', { style: { color: S.empty.color, flex: 1 } }),
          exists ? h('span', { style: { color: C.dim } }, `调用 ${state.toolCalls}`) : null) : null,
        h('div', { style: props.tall ? S.bodyTall : S.body },
          error ? h('div', { style: S.err }, error) : null,
          !exists ? h('div', { style: S.empty }, '该会话还没有浏览器上下文（调用 browser_open 后出现）') : null,
          exists ? h('div', { style: S.row },
            h('button', { style: S.btn(false), onClick: () => cmd(paused ? 'resume' : 'pause') }, paused ? '▶ 恢复' : '⏸ 暂停'),
            h('span', { style: { flex: 1 } }),
            h('span', { style: { color: C.dim } }, paused ? '已暂停（Agent 动作被拒）' : '')) : null,
          exists && tabs.length ? h('div', { style: { ...S.row, flexWrap: 'wrap' } },
            ...tabs.map((t) => h('button', { key: t.id, style: S.tab(t.active), title: t.url, onClick: () => cmd('switchTab', { tab: t.id }) }, `${t.id} ${t.title || t.url || ''}`))) : null,
          frame ? h('img', { src: frame, style: S.frame, alt: 'browser' }) : (exists ? h('div', { style: S.empty }, '（等待画面…）') : null),
          ...confirms.map((c) => h('div', { key: c.requestId, style: S.confirm },
            h('div', null, '⚠ 需要确认：' + c.summary),
            h('div', { style: { ...S.row, marginTop: 4 } },
              h('button', { style: S.btn(false), onClick: () => cmd('confirm', { requestId: c.requestId, approve: true }) }, '允许'),
              h('button', { style: S.btn(true), onClick: () => cmd('confirm', { requestId: c.requestId, approve: false }) }, '拒绝')))),
          timeline.length ? h('div', { style: { marginTop: 6 } },
            ...timeline.slice(-12).reverse().map((e) => h('div', { key: e.seq, style: { ...S.line(e.kind), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } },
              `#${e.seq} ${e.text}`))) : null))
    }

    // ---- 1) 原生右侧栏标签：主体 / 标题 / tab 类型注册 ----
    function SidebarBody(slotProps) {
      // slot 注入：{ sessionId, useTabInfo? }
      const sessionId = slotProps && slotProps.sessionId
      let visible = true
      try { const info = slotProps && slotProps.useTabInfo && slotProps.useTabInfo(); if (info && info.tab && info.tab.visible === false) visible = false } catch { /* ignore */ }
      return h('div', { style: { height: '100%', display: 'flex', flexDirection: 'column', background: C.bg, color: C.text, font: '12px/1.45 system-ui,sans-serif', overflow: 'hidden' } },
        h(BrowserBody, { sessionId: sessionId || undefined, visible, tall: true, header: true }))
    }

    function SidebarTitle(slotProps) {
      const { state } = useBrowserState({ sessionId: (slotProps && slotProps.sessionId) || undefined, visible: false })
      // 标题芯片：状态点 + 「AI 浏览器」。visible:false 不轮询帧，但 panel 轮询仍在（便宜）
      let dot = C.faint
      try { if (state && state.exists) dot = state.paused ? '#fbbf24' : (state.pendingConfirms && state.pendingConfirms.length ? '#ff2d55' : '#3ddc84') } catch { /* ignore */ }
      return h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 6 } },
        h('span', { style: { width: 7, height: 7, borderRadius: 4, background: dot, display: 'inline-block' } }),
        'AI 浏览器')
    }

    /** SVG 图标（guide 卡片）。 */
    function BrowserIcon(props) {
      const s = (props && props.size) || 16
      return h('svg', { width: s, height: s, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' },
        h('rect', { x: 2.5, y: 4.5, width: 19, height: 15, rx: 2.5 }),
        h('circle', { cx: 7, cy: 9, r: 1.2, fill: 'currentColor', stroke: 'none' }),
        h('path', { d: 'M6 16c1.6-2.4 4-3.4 6-3.4s4.4 1 6 3.4' }))
    }

    /** 注册原生右侧栏标签；返回 disposer（或 undefined 表示该部署没有 sidebarRightTabs 服务）。 */
    function registerSidebarTab(ctx) {
      if (typeof ctx.inject !== 'function' && typeof ctx.get !== 'function') return undefined
      let disposed = false
      const disposers = []
      const disposeAll = () => {
        for (const d of disposers.reverse()) { try { if (typeof d === 'function') d() } catch { /* ignore */ } }
        disposers.length = 0
      }
      let seat
      try {
        seat = ctx.inject(['sidebarRightTabs'], (injected) => {
          const tabs = injected.get ? injected.get('sidebarRightTabs') : undefined
          if (!tabs || typeof tabs.register !== 'function') return
          try {
            disposers.push(tabs.register({
              id: TAB_ID,
              kind: TAB_KIND,
              priority: 'extension',
              keepMounted: true,
              patterns: ['dsh-resource://ai-browser/**'],
              canOpen: (address) => typeof address === 'string' && address.startsWith('dsh-resource://ai-browser/'),
              title: () => 'AI 浏览器',
              guide: [{ id: TAB_ID, order: 60, title: () => 'AI 浏览器', description: () => 'Agent 的浏览器：实时画面、标签页、时间线、暂停与确认', icon: (p) => BrowserIcon({ size: (p && p.size) || 16 }) }],
            }))
          } catch (e) {
            if (typeof console !== 'undefined') console.warn('[dsh-ai-browser] sidebarRightTabs.register failed', e)
          }
          try {
            disposers.push(ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
              name: 'sidebar.right.pane.tab', key: TAB_ID, inject: (sessionId) => ({ sessionId }),
            }, SidebarBody)))
            disposers.push(ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({
              name: 'sidebar.right.pane.tab.title', key: TAB_ID, inject: (sessionId) => ({ sessionId }),
            }, SidebarTitle)))
          } catch (e) {
            if (typeof console !== 'undefined') console.warn('[dsh-ai-browser] sidebar slots registration failed', e)
          }
          return () => { disposeAll() }
        })
      } catch (e) {
        if (typeof console !== 'undefined') console.warn('[dsh-ai-browser] ctx.inject failed', e)
      }
      return () => { disposed = true; try { seat && seat.dispose && seat.dispose() } catch { /* ignore */ } disposeAll() }
    }

    /** 打开原生侧栏「AI 浏览器」标签（暴露给外部/命令）。 */
    function openSidebarTab(ctx, sessionId) {
      try {
        const right = ctx.get('sidebarRight')
        if (!right) return false
        if (typeof right.openTab === 'function') { right.openTab(TAB_KIND, {}); return true }
        if (typeof right.openResource === 'function') { right.openResource('dsh-resource://ai-browser/home'); return true }
      } catch { /* ignore */ }
      return false
    }

    // ---- 2) 兜底浮层（无侧栏服务时）----
    function OverlayPanel() {
      const [open, setOpen] = React.useState(true)
      const { state, error, frame, cmd } = useBrowserState({ visible: open })
      const exists = !!(state && state.exists)
      const tabs = (state && state.tabs) || []
      const confirms = (state && state.pendingConfirms) || []
      const timeline = (state && state.timeline) || []
      if (!open) {
        return h('div', { style: { ...S.wrap, width: 'auto' } },
          h('div', { style: { ...S.head, borderRadius: 10 }, onClick: () => setOpen(true) },
            h('span', { style: S.dot(exists && !state.paused) }),
            h('span', { style: S.title }, 'AI 浏览器'),
            h('span', { style: { color: C.faint } }, exists ? (state.paused ? '已暂停' : '▲') : '未启动')))
      }
      return h('div', { style: S.wrap },
        h('div', { style: S.head, onClick: () => setOpen(false) },
          h('span', { style: S.dot(exists && !state.paused) }),
          h('span', { style: S.title }, 'AI 浏览器' + (exists ? ` · ${tabs.length} 标签` : '')),
          h('span', { style: { color: C.faint } }, error ? '⚠' : '▼')),
        h('div', { style: S.body },
          h(BrowserBody, { visible: open, header: false }),
          h('div', { style: { ...S.row, marginTop: 6, borderTop: '1px solid ' + C.line, paddingTop: 6 } },
            h('button', { style: S.btn(false), title: '在右侧栏打开', onClick: () => {
              try { if (window.__AIB_OPEN_SIDEBAR__) window.__AIB_OPEN_SIDEBAR__(); setOpen(false) } catch { /* ignore */ }
            } }, '侧栏打开 ↗'))))
    }

    function apply(ctx) {
      let hasSidebar = false
      try {
        const d = registerSidebarTab(ctx)
        hasSidebar = !!d
        ctx.effect && ctx.effect(() => () => { if (d) d() }, 'ai-browser: sidebar tab')
      } catch (e) { if (typeof console !== 'undefined') console.warn('[dsh-ai-browser] sidebar registration failed', e) }

      // 暴露给浮层的“侧栏打开”按钮
      try {
        window.__AIB_OPEN_SIDEBAR__ = () => openSidebarTab(ctx)
      } catch { /* ignore */ }

      // 浮层始终注册（右下角）；有侧栏时仍然保留，方便随时看状态/暂停
      try {
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: NS + '-panel',
          order: 30,
        }, OverlayPanel))
      } catch (e) {
        if (typeof console !== 'undefined') console.warn('[dsh-ai-browser] overlay 注册失败', e)
      }
    }

    return { name, inject, apply, openSidebarTab, TAB_ID, TAB_KIND }
  },
})
