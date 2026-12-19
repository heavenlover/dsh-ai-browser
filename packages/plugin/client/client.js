/**
 * dsh-ai-browser 客户端（DSH Web 客户端模块）。
 *
 * 通过 window.__ModuleLoader__.load 注册；原生右侧栏标签「AI 浏览器」
 * （配合 DSH Better Sidebar / 官方右侧栏）：
 *    - ctx.inject(['sidebarRightTabs'], ...) 注册一个 tab 类型（id = 'dsh-ai-browser'，kind = 'ai-browser'）；
 *    - 往插槽 sidebar.right.pane.tab / .title 注册主体与标题芯片；
 *    - openSidebarTab(ctx)：ctx.get('sidebarRight').openTab('ai-browser')。
 * 不再注册右下角浮层（shell.overlay），避免遮挡输入框。
 *
 * 面板能力（同源 HTTP：/ai-browser/panel、/frame、/cmd、/input、/nav、/timeline）：
 *    - 实时画面（screencast 帧，按 tab 分桶；切 tab / 关标签立即清帧，不残留旧画面）；
 *    - 标签条（切换 / 关闭 / 新建）、地址栏（后退/前进/刷新/URL 导航）；
 *    - 人接管交互：在画面上点击/拖动/滚轮/键盘（IME 中文）→ /ai-browser/input → CDP 真实输入；
 *    - 暂停/恢复（可带备注）、敏感动作确认卡片、AI 请求接管横幅（browser_handoff）、事件时间线。
 *
 * 只用 React.createElement（不经 jsx 变换），样式以一次性注入的 <style> 承载（悬停/焦点/浅色适配），无外部 CSS 文件。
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

    const POLL_MS = 1000
    const FRAME_MS = 350
    const STYLE_ID = 'aib-panel-css'

    // ---- HTTP helpers (同源：document.baseURI) ----
    function httpBase() {
      const b = typeof document !== 'undefined' ? document.baseURI : ''
      return typeof b === 'string' && b ? b : ''
    }
    async function getJson(path) {
      const r = await fetch(new URL(path, httpBase()).toString(), { cache: 'no-store' })
      let body = null
      try { body = await r.json() } catch { /* ignore */ }
      if (!r.ok) throw new Error((body && body.error) || ('HTTP ' + r.status))
      return body
    }
    async function postJson(path, body) {
      const r = await fetch(new URL(path, httpBase()).toString(), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
      let j = null
      try { j = await r.json() } catch { /* ignore */ }
      if (!r.ok) throw new Error((j && j.error) || ('HTTP ' + r.status))
      return j
    }
    function frameUrl(sessionId, tab, seq) {
      const q = new URLSearchParams()
      if (sessionId) q.set('sessionId', sessionId)
      if (tab) q.set('tab', tab)
      if (seq) q.set('seq', String(seq))
      return new URL(`/ai-browser/frame?${q.toString()}`, httpBase()).toString()
    }

    // ---- 样式：一次性注入 ----
    function ensureStyle() {
      if (typeof document === 'undefined' || !document.head) return
      if (document.getElementById(STYLE_ID)) return
      const css = `
/* ── 终端风（v0.8）：近黑背景 + 等宽字体 + 方角 + 扫描线；青绿主色、琥珀警告、红错误 ── */
.aib-root{--aib-bg:#0a0c0b;--aib-bg2:#0f1211;--aib-bg3:#151a18;--aib-line:#1f2a26;--aib-line2:#2c3a35;--aib-text:#d7e2dc;--aib-dim:#7f948a;--aib-faint:#4d5d55;--aib-acc:#3fdc9a;--aib-acc2:#2cb97d;--aib-ok:#3fdc9a;--aib-warn:#f2c14e;--aib-err:#ff5f56;--aib-radius:2px;
  background:var(--aib-bg);color:var(--aib-text);font:12px/1.55 ui-monospace,SFMono-Regular,Menlo,Consolas,"DejaVu Sans Mono","Cascadia Mono","Microsoft YaHei",monospace;
  height:100%;display:flex;flex-direction:column;min-height:0;overflow:hidden;letter-spacing:.01em;
  background-image:repeating-linear-gradient(0deg,rgba(255,255,255,.018) 0 1px,transparent 1px 3px);text-shadow:0 0 1px rgba(63,220,154,.12)}
.aib-root *{box-sizing:border-box}
.aib-root ::selection{background:rgba(63,220,154,.35);color:#fff}
.aib-root::-webkit-scrollbar,.aib-root *::-webkit-scrollbar{width:8px;height:8px}
.aib-root::-webkit-scrollbar-thumb,.aib-root *::-webkit-scrollbar-thumb{background:var(--aib-line2);border-radius:0}
.aib-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:24px;padding:0 8px;border-radius:var(--aib-radius);border:1px solid var(--aib-line2);background:transparent;color:var(--aib-text);cursor:pointer;font:inherit;font-size:11.5px;white-space:nowrap;transition:background .1s,border-color .1s,color .1s}
.aib-btn:hover{background:var(--aib-bg3);border-color:var(--aib-acc);color:var(--aib-acc)}
.aib-btn:active{transform:translateY(1px)}
.aib-btn:focus-visible{outline:1px dashed var(--aib-acc);outline-offset:1px}
.aib-btn[disabled]{opacity:.4;cursor:default;pointer-events:none}
.aib-btn.primary{background:var(--aib-acc);border-color:var(--aib-acc);color:#00150c;font-weight:600}
.aib-btn.primary:hover{background:var(--aib-acc2);border-color:var(--aib-acc2);color:#00150c}
.aib-btn.danger{border-color:#6b2a26;color:#ff8f88}
.aib-btn.danger:hover{background:#2b1210;border-color:var(--aib-err);color:var(--aib-err)}
.aib-btn.ghost{background:transparent;border-color:transparent;color:var(--aib-dim)}
.aib-btn.ghost:hover{background:var(--aib-bg3);color:var(--aib-acc);border-color:transparent}
.aib-btn.icon{width:24px;padding:0}
.aib-btn.resume{background:#3a2d08;border-color:#7a6214;color:var(--aib-warn)}
.aib-btn.resume:hover{background:#4a3909;border-color:var(--aib-warn);color:var(--aib-warn)}
.aib-btn.on{border-color:var(--aib-acc);color:var(--aib-acc);background:rgba(63,220,154,.12)}
.aib-head{display:flex;align-items:center;gap:8px;padding:7px 10px;background:var(--aib-bg2);border-bottom:1px solid var(--aib-line);flex:none}
.aib-head .logo{color:var(--aib-acc);font-weight:700;letter-spacing:.02em}
.aib-head .logo::before{content:'>';margin-right:6px;opacity:.8}
.aib-dot{width:7px;height:7px;border-radius:0;flex:none;transform:rotate(45deg);background:var(--aib-faint)}
.aib-dot.run{background:var(--aib-ok);box-shadow:0 0 6px rgba(63,220,154,.7)}
.aib-dot.pause{background:var(--aib-warn);box-shadow:0 0 6px rgba(242,193,78,.7)}
.aib-dot.conf{background:var(--aib-err);box-shadow:0 0 6px rgba(255,95,86,.8)}
.aib-dot.hand{background:var(--aib-acc);box-shadow:0 0 6px rgba(63,220,154,.7)}
.aib-dot.ask{background:#b69cff;box-shadow:0 0 6px rgba(182,156,255,.7)}
.aib-dot.off{background:var(--aib-faint)}
.aib-pill{display:inline-flex;align-items:center;gap:4px;height:18px;padding:0 6px;border-radius:var(--aib-radius);font-size:10.5px;background:transparent;color:var(--aib-dim);border:1px solid var(--aib-line2);white-space:nowrap;text-transform:uppercase;letter-spacing:.06em}
.aib-pill::before{content:'[';opacity:.5}.aib-pill::after{content:']';opacity:.5}
.aib-pill.run{color:var(--aib-ok);border-color:#1c4a37}
.aib-pill.pause{color:var(--aib-warn);border-color:#5a4712}
.aib-pill.conf{color:var(--aib-err);border-color:#5c2420}
.aib-pill.hand{color:var(--aib-acc);border-color:#1c4a37}
.aib-pill.ask{color:#b69cff;border-color:#3f3570}
.aib-tabs{display:flex;align-items:center;gap:2px;padding:4px 8px;background:var(--aib-bg2);border-bottom:1px solid var(--aib-line);overflow-x:auto;flex:none;scrollbar-width:thin}
.aib-tab{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 4px 0 7px;border-radius:var(--aib-radius);border:1px solid transparent;background:transparent;color:var(--aib-dim);cursor:pointer;font-size:11px;max-width:180px;flex:none}
.aib-tab:hover{background:var(--aib-bg3);color:var(--aib-text)}
.aib-tab.on{background:var(--aib-bg3);color:var(--aib-acc);border-color:var(--aib-line2);box-shadow:inset 2px 0 0 var(--aib-acc)}
.aib-tab .t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.aib-tab .x{display:inline-flex;align-items:center;justify-content:center;width:15px;height:15px;border-radius:var(--aib-radius);color:var(--aib-faint);font-size:12px;line-height:1}
.aib-tab .x:hover{background:#3a1a17;color:var(--aib-err)}
.aib-nav{display:flex;align-items:center;gap:3px;padding:5px 8px;background:var(--aib-bg2);border-bottom:1px solid var(--aib-line);flex:none}
.aib-nav .ps{color:var(--aib-acc);font-weight:700;margin:0 2px;flex:none;user-select:none}
.aib-url{flex:1;min-width:0;height:24px;padding:0 8px;border-radius:var(--aib-radius);border:1px solid var(--aib-line);background:var(--aib-bg);color:var(--aib-text);font:inherit;font-size:11.5px;outline:none}
.aib-url:focus{border-color:var(--aib-acc);box-shadow:0 0 0 1px rgba(63,220,154,.25)}
.aib-url::placeholder{color:var(--aib-faint)}
.aib-hand{display:flex;align-items:flex-start;gap:8px;margin:6px 8px 0;padding:8px 10px;border-radius:var(--aib-radius);border:1px solid #1c4a37;border-left:3px solid var(--aib-acc);background:rgba(63,220,154,.06);color:#c9efe0;flex:none}
.aib-hand .ic{font-size:14px;line-height:1.2}
.aib-hand textarea{width:100%;min-height:44px;margin-top:6px;resize:vertical;border-radius:var(--aib-radius);border:1px solid var(--aib-line2);background:var(--aib-bg);color:var(--aib-text);font:inherit;padding:5px 7px;outline:none}
.aib-hand textarea:focus{border-color:var(--aib-acc)}
.aib-warn-banner{display:flex;align-items:center;gap:8px;margin:6px 8px 0;padding:6px 10px;border-radius:var(--aib-radius);border:1px solid #5a4712;border-left:3px solid var(--aib-warn);background:rgba(242,193,78,.07);color:var(--aib-warn);flex:none}
.aib-confirm{display:flex;flex-direction:column;gap:6px;margin:6px 8px 0;padding:8px 10px;border-radius:var(--aib-radius);border:1px solid #5c2420;border-left:3px solid var(--aib-err);background:rgba(255,95,86,.07);color:#ffb3ad;flex:none}
.aib-confirm .k{color:var(--aib-err);font-weight:700}
.aib-stage-wrap{flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:8px;gap:8px;overflow:auto;background:var(--aib-bg)}
.aib-stage{position:relative;width:100%;max-width:100%;border-radius:var(--aib-radius);overflow:hidden;background:#000;border:1px solid var(--aib-line2);box-shadow:0 0 0 1px rgba(63,220,154,.06),0 8px 26px rgba(0,0,0,.55);line-height:0;outline:none}
.aib-stage:focus-visible{border-color:var(--aib-acc)}
.aib-stage.interactive{cursor:default}
.aib-stage img{display:block;width:100%;height:auto;user-select:none;-webkit-user-drag:none;pointer-events:none}
.aib-stage .ph{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;aspect-ratio:16/10;color:var(--aib-dim);font-size:11.5px;background:repeating-linear-gradient(-45deg,#080a09 0 10px,#0c0f0e 10px 20px)}
.aib-stage .badge{position:absolute;left:8px;top:8px;padding:1px 6px;border-radius:var(--aib-radius);font-size:10px;line-height:16px;background:rgba(0,0,0,.72);color:var(--aib-text);pointer-events:none;border:1px solid var(--aib-line2);letter-spacing:.03em}
.aib-stage .badge.human{background:rgba(63,220,154,.9);color:#00150c;border-color:var(--aib-acc);font-weight:600}
.aib-stage .badge.paused{background:rgba(242,193,78,.92);color:#1f1600;border-color:var(--aib-warn);font-weight:600}
.aib-stage .badge.aib-pick-badge{background:rgba(63,220,154,.14);border-color:var(--aib-acc);color:var(--aib-acc)}
.aib-spot{position:absolute;border:1px dashed var(--aib-acc);border-radius:0;pointer-events:none;box-shadow:0 0 0 1px rgba(63,220,154,.3),0 0 14px rgba(63,220,154,.35);animation:aibpulse 1.2s ease-in-out infinite}
.aib-spot-l{position:absolute;transform:translateY(-100%);padding:0 5px;border-radius:0;background:var(--aib-acc);color:#00150c;font-size:10px;line-height:15px;white-space:nowrap;pointer-events:none;font-weight:600}
@keyframes aibpulse{0%,100%{box-shadow:0 0 0 1px rgba(63,220,154,.3),0 0 10px rgba(63,220,154,.3)}50%{box-shadow:0 0 0 3px rgba(63,220,154,.35),0 0 18px rgba(63,220,154,.55)}}
.aib-ask{margin:6px 8px 0;padding:8px 10px;border-radius:var(--aib-radius);border:1px solid #3f3570;border-left:3px solid #b69cff;background:rgba(182,156,255,.07);color:#d9ccff;flex:none}
.aib-ask .q{font-weight:600;margin-bottom:6px;white-space:pre-wrap}
.aib-ask .opts{display:flex;flex-wrap:wrap;gap:5px}
.aib-ask .opt{height:24px;padding:0 9px;border-radius:var(--aib-radius);border:1px solid var(--aib-line2);background:var(--aib-bg);color:var(--aib-text);font-size:11.5px;cursor:pointer;font-family:inherit}
.aib-ask .opt.on{background:var(--aib-acc);border-color:var(--aib-acc);color:#00150c;font-weight:600}
.aib-ask textarea{width:100%;min-height:40px;margin-top:6px;resize:vertical;border-radius:var(--aib-radius);border:1px solid var(--aib-line2);background:var(--aib-bg);color:var(--aib-text);font:inherit;padding:5px 7px;outline:none}
.aib-ask textarea:focus{border-color:var(--aib-acc)}
.aib-ask .act{display:flex;gap:6px;margin-top:6px;align-items:center}
.aib-spin{width:16px;height:16px;border-radius:0;border:2px solid var(--aib-line2);border-top-color:var(--aib-acc);animation:aibspin .8s linear infinite}
@keyframes aibspin{to{transform:rotate(360deg)}}
.aib-empty{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:24px 16px;text-align:center;color:var(--aib-dim)}
.aib-empty h4{margin:0;font-size:12.5px;color:var(--aib-text);font-weight:600}
.aib-empty h4::before{content:'$ ';color:var(--aib-acc)}
.aib-empty p{margin:0;max-width:280px;font-size:11.5px}
.aib-empty p::before{content:'# ';color:var(--aib-faint)}
.aib-err{margin:6px 8px 0;padding:6px 10px;border-radius:var(--aib-radius);border:1px solid #5c2420;border-left:3px solid var(--aib-err);background:rgba(255,95,86,.07);color:#ffb3ad;display:flex;align-items:center;gap:8px;flex:none;word-break:break-word}
.aib-drawer{flex:none;border-top:1px solid var(--aib-line);background:var(--aib-bg2)}
.aib-drawer-h{display:flex;align-items:center;gap:6px;padding:5px 10px;cursor:pointer;color:var(--aib-dim);font-size:11px;user-select:none;letter-spacing:.03em}
.aib-drawer-h:hover{color:var(--aib-text)}
.aib-drawer-b{max-height:160px;overflow:auto;padding:0 10px 8px;font-size:11px;background:var(--aib-bg)}
.aib-tl{display:flex;gap:6px;padding:1px 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.aib-tl .seq{color:var(--aib-faint);flex:none;font-variant-numeric:tabular-nums}
.aib-tl.action .txt{color:#8fd8ff}.aib-tl.human .txt{color:#b69cff}
.aib-tl.dialog .txt,.aib-tl.exception .txt,.aib-tl.console .txt{color:var(--aib-err)}
.aib-tl.download .txt{color:var(--aib-warn)}.aib-tl.navigate .txt{color:var(--aib-acc)}
.aib-kbd{display:inline-block;padding:0 4px;border-radius:var(--aib-radius);border:1px solid var(--aib-line2);background:var(--aib-bg3);font-size:10px;font-family:inherit}
.aib-sr{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;left:-9999px}
.aib-caret{display:inline-flex;gap:4px}
.aib-sel{height:24px;border-radius:var(--aib-radius);border:1px solid var(--aib-line2);background:var(--aib-bg);color:var(--aib-text);font:inherit;font-size:11px;padding:0 4px;max-width:130px;outline:none;cursor:pointer}
.aib-sel:focus{border-color:var(--aib-acc)}
.aib-dl{display:flex;gap:6px;align-items:center;padding:2px 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.aib-dl .n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}
.aib-dl .s{flex:none;font-size:10px;color:var(--aib-faint)}
.aib-dl.done .s{color:var(--aib-ok)}.aib-dl.failed .s{color:var(--aib-err)}
.aib-chk{display:inline-flex;align-items:center;gap:3px;font-size:11px;color:var(--aib-dim);cursor:pointer;user-select:none}
.aib-toast{position:absolute;left:50%;transform:translateX(-50%);top:8px;padding:3px 10px;border-radius:var(--aib-radius);background:rgba(10,12,11,.94);color:var(--aib-acc);border:1px solid var(--aib-line2);border-left:2px solid var(--aib-acc);font-size:11px;pointer-events:none;z-index:5;animation:aibfade 1.6s ease forwards;white-space:nowrap}
.aib-stage.aib-pick{cursor:crosshair}
.aib-diag{position:relative;display:flex;gap:6px;align-items:center;padding:2px 10px;font-size:10.5px;color:var(--aib-dim);cursor:pointer;border-bottom:1px solid var(--aib-line);background:var(--aib-bg2)}
.aib-diag::before{content:'~';color:var(--aib-faint);margin-right:2px}
.aib-diag-item{padding:0 5px;border-radius:var(--aib-radius);border:1px solid var(--aib-line2)}
.aib-diag-item.err{color:var(--aib-err);border-color:#5c2420}.aib-diag-item.warn{color:var(--aib-warn);border-color:#5a4712}
.aib-diag-pop{position:absolute;left:6px;right:6px;top:100%;z-index:6;background:var(--aib-bg);border:1px solid var(--aib-line2);border-radius:var(--aib-radius);padding:6px 8px;max-height:160px;overflow:auto;box-shadow:0 8px 22px rgba(0,0,0,.5)}
.aib-diag-row{padding:1px 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:10.5px;color:var(--aib-dim)}
.aib-diag-row::before{content:'> ';color:var(--aib-faint)}
.aib-diag-row.error,.aib-diag-row.exception{color:var(--aib-err)}
.aib-tl-filter{display:flex;gap:4px;align-items:center;margin-bottom:4px;flex-wrap:wrap}
.aib-tl-chip{height:19px;padding:0 6px;border-radius:var(--aib-radius);border:1px solid var(--aib-line2);background:transparent;color:var(--aib-dim);font-size:10px;cursor:pointer;font-family:inherit}
.aib-tl-chip.on{background:var(--aib-acc);border-color:var(--aib-acc);color:#00150c;font-weight:600}
.aib-tl-q{flex:1;min-width:60px;height:19px;border-radius:var(--aib-radius);border:1px solid var(--aib-line2);background:var(--aib-bg);color:var(--aib-text);font:inherit;font-size:10.5px;padding:0 6px;outline:none}
.aib-tl-q:focus{border-color:var(--aib-acc)}
@keyframes aibfade{0%{opacity:0}12%{opacity:1}80%{opacity:1}100%{opacity:0}}
`
      const el = document.createElement('style')
      el.id = STYLE_ID
      el.textContent = css
      document.head.appendChild(el)
    }

    // ---- 数据 hook：轮询 /ai-browser/panel（可带固定 sessionId），并按 tab 轮询帧 ----
    function useBrowserState(opts) {
      // opts: { sessionId?: string, visible?: boolean }
      const fixedSid = opts && opts.sessionId
      const visible = !opts || opts.visible !== false
      const [state, setState] = React.useState(null)
      const [error, setError] = React.useState('')
      const [frame, setFrame] = React.useState(null) // { url, tab, seq, ts }
      const [frameError, setFrameError] = React.useState('')
      const [downloads, setDownloads] = React.useState([])
      const [sessions, setSessions] = React.useState([])
      const seqByTabRef = React.useRef({}) // tabId -> last seq
      const urlByTabRef = React.useRef({}) // tabId -> objectURL
      const sessionRef = React.useRef(fixedSid || '')
      const refreshRef = React.useRef(() => {})
      const inputQueueRef = React.useRef([])
      const inputPumpingRef = React.useRef(false)
      const sid = fixedSid || sessionRef.current || ''

      const clearFrame = React.useCallback((tabId) => {
        const drop = (k) => {
          const u = urlByTabRef.current[k]
          if (u) { try { URL.revokeObjectURL(u) } catch { /* ignore */ } delete urlByTabRef.current[k] }
          delete seqByTabRef.current[k]
        }
        if (tabId) drop(tabId)
        else for (const k of Object.keys(urlByTabRef.current)) drop(k)
        setFrame(null)
      }, [])

      // 1) panel 轮询（标题芯片只需可见=false 时不拉帧，但 panel 照常轮询）
      React.useEffect(() => {
        let stop = false
        const tick = async () => {
          try {
            const q = sid ? `?sessionId=${encodeURIComponent(sid)}` : ''
            const st = await getJson(`/ai-browser/panel${q}`)
            if (stop) return
            setState(st)
            setError('')
            if (!fixedSid && !sessionRef.current && st && st.sessionId) sessionRef.current = st.sessionId
            const tgt = (st && st.sessionId) || sessionRef.current || ''
            if (tgt) { try { const d = await getJson('/ai-browser/downloads?limit=20&sessionId=' + encodeURIComponent(tgt)); if (!stop) setDownloads((d && d.items) || []) } catch { /* ignore */ } }
            try { const ss = await getJson('/ai-browser/sessions'); if (!stop) setSessions((ss && ss.sessions) || []) } catch { /* ignore */ }          } catch (e) {
            if (!stop) setError(String((e && e.message) || e))
          }
        }
        tick()
        refreshRef.current = tick
        const t = setInterval(tick, POLL_MS)
        return () => { stop = true; clearInterval(t) }
      }, [sid, fixedSid])

      const activeTab = state && state.exists ? state.activeTab : undefined
      const liveTabsKey = state && state.exists ? (state.tabs || []).map((t) => t.id).join(',') : ''
      const activeTabUrl = state && state.exists && state.tabs ? ((state.tabs || []).find((t) => t.id === activeTab) || {}).url || '' : ''

      // 2) 帧轮询：只在 visible 且存在 activeTab 时进行；按 tab 分桶，切 tab/关标签立即清帧
      React.useEffect(() => {
        if (!visible) return
        // 清理已不存在的 tab 的缓存（关掉的页面不残留）
        const live = new Set(String(liveTabsKey || '').split(',').filter(Boolean))
        for (const k of Object.keys(urlByTabRef.current)) if (!live.has(k)) {
          try { URL.revokeObjectURL(urlByTabRef.current[k]) } catch { /* ignore */ }
          delete urlByTabRef.current[k]; delete seqByTabRef.current[k]
        }
        if (!activeTab || !live.has(activeTab)) { setFrame(null); setFrameError(''); return }
        // 选中的 tab 变了：先清掉旧画面（不同 url 的帧不会显示）
        setFrame((prev) => (prev && (prev.tab !== activeTab || (activeTabUrl && prev.frameUrl && prev.frameUrl !== activeTabUrl)) ? null : prev))
        let stop = false
        const ac = { current: null }
        const tick = async () => {
          if (ac.current) return
          const ctl = new AbortController(); ac.current = ctl
          const timeout = setTimeout(() => ctl.abort(), 4000)
          try {
            const seq = seqByTabRef.current[activeTab] || 0
            const r = await fetch(frameUrl(state.sessionId || sid, activeTab, seq), { cache: 'no-store', signal: ctl.signal })
            if (stop) return
            const hTab = r.headers.get('x-aib-tab') || ''
            if (hTab && hTab !== activeTab) return // 帧属于别的 tab：丢弃
            if (r.status === 200) {
              const newSeq = Number(r.headers.get('x-aib-seq') || 0)
              const blob = await r.blob()
              if (stop) return
              if (hTab && hTab !== activeTab) return
              const tabAt = activeTab
              if (newSeq && newSeq === seqByTabRef.current[tabAt]) return
              const obj = URL.createObjectURL(blob)
              const old = urlByTabRef.current[tabAt]
              urlByTabRef.current[tabAt] = obj
              if (old) { try { URL.revokeObjectURL(old) } catch { /* ignore */ } }
              seqByTabRef.current[tabAt] = newSeq
              setFrame({ url: obj, tab: tabAt, seq: newSeq, ts: Date.now(), frameUrl: activeTabUrl })
              setFrameError('')
            } else if (r.status === 202) {
              setFrameError('') // 启动中
            } else if (r.status === 404) {
              clearFrame(activeTab); setFrameError('')
            } else if (r.status === 409) {
              clearFrame(activeTab); setFrameError('')
            }
          } catch (e) {
            if (!stop && !(e && e.name === 'AbortError')) { /* 网络抖动忽略 */ }
          } finally {
            clearTimeout(timeout)
            if (ac.current === ctl) ac.current = null
          }
        }
        tick()
        const t = setInterval(tick, FRAME_MS)
        return () => { stop = true; clearInterval(t); try { ac.current && ac.current.abort() } catch { /* ignore */ } }
      }, [visible, activeTab, activeTabUrl, liveTabsKey, state && state.sessionId, sid, clearFrame])

      // 卸载时释放所有 objectURL
      React.useEffect(() => () => {
        for (const k of Object.keys(urlByTabRef.current)) { try { URL.revokeObjectURL(urlByTabRef.current[k]) } catch { /* ignore */ } }
        urlByTabRef.current = {}
      }, [])

      const cmd = async (action, extra) => {
        const target = (state && state.sessionId) || sid
        try {
          const r = await postJson('/ai-browser/cmd', { sessionId: target, action, ...(extra || {}) })
          // 立即刷新一次状态（不等轮询），并清掉被关标签的画面
          if (action === 'closeTab' || action === 'switchTab' || action === 'newTab') {
            if (action === 'closeTab' || action === 'newTab') clearFrame()
          }
          await refreshRef.current()
          return r
        } catch (e) { setError(String((e && e.message) || e)) }
      }
      const postInput = async (events, opts) => {
        const target = (state && state.sessionId) || sid
        if (!activeTab || !events || !events.length) return
        if (opts && opts.cap) {
          // 关键事件（down/up）：串行队列，不丢、不乱序
          const queue = inputQueueRef.current
          if (queue.length > 200) return
          queue.push({ tab: activeTab, events })
          if (inputPumpingRef.current) return
          inputPumpingRef.current = true
          try {
            while (queue.length) {
              const item = queue.shift()
              try { await postJson('/ai-browser/input', { sessionId: target, tab: item.tab, events: item.events }) } catch (e) { /* ignore */ }
            }
          } finally { inputPumpingRef.current = false }
          return
        }
        try { await postJson('/ai-browser/input', { sessionId: target, tab: activeTab, events }) } catch (e) { setError(String((e && e.message) || e)) }
      }
      const nav = async (op, url) => {
        const target = (state && state.sessionId) || sid
        try {
          const r = await postJson('/ai-browser/nav', { sessionId: target, tab: activeTab, op, url })
          await refreshRef.current()
          return r
        } catch (e) { setError(String((e && e.message) || e)) }
      }
      return { state, error, setError, frame, frameError, cmd, postInput, nav, downloads, sessions, refresh: () => refreshRef.current() }
    }

    // ---- 状态文案 ----
    function statusView(state) {
      if (!state || !state.exists) return { kind: 'off', dot: 'off', text: '未启动' }
      if (state.status === 'handoff' || state.handoff) return { kind: 'hand', dot: 'hand', text: '等你接管' }
      if (state.ask) return { kind: 'ask', dot: 'ask', text: '等你回答' }
      if (state.paused) return { kind: 'pause', dot: 'pause', text: '已暂停' }
      if (state.pendingConfirms && state.pendingConfirms.length) return { kind: 'conf', dot: 'conf', text: '待确认' }
      const tabs = state.tabs || []
      if (!tabs.length) return { kind: 'off', dot: 'off', text: '无标签页' }
      return { kind: 'run', dot: 'run', text: '运行中' }
    }

    /** 小图标（内联 SVG）。 */
    function Ic(props) {
      const p = props.path, s = props.size || 14, sw = props.sw || 1.7
      return h('svg', { width: s, height: s, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: sw, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        ...(Array.isArray(p) ? p : [p]).map((d, i) => h('path', { key: i, d })))
    }
    const ICON = {
      pause: ['M8 5v14', 'M16 5v14'],
      play: 'M7 5l12 7-12 7z',
      back: ['M15 6l-6 6 6 6'],
      fwd: ['M9 6l6 6-6 6'],
      reload: ['M20 12a8 8 0 1 1-2.34-5.66', 'M20 4v5h-5'],
      close: ['M6 6l12 12', 'M18 6L6 18'],
      plus: ['M12 5v14', 'M5 12h14'],
      cursor: ['M5 3l7 18 2.5-7.5L22 11z'],
      shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
      copy: ['M9 9h10v10H9z', 'M5 15V5h10'],
      chevDown: ['M6 9l6 6 6-6'],
      chevRight: ['M9 6l6 6-6 6'],
    }

    // ---- 舞台：画面 + 指针/键盘交互 → /ai-browser/input ----
    function Stage(props) {
      // props: { frame, viewport, interactive, inputEnabled, postInput, paused, handoff, pickMode, onPick, spotlight }
      const { frame, viewport, inputEnabled, postInput, handoff, pickMode, onPick, spotlight } = props
      const stageRef = React.useRef(null)
      const taRef = React.useRef(null)
      const boxRef = React.useRef({ w: 0, h: 0 })
      const composingRef = React.useRef(false)
      const [focused, setFocused] = React.useState(false)

      // 尺寸测量 → 图片像素坐标 → 页面 CSS 像素坐标
      const measure = () => {
        const el = stageRef.current
        if (!el) return null
        const r = el.getBoundingClientRect()
        boxRef.current = { w: r.width, h: r.height, left: r.left, top: r.top, vw: (viewport && viewport.width) || 1280, vh: (viewport && viewport.height) || 800 }
        return boxRef.current
      }
      const toPage = (clientX, clientY) => {
        const b = boxRef.current
        if (!b.w || !b.h) return { x: 0, y: 0 }
        const x = ((clientX - b.left) / b.w) * b.vw
        const y = ((clientY - b.top) / b.h) * b.vh
        return { x: Math.max(0, Math.min(b.vw, Math.round(x * 10) / 10)), y: Math.max(0, Math.min(b.vh, Math.round(y * 10) / 10)) }
      }
      const btnsDown = (e) => ((e.buttons & 1) ? 1 : 0) | ((e.buttons & 2) ? 2 : 0) | ((e.buttons & 4) ? 4 : 0)
      const btnName = (e) => (e.button === 2 ? 'right' : e.button === 1 ? 'middle' : e.button === 0 ? 'left' : 'none')

      React.useEffect(() => {
        const el = stageRef.current
        if (!el) return
        let dragging = false
        let lastMove = 0
        let wheelTimer = null
        const wheelAcc = { dx: 0, dy: 0, x: 0, y: 0, mods: [] }
        const flushWheel = () => {
          wheelTimer = null
          if (!wheelAcc.dx && !wheelAcc.dy) return
          const ev = { type: 'mouse', action: 'wheel', x: wheelAcc.x, y: wheelAcc.y, dx: wheelAcc.dx, dy: wheelAcc.dy, modifiers: wheelAcc.mods }
          wheelAcc.dx = 0; wheelAcc.dy = 0
          postInput([ev])
        }
        const onDown = (e) => {
          if (pickMode) {
            // 拾取模式：不把点击转发给页面，而是计算页面坐标并上抛
            if (e.button !== 0) return
            measure()
            const p = toPage(e.clientX, e.clientY)
            onPick && onPick(p.x, p.y)
            e.preventDefault()
            return
          }
          if (!inputEnabled) return
          measure()
          // 键盘输入靠隐藏的 textarea 承接（onKeyDown/onInput/IME）：点画面时把焦点给它
          // （旧版把焦点给了带 tabIndex 的 stage div，textarea 永远拿不到焦点 → 字母/中文都打不进去）
          const ta = taRef.current
          try { if (ta) ta.focus({ preventScroll: true }); else el.focus({ preventScroll: true }) } catch { /* ignore */ }
          try { el.setPointerCapture(e.pointerId) } catch { /* ignore */ }
          dragging = true
          const p = toPage(e.clientX, e.clientY)
          postInput([{ type: 'mouse', action: 'down', x: p.x, y: p.y, button: btnName(e), buttons: btnsDown(e), clickCount: e.detail || 1, modifiers: modsOf(e) }], { cap: true })
          if (e.button === 0 || e.button === 2) e.preventDefault()
        }
        const onMove = (e) => {
          if (pickMode) return
          if (!inputEnabled) return
          const now = Date.now()
          if (now - lastMove < 16 && !dragging) return
          lastMove = now
          // 指针移动时更新测量（布局可能在轮询后变化）
          if (!dragging) measure()
          const p = toPage(e.clientX, e.clientY)
          postInput([{ type: 'mouse', action: 'move', x: p.x, y: p.y, button: dragging ? (e.buttons & 2 ? 'right' : e.buttons & 4 ? 'middle' : 'left') : 'none', buttons: btnsDown(e), modifiers: modsOf(e) }])
        }
        const onUp = (e) => {
          if (pickMode) { e.preventDefault(); return }
          if (!inputEnabled) return
          dragging = false
          try { el.releasePointerCapture(e.pointerId) } catch { /* ignore */ }
          const p = toPage(e.clientX, e.clientY)
          postInput([{ type: 'mouse', action: 'up', x: p.x, y: p.y, button: btnName(e), buttons: btnsDown(e), clickCount: e.detail || 1, modifiers: modsOf(e) }], { cap: true })
        }
        const onWheel = (e) => {
          if (!inputEnabled) return
          e.preventDefault()
          measure()
          const p = toPage(e.clientX, e.clientY)
          // 滚轮频率很高：同一帧内累加，节流发送
          wheelAcc.dx += Math.round(e.deltaX); wheelAcc.dy += Math.round(e.deltaY)
          wheelAcc.x = p.x; wheelAcc.y = p.y; wheelAcc.mods = modsOf(e)
          if (!wheelTimer) wheelTimer = setTimeout(flushWheel, 30)
        }
        const onCtx = (e) => { if (inputEnabled) e.preventDefault() }
        el.addEventListener('pointerdown', onDown)
        el.addEventListener('pointermove', onMove)
        el.addEventListener('pointerup', onUp)
        el.addEventListener('pointercancel', onUp)
        el.addEventListener('wheel', onWheel, { passive: false })
        el.addEventListener('contextmenu', onCtx)
        return () => {
          if (wheelTimer) { clearTimeout(wheelTimer); wheelTimer = null }
          el.removeEventListener('pointerdown', onDown)
          el.removeEventListener('pointermove', onMove)
          el.removeEventListener('pointerup', onUp)
          el.removeEventListener('pointercancel', onUp)
          el.removeEventListener('wheel', onWheel)
          el.removeEventListener('contextmenu', onCtx)
        }
      }, [inputEnabled, postInput, viewport && viewport.width, viewport && viewport.height, pickMode, onPick])

      const modsOf = (e) => {
        const m = []
        if (e.altKey) m.push('alt'); if (e.ctrlKey) m.push('ctrl'); if (e.metaKey) m.push('meta'); if (e.shiftKey) m.push('shift')
        return m
      }
      const ANDROID_KEYS = (e) => {
        // 修饰键单独按下 → key 事件
        if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) {
          postInput([{ type: 'key', action: 'down', key: e.key, code: e.code, modifiers: modsOf(e) }])
          e.preventDefault()
        }
      }
      // 隐藏 textarea 承接键盘（IME 中文、粘贴）
      const onKeyDown = (e) => {
        if (!inputEnabled) return
        measure()
        // 修饰键组合 / 导航键：直接发 key 事件（keydown）
        const isMod = e.ctrlKey || e.metaKey || e.altKey
        const navKeys = ['Enter', 'Tab', 'Escape', 'Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown']
        if (isMod || navKeys.includes(e.key) || ['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) {
          const ev = { type: 'key', action: 'down', key: e.key, code: e.code, modifiers: modsOf(e), vk: e.keyCode || 0 }
          if (e.key === 'Enter') ev.text = '\r'
          if (e.key === 'Tab') ev.text = '\t'
          postInput([ev])
          e.preventDefault()
        }
      }
      const onKeyUp = (e) => {
        if (!inputEnabled) return
        if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) {
          postInput([{ type: 'key', action: 'up', key: e.key, code: e.code, modifiers: modsOf(e) }])
          e.preventDefault()
        }
      }
      const onInput = (e) => {
        if (!inputEnabled) return
        const ta = taRef.current
        if (!ta) return
        const v = ta.value
        if (v) { postInput([{ type: 'text', text: v }]); ta.value = '' }
      }
      const onCompStart = () => { composingRef.current = true }
      const onCompEnd = (e) => {
        composingRef.current = false
        if (!inputEnabled) return
        const ta = taRef.current
        const t = e.data || (ta && ta.value) || ''
        if (ta) ta.value = ''
        if (t) postInput([{ type: 'text', text: t }])
      }
      const onPaste = (e) => {
        if (!inputEnabled) return
        e.preventDefault()
        const t = e.clipboardData ? e.clipboardData.getData('text/plain') : ''
        const ta = taRef.current
        if (t) postInput([{ type: 'text', text: t }])
        if (ta) ta.value = ''
      }
      return h('div', {
        ref: stageRef,
        className: 'aib-stage' + (inputEnabled ? ' interactive' : '') + (pickMode ? ' aib-pick' : ''),
        tabIndex: inputEnabled ? 0 : -1,
        role: 'application',
        'aria-label': pickMode ? 'AI 浏览器画面（拾取模式：点击选择元素）' : 'AI 浏览器画面（点击/输入可直接操作页面）',
        onFocus: () => setFocused(true), onBlur: () => setFocused(false),
        onMouseDown: () => { measure() },
        // 兜底：焦点在 stage 上（而不是 textarea）时，把 keydown 直接转给 textarea（例如 Tab 进入 stage 的情况）
        onKeyDown: (e) => { const ta = taRef.current; if (ta && e.target !== ta) { ta.focus({ preventScroll: true }) } },
      },
        frame
          ? h('img', { src: frame.url, alt: 'browser', draggable: false })
          : h('div', { className: 'ph' }, h('div', { className: 'aib-spin' }), h('span', null, props.placeholder || '等待画面…')),
        pickMode ? h('div', { className: 'badge aib-pick-badge' }, '拾取模式 · 点击页面选元素（Esc 退出）') : null,
        // v0.7 browser_highlight：把元素框按 viewport → 画布百分比定位（与指针转发同一套映射）
        ...((spotlight && spotlight.boxes) || []).map((b, i) => {
          const vw = (viewport && viewport.width) || 1280, vh = (viewport && viewport.height) || 800
          const r = b.rect || { x: 0, y: 0, w: 0, h: 0 }
          const style = { left: (r.x / vw) * 100 + '%', top: (r.y / vh) * 100 + '%', width: (r.w / vw) * 100 + '%', height: (r.h / vh) * 100 + '%' }
          const text = b.label || b.ref || (b.role ? b.role + (b.name ? ' "' + b.name + '"' : '') : b.selector) || ''
          return h(React.Fragment, { key: i },
            h('div', { className: 'aib-spot', style }, text ? h('span', { className: 'aib-spot-l' }, text) : null))
        }),
        handoff ? h('div', { className: 'badge human' }, '等你接管 · 可直接操作') : null,
        props.paused && !handoff ? h('div', { className: 'badge paused' }, '已暂停 · 你可直接操作') : null,
        focused && inputEnabled ? h('div', { className: 'badge', style: { left: 'auto', right: 8 } }, '键盘已聚焦') : null,
        inputEnabled ? h('textarea', {
          ref: taRef, className: 'aib-sr', 'aria-label': '键盘输入', autoComplete: 'off', autoCorrect: 'off', autoCapitalize: 'off', spellCheck: false,
          onKeyDown, onKeyUp, onInput, onCompositionStart: onCompStart, onCompositionEnd: onCompEnd, onPaste,
          onFocus: () => setFocused(true), onBlur: () => setFocused(false),
        }) : null,
      )
    }

    // ---- 面板主体（右侧栏） ----
    function BrowserBody(props) {
      // props: { sessionId?: string, visible?: boolean, tall?: boolean, header?: boolean }
      const { state, error, setError, frame, cmd, postInput, nav, downloads, sessions } = useBrowserState({ sessionId: props.sessionId, visible: props.visible })
      const [noteText, setNoteText] = React.useState('')
      const [timelineOpen, setTimelineOpen] = React.useState(false)
      const [drawerTab, setDrawerTab] = React.useState('timeline')
      const [urlText, setUrlText] = React.useState('')
      const [urlFocused, setUrlFocused] = React.useState(false)
      const [rememberConfirm, setRememberConfirm] = React.useState(false)
      const [toast, setToast] = React.useState('')
      const [now, setNow] = React.useState(Date.now())
      const [pickMode, setPickMode] = React.useState(false)
      // v0.7 browser_ask：当前待回答的问题 + 本地选择状态（按 requestId 重置）
      const ask = (state && state.ask) || null
      const [askPicked, setAskPicked] = React.useState([])
      const [askText, setAskText] = React.useState('')
      React.useEffect(() => { setAskPicked([]); setAskText('') }, [ask && ask.requestId])
      const [tlFilter, setTlFilter] = React.useState('all')
      const [tlQuery, setTlQuery] = React.useState('')
      const [diagOpen, setDiagOpen] = React.useState(false)
      const showToast = (t) => { setToast(t); setTimeout(() => setToast(''), 1600) }
      const exists = !!(state && state.exists)
      const paused = !!(state && state.paused)
      const tabs = (state && state.tabs) || []
      const activeTab = (state && state.activeTab) || ''
      const activeTabInfo = tabs.find((t) => t.id === activeTab)
      const handoff = state && state.handoff
      const confirms = (state && state.pendingConfirms) || []
      const timeline = (state && state.timeline) || []
      const diag = (state && state.diag) || null
      const tlView = timeline.filter((e) => {
        if (tlFilter !== 'all') {
          const k = e.kind || ''
          if (tlFilter === 'action' && !(k === 'action' || k === 'human')) return false
          if (tlFilter === 'console' && !(k === 'console' || k === 'exception')) return false
          if (tlFilter === 'net' && k !== 'network') return false
          if (tlFilter === 'human' && k !== 'human') return false
        }
        if (tlQuery && !String(e.text || '').toLowerCase().includes(tlQuery.toLowerCase())) return false
        return true
      })
      const onPick = React.useCallback((x, y) => {
        const target = (state && state.sessionId) || ''
        postJson('/ai-browser/cmd', { sessionId: target, action: 'pick', tab: activeTab, x, y }).then((r) => {
          if (r && r.found) {
            const bits = []
            if (r.ref) bits.push(r.ref)
            bits.push(`${r.role || r.tag || ''} ${JSON.stringify(r.name || '')}`.trim())
            if (r.selector) bits.push('css=' + r.selector)
            const line = bits.join(' · ')
            try { navigator.clipboard && navigator.clipboard.writeText(r.ref || r.selector || line) } catch { /* ignore */ }
            showToast('已复制：' + line)
          } else { showToast('没点到元素') }
          setPickMode(false)
        }).catch((e) => { setPickMode(false); showToast('拾取失败：' + String((e && e.message) || e)) })
      }, [state && state.sessionId, activeTab])
      // Esc 退出拾取模式
      React.useEffect(() => {
        if (!pickMode) return
        const onEsc = (e) => { if (e.key === 'Escape') { e.preventDefault(); setPickMode(false) } }
        window.addEventListener('keydown', onEsc)
        return () => window.removeEventListener('keydown', onEsc)
      }, [pickMode])
      const sv = statusView(state)
      const viewport = (state && state.viewport) || { width: 1280, height: 800 }
      const inputEnabled = exists && tabs.length > 0

      // 地址栏文本跟随当前 tab（用户聚焦编辑时不覆盖）
      React.useEffect(() => {
        if (!urlFocused) setUrlText((activeTabInfo && activeTabInfo.url) || '')
      }, [activeTabInfo && activeTabInfo.url, urlFocused])
      // handoff 倒计时
      React.useEffect(() => {
        if (!handoff || !handoff.deadlineAt) return
        const t = setInterval(() => setNow(Date.now()), 500)
        return () => clearInterval(t)
      }, [!!handoff, handoff && handoff.deadlineAt])
      // 面板快捷键：Ctrl/Cmd+Enter = 接管时继续；Alt+←/→ = 后退/前进；Ctrl/Cmd+R = 刷新
      React.useEffect(() => {
        const onKey = (e) => {
          const tgt = e.target
          if (tgt && (tgt.tagName === 'TEXTAREA' || tgt.tagName === 'INPUT')) return
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && handoff) { e.preventDefault(); const n = noteText; setNoteText(''); cmd('resume', n ? { note: n } : undefined) }
          else if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); nav('back') }
          else if (e.altKey && e.key === 'ArrowRight') { e.preventDefault(); nav('forward') }
          else if ((e.ctrlKey || e.metaKey) && (e.key === 'r' || e.key === 'R')) { e.preventDefault(); nav('reload') }
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [!!handoff, noteText, activeTab])

      const submitUrl = (e) => {
        if (e) e.preventDefault()
        const u = String(urlText || '').trim()
        if (!u) return
        nav('goto', u)
        try { e && e.target && e.target.blur && e.target.blur() } catch { /* ignore */ }
      }

      return h('div', { className: 'aib-root' },
        toast ? h('div', { className: 'aib-toast' }, toast) : null,
        // 顶栏
        h('div', { className: 'aib-head' },
          h('span', { className: 'aib-dot ' + sv.dot, title: sv.text }),
          h('span', { className: 'logo' }, 'ai-browser'),
          h('span', { className: 'aib-pill ' + sv.kind }, sv.text),
          h('span', { style: { flex: 1 } }),
          exists ? h('span', { style: { color: 'var(--aib-dim)', fontSize: 11.5 }, title: 'AI 工具调用次数 / 人类操作次数' }, `AI ${state.toolCalls ?? 0} · 人 ${state.humanActions ?? 0}`) : null,
          exists ? h('button', {
            className: 'aib-btn ' + (paused ? 'resume' : ''),
            onClick: () => cmd(paused ? 'resume' : 'pause', paused && noteText ? { note: noteText } : undefined).then(() => { if (paused) setNoteText('') }),
            title: paused ? '恢复：让 AI 继续操作（会取消等你接管）' : '暂停：AI 的动作会被拒绝，你可直接操作页面',
          }, h(Ic, { path: paused ? ICON.play : ICON.pause, size: 12 }), paused ? '恢复' : '暂停') : null,
        ),
        // v0.7：AI 的提问卡片（browser_ask）
        ask ? h('div', { className: 'aib-ask', role: 'dialog', 'aria-label': 'AI 的提问' },
          h('div', { className: 'q' }, '❓ ', ask.question || '（无问题文本）'),
          (ask.options || []).length ? h('div', { className: 'opts' },
            ...(ask.options || []).map((o, i) => {
              const on = askPicked.indexOf(o) >= 0
              return h('button', { key: i, className: 'opt' + (on ? ' on' : ''), 'aria-pressed': on, onClick: () => {
                if (ask.multi) setAskPicked((prev) => (prev.indexOf(o) >= 0 ? prev.filter((x) => x !== o) : [...prev, o]))
                else { setAskPicked([o]); if (!ask.allow_text) cmd('answer', { requestId: ask.requestId, choice: o, choices: [o] }) }
              } }, o)
            })) : null,
          ask.allow_text !== false ? h('textarea', { value: askText, onChange: (e) => setAskText(e.target.value), placeholder: '可选：补充说明 / 自由回答', 'aria-label': '回答补充' }) : null,
          h('div', { className: 'act' },
            h('button', { className: 'aib-btn primary', disabled: !askPicked.length && !askText.trim(), onClick: () => {
              const txt = askText.trim()
              const body = { requestId: ask.requestId }
              if (ask.multi) { if (askPicked.length) body.choices = askPicked } else if (askPicked.length) body.choice = askPicked[0]
              if (txt) body.text = txt
              setAskPicked([]); setAskText('')
              cmd('answer', body)
            } }, '回答'),
            h('button', { className: 'aib-btn ghost', onClick: () => { setAskPicked([]); setAskText(''); cmd('answer', { requestId: ask.requestId, choice: null, choices: [], text: '' }) } }, '跳过'),
            ask.deadlineAt ? h('span', { style: { marginLeft: 'auto', color: 'var(--aib-dim)', fontSize: 11 } }, `超时 ${Math.max(0, Math.round((ask.deadlineAt - now) / 1000))}s`) : null,
          ),
        ) : null,
        // 接管横幅
        handoff ? h('div', { className: 'aib-hand', role: 'alert' },
          h('div', { style: { flex: 1, minWidth: 0 } },
            h('div', { style: { fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 } }, h(Ic, { path: ICON.cursor, size: 13 }), 'AI 请求你接管：', h('span', { style: { fontWeight: 400 } }, handoff.reason || '')),
            handoff.note ? h('div', { style: { color: 'var(--aib-dim)', marginTop: 2 } }, handoff.note) : null,
            h('div', { style: { color: 'var(--aib-dim)', marginTop: 4, fontSize: 11.5 } }, '在下方画面里直接点击 / 输入 / 滚动。完成后可写备注，再点「已完成，继续」。'),
            h('textarea', { value: noteText, onChange: (e) => setNoteText(e.target.value), placeholder: '可选备注（告诉 AI 你做了什么，例如：已登录 / 已过验证码）', 'aria-label': '接管备注' }),
            h('div', { style: { display: 'flex', gap: 6, marginTop: 6 } },
              h('button', { className: 'aib-btn primary', onClick: () => { const n = noteText; setNoteText(''); cmd('resume', n ? { note: n } : undefined) } }, h(Ic, { path: ICON.play, size: 12 }), '已完成，继续'),
              handoff.deadlineAt ? h('span', { style: { alignSelf: 'center', color: 'var(--aib-dim)', fontSize: 11 } }, `超时 ${Math.max(0, Math.round((handoff.deadlineAt - now) / 1000))}s 后自动恢复`) : null,
              h('span', { style: { alignSelf: 'center', color: 'var(--aib-faint)', fontSize: 10.5 } }, 'Ctrl+Enter'),
            ),
          ),
        ) : null,
        // 暂停提示
        paused && !handoff ? h('div', { className: 'aib-warn-banner' }, h(Ic, { path: ICON.pause, size: 12 }), h('span', { style: { flex: 1 } }, '已暂停：AI 的动作会被拒绝；你可以在画面里直接操作。'), h('button', { className: 'aib-btn resume', onClick: () => cmd('resume', noteText ? { note: noteText } : undefined).then(() => setNoteText('')) }, '恢复')) : null,
        // 错误
        error ? h('div', { className: 'aib-err', role: 'alert' }, h('span', { style: { flex: 1 } }, error), h('button', { className: 'aib-btn ghost', onClick: () => setError('') }, '关闭')) : null,
        !exists ? h('div', { className: 'aib-empty' },
          h('h4', null, state && state.restorable ? '会话已保存，可恢复' : '这个会话还没有浏览器'),
          state && state.restorable
            ? h(React.Fragment, null,
                h('p', null, '上次关闭时已自动存档 cookie / localStorage 与标签页。'),
                h('div', { style: { display: 'flex', gap: 6 } },
                  h('button', { className: 'aib-btn primary', onClick: () => cmd('restoreSession') }, h(Ic, { path: ICON.reload, size: 12 }), '恢复会话'),
                  h('button', { className: 'aib-btn ghost', onClick: () => cmd('forgetSession') }, '删除存档')))
            : h(React.Fragment, null,
                h('p', null, '当 AI 调用 browser_open 等工具后，这里会出现实时画面、标签页与操作时间线。'),
                h('p', { style: { color: 'var(--aib-faint)' } }, '你也可以在对话里说「打开 example.com」。')),
        ) : tabs.length === 0 ? h('div', { className: 'aib-empty' },
          h('h4', null, '没有打开的标签页'),
          h('p', null, '所有标签页都已关闭。让 AI 调用 browser_open，或点下面的按钮新建一个。'),
          h('button', { className: 'aib-btn primary', onClick: () => cmd('newTab') }, h(Ic, { path: ICON.plus, size: 12 }), '新建标签页'),
        ) : h(React.Fragment, null,
          // 标签条
          h('div', { className: 'aib-tabs', role: 'tablist' },
            ...tabs.map((t) => h('div', { key: t.id, className: 'aib-tab' + (t.active ? ' on' : ''), role: 'tab', 'aria-selected': !!t.active, title: `${t.id} ${t.url}`, onClick: () => { if (!t.active) cmd('switchTab', { tab: t.id }) } },
              h('span', { className: 't' }, (t.title || t.url || t.id)),
              h('span', { className: 'x', role: 'button', 'aria-label': `关闭 ${t.id}`, title: '关闭标签页', onClick: (e) => { e.stopPropagation(); cmd('closeTab', { tab: t.id }) } }, '×'),
            )),
            h('button', { className: 'aib-btn icon ghost', title: '新建标签页', 'aria-label': '新建标签页', onClick: () => cmd('newTab') }, h(Ic, { path: ICON.plus, size: 13 })),
          ),
          // 地址栏
          h('div', { className: 'aib-nav' },
            h('button', { className: 'aib-btn icon ghost', title: '后退', 'aria-label': '后退', onClick: () => nav('back') }, h(Ic, { path: ICON.back, size: 13 })),
            h('button', { className: 'aib-btn icon ghost', title: '前进', 'aria-label': '前进', onClick: () => nav('forward') }, h(Ic, { path: ICON.fwd, size: 13 })),
            h('button', { className: 'aib-btn icon ghost', title: '刷新', 'aria-label': '刷新', onClick: () => nav('reload') }, h(Ic, { path: ICON.reload, size: 13 })),
            h('form', { onSubmit: submitUrl, style: { flex: 1, minWidth: 0, display: 'flex', alignItems: 'center' } },
              h('span', { className: 'ps', 'aria-hidden': 'true' }, '$'),
              h('input', { className: 'aib-url', value: urlText, onChange: (e) => setUrlText(e.target.value), onFocus: () => setUrlFocused(true), onBlur: () => setUrlFocused(false), spellCheck: false, placeholder: 'enter url …', 'aria-label': '地址栏' })),
            h('button', { className: 'aib-btn icon ghost', title: '复制当前 URL', 'aria-label': '复制当前 URL', onClick: () => { const u = (activeTabInfo && activeTabInfo.url) || urlText; try { navigator.clipboard && navigator.clipboard.writeText(u) } catch { /* ignore */ } showToast('已复制 URL') } }, h(Ic, { path: ICON.copy, size: 13 })),
            h('button', { className: 'aib-btn icon ghost' + (pickMode ? ' on' : ''), title: pickMode ? '退出拾取模式（Esc）' : '拾取元素：点击画面拿到 @eN / 选择器', 'aria-label': '拾取元素', 'aria-pressed': pickMode, onClick: () => setPickMode((v) => !v) }, h(Ic, { path: ICON.cursor, size: 13 })),
          ),
          // U28：诊断徽标（console 错误 / 失败请求）
          diag && (diag.consoleErrors > 0 || diag.failedRequests > 0) ? h('div', { className: 'aib-diag', role: 'button', 'aria-expanded': diagOpen, title: '自上次导航以来的诊断', onClick: () => setDiagOpen((v) => !v) },
            diag.consoleErrors > 0 ? h('span', { className: 'aib-diag-item err' }, `JS 错误 ${diag.consoleErrors}`) : null,
            diag.failedRequests > 0 ? h('span', { className: 'aib-diag-item warn' }, `请求失败 ${diag.failedRequests}`) : null,
            diag.inflightRequests > 0 ? h('span', { className: 'aib-diag-item' }, `加载中 ${diag.inflightRequests}`) : null,
            diagOpen && (diag.recentConsole || []).length ? h('div', { className: 'aib-diag-pop', onClick: (e) => e.stopPropagation() },
              ...(diag.recentConsole || []).map((c, i) => h('div', { key: i, className: 'aib-diag-row ' + (c.level || '') }, `[${c.level}] ${String(c.text || '').slice(0, 160)}${c.loc ? ' (' + c.loc + ')' : ''}`))) : null,
          ) : null,
          // 敏感确认（可勾选「记住」：同规则本会话不再询问）
          ...confirms.map((c) => h('div', { key: c.requestId, className: 'aib-confirm', role: 'alert' },
            h('div', null, h('span', { className: 'k' }, '! '), 'AI 请求执行敏感动作：' + c.summary),
            h('div', { style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' } },
              h('button', { className: 'aib-btn primary', onClick: () => cmd('confirm', { requestId: c.requestId, approve: true, ...(rememberConfirm ? { remember: 'allow' } : {}) }) }, '允许'),
              h('button', { className: 'aib-btn danger', onClick: () => cmd('confirm', { requestId: c.requestId, approve: false, ...(rememberConfirm ? { remember: 'deny' } : {}) }) }, '拒绝'),
              h('label', { className: 'aib-chk', title: `本会话内同规则（${c.rule || '?'}）都按这次的选择，不再询问` },
                h('input', { type: 'checkbox', checked: rememberConfirm, onChange: (e) => setRememberConfirm(e.target.checked) }), `记住（${c.rule || '规则'}）`)))),
          // 舞台
          h('div', { className: 'aib-stage-wrap' },
            h(Stage, { frame, viewport, inputEnabled, postInput, paused, handoff: !!handoff, placeholder: '等待画面…', pickMode, onPick, spotlight: (state && state.spotlight) || null }),
          )
        ),
        // 底部抽屉：时间线 / 下载
        exists ? h('div', { className: 'aib-drawer' },
          h('div', { className: 'aib-drawer-h', role: 'button', 'aria-expanded': timelineOpen, onClick: () => setTimelineOpen((v) => !v) },
            h(Ic, { path: timelineOpen ? ICON.chevDown : ICON.chevRight, size: 12 }),
            h('span', { style: { color: drawerTab === 'timeline' ? 'var(--aib-text)' : 'var(--aib-dim)', fontWeight: drawerTab === 'timeline' ? 600 : 400 }, onClick: (e) => { e.stopPropagation(); setDrawerTab('timeline') } }, `时间线（${timeline.length}）`),
            h('span', { style: { color: 'var(--aib-faint)' } }, '·'),
            h('span', { style: { color: drawerTab === 'downloads' ? 'var(--aib-text)' : 'var(--aib-dim)', fontWeight: drawerTab === 'downloads' ? 600 : 400 }, onClick: (e) => { e.stopPropagation(); setDrawerTab('downloads'); setTimelineOpen(true) } }, `下载（${downloads.length}）`),
            h('span', { style: { flex: 1 } }),
            state && state.kernelRestarts ? h('span', { style: { color: 'var(--aib-warn)' }, title: state.lastKernelDrop ? `最近一次：${new Date(state.lastKernelDrop.ts).toLocaleTimeString()}` : '' }, `内核重启 ${state.kernelRestarts}`) : null,
          ),
          timelineOpen ? h('div', { className: 'aib-drawer-b' },
            drawerTab === 'downloads'
              ? (downloads.length
                ? downloads.map((d) => h('div', { key: d.id, className: 'aib-dl ' + d.state, title: d.path || d.error || '' },
                    h('span', { className: 'n' }, d.suggestedFilename || '（未命名）'),
                    h('span', { className: 's' }, d.state === 'done' ? '已保存' : d.state === 'failed' ? '失败' : '下载中')))
                : h('div', { style: { color: 'var(--aib-faint)' } }, '（本会话还没有下载）'))
              : h(React.Fragment, null,
                h('div', { className: 'aib-tl-filter' },
                  ...['all', 'action', 'console', 'net', 'human'].map((k) => h('button', { key: k, className: 'aib-tl-chip' + (tlFilter === k ? ' on' : ''), onClick: () => setTlFilter(k) }, { all: '全部', action: '动作', console: '控制台', net: '网络', human: '人类' }[k])),
                  h('input', { className: 'aib-tl-q', value: tlQuery, onChange: (e) => setTlQuery(e.target.value), placeholder: '筛选…', 'aria-label': '筛选时间线' }),
                ),
                ...tlView.slice(-30).reverse().map((e) => h('div', { key: e.seq, className: 'aib-tl ' + (e.kind || '') },
                  h('span', { className: 'seq' }, '#' + e.seq),
                  h('span', { className: 'txt' }, `${e.kind === 'human' ? '👤 ' : ''}${e.text}`))),
                !tlView.length ? h('div', { style: { color: 'var(--aib-faint)' } }, tlQuery || tlFilter !== 'all' ? '（没有符合筛选的事件）' : '（暂无事件）') : null),
          ) : null,
        ) : null,
      )
    }

    // ---- 1) 原生右侧栏标签：主体 / 标题 / tab 类型注册 ----
    function SidebarBody(slotProps) {
      // slot 注入：{ sessionId, useTabInfo? }
      const sessionId = slotProps && slotProps.sessionId
      let visible = true
      try { const info = slotProps && slotProps.useTabInfo && slotProps.useTabInfo(); if (info && info.tab && info.tab.visible === false) visible = false } catch { /* ignore */ }
      ensureStyle()
      return h(BrowserBody, { sessionId: sessionId || undefined, visible, tall: true, header: true })
    }

    function SidebarTitle(slotProps) {
      // 标题芯片：状态点 + 「AI 浏览器」。panel 轮询始终进行（便宜），不拉帧。
      const { state } = useBrowserState({ sessionId: (slotProps && slotProps.sessionId) || undefined, visible: true })
      const sv = statusView(state)
      const color = { run: '#3fdc9a', conf: '#ff5f56', hand: '#3fdc9a', pause: '#f2c14e', ask: '#b69cff' }[sv.kind] || '#4d5d55'
      const tip = state && state.exists ? `AI 浏览器：${sv.text}` : 'AI 浏览器'
      return h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 6 }, title: tip },
        h('span', { style: { width: 7, height: 7, borderRadius: 4, background: color, display: 'inline-block', boxShadow: sv.kind === 'conf' ? '0 0 0 2px rgba(255,45,85,.35)' : 'none' } }),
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
              guide: [{ id: TAB_ID, order: 60, title: () => 'AI 浏览器', description: () => 'Agent 的浏览器：实时画面（可直接点击操作）、标签页、地址栏、时间线、暂停与确认', icon: (p) => BrowserIcon({ size: (p && p.size) || 16 }) }],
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

    function apply(ctx) {
      try {
        const d = registerSidebarTab(ctx)
        ctx.effect && ctx.effect(() => () => { if (d) d() }, 'ai-browser: sidebar tab')
      } catch (e) { if (typeof console !== 'undefined') console.warn('[dsh-ai-browser] sidebar registration failed', e) }
    }

    return { name, inject, apply, openSidebarTab, TAB_ID, TAB_KIND }
  },
})
