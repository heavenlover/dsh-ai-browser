# v0.6 更新规划（草案，待确认）

> 基线：v0.5.0（28 工具，18 套 429 项 + `dsh-e2e` 31 项；`tsc --noEmit` 0 error）。
> 范围（已选）：**U19 表单语义层 → U23 语义定位器 → U26 语义数据抽取 → U30 验证闭环与证据包 → U28 面板 DevTools-lite 2.0（含 U15 拾取器）**。
> 灵感来源：v0.5 的 `assert` / `wait_for` / DevTools 面板；知乎选型文《2026 年 AI 浏览器怎么选？》（Ego Lite / Tabbit / Chrome DevTools MCP）里「让 AI 拥有验证自己工作成果的能力」「点了保存 ≠ 保存成功」两条。

## 0. 目标与底线

- 不改红线：语义优先截图兜底、`@eN` 引用诚实（过期必须报错 / 显式重绑）、不可信内容围栏、人在环确认、会话隔离与留痕、敏感动作确认闸门。
- **定位器（U23）不写 expando、不动 `tab.snapshot.gen`、不产生新 `@eN`**：定位不到就明说（候选列表），不猜。
- 所有页面来源的文本（表单 label/错误、抽取数据、console 摘要）继续包在 `<untrusted-page-content>` 里。
- `browser_assert` 仍是结果不是异常（不抛错）；失败的证据自动落盘但不改变「失败」语义。
- 工具数 **28 → 30**（新增 `browser_forms`、`browser_extract`）；`browser_act` / `browser_assert` 只加参数不破旧字段。
- 每次更新都要可测：新增 4 套 `tests/v06-*.ts`（接入 `bun run test`）＋ `panel-smoke` / `client-smoke` 增量；收尾 `bun run test`、`tsc --noEmit`、`test:e2e` 全绿 + `build:plugin` + README/SKILL/状态文档。

---

## 1. 五个大更新

### U19 · 表单语义层 + 校验反馈（新工具 `browser_forms`）

**动机**：登录/注册/结算这类任务现在靠 `browser_act` 通用 `fill` 硬试，靠快照里零散的 textbox 行猜字段含义；`browser_assert` 看不到 `:invalid` / `aria-invalid` 的校验文案。补一个「表单视图」：字段的 label / 类型 / 必填 / 选项 / 当前值 / 校验错误，并按 label 填表。

**RPC**：`page.forms`（`session-ext.ts` 新增 `proto.forms`）→ 工具 `browser_forms`（`plugin/src/index.ts`）。

```
browser_forms({
  op: 'list' | 'fill' | 'validate',
  values?: { [labelOrName]: string | boolean } | Array<{ label? | name? | ref?, value }>,
  form?: number,          // list 里的第几个表单，默认 0
  tab?: string
})
```

- `op:'list'`（默认）返回：
  ```json
  {
    "url": "...", "forms": [{
      "index": 0, "name": "login", "action": "...", "method": "get",
      "submit": { "ref": "@e9", "text": "登录" },
      "fields": [{
        "ref": "@e3", "name": "email", "id": "email", "tag": "input", "type": "email",
        "label": "邮箱", "placeholder": "you@example.com", "required": true,
        "disabled": false, "readonly": false, "value": "a@b.com",
        "invalid": true, "error": "请输入有效的邮箱地址"
      }],
      "errors": ["邮箱已注册"]
    }],
    "signals": {
      "loginWall": 0, "otp": false, "captcha": false,
      "cookieBanner": { "text": "我们使用 Cookie…", "buttons": [{ "ref": "@e15", "text": "接受" }] }
    },
    "needs_human": "登录墙：表单含密码框（可考虑 browser_handoff）"
  }
  ```
  - 字段标签来源顺序：`<label for>` → 包裹 `<label>` → `aria-label` → `aria-labelledby` → `placeholder` → `title` → `name`。归一化：trim、去尾 `:`/`：`。
  - 密码框值一律 `••••`（只给「已填 N 位」），与 `browser_dom html` / snapshot 的脱敏一致；`meta` 类不记录明文。
  - `invalid`/`error` 来源：`el.willValidate && !el.checkValidity()` → `el.validationMessage`；`aria-invalid="true"` 时读 `aria-describedby`/`aria-errormessage` 指向文本；表单内可见 `[role=alert]` 文本进 `errors`。
  - 能对上当前快照的字段带 `@eN`（同 `elementKey` 且唯一），否则只给 `name`/`id` + 推荐 CSS。
  - **signals 只是提示，绝不自动点击**：`loginWall` = 表单含 `input[type=password]`；`otp` = `autocomplete="one-time-code"` 或 maxlength=6 且 name/id/label 含 验证码/otp/code；`captcha` = 元素 class/id/iframe src 含 `captcha|recaptcha|hcaptcha|turnstile`；`cookieBanner` = 可见的 fixed 容器且文本含 cookie/隐私/同意，按钮候选含 接受/同意/allow/accept/只允许必要。
- `op:'fill'`：按归一化 label/name **精确优先、其次包含** 找字段，逐个复用 `steps.ts` 的 fill 实现（抽出 `fillElement(tab, objectId, text)` 供 act 与 forms 共用）：文本类走 select+insertText、checkbox/radio 接受 boolean、select 接受 option 的 label 或 value（归一化 trim/大小写不敏感）。返回 `{ ok, filled: [{ label, ok, reason? }] }`。**不提交**；提交按钮由 `browser_act` 点击，命中敏感规则照旧过确认闸门（与 `fill` 步骤同级，不新增闸门）。
- `op:'validate'`：不提交，返回 `{ ok, invalid: [{ label, message }], formErrors: [...] }`。
- `select` 步骤增强（steps.ts）：选项匹配归一化（trim/大小写不敏感）+ 失败时列出候选 `{value,label}` 提示改用 `browser_forms({op:'list'})` 看选项。
- 读取类结果在插件文本里包 `<untrusted-page-content source="forms">`。

**涉及文件**：`packages/protocol/src/index.ts`（`FormInfo/FormField/FormSignals` 类型）、`packages/daemon/src/session-ext.ts`（`proto.forms` + `INSPECT` 推荐选择器复用）、`packages/daemon/src/act/steps.ts`（`fillElement` 抽取、select 归一化）、`packages/daemon/src/main.ts`（`page.forms` 路由 + TRACED）、`packages/plugin/src/index.ts`（`browser_forms` 工具 + `fmtForms`）、`packages/cli/src/main.ts`（`forms` 命令）、`plugin/skills/ai-browser/SKILL.md`。

**验收 / 测试**（`tests/v06-forms.ts`，夹具 `/signup`：带 label/for、placeholder-only、aria-label 字段，required 邮箱、密码框、验证码框、select（选项 label≠value）、radio、checkbox「同意」，提交时必填校验失败 → `[role=alert]` + `aria-invalid`，成功才跳 `/signup-ok`；`/cookies` 夹具带 cookie 同意条）：
- `list` 能拿到字段 label/type/required/value/options；密码值显示 `••••`；`signals.loginWall/otp/cookieBanner` 命中。
- `fill` 按 label 填 邮箱/密码/城市（选项 label）/勾选同意 → 再 `validate` 通过；`browser_act` 点击提交后到 `/signup-ok`。
- 空必填提交 → `validate` 的 `invalid[].message` 非空、`errors` 含 alert 文案；`browser_assert` 配合断言。
- 无快照时 `list` 也可用（字段无 ref 但有 name）；有快照时字段带 `@eN`。
- 工具总数 28 → 30；`browser_forms` 文本含 untrusted 围栏。

**风险**：label 启发式误配（返回 `labelSource` 供排查）；大表单/大选项列表截断（字段 ≤ 100，options ≤ 40）；OOPIF 内表单不进 `list`（注明用 `browser_inspect`）。

---

### U23 · 语义定位器（role / name / label / text / placeholder / testid）

**动机**：`@eN` 绑定快照代际号，页面一重渲染就 `STALE_REF`，要么重快照、要么赌「唯一重绑」。让 step 可以直接写「按含义找元素」：定位器在动作时现算，重渲染不失效，且不带 token 的快照往返。

**协议**（`packages/protocol/src/index.ts`）：
```ts
export interface Locator {
  role?: string        // 可访问性角色（同 inject.ts 的 roleOf 语义）
  name?: string        // 可访问名：字符串=归一化空白+大小写不敏感子串；/正则/；"=精确"
  label?: string       // <label for>/包裹 label/aria-label/aria-labelledby
  text?: string        // 元素可见文本（取最内层可见命中）
  placeholder?: string
  testid?: string      // data-testid / data-test-id / data-cy / data-qa 精确
  selector?: string    // CSS 兜底
  nth?: number         // 多命中时 0-based；缺省要求唯一
}
```
- `ActStep` 的可交互单元素步骤（`click` / `dblclick` / `rightClick` / `fill` / `type` / `select` / `check` / `uncheck` / `hover` / `press`）新增 `target?: Locator`，与 `ref` 二选一（都没有或同时给 → `BAD_PARAMS`）；`ref` 变为可选。
- `StepCommon` 加 `verify_after?: StepVerify`（U30 用，见下）。
- `browser_assert` 增加 `target?: Locator`（配合 visible/checked/value/count）。
- `ErrorCodes` 新增 `AMBIGUOUS`。`StepResult` 新增 `matched?: { role, name, tag, ref? }`。

**daemon 解析**（`act/steps.ts` 新增 `resolveLocator(tab, loc, opts)`）：
- 在隔离世界（`ensureWorld`）里跑独立的 `LOCATE_FN(loc)`：与 `INJECT_FN` **共用同一份 `roleOf` / `accName` 纯函数字符串**（抽到 `model/inject.ts` 导出 `ROLE_FN_SRC`/`ACCNAME_FN_SRC`，保证定位器与快照口径一致）；只收可见元素；返回元素对象（`returnByValue:false` → `objectId`）或候选描述符列表。
- 0 命中 → 在 `min(timeout_ms ?? 1500, 剩余步超时)` 内轮询重试（等异步渲染）→ 仍无 → `NOT_FOUND`，附「同 role 的相似候选」≤5 条。
- >1 命中且无 `nth` → `AMBIGUOUS`，`data.candidates` 给 ≤5 条 `{ role, name, tag, ref?, rect }`，**不执行动作**；提示可加 `nth`、更精确 `name` 或先 snapshot 用 ref。
- 命中后把 `objectId` 喂给现有动作实现：把 `scrollIntoViewAndRect` / `hitTest` / fill / select / check 等从「按 entry 取 objectId」泛化成「直接收 objectId」；`resolveRef` 路径与 `target` 路径共用后半段。点击仍走 `hitTest` 遮挡诊断与重试一次。
- **不写 expando、不改成代际号、不产生新 `@eN`**。`confirmHints`（敏感点击确认）对 `target` 步骤先解析出元素再取 name/href/是否在密码表单下，闸门不放松。
- OOPIF：在跨域 frame 上用 Playwright 的 `frame.getByRole / getByLabel / getByText / getByPlaceholder / getByTestId`（`.count()` 判唯一）；`nth` 选第 N 个；主 frame + 同进程 iframe 走隔离世界匹配。
- `drag` / `scroll` / `scrollTo` / `upload` 本轮仍只收 `ref`（在计划里注明，后续再扩）。

**涉及文件**：`protocol/src/index.ts`、`daemon/src/model/inject.ts`（导出 role/accName 源码片段）、`daemon/src/act/steps.ts`（`resolveLocator` + 泛化）、`daemon/src/session.ts`（`confirmHints`/`performStep` 调用、`StepResult.matched`）、`daemon/src/session-ext.ts`（`proto.assert` 的 target）、`plugin/src/index.ts`（`browser_act` 描述、`fmtAct` 打印 `matched` 与 AMBIGUOUS 提示）、`cli`。

**验收 / 测试**（`tests/v06-locator.ts`，夹具 `/rerender`：按钮「重新渲染」替换整个表单 DOM 后旧 `@eN` 全部失效，但同名按钮仍在；另有两个同名「删除」按钮与一个 aria-label 无文本图标按钮）：
- 无快照直接 `click target:{role:'button',name:'重新渲染'}` 成功（定位器不依赖快照）。
- 先在旧快照上点「重新渲染」→ 旧 ref 报 `STALE_REF`；同一份 steps 用 `target` 定位同一个按钮 → 成功，且快照 sid/gen 未被改写（对比前后 `snapshot`）。
- `fill target:{label:'邮箱'}`、`select target:{label:'城市'}`、`check target:{role:'checkbox',name:'同意'}`、`click target:{text:'了解更多'}`、`click target:{testid:'save-btn'}`、`click target:{placeholder:'搜索'}`。
- 两个「删除」不给 `nth` → `AMBIGUOUS` 且带 2 个候选、页面未变；`nth:1` 命中第二个。
- 无匹配 → `NOT_FOUND`（带相似候选）；异步出现（`/async-btn` 900ms）→ 轮询后命中。
- `browser_assert({ target:{role:'button',name:'保存'}, visible:true })` 真/假两种。
- `matched` 字段带 role/name/ref（能与当前快照对上时）。

**风险**：`roleOf`/`accName` 两处漂移 → 直接复用同一字符串；`text` 子串在长文档里多命中 → 只取最内层且要求唯一；`selector` 与 `target` 同时给时报错而不是默默选其一。

---

### U26 · 语义数据抽取 + 导出（新工具 `browser_extract`）

**动机**：研究/比价/归档类任务要的是结构化数据不是正文。把 JSON-LD、OG/meta、feed 链接、表格、按字段 schema 抽出来的值一次拿全，还能直接落盘 CSV/JSON 交差。

**RPC**：`page.extract`（`session-ext.ts` 新增 `proto.extract`）→ 工具 `browser_extract`。

```
browser_extract({
  op: 'jsonld' | 'meta' | 'feeds' | 'tables' | 'table' | 'fields',
  index?: number,          // table 用，默认 0
  fields?: { [name: string]: { selector: string, attr?: 'text' | 'href' | 'src' | '<任意属性名>', regex?: '/…/', all?: boolean } },
  within?: string,         // CSS 或 @eN：限定子树
  save?: boolean | string, // true → <data>/exports/<op>-<ts>.<ext>；字符串 → 文件名（去路径分隔符）
  format?: 'json' | 'csv', // 表格类默认 json；csv 仅 table/fields
  tab?: string
})
```

- `jsonld`：收集所有 `<script type="application/ld+json">`，`JSON.parse` 容错（坏块计数 `invalid`），展开 `@graph`，输出顶层条目数组。
- `meta`：`{ title, description, canonical, lang, viewport, og:{…}, twitter:{…}, alternates: [{rel,hreflang,href}], icons: [...] }`。
- `feeds`：`<link rel="alternate" type="application/rss+xml|atom+xml|json">` → `[{ href, type, title }]`。
- `tables`：复用 `EXTRACT_TABLES_FN` → 概览 `[{ index, caption?, headers, rows, cols }]`（不返回全量单元格）。
- `table{index}`：返回该表格全量 `rows`（首行 headers 单独给），带 `format:'csv'` / `save` 落盘。
- `fields`：对每个字段在 `within` 范围内 `querySelectorAll(selector)`，取 `text`（归一化空白）或属性；`regex` 用捕获组 1（无捕获组用整个匹配）；`all:true` → 数组；多字段按最长匹配数对齐成 `rows: [{…}]`（`multiple: false` 时取第一条）。**不执行页面脚本、不 eval 用户给的 JS**。
- 所有返回文本（含落盘前）截断规则：单值 ≤ 2KB，总量 ≤ 16KB（超了 `truncated:true`）；落盘文件 ≤ 2MB。
- 安全：只能写 `<data>/exports/`（`ensureDir`，文件名净化 `[^\w.\-]` → `_`）；结果文本在插件输出包 `<untrusted-page-content source="extract">`；落盘路径在文本里单独给。
- `browser_read` 不动（表格速览仍用它）；`browser_extract` 是结构化版。

**涉及文件**：`protocol`（`ExtractParams`）、`session-ext.ts`（`proto.extract` + 落盘 helper）、`read/extract.ts`（`EXTRACT_JSONLD_FN`/`EXTRACT_META_FN` 等注入函数）、`main.ts`（`page.extract` 路由 + TRACED）、`plugin/src/index.ts`（`browser_extract`）、`cli`（`extract` 命令）。

**验收 / 测试**（`tests/v06-extract.ts`，夹具 `/product`：JSON-LD Product（name/offers.price/aggregateRating）+ 一条坏 JSON-LD、OG/Twitter meta、RSS link、3×3 表格、两个商品卡片 `.card`（title/price/a.href））：
- `jsonld` 拿到 Product 的 name/price/rating，`invalid:1`。
- `meta` 的 og:title/og:image/canonical/lang 正确；`feeds` 有 1 条。
- `tables` 概览 1 张 3 行 3 列；`table{index:0}` 的 headers/rows 正确；`table + format:'csv' + save:true` 落盘文件存在且首行是表头。
- `fields` 两个卡片 → 2 行 `{title, price, href}`（href 来自 `a` 的 `attr:'href'`）；`regex` 抽价格数字 `¥12.50 → 12.50`。
- `save:true`（json）写 `<data>/exports/`，`bytes`/`path` 返回正确，文件名经过净化。
- 插件输出含 `<untrusted-page-content source="extract">`；工具总数 30。

**风险**：坏 JSON-LD / 嵌套 `@graph` 的容错；表格含合并单元格/嵌套表 → 只抽直接行，注明限制；`fields` 的选择器语法错误给 `BAD_PARAMS` 指出字段名。

---

### U30 · 验证闭环 + 失败证据包

**动机**：文章的结论——「让 AI 拥有验证自己工作成果的能力」，以及「点了保存 ≠ 保存成功」。现有 `browser_assert` 只能看 DOM 文本/选择器，看不到 console 错误/失败请求，也不会在失败时把现场证据留下。`browser_act` 也没有「做完这一步顺便验证」。

**1) `browser_assert` 新条件**（`proto.assert` 扩展）：
- `no_console_errors?: boolean` —— 自最近一次主 frame 导航以来 `consoleEntries` 中 `level==='error'||'exception'` 的条数须为 0；`actual` 给前 3 条 `{level,text,loc}`。
- `no_failed_requests?: boolean` —— 自最近一次导航以来 `tab.net` 里 `failed`（网络错误）或 `status>=400` 的请求须为 0；`actual` 给前 5 条 `{status??error, method, url}`。
- 配合 U23：`target` 参与 visible/checked/value/count。
- 仍返回 `{ ok, checks[], message }`，不抛错。

**2) journal 导航标记**（`journal.ts`）：
- `Page.frameNavigated`（主 frame）/ `navigatedWithinDocument` 时记 `navMark = { ts, consoleSeq: cursor, netSeq }`。
- 新增 `consoleSinceNav(levels?)` / `netFailedSinceNav()` 供 U30 与 U28 面板共用（U28 的 `diag` 也靠它）。

**3) 失败证据包**（`session-ext.ts` 的 `proto.assert` 在 `ok:false` 时自动生成）：
- 截图：`<data>/shots/evidence-<ts>.png`（viewport，失败不致命）。
- 报告：`<data>/reports/<ts>-fail.md` + `.json`，内容：
  - `url/title/tab/sessionId/ts`、`checks`（含 expected/actual）、`message`；
  - 自上次导航以来的 console errors（≤20 条，text+loc+stack 前 2 行）；
  - 失败请求（≤20 条）；
  - 最近 10 条 action/human journal 摘要 + 当前 `sid`/`status`；
  - `screenshot` 路径。
  - `.md` 是给编码 Agent 直接读的紧凑版（≤4KB）。
- 返回 `report: { path, md, screenshot }`；插件输出追加一行「证据已保存：<md>（截图 …）」。`include_report:false` 可关。
- 轮转：`<data>/reports/` 只留最近 50 份（按 mtime 删旧）。

**4) `browser_act` 步骤的 `verify_after`**（`StepCommon` 新增，`session.ts` 的 `act` 循环）：
```ts
export interface StepVerify {
  url?: string; text?: string; selector?: string; visible?: boolean; checked?: boolean; value?: string
  count?: number; target?: Locator
  no_console_errors?: boolean; no_failed_requests?: boolean
  timeout_ms?: number   // 默认 5000；在超时内轮询直到全部满足
}
```
- 执行顺序：`performStep` → `wait_for` → `verify_after`（与 assert 共用同一套 `runChecks(tab, checks, opts)` 核心，`wait_for` 的语义仍是「超时只警告」，`verify_after` 是「必须满足」）。
- 不满足 → 该步 `ok:false`，`code:'ASSERT_FAILED'`，`verify: { ok:false, checks[], message }`；总 `ok=false` 并中止后续（与普通失败一致）；`optional:true` 仍按 optional 语义跳过。失败同时生成证据包（复用上面同一个函数），`StepResult` 上附 `report` 路径。
- `ErrorCodes` 新增 `ASSERT_FAILED`；`fmtAct` 打印「第 N 步 verify_after 未通过：…」。

**涉及文件**：`protocol/src/index.ts`（`StepVerify`、`StepCommon.verify_after`、`StepResult.verify/report`、`ErrorCodes.ASSERT_FAILED`）、`journal.ts`（`navMark` + 辅助）、`session-ext.ts`（assert 扩展 + `runChecks` 抽公共 + 证据包生成 + 轮转）、`session.ts`（act 循环 verify_after）、`main.ts`（page.assert 传新参数）、`plugin/src/index.ts`（browser_assert 参数/描述、fmtAct）、`cli`、`trace` 脱敏（report 路径即可，不含 body）。

**验收 / 测试**（`tests/v06-verify.ts`，夹具 `/verify`：按钮 `#err` 触发 `console.error('boom')`；`#bad` 请求 `/api/500`（返回 500）；`#save` 请求 `/api/save` 后把「已保存」加进列表并且无报错；页面初始干净）：
- 导航后干净：`no_console_errors:true` ✓、`no_failed_requests:true` ✓。
- 点 `#err` 后：`no_console_errors:true` ✗，`actual` 含 `boom`；结果带 `report`，md/json/截图三个文件都在磁盘上且 md 含 `boom` 与 checks。
- 点 `#bad` 后：`no_failed_requests:true` ✗，`actual` 含 `/api/500 500`。
- `verify_after`：`click #save` + `verify_after:{text:'已保存', no_failed_requests:true}` → ok；`verify_after:{text:'不存在的文案'}` → 步 `ok:false`、`code:'ASSERT_FAILED'`、`verify.checks` 有失败项、总 `ok:false`；`optional:true` + 失败的 verify_after → 继续后续步；`timeout_ms` 生效（异步 400ms 后出现的文案可通过）。
- 导航重置口径：在出错的页面 `browser_open` 另一个干净页 → `no_console_errors:true` ✓（sinceNav 生效）。
- `include_report:false` 不写盘；报告轮转保留 ≤50 份。

**风险**：SPA 软导航的 `navigatedWithinDocument` 是否可靠（没有就退回「上一次主 frame 导航」并在文档说明）；console 错误可能被页面自己捕获后转成 log（只统计 error/exception 级别）；`/api/500` 的 `status>=400` 定义要排除被 `browser_net mock` 伪造的也算（注明：mock 的 4xx 也计为失败请求）。

---

### U28 · 面板 DevTools-lite 2.0（含 U15 元素拾取器）

**动机**：v0.5 的 console / net / storage 数据都在 daemon 里，但侧栏只看得到画面。顺手把遗留的 U15 拾取器做了：人在面板里点一下就能拿到 `@eN` / 选择器复制给 AI。

**A. daemon：`panel.state.diag`**（`session-ext.ts` 的 `proto.panelState`）：
```json
"diag": {
  "consoleErrors": 2, "consoleWarnings": 1, "exceptions": 1,
  "failedRequests": 1, "inflightRequests": 0,
  "recentConsole": [{ "level": "error", "text": "boom", "loc": "app.js:12", "ts": 0 }]
}
```
- 基于 `journal.consoleSinceNav` / `netFailedSinceNav`（与 U30 共用）+ `tab.net` inflight 计数；`recentConsole` 最多 5 条（错误/警告，text 截 200）。

**B. daemon：`page.pickAt`（U15 后端）**：
- `page.pickAt(sessionId, { x, y, tab? })` → 在隔离世界 `document.elementFromPoint(x,y)`（x/y 是页面视口 CSS 像素，面板按 `panel.state.viewport` 映射，复用 `/ai-browser/input` 同一公式）：
  - 命中元素若带当前快照 expando（`__aib` + `__aibg === snapshot.gen`）→ 反查 `tab.snapshot.refs` 得 `ref`；
  - 返回 `{ found, ref?, selector, role, name, tag, text?, rect }`；无快照/代际不匹配就给 `selector` 不报错；越界 → `{ found:false }`。
  - `selector` 复用 `inspect` 的 `recommendSelector` 逻辑（抽公共）。
- HTTP 复用 `POST /ai-browser/cmd` 新 action `'pick'`（`plugin/src/index.ts` 的 cmd switch 加 case，转发 `page.pickAt`）。

**C. client（`packages/plugin/client/client.js`）**：
- 顶栏/导航条加「拾取元素」按钮（`aria-label="拾取元素"`）；进入拾取模式后 stage 十字光标 + 角标「拾取模式（Esc 退出）」，点击画面**不转发**给页面而是 `cmd('pick', { x, y, tab })`；返回后 toast 显示 `@eN button "保存" · css=#save`，点 toast/复制按钮 `navigator.clipboard.writeText`；Esc 或再点按钮退出。正常点击转发不受影响。
- 诊断徽标：地址栏下方一行（或 head 里）：`JS 错误 2 · 请求失败 1`（0 时不显示），点击展开小浮层列 `recentConsole`；数据来自 `/panel` 的 `panel.state.diag`。
- 时间线抽屉：kind 过滤 chips（全部/动作/控制台/网络/人类）+ 搜索框（本地过滤现有 timeline 条目）；保留现有「最近 30 条」。
- 样式合并进同一次注入的 `<style id="aib-panel-css">`（浅色适配、hover/focus、aria-label 全套）。

**涉及文件**：`session-ext.ts`（panelState.diag、proto.pickAt、抽 recommendSelector 公共）、`main.ts`（`page.pickAt` 路由）、`plugin/src/index.ts`（cmd `pick`）、`plugin/client/client.js`、`tests/panel-smoke.ts`、`tests/client-smoke.ts`。

**验收 / 测试**：
- `panel-smoke`：夹具 `/s1` 打开后拿快照，对按钮中心坐标 `POST /cmd {action:'pick', x, y}` → `ref` 等于快照里对应按钮、`selector` 非空、`role/name` 正确；无快照时 `pick` 返回 `selector` 而无 error；越界坐标 → `found:false`；`panel.state.diag` 在 `/console` 夹具上 `consoleErrors ≥ 1`；对返回 500 的夹具 `failedRequests ≥ 1`；大小写/未知 action 仍返回明确错误码。
- `client-smoke`：不抛错；源码含拾取处理（`'pick'`）、`aib-pick` 类名 / 拾取徽标存在；时间线过滤函数存在。

**风险**：stage 的 letterbox 偏移与缩放映射必须与输入转发同一套（抽 `stageToPage` 纯函数复用）；拾取模式不能吞掉正常 pointer 转发（只在 pickMode 时拦截）；`elementFromPoint` 命中遮挡层时按实际视觉命中返回，不穿透。

---

## 2. 工程化（随 U19/U23/U26/U30/U28 一起）

- **协议**：`Locator`、`StepVerify`、`FormField/FormInfo/FormSignals`、`ExtractParams` 类型；`ErrorCodes` 加 `AMBIGUOUS`、`ASSERT_FAILED`；`ActStep` 加 `target?` / `verify_after?`；`StepResult` 加 `matched?` / `verify?` / `report?`。
- **路由**（`main.ts`）：`page.forms`、`page.extract`、`page.pickAt`；`page.assert` 新增参数透传；`TRACED_METHODS` 加 `page.forms`、`page.extract`（`page.assert` 已有）。
- **插件**（`plugin/src/index.ts`）：工具 28 → **30**（`browser_forms`、`browser_extract`）；`browser_act` / `browser_assert` 描述更新（target、verify_after、no_console_errors、no_failed_requests）；`PROMPT_SECTION` 加两句（表单先 `browser_forms`、验证用 `verify_after`/断言失败看证据包、`target` 定位器抗重渲染）；`fmtAct` 打印 `matched` / `verify` / `report` / `AMBIGUOUS` 提示；tool-count 断言 28 → 30（`plugin-smoke`、`lib-smoke`（bun + node24）、`dsh-e2e`、`v05-obs`、`v05-act`、`v05-media`）。
- **CLI**（`packages/cli/src/main.ts`）：`forms`、`extract`、`pick x y`；`act` 接受 JSON 里的 `target`/`verify_after`（本来就是 steps JSON，无需改）；`assert` 加 `--no-console-errors`、`--no-failed-requests`。
- **文档**：README §17 工具表 28 → 30 + 新工具行 + §18 新 RPC + 错误码表加 `AMBIGUOUS`/`ASSERT_FAILED`；`skills/ai-browser/SKILL.md` 新增 4 节（表单语义层 / 语义定位器 / 结构化抽取 / 验证闭环与证据包）+「基本流程」提一句；完事写 `docs/status-v0.6.md`。
- **测试**：新增 4 套并接入 `bun run test`（18 → 22 套）：
  - `tests/v06-forms.ts` ~25 项、`tests/v06-locator.ts` ~22 项、`tests/v06-extract.ts` ~18 项、`tests/v06-verify.ts` ~25 项；`panel-smoke` +~8、`client-smoke` +~3 → 合计新增 ~100 项（总数约 **530 项**）；`dsh-e2e` 保持 31 项（工具数断言改 30）。
  - `package.json` 脚本：`test:v06forms` / `test:v06locator` / `test:v06extract` / `test:v06verify`。
- **夹具**（`tests/fixtures/server.ts`）：新增 `/signup`、`/cookies`、`/rerender`、`/product`、`/verify`、`/api/500`、`/api/save`。
- **收尾**：`bun run typecheck` 0 error；`bun run test` 全绿；`bun run build:plugin`（`lib/index.js` + `daemon/daemon.js`）；`bun run test:e2e` 31 项绿。
- **版本号**：`packages/*/package.json` 目前都是 0.4.0（v0.5 未 bump）——本次是否统一 bump 到 0.6.0 见「待确认 6」。

## 3. 建议排期与交付顺序

1. **U19 表单语义层**（最独立、风险低；`features`：`browser_forms` + select 归一化 + fillElement 抽取）。
2. **U23 语义定位器**（改动作层核心：`resolveLocator` + objectId 泛化；U19 的 fill 可复用抽出后的 fillElement；也让 `browser_assert` 的 target 就位）。
3. **U26 语义数据抽取**（纯读 + 落盘，独立不碰 act）。
4. **U30 验证闭环**（依赖 U23 的 target（可选）与 v0.5 console/net；`runChecks` 与证据包；`verify_after` 进 act 循环）。
5. **U28 面板**（前端为主，依赖 U30 的 `consoleSinceNav`/`netFailedSinceNav` 口径；拾取器后端 `pickAt` + client UI）。

预计改动面：U19 ~450 行、U23 ~450 行、U26 ~350 行、U30 ~450 行、U28 ~400 行（含测试与夹具）。

## 4. 备选 backlog（本轮不做）

- Flow 录制/回放（U17）、`browser_each` 列表迭代（U18）、视觉回归 + trace 截图（U20）、设备预设 + geolocation/permissions（U21）、`browser_cdp` 逃生口（U22）、MCP 兼容层（U31）、登录态复用（U32）、多 Space 面板（U33）。
- OOPIF 的 AX 树 / `browser_dom` 跨域支持；AX 子 frame；IndexedDB / Cache Storage；HAR 导出；select 按 index 选中；`drag` 支持 `target`；`scrollTo`/`upload` 支持 `target`。
- 站点备忘录、无障碍/SEO 审计、Eval 基准套件（U29）。

## 5. 需要确认的点

1. **U19 signals 只提示不自动点**（cookie 同意条给按钮候选；AI 自己决定点哪个）——可以吗？
2. **U19 是否包含 `op:'fill'`**（按 label 批量填，复用 fill 实现），还是只做 `list`/`validate` 让 AI 继续用 `browser_act` 的 fill？（建议包含，省 token 也少错位）
3. **U23 新增 `AMBIGUOUS` 错误码**、默认 `name` 为「归一化空白 + 大小写不敏感子串」——OK？
4. **U26 独立成 `browser_extract` 工具**（而不是并进 `browser_read`）——数量 28 → 30，OK？
5. **U30 证据包默认每次断言失败都写盘**（`<data>/reports/` + 截图，保留最近 50 份）——是否默认开？`include_report:false` 可关。
6. **U28 拾取器交互**：按钮进入拾取模式 + Esc 退出（+ 可选 Alt+点击快捷）——OK？
7. **U28 的 diag 口径**「自最近一次导航以来」是否合适（SPA 软导航纳入统计）？
8. 本次是否顺带把所有 `packages/*/package.json` 的版本号统一 bump 到 **0.6.0**（现状是 0.4.0）？
