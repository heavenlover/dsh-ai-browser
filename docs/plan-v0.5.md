# v0.5 更新规划（草案，待确认）

> 基线：v0.4.2 之后（13 套 302 项 + `dsh-e2e` 31 项；含尚未提交的 v0.4.1 连接层修复 / v0.4.2 增量更新）。
> 参考：agent-browser（CDP 原生、`snapshot --delta`、`network route`、AX 树）、chrome-devtools-mcp（daemon/CLI 形态）、Tencent BrowserSkill（协议层错误码 / 断点），
> 以及 v0.4 计划里尚未落地的条目（step 级 `waitFor`、面板元素拾取器、cookie 同意条、select label 精确匹配等）。

## 0. 目标与底线

- 不改红线：语义优先截图兜底、`@eN` 引用诚实（过期必须报错 / 显式重绑）、不可信内容围栏、人在环确认、会话隔离与留痕、敏感动作确认闸门。
- 每次更新都要可测：daemon 侧优先 `tests/v05.ts` 断言；宿主侧 `plugin-smoke` / `dsh-e2e`；最终 `bun run test`、`tsc --noEmit`、`test:e2e` 全绿 + `build:plugin`。
- 兼容：新增 RPC / 工具 / 路由加字段不破旧字段；工具 19 → **26**；README / SKILL / 状态文档同步。
- 新增能力同样遵守「不可信页面内容」围栏：网络响应体、控制台文本、AX 树一律包进 `<untrusted-page-content>`。

## 1. 六个候选大更新（按建议顺序）

### U11 · 动作层可编排：step 级 `wait_for` / `timeout_ms` / `optional` + `browser_assert`

**动机**：`browser_act` 现在每步只能给 `@eN ref`；点击后要等异步 UI 出来只能反复 `browser_snapshot`。v0.4 计划里 U8 明确写过「`browser_act` 每个 step 可带 `waitFor: {selector?, text?, ms?}`（步后等待，超时不致失败而记 warning）」但一直没做。另外没有断言工具——做表单回归/校验页面状态时只能说「看快照」。

**方案**
- `browser_act` 每个 step 新增可选字段（`packages/daemon/src/act/steps.ts`、`session.ts`、`protocol` 的 `ActStep`）：
  - `wait_for: { selector?, text?, url?, ms? }` —— 该步成功后等条件满足（复用 `page.wait` 的判定逻辑）；超时**不算失败**，结果带 `step.waitTimedOut: true` + warning 文本。
  - `timeout_ms` —— 覆盖该步默认超时（当前全局 15000）。
  - `optional: true` —— 失败不中止后续步骤，结果 `ok:false, optional:true`；总 `ok` 仍按必选步骤计算。
  - `type` 的 `delay_ms` —— 逐字输入时的按键间隔（`pressSequentially` 风格）。
- 新工具 `browser_assert({ ref?|selector?, url?, text?, value?, visible?, checked?, count? })`：
  - 返回 `{ ok: true/false, actual, message }`，**不抛错**（断言失败是结果不是异常）。
  - 支持组合条件：`text`（包含 / 正则）、`url`（子串 / 通配）、`visible`（元素可见）、`value`（输入框值）、`count`（选择器匹配个数）。
  - 内部：复用 `browser_inspect` 的求值函数与 `wait` 的 matcher。
- 涉及文件：`packages/protocol/src/index.ts`、`packages/daemon/src/act/steps.ts`、`session.ts`、`session-ext.ts`（新增 `proto.assert`）、`main.ts`（`page.assert` 路由 + TRACED）、`packages/plugin/src/index.ts`（`browser_assert` + `browser_act` 描述）、`packages/cli/src/main.ts`。
- 验收 / 测试（`tests/v05.ts`）：
  - 夹具 `/async-btn`（1.5s 后出现按钮）与 `/slow-api`：`click` 后 `wait_for:{selector:'#later'}` 成功；`wait_for` 超时返回 warning 且 `ok` 仍为 true。
  - `optional:true` 的失效步骤不阻断下一步；`timeout_ms` 生效。
  - `browser_assert` 对存在/文本/值/URL 的真假两种返回。
- 风险：`wait_for` 在确认闸门之后执行；`optional` 步骤命中敏感动作时仍走确认（不能被 optional 绕过）；`assert` 是只读，不写 trace 写操作也无副作用。

### U12 · 网络可控性：响应体 / mock / 改写 / (HAR)

**动机**：`browser_net` 只有「最近请求列表 + block/unblock」。调试 SPA/接口时看不到 JSON 响应；做前端联调/复现需要 mock 接口或改写到本地。agent-browser 有 `network route`。

**方案**（`packages/daemon/src/journal.ts`、`session-ext.ts`、`policy.ts`）
- `browser_net` 新增 op：
  - `detail {id}` —— 单条请求的完整信息：method / url / status / mime / 耗时 / 大小 / 请求头（脱敏 Authorization/Cookie）。`with_body:true` 时用 `Network.getResponseBody({requestId})` 取响应体（截断 8KB；`application/json` 尝试美化）。取不到（页面已导航/缓存淘汰）→ 明确报错「响应体已被浏览器丢弃，请在请求发生后立即读取」。
  - `mock {pattern, status?, headers?, body?, delay_ms?}` / `unmock {pattern}` / `mock-clear` —— CDP `Fetch.enable` + `Fetch.requestPaused`：匹配 `pattern`（URL 通配，支持 `*`）的请求 `Fetch.fulfillRequest` 返回假响应；不匹配的 `Fetch.continueRequest`。`pattern` 支持 `*` 通配与 /正则/。
  - `rewrite {pattern, url}`（可选，低优先）—— `Fetch.continueRequest({ url })`。
  - `har {out?}` —— 低优先，放 backlog。
- 安全/确认闸门：`mock` / `rewrite` 属于「改变页面看到的响应」，是否过确认闸门？建议默认**不过**闸门（它是调试动作，不碰真实网络、不可逆风险低），但写 journal（`kind='action'`）与 trace。
- **实现注意**：`Fetch.enable` 后所有匹配请求都会 paused，必须在 `Fetch.requestPaused` 里对每条请求处理（fulfill 或 continue）否则挂起；处理函数在 tab 上只注册一次（`tab.net.mockHooked`）。mock 与现有 `Network.setBlockedURLs` 并存（先 block 后 mock 的顺序需实测）。
- 涉及文件：`journal.ts`（NetState 加 `requestId → NetRequest` 索引、mock 表）、`session-ext.ts`（`proto.net` 新 op）、`plugin`（`browser_net` 参数/描述）、`cli`（`net detail|mock|unmock`）。
- 验收 / 测试：夹具加 `/api/json`（返回 `{ok:true, items:[...]}`）；页面 `fetch('/api/json')` 后 `browser_net({op:'detail', with_body:true})` 含 `"items"`；`mock` 后页面 fetch 拿到假数据；`unmock` 后恢复真数据；`detail` 对不存在 id 报 NOT_FOUND。
- 风险：Fetch 拦截期间页面所有请求经 CDP 往返，有轻微延迟（只在 mock 生效期间）；`Fetch.requestPaused` 在已销毁 tab 上的清理（`Fetch.disable`）。

### U13 · 环境模拟：`browser_env`（viewport / UA / locale / timezone / 深浅色 / 离线 / 限速 / HTTP Auth）

**动机**：要测移动端布局、要找深色模式 bug、要复现断网/慢网、要过 HTTP Basic Auth。现在都不行：`newContext` 里写死 `viewport 1280×800, locale zh-CN, timezone Asia/Shanghai`（`kernel.ts:163`），运行期改不了。

**方案**
- 新工具 `browser_env({ ... })`（`packages/daemon/src/session-ext.ts` 新增 `proto.env`，`main.ts` 路由 `page.env`）：
  - 无参数时返回当前环境快照：`{ viewport, userAgent, locale, timezone, colorScheme, offline, throttled, hasHttpAuth }`。
  - 修改（全部在运行期生效，不需要重建 context）：
    - `viewport {width,height}` → `page.setViewportSize`（**panel.state 的 viewport 已从 `page.viewportSize()` 实时取**，坐标映射自然跟上；切 tab 对每个 tab 分别处理或只当前 tab）。
    - `user_agent` → CDP `Emulation.setUserAgentOverride`。
    - `locale` → `Emulation.setLocaleOverride`（需要先 `Page.enable`）。
    - `timezone` → `Emulation.setTimezoneOverride`。
    - `color_scheme: 'light'|'dark'|'no-preference'` → `Emulation.setEmulatedMedia({features:[{name:'prefers-color-scheme',value}]})`。
    - `offline: true|false` / `throttle: {downloadKbps, uploadKbps, latencyMs}` → `Emulation.setClientHintsOverride`? 不需要；用 `Network.emulateNetworkConditions({offline, latency, downloadThroughput, uploadThroughput})`。
    - `http_auth: {username, password}` / `clear_http_auth` → Playwright `context.setHTTPCredentials(...)`（若 Playwright 提供；否则 CDP `Fetch.enable` + `Fetch.authRequired` 应答，见 U12 的 Fetch 钩子复用）。
  - 环境设置写进会话（`s.env`），`session save` 可选择性持久化（见确认点 2）。
- 涉及文件：`packages/daemon/src/session-ext.ts`、`session.ts`（Session.env）、`kernel/kernel.ts`（如需 setHTTPCredentials）、`main.ts`、`plugin`（`browser_env`）、`cli`。
- 验收 / 测试：viewport 改成 480×800 后 `snapshot` 状态行含「视口 480×800」；`color_scheme='dark'` 后 `browser_eval("matchMedia('(prefers-color-scheme: dark)').matches")` 为 true；`offline:true` 后 `browser_open` 新 URL 失败并给明确错误，`offline:false` 后恢复；`user_agent` 覆盖后 `navigator.userAgent` 含自定义串；`throttle` 只断言 `/slow-api` 仍能完成（耗时放宽阈值，避免 flake）。
- 风险：viewport 变化影响面板坐标映射（已实时取）；`Emulation` 类命令对当前 tab 生效，其他 tab 需分别调用（文档说明「只作用于当前 tab」或工具参数 `tab`）。

### U14 · 可观测性：`browser_console` + `browser_snapshot({ax:true})` + `browser_pdf`

**动机**：页面报错现在混在 `browser_events` 里，只有一行 160 字、没有堆栈；agent-browser 以可访问性树为主视图（`Accessibility.getFullAXTree`），我们只有 DOM 注入视图；导出 PDF 是常见交付。

**方案**
- `browser_console({ since?, level?, limit?, clear? })`：`journal.ts` 的 `Runtime.consoleAPICalled` / `Runtime.exceptionThrown` 记录改为结构化（保留 level、文本 240 字、exception 的 `stack` 首行 + 文件行号）；journal 的 `push` 目前只存字符串（`JournalEntry.text`），可加 `meta?` 字段或把 stack 拼进 text（截断）。工具返回：
  ```
  #12 [error] Uncaught TypeError: x is undefined (app.js:120)
  ```
  同时保留 `browser_events({kinds:['console','exception']})` 兼容。
- `browser_snapshot({ ax: true })`：CDP `Accessibility.enable` + `Accessibility.getFullAXTree` → 渲染为按 `depth` 缩进的 `role "name" [checked/disabled/...]` 文本（最多 300 行，budget 截断）；作为 `text` 返回、`kind:'ax'`。OOPIF 子 frame 的 AX 树（`Accessibility.getFullAXTree` 子 session）放 backlog。
- `browser_pdf({ path?, format?, landscape?, print_background?, scale? })`：`Page.printToPDF`（`page.pdf()`），写到 `<data>/shots/<ts>.pdf`，返回 `{ path, bytes }`；非 headless 内核 → 明确 `BLOCKED_BY_POLICY`/`INTERNAL` 提示「PDF 需要无头内核」。
- 涉及文件：`journal.ts`、`session-ext.ts`（`proto.console` / `proto.shot` 旁加 `proto.pdf`、snapshot 的 ax 分支在 `session.ts`/`snapshot.ts`）、`main.ts`、`plugin`（2 个新工具 `browser_console` / `browser_pdf`，以及 `browser_snapshot` 新参数 `ax`）、`cli`。
- 验收 / 测试：`browser_eval("setTimeout(()=>{throw new Error('boom')},0)")` 后 `browser_console` 含 `boom`；`console.error('xx')` 出现；`ax:true` 的返回含 `heading "简单页面"` / `button "点我"`；`browser_pdf` 后文件存在、头 5 字节是 `%PDF-`。
- 风险：`Accessibility.getFullAXTree` 需要 `Accessibility.enable`；`printToPDF` 在 headless-shell 上是否可用需实测（Playwright 的 `page.pdf` 只支持 chromium headless；headless-shell 应该走同一条 CDP）。

### U15 · 面板元素拾取器：点画面取 `@eN` / 选择器

**动机**：AI 用 `@eN` / 选择器，人看到的是画面上的一个按钮——「让用户在面板里点一下，把 @eN 复制给 AI」是 v0.4 计划的 U10 bonus / backlog 项，目前没做。

**方案**
- daemon：`proto.inspectAt(sessionId, { x, y, tab })` —— 主世界 `document.elementFromPoint(x,y)` 取元素；复用 `inspect` 的 `recommendSelector` 与 `role/name` 算法；再在 `tab.snapshot.refs` 里按同一元素匹配 `@eN`（没有就返回 null + selector）。返回 `{ ref?, selector, role, name, rect }`。
- HTTP：`POST /ai-browser/cmd { action:'pick', sessionId, tab?, x, y }`（与现有 cmd 一起，免新路由）或 `GET /ai-browser/pick?...`。
- client（`packages/plugin/client/client.js`）：舞台上加「拾取」按钮/或按住 Alt 点击（不进 pointer 转发）；命中后 toast 显示 `@eN button "保存"`，点击复制到剪切板（`navigator.clipboard.writeText`）；拾取模式有视觉提示（十字光标）。
- 涉及文件：`session-ext.ts`、`main.ts`（路由无需新增，cmd 里加 case）、`plugin/src/index.ts`（/cmd 的 action 分发）、`plugin/client/client.js`、`tests/client-smoke.ts`（断言拾取处理器存在）、`panel-smoke.ts`（pick 返回 ref/selector）。
- 验收 / 测试：panel-smoke 对夹具按钮坐标 `POST /cmd {action:'pick', x, y}` 返回 `ref` 匹配快照里的按钮；无快照时返回 selector 而不报错。
- 风险：坐标是「舞台像素 → 页面视口 CSS 像素」的映射（与现有 pointer 转发同一套公式，需复用）；canvas 没有选择器；拾取模式不能吞掉正常点击转发。

### U16 · DevTools 面板视图：Elements / Application / Performance

**动机**：做完 U12（Network）+ U14（Console）后，DevTools 里另三个高频面板 AI 仍看不到：Elements 的原始 DOM / computed style / 匹配规则、Application 的 cookie / localStorage / sessionStorage、Performance 的指标（JS 堆、节点数、布局次数、加载耗时）。

**DevTools 面板对照（做完 U11–U16 后）**

| DevTools 面板 | 现有 / 本轮能做到 | 做不到的 |
| --- | --- | --- |
| Elements | `browser_snapshot`（语义树）、`browser_inspect`（属性/选择器/可见性/checked/focused）；**U16** `browser_dom`（html/styles/rules/outline） | 完整 3D 层叠、事件监听器面板 |
| Console | **U14** `browser_console`（level / text / stack / 位置）+ 现有 `browser_events` | — |
| Network | 现有 `browser_net list` + block；**U12** `detail/body/mock/rewrite` | HAR、瀑布图 |
| Application | **U16** `browser_storage`（cookies / local / session / set / delete / clear） | IndexedDB、Service Worker、Cache Storage |
| Performance | **U16** `browser_perf`（CDP `Performance.getMetrics` + navigation/resource timing） | Lighthouse、Trace 火焰图 |
| Sources / Recorder / Coverage | 不做（可用 `browser_eval` 逃生口） | — |

**方案**
- `browser_dom({ op, ref?|selector?, depth?, budget? })`（Elements）：
  - `op:'html'` —— `outerHTML`（截断 2KB；input 的 value 用当前值、password 一律 `••••`）。
  - `op:'styles'` —— computed style 常用子集：`display/position/visibility/opacity/z-index/overflow/pointer-events/color/background-color/font/display-family/flex/grid/transform` + 盒模型（rect + padding/margin/border）。
  - `op:'rules'` —— 匹配的 CSS 规则（遍历 `document.styleSheets` 用 `el.matches(rule.selectorText)`；跨域样式表读 `cssRules` 会抛 → 吞掉并提示「N 张跨域样式表读不到」；不引 CSS domain，避免 nodeId 维护）。
  - `op:'outline'` —— 子元素树（`tag#id.class` 前 N 层，带对应 `@eN`，默认 depth=3）。
- `browser_storage({ op, kind?, key?, value?, origin?, domain? })`（Application）：
  - `op:'cookies'`（可跟 `domain`/`url` 过滤）—— Playwright `context.cookies()`；值截断 200 字。
  - `op:'local'` / `'session'` —— 当前 origin 的 `localStorage` / `sessionStorage` 全量枚举（key → value 截断）。
  - `op:'set'` `{kind:'local'|'session', key, value}` / `op:'delete'` `{kind, key}` / `op:'clear'` `{kind}` —— 写操作**过确认闸门**（rule=`storage-write`，可 remember），避免 AI 随手改 token/登录态。
  - 写操作不写 trace 明文；trace 的 params 脱敏正则检查一下 `trace.ts`，补 storage 相关字段（cookie/localStorage 的值）。
- `browser_perf({ op })`（Performance）：
  - `op:'metrics'` —— CDP `Performance.enable` + `Performance.getMetrics`：`{ Nodes, Documents, JSHeapUsedSize, JSHeapTotalSize, LayoutCount, RecalcStyleCount, LayoutDuration, RecalcStyleDuration, ScriptDuration, TaskDuration }`。
  - `op:'navigation'` —— `performance.getEntriesByType('navigation')[0]` 的 `domContentLoadedEventEnd / loadEventEnd` + FCP（`getEntriesByName('first-contentful-paint')`）。
  - `op:'resources'` —— `performance.getEntriesByType('resource')` 最慢 / 最大 Top 10（name/type/duration/transferSize）。
- 涉及文件：`session-ext.ts`（`proto.dom` / `proto.storage` / `proto.perf`）、`main.ts`（3 条路由 + TRACED）、`plugin/src/index.ts`（3 个工具）、`cli`（`dom` / `storage` / `perf` 命令）、`trace.ts`（脱敏）。
- 验收 / 测试（`tests/v05.ts`）：`browser_dom({op:'styles', selector:'#b1'})` 含 `display`；`op:'html'` 含 `<button`；`op:'rules'` 返回夹具页规则；`browser_storage({op:'local'})` 能看到 `browser_eval` 设的 key；`op:'set'` 过确认闸门（返回 needs_confirmation），approve 后写入生效；`browser_perf({op:'metrics'})` 含 `JSHeapUsedSize`；`op:'resources'` 含 `/slow-api`。
- 风险：`document.styleSheets[i].cssRules` 跨域会抛（吞掉 + 提示）；`Performance.getMetrics` 需要先在页面 CDP 会话上 `Performance.enable`（幂等标记）；cookie 值可能是凭证，只在工具结果里返回、不进 trace。

## 2. 工程化（随 U11–U16 一起）

- CLI（`packages/cli/src/main.ts`）补：`assert`、`net detail|mock|unmock`、`env`、`console`、`pdf`、`dom`、`storage`、`perf`。
- `TRACED_METHODS`（`main.ts`）加 `page.assert`、`page.env`、`page.console`、`page.pdf`、`page.dom`、`page.storage`、`page.perf`（`page.net` 已有）；trace 脱敏补 storage 参数。
- 测试：新增 `tests/v05.ts`（~40 项），`bun run test` 13 → 14 套；`dsh-e2e` 工具注册数断言 19 → **26**。
- 文档：README 工具表（19 → 26）、`PROMPT_SECTION` 加一句断言/环境/console 用法、`skills/ai-browser/SKILL.md`、`docs/status-v0.5.md`。
- 面板：U13 viewport 变化自动反映（`panel.state.viewport` 实时取）；U15 新拾取交互走 client-smoke 覆盖。

## 3. 建议排期与交付顺序

1. **U11（动作层可编排 + assert）** —— 最高频痛点，改动集中在 `steps.ts`，测试闭环清晰。
2. **U12（网络可控性）** —— 调试/联调刚需，涉及 CDP Fetch 的细节最多，留足实测时间。
3. **U13（环境模拟）** —— 面广但每条命令独立，风险低。
4. **U14（可观测性）** —— console 结构化 + AX 树 + PDF，工程量适中。
5. **U16（DevTools 面板视图）** —— Elements / Application / Performance，把「开发者工具」补齐到 5 个常用面板。
6. **U15（面板拾取器）** —— 体验向，最后做；若时间紧可只做 daemon `inspectAt` + cmd，UI 下轮再接。

预计每项改动面：U11 ~350 行、U12 ~500 行、U13 ~300 行、U14 ~300 行、U15 ~250 行、U16 ~400 行（含测试）。

## 4. 备选 backlog（不在本轮主计划，可随时插入）

- HAR 导出（U12 的 `har` op）。
- OOPIF 子 frame 的 AX 树（U14 的 ax 模式已覆盖主 frame）。
- IndexedDB / Service Worker / Cache Storage（U16 的 storage 只做 cookie/local/session）。
- Performance Trace 火焰图 / Lighthouse（U16 只做 metrics + navigation/resource timing）。
- 跨 frame `drag`。
- trace 含截图（`withScreenshots`）与 trace 回放。
- cookie 同意条 / 登录墙识别与自动处理。
- 面板主题跟随 DSH 主题变量。
- `AIB_INLINE_IMAGES=1` 在真实 DSH 的验证。
- select 支持 label 精确匹配；fill 支持 `pressSequentially`（U11 的 `delay_ms` 部分覆盖）。
- `browser_shot` 元素高亮框交互化。
- 视口/设备模拟预设（iPhone / Pixel 预设尺寸 + UA）。

## 5. 需要确认的点

1. **U12 的 mock 是否需要过确认闸门**（它不碰真实网络，但会改页面看到的响应）？建议默认不过闸门、只记 trace/journal。
2. **U13 的环境设置是否写进 `session save`**（restore 时恢复 viewport/UA 等），还是只保留在当前会话直到 reset？建议：保存 `viewport` 与 `color_scheme`，其余不存。
3. **U15 的拾取交互形态**：按住 Alt 点击画面 / 或加一个「拾取」按钮进入模式？建议加按钮 + Alt 快捷。
4. **U14 的 `browser_pdf` 是否本轮做**（headless-shell 上 printToPDF 需实测；若不可用则降级为只支持完整 Chromium headless）？
5. **U16 的 storage 写操作（set/delete/clear）过确认闸门**（rule=`storage-write`）是否 OK？cookie 值要不要在工具结果里遮掉一半（比如只显示前 8 位）？
6. 上述 6 项是否全部做，还是先挑 2–3 项（比如 U11 + U12 + U13）？
