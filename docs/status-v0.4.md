# v0.4 完成记录

> 基线：v0.3.0（`00c8831`）→ v0.4.0。U6–U10 五个大更新全部完成。
> 验收：`tsc --noEmit` 0 error；11 套 255 项 + `dsh-e2e` 31 项 = **286 项全绿**；`build:plugin` 重建后复跑通过。

## 一、总览

| 更新 | 内容 | 状态 |
| --- | --- | --- |
| U6 | 跨域 iframe（OOPIF）支持 | ✅ 功能 + v04 测试通过 |
| U7 | 会话持久化（storageState + tabs）save/restore/forget + 面板恢复 | ✅ 功能 + v04 测试通过 |
| U8 | `wait` 扩展（selector/url/response/js）+ 点击遮挡诊断 + `clickAt`/`moveTo` + `browser_inspect` | ✅ 功能 + v04 测试通过 |
| U9 | 截图增强：`clip`/`grid`/`zoom`/`quality` + annotate 覆盖 OOPIF + 可选 image 块 | ✅ 功能 + v04 测试通过 |
| U10 | trace 扩展 + `browser_trace` + CLI 补全 + CI + `dsh-e2e` + `tsc` | ✅ |
| 回归 | 全量 11 套测试 | ✅ 255/255 |
| 发布 | 版本 0.4.0 / build:plugin / README / SKILL / 提交推送 | ✅ |

## 二、v0.4 完成内容

- **U6 OOPIF**：新增 `packages/daemon/src/model/oopif.ts`，用 Playwright `page.frames()` 采集跨域子 frame；快照标 `[iframe …]`，`RefEntry.frameKey` 区分；act 各动作、find、inspect、annotate 同步支持；`drag` 仅同一 OOPIF 内。
- **U7 会话持久化**：`session.save/restore/forget` RPC + `/cmd saveSession|restoreSession|forgetSession` + `browser_session` 新 op；存档 `<data>/sessions/<id>.json`（cookies、origins、tabs、activeTab、paused、policy）；面板空态「恢复会话」；reset/close 前自动存档。
- **U8 等待/诊断/新动作**：`browser_wait` 新增 `for: selector|url|response|js`；点击前 `hitTest` 遮挡检查（先滚动重试一次，仍失败 `BLOCKED_BY_POLICY` + `data.obscured`）；新动作 `clickAt{x,y,button?}`、`moveTo{x,y}`；新工具 `browser_inspect({ref|selector})`。
- **U9 截图**：`browser_shot` 新增 `clip`/`grid`/`zoom`/`quality`；annotate 覆盖 OOPIF；`AIB_INLINE_IMAGES=1` 时 `output.render` 附 image 块（默认不内联，未在真实宿主验证）。
- **U10 trace/CLI/工程化**：trace 覆盖 `page.input/nav/handoff/downloads/inspect` 与 session save/restore/forget；`summarize` 带 diff 摘要；新工具 `browser_trace({tail})`；CLI 补 `resume/handoff/wait/find/downloads/sessions/session/input/nav/inspect/trace` 与 shot/read 新参数；新增 `tests/dsh-e2e.ts`、`.github/workflows/ci.yml`、`typecheck` 脚本与 `tsconfig` paths。

## 三、回归修复

1. **m1「重渲染后旧 ref 唯一重绑」rebound:false**：根因是 diff/find 的 `collectPageModel(..., { gen: tab.snapshot.gen })` 会把当前 DOM 的 `__aibg` 盖成旧代际，旧 ref 因此被误判“仍存在”。修法：给 `INJECT_FN`/`collectFrameElements`/`collectPageModel`/`collectOopifElements` 加 `stamp` 开关，diff 与 find 采集传 `{ stamp:false }` 只读；m1 §7 改为用新快照 ref，并新增 approval 的 `page.eval render()` 唯一重绑用例（rebound:true）。
2. **m1「下载确认」TIMEOUT**：v0.4 confirmHints 正则适配新注入签名后，下载链接被正确识别为 meta.download 并进入确认闸门；m1 没批准确认所以超时。修法：§9 改为用第二个 approver 查询 pendingConfirms → approve → 断言 diff.download 与 `page.downloads` 中文件 done 且落盘。
3. **v03「timeline 有 download 事件」偶发 19/20**：修复后连续两次全量均 20/20，未复现（未改 v03 测试）。
4. **类型修复顺带的行为修复**：`scrollTo` 的 `page.evaluate` 改单一对象参数（原先 y 参数丢失）；CLI `usage()` 末尾 `process.exit(2)`；client 的 `c.snapshot/c.act` 第三参 `{signal}` 现在真正转发给 `this.call`。
5. **CI m4「内核崩溃恢复」三个检查失败（Linux）**：原测试无条件 `taskkill`；改用平台分支命令并轮询 `daemon.info` 等 `kernelAlive=false`（最多 6s），再等 `kernelRestarts` 增加 / SessionManager 清会话。`tests/m4.ts`（提交 661d51b）。
6. **CI v04 U6「跨域 iframe 内点击回调生效」失败（Linux headless-shell）**：新版 Chromium/headless-shell 的 `Page.getFrameTree` 会直接列出 OOPIF，`treeKeys` 判定把它们当成主 CDP 已采的 frame；元素虽能由主进程 CDP 注入（快照里有），但 click 用的是 iframe 内局部坐标 + 主页面 `Input.dispatchMouseEvent` → 点偏。修法：`collectPageModel` 按 origin 识别跨域 frame，主 CDP 循环跳过、Playwright 循环强制走 `oopif.ts` 的 frame handle 路径。本机 `AIB_KERNEL_PREF=headless` 可复现，修后 v04 21/21。`packages/daemon/src/model/snapshot.ts`。
7. **m4 在 Windows headless-shell 下不杀进程**：上一轮修跨平台时 win32 只 `taskkill ... chrome.exe`，而 headless-shell 进程名是 `chrome-headless-shell.exe`；改为两种都尝试，Linux 也同时尝试 `chrome-headless-shell` 与 `chrome`。

## 四、最终测试结果

```
tsc --noEmit                     exit 0
smoke            15 passed, 0 failed
plugin-smoke     20 passed, 0 failed
m1               38 passed, 0 failed
m2               29 passed, 0 failed
panel-smoke      43 passed, 0 failed
m4               28 passed, 0 failed
m5               19 passed, 0 failed
client-smoke     14 passed, 0 failed
lib-smoke         8 passed, 0 failed
v03              20 passed, 0 failed
v04              21 passed, 0 failed
dsh-e2e          31 passed, 0 failed   （打包产物 lib/index.js + ctx.inject(['webServer']) + 真实 Node http prefix server）
```

- `bun run test` 已包含 v04（11 套 255 项）；`bun run test:e2e` 跑 dsh-e2e 31 项（需先 `bun run build:plugin`）；`bun run typecheck` 跑 `tsc --noEmit`。
- 完整 Chromium 与 headless-shell（`AIB_KERNEL_PREF=headless`）两种内核下本地均跑出 11 套 255/255、typecheck 0 error。
- CI（`.github/workflows/ci.yml`）：bun → install → typecheck → install chromium headless shell → build:plugin → test → test:e2e。

## 五、已知限制 / 未验证

- 真实 DSH 桌面端重启后的 UI 面板渲染未自动化实测。
- `AIB_INLINE_IMAGES=1` 的 image 内容块是否被 DSH 渲染层消费未验证。
- OOPIF `fill` 用 `execCommand('insertText')`（React 受控组件可能不生效）；OOPIF `drag` 不能跨 frame。
- `browser_wait` 的 `response` 条件没有专门测试；点击遮挡诊断（hitTest）只做了冒烟级验证。
- 面板 UI 没有把 U7/U8/U9/U10 新能力全暴露（仅空态「恢复会话」）。

## 六、v0.4.1 补丁：连接层「无法连接 daemon：」空消息

- **现象**：DSH 桌面端调用 `browser_open` 返回 `Error: 无法连接 daemon：`（冒号后为空，无堆栈），而 daemon 实际存活、`/health` 200。
- **根因（已用 DSH 自带 node24 复现）**：
  1. Electron/Node 24 的原生 `WebSocket` 握手失败（401 或端口无人监听）时 `error` 事件 `e.message === ""`，`e.error` 是只有 stack/message 的 TypeError，真信息只有 `close 1006`；旧代码 `e?.message ?? e` 得到空串。
  2. 插件 `clientFor()` 把第一次 `connect()` 的 `RpcClient` 永久缓存，不再校验 `/health`；daemon 重启换 port/token 后旧连接一直失败，不会自愈。
- **修复**：`packages/client/src/index.ts` 新增 `describeWsError()` + `RpcClient.connect()` 的 close 兜底，错误带 `port/pid/reason/authFailed`；新增 `DaemonLink`（存活检查 + `/health` pid 校验 + 自动重连），插件 `clientFor()` 改用它。`packages/plugin/src/index.ts` 同步改名（原 `rpc` → `current`）。
- **测试**：新增 `tests/client-conn.ts` 25 项并接入 `bun run test`（现 12 套 280 项）。`tsc --noEmit` 0 error；`dsh-e2e` 31 项通过；`build:plugin` 已重建。

## 七、v0.4.2 增量更新（三篇文章可借鉴之处）

来源：[1] chrome-devtools-mcp CLI 的 daemon 生命周期；[2] Tencent BrowserSkill 的协议层 TAB_CLOSED / 断点续传；[3] agent-browser 的可访问性树 snapshot 与 delta 输出。

| 更新 | 借鉴点 | 实现 |
| --- | --- | --- |
| daemon 空闲退出 | [1] daemon 后台常驻、空闲 1 小时退出（可配置） | `AIB_IDLE_MS>0` 时 idle 定时器（无在途 RPC 且末次活动超阈值）→ 优雅 shutdown；`/health`/`daemon.info` 带 `idleMs`/`lastActivityAt`；退出后 `ensureDaemon()`/`DaemonLink` 自动拉起 |
| `TAB_CLOSED` 错误码 | [2] 协议层 `TAB_CLOSED` 事件（tab 中途关闭返回明确错误码而非静默失败） | `ErrorCodes.TAB_CLOSED`：已关闭 tab id 的操作、标签全关后的操作都报 TAB_CLOSED（带关闭前 URL）；从未打开过标签仍 `NOT_FOUND`；`closedTabs` 记住最近 32 个；`fmtAct` 给恢复提示 |
| handoff 检查点 | [2] 检查点序列化：URL / DOM 快照 / 已填字段 / 操作步骤；恢复后从最近检查点继续 | `handoff` 挂起前记 `{url,title,tab,fields(非密码),recentHuman}`（内存，不写盘）；恢复后返回 `checkpoint` + `after` + `urlChanged`；插件输出「接管断点：…」 |
| `browser_snapshot({delta:true})` | [3] `snapshot --delta`：首次全量，之后只发变化（add/remove/replace） | `SnapshotState.lines` 保留摆前完整行；`delta` 模式逐行 diff（前缀/后缀对齐）→ `+/-/~`；无变化 `unchanged`；换 URL / 换 detail / within / cursor → 自动退回全量。`session.snapshot` 返回 `delta`，`fmtSnapshot` 标 `delta`/`unchanged` |

- **测试**：`tests/v042.ts` 22 项（A 隔离 home + AIB_IDLE_MS=1500 起独立 daemon → 空闲退出 → 自动拉起；B TAB_CLOSED；C handoff checkpoint；D delta）。接入 `bun run test` → 13 套 **302 项**；`dsh-e2e` 31 项；`tsc --noEmit` 0 error。
- **注意**：本机完整 Chromium 在部分 ACL 环境会 `ProcessSingleton` 失败（headless-shell 正常）；v042 的 A 组用 `AIB_KERNEL_PREF=headless`。
