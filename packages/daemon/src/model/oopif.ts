/**
 * 跨域 iframe（OOPIF）适配：用 Playwright 的 Frame 句柄做注入与元素操作。
 *
 * 原理：
 *  - 同进程 iframe：Page.getFrameTree 里可见，可直接用主 CDP 会话 createIsolatedWorld。
 *  - OOPIF（跨域 iframe，独立 renderer 进程）：主 CDP 的 Page.getFrameTree 看不到其 frameId；
 *    Playwright 的 page.frames() 能拿到它的 Frame 对象。Frame 自带 evaluate（可执行我们的注入脚本），
 *    并且 Playwright 自己维护了与 OOPIF 的 CDP 会话，所以 frame.locator / handle.click 也能做真实输入。
 *
 * 在 OOPIF 的 frame 内：evaluate(INJECT_FN) 只能跑在主世界（没法从主 CDP 建隔离世界），expando
 * （__aib/__aibg）会写到页面主世界 —— 这是让 OOPIF 可操作的取舍（README 记录）。
 * 过期检测：按 (idx, gen) 校验 expando，不匹配当过期 → 走上层唯一重绑或 STALE_REF。
 */
import { INJECT_FN, type RawElement } from './inject.ts'
import type { PwPage } from '../kernel/kernel.ts'

export type PwFrame = any // playwright Frame

let fidCounter = 0

/** 给 Playwright frame 一个稳定的本地 id（`oo1`, `oo2`…），挂在对象上的 symbol 属性。 */
const FID = Symbol.for('aib.fid')
export function frameKey(f: PwFrame): string {
  let id = f[FID] as string | undefined
  if (!id) {
    id = `oo${++fidCounter}`
    try { f[FID] = id } catch { /* ignore */ }
  }
  return id
}

/** 路径：'name1/name2'（给快照渲染 [iframe ...] 标签用）。 */
export function framePathOf(f: PwFrame): string {
  try {
    const parts: string[] = []
    let cur = f
    const main = f.page().mainFrame()
    while (cur && cur !== main) {
      parts.unshift(cur.name() || 'iframe')
      cur = cur.parentFrame()
    }
    return parts.join(' > ')
  } catch {
    return 'iframe'
  }
}

/** INJECT_FN 源码：在 frame 里的主世界执行（Playwright evaluate 只允许一个参数 → 打包成对象）。 */
export async function collectOopifElements(f: PwFrame, gen: number, stamp = true): Promise<RawElement[]> {
  try {
    const src = INJECT_FN.trim()
    const value: any = await f.evaluate((arg: { code: string; g: number; s: boolean }) => {
      try {
        // eslint-disable-next-line no-new-func
        const fn = (0, eval)('(' + arg.code + ')')
        return fn(arg.g, arg.s)
      } catch { return null }
    }, { code: src, g: gen, s: stamp !== false }).catch(() => null)
    return Array.isArray(value) ? (value as RawElement[]) : []
  } catch {
    return []
  }
}

/** 在 OOPIF 里按 (idx, gen) 找元素并返回 Playwright ElementHandle（找不到返回 undefined）。 */
export async function oopifElementHandle(f: PwFrame, idx: number, gen: number): Promise<any | undefined> {
  try {
    const handle = await f.evaluateHandle((a: { idx: number; gen: number }) => {
      const all = document.querySelectorAll('*')
      for (const el of all) {
        const anyEl = el as any
        if (anyEl.__aib === a.idx && anyEl.__aibg === a.gen) return el
      }
      return null
    }, { idx, gen })
    const el = handle.asElement()
    if (!el) { try { await handle.dispose() } catch { /* ignore */ } return undefined }
    return el
  } catch {
    return undefined
  }
}

/** 给 OOPIF 元素包一层可执行动作的句柄。 */
export type OopifHandle = {
  frame: PwFrame
  handle: any
}

/** OOPIF 元素在「主页面视口坐标系」中的中心点。 */
export async function oopifPagePoint(h: OopifHandle): Promise<{ x: number; y: number } | undefined> {
  try {
    const box = await h.handle.boundingBox()
    if (!box) return undefined
    // 需要 iframe 祖先在页面里的偏移（可能多层 OOPIF；Playwright 的 frameElement 只给直接 iframe）
    let off = { x: 0, y: 0 }
    let cur: PwFrame | null = h.frame
    while (cur) {
      let fe: any
      try { fe = await cur.frameElement() } catch { fe = null }
      if (!fe) break
      const b = await fe.boundingBox().catch(() => null)
      if (!b) break
      off.x += b.x; off.y += b.y
      const pf = cur.parentFrame()
      if (!pf || pf === cur.page().mainFrame()) break
      cur = pf
    }
    return { x: off.x + box.x + box.width / 2, y: off.y + box.y + box.height / 2 }
  } catch {
    return undefined
  }
}

/** 判断一个 Playwright frame 是否是 OOPIF（主 CDP 的 frameTree 里没有它）。 */
export async function getOopifFrames(page: PwPage, mainFrameIds: Set<string>): Promise<PwFrame[]> {
  const main = page.mainFrame()
  const out: PwFrame[] = []
  for (const f of page.frames()) {
    if (f === main) continue
    const key = frameKey(f)
    // 同进程 iframe 已在主 CDP frame 采集里；OOPIF 的 key 形如 'ooN'，且不在 mainFrameIds 里
    if (!mainFrameIds.has(key)) out.push(f)
  }
  return out
}
