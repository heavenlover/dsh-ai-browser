# v0.6 完成记录

> 基线：v0.5.0（28 工具，18 套 429 项 + `dsh-e2e` 31 项）→ v0.6.0。
> 范围（按 `docs/plan-v0.6.md` 已选五项）：**U19 表单语义层 → U23 语义定位器 → U26 语义数据抽取 → U30 验证闭环 → U28 面板 DevTools-lite 2.0（含 U15 拾取器）**。
> 验收：`tsc --noEmit` 0 error；`bun run test` **22 套 590 项**全绿；`dsh-e2e` 31 项；`build:plugin` 已重建。

## 一、总览

| 更新 | 内容 | 状态 |
| --- | --- | --- |
| U19 | `browser_forms`：表单语义层（list / fill / validate）+ 信号（loginWall/otp/captcha/cookieBanner）+ select 归一化匹配 | ✅ |
| U23 | 语义定位器：`browser_act` step 的 `target{role,name,label,text,placeholder,testid,selector,nth}` 代替 `ref`；`browser_assert` 也接受 target | ✅ |
| U26 | `browser_extract`：jsonld / meta / feeds / tables / table / fields + `save`/`format:csv|json` → `<data>/exports/` | ✅ |
| U30 | 验证闭环：`browser_assert` 加 `no_console_errors` / `no_failed_requests`；失败自动证据包（截图+md/json）；`browser_act` 的 `verify_after` | ✅ |
| U28 | 面板 DevTools-lite 2.0：`panel.state.diag` + 侧栏诊断徽标、时间线筛选/搜索、**U15 元素拾取器**（`page.pickAt` + 面板拾取模式） | ✅ |
| 工具数 | 28 → **30** | ✅ |
| 测试 | 新增 `tests/v06-forms.ts` 38、`v06-locator.ts` 38、`v06-extract.ts` 35、`v06-verify.ts` 29；`panel-smoke` 43→57、`client-smoke` 14→21、`v05-*` 工具数断言 28→30 | ✅ |

## 二、各项实现要点

### U19 · 表单语义层（`browser_forms` → `page.forms`）
- `packages/daemon/src/forms/form_fns.ts`：`FORMS_FN`（字段枚举 + 校验 + 信号）、`FORM_POINTERS_FN`（字段句柄表，挂隔离世界 `window.__aibf[i]` 给 `Runtime.callFunctionOn` 取 objectId）。
- 字段：`tag/type/name/id/label/labelSource/placeholder/required/disabled/readonly/value/checked/options/invalid/error/password`；label 来源顺序 `<label for>` → 包裹 label → `aria-label` → `aria-labelledby` → `placeholder` → `title` → `name` → `id`；密码框值一律 `••••`。
- 校验：`el.willValidate && !el.checkValidity()` → `validationMessage`；`aria-invalid=true` 读 `aria-describedby`/`aria-errormessage`；表单内可见 `[role=alert]/[aria-live]` 文本进 `errors`。
- 不在 `<form>` 里的可见字段（SPA 常见）合成为 `synthetic: true` 的表单（最后一个 index）。
- 信号（只提示，**不自动点**）：`loginWall`（含 password）、`otp`（`one-time-code` 或文案）、`captcha`（iframe/类名/id）、`cookieBanner`（fixed/sticky 容器 + cookie/隐私文案 + 按钮候选 accept/necessary/other）。
- `op:'fill'`：按 label/name/id 归一化（精确 → 包含 → 去 `*` 后首段）匹配，文本走 `fillObjectByHandle`、checkbox/radio 走 `checkObjectByHandle`、select 走 `selectObjectByHandle`；**不提交**；返回 `{ok, filled[]}`，**输出不含密码明文**。
- `@eN` 挂载：字段按 `快照 role + 归一化 name 前缀/包含（唯一）` 匹配，输出带 `ref`。
- `select`（`steps.ts`）：归一化匹配 value → label 精确 → value 归一化 → label 包含；用原生 `HTMLSelectElement.prototype.value` setter 写值（React 受控组件能收到 change）；失败附候选 `[{value,label}]` 并提示用 `browser_forms({op:"list"})`。
- 插件输出包 `<untrusted-page-content source="forms">`。

### U23 · 语义定位器（target）
- 协议：`Locator{role,name,label,text,placeholder,testid,selector,nth}`；`StepTarget` = `{ref}` | `{target}`；单元素可交互步骤（click/dblclick/rightClick/fill/type/select/check/uncheck/hover/press）接受 `target`；`drag/scroll/scrollTo/upload` 仍只收 `ref`。`ErrorCodes` 新增 `AMBIGUOUS`、`ASSERT_FAILED`。
- `inject.ts` 新增 `LOCATE_FN(loc, gen)`（隔离世界）：与 `INJECT_FN` 同一口径的 `roleOf/accName`；`name/label/text` 匹配：归一化空白+大小写不敏感子串、`=` 前缀精确、`/正则/`；`text` 取最内层命中的可见元素；`selector` 分支先筛可见再按 nth 取。
- `steps.ts`：`resolveLocator(tab, loc, timeoutMs)` —— 0 命中轮询重试（≤1500ms）→ `NOT_FOUND`（附同 role 相似候选）；>1 命中无 nth → `AMBIGUOUS`（`data.candidates` 最多 5，不执行）；空 target/坏 selector → `BAD_PARAMS`；`ref` 与 `target` 同时给 → `BAD_PARAMS`。命中结果 `StepResult.matched{role,name,tag,ref?}`（能对上快照时带 ref）；`refOfMatched` 纯读不改快照。
- `resolveTarget` 的 `direct` 路径把 `objectId` 直接喂给现有动作实现（`scrollIntoViewAndRect/clickObject/fillObject/selectObjectByHandle/checkObjectByHandle/elementStateByObjectId` 统一收 objectId）；**不写 expando、不改 `gen`、不产生新 @eN**。
- OOPIF：`locateInOopif` 用 Playwright `getByRole/getByLabel/getByText/getByPlaceholder/getByTestId`（`nth` 支持）。
- `confirmHints`：target 路径先解析（失败返回 undefined）再取 name/href/inPasswordForm；**修了旧 ref 已不在页面上时仍拿旧名触发确认的误报（`if (!id) return undefined`）**。
- `browser_assert`：`target` 参与 visible/checked/value/count（`countLocator`）。

### U26 · 语义数据抽取（`browser_extract` → `page.extract`）
- `forms/form_fns.ts`：`EXTRACT_JSONLD_FN`（坏块计数 `invalid`，`@graph` 展开两次入列表）、`EXTRACT_META_FN`（含 canonical 绝对化）、`EXTRACT_FEEDS_FN`、`EXTRACT_FIELDS_FN`（`within` 找 root；`attr: text|href|src|<属性名>`；`regex` 支持 `/pat/flags` 或裸模式，取捕获组 1；`all:true` 数组；每字段取全部匹配对齐成 rows，缺的为 null；坏选择器返回 `bad selector: <field>` → BAD_PARAMS）。
- `tables` 概览（caption/headers 行数/cols），`table{index}` 全量 `{headers, rows, caption}`，越界 `NOT_FOUND`（附总数）。
- `save`: true → `<data>/exports/<op>-<ts>.<ext>`；字符串 → 文件名（`[^\w.\-]+` → `_`，自动补后缀，落在 exports 目录内；**尚无 ../ 目录穿越**）。`format:'csv'`（table/fields/tables）：首行 header，引号转义；文件 > 2MB → BAD_PARAMS。返回 `saved{path,bytes,format}`。
- 所有输出包 `<untrusted-page-content source="extract">`。插件截断 12KB。
- `util/paths.ts`：`Paths` 增 `exports`、`reports`。

### U30 · 验证闭环 + 证据包
- `journal.ts`：`NetState.navMark{ts, journalSeq, consoleSeq, netSeq}`（主 frame 导航 / `navigatedWithinDocument` 重置）；`consoleErrorsSinceNav()`（level error/exception）、`failedRequestsSinceNav()`（failed 或 HTTP≥400，mock 的 4xx 也计）、`inflightRequests()`；`journal.consoleCursor`。
- `assert_core.ts`（新）：`runChecks(tab, opts)`（url/text/selector|ref|target 的 visible/checked/value/count + `no_console_errors`/`no_failed_requests`；不抛错，至少一个条件否则 BAD_PARAMS）；`runChecksUntil(tab, opts, timeoutMs)`；`buildEvidence(tab, {checks,message,sessionId,sid,title})` → 截图 `<data>/shots/evidence-*.png` + `<data>/reports/<ts>-fail.md` + `.json`（checks、console 错误、失败请求、最近 10 条 journal、sid/status）；`rotateReports` 只留最近 50 份。
- `proto.assert`：改用 `runChecks`；失败且 `include_report !== false` 时 `buildEvidence` 并返回 `report{path, md, screenshot}`（md 是全文）；插件输出「证据已保存：<path>（截图 …）」+ md 前 1.5KB 放 untrusted 围栏。
- `session.act`：`verify_after` 在 `wait_for` 之后执行（`runChecksUntil`，timeout 默认 `min(stepTimeout, 5000)` 或 `timeout_ms`）；不满足 → 该步 `ok:false`、`code:'ASSERT_FAILED'`、`message:'verify_after 未通过：…'`、`verify{ok,checks,message,report?}`、`report`；`optional:true` 仍跳过并标 optional；总 `ok=false` 并停。`fmtAct` 打印 `verify_after ✓（N 项）`、失败项、证据路径、optional 跳过提示、target 命中、AMBIGUOUS 候选。
- `StepCommon` 加 `verify_after?: StepVerify`；`StepResult` 加 `matched/verify/report`；`act` 的 catch 把 `e.data.candidates/locator/obscured` 带到 StepResult。
- 断言 message 拼接对 `undefined` 容错（`js(v)`），插件侧同样。

### U28 · 面板 DevTools-lite 2.0（含 U15 拾取器）
- `proto.panelState` 新增 `diag{consoleErrors, consoleWarnings, exceptions, failedRequests, inflightRequests, recentConsole[≤5]{level,text≤200,loc,ts}}`（自上次导航以来）。
- `page.pickAt{sessionId,x,y,tab?}`：视口 CSS 像素（越界 → `{found:false, reason}`）；在隔离世界 `document.elementFromPoint` → 向上 6 层找带当前 `gen` expando 的祖先 → `__aib` idx → 反查 `tab.snapshot.refs` 得 `@eN`；`inspectElementInPage` 取 `selector/role/name/tag/context/rect`；无快照/代际不匹配时只给 selector。
- `/ai-browser/cmd` 新 action `pick`（`plugin/src/index.ts`）。
- `plugin/client/client.js`：
  - Stage 新增 `pickMode/onPick`：拾取模式拦截 `pointerdown`（不转发给页面），算页面坐标上抛；`aib-pick` 类（`cursor:crosshair`）+ 角标「拾取模式 · 点击页面选元素（Esc 退出）」。
  - 地址栏加「拾取元素」按钮（`aria-label="拾取元素"`、`aria-pressed`）；点画面 → `cmd('pick')` → toast 「已复制：@eN · role "name" · css=…」，`navigator.clipboard.writeText(ref || selector)`；Esc 退出。
  - 诊断徽标 `aib-diag`：`JS 错误 N` / `请求失败 N` / `加载中 N`，点开 `recentConsole` 浮层（`aib-diag-pop`）。
  - 时间线抽屉：kind chips（全部/动作/控制台/网络/人类）+ 搜索框 `aib-tl-q` 本地过滤。
- CSS 合并进同一次注入的 `#aib-panel-css`（浅色适配沿用现有变量）。

### 工程
- `protocol`：`Locator/StepTarget/StepVerify/StepCommon.verify_after/StepResult.matched|verify|report/ErrorCodes.AMBIGUOUS|ASSERT_FAILED`；`ActStep` 各单元素步骤 union `& StepTarget`。
- `main.ts`：路由 `page.forms`、`page.extract`、`page.pickAt`；`page.assert` 透传 `target/no_console_errors/no_failed_requests/include_report`；`TRACED_METHODS` 加 `page.forms`、`page.extract`。
- 插件：工具 28 → **30**（`browser_forms`、`browser_extract`）；`browser_act`/`browser_assert` 描述与参数更新；`PROMPT_SECTION` 更新（target/verify_after/assert 新条件/forms/extract）；`fmtAct` 打印新的 matched/verify/report/AMBIGUOUS/optional 跳过。
- CLI：`forms [list|validate] | forms fill '<json>'`、`extract <op> [--index] [--fields] [--within] [--save] [--format]`、`pick <x> <y>`；usage 更新。
- SKILL（`packages/plugin/skills/ai-browser/SKILL.md`）：新增 4 节（表单语义层 / 语义定位器 / 结构化数据抽取 / 验证闭环与证据包 / 面板 DevTools-lite）。
- README：状态行 v0.6、§17 工具表 30 个（新增 2 行 + assert/act 行更新）、§18 新 RPC/错误码/`panel.state.diag`。
- 夹具（`tests/fixtures/server.ts`）：`/signup`（/signup-ok）、`/cookies`、`/rerender`（脚本事件版，不内联引号）、`/product`、`/verify`、`/api/500`、`/api/save`、`/feed.xml`。
- `package.json`：`test` 追加 4 套；新增 `test:v06forms / test:v06locator / test:v06extract / test:v06verify`。
- 工具数断言 28 → 30：`plugin-smoke`、`lib-smoke`（bun + node24）、`dsh-e2e`、`v05-obs`、`v05-act`、`v05-media`。

## 三、测试

```
smoke            15    plugin-smoke  20    m1   38    m2   29    panel-smoke  57（+14：diag/pick）
m4               28    m5            19    client-smoke 21（+7：拾取/diag/筛选源码）
lib-smoke         8    client-conn   25    v03  20    v04  21    v042 22
v05-obs          45    v05-act       21    v05-net 21  v05-env 22  v05-media 18
v06-forms        38（U19）  v06-locator 38（U23）  v06-extract 35（U26）  v06-verify 29（U30）
合计 22 套 590 项 + dsh-e2e 31 项
```

- 新增单跑脚本：`test:v06forms` / `test:v06locator` / `test:v06extract` / `test:v06verify`；`bun run test` 已包含。
- 本机（Windows）用 `AIB_KERNEL_PREF=headless` 跑；CI 用 headless-shell。跑前先 `daemon stop` + 删 `.data/daemon.json`（daemon 缓存源码外的旧进程会报 unknown method）。
- 踩坑备忘：
  - `String.raw` 模板里写正则**只能单反斜杠**（双写会原样保留成 `\\s`）；夹具里的 `<script>` 正则、`LOCATE_FN` 正则都按这个；`LOCATE_FN` 结尾要记得闭合反引号。
  - 夹具页面里的 HTML 内联 `onclick` 含双引号会破坏属性——`/rerender` 改用 `<script>` + `data-act` 事件委托。
  - `LOCATE_FN` 返回的是包装对象 `{el, matches}`（objectId 是包装对象的，不是元素）——`locateInWorld` 需要再取一次 `this.el` 的 objectId 才能喂给动作实现。
  - 针对含密码框表单的「提交」按钮点击命中敏感确认闸门（`password-form`）；测试用 `browser_policy({remembered_rules:{...:'allow'}})` 模拟用户批准，事后清空。
  - 「删除」按钮文案命中敏感词 `text:删除`。
  - `browser_snapshot({detail:'outline'})` 不含文本段落（`已重渲染` 等），断言文本用 `detail:'full'`。

## 四、未做 / 已知限制

- `target` 定位器未覆盖 `drag/scroll/scrollTo/upload`（仍只收 `ref`）；OOPIF 内的 target 匹配依赖 Playwright locator（`getByRole` 等的 name 匹配是 Playwright 语义，不是我们的归一化子串）。
- `browser_forms list` 不含 OOPIF iframe 内的表单；`browser_extract` 的 `within` 只支持 CSS 选择器。
- `browser_extract save` 的文件名净化保证不带路径分隔符，但**没有禁止**以 `.` 开头的隐藏名（`.._evil_name.json` 仍在 exports 目录里）。
- `verify_after` 的 `timeout_ms` 默认是 `min(stepTimeout, 5000)`（想等更久步级给 `timeout_ms`）。
- 证据包每次断言失败默认写盘（`<data>/reports/`，留 50 份）；`include_report:false` 关闭。
- `panel.state.diag` 的「自上次导航以来」把 `navigatedWithinDocument`（SPA 软导航）也算重置点。
- 拾取器：坐标是页面视口 CSS 像素（面板按 `viewport` 映射，复用 `/input` 同一公式）；不穿透遮挡层（按 `elementFromPoint` 的实际命中）。
- 面板 UI（新增的拾取按钮/诊断徽标/时间线筛选）在真实 DSH 桌面端未做手工回归（由 client-smoke 源码断言 + panel-smoke 路由断言兜底）。
