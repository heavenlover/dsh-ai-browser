# v0.7 完成记录（人机协同组）

> 基线：v0.6.0（30 工具，22 套 590 项 + `dsh-e2e` 31 项）→ v0.7.0。
> 范围：**U24 人机协同**——`browser_ask`（向用户提问）+ `browser_highlight`（画面高亮框），面板侧配套问题卡/高亮层/「等你回答」状态。
> 验收：`tsc --noEmit` 0 error；`bun run test` **23 套 641 项**全绿；`dsh-e2e` 31 项；`build:plugin` 已重建。

## 一、总览

| 更新 | 内容 | 状态 |
| --- | --- | --- |
| `browser_ask` | 面板里弹一张问题卡（选项按钮 / 多选 / 可选自由文本），阻塞等回答；超时不抛错；不暂停会话；新提问顶掉旧提问 | ✅ |
| `browser_highlight` | 在面板画面上框出元素并滚到视口（`ref`/`target`/`selector`/`refs[]` + `label` + `ttl_ms`），不改 DOM；不传目标则清空 | ✅ |
| 面板 | `panel.state.ask` / `panel.state.spotlight`、`status='ask'` + 紫色「等你回答」胶囊、问题卡（`aib-ask`）、脉冲高亮层（`aib-spot`）、`/ai-browser/cmd { action:'answer' }` | ✅ |
| 工具数 | 30 → **32** | ✅ |
| 测试 | 新增 `tests/v07-collab.ts` 28 项；`panel-smoke` 57→75（+18）；`client-smoke` 21→26（+5）；工具数断言 30→32 | ✅ |

## 二、实现要点

### `browser_ask` → `page.ask` / `page.answer`
- `protocol`：`AskRequest` / `AskAnswer`；推送事件 `session.ask`（面板可即时弹卡，poll 也能拿到）。
- `session.ts`：`PendingAsk` + `Session.ask` + `Session.lastAsk`；`settleAsk()`（回答/超时/关闭/内核重启时收尾，**不挂死**：`session.close`、kernel 重启、`SessionManager.closeAll` 都调）。
- `proto.ask`（`session-ext.ts`）：`question` 必填（空 → BAD_PARAMS）；`options` ≤12、`multi`、`allow_text`（默认 true）；`timeoutMs` 默认 120000、上限 1h；挂起新提问前先 `settleAsk(旧)`（旧返回 `answered:false, timedOut:true`）；**不设 `s.paused`**（提问不是接管）；返回 `{answered, choice?, choices?, text?, elapsedMs, timedOut?}`。
- `proto.answer`：校验 `requestId`（不匹配/无挂起 → `{ok:false, found:false}`，不报错）；`choices[]`（多选）、`choice`（单选）、`text`（补充 ≤2000）；结束挂起并 resolve。
- `panelState`：`status` 顺序 `handoff/paused → ask → confirm → no-tabs → idle`；`ask{requestId,question,options,multi,allow_text,createdAt,deadlineAt}`。
- 插件 `browser_ask({question, options?, multi?, allow_text?, timeout_ms?})` → 输出「用户已回答：选择：…；补充：…」或「用户未在 Ns 内回答（超时/已取消）」。RPC 超时 = `timeout_ms + 15s`。

### `browser_highlight` → `page.highlight`
- 目标四选一/可叠加：`ref`（`@eN`）、`target`（语义定位器，复用 `resolveTarget`，OOPIF 走 Playwright 句柄）、`selector`、`refs[]`（多框）。
- 坐标：`getBoundingClientRect()` 的视口 CSS 像素（与 `pickAt`、面板 pointer 转发同一口径）；`scroll !== false` 时先滚进视口再量；`ref` 路径的 `resolveTarget` 返回 `entry/worldId`（不是 objectId）→ `oidOf()` 统一转 objectId；OOPIF 用 `oopifPoint` + `boundingBox`。
- 结果写 `tab.spotlight = { boxes, ts, ttlMs }`（新调用替换旧的；空目标清空）；`panel.state.spotlight` 只在 `Date.now() - ts < ttlMs` 时返回；同时推 `page.spotlight` 事件。
- 输入不合法（找不到元素）→ `{ok:false, count:0, boxes:[], errors?}`，插件输出「没有可高亮的元素」，**不抛错**；部分成功时带 `errors[]`。
- `TRACED_METHODS` 加 `page.highlight`；`page.ask`/`page.answer` 不记 trace（提问内容可能含敏感信息？——答案在 `session.lastAsk` 里，不写 trace）。

### 面板（`packages/plugin/client/client.js`）
- `statusView`：`state.ask` → `{kind:'ask', dot:'ask', text:'等你回答'}`；`SidebarTitle` 颜色 `#a78bfa`；CSS `.aib-pill.ask` / `.aib-dot.ask`。
- 问题卡 `aib-ask`（`role="dialog"`）：问题文本、选项 chip（`aria-pressed`；`multi` 点选切换，单选 + `allow_text:false` 点击即答）、可选 textarea、`回答`（`cmd('answer', {requestId, choice|choices, text})`）/`跳过`（`choice:null, choices:[], text:''`）、倒计时；`ask.requestId` 变化时清空本地选择状态。
- 高亮层：Stage 新增 `spotlight` prop；每个 box 用 `left/top/width/height` 百分比（`rect.x/vw*100%` 等，与指针转发同一映射）画 `.aib-spot`（脉冲动画）+ 标签 `.aib-spot-l`（`label || ref || role "name" || selector`），`pointer-events:none`。
- `/ai-browser/cmd` 新 action `answer` → `page.answer`；无挂起时返回 `{ok:false, found:false, error:'no pending ask'}`。
- 插件 `PROMPT_SECTION` 加一句（ask/highlight 用法与分工、超时自行决策）；`browser_handoff` 描述未改（分工写在 SKILL）。

### 工程
- `protocol`：`AskRequest` / `AskAnswer` / `SpotlightBox`；`PushEvent` 加 `session.ask` / `page.spotlight`。
- `main.ts`：路由 `page.ask`、`page.answer`、`page.highlight`。
- 插件：工具 32；`/ai-browser/cmd` `answer`。
- CLI：`aib highlight <css|@eN> [--label L] [--ttl ms]`；`aib ask <question> [--options a,b,c] [--multi] [--answer <choice>]`（无面板时用 `--answer` 自动应答，便于脚本调试）。
- SKILL：新增「人机协同（v0.7）」节 + description 加两工具；README：状态行 v0.7、§17 工具表 32（`browser_ask`/`browser_highlight` 两行）、§18 新 RPC/事件。
- 顺带补两个 v0.6 小口子：`trace.ts` 对 `page.forms` 的 `values` 一律掩码（上一轮已修）；`browser_extract save` 文件名去前导点/`..`（本轮）。

## 三、测试

```
smoke 15   plugin-smoke 20   m1 38   m2 29   panel-smoke 75（+18：ask/answer/highlight）
m4 28   m5 19   client-smoke 26（+5：ask 卡片/spotlight 源码）   lib-smoke 8   client-conn 25
v03 20   v04 21   v042 22   v05-obs 45   v05-act 21   v05-net 21   v05-env 22   v05-media 18
v06-forms 38   v06-locator 38   v06-extract 35   v06-verify 29   v07-collab 28（新）
合计 23 套 641 项 + dsh-e2e 31 项
```

- `tests/v07-collab.ts`（28 项，接入 `bun run test`）直接走 daemon RPC：`browser_ask` 挂起 → 第二条连接 `page.answer` → 返回选择/补充；结构化 `page.ask` 返回 `{answered, choice, elapsedMs}`；超时 `answered:false, timedOut:true`；新提问顶掉旧提问；`multi` 多选、`allow_text:false`、空 question → BAD_PARAMS；`highlight` 的 ref/target/selector/refs 与 ttl 过期、长页滚动、找不到不抛错；`session.close` 时挂起的 ask 被收尾（不挂死）。
- 单跑：`test:v07collab`。
- 本机（Windows）用 `AIB_KERNEL_PREF=headless`；跑前 `daemon stop` + 删 `.data/daemon.json`。

## 四、未做 / 已知限制

- `browser_ask` 的答案不写 trace（`session.lastAsk` 只在内存）；如需审计可加。
- 同一会话只有一个挂起提问（新顶旧）；同一 daemon 可同时有多个会话各自挂起。
- `highlight` 只画矩形框（元素 bbox），不做 padding/圆形/箭头；视口外的部分不裁剪（按整框画进 stage 会溢出，CSS `overflow:hidden` 裁掉）。
- `highlight` 的 `target` 用了 `resolveTarget`（click 路径），所以 `target` 语义与 `browser_act` 一致；`ref` 找不到会在 `errors[]` 里报 STALE_REF。
- 面板问题卡在真实 DSH 桌面端未手工回归（panel-smoke + client-smoke 源码断言兜底）。
