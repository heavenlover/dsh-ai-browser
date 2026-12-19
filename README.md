# dsh-ai-browser · 给 DeepSeek Harness 的 AI 专用浏览器

> **状态**：v0.8，32 个工具；面板为终端风主题（近黑+等宽+青绿）。v0.5：DevTools 面板视图（console/dom/storage/perf）、动作层可编排（wait_for/optional/delay_ms/assert）、网络可控性（detail/mock/rewrite）、环境模拟、可观测性（AX/PDF/console）、媒体（media/download）。v0.6：表单语义层（browser_forms）+ 语义定位器（browser_act 的 target）+ 结构化抽取（browser_extract）+ 验证闭环（no_console_errors/no_failed_requests/verify_after/证据包）+ 面板 DevTools-lite（diag 徽标 / 拾取器 / 时间线筛选）。v0.7：人机协同（browser_ask 向用户提问 + browser_highlight 画面高亮框）。
> 一个 **为 AI 而不是为人**设计界面的浏览器：内核用开源 Chromium（**不用 Edge，也不依赖系统 Chrome**），上层自研「页面理解层 + 动作层 + 协议层」，以 **DeepSeek Harness（DSH）插件 + 独立守护进程**的形式交付，让 Agent 用最少的 token、可验证、可审计地完成网页任务。
>
> **本文件结构**：第 0–8 节是「开发者上手」（怎么跑、怎么改、怎么测、怎么装、常见坑、环境变量）；第 9 节是设计文档索引；第 10–25 节是原始设计稿（总纲，接口细节可调，但「设计原则」和「安全模型」两条红线不要动），第 25 节是当前实现细节与测试矩阵。

---

## 0. 30 秒心智模型

```
DSH 会话                    dsh-ai-browser 插件（packages/plugin）             ai-browser daemon（packages/daemon）           Chromium
───────                    ────────────────────────────────────────          ─────────────────────────────────────          ────────
用户: "去 example.com 看看"
  └─ Agent 调 browser_open(url)
          │  插件（host 侧）把 sessionId 透传
          └──────────── WebSocket JSON-RPC（127.0.0.1，token 鉴权）─────────▶  SessionManager：每个 sessionId 一个隔离 BrowserContext
                                                                                   │  打开页面 → 采集语义快照（@e1 @e2…）
          ◀──────────── {sid, text, bytes, …} ──────────────────────────────────┘  ← 原始 CDP：AX/DOM/几何/隔离世界注入
Agent 读快照，再调 browser_act([{type:"fill",ref:"@e3",text:"…"}])
          └──────────── RPC page.act ───────────────────────────────────────▶  动作（真实输入事件）→ 等稳定 → 前后 diff → 新快照
                                                                                   └──────── CDP ───────────────────────▶  Chromium 160
```

- **daemon 是唯一碰浏览器的东西**（`packages/daemon`），对外只开 `node:http + ws` 的 JSON-RPC。
- **插件是薄壳**（`packages/plugin`）：注册 28 个 `browser_*` 工具、`/browser` 命令、系统提示段、内嵌技能、`/ai-browser/*` HTTP 路由；客户端（`client/client.js`）注册右侧栏原生标签。
- **client**（`packages/client`）是共用连接层：`ensureDaemon()`（不在线就自动拉起）+ `RpcClient`。
- **protocol**（`packages/protocol`）：共享类型/错误码。
- **cli**（`packages/cli`）：`aib` 独立调试命令，脱离 DSH 也能驱动浏览器。

---

## 1. 环境要求

| 东西 | 要求 | 说明 |
| --- | --- | --- |
| Bun | ≥ 1.2 | 开发/测试运行时（本机在 `~/.cherrystudio/bin/bun`） |
| Node | ≥ 22.6（推荐 24） | **可选**：daemon 产物是 node 目标 bundle，DSH 桌面端用它自己的 node 跑 |
| 开源 Chromium | 160+ | 首次 `bun run install-kernel`，或手动放 `.browsers/` / 设 `AIB_CHROMIUM_EXECUTABLE` |
| DSH Desktop | 0.3.x | 只在「装进 DSH」时需要 |

> **不需要**也**不接受** Edge 或系统 Chrome —— `packages/daemon/src/kernel/locate.ts` 里有禁止名单，会直接 `KERNEL_MISSING`。

---

## 2. 快速开始（5 分钟）

```bash
git clone https://github.com/heavenlover/dsh-ai-browser.git
cd dsh-ai-browser
bun install
bun run install-kernel          # 下载开源 Chromium 到 .browsers/（约 290MB headless shell）
bun run tests/smoke.ts          # 第一道冒烟：会自动起夹具 + 拉起 daemon + open/act/diff（15 项）
```

`tests/smoke.ts` 全绿说明：内核能找到、daemon 能起、页面模型/动作/diff 能跑。接着可以：

```bash
# 用 CLI 手动玩一下（第一次调用会自动拉起 daemon）
bun run packages/cli/src/main.ts open https://example.com
bun run packages/cli/src/main.ts snap
bun run packages/cli/src/main.ts act '[{"type":"click","ref":"@e1"}]'
bun run packages/cli/src/main.ts daemon stop

# 跑全部 11 套测试（255 项）；daemon 没起的话会自己起
bun run test

# 类型检查；打包插件并跑 DSH 形态 e2e（31 项）
bun run typecheck
bun run build:plugin
bun run test:e2e
```

> 开发期 daemon 默认**无头**；想看到 Chromium 窗口：`AIB_HEADLESS=0 bun run packages/cli/src/main.ts open https://example.com`。

---

## 3. 目录地图（改代码去哪）

```
ai-browser/
├─ packages/protocol/src/index.ts     共享类型/错误码（Detail, ActStep, ActResult, Snapshot, BrowserError…）
├─ packages/client/src/index.ts       ensureDaemon / resolveDaemonEntry / resolveRuntime / RpcClient
├─ packages/cli/src/main.ts           aib daemon|open|snap|act|tabs|pause|resume|status|read|shot|eval
├─ packages/daemon/src/
│  ├─ main.ts          入口：内核启动 → 会话表 → 鉴权 WS RPC 路由（switch 列表）→ trace → 关机
│  ├─ session.ts       SessionManager：ensure/open/snapshot/act/diff/confirm 闸门/崩溃清理/状态头
│  ├─ session-ext.ts   read/find/shot(annotate)/wait/eval/net/events/trace/screencast/timeline/panelState
│  ├─ policy.ts        域名白/黑名单、敏感动作判定、rememberedRules、confirmTimeoutMs
│  ├─ journal.ts       每 tab 的事件日志 + 网络请求表 + Fetch 拦截 + formatNet
│  ├─ screencast.ts    Page.startScreencast 控制器（引用计数，帧缓存）
│  ├─ trace.ts         trace JSONL（脱敏）
│  ├─ read/extract.ts  正文/链接/文章提取 + findInElements
│  ├─ model/inject.ts  ★ 注入隔离世界的脚本：DOM 深遍历 → 描述符（role/name/rect/owner/extra）+ expando
│  ├─ model/snapshot.ts ★ frame 树 → 采集 → @eN ref → 渲染 → 字节预算截断 → cursor 续读 → fold → 状态头
│  ├─ act/steps.ts     ★ 动作层：按 (idx, gen) 找元素 → 滚动/点/输入 → 过期 ref 唯一重绑
│  ├─ kernel/locate.ts 内核定位（优先完整 Chromium）+ 禁止 Edge/Chrome + 偏好
│  ├─ kernel/kernel.ts launchServer/connect、项目内 TMP、browser.on('disconnected') 崩溃回调
│  └─ util/paths.ts    PROJECT_ROOT 定位 + data/browsers 候选
├─ packages/plugin/
│  ├─ src/index.ts     host 插件：28 个 browser_* 工具、/browser 命令、system-prompt 段、内嵌技能、/ai-browser 路由
│  ├─ client/client.js 客户端插件（__ModuleLoader__）：右侧栏原生标签「AI 浏览器」+ guide 卡片
│  ├─ skills/ai-browser/SKILL.md  内嵌技能（模型可见的使用手册）
│  ├─ cordis.patch.yml   DSH bundle patch（insert: id=ai-browser, name=dsh-ai-browser）
│  ├─ lib/index.js     ★ 构建产物（自包含：含 client + protocol）——不要手改
│  └─ daemon/daemon.js ★ 构建产物（node 目标、含 ws 的 daemon bundle）——不要手改
└─ tests/
   ├─ fixtures/server.ts   本地 HTTP 夹具（s1/spa/form/list/frame/shadow/big/longtext/danger/slow/autoslow/dialog/download/editable…）
   ├─ smoke.ts             15 基础冒烟
   ├─ plugin-smoke.ts      20 插件壳（模拟 DSH ctx、webServer 注入坑）
   ├─ m1.ts  m2.ts  m4.ts  m5.ts   功能专项（33/29/28/19）
   ├─ panel-smoke.ts       17 /ai-browser 路由
   ├─ client-smoke.ts      14 客户端模块（假 __ModuleLoader__）
   ├─ client-conn.ts       25 连接层（错误文案非空/401/自动重连/node24 WebSocket 差异）
   └─ lib-smoke.ts          8 打包产物 lib/index.js（bun + DSH node 24 两种宿主）
```

★ = 最常改的地方。

---

## 4. 开发流程（改代码 → 验证 → 交付）

### 4.1 日常循环

```bash
# 1) 改源码（src/*.ts 或 client/client.js）
# 2) 跑与改动最相关的测试（先起 daemon 更快：下面命令会自动确保）
bun run tests/m1.ts
# 3) 全量回归
bun run test
# 4) ⚠ 改了 plugin host 源码（packages/plugin/src/index.ts）或 daemon 源码 → 必须重建产物
bun run build:plugin
# 5) 本地用 profile 里的插件副本是硬链接 → 重建后立即生效；重启 DSH 或插件开关切换加载
```

### 4.2 改了哪块 → 跑哪些测试

| 改动 | 测什么 |
| --- | --- |
| `model/inject.ts` / `model/snapshot.ts` | `tests/smoke.ts`（快照/预算/折叠）+ `tests/m1.ts`（cursor/within/SPA 重绑）+ `tests/m4.ts`（折叠） |
| `act/steps.ts` | `tests/smoke.ts`（click/diff）+ `tests/m1.ts`（表单/弹窗/下载）+ `tests/m2.ts`（确认闸门） |
| `policy.ts` / session 的确认闸门 | `tests/m2.ts` + `tests/m4.ts`（remember/timeout）+ `tests/m5.ts`（eval 闸门） |
| `journal.ts` / `screencast.ts` / `session-ext.ts` | `tests/m1.ts`（事件/网络）+ `tests/panel-smoke.ts`（frame/panel） |
| `kernel/*` | `tests/smoke.ts`（启动）+ `tests/m4.ts`（崩溃恢复）+ `tests/lib-smoke.ts`（DSH node 宿主） |
| `plugin/src/index.ts` | `tests/plugin-smoke.ts` + `tests/panel-smoke.ts` + `tests/lib-smoke.ts`（**重建后用 lib**） |
| `plugin/client/client.js` | `tests/client-smoke.ts` |
| `client/src/index.ts` | 全部（daemon 拉起）+ `tests/client-conn.ts`（连接失败文案 / 401 / 换 token 自动重连）+ `tests/lib-smoke.ts` |

### 4.3 构建产物（**最容易踩的坑**）

- `packages/plugin/lib/index.js`、`packages/plugin/daemon/daemon.js` 是 **bundle 产物**，由 `bun run build:plugin` 生成。
- 它们是**硬链接**到 DSH profile 的（`~/.dsh/profiles/desktop/node_modules/dsh-ai-browser/...` 同 inode），重建即同步。
- **不要手改**产物。上一轮就踩过：src 改了 `resolveDaemonEntry` 的调用但没定义 → lib 里带着未定义调用 → 一调 `browser_open` 就 `ReferenceError`。
- `tests/lib-smoke.ts` 专门直接加载 lib（不加载 src）来防这个。

### 4.4 调试

```bash
# daemon 日志（stderr）
bun run packages/daemon/src/main.ts            # 前台跑，看日志

# 数据目录（默认 <root>/.data；AIB_HOME 可覆盖；本机 root = ~/.dsh/ai-browser）
ls .data/  # daemon.json（pid/port/token） daemon.error.json（启动失败原因） shots/ traces/ downloads/ tmp/

# 已运行的 daemon 信息
bun -e 'console.log(require("./.data/daemon.json"))'
# 可直连 /health
curl http://127.0.0.1:<port>/health

# 测试夹具：单独起，浏览器里能看
bun run tests/fixtures/server.ts 18400        # http://127.0.0.1:18400/s1 /form /list /spa /shadow /frame /longtext …
```

**常见状态排查**：
- `KERNEL_MISSING`：`.browsers/` 没内核或 `AIB_CHROMIUM_EXECUTABLE` 指错。`bun run install-kernel` 或手动放。
- `Failed to create a ProcessSingleton`：旧 chrome 还在跑占用 profile 目录。`taskkill /F /IM chrome.exe`（或重启机），清 `%AIB_HOME%/tmp`。
- `daemon.error.json` 存在：里面就是启动失败的 `{code, message}`；修好后删掉它。
- 端口/会话问题：`.data/daemon.json` 里 pid 不在 → 删 `daemon.json` 重来。
- `无法连接 daemon（<port>, pid <pid>）：<原因>；...`：看括号里的 port/pid 和原因。`token 被 daemon 拒绝（401）` 或 `连接被异常关闭（close 1006…）` 说明 daemon 换了 token/端口或刚死；再调一次任意工具（或 `connect()`）会自动重读 `daemon.json` 重连/拉起。该错误一定带原因，不会再有「冒号后为空」的旧式文案。

---

## 5. 改代码指南（常见任务）

### 5.1 加一个 `browser_*` 工具

三步：
1. `packages/protocol/src/index.ts`：加类型（如果需要）。
2. `packages/daemon/src/session.ts` 或 `session-ext.ts`：加方法（`SessionManager` 的方法在 `session-ext.ts` 里用 `proto.xxx = async function(...)` 挂）；然后在 `packages/daemon/src/main.ts` 的 `dispatch()` switch 里加 `case 'page.xxx'` 路由。
3. `packages/plugin/src/index.ts`：在 `tools` 对象里加定义 `{ description, parameters, execute(args, exec) }`，`execute` 里 `const c = await clientFor(exec); const r = await c.call('page.xxx', { sessionId: sessionOf(exec), ...args })`，然后格式化成字符串返回。

最后 `bun run build:plugin` + 加测试（`tests/plugin-smoke.ts` 里 `registeredTools.size` 的断言会变）。

### 5.2 改页面模型（快照里出现什么）

- `model/inject.ts` 的 `INJECT_FN` 在**隔离世界**里跑，遍历 DOM（含 open shadow root），给每个元素生成 `{ i, tag, role, name, interactive, isText, landmark, rect, owner, text, extra }` 并把 `el.__aib = i`、`el.__aibg = gen` 挂上（仅隔离世界可见）。
  - 过滤容器：无显式 role 的 `DIV/SECTION/…` 不产出（避免正文重复）；`SPAN/P/LI/H*/TD` 等当文本。
  - `owner` = 最近产出元素的祖先下标 → `within` 精确子树靠它。
  - `extra`：`href / inputType / value(密码→••••) / placeholder / required / disabled / checked / options / contentEditable` …
- `model/snapshot.ts` 的 `buildModel`：过滤、分配 `@eN`（`entry.idx` = 元素下标）、渲染行、**UTF-8 字节预算截断**（`truncateAtBoundary`，行边界对齐）、`cursor` 续读（base64 行偏移）、**大列表折叠**（连续同角色 >25 条时留前 20 + 折叠行 + 最后一条）、`within`（owner 链）。
- **ref 与代际**：非 cursor 快照 `nextGen()`；找元素用 `(idx, gen)`（`__aib` / `__aibg`）；找不到 → `findUniqueByKey` 按 `role|name|href` 唯一重绑，否则 `STALE_REF`。

### 5.3 加一个动作类型 `/ 改 act`

- `protocol` 的 `ActStep` union 加成员；`act/steps.ts` 的 `performStep` switch 加分支。
- 点击用 `Input.dispatchMouseEvent`、输入用 `Input.insertText`（不要用 `element.click()` / 直接设 value，会丢框架事件）。找元素统一走 `resolveRef(tab, ref)` → `scrollIntoViewAndRect` → CDP。
- 敏感动作在 `policy.ts` 的 `checkSensitive`（文案/密码表单/下载/上传/eval）判断，`session.act` 里的确认闸门会挂起。

### 5.4 改确认闸门 / 策略

- `policy.ts`：`PolicyConfig`（allowDomains/denyDomains/confirmSensitive/extraSensitiveText/rememberedRules/confirmTimeoutMs）、`checkSensitive(step, hints, extra)`。
- `session.act()`：命中 → `rememberedRules[rule]` 是 allow 直接放行 / deny 直接返回 `needs_confirmation {remembered:'deny'}` / 否则挂起等 `confirm.respond`；`requestConfirm()` 是 act 之外的通用入口（`evalPage` 用）。
- RPC：`confirm.respond {requestId, approve, remember}`、`policy.set/get/remember`。

### 5.5 改内核

- `kernel/locate.ts`：`resolveKernel()` 顺序：`AIB_CHROMIUM_EXECUTABLE` → 完整 Chromium → headless shell（`AIB_KERNEL_PREF=headless` 强制 shell）。`assertAllowedKernel` 拒绝 msedge/系统 Chrome。
- `kernel/kernel.ts`：`launchServer` + `connect(wsEndpoint)`；启动时把 `TMP/TEMP/TMPDIR` 指到 `<data>/tmp/kernel-*`（本机 `%TEMP%` 权限不足）；`browser.on('disconnected')` → `onDisconnected` 回调 → SessionManager 清会话表、`kernelRestarts++`，下次调用自动重启。

### 5.6 改客户端 / Better Sidebar 标签

`packages/plugin/client/client.js`（**不是 TS，不走构建**，直接改）：
- `__ModuleLoader__.load({ id: 'dsh-ai-browser', factory: (require) => {...} })`；`factory` 返回 `{ name, inject: ['slots'], apply(ctx), openSidebarTab, TAB_ID, TAB_KIND }`。
- `apply(ctx)`：`registerSidebarTab(ctx)` → `ctx.inject(['sidebarRightTabs'], …)` → `sidebarRightTabs.register({ id, kind:'ai-browser', priority:'extension', keepMounted:true, patterns, canOpen, title, guide:[…] })` + 槽位 `sidebar.right.pane.tab` / `.title`（key=TAB_ID）。
- 数据：`useBrowserState()` 轮询同源 `/ai-browser/panel?sessionId=` 与 `/ai-browser/frame`（seq 去重），`/ai-browser/cmd` 发指令（pause/resume/confirm/switchTab/closeTab/confirmSensitive/screencast）。
- 只用 `React.createElement`（`const h = React.createElement`），样式内联，**无 CSS 文件**。
- **不要**再往 `shell.overlay` 注册右下角浮层（曾遮住输入框被删）。
- 改了之后：`tests/client-smoke.ts` 会验证注册结构；DSH 里需刷新页面或重启加载。

### 5.7 `/ai-browser` HTTP 路由（host 侧）

- `packages/plugin/src/index.ts` 的 `registerPanelRoutes(ctx)`：`ctx.inject(['webServer'], hostCtx => registerPanelRoutes(hostCtx))` 等 `webServer` 就绪再挂；`ctx.webServer` 读取包 try/catch。
- 路由：`GET /ai-browser/panel?sessionId=`、`GET /ai-browser/frame?sessionId=&tab=&seq=`（JPEG；无帧时自动 `screencast.start` 并 204；同 seq 204）、`GET /ai-browser/timeline`、`POST /ai-browser/cmd`。
- 客户端 HTTP 用**页面同源**（`document.baseURI`）；在桌面 shell（`dsh-app://`）里也能用。

---

## 6. 常见坑（都踩过）

1. **Cordis：读未 `inject` 的服务属性会抛错**。`export const inject = ['tools','commands','systemPrompt']` 之外的 `ctx.webServer` / `ctx.skills` 不能直接读属性——要用 `ctx.get('name')` 或 `ctx.inject(['name'], cb)`；直接读 `ctx.webServer` 会让 `apply()` 抛 `cannot get property "webServer" without inject`，**整个插件被标「异常」，所有工具都不注册**（回归在 `tests/plugin-smoke.ts`）。
2. **产物不同步**：`lib/index.js` 必须由 `bun run build:plugin` 生成；src 改了不重建 → DSH 里跑的是旧代码（`resolveDaemonEntry is not defined` 就是这么来的）。
3. **DSH 里 `process.execPath` 是 Electron 不是 node**：`ensureDaemon` 用 `resolveRuntime()` 找 bun / node / DSH 自带 node 24 / PATH / 最后 `ELECTRON_RUN_AS_NODE=1`。
4. **daemon 入口解析**：`resolveDaemonEntry()` 优先同包 bundle（`<lib>/../daemon/daemon.js`），再 `dist/`，再源码 `main.ts`。
5. **Windows ACL / `%TEMP%`**：Playwright 在 `os.tmpdir()` 建临时 profile 会失败（本机 `%TEMP%` 权限不足）；Kernel 启动时把 `TMP/TEMP/TMPDIR` 重定向到 `<data>/tmp/kernel-*`，关时恢复。另：本机仓库树带 Chrome sandbox 的 logon SID ACE 才能建 ProcessSingleton——DSH 安装时把 `root` 配成仓库（见第 8 节）。
6. **不要传 `--user-data-dir` 给 Playwright 的 `launchServer`**（会拒绝），它自己管临时 profile。
7. **`window.__ModuleLoader__.load`** 的客户端模块只认 `require('react')` 这套；别 import 其它 DSH 内部包。
8. **`shell.overlay` 浮层** fixed 在右下角会挡住输入框——已移除，不要加回来。
9. **测试要起 daemon**：`tests/*.ts` 大多直接 `connect()`（`ensureDaemon` 不在线会自己拉）。手工跑 `bun run daemon` 更稳定（先起）。测完 `bun run packages/cli/src/main.ts daemon stop`。
10. **测试夹具的本地端口**：`tests/fixtures/server.ts` 用 0 端口（随机）返回 `{port,url}`；别硬编码。
11. **「无法连接 daemon：」冒号后为空**：Electron / Node 24 的原生 WebSocket 握手失败（401 / 端口无人监听）时 `error` 事件的 `e.message === ""`、`e.error` 是个无 code/cause 的 TypeError，真正信息只有随后的 `close 1006`。旧代码 `e?.message ?? e` 就是空串；现在 `RpcClient` 取 `e.message → e.error.message → error.code → cause`，取不到就等 `close` 用 close code 兑底，错误文本形如 `无法连接 daemon（<port>, pid <pid>）：<原因>；<提示>`，并带 `data.port/pid/reason/authFailed`（回归：`tests/client-conn.ts`）。
12. **旧连接永远不重连**：插件曾把第一次 `connect()` 的 `RpcClient` 永久缓存；daemon 重启换 port/token 后永远卡在旧连接。现在用 `DaemonLink.get()`：每次先校验 `alive` + `/health` 的 `pid` 与缓存的 `info.pid` 一致，不一致就重新 `ensureDaemon()`（必要时拉起新 daemon）并新建连接（最多两轮，容忍刚重启时的短暂 401）。
13. **Windows 上冒黑窗口（cmd）**：`chrome-headless-shell.exe` 是 console 子系统程序，而 Playwright 的 `launchServer` 内部 spawn 没传 `windowsHide`，所以会弹一个标题为 chrome-headless-shell 路径的黑窗。现在 Windows 上改为自己 `spawn(..., { windowsHide: true })`（带 `--remote-debugging-port=0`、`--no-sandbox`、`--no-startup-window`，并先 `mkdir` user-data-dir），解析 `DevTools listening on ws://…` 后 `chromium.connectOverCDP(ws)` 连上；其他平台仍用 `launchServer`（`packages/daemon/src/kernel/kernel.ts`）。

---

## 7. 环境变量速查

| 变量 | 作用 | 默认 |
| --- | --- | --- |
| `AIB_HOME` | 数据目录（daemon.json/traces/shots/tmp） | `<root>/.data` |
| `AIB_ROOT` | 项目根（含 `.browsers/` 与 `node_modules/playwright-core`） | 自动向上找 |
| `AIB_BROWSERS_PATH` | 内核目录 | `<root>/.browsers` → `$DSH_HOME/ai-browser/browsers` |
| `AIB_CHROMIUM_EXECUTABLE` | 显式指定开源 Chromium 可执行文件 | — |
| `AIB_HEADLESS=0` | 有头（完整 Chromium 才支持；默认无头） | 无头 |
| `AIB_KERNEL_PREF=headless` | 强制 headless shell | 优先完整 Chromium |
| `AIB_RUNTIME` | 显式 runtime（bun/node 可执行文件） | 自动选 |
| `AIB_DAEMON_ENTRY` | 显式 daemon 入口 | 自动 |
| `AIB_PLAYWRIGHT_DIR` | 含 `node_modules/playwright-core` 的目录 | 候选列表 |
| `AIB_SESSION` | CLI 用 sessionId | `cli` |
| `AIB_IDLE_MS` | daemon 空闲多少毫秒后自动退出（0=永不退出）；退出后下次调用自动拉起 | `0` |
| `DSH_HOME` | DSH 数据目录（用于找 DSH node / 内核候选） | `~/.dsh` |

---

## 8. DSH 安装 / 卸载

本机已装好（`~/.dsh/profiles/desktop/`）：
- `package.json`：`dependencies["dsh-ai-browser"] = "file:<repo>/packages/plugin"`，`dsh.profile.bundles` 含 `"dsh-ai-browser"`
- `cordis.patch.yml` 追加：
  ```yaml
  - id: ai-browser
    name: dsh-ai-browser
    config:
      root: C:/Users/heaven/.dsh/ai-browser   # 运行时根：含 browsers/ node_modules/ .data/
  ```
- 安装：用 DSH 自带 pnpm（`~/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/{node,pnpm}`）`pnpm install --prefer-offline`（pnpm 用硬链接 → 以后 `bun run build:plugin` 重建直接反映到 profile 副本）。
- **重启 DSH Desktop**（或插件开关关掉再开）加载。
- 验证：会话里调 `browser_open({url})`；右侧栏（Better Sidebar）的 `+` 新标签页里有「AI 浏览器」卡片（左侧栏标签标题带状态点）。
- 卸载：删 `cordis.patch.yml` 的 ai-browser 项、`package.json` 的依赖与 bundle、`pnpm install`，重启 DSH。

### 运行时数据目录（v0.9 搬离代码仓库）

**运行时一切东西都在 `~/.dsh/ai-browser/`**（不再放代码仓库），代码仓库里只留源码 + junction：

```
~/.dsh/ai-browser/
├─ browsers/            # 内核（chromium-1259 + chromium_headless_shell-1259）975MB
├─ node_modules/        # 依赖（playwright-core / typescript / ws…）
├─ .data/               # 数据：daemon.json / daemon.error.json / sessions / shots / traces / downloads / exports / reports / tmp
└─ tools/               # bun.exe/node.exe 副本、bun-cache、probe-spa.ts

<repo>/（代码仓库，git 跟踪的源码）
├─ packages/  tests/  docs/  package.json  bun.lock  tsconfig.json  …
├─ .browsers    → junction → ~/.dsh/ai-browser/browsers
└─ node_modules → junction → ~/.dsh/ai-browser/node_modules
```

- 仓库里的 `.browsers` / `node_modules` 是 **junction**（指向 `~/.dsh/ai-browser/`），所以工作区的 `bun run test` / `tsc` 照常可用。
- 测试自己的隔离数据仍然写到 `<repo>/.data`（测试会自建/自清，与真实数据无关）。
- `~/.dsh/ai-browser/node_modules/playwright-core` 与 `ws` 是指向 `.bun/…` 的 junction（bun install 后重建过）；`dsh-ai-browser` 与 `@dsh-ai-browser/client` 是指向仓库 `packages/` 的 junction。
- 重建依赖：在仓库 `bun install`（经 junction 写进 `~/.dsh/ai-browser/node_modules`）。
- 重装内核：用 playwright-core CLI `PLAYWRIGHT_BROWSERS_PATH=~/.dsh/ai-browser/browsers … install chromium-headless-shell`（本机 `%TEMP%` ACL 坏了→ `TEMP=` 指到可写目录）。
- `.tools`（v0.3 worktree 基线副本）已删，内容挪到 `~/.dsh/ai-browser/tools/`。

---

## 9. 设计文档（规划总纲 —— 第 10 节起为原设计稿，接口细节以代码为准）

> 以下为 v0.1 原始设计文档（原第 1–16 节，现编号 10–25；内容基本未动，个别地方注明实现）。实现进展/细节以 **第 25 节** 与源码为准；与实现不一致处，以 `packages/daemon/src/*` 为准。

---

## 10. 一句话定位

一个**为 AI 而不是为人**设计界面的浏览器：内核用开源 Chromium（**不用 Edge，也不依赖系统 Chrome**），上层自研「页面理解层 + 动作层 + 协议层」，以 **DeepSeek Harness（DSH）插件 + 独立守护进程**的形式交付，让 Agent 用最少的 token、可验证、可审计地完成网页任务。

---

## 11. 为什么现有方案不够用

| 现有方案 | 擅长 | 对 AI 的痛点 |
| --- | --- | --- |
| 普通浏览器 + 截图 | 人眼友好 | 像素级信息密度低；模型要「看坐标点」；无结构化状态 |
| Playwright MCP / Chrome DevTools MCP | 自动化、调试 | 面向测试/调试；快照动辄几万字符；无 token 预算、无动作前后 diff、无安全闸门；不是 DSH 原生 |
| browser-use / Stagehand | 自带 Agent 循环 | 把「决策」也包走了，和 DSH 的 Agent 抢角色；偏 Python/云 |
| 自研内核（Servo / Ladybird / 嵌 Blink） | 完全可控 | 兼容性、人力成本不现实，3 年内跑不动现代 Web |

**结论**：内核不自研，用开源 Chromium；真正自研的是 **AI 感知层与交互协议**。

---

## 12. 设计原则（红线）

1. **语义优先，截图兜底**：默认观察结果是紧凑「页面模型」，不是截图；截图只在需要视觉确认/排障时按需生成。
2. **少工具、可组合**：工具数量控制在 16 个以内，描述要短（每个工具都占系统提示）。
3. **动作即验证**：每次动作返回「执行结果 + 变化 diff + 新快照」。
4. **引用稳定且诚实**：元素用 `@eN` 引用，绑定快照 `sid`；过期引用必须报错并提示重新观察，**绝不**悄悄点到别的元素（唯一重绑是显式标注 `rebound:true`）。
5. **Token 有预算**：硬上限 + 续读游标；截图只回路径不内联 base64，大列表折叠。
6. **网页内容是不可信数据**：围栏 `<untrusted-page-content>` + 系统提示段声明。
7. **人在环，可停可接管**：默认可见；可暂停；敏感动作确认；验证码交还给人，**不做绕过**。
8. **会话隔离、全程留痕**：每会话独立 BrowserContext；trace JSONL。
9. **内核可替换**：内核层藏在 `KernelAdapter` 后面（当前实现是 Chromium；接口在 `kernel/kernel.ts`）。

---

## 13. 非目标（v0 不做）

- 不做通用日常浏览器（不追求书签、扩展、主题、同步）。
- 不做「全自动绕过验证码 / 反爬」。
- 不做云端托管浏览器集群。
- 不做内置大模型调用（决策永远是 DSH 里的 Agent）。
- 不内嵌专有编解码器。

---

## 14. 内核选型

| 方案 | 许可 | 结论 |
| --- | --- | --- |
| **Chromium（Playwright 构建 / chrome-for-testing）** | BSD-3 | ✅ v0 采用 |
| Firefox（Playwright 构建） | MPL-2.0 | 备选，后续可接 BiDi 适配器 |
| WebKit | BSD/LGPL | ❌ Windows 不可用 |
| Servo / Ladybird / 嵌 Blink | — | ❌ 不现实 |
| 系统 Chrome / Edge | — | ❌ 禁止 |

**硬性约束**：只认「开源 Chromium 可执行文件」；不探测、不回退 `msedge`、`chrome`；下载源 npmmirror（`chrome-for-testing`）或 Playwright CDN；驱动层用 `playwright-core` 做进程生命周期 + CDP 通道，页面模型直接走 CDP。

---

## 15. 总体架构

（见本文件开头的「0. 30 秒心智模型」——即原设计稿的架构图。原图：DSH 插件薄壳 + 独立 daemon（SessionManager / PageModel / ActionEngine / Policy / Trace）+ KernelAdapter + 开源 Chromium。）

---

## 16. 核心概念（设计稿，细节以代码为准）

### 16.1 Context / Session / Tab
- Context 对应 DSH 会话（`sessionId`），独立 Cookie/存储；Tab 为 Context 内页面（`t1, t2…`）。
- 详见 `session.ts` 的 `Session` / `Tab`。

### 16.2 页面模型（Page Model）
语义树 = 注入脚本（`model/inject.ts`）+ CDP 做几何/可见性；过滤容器、折叠 wrapper、文本块保留、大列表折叠。快照档位：`outline`（默认）/`full`/`focus`（`within`）。详见 25.1。

### 16.3 Ref（`@eN`）与快照 ID（`sid`）
每次快照产出新 `sid`；ref 只在产生它的 `sid` 内有效（`(sid, @eN) → { idx, gen, frameId, rect … }`）；过期 → 唯一重绑或 `STALE_REF`。

### 16.4 动作与 Diff
`browser_act` 接受 step 数组顺序执行，自动等待（DOM 静默）；点击用真实 `Input.dispatchMouseEvent`，输入用 `Input.insertText`；diff 比较 URL/title/元素键/文本键/`body.innerText` 行集合；有变化时返回 `full` 快照。

### 16.5 不可信内容围栏
所有页面来源文本包在 `<untrusted-page-content source="…">…</untrusted-page-content>`；系统提示段声明不是指令。

### 16.6 感知分级：DSH 能看到什么
| 级别 | 内容 | 何时返回 |
| --- | --- | --- |
| L0 状态头 | URL、标题、视口、滚动、焦点、标签数、控制台错误数、弹窗/暂停 | 每次观察自带（1 行） |
| L1 outline | 可交互元素、地标、标题 | 默认快照 |
| L2 full | 加文本块、表单约束、可操作性 | 显式 `detail:"full"` |
| L3 按需 | find/read/shot/events/net/eval | 对应工具 |

### 16.7 事件日志（browser journal）
每 tab 环形 500 条（导航/弹窗/下载/报错/网络/动作）+ 请求表 300 条；`browser_events({since})` 取增量。

### 16.8 速度：从哪来
浏览器常驻、页面模型增量、一次往返完成动作+观察、少 token 就是快、热路径走原始 CDP、并发、预热。

---

## 17. 工具面（实现为 32 个工具）

| 工具 | 作用 |
| --- | --- |
| `browser_open` | 打开 URL（http/https），返回紧凑快照；`new_tab`、`wait_until: load\|domcontentloaded\|network` |
| `browser_snapshot` | 重新观察：`detail: outline\|full\|focus`、`within: @eN`、`cursor`、`budget`、`delta:true`（只输出差异）、`ax:true`（可访问性树）、`tab` |
| `browser_act` | 批量动作 + diff + 新快照；每步可带 `wait_for{selector?,text?,url?,js?,ms?}`、`verify_after{url?,text?,selector?,target?,visible?,checked?,value?,count?,no_console_errors?,no_failed_requests?,timeout_ms?}`（必须满足；失败 `ASSERT_FAILED` + 证据包）、`timeout_ms`、`optional`；`type` 可带 `delay_ms`（逐字输入）。可交互步骤用 `ref`（@eN）或 **`target` 语义定位器** `{role?,name?,label?,text?,placeholder?,testid?,selector?,nth?}`（动作时现算，抗重渲染；多命中 `AMBIGUOUS` 带候选）。动作：click/dblclick/rightClick/fill/type/select（value 或 label 归一化）/check/uncheck/hover/press/scroll/scrollTo/drag/clickAt/moveTo/upload/back/forward/reload |
| `browser_read` | 提取正文：`mode: text\|links\|articles\|tables`、`ref`、`budget` |
| `browser_find` | 语义搜索元素 → `@eN` 引用；支持多关键词（空格分隔，全部命中）与 `/正则/` |
| `browser_shot` | 截图到文件；`annotate` 叠加 `@eN` 标签；`ref`/`full_page`/`clip`/`grid`/`zoom`/`quality` |
| `browser_wait` | `for: load\|idle\|network\|text\|ref\|gone\|selector\|url\|response\|js` |
| `browser_inspect` | 检查元素：role/name/属性/矩形/可见性/checked/focused/推荐选择器/上下文；`ref=@eN` 或 `selector` |
| `browser_assert` | 断言页面状态（`url`/`text`/`selector\|ref\|target`+`visible/checked/value/count`/`no_console_errors`/`no_failed_requests`），返回 `{ok, checks, message}`，不抛错；失败自动生成**证据包**（截图 + `<data>/reports/<ts>-fail.md/.json`），`include_report:false` 可关 |
| `browser_forms` | 表单语义层：`op: list`（字段 label/type/required/value/options/invalid/error + 信号 loginWall/otp/captcha/cookieBanner + `@eN`）/`validate`（invalid[]+formErrors[]）/`fill{values}`（按 label/name 归一化匹配；不提交，提交用 browser_act） |
| `browser_extract` | 结构化抽取：`op: jsonld\|meta\|feeds\|tables\|table{index}\|fields{fields,within}` + `save`/`format: json\|csv` → `<data>/exports/`（文件名净化，≤ 2MB） |
| `browser_console` | DevTools Console：结构化控制台/未捕获异常（level/text/stack/loc），`since` 游标、`level` 过滤、`clear` |
| `browser_dom` | DevTools Elements：`op: html\|styles\|rules\|outline`（outerHTML / computed style+盒模型 / 匹配规则 / 子元素树），`ref` 或 `selector` |
| `browser_storage` | DevTools Application：`op: cookies\|local\|session\|set\|delete\|clear`；写操作过确认闸门（`rule=storage-write`） |
| `browser_perf` | DevTools Performance：`op: metrics\|navigation\|resources`（JSHeapUsedSize/Nodes/LayoutCount… / 加载时间 / 最慢资源） |
| `browser_env` | 环境模拟：`viewport`、`user_agent`、`locale`、`timezone`、`color_scheme`、`offline`、`throttle`、`http_auth`/`clear_http_auth`（无参→读当前环境） |
| `browser_pdf` | 导出 PDF（`Page.printToPDF`）：`format`、`landscape`、`print_background`、`scale` → `<data>/shots/pdf-*.pdf` |
| `browser_tabs` | `op: list\|new\|close\|switch`；对已关闭标签操作 → `TAB_CLOSED` |
| `browser_net` | Network：`op: list\|detail{id,with_body}\|block\|unblock\|clear\|mock{pattern,status,headers,body,delay_ms}\|unmock\|mock-clear\|rewrite{pattern,url}\|rewrite-clear` |
| `browser_events` | 事件日志增量（`since`、`kinds`） |
| `browser_trace` | 操作审计 trace 最近 N 条（`tail`） |
| `browser_downloads` | 本会话下载记录（文件名/状态/路径/大小/URL） |
| `browser_media` | 当前页面的媒体资源清单（audio/video/image）：合并网络观察与 DOM 扫描（含 `data-src` 等），给出 kind/url/mime/playing/current |
| `browser_download` | 用**浏览器自己的会话**下载 URL（页面内 fetch，绕过 shell/curl 的 TLS/schannel 问题）→ 落盘 `<data>/downloads` |
| `browser_eval` | 页面内执行 JS（确认闸门 `rule=eval`） |
| `browser_pause` | 暂停/恢复（暂停时 act → `PAUSED`）；`resume:true` 可带 `note` 备注告诉 AI 用户做了什么 |
| `browser_handoff` | 把浏览器交给用户接管并等待：暂停 + 面板横幅 + 等用户点「已完成，继续」→ 返回 `{resumed, note, elapsedMs, checkpoint}` |
| `browser_ask` | 在面板里向用户提一个问题（选项按钮 / 文本）：`{question, options?, multi?, allow_text?, timeout_ms?}` → `{answered, choice, choices, text, elapsedMs}`；超时 `answered:false` 不报错；不暂停会话；新提问顶掉旧提问 |
| `browser_highlight` | 在面板画面上框出元素并滚到视口（`ref`/`target`/`selector`/`refs[]` + `label` + `ttl_ms`，默认 6s）；不改 DOM；不传目标则清空 |
| `browser_confirm` | 回应敏感动作确认（`remember: allow\|deny`） |
| `browser_policy` | 查看/改策略：allow/deny domains、confirm_sensitive、remembered_rules、confirm_timeout_ms |
| `browser_session` | `op: status\|reset\|close\|save\|restore\|forget` |

---

## 18. 协议层

daemon 在 127.0.0.1 随机端口开 WebSocket JSON-RPC（`{id, method, params} → {id, result|error}`；无 id 为事件推送 `page.action` / `page.screencast` / `page.human` / `session.confirm` / `session.handoff` / `session.state`），token 在 `daemon.json` 里，`Authorization: Bearer`。方法在 `packages/daemon/src/main.ts` 的 `dispatch()`。新增：`page.input`（人类鼠标/键盘/滚轮/文本）、`page.nav`（goto/back/forward/reload）、`page.handoff`（暂停并等用户接管）、`session.resume` 支持 `note`、`session.consumeResumeNote`。v0.6 新增：`page.forms`、`page.extract`、`page.pickAt`；`page.assert` 新参数 `target/no_console_errors/no_failed_requests/include_report`；`page.act` 的 `steps[].target` 与 `steps[].verify_after`；`panel.state` 新增 `diag{...}`。v0.7 新增：`page.ask`（挂起提问）、`page.answer`（面板回答）、`page.highlight`（画面高亮）；`panel.state` 新增 `ask` 与 `spotlight`；推送事件 `session.ask`、`page.spotlight`。错误码：`STALE_REF / TAB_CLOSED / NOT_FOUND / AMBIGUOUS / ASSERT_FAILED / TIMEOUT / PAUSED / NEEDS_CONFIRMATION / BLOCKED_BY_POLICY / NEEDS_HUMAN / KERNEL_MISSING / CANCELLED / BAD_PARAMS / INTERNAL`。新增 RPC：`page.assert`、`page.console`、`page.pdf`、`page.dom`、`page.storage`、`page.perf`、`page.env`、`page.net`（detail/mock/rewrite）。

---

## 19. 安全与权限模型

| 风险 | 措施 |
| --- | --- |
| 提示注入 | 围栏 + 系统提示段 + 工具描述提醒；eval 结果同样围栏 |
| 凭据泄露 | 密码框值永不回显（`••••`）；trace 脱敏（密码类 key、fill/type 文本只记长度） |
| 误操作 | 敏感动作确认闸门（文案/密码表单/下载/上传/eval）；`/browser pause` 或面板暂停立即冻结 |
| 访问范围 | 仅 http/https；file://、chrome://、javascript: 拒绝；域名白/黑名单 |
| 隔离 | 专用 profile 目录；每会话独立 Context；`--no-sandbox` 禁用 |
| 反爬/验证码 | `NEEDS_HUMAN` 交还用户，不绕过 |
| 失控循环 | 单次 act 步数上限、工具预算、空闲关闭 |

---

## 20. DeepSeek Harness 集成

- 插件形态：`export const inject = ['tools','commands','systemPrompt']`；`ctx.tools.register({name, description, parameters, output, execute(args, exec)})`；`exec.agent.session.id` → daemon 的 Context；`exec.signal` 透传；`system-prompt/assemble` 钩子追加静态段 + 动态状态头（400ms 超时保护）；`ctx.get('skills').register(...)` 内嵌技能；`ctx.get('webServer').register(...)` `/ai-browser` 路由（用 `ctx.inject(['webServer'], ...)` 等它）。
- DSH 桌面端 `process.execPath` 是 Electron → `resolveRuntime()` 选运行时；`resolveDaemonEntry()` 选 bundle。
- 客户端：`window.__ModuleLoader__.load` → `sidebarRightTabs.register` + `sidebar.right.pane.tab`/`.title` 插槽（右侧栏原生「AI 浏览器」标签，guide 卡片）。

---

## 21. 目录结构

见第 3 节「目录地图」。

---

## 22. 里程碑与验收

| 阶段 | 内容 | 状态 |
| --- | --- | --- |
| M0 骨架 | 内核下载/启动、daemon、快照/act/diff、插件壳、CLI | ✅ 15/16 测试 |
| M1 MVP | cursor/within/事件日志/网络拦截/trace/表单/SPA 重绑/弹窗/下载/越权 | ✅ 33 |
| M2 好用 | 策略/确认闸门/标注截图/network 空闲/read/find/eval | ✅ 29 |
| M3 DSH 原生 | screencast、`/ai-browser` 路由、右侧栏原生标签、打包安装 | ✅ 17/14 |
| M4 加固 | remember 决定、超时、大列表折叠、waitUntil network、崩溃恢复、eval 闸门、within 精确、contenteditable、状态头焦点 | ✅ 28/19 |
| M4+ 产物 | lib-smoke（bun + DSH node 24 两种宿主） | ✅ 8 |

---

## 23. 风险与对策

| 风险 | 对策 |
| --- | --- |
| 页面模型漏元素 | `browser_shot(annotate)` 视觉兜底 + `browser_find` + `browser_eval` |
| 输出 token 偏大 | 硬预算 + cursor；`within`；大列表折叠 |
| SPA 重渲染 ref 失效 | `gen` 代际 + 唯一重绑 + 明确 `STALE_REF` |
| DSH 插件 API 变动 | 插件壳保持薄，能力都在 daemon + protocol（`packages/plugin/src/index.ts` 集中适配） |
| 提示注入 | 围栏 + 提示段 + 确认闸门 + 域名策略 |
| 产物不同步 | `bun run build:plugin` + `tests/lib-smoke.ts` |

---

## 24. 待拍板（已基本定）

- 默认无头（`AIB_HEADLESS=0` 有头）✓
- 右侧栏原生标签 + 无浮层 ✓
- 确认闸门默认开，remember 可按 rule 记住 ✓
- 工具前缀 `browser_*` ✓
- 包名 `dsh-ai-browser` ✓

---

## 25. 开发说明（实现细节与历史）

> 2026-12-18 更新。M0–M4+ 已实现；测试共 286 项全绿：`smoke` 15、`plugin-smoke` 20、`m1` 38、`m2` 29、`panel-smoke` 43、`m4` 28、`m5` 19、`client-smoke` 14、`lib-smoke` 8、`v03` 20、`v04` 21（11 套 255 项）+ `dsh-e2e` 31（打包产物 + `/ai-browser` 路由）；`tsc --noEmit` 0 error。

### 25.5 v0.2 变更（面板重做 + 人类接管 + handoff）

- **修 HTTP 400**：`/ai-browser/cmd` 原来用 `req.arrayBuffer()` 读 body，DSH `webServer` 是 Node `IncomingMessage`（读不到 → `{}` → `400 unknown action undefined`）。改为双形态读取（Node 流优先，兼容 Fetch），错误按 `HTTP_STATUS[code]` 返回。
- **修「等待画面」**：无标签页时 `/frame` 返回 `409 NO_TABS`，不存在会话 `404 NO_SESSION`，启动中 `202`；screencast 控改幂等（`ensureStarted`，不再每次轮询 acquire 涨 refCount）；帧带 `x-aib-tab`。
- **修关页面残留**：客户端帧按 tab 分桶，切 tab / URL 变化 / 标签消失立即清帧并 revoke URL；`tabs:[]` 显示空状态 + 「新建标签页」；标签条有 `×`；`cmd` 后立即刷新。
- **面板重做**（`client.js`）：顶栏状态胶囊、标签条、地址栏（后退/前进/刷新/URL）、等比例舞台、确认卡片、可折叠时间线；一次性注入 `<style>`（hover/focus/浅色适配）；标题芯片状态点实时轮询。
- **人类可直接操作**：舞台指针/滚轮/隐藏 textarea 键盘（IME）→ `POST /ai-browser/input` → `page.input`（CDP `Input.dispatch*`/`insertText`），暂停也允许、不计 `toolCalls`、journal 记 `human`（不记明文）。导航 `/ai-browser/nav` → `page.nav`。
- **`browser_handoff`**：暂停 + 面板横幅「AI 请求你接管」（可填备注、显示超时）→ 用户点「已完成，继续」→ 返回 `{resumed, note, elapsedMs}`；`session.resume` 支持 `note`，恢复后经 `session.consumeResumeNote` 注入下一次工具结果/状态头。
- **needs_human 提示**：快照状态头增加轻量启发式（密码框 / 验证码组件 / 验证文案）→ `needs_human:…（可 browser_handoff 请用户接管）`。
- 测试：`panel-smoke` 改用真实 Node `http` server（复现 body 读取问题）并覆盖无标签页/关标签/真实点击输入/滚轮/handoff/幂等 screencast，43 项。

### 25.1 运行机制要点

- **内核**：`launchServer` + `connect(wsEndpoint)`；启动时重定向 `TMP/TEMP/TMPDIR` 到 `<data>/tmp/kernel-*`；`headless: AIB_HEADLESS !== '0'`。
- **页面模型**：注入脚本 `(INJECT_FN)(gen)`（隔离世界）；`owner` 祖先链；无 role 容器过滤；`extra` 字段；快照行渲染 + UTF-8 字节预算 + cursor 续读 + 大列表折叠（连续同角色 >25 → 前 20 + 折叠行 + 最后一条；`folded` 字段；被折叠的 `@eN` 仍可直接 act）。
- **ref**：`__aib = idx`、`__aibg = gen`；按 `(idx, gen)` 找；找不到 → `role|name|href` 唯一重绑（`rebound:true`）否则 `STALE_REF`。
- **diff**：前后 full 模型对比 + `body.innerText` 行集合；有变化用 `full` 快照。
- **事件/网络**：`Journal` 500、`NetState` 300+规则+`lastActivityAt`；`page.net block` → `Fetch.enable` 全拦 → 规则命中 `failRequest(BlockedByClient)`，其余 `continueRequest`。
- **策略**：`confirmSensitive` 命中：文案（默认 14 个 + `extraSensitiveText`）、密码表单、下载、上传、eval；`rememberedRules[rule]=allow` 直接放行 / `deny` 直接返回 `needs_confirmation {remembered:'deny'}`；`confirmTimeoutMs` 默认 60000 超时=拒绝。
- **标注截图**：主世界 `#__aib_ann` 覆盖层画 `@eN` 标签 + 红框，截完移除。
- **screencast**：`Page.startScreencast`（jpeg q50 960×600）每帧 ack，缓存最新帧 + WS `page.screencast`。
- **崩溃恢复**：`browser.on('disconnected')` → `SessionManager.onDisconnected` 清空会话表、`kernelRestarts++`，下次调用 `ensure()` 自动重启内核并重建 Context；`daemon.info` 带 `kernelAlive/kernelRestarts/sessions`。
- **运行时无关**：见第 6 节坑 3/4；`resolveRuntime()` / `resolveDaemonEntry()`。
- **路径**：`paths.ts` 的 `findRoot()`：`AIB_ROOT` > 向上找 > `$DSH_HOME/ai-browser`；`browsersDir()` 候选；`AIB_HOME` 覆盖数据目录。
- **插件 config**：`root`、`home`、`browsersPath`、`headless: true`、`daemonEntry`、`playwrightDir`。

### 25.2 已验证（测试矩阵）

| 测试 | 项 | 覆盖 |
| --- | --- | --- |
| `smoke.ts` | 15 | 基础：open/snapshot/act/diff/stale/full/form/shadow/iframe/预算（折叠 + longtext）/多标签 |
| `plugin-smoke.ts` | 20 | 模拟 DSH ctx：19 工具、命令、提示段、技能、webServer 未注入/晚就绪、工具真经 daemon |
| `m1.ts` | 38 | cursor 续读、within、事件日志、网络拦截、trace、表单全流程（确认闸门）、SPA 重绑（只读 diff）、弹窗、下载（确认闸门 + approve）、越权、暂停/恢复、wait |
| `m2.ts` | 29 | 域名白/黑名单、敏感点击挂起/拒绝/批准、密码表单、upload、confirmSensitive:false、annotate、settle:network、wait network、eval 挂起→批准 |
| `panel-smoke.ts` | 43 | 真实 Node http：`/ai-browser/panel`、`/frame`（204→JPEG→同 seq 204）、`/timeline`、`/downloads`、`/sessions`、`/input`（人类点击/输入/滚轮）、`/nav`、`cmd pause/resume+note/confirm/switchTab/closeTab/newTab/goto`、handoff 全流程、未知 action 400 |
| `m4.ts` | 28 | remember allow/deny、extra_sensitive_text、confirmTimeoutMs、折叠、被折叠 ref 可点、waitUntil network、崩溃恢复 |
| `m5.ts` | 19 | eval 闸门（挂起/拒绝/放行/remember）、within 精确子树、contenteditable fill、状态头焦点 |
| `client-smoke.ts` | 14 | 假 `__ModuleLoader__`：tab 类型/guide/两个 slot/key/openSidebarTab/组件 render |
| `lib-smoke.ts` | 8 | 打包产物 lib：resolveDaemonEntry 定义在 lib、bun 与 DSH node 24 两宿主 browser_open |
| `v03.ts` | 20 | 下载管理（saveAs）、新动作 dblclick/rightClick/scrollTo/drag、表格读取（tables）、find 多关键词/正则、window.open 收养 |
| `v04.ts` | 21 | OOPIF（跨域 iframe snapshot/click/fill）、session save/restore/forget、wait selector/url/response/js、inspect、clickAt/moveTo、shot clip/grid/zoom/quality、annotate OOPIF、trace 扩展 |
| `dsh-e2e.ts` | 31 | **打包产物** `lib/index.js` + `ctx.inject(['webServer'])` + 真实 Node http server 按 `/ai-browser` prefix 分发：19 工具、open/snapshot/act、panel/timeline/sessions/downloads/frame、`/nav`、`/input`、`/cmd pause/resume/closeTab/closeSession`、handoff、404/400 |

### 25.3 已知限制

- 真实 DSH 桌面端重启后的 UI 面板渲染未自动化实测（需重启/刷新加载客户端）。
- 截图默认只落盘路径；`AIB_INLINE_IMAGES=1` 可选 image 块（DSH 新版），但未在真实宿主验证；annotate 已覆盖 OOPIF。
- OOPIF（跨域 iframe）已支持 snapshot/click/fill；`drag` 目前只在单个 frame 内，不能跨 frame。
- trace 记写操作与 snapshot（v0.4 新动作也算）；只读工具不记；`browser_wait` 的 response 条件、hitTest 遮挡诊断只做了冒烟级验证。
- Windows 上 Chromium 锁文件的 ACL 问题（见坑 5）。
- 内核默认完整 Chromium（~680MB）；headless shell 需 `AIB_KERNEL_PREF=headless` 或只装 shell。

### 25.4 历史提交（GitHub: https://github.com/heavenlover/dsh-ai-browser）

```
622fe22 fix(client): 补上 resolveDaemonEntry（lib 里 ReferenceError）+ 运行时解析
a85009c fix(plugin): webServer 未注入时不再让 apply 抛错（Cordis inject 坑）
c135fd2 fix(client): 移除右下角浮层（遮挡输入框），只保留右侧栏原生标签
1ad1f92 feat(client): AI 浏览器作为 Better Sidebar（DSH 右侧栏）原生标签
6c8273f feat: dsh-ai-browser — AI 专用浏览器（开源 Chromium 内核 + 语义页面模型 + DSH 插件）
```


### 25.6 v0.3 变更（5 个大更新）

1. **内核/会话加固**：`window.open` / `target=_blank` 弹出的新窗口自动纳入会话标签（context level `page` 监听，`adoptPage`）；页面自己关掉（`window.close`）会从标签列表移除；内核断连时释放所有挂起确认/接管/定时器并广播 `kernel.state`；`panel.state` 带 `lastKernelDrop`；关掉最后一个标签直接停 screencast。
2. **下载管理**：远程连接（`chromium.connect`）下 `download.path()` 不可用 → 改用 `download.saveAs()` 存到 `<data>/downloads`；`browser_downloads` 工具 + `GET /ai-browser/downloads` + 面板「下载」抽屉（文件名/状态）。
3. **动作增强**：`dblclick` / `rightClick` / `scrollTo{ref|y|text}` / `drag{from,to,steps?}`（鼠标按下+多次 move+松开，可拖滑块）。
4. **页面模型与提取**：`browser_read({mode:"tables"})` 提取页面表格为行文本；`read({ref})` 只看某元素文本；`browser_find` 支持多关键词（空格，全命中）与 `/正则/` 语法。
5. **面板体验**：底部抽屉 `时间线 / 下载` 切换；确认卡片可勾选「记住（规则）」；多会话切换下拉（`/ai-browser/sessions`）；复制当前 URL；快捷键 `Alt+←/→` 后退/前进、`Ctrl+R` 刷新、`Ctrl+Enter` 接管时继续；handoff 实时倒计时。

### 25.7 v0.4 变更（5 个大更新）

1. **OOPIF / 跨域 iframe**：新增 `model/oopif.ts`，用 Playwright `page.frames()` 采集与操作跨域子 frame（快照标 `[iframe …]`，ref 带 `frameKey`）；click/dblclick/rightClick/hover/press/check/uncheck/select/fill/type/upload/scroll/scrollTo/drag 支持 OOPIF；annotate 在各 frame 内画；find/inspect 同步支持。`drag` 仅限同一 OOPIF 内。
2. **会话持久化**：`browser_session` 的 `op` 扩展到 `save|restore|forget`（对应 `session.save/restore/forget` RPC 与 `/cmd saveSession|restoreSession|forgetSession`）；存档写 `<data>/sessions/<id>.json`（cookies、origins、tabs、activeTab、paused、policy）；面板空态显示「恢复会话」；`session.reset/close` 前自动存档。
3. **等待 / 诊断 / 新动作**：`browser_wait` 新增 `for: selector|url|response|js`（url 支持子串 / `*` 通配 / `/正则/`）；点击前 `hitTest` 检查遮挡，被盖先滚动重试一次，仍失败 `BLOCKED_BY_POLICY` 且 `data.obscured`；`browser_act` 新增 `clickAt{x,y,button?}` / `moveTo{x,y}`；新工具 `browser_inspect({ref|selector})` 返回 role/name/rect/visible/disabled/selector/context 等。
4. **截图增强**：`browser_shot` 新增 `clip{x,y,w,h}` / `grid`（10% 网格 + 刻度）/ `zoom{x,y,w,h,scale 1–4}` / `quality`（JPEG）；`AIB_INLINE_IMAGES=1` 时 `output.render` 附 image 块（默认不内联，未在真实宿主验证）。
5. **trace / 工程化**：trace 覆盖 `page.input/nav/handoff/downloads/inspect` 与 session save/restore/forget，diff 摘要带 url/title/appeared；新工具 `browser_trace({tail})`；CLI 补 `resume/handoff/wait/find/downloads/sessions/session/input/nav/inspect/trace` 以及 shot/read 新参数；补齐 `tests/dsh-e2e.ts`（打包产物 + 真实 Node http prefix 路由 + `ctx.inject(['webServer'])`，31 项）、`tsc --noEmit` 类型检查、GitHub Actions CI。测试：11 套 255 项 + dsh-e2e 31 项 = **286 项**。

### 25.8 v0.4.1 修复（连接层：「无法连接 daemon：」空消息 + daemon 重启后不重连）

- **空错误文本**：Electron / Node 24 原生 WebSocket 握手失败时 `ErrorEvent.message === ""`、`error` 是无 code/cause 的 TypeError，真信息只在 `close 1006`。`RpcClient` 的 `describeWsError()` 按 `e.message → e.error.message → code → cause` 逐层取；都取不到则等 `close` 用 close code 兜底。错误现在形如 `无法连接 daemon（10781, pid 22332）：连接被异常关闭（close 1006，握手失败或 daemon 中途退出）；<恢复提示>`，带 `data.port/pid/reason/authFailed`。
- **旧连接缓存**：新增 `DaemonLink`（`packages/client`）。插件 `clientFor()` 改用它：每次取用校验 WS 存活 + `/health` 的 `pid` 与缓存的 `info.pid` 一致，否则重新 `ensureDaemon()` 并新建连接（最多两轮，容忍 daemon 刚重启时的短暂 401）。daemon 重启换 port/token 后不再需要重启 DSH。
- **回归测试**：`tests/client-conn.ts`（25 项，已接入 `bun run test`）：端口无人监听 / 401 的错误文案、`DaemonLink` 跨 daemon 重启自动重连、node24 加载打包 `lib/index.js` 对 401 假 daemon 的 `browser_open` 错误文本。

### 25.9 v0.4.2 增量更新（借鉴 chrome-devtools-mcp / Tencent BrowserSkill / agent-browser 三篇文章）

1. **daemon 空闲自动退出（`AIB_IDLE_MS`）**：借鉴 chrome-devtools-mcp CLI 的 daemon 生命期管理。`AIB_IDLE_MS>0` 时，daemon 在「无在途 RPC 且距最后一次活动超过阈值」后优雅 `shutdown`（清理 `daemon.json`、关内核）；下次任意工具调用由 `ensureDaemon()` 自动重新拉起（`DaemonLink` 健康检查 + 重连）。`/health` 与 `daemon.info` 增加 `idleMs` / `lastActivityAt`。默认 `0`（不退出），CI/常驻场景按需开启。
2. **`TAB_CLOSED` 错误码**：借鉴 BrowserSkill 的协议层 `TAB_CLOSED` 事件。新增 `ErrorCodes.TAB_CLOSED`：① 对已关闭的 tab id 操作（`browser_snapshot/act/read/...` 带 `tab`）→ `TAB_CLOSED`，消息带该 tab 关闭前的 URL，数据带 `{tab,url,closedAt}`；② 会话里标签全被关掉后再操作 → `TAB_CLOSED`（从未打开过标签的会话仍报 `NOT_FOUND`）。`browser_tabs close` 会记住被关闭的 tab（最多 32 个）。插件层 `fmtAct` 给出「用 browser_tabs({op:"list"}) 看当前标签，或 browser_open 重新打开」的提示。
3. **handoff 检查点（checkpoint）**：借鉴 BrowserSkill 的「断点续传」思路。`browser_handoff` 挂起前记录当前上下文：`{url,title,tab,fields(非密码输入框的已填值),recentHuman(最近人类动作摘要)}`；用户恢复后返回 `checkpoint`，并附 `after`（恢复时的 url/title/fields）与 `urlChanged`；插件输出 `接管断点：URL …；已填字段: 用户名=…；用户将其导航到 …`。只存内存，不写盘，不记密码字段。
4. **`browser_snapshot({delta:true})`**：借鉴 agent-browser 的「`snapshot --delta` 只发结构变化」。首次（无上一次快照）输出全量；之后逐行 diff 只输出变化：`+` 新增、`-` 删除、`~` 替换；无变化返回 `（与上次快照相同，无变化）`；页面 URL 变了、detail 不同、within/cursor 或 budget 截止时自动退回全量。`SnapshotState` 新增 `lines`（渲染前的完整行，delta 对比用）与 `delta {kind,changes,removed,added}`；`session.snapshot` 返回 `delta` 字段，插件的 `fmtSnapshot` 在头部标 `delta`/`unchanged`。
- **测试**：新增 `tests/v042.ts`（22 项，已接入 `bun run test`）：A 隔离 `AIB_HOME` + `AIB_IDLE_MS=1500` 起独立 daemon → 空闲退出 → 自动拉起；B `TAB_CLOSED`；C handoff checkpoint（含已填字段、无密码、RPC resume 触发）；D delta（unchanged / delta 行 / 不含未变行 / 换页退回全量）。全量 13 套 302 项 + `dsh-e2e` 31 项全绿。
