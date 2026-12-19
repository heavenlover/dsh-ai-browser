# v0.9 完成记录（运行时数据搬离代码仓库 → `~/.dsh/ai-browser/`）

> 需求：把「有关的东西」（运行时数据/内核/依赖）从代码仓库 `C:/Users/heaven/development/html/ai-browser` 搬到 DSH 的 `~/.dsh` 目录，不要放回原文件夹。

## 搬迁后的布局

```
~/.dsh/ai-browser/            ← 运行时根（DSH cordis.patch.yml 里 ai-browser 的 root）
├─ browsers/                  ← 内核：chromium-1259（完整）+ chromium_headless_shell-1259；.links 改指新 node_modules
├─ node_modules/              ← 依赖：playwright-core / ws / typescript / @types…（bun 布局 .bun + symlinks）
│   ├─ dsh-ai-browser         → junction → <repo>/packages/plugin
│   └─ @dsh-ai-browser/client → junction → <repo>/packages/client
├─ .data/                     ← 数据（原 <repo>/.data）：sessions 321 / shots 189 / traces 738 / downloads 55 / exports / reports / tmp
└─ tools/                     ← 原 <repo>/.tools 内容：bun.exe/node.exe 副本、bun-cache、probe-spa.ts

<repo>/（只留 git 跟踪的源码）
├─ packages/ tests/ docs/ package.json bun.lock tsconfig.json …（代码）
├─ .browsers    → junction → ~/.dsh/ai-browser/browsers
└─ node_modules → junction → ~/.dsh/ai-browser/node_modules
```

## 具体做了

1. **删掉 `~/.dsh/ai-browser/{browsers,node_modules}` 旧 junction**（原指向仓库），把仓库里的真实 `.browsers`（975M）和 `node_modules`（97M）`mv` 进 `~/.dsh/ai-browser/`。
2. **重建 node_modules 内链接**：`playwright-core` / `ws` → `~/.dsh/ai-browser/node_modules/.bun/…`；`dsh-ai-browser` / `@dsh-ai-browser/client` → `<repo>/packages/{plugin,client}`。
3. **`.data` 并入 `~/.dsh/ai-browser/.data/`**（sessions/shots/traces/downloads/exports/reports 全部搬了；`tmp/` 里 348 个陈旧 kernel-* 临时 profile 清掉）。数据目录口径 = `paths().data = <root>/.data`。
4. **`.links`**（`~/.dsh/ai-browser/browsers/.links/…`）内容改成指向 `~/.dsh/ai-browser/node_modules/playwright-core`。
5. **`.tools`**：`git worktree remove --force .tools/base` + 手动清残留（v0.3 基线 worktree，带一份独立 .browsers/.data/node_modules）；`bun`/`bun-cache`/`probe-spa.ts` 挪到 `~/.dsh/ai-browser/tools/`。`git worktree list` 现在只剩主仓库。
6. **cordis.patch.yml**（`~/.dsh/profiles/desktop/cordis.patch.yml`）的 `ai-browser.config.root` 从 `<repo>` 改为 `C:/Users/heaven/.dsh/ai-browser`；备份 `cordis.patch.yml.bak-before-move-to-dsh`。
7. **profile 插件副本重装**：`rm -rf node_modules/dsh-ai-browser` + DSH 自带 pnpm `install --prefer-offline --force` → 从 0.1.0 旧副本升到 0.4.0（SKILL.md 16354 字节，硬链接回源码）。
8. **修 junction**：`<repo>/.browsers` 与 `<repo>/node_modules` 建 junction 指向 `~/.dsh/ai-browser/` 对应目录（工作区 `bun run test`/`tsc` 照常可用）。
9. README §8 增「运行时数据目录（v0.9 搬离代码仓库）」小节；§4.4 的 `.data` 说明改为 `<root>/.data`（本机 root=`~/.dsh/ai-browser`）。

## 事故与恢复（重要）

- **`git worktree remove .tools/base` 把共享 inode 的内核与 node_modules 文件一起删了**（`.tools/base/.browsers` 与 `.browsers` 是同 inode 硬链接；worktree remove 删文件 → inode 归零 → `~/.dsh/ai-browser/browsers`、`node_modules` 也变空）。
  - 恢复：`bun install` 重装依赖（loader 经 junction 写回 `~/.dsh/ai-browser/node_modules`）；用 `curl` 下载重建内核 —— `chrome-headless-shell-win64.zip`（126MB）解到 `browsers/chromium_headless_shell-1259/`，`chrome-win64.zip`（…329MB→完整）解到 `browsers/chromium-1259/`；`.links` 重写。
  - 下载遇到本机 `%TEMP%` ACL：`mkdtemp 'C:\Users\heaven\AppData\Local\Temp\playwright-download-XXXXXX' EPERM` → 用 curl 直下 + unzip 绕过。
- **`packages/protocol` 一度被删**（刚才那次 worktree remove 的连带）→ `git checkout HEAD -- packages/protocol` 恢复，git status 干净。
- **完整 chromium 在 `~/.dsh/ai-browser` 下撞 `ProcessSingleton / 拒绝访问`**（已知 Windows ACL 问题，README 第 246 行；DSH 运行默认 `headless:true` → 走 headless-shell，无影响）。headless-shell 模式 daemon 启动 OK（`kernel=headless-shell 160.0.8195.19`）。

## 验证

- `AIB_ROOT=~/.dsh/ai-browser AIB_KERNEL_PREF=headless node ~/.dsh/profiles/desktop/node_modules/dsh-ai-browser/daemon/daemon.js` → `ready pid… kernel=headless-shell`（内核路径在 `~/.dsh/ai-browser/browsers/...`）。
- 端到端：加载 profile 的 `lib/index.js`（32 工具）+ root=新路径 → `browser_open` 夹具页 + `browser_snapshot` 含「点我」 ✓。
- 工作区 `tsc --noEmit` 0 error；`bun run tests/smoke.ts` 15/15。
- `git worktree list` 只剩主仓库；git status 干净（仅 README 改动待提交）。

## 注意 / 遗留

- 测试仍把隔离数据写到 `<repo>/.data`（会自建，跑完可删）——这是测试隔离设计，不是真正的数据。
- 完整 chromium 的有头模式在 `~/.dsh/ai-browser` 下受 ProcessSingleton ACL 限制（原状也有，README 记载）。
- 内核下载用了手动 curl+unzip（playwright 的 install 被 %TEMP% ACL 挡住）——以后重装内核要么设可写 TEMP，要么同法。
- `~/.dsh/ai-browser/tools/probe-spa.ts` 里 `ROOT=join(import.meta.dir,'..')` 仍指 `~/.dsh/ai-browser`，其 `tests/fixtures/server.ts` 引用不再成立（旧临时脚本，可不理）。
