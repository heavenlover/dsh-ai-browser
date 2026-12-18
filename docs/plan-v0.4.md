# v0.4 更新规划（草案，待确认）

> 基线：v0.3.0，10 套测试 229 项全绿（`00c8831`）。
> 参考现状：README 25.3 已知限制、v0.3 遗留问题、AI 使用场景中的高频痛点。

## 0. 目标与底线

- 不改红线：语义优先截图兜底、@eN 引用诚实（过期必须报错/显式重绑）、不可信内容围栏、人在环确认、会话隔离与留痕。
- 每次更新都要可测试：daemon 侧优先补 `tests/*.ts` 断言；宿主侧补 `tests/client-smoke.ts` / `plugin-smoke.ts` / `v0.4.ts`；最终 `bun run test` 与 `bun run build:plugin` 全绿。
- 兼容性：新增 RPC/工具/路由一律「加字段不破旧字段」；工具数量、README、SKILL 同步更新。

## 1. 五个候选大更新（建议全部做，按顺序）

### U6 · 跨域 iframe / OOPIF 支持（补齐 25.3 最大限制）

**动机**：登录、支付、验证码、嵌入式编辑器大量在跨域 iframe（OOPIF，独立 CDP target）里。当前 `collectPageModel` 只遍历 `Page.getFrameTree`（同进程 iframe），OOPIF 里的元素完全看不见，AI 只能靠 eval 盲搜或截图。

**方案**
- 在 `session.ts` 的 `bindPage` 里对页面调用 `Target.setAutoAttach({ autoAttach: true, waitForDebuggerOnStart: false, flatten: true })`，把 `Target.attachedToTarget` 拿到的 OOPIF target 建成**子 CDP 会话**（`cdp.send('Target.sendMessageToTarget'...)` 或 Playwright 的 `page.frames()` 里带 `_session` 的 frame），存入 `tab.oopifs: Map<frameId, ChildCdp>`。
- `Page.getFrameTree` 的 frame 若在 `tab.oopifs` 里有子会话，就用子会话去 `collectFrameElements`；快照的 `entry` 增加 `targetId`（或 `cdpKey`），`framePath` 沿用。
- `act/steps.ts` 的 `resolveRef` / `objectIdOf` / `scrollIntoViewAndRect` / 点击坐标：按 `entry.targetId` 选用子 CDP；坐标需要 `DOM.getBoxModel` 或 `Runtime.callFunctionOn` 取 `getBoundingClientRect` 后加上 iframe 在主 frame 的偏移（用主 frame 的 `contentFrame` 元素 rect + 滚动）。点击仍走主 CDP `Input.dispatchMouseEvent`（输入事件在页面主坐标里）。
- `find` / `read` / `shot(annotate)`：`find/read` 复用 `collectPageModel` 自动覆盖；`annotate` 目前只标主 frame（`e.frameId === mainFrameId` 过滤）——U6 只补「不标跨域」的显式说明与测试，标注扩展放到 U9。
- 生命周期：OOPIF 导航/销毁（`Target.detachedFromTarget`）时清理；`frameNavigated` 时旧子树 snapshot 作废。

**涉及文件**：`packages/daemon/src/session.ts`、`model/snapshot.ts`、`model/inject.ts`、`act/steps.ts`。
**验收/测试**：夹具加 `/oopif-outer`（`<iframe src="http://localhost:<另一端口>/inner">`，Bun 起两个 server 或用 `127.0.0.1` 与 `localhost` 区分 origin）；`browser_open` 后 `snapshot` 能看到 iframe 内按钮/输入框并带 `@eN`；`fill`/`click` 在跨域 iframe 内生效；过期后 `STALE_REF`。
**风险**：CDP 子会话事件路由、坐标换算、Playwright `frame` 与原生 CDP 混用；先做「读/点/填」三件事，复杂拖拽可后续补。

### U7 · 会话持久化与崩溃恢复（storageState + tabs）

**动机**：daemon/内核重启后所有会话消失（用户已遇到「内核重启后没有标签页」的空态）；AI 需要「上次登录还在」的连续性，否则每次都重新登录/过验证码。

**方案**
- 会话状态落盘：`<data>/sessions/<safe(sessionId)>.json`，内容：`cookies`（Playwright `context.storageState()`）、`origins`（localStorage）、`tabs: [{id, url, title}]`、`activeTab`、`paused`、`policy`、`createdAt/lastUsedAt`，写盘节流（如每 2s / 关键动作后）。
- 启动时 lazy 恢复：第一次 `ensure(sessionId)` 若内存无会话且磁盘有存档 → 新建 context 并 `context.addCookies(state.cookies)`，逐个 `newTab` 打开上次非 about:blank 的 URL（受并发/超时保护），重建后 `pushEvent('session.state', { restored: true })`。可通过策略/环境变量 `AIB_PERSIST=0` 关闭，或用 `browser_session({op:'forget'})` 清除存档。
- 内核崩溃回调（`kernel.onDisconnected`）：保留磁盘存档；面板状态增加 `restorable: true` + 「恢复会话」按钮调用 `session.restore` RPC（因为用户可能不希望自动打开几十个标签）。
- `browser_session` 增加 `op: status|reset|close|save|restore|forget`；`panel.state` 增加 `restorable`、`storage: { cookies: n, origins: n }`。
- 安全：storageState 含 cookie，文件权限 0600（Windows 尽力），不写 trace；`session.close` 默认保留存档还是清除？→ 明确：`reset/close` 清会话但保留存档，`forget` 才删。

**涉及文件**：`session.ts`、`session-ext.ts`、`main.ts`、protocol、host `/ai-browser/cmd`（`restoreSession`/`saveSession`/`forgetSession`）、client 空态按钮。
**验收/测试**：`tests/v04.ts`：开页 → 设置 cookie/localStorage → 停 daemon（`daemon.shutdown`）→ 起新 daemon → 同 `sessionId` 调 `browser_open`/`status` 看到恢复的 cookie；`session.restore` 恢复标签；`forget` 清存档。
**风险**：大量标签恢复时的性能；Playwright `storageState` 与 `newContext({storageState})` 可以直接用，cookies 注入最稳；导航必须 http/https（过滤非法 URL）。

### U8 · 等待 / 可操作性诊断 / 元素检查（让 AI 少踩空）

**动机**：AI 失败大多是「元素还没出现」「被遮罩挡住」「下拉弹层没关」「点了没反应」。现在 `wait` 只有 load/idle/network/text/ref/gone，缺少 selector/url/response；`resolveRef` 失败只报 STALE_REF；`inspect` 没有。

**方案**
- `browser_wait` 扩展：`for: selector`（CSS，`selector` 参数）、`url`（`url` 支持 * 通配或 /正则/）、`response`（`url` 匹配 + 可选 `status`/`minStatus`，复用 journal NetState 的请求表轮询）、`js`（表达式为真）。支持 `timeout_ms`，返回 `ok/elapsedMs`。
- 新动作 `clickAt{x,y}`（画布/视频/自绘控件兜底）与 `moveTo{x,y}`；`browser_act` 的每个 step 可带 `waitFor: { selector? , text? , ms? }`（步后等待，超时不致失败而记 warning）。
- 点击可操作性诊断：`click` 命中前用隔离世界 `elementFromPoint` 判断命中的是不是目标或其祖先/子节点；被遮挡时返回 `code: 'OBSCURED'`，message 带「被 @eN 或 <tag> 遮挡」，并自动尝试 `scrollIntoView` 后再判定一次；仍遮挡则报错并给出「可用 browser_snapshot/within 查看遮挡层」提示。
- 新工具 `browser_inspect({ref})`：返回元素 `role/name/tag/attributes/id/class/rect/visible/disabled/checked/focused/inPasswordForm`、推荐 CSS 选择器（id > name > 稳定的 data-testid/aria-label > 结构路径）、邻近文本、所属 form。便于调试与生成定位器（也为未来 selector 模式铺路）。
- 新动作可选 `click` 的 `timeout_ms` / `retry`：默认对 `STALE_REF` 不重试（诚实原则），但对「瞬时遮挡」最多重试 1 次并标明 `retried:true`。

**涉及文件**：`session-ext.ts`（wait）、`act/steps.ts`、`session.ts`、`main.ts`、protocol、plugin 工具描述/SKILL、tests/v04。
**验收/测试**：夹具加 `/overlay`（按钮被透明层盖住）、`/async-btn`（1.5s 后出现）、`/slow-api` 响应等待；测 `wait selector/url/response/js`、`OBSCURED` 诊断、`inspect` 输出字段、`clickAt` 在 canvas 上触发坐标事件。
**风险**：`elementFromPoint` 对 shadow DOM / iframe 的边界；`wait response` 需要 `Network.enable`（已开）且注意请求表环形 300 条的窗口。

### U9 · 多模态视觉回传 + 标注增强（补齐「截图只回路径」）

**动机**：25.3 说截图只落盘路径；多模态模型（qwen4-max / deepseek-v4.1 支持图片）看一张标注图比看 200 行快照更准（布局、图表、验证码、画布）。当前 `browser_shot` 返回路径，模型只能「知道有文件」却看不到图。

**方案**
- 先探测 DSH `tools.register({output:{render}})` 是否支持图片内容块（image block / attachment）。实施时用最小探针脚本验证：
  - 若支持：`browser_shot` 的 `execute` 返回结构化 `{ kind:'success', text, image: { dataUrl | base64, mime, width, height } }`，`output.render` 返回 `[{type:'text',...},{type:'image', dataUrl}]`；`browser_shot({inline:true})` 才内联（默认不内联，避免 token 爆炸），并保留 `path`。
  - 若不支持：提供 `browser_shot({out: 'path'})` 不变，另加 `browser_shot({annotate:true})` 后返回一个可点击的本地文件路径 + 在面板时间线展示缩略图；在 README 明确「DSH 版本不支持 image block」。
- `annotate` 增强：标注覆盖 iframe（用 frame 偏移 + 子会话 rect）与多标签区域；给 `browser_shot` 加 `grid:true`（绘制 10% 网格与坐标刻度）和 `zoom:{ref?, x,y,w,h}`（局部放大 2x，用于小字/验证码/图表）。
- `browser_shot` 支持 `clip:{x,y,w,h}`（页面坐标，来自坐标点击兜底时用）、`quality`（jpeg）。
- `page.shot` 返回 `bytes/path/width/height`，面板 `/ai-browser/shot?sessionId=&tab=&ref=` 可直接展示最新截图（没有 screencast 时用静帧兜底）。

**涉及文件**：`session-ext.ts`（shot）、`plugin/src/index.ts`（render）、`client/client.js`（时间线缩略图）、protocol、tests。
**验收/测试**：`tests/v04.ts` 断言 shot 文件存在、尺寸正确、annotate 覆盖 iframe 元素；`plugin-smoke` 断言 output.render 对 image 块不报错（探测 DSH 形态后写死）；`client-smoke` 渲染不抛错。
**风险**：DSH 版本差异（先探测再落地）；图片 token 成本（默认不内联 + budget 上限）；大整页截图 JPEG 压缩。

### U10 · 可审计性 + 工程化门禁（补齐 trace/CI/CLI）

**动机**：25.3 说「trace 只记写操作与 snapshot」；没有 CI，回归全靠手跑；CLI 只有旧命令（新功能如 handoff/input/downloads/sessions/tabs 等没暴露）；真实 DSH 桌面端 UI 未自动化实测。

**方案**
- **trace 增强**：`TRACED_METHODS` 扩展（`page.input`/`page.nav`/`page.handoff`/`page.downloads`/`page.shot`/`panel.state` 可按需），每条 trace 记录 `url/title/tab`（脱敏）与 `diff` 摘要；`browser_trace({tail:n, since?})` 工具（或 `session.trace` 已有 RPC，但无工具暴露），可选 `withScreenshots:true` 把关键动作后的 `browser_shot` 落盘路径写进 trace。
- **真实 DSH 冒烟脚本**：`tests/dsh-e2e.ts`（不进 `bun run test`，按 env 开关）：启动 daemon + 模拟 DSH webServer Node req/res + 加载 `lib/index.js`，走 `browser_open → snapshot → act → handoff → resume → closeTab`，并校验 `/ai-browser/*` 全部路由（含 Node IncomingMessage body）。
- **CI（GitHub Actions）**：`windows-latest` + `bun` 安装；步骤：`bun install` → `bun run install-kernel`（带缓存）→ `bun run build:plugin` → `bun run tests/smoke.ts` 等快速子集（完整 229 项在 CI 上需 headless shell + 可能超时，分 job 并设 timeout）。加 `tsc --noEmit` 类型检查（加 `typescript` devDependency；修完现存类型错误）。
- **CLI 补全**：`aib` 增加 `handoff <reason> [--note]`、`resume [--note]`、`input <json-events>`、`nav goto|back|forward|reload`、`downloads`、`sessions`、`wait --for ...`、`find <q>`、`shot --annotate`、`trace tail`；`usage()` 与 README 同步。
- **面板元素选择器（若余力）**：点面板画面上的元素 → `page.inspectAt(x,y)` 返回 `@eN`/选择器，复制给 AI；作为 U10 末尾 bonus。

**涉及文件**：`trace.ts`、`main.ts`（TRACED_METHODS）、plugin 工具、`packages/cli/src/main.ts`、`.github/workflows/ci.yml`、`tsconfig.json`、tests。
**验收/测试**：`tests/v04.ts` 验证 trace 新增字段与脱敏；`bun run test` 全绿；CI 首次跑通；`aib --help` 列出新命令且至少 1 个端到端命令在测试里调用。
**风险**：CI 下载 290MB 内核耗时（用缓存 + 只跑冒烟子集）；typecheck 可能暴露历史类型问题，预留修错时间。

## 2. 建议排期与交付顺序

1. **U6（OOPIF）** —— 最大能力缺口，先做，改动集中在 daemon，测试闭环清晰。
2. **U7（持久化/恢复）** —— 直接解决用户遇到过的「重启后空标签页」，体验收益大。
3. **U8（等待/诊断/inspect）** —— 提升 AI 成功率；新 action 与工具多，注意更新 SKILL 和工具描述。
4. **U9（多模态截图）** —— 先做 15 分钟的 DSH image block 探测，再决定落地形态；不支持的 fallback 也要有。
5. **U10（trace + CI + CLI）** —— 收尾工程化，顺带把 25.3 已知限制逐条划掉。

预计每项改动面：U6 ~600 行、U7 ~350 行、U8 ~400 行、U9 ~300 行、U10 ~300 行（含测试）。

## 3. 备选 backlog（不在本轮主计划，可随时插入）

- 面板「在此处问 AI」/元素选择器（点击画面取 @eN）。
- 自动处理 cookie 同意条 / 常见登录墙识别。
- `browser_act` 的 `select` 支持 label 精确匹配优化；`fill` 支持逐字 `pressSequentially`。
- 会话导出/导入（storageState 打包）。
- 更细的网页截图 OCR（依赖外部模型，暂不做）。
- 主题跟随 DSH 主题变量（目前只用 `prefers-color-scheme`）。
- `browser_shot` 返回的元素高亮框可交互（面板 overlay 显示 @eN）。

## 4. 需要确认的点

1. U9：如果探测到 DSH 不支持 image block，是否接受「面板看缩略图 + 路径 + annotate/zoom 文件」的 fallback？
2. U7：恢复策略默认「自动恢复 cookie/storage，标签需用户点恢复按钮」，还是「全自动连标签一起恢复」？（建议前者，避免一次弹很多页）
3. 是否把 CI（GitHub Actions + 内核缓存）作为 U10 必做项（需要仓库有 Actions 权限）。
