/**
 * KernelAdapter：进程生命周期 + CDP 通道。唯一依赖 playwright-core 的地方。
 *
 * 启动参数自己组装，不依赖 Playwright 的默认参数集：
 *   - 自己传 --remote-debugging-pipe（Playwright 的 launchServer 选项）；
 *   - 桌面默认有头（用户可见、可接管），headless-shell 只能无头。
 * 页面模型与动作全部走原始 CDP（见 ../model、../act），Playwright 不进入热路径。
 */
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BrowserError, ErrorCodes } from '@dsh-ai-browser/protocol'
import { paths, ensureDir } from '../util/paths.ts'
import { resolveKernel, type KernelResolution } from './locate.ts'

const require = createRequire(import.meta.url)
type PwModule = typeof import('playwright-core')
type PwBrowser = import('playwright-core').Browser
type PwContext = import('playwright-core').BrowserContext
type PwPage = import('playwright-core').Page
type PwCdp = import('playwright-core').CDPSession

let pw: PwModule | undefined
/**
 * 加载 playwright-core：daemon 可能是打包进 DSH 插件里的 bundle（其 node_modules 里没有 playwright-core），
 * 所以按候选路径依次尝试：模块解析 → $AIB_PLAYWRIGHT_DIR → <项目根>/node_modules → <AIB_HOME>/node_modules。
 */
function playwright(): PwModule {
  if (pw) return pw
  const candidates: string[] = []
  const add = (dir?: string) => { if (dir) candidates.push(join(dir, 'node_modules', 'playwright-core')) }
  add(process.env.AIB_PLAYWRIGHT_DIR)
  add(paths().root)
  add(process.env.AIB_HOME || paths().data)
  add(join(paths().root, 'packages', 'daemon'))
  for (const c of candidates) {
    try {
      if (existsSync(c)) { pw = require(c) as PwModule; return pw }
    } catch { /* try next */ }
  }
  try { pw = require('playwright-core') as PwModule; return pw } catch (e: any) {
    throw new BrowserError(ErrorCodes.KERNEL_MISSING, `找不到 playwright-core：${e?.message ?? e}。请设置 AIB_PLAYWRIGHT_DIR 指向含 node_modules/playwright-core 的目录`)
  }
}

export interface KernelLaunchOptions {
  headless: boolean
  /** 视口大小。页面模型需要几何信息，headless 下必须给一个确定的视口。 */
  viewport?: { width: number; height: number }
  extraArgs?: string[]
}

export interface KernelInfo {
  version: string
  executablePath: string
  kind: KernelResolution['kind']
  flavor: KernelResolution['flavor']
  headless: boolean
  wsEndpoint: string
}

/**
 * 只包含我们需要的开关 + 保证 CDP 能力完整的参数。不用 --disable-gpu 等会影响渲染一致性的参数。
 * 不使用任何依赖外部环境的默认值（例如系统 Chrome/Edge）。
 */
const CHROMIUM_ARGS = [
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-background-networking',
  '--disable-sync',
  '--disable-component-update',
  '--disable-domain-reliability',
  '--disable-breakpad',
  '--mute-audio',
  '--disable-features=Translate,MediaRouter,OptimizationHints',
  '--window-size=1280,880',
]

export class Kernel {
  readonly resolution: KernelResolution
  private opts: KernelLaunchOptions
  private server?: any
  browser?: PwBrowser
  info?: KernelInfo
  private starting?: Promise<void>
  /** 项目内临时目录（绕开 %TEMP% 权限问题）：user-data-dir 与 Playwright 的 TMPDIR 都指向它。 */
  private tempDir?: string
  private savedEnv?: { tmp?: string; temp?: string; tmpdir?: string }
  /** 内核代际号：每次（重新）启动 +1；会话层据此判断 Context 是否已失效。 */
  generation = 0
  /** 内核意外断开（进程被杀等）时回调（SessionManager 用来清掉失效会话并通知）。 */
  onDisconnected?: () => void

  constructor(opts: KernelLaunchOptions) {
    this.opts = opts
    this.resolution = resolveKernel()
  }

  private buildArgs(): string[] {
    const vp = this.opts.viewport ?? { width: 1280, height: 800 }
    return [
      ...CHROMIUM_ARGS,
      `--window-size=${vp.width},${vp.height + 80}`,
      '--disable-popup-blocking',
      ...(this.opts.extraArgs ?? []),
    ]
  }

  async ensure(): Promise<void> {
    if (this.browser?.isConnected?.()) return
    if (this.starting) return this.starting
    this.starting = this.doStart()
    try {
      await this.starting
    } finally {
      this.starting = undefined
    }
  }

  private async doStart(): Promise<void> {
    const headless = this.resolution.flavor === 'headless-shell' ? true : this.opts.headless
    // Playwright 在 os.tmpdir() 下建临时 profile；某些机器 %TEMP% 权限受限 → 一律改到项目内 .data/tmp。
    const tmpRoot = ensureDir(join(paths().data, 'tmp'))
    this.tempDir = mkdtempSync(join(tmpRoot, 'kernel-'))
    this.savedEnv = { tmp: process.env.TMP, temp: process.env.TEMP, tmpdir: process.env.TMPDIR }
    process.env.TMP = this.tempDir
    process.env.TEMP = this.tempDir
    process.env.TMPDIR = this.tempDir
    const userDataDir = join(this.tempDir, 'profile')
    const { chromium } = playwright()
    const server = await (chromium as any).launchServer({
      executablePath: this.resolution.executablePath,
      headless,
      args: this.buildArgs(),
      // 让 Playwright 用 pipe 或端口自行处理 CDP；我们只拿 wsEndpoint 连线。
      handleSIGINT: false,
      handleSIGTERM: false,
      handleSIGHUP: false,
    })
    this.server = server
    const browser = await chromium.connect(server.wsEndpoint())
    this.browser = browser
    this.generation++
    // 浏览器进程意外退出（被杀/崩溃）：清掉 this.browser 以便下次 ensure() 自动重启，并通知会话层清理失效 Context
    const myGen = this.generation
    browser.on('disconnected', () => {
      if (this.generation !== myGen) return
      this.browser = undefined
      this.server = undefined
      try { this.onDisconnected?.() } catch { /* ignore */ }
    })
    this.info = {
      version: browser.version(),
      executablePath: this.resolution.executablePath,
      kind: this.resolution.kind,
      flavor: this.resolution.flavor,
      headless,
      wsEndpoint: server.wsEndpoint(),
    }
  }

  /** 新建一个隔离的 BrowserContext。每个 DSH 会话一个。 */
  async newContext(): Promise<PwContext> {
    await this.ensure()
    const vp = this.opts.viewport ?? { width: 1280, height: 800 }
    const context = await this.browser!.newContext({
      viewport: vp,
      locale: 'zh-CN',
      timezoneId: 'Asia/Shanghai',
      acceptDownloads: true,
    })
    return context
  }

  async newPage(context: PwContext): Promise<PwPage> {
    const page = await context.newPage()
    return page
  }

  /** 当前连接是否存活（浏览器进程还在）。 */
  isAlive(): boolean {
    return !!this.browser?.isConnected?.()
  }

  /** 原始 CDP 会话（页面级）。 */
  async cdp(page: PwPage): Promise<PwCdp> {
    return page.context().newCDPSession(page)
  }

  async close(): Promise<void> {
    try {
      await this.browser?.close()
    } catch {
      /* ignore */
    }
    try {
      await this.server?.close?.()
    } catch {
      /* ignore */
    }
    this.browser = undefined
    this.server = undefined
    if (this.savedEnv) {
      if (this.savedEnv.tmp === undefined) delete process.env.TMP; else process.env.TMP = this.savedEnv.tmp
      if (this.savedEnv.temp === undefined) delete process.env.TEMP; else process.env.TEMP = this.savedEnv.temp
      if (this.savedEnv.tmpdir === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = this.savedEnv.tmpdir
      this.savedEnv = undefined
    }
    if (this.tempDir) {
      try { rmSync(this.tempDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }) } catch { /* ignore */ }
      this.tempDir = undefined
    }
  }
}

export function writeKernelInfo(info: KernelInfo): void {
  const p = paths()
  mkdirSync(p.data, { recursive: true })
  writeFileSync(join(p.data, 'kernel.json'), JSON.stringify(info, null, 2))
}

export function readKernelInfo(): KernelInfo | undefined {
  const f = join(paths().data, 'kernel.json')
  if (!existsSync(f)) return undefined
  try {
    return JSON.parse(readFileSync(f, 'utf8')) as KernelInfo
  } catch {
    return undefined
  }
}

export { BrowserError, ErrorCodes }
export type { KernelResolution, PwBrowser, PwContext, PwPage, PwCdp }
