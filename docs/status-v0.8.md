# v0.8 完成记录（面板终端风主题）

> 基线：v0.7（`c771ad1`）→ v0.8。
> 范围：只改 `packages/plugin/client/client.js` 的样式与少量渲染文本，不动任何 daemon/协议/工具行为。

## 改动

- **配色**：近黑背景 `#0a0c0b`（bg2 `#0f1211` / bg3 `#151a18`）、青绿主色 `#3fdc9a`（acc2 `#2cb97d`）、琥珀警告 `#f2c14e`、红错误 `#ff5f56`、紫 `#b69cff`（ask 状态）；文字 `#d7e2dc` / 次要 `#7f948a` / 更淡 `#4d5d55`。
- **字体**：`ui-monospace, SFMono-Regular, Menlo, Consolas, "DejaVu Sans Mono", "Cascadia Mono", "Microsoft YaHei", monospace`（12px/1.55，字距 .01em）。
- **形状**：`--aib-radius:2px` 方角；按钮/输入框/标签/气泡全部方角；状态点改成 45° 菱形（`transform:rotate(45deg)`）带发光。
- **质感**：`repeating-linear-gradient(0deg, rgba(255,255,255,.018) 0 1px, transparent 1px 3px)` 扫描线；文字微光 `text-shadow:0 0 1px rgba(63,220,154,.12)`；选中色为青绿。
- **终端符号**：
  - 顶栏 logo：`> ai-browser`（`.logo::before` 内容 `>`）。
  - 状态胶囊 `[RUN]` 风格（`::before '['` / `::after ']'` + `text-transform:uppercase` + letter-spacing）。
  - 地址栏 `$` 提示符（`.aib-nav .ps`），placeholder 改成 `enter url …`。
  - 敏感确认：`! ` 红色前缀（`.aib-confirm .k`）。
  - 空状态：`$ ` 前缀的 h4、`# ` 前缀的说明句。
  - 诊断行：`~` 前缀（`.aib-diag::before`）与 `> ` 前缀（`.aib-diag-row::before`）。
- **状态色**：`SidebarTitle` 色点同步终端色（run/hand `#3fdc9a`、conf `#ff5f56`、pause `#f2c14e`、ask `#b69cff`）。
- **语义色沿用**：时间线 kind 颜色重定为终端色板（action `#8fd8ff`、human `#b69cff`、console/exception `#ff5f56`、download `#f2c14e`、navigate `#3fdc9a`）。

## 测试

- `tests/client-smoke.ts` 新增「8) 终端风主题（v0.8）」6 项断言（等宽字体+近黑背景 / 青绿主色+方角 / 扫描线 / logo > 与 $ 提示符 / 胶囊方括号+大写 / 无旧蓝色残留）。`client-smoke` 30 → 36 项。
- `bun run test`：23 套 **648 项**全绿；`tsc --noEmit` 0 error；`panel-smoke` 78 项全绿。

## 未做 / 注意

- 只改了 client（面板随客户端热加载，刷新 DSH 页面/重开侧栏即生效），daemon 无改动；`build:plugin` 重跑了（lib/daemon 产物不含 client，client.js 单独文件已落盘）。
- 没有浅色模式分支（终端风固定深色）；如果 DSH 切浅色主题时面板仍是深色。
- 没有在真实 DSH 桌面端做视觉手工回归（client-smoke 源码断言 + panel-smoke 路由断言兜底）。
