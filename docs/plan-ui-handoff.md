# 计划：AI 浏览器面板体验修复 + 可交互接管 + AI 易用性增强

> 状态：待确认（先计划、后动手）
> 相关文件：`packages/plugin/client/client.js`、`packages/plugin/src/index.ts`、`packages/daemon/src/{session,session-ext,screencast,main}.ts`、`packages/protocol/src/index.ts`

## 0. 用户反馈与已核实根因

| 现象 | 根因（已核实） |
| --- | --- |
| 点「暂停」面板出现 `HTTP 400` | `registerPanelRoutes` 里 POST `/ai-browser/cmd` 用 `req.arrayBuffer()` 读 body；DSH `webServer` 传的是 Node `IncomingMessage`（其它插件如 dsh-mcloud 都用 `req.on('data')`）。读不到 → body `{}` → `action` 为 undefined → `400 unknown action undefined`。`tests/panel-smoke.ts` 用 Bun `Request` 跑所以没暴露。 |
| 面板一直「（等待画面…）」 | 实测运行中的 DSH 会话 `panel.state` 返回 `{exists:true, toolCalls:3, tabs:[]}`。没有标签页 → `/frame` 里 `screencast.frame` 为 null → `screencast.start` 抛 `NOT_FOUND` 被吞掉 → 永远 204。且每次轮询都 `screencast.start` → `refCount` 只增不减。 |
| 让 DSH 删除页面后仍残留，重开侧栏才消失 | 客户端 `frame` / `seqRef` 在 `activeTab` 变化、标签被关、会话消失时**从不重置/清空**，旧 `<img>` 一直显示；`tabs:[]` 时仍按「存在」渲染旧帧；重开侧栏组件重挂载 `frame=null` 才「恢复」。另外标签条没有 `×` 关闭按钮（路由有 `closeTab` 但 UI 没暴露）。 |
| 「这个浏览器我无法点击」 | 面板只是 screencast 只读图，没有把鼠标/键盘/滚动转发回页面；暂停模式下用户被要求和浏览器「接管」，却没有任何可操作入口。 |
| 标题芯片状态点不刷新 | `SidebarTitle` 调 `useBrowserState({visible:false})`，hook 里 `if (!visible) return` 连 panel 都不轮询。 |

## 1. 分阶段路线

### Phase 0 — 修 bug / 打通数据通路（host + daemon）

1. **POST body 读取兼容双形态**（`packages/plugin/src/index.ts`）
   - 新增 `readJsonBody(req, limit=64KB)`：Node 流（`req.on('data'/'end')`）优先，兼容 Fetch `req.text()/arrayBuffer()`，最后兜底 `req.body`；非法 JSON → `400 {error:'bad json'}`。
   - `/cmd` 每个 action 包 try/catch，返回 `{ok:false,error,code}` + 合适状态码，不再把未知错误吞成 400。
   - `req.method` 统一大写比较。
2. **`/ai-browser/frame` 语义修正**
   - 会话不存在 → `404 {code:'NO_SESSION'}`；会话存在但无标签页 → `409 {code:'NO_TABS'}`（带 `x-aib-error` 头）；screencast 未启动/启动失败 → `202`（重试）而不是无限 204；相同 seq 保持 204。
   - 启动 screencast 改为**幂等**：控制器加 `ensureStarted()`（已 active 不再 `startScreencast`、不涨 `refCount`）；记录 `lastError`。
   - 面板停止轮询后自动释放：记录 `lastFramePollAt`，daemon 定时器 15s 无轮询则 `release()`（防 refCount 泄漏）。
3. **`panel.state` 补字段**（`session-ext.ts`）
   - `viewport {width,height}`（来自 `tab.page.viewportSize()`，用于坐标映射）、`screencast {active, seq, lastError}`、`status`（`running|paused|no-tabs|confirm|handoff`）、`handoff`、`lastError`、`kernelRestarts`、`lastClosedAt`。
   - `tabs.close` 时停掉该 tab 的 screencast、清空 `pendingConfirms` 关联（非 active 不影响）；`session.close` 时先 `resolve(false)` 所有 pendingConfirms，避免 Agent 挂死。
4. **`SidebarTitle` 轮询修复**：面板摘要轮询不再依赖 `visible`，只是不拉帧。

### Phase 1 — 面板重写：美化 + 去掉残留 + 明确空状态（`packages/plugin/client/client.js`）

- **布局**（同一文件、只用 `React.createElement`，hover/focus/动画用一次性注入的 `<style id="aib-panel-css">`，不引外部 CSS）：
  - 顶栏：状态点 + 「AI 浏览器」+ AI 状态胶囊（空闲 / AI 操作中 / 已暂停 / 待确认 / 等你接管）+ 调用数 + 暂停/恢复按钮。
  - 标签条：每个标签带关闭 `×`、激活高亮、`+` 新标签（可选 URL）；空标签页时给出明确空状态。
  - 地址栏：后退/前进/刷新 + URL 输入框（Enter 导航），人类可直接操作（暂停时也允许）。
  - 舞台：`16:10` 等比例 letterbox；`<img draggable=false>` + 交互层（Phase 2）；加载骨架 / 无标签页 CTA / 错误横幅+重试。
  - 确认卡片：醒目（黄/红），允许 / 拒绝 + 「记住」勾选。
  - 时间线：底部可折叠抽屉，最近 12 条，按 kind 着色带图标。
  - 视觉：统一的 4/8px 间距、圆角、边框、hover/active/focus 态、`prefers-color-scheme` 浅色适配、细滚动条；所有按钮带 `aria-label/title`。
- **残留修复**：
  - 帧轮询按 `tab` 分桶 `seqByTabRef`，切 tab 立刻清 `frame` 并 abort 在途请求；响应校验 `x-aib-tab`，不匹配丢弃。
  - `tabs.length===0` / `!exists` 时清 `frame` 并渲染对应空状态；`cmd` 成功后立即触发一次刷新（不等 1.2s 轮询）。
  - 切/关 tab 后帧 id 与 `activeTab` 绑定，旧帧不可能再显示。
- **新 UI 动作**（`/ai-browser/cmd`）：`closeTab`、`newTab{url?}`、`goto{url}`、`back/forward/reload`、`resume{note?}`；`browser_tabs close` 后客户端轮询自动收敛。

### Phase 2 — 真正能点：人接管交互

- **daemon RPC `page.input`**（`session.ts`/`session-ext.ts` + `main.ts` 路由）
  - 入参 `{sessionId, tab?, events:[...]}`，支持 `mouse`（down/up/move/wheel，x/y/button/clickCount/modifiers）、`key`（down/up/key/code/text/modifiers）、`text`（insertText）。
  - 走原始 CDP：`Input.dispatchMouseEvent` / `Input.dispatchKeyEvent` / `Input.insertText`；坐标裁剪到视口。
  - **暂停不拦人**：`page.input` 不走 `s.paused` 检查、不走敏感动作确认闸门（操作者就是用户本人）；不增加 `toolCalls`，另记 `humanActions`。
  - 每次人操作写 journal（kind=`human`）：`human: click (x,y)`、`human: 输入 N 字符`（**永不记明文**，密码类只记长度）、`human: 导航 → URL`；AI 可用 `browser_events` 看到人干了什么。
- **HTTP `/ai-browser/input`**（同源、小包、与 `/cmd` 分开）：复用修复后的 body 读取。
- **client 舞台交互**
  - 指针：`pointerdown/move/up` + `setPointerCapture`（支持拖拽/滑块）；坐标按 `(clientX-rect.left) * viewport.width / rect.width` 映射；滚轮用原生非 passive 监听 → `mouseWheel`。
  - 键盘：舞台聚焦后隐藏 `textarea` 承接；可打印字符走 `insertText`（支持中文 IME：`compositionend` 提交）；Enter/Tab/Esc/方向键等走 `keydown/keyup`；带 Ctrl/Alt/Meta 修饰。
  - 视觉反馈：舞台 hover 光标、接管中「你正在接管」角标、点击后即时高亮。
- **帧延迟优化（Phase 2b，可选）**：`/frame?after=seq&wait=1` 长轮询（最多 3s，新帧立刻返回），输入→画面从 ~700ms 降到 ~50ms；客户端 `AbortController` 取消。

### Phase 3 — 让 AI 更好用（AI-usability）

1. **`browser_handoff` 工具（核心）**
   - `{reason, note?, timeout_ms?}`：暂停会话 → 面板弹出醒目「AI 请求你接管：<reason>」横幅 + 可填备注输入框 + 「完成后继续」→ 工具**等待**用户点继续（或超时）后返回 `{resumed, note, elapsedMs}`。
   - `session.resume` / `browser_pause({resume:true, note})` / 面板 resume 都支持 `note`；恢复后 `stateLine` 与下一次工具结果附带 `用户已接管并恢复（备注：…）`，AI 立刻知道人做了什么。
   - 面板状态胶囊「等你接管」；`browser_handoff` 等待中不占轮询。
2. **人操作可见**：Phase 2 的 `human` journal 进入 `browser_events`/面板时间线，AI 可在恢复后 `browser_events({since})` 回看人点了哪、导航到哪、输入了几位。
3. **页面提示（轻量启发式）**：快照/状态行增加 `needs_human?` 提示——检测密码框、验证码/人机验证/滑块/captcha 文案、OTP 输入；命中时 AI 更容易选择 handoff。
4. **文档与提示更新**：`PROMPT_SECTION` 与 `skills/ai-browser/SKILL.md` 增加 handoff 流程、暂停备注、人类接管说明；README 工具清单 15 → 16。
5. **可选（后续再做，不阻塞本轮）**：`browser_downloads` 列表、`browser_act` 的 `dblclick/drag`、`browser_shot` 返回图片块（需确认 DSH 渲染层支持）、自动识别 cookie 弹窗。

### Phase 4 — 测试、构建、验收

- `tests/panel-smoke.ts`
  - 改用 `node:http` 真实 server（Node `IncomingMessage`/`ServerResponse`）复现 body 读取，确保 pause/resume 不再 400；
  - 无标签页：`panel.state.status='no-tabs'`、`/frame` 409；
  - 关掉唯一标签：`tabs` 变空、帧接口不再回旧帧；
  - 交互：对夹具按钮 `page.input` 点击 → 页面状态变化；输入框打字；滚轮滚动；
  - handoff：挂起 → panel 显示 handoff → `resume{note}` → 返回值含备注；`newTab/goto/back`；
  - screencast 幂等：连续轮询 `refCount` 不涨。
- `tests/client-smoke.ts`：保留原有注册断言；补「不抛错」「关闭按钮/地址栏/舞台 pointer 处理器存在」的轻量断言。
- `tests/m1/m2/m4/m5`、`smoke`、`plugin-smoke`、`lib-smoke` 全绿；`bun run build:plugin` 重建产物后在真实 DSH 里回归：暂停无 400、有画面、可点击/输入、关标签后画面清空、handoff 横幅→备注→恢复。
- 更新 README（面板交互、handoff、新 RPC/路由、已知限制）。

## 2. 风险与注意

- DSH `webServer` 的 req/res 形态差异：以 Node `IncomingMessage` 为准，双形态兼容并用真实 node server 测试兜底。
- 无头内核 screencast 正常（现有测试已验证）；异常统一暴露 `lastError` 到面板而不是静默 204。
- 坐标映射依赖 `viewport`，多 DPR 下 CDP 输入坐标是 CSS 像素，需用 `viewportSize()` 做基准。
- IME/快捷键是交互层最大不确定项：先 textarea 捕获 + `insertText`，composition 事件兜底。
- 安全：`/ai-browser/*` 沿用现有 `auth:'anonymous'` + 仅本机监听；不新增跨域头；人类输入不写明文到 journal/trace。

## 3. 交付顺序（建议）

1. Phase 0 + Phase 1（修 400、修残留、UI 重写、关/开标签、地址栏）→ 立刻解决截图里的问题。
2. Phase 2（可点击/输入/滚动 → 人能接管）。
3. Phase 3（handoff + 备注 + 人操作 journal + 提示词/技能文档）。
4. Phase 4 全量测试 + `build:plugin` + 真实 DSH 回归。
