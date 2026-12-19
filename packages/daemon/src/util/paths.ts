import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * 项目根定位（对源码目录与打包后的 bundle 都成立）：
 *   1. AIB_ROOT 环境变量（最高优先级）
 *   2. 从当前文件所在目录向上找：包含 .browsers 目录，或 package.json 的 name 为 dsh-ai-browser-workspace
 *   3. 兜底：当前文件向上 4 层
 * 数据目录与内核目录都从项目根派生，也可用 AIB_HOME / AIB_BROWSERS_PATH 单独覆盖。
 */
function findRoot(): string | undefined {
  if (process.env.AIB_ROOT) return resolve(process.env.AIB_ROOT)
  let dir = dirname(fileURLToPath(import.meta.url))
  for (let i = 0; i < 8; i++) {
    try {
      if (existsSync(join(dir, '.browsers'))) return dir
      const pj = join(dir, 'package.json')
      if (existsSync(pj)) {
        const j = JSON.parse(readFileSync(pj, 'utf8')) as { name?: string }
        if (j.name === 'dsh-ai-browser-workspace') return dir
      }
    } catch { /* ignore */ }
    const up = dirname(dir)
    if (up === dir) break
    dir = up
  }
  return undefined
}

/** DSH 数据目录：$DSH_HOME/ai-browser（DSH_HOME 缺省 ~/.dsh）。插件打包进 DSH 后，数据/内核/playwright-core 都放这里。 */
export function dshDataDir(): string {
  const dshHome = process.env.DSH_HOME || join(process.env.USERPROFILE || process.env.HOME || '.', '.dsh')
  return join(dshHome, 'ai-browser')
}

/** 本包目录（…/packages/daemon）；打包后是 dist 目录。 */
export const DAEMON_DIR = dirname(fileURLToPath(import.meta.url))
/** 项目根（…/ai-browser），包含 packages/、.browsers/；不在仓库里（打包进 DSH）时为 DSH 数据目录。 */
export const PROJECT_ROOT = findRoot() ?? dshDataDir()

export interface Paths {
  root: string
  browsers: string
  data: string
  profiles: string
  shots: string
  downloads: string
  traces: string
  sessions: string
  exports: string
  reports: string
}

/**
 * 所有路径都在调用时求值：允许测试通过环境变量覆盖，避免污染真实数据目录。
 * - AIB_HOME：数据目录，默认 <项目根>/.data
 * - AIB_BROWSERS_PATH：开源 Chromium 所在目录，默认 <项目根>/.browsers
 */
/** 内核目录候选：AIB_BROWSERS_PATH > <项目根>/.browsers > $DSH_HOME/ai-browser/browsers > ~/.dsh/ai-browser/browsers。 */
function browsersDir(): string {
  if (process.env.AIB_BROWSERS_PATH) return resolve(process.env.AIB_BROWSERS_PATH)
  const cands = [
    join(PROJECT_ROOT, '.browsers'),
    join(dshDataDir(), 'browsers'),
    join(dshDataDir(), '.browsers'),
  ]
  for (const c of cands) if (existsSync(c)) return resolve(c)
  return resolve(cands[0])
}

export function paths(): Paths {
  const data = resolve(process.env.AIB_HOME || join(PROJECT_ROOT, '.data'))
  return {
    root: PROJECT_ROOT,
    browsers: browsersDir(),
    data,
    profiles: join(data, 'profiles'),
    shots: join(data, 'shots'),
    downloads: join(data, 'downloads'),
    traces: join(data, 'traces'),
    sessions: join(data, 'sessions'),
    exports: join(data, 'exports'),
    reports: join(data, 'reports'),
  }
}

export function ensureDir(dir: string): string {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}

export function isFile(p: string): boolean {
  try {
    return statSync(p).isFile()
  } catch {
    return false
  }
}

export function listDir(p: string): string[] {
  try {
    return readdirSync(p)
  } catch {
    return []
  }
}
