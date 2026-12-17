/**
 * 内核适配层的公共类型与内核定位规则。
 *
 * 硬性约束（README 第 5 节）：
 *  - 只认开源 Chromium 构建（Playwright 构建 / chrome-for-testing 的 headless shell / ungoogled-chromium）。
 *  - 明确拒绝 Edge 与系统 Chrome 的路径（用户要求不用 Edge；系统 Chrome 也不作为默认）。
 *  - 找不到时抛 KERNEL_MISSING 并给出可执行的安装指引，绝不静默回退到别的浏览器。
 */
import { existsSync, readdirSync, statSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { BrowserError, ErrorCodes } from '@dsh-ai-browser/protocol'
import { paths } from '../util/paths.ts'

export interface KernelResolution {
  /** 可执行文件绝对路径。 */
  executablePath: string
  /** "playwright-build" | "chrome-for-testing" | "custom" */
  kind: 'playwright-build' | 'chrome-for-testing' | 'custom'
  /** "headless-shell" | "chromium" */
  flavor: 'headless-shell' | 'chromium'
  reason: string
}

/** 被禁止的浏览器：Edge / 系统 Chrome / 其变种。 */
const FORBIDDEN_PATTERNS: RegExp[] = [
  /(^|[\\/])msedge(\.exe)?$/i,
  /[\\/]Microsoft[\\/]Edge[\\/]/i,
  /[\\/]Google[\\/]Chrome(?!-for-Testing| SxS)[\\/]/i,
  /[\\/]google-chrome(-stable|-beta|-unstable)?$/i,
]

export function assertAllowedKernel(executablePath: string): void {
  const p = resolve(executablePath)
  const name = basename(p).toLowerCase()
  if (name === 'msedge.exe' || name === 'msedge' || FORBIDDEN_PATTERNS.some((re) => re.test(p))) {
    throw new BrowserError(
      ErrorCodes.KERNEL_MISSING,
      `Refusing to use a non-open / disallowed browser at ${p}. ` +
        'dsh-ai-browser only launches an open-source Chromium build (Playwright build, chrome-for-testing, or ungoogled-chromium).',
      { executablePath: p },
    )
  }
}

function isExecutableFile(p: string): boolean {
  try {
    return statSync(p).isFile()
  } catch {
    return false
  }
}

/** 在 .browsers 目录里找 Playwright 构建的 headless shell 或 chromium。 */
/** 内核偏好：默认完整 Chromium（可无头可有头）；AIB_KERNEL_PREF=headless 强制 headless shell。 */
function kernelPreference(): 'chromium' | 'headless-shell' | 'any' {
  const v = (process.env.AIB_KERNEL_PREF || '').toLowerCase()
  if (v === 'headless' || v === 'headless-shell') return 'headless-shell'
  if (v === 'chromium') return 'chromium'
  // 默认：有 full chromium 就用它（有头默认），否则 headless shell
  return 'any'
}

function findInBrowsersDir(dir: string, pref: 'chromium' | 'headless-shell' | 'any' = 'any'): KernelResolution | undefined {
  if (!existsSync(dir)) return undefined
  let entries: string[]
  try {
    entries = readdirSync(dir)
  } catch {
    return undefined
  }
  const pick = (pred: (e: string) => boolean) =>
    entries
      .filter(pred)
      .map((e) => ({ e, mtime: statSync(join(dir, e)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime)[0]?.e

  const findShell = (): KernelResolution | undefined => {
    const hsDir = pick((e) => e.startsWith('chromium_headless_shell-'))
    if (hsDir) {
      const base = join(dir, hsDir)
      for (const sub of readdirSync(base)) {
        for (const exe of ['chrome-headless-shell.exe', 'chrome-headless-shell']) {
          const cand = join(base, sub, exe)
          if (isExecutableFile(cand)) {
            return { executablePath: cand, kind: 'playwright-build', flavor: 'headless-shell', reason: `found in ${base}` }
          }
        }
      }
    }
    return undefined
  }
  const findFull = (): KernelResolution | undefined => {
    const chDir = pick((e) => e.startsWith('chromium-'))
    if (chDir) {
      const base = join(dir, chDir)
      for (const sub of ['chrome-win64', 'chrome-win', 'chrome-linux', 'chrome-mac']) {
        for (const exe of ['chrome.exe', 'chrome']) {
          const cand = join(base, sub, exe)
          if (isExecutableFile(cand)) {
            return { executablePath: cand, kind: 'playwright-build', flavor: 'chromium', reason: `found in ${base}` }
          }
        }
      }
    }
    return undefined
  }
  // 3) 解压到任意子目录的 chrome-win64/chrome.exe（chrome-for-testing 完整版）
  const findLoose = (): KernelResolution | undefined => {
    for (const e of entries) {
      const base = join(dir, e)
      try { if (!statSync(base).isDirectory()) continue } catch { continue }
      for (const sub of ['chrome-headless-shell-win64', 'chrome-win64', 'chrome-win']) {
        const cand = join(base, sub, 'chrome-headless-shell.exe')
        if (isExecutableFile(cand)) {
          return { executablePath: cand, kind: 'chrome-for-testing', flavor: 'headless-shell', reason: `found in ${join(base, sub)}` }
        }
        const cand2 = join(base, sub, 'chrome.exe')
        if (isExecutableFile(cand2)) {
          return { executablePath: cand2, kind: 'chrome-for-testing', flavor: 'chromium', reason: `found in ${join(base, sub)}` }
        }
      }
    }
    return undefined
  }
  if (pref === 'headless-shell') return findShell() ?? findLoose()
  if (pref === 'chromium') return findFull() ?? findLoose()
  // any：优先完整 Chromium（有头默认），其次 headless shell
  return findFull() ?? findLoose() ?? findShell()
  return undefined
}

/**
 * 解析要用的内核。优先级：
 *  1. 显式 AIB_CHROMIUM_EXECUTABLE（仍要过禁止名单）
 *  2. <项目根>/.browsers 下的开源 Chromium 构建
 */
export function resolveKernel(extraDir?: string): KernelResolution {
  const explicit = process.env.AIB_CHROMIUM_EXECUTABLE
  if (explicit) {
    const p = resolve(explicit)
    assertAllowedKernel(p)
    if (!isExecutableFile(p)) {
      throw new BrowserError(ErrorCodes.KERNEL_MISSING, `AIB_CHROMIUM_EXECUTABLE points to a missing file: ${p}`)
    }
    return {
      executablePath: p,
      kind: 'custom',
      flavor: /headless[-_]?shell/i.test(p) ? 'headless-shell' : 'chromium',
      reason: 'AIB_CHROMIUM_EXECUTABLE',
    }
  }
  const dirs = [extraDir, paths().browsers].filter(Boolean) as string[]
  for (const d of dirs) {
    const found = findInBrowsersDir(d, kernelPreference())
    if (found) {
      assertAllowedKernel(found.executablePath)
      return found
    }
  }
  throw new BrowserError(
    ErrorCodes.KERNEL_MISSING,
    'No open-source Chromium kernel found. Install one with: ' +
      '`bun run install-kernel` (downloads Playwright\'s Chromium headless shell into .browsers), ' +
      'or set AIB_CHROMIUM_EXECUTABLE to an ungoogled-chromium / chrome-for-testing binary. ' +
      'Edge and system Chrome are not accepted.',
    { searched: dirs },
  )
}
