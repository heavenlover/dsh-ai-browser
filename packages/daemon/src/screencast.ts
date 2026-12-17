/**
 * Screencast：给客户端面板提供实时画面（低帧率 JPEG，按需开启）。
 *
 *  - 每个 Tab 有一个 `Screencast` 控制器：ensureStarted() 幂等启动（已开不重开、不涨 refCount）；
 *    acquire()/release() 是引用计数（=0 停止）。
 *  - 收到 Page.screencastFrame：保存最新帧（base64 JPEG + ts + 尺寸），并立即 screencastFrameAck
 *    （不 ack 浏览器就不发下一帧）。同时推给 WebSocket 订阅者（event page.screencast）。
 *  - HTTP 面板用轮询 /ai-browser/frame?sessionId=&tab= 拿最新帧（多取 JSON 里的 frameSeq 避免重复）。
 */
import type { PwCdp } from './kernel/kernel.ts'

export interface ScreencastState {
  active: boolean
  refCount: number
  frame?: { data: string; mime: string; ts: number; width: number; height: number; seq: number }
  seq: number
  lastError?: string
  /** 最近一次轮询帧接口的时间（用于自动释放）。 */
  lastPollAt?: number
}

export type ScreencastCtl = {
  acquire: () => Promise<void>
  release: () => Promise<void>
  /** 幂等开启；force=true 时即使 active 也重新下发 startScreencast。 */
  ensureStarted: (force?: boolean) => Promise<void>
  isActive: () => boolean
}

export function createScreencast(): ScreencastState {
  return { active: false, refCount: 0, seq: 0 }
}

/**
 * 在 tab 上安装 screencast 事件处理。`onFrame` 用于推送给 WS 订阅者。
 * 返回控制器：acquire()/release()/ensureStarted()。
 */
export function installScreencast(
  state: ScreencastState,
  cdp: PwCdp,
  onFrame?: (frame: { data: string; mime: string; ts: number; width: number; height: number; seq: number }) => void,
): ScreencastCtl {
  cdp.on('Page.screencastFrame' as any, (e: any) => {
    const p = e.params ?? e
    state.seq++
    const frame = {
      data: String(p.data ?? ''),
      mime: 'image/jpeg',
      ts: Date.now(),
      width: Number(p.metadata?.deviceWidth ?? 0),
      height: Number(p.metadata?.deviceHeight ?? 0),
      seq: state.seq,
    }
    state.frame = frame
    void cdp.send('Page.screencastFrameAck' as any, { sessionId: p.sessionId } as any).catch(() => {})
    try { onFrame?.(frame) } catch { /* ignore */ }
  })

  let starting: Promise<void> | undefined
  const start = async (force = false) => {
    if (starting) return starting
    if (state.active && !force) return
    starting = (async () => {
      try {
        await cdp.send('Page.startScreencast' as any, { format: 'jpeg', quality: 55, maxWidth: 1280, maxHeight: 800, everyNthFrame: 1 } as any)
        state.active = true
        state.lastError = undefined
      } catch (e: any) {
        state.active = false
        state.lastError = String(e?.message ?? e)
      }
    })()
    try { await starting } finally { starting = undefined }
  }
  const stop = async () => {
    try {
      await cdp.send('Page.stopScreencast' as any)
    } catch { /* ignore */ }
    state.active = false
  }
  return {
    async acquire() {
      state.refCount++
      await start()
    },
    async release() {
      state.refCount = Math.max(0, state.refCount - 1)
      if (state.refCount === 0) await stop()
    },
    async ensureStarted(force = false) {
      await start(force)
    },
    isActive: () => state.active,
  }
}
