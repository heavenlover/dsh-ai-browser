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
