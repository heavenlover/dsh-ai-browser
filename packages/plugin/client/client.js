/**
 * dsh-ai-browser 客户端面板（DSH Web 客户端模块）。
 *
 * 通过 window.__ModuleLoader__.load 注册；apply(ctx) 用 ctx.slots 往 "shell.overlay" 注册一个浮层面板：
 *  - 轮询 GET /ai-browser/panel?sessionId= 拿状态（tabs/paused/pendingConfirms/timeline）
 *  - 打开时轮询 GET /ai-browser/frame?sessionId=&tab= 显示实时画面
 *  - 按钮：暂停/恢复、切换标签、批准/拒绝待确认、关闭会话
 *  - POST /ai-browser/cmd 发控制指令
 * HTTP 用页面同源（document.baseURI），与 dsh-better-sidebar 的约定一致。
 * 为了减少依赖只用 React.createElement（不经 jsx 变换），样式全部内联，无 CSS 文件。
 */
window.__ModuleLoader__.load({
  id: 'dsh-ai-browser',
  factory: (require) => {
    const React = require('react')
    const h = React.createElement
    const NS = 'dsh-ai-browser'
    const name = NS
    const inject = ['slots']

    const POLL_MS = 1200

    function httpBase() {
      const b = typeof document !== 'undefined' ? document.baseURI : ''
      return typeof b === 'string' && b ? b : ''
    }

    async function getJson(path) {
      const url = new URL(path, httpBase()).toString()
      const r = await fetch(url, { cache: 'no-store' })
      if (!r.ok) throw new Error('HTTP ' + r.status)
      return r.json()
    }

    async function postJson(path, body) {
      const url = new URL(path, httpBase()).toString()
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
      if (!r.ok) throw new Error('HTTP ' + r.status)
      return r.json()
    }

    function frameUrl(sessionId, tab, seq) {
      const q = new URLSearchParams({ sessionId })
      if (tab) q.set('tab', tab)
      if (seq) q.set('seq', String(seq))
      return new URL(`/ai-browser/frame?${q.toString()}`, httpBase()).toString()
    }

    const S = {
      wrap: { position: 'fixed', right: 16, bottom: 16, width: 380, zIndex: 2147483000, background: '#12141a', color: '#e6e8ef', border: '1px solid #2a2f3a', borderRadius: 10, boxShadow: '0 10px 30px rgba(0,0,0,.45)', font: '12px/1.45 system-ui,sans-serif', overflow: 'hidden' },
      head: { display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', background: '#1a1d25', borderBottom: '1px solid #2a2f3a', cursor: 'pointer', userSelect: 'none' },
      dot: (on) => ({ width: 8, height: 8, borderRadius: 4, background: on ? '#3ddc84' : '#6b7280', flex: 'none' }),
      title: { fontWeight: 600, flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
      body: { padding: '8px 10px', maxHeight: 420, overflow: 'auto' },
      row: { display: 'flex', alignItems: 'center', gap: 6, margin: '4px 0' },
      btn: (danger) => ({ padding: '3px 8px', borderRadius: 6, border: '1px solid ' + (danger ? '#7f1d1d' : '#2a2f3a'), background: danger ? '#3b1212' : '#1e2330', color: '#e6e8ef', cursor: 'pointer', fontSize: 12 }),
      tab: (active) => ({ padding: '2px 6px', borderRadius: 4, background: active ? '#2b3a55' : 'transparent', color: active ? '#cfe3ff' : '#9ca3af', cursor: 'pointer', border: 'none', fontSize: 12, maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }),
      frame: { width: '100%', height: 'auto', background: '#000', borderRadius: 6, display: 'block', margin: '6px 0' },
      line: (kind) => ({ color: kind === 'action' ? '#9ecbff' : kind === 'dialog' || kind === 'exception' || kind === 'console' ? '#fca5a5' : kind === 'download' ? '#fcd34d' : '#9ca3af' }),
      confirm: { border: '1px solid #7f1d1d', background: '#1f1111', padding: '6px 8px', borderRadius: 6, margin: '6px 0' },
    }

    /** 浮层面板：自己记展开/收起，定时轮询状态与帧。 */
    function Panel() {
      const [open, setOpen] = React.useState(true)
      const [state, setState] = React.useState(null)
      const [error, setError] = React.useState('')
      const [frame, setFrame] = React.useState(null)
      const [frameBust, setFrameBust] = React.useState(0)
      const seqRef = React.useRef(0)
      const sessionRef = React.useRef('')

      // 当前会话：从 location.hash / 任何 global 里拿不到时，默认 'default'（面板按钮/命令会带 sessionId）
      // DSH 的 overlay 插槽没有 sessionId 注入；我们用「最近活跃会话」：轮询 panel 时用 ?all=1 的服务端聚合。
      const sessionId = sessionRef.current || ''

      React.useEffect(() => {
        let stop = false
        const tick = async () => {
          try {
            const q = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : ''
            const st = await getJson(`/ai-browser/panel${q}`)
            if (stop) return
            setState(st)
            setError('')
            if (!sessionRef.current && st && st.sessionId) sessionRef.current = st.sessionId
          } catch (e) {
            if (!stop) setError(String(e && e.message || e))
          }
        }
        tick()
        const t = setInterval(tick, POLL_MS)
        return () => { stop = true; clearInterval(t) }
      }, [sessionId])

      // 帧轮询：只在展开且有活动标签时
      React.useEffect(() => {
        if (!open || !state || !state.exists) return
        let stop = false
        const tab = state.activeTab
        const tick = async () => {
          try {
            const url = frameUrl(state.sessionId || sessionId, tab, seqRef.current)
            const r = await fetch(url, { cache: 'no-store' })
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
        const t = setInterval(tick, 700)
        return () => { stop = true; clearInterval(t) }
      }, [open, state && state.exists, state && state.activeTab, state && state.sessionId])

      React.useEffect(() => () => { if (frame) URL.revokeObjectURL(frame) }, [frame])

      const sid = (state && state.sessionId) || sessionId
      const cmd = async (action, extra) => {
        try { await postJson('/ai-browser/cmd', { sessionId: sid, action, ...(extra || {}) }) } catch (e) { setError(String(e && e.message || e)) }
      }

      if (!open) {
        return h('div', { style: { ...S.wrap, width: 'auto' } },
          h('div', { style: { ...S.head, borderRadius: 10 }, onClick: () => setOpen(true) },
            h('span', { style: S.dot(state && state.exists && !state.paused) }),
            h('span', { style: S.title }, 'AI 浏览器'),
            h('span', { style: { color: '#6b7280' } }, state && state.exists ? (state.paused ? '已暂停' : '▲') : '未启动')))
      }

      const exists = state && state.exists
      const tabs = (state && state.tabs) || []
      const confirms = (state && state.pendingConfirms) || []
      const timeline = (state && state.timeline) || []

      return h('div', { style: S.wrap },
        h('div', { style: S.head, onClick: () => setOpen(false) },
          h('span', { style: S.dot(exists && !state.paused) }),
          h('span', { style: S.title }, 'AI 浏览器' + (exists ? ` · ${tabs.length} 标签` : '')),
          h('span', { style: { color: '#6b7280' } }, error ? '⚠' : '▼')),
        h('div', { style: S.body },
          error ? h('div', { style: { color: '#fca5a5', margin: '4px 0' } }, error) : null,
          !exists ? h('div', { style: { color: '#9ca3af' } }, '该会话还没有浏览器上下文（调用 browser_open 后出现）') : null,
          exists ? h('div', { style: S.row },
            h('button', { style: S.btn(false), onClick: () => cmd(state.paused ? 'resume' : 'pause') }, state.paused ? '▶ 恢复' : '⏸ 暂停'),
            h('span', { style: { flex: 1 } }),
            h('span', { style: { color: '#9ca3af' } }, `调用 ${state.toolCalls}`)) : null,
          exists && tabs.length ? h('div', { style: { ...S.row, flexWrap: 'wrap' } },
            ...tabs.map((t) => h('button', { key: t.id, style: S.tab(t.active), title: t.url, onClick: () => cmd('switchTab', { tab: t.id }) }, `${t.id} ${t.title || t.url || ''}`))) : null,
          frame ? h('img', { src: frame, style: S.frame, alt: 'browser' }) : (exists ? h('div', { style: { color: '#6b7280', margin: '6px 0' } }, '（等待画面…）') : null),
          ...confirms.map((c) => h('div', { key: c.requestId, style: S.confirm },
            h('div', null, '⚠ 需要确认：' + c.summary),
            h('div', { style: { ...S.row, marginTop: 4 } },
              h('button', { style: S.btn(false), onClick: () => cmd('confirm', { requestId: c.requestId, approve: true }) }, '允许'),
              h('button', { style: S.btn(true), onClick: () => cmd('confirm', { requestId: c.requestId, approve: false }) }, '拒绝')))),
          timeline.length ? h('div', { style: { marginTop: 6 } },
            ...timeline.slice(-12).reverse().map((e) => h('div', { key: e.seq, style: { ...S.line(e.kind), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } },
              `#${e.seq} ${e.text}`))) : null))
    }

    function apply(ctx) {
      try {
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: NS + '-panel',
          order: 30,
        }, Panel))
      } catch (e) {
        // 插槽不可用时静默（host 路由仍可用）
        if (typeof console !== 'undefined') console.warn('[dsh-ai-browser] overlay 注册失败', e)
      }
    }

    return { name, inject, apply }
  },
})
