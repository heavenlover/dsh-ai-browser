# v0.5 完成记录

> 基线：v0.4.2 → v0.5.0。按 `docs/plan-v0.5.md` 的 U14 + U16（观测/DevTools 面板视图）先行，再 U11 → U12 → U13。
> 验收：`tsc --noEmit` 0 error；`bun run test` **17 套 411 项**全绿；`dsh-e2e` 31 项；`build:plugin` 已重建。

## 一、总览

| 更新 | 内容 | 状态 |
| --- | --- | --- |
| U14 | `browser_console`（结构化控制台/异常堆栈）+ `browser_snapshot({ax:true})`（AX 树）+ `browser_pdf` | ✅ |
| U16 | `browser_dom`（Elements：html/styles/rules/outline）+ `browser_storage`（Application，写操作过确认闸门）+ `browser_perf`（Performance） | ✅ |
| U11 | step 级 `wait_for` / `timeout_ms` / `optional` / `type.delay_ms` + `browser_assert` | ✅ |
| U12 | `browser_net`：`detail{with_body}` / `mock` / `unmock` / `mock-clear` / `rewrite` / `rewrite-clear` | ✅ |
| U13 | `browser_env`：viewport / user_agent / locale / timezone / color_scheme / offline / throttle / http_auth | ✅ |
| 工具数 | 19 → **26** | ✅ |
| 测试 | 新增 `tests/v05-obs.ts` 45、`tests/v05-act.ts` 21、`tests/v05-net.ts` 21、`tests/v05-env.ts` 22（共 109 项） | ✅ |

## 二、各项实现要点

### U14 · 可观测性
- `journal.ts`：`Runtime.consoleAPICalled` 所有级别进结构化 `consoleEntries`（`level/text/stack/loc`），`Runtime.exceptionThrown` 带堆栈前 4 行 + 源文件行号；`browser_events` 的 console/exception 摘要保持兼容。
- `proto.consoleLog` → `page.console`：`since/level/limit/clear`；`browser_console` 输出包在 `<untrusted-page-content source="console">`。
- `proto.axTree` → `session.snapshot({ax:true})`：`Accessibility.enable` + `getFullAXTree`；**ignored/纯容器节点不输出但继续下钻**（Chromium 的 RootWebArea 下有一串 ignored 的 none 容器——第一版踩的坑）；跳过 InlineTextBox / 无名 generic；不替换当前 DOM 快照的 `@eN` 引用。
- `proto.pdf` → `page.pdf`：`Page.printToPDF`（paperWidth/Height 英寸、landscape、printBackground、scale），落盘 `<data>/shots/pdf-*.pdf`，返回 `{path, bytes}`；失败给明确提示「需无头内核」。

### U16 · DevTools 面板视图
- `browser_dom({op, ref?|selector?, depth?})`：
  - `html`：outerHTML（截断 2KB；input 的 value 用当前值、password 一律 `••••`）。
  - `styles`：computed style 常用子集 + 盒模型（padding/margin/border）+ `box` + `visible`。
  - `rules`：遍历 `document.styleSheets` 用 `el.matches(selectorText)`；**先看 `selectorText` 再考虑嵌套 `cssRules`**（Chromium 的 CSSStyleRule 也有空 cssRules，第一版因此永不命中）；跨域样式表读不到时计数 `unreadableSheets`。
  - `outline`：子元素树（`tag#id.class[role]`，带 `[hidden]` 标记，depth 默认 3）。
  - `@eN` 路径走 `Runtime.callFunctionOn`（objectId），`selector` 路径走 `page.evaluate`。
- `browser_storage({op, kind?, key?, value?, domain?, url?})`：
  - `cookies` 用 Playwright `context.cookies()`；`local`/`session` 当前 origin 枚举。
  - **写操作（set/delete/clear）过确认闸门**（`requestConfirm`，rule=`storage-write`）；批准后可带 `approved:true` 重试（与 `browser_act` 的 approved 一致）。
- `browser_perf({op, top?})`：`metrics` = `Performance.enable` + `Performance.getMetrics`（JSHeapUsedSize/Nodes/LayoutCount/LayoutDuration/RecalcStyleCount/ScriptDuration/TaskDuration…）；`navigation` = navigation timing + FCP；`resources` = 最慢/最大 Top N。

### U11 · 动作层可编排 + 断言
- `ActStep` 新增 `StepCommon`：`wait_for {selector?, text?, url?, js?, ms?}`、`timeout_ms`、`optional`；`type` 加 `delay_ms`。
- `session.act`：`stepTimeout = step.timeout_ms ?? params.timeoutMs ?? 15000`；成功后 `waitAfterStep()`（复用 url/文本/selector/js 判定；超时只标 `res.waitTimedOut=true`、`ok` 不变）；失败时 `optional:true` 则 `continue` 不中止、总 ok 不受影响；`StepResult` 新增 `optional/waitTimedOut/waitOk`。
- `type` 的 `delay_ms`：主路径逐字 `Input.dispatchKeyEvent`（keyDown/char/keyUp + sleep），OOPIF 路径用 `handle.type(text, {delay})`。
- 新工具 `browser_assert({url?, text?, selector?, ref?, visible?, checked?, value?, count?})` → `page.assert`：返回 `{ok, checks[], message}`，不抛错；`selector`/`ref` 支持 visible/checked/value/count。
- 插件 `fmtAct`：`wait_for 超时` ⚠ 行、`optional` 跳过提示。

### U12 · 网络可控性
- `journal.ts`：`NetRequest` 增 `mime / respHeaders（set-cookie 掩码） / reqHeaders（authorization/cookie 掩码） / postData / body / bodyTruncated / mocked / durationMs`；`NetState` 增 `mock: MockRule[]`、`rewrite: RewriteRule[]`；`urlMatchPattern()`（子串 / `*` 通配 / 合法 flags 的 `/正则/` —— **只有 `/.../` 且 flags 全为合法正则标志才算正则**，否则 `/api/json` 会被误当正则）。
- `Fetch.requestPaused` 处理顺序：**mock → rewrite → block → continue**；mock 用 `Fetch.fulfillRequest`（status/headers/body base64/delayMs），rewrite 用 `Fetch.continueRequest({url})`。
- `syncFetch()`：有任一条规则（block/mock/rewrite）就 `Fetch.enable`，否则 `Fetch.disable`；`setBlockPattern` 改为调用它。
- `proto.net` 新 op：`detail{id, with_body}`（id 是 `#seq` 或 requestId；`with_body` 走 `Network.getResponseBody`，截断 8KB，取不到给明确报错）；`mock`（同 pattern 替换）/ `unmock` / `mock-clear`；`rewrite` / `rewrite-clear`。
- `browser_net list` 行带 `#seq`，mock 的请求标 `[mock]`。

### U13 · 环境模拟
- `proto.env` → `page.env`：无参返回当前环境（viewport/userAgent/locale/timezone/colorScheme/offline/throttle/httpAuth）；有参设置当前 tab。
- `kernel.newContext`：**不再传 locale/timezoneId**（Playwright 在 context 层做的 CDP override 会让运行期 `Emulation.setTimezoneOverride/setLocaleOverride` 报 "already in effect"）；改为 `bindPage` 里逐页 CDP 设默认 `zh-CN` / `Asia/Shanghai`，并优先用会话级 `envLocale/envTimezone/envUserAgent`（新 tab 继承）。
- viewport → `page.setViewportSize`；UA → `Emulation.setUserAgentOverride`；locale/timezone → `Emulation.setLocaleOverride/setTimezoneOverride`；color_scheme → `page.emulateMedia({colorScheme})`；offline/throttle → `Network.emulateNetworkConditions`；http_auth → `context.setHTTPCredentials`（clear → null）。

### 工程
- `TRACED_METHODS` 加 `page.console/pdf/storage/assert/env/ax`。
- 工具数断言（plugin-smoke / lib-smoke / dsh-e2e / v05-obs / v05-act）→ **26**。
- CLI（`packages/cli/src/main.ts`）新增 `console / dom / storage / perf / assert / env / net / pdf` 命令。
- SKILL 新增 4 节（动作层可编排 / 网络可控性 / 环境模拟 / 可观测性）；`PROMPT_SECTION` 加一句；README 第 17 节工具表重写为 26 工具，错误码加 `TAB_CLOSED`，§18 补新 RPC。
- 夹具新增：`/styled`（带 `<style>`+`/pixel.png`+`/fixture.js`）、`/console`、`/storage`、`/async-btn`（900ms 后出现 `#later`）、`/typing`（input 事件计数）、`/api-page` + `/api/json`。

## 三、测试

```
smoke            15    plugin-smoke  20    m1   38    m2   29    panel-smoke  43
m4               28    m5            19    client-smoke 14    lib-smoke    8
client-conn      25    v03           20    v04  21    v042 22
v05-obs          45（U14+U16）  v05-act 21（U11）  v05-net 21（U12）  v05-env 22（U13）
合计 17 套 411 项  + dsh-e2e 31 项
```

- `bun run test` 已包含 v05-obs / v05-act / v05-net / v05-env；`test:v05obs` / `test:v05act` / `test:v05net` / `test:v05env` 可单跑。
- 本机完整 Chromium 仍受 ProcessSingleton 环境影响，本地用 `AIB_KERNEL_PREF=headless` 跑；CI 用 headless-shell。

## 四、未做 / 已知限制

- U15（面板元素拾取器）按计划放最后，未做（daemon `inspectAt` + client 拾取 UI）。
- AX 树仅主 frame（OOPIF 子 frame 的 AX 树在 backlog）；`browser_dom` 不支持 OOPIF 内元素（提示用 browser_inspect）。
- `browser_storage` 只做 cookie/local/session（IndexedDB、Service Worker、Cache Storage 未做）。
- `browser_perf` 只有 metrics/navigation/resources（无 Trace 火焰图 / Lighthouse）。
- `browser_env` 的设置只作用于当前 tab（viewport 是每 page 的；UA/locale/timezone 通过 CDP 每页设，`env` 记在 session 上供新 tab 继承，但已存在的其他 tab 不会自动跟随）。
- `browser_net detail` 的响应体要靠浏览器保留，导航后可能取不到（有明确报错提示）。

## 五、补丁：Windows 上弹出 cmd 黑窗口

- **现象**：Windows 上 daemon 起内核时弹出一个标题为 `…\chrome-headless-shell.exe` 的黑窗口。
- **根因**：`chrome-headless-shell.exe` 是 console 子系统程序；Playwright 的 `launchServer` 内部 `launchProcess()` 调 `child_process.spawn` 时没传 `windowsHide`（`spawnOptions.windowsHide = options.windowsHide`，而 `_launchProcess` 没传）→ 新开控制台窗口。
- **修复**（`packages/daemon/src/kernel/kernel.ts`）：Windows 上不再用 `launchServer`，改为自己 `spawn(executable, args, { windowsHide: true })`：`--user-data-dir=<tempDir>/profile`（先 `mkdirSync` 预创建，避免 %TEMP% ACL 下报「拒绝访问」）、`--remote-debugging-port=0`、`--no-sandbox`、`--no-startup-window`、headless 参数（`--headless --hide-scrollbars --mute-audio --blink-settings=…`）+ 原有 `buildArgs()`；解析 stdout/stderr 的 `DevTools listening on ws://…` → `chromium.connectOverCDP(ws)`。`close()`/断连时 `child.kill()`。非 Windows 仍走 `launchServer`。
- **已验证**：17 套 411 项 + dsh-e2e 31 项全绿（含 v042 的隔离 AIB_HOME 场景——先 mkdir profile 目录）；本机不再弹窗。

## 六、补丁：媒体信息读取（browser_media）+ 浏览器会话下载（browser_download）

- **场景**：页面里正在放的音频地址（带 `sign=` 的 `/d/本地/music/Blueming-IU.mp3`）来自运行时资源请求，不在公开设置接口里；而用 shell 的 `curl.exe` 下载会撞 schannel 错误（`SEC_E_NO_CREDENTIALS` / `AcquireCredentialsHandle failed`，HTTP 000），PowerShell `Invoke-RestMethod` 也「基础连接已关闭」。
- **`browser_media({ kinds?, net?, in_page?, limit? })`** → `page.media`：
  - 合两个来源：① `tab.net` 网络观察（`mime`/`resourceType`/扩展名判定 audio/video/image）；② 当前页面 DOM 扫描（`audio/video` 的 `currentSrc/src/source`，`img`，`[data-src]/[data-url]/[data-audio]/[data-video]`），带 `playing`/`current`/`title`。
  - 同一 URL 两源合并（`source: "net+dom"`），输出按 `kinds` 过滤，包在 `<untrusted-page-content source="media">` 里。
  - 测试夹具 `/media-page` 复刻了用户场景：`<audio src="/d/本地/music/Blueming-IU.mp3?sign=abc123">`、`data-src` 的 Always Online 音频、`/video/movie.mp4`、`/pixel.png`。
- **`browser_download({ url, filename? })`** → `page.download_via`：**用浏览器自己的会话**在页面内 `fetch(url, {credentials:'include'})` 拿字节 → base64 → 写 `<data>/downloads/`；不走 shell/TLS，不受 schannel 影响、带页面 cookie。非 http(s) 拒绝（`assertHttpUrl`）。跨域需目标站允许 CORS（否则 fetch 抛错，给出明确消息）。
- 工具数 26 → **28**；新增 `tests/v05-media.ts`（18 项，已接入 `bun run test`）→ 18 套 **429 项** + `dsh-e2e` 31 项；`tsc --noEmit` 0 error；`build:plugin` 已重建。
