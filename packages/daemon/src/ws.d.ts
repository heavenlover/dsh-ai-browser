/** Minimal ambient types for the `ws` package used by daemon/main.ts. */
declare module 'ws' {
  export class WebSocketServer {
    constructor(options?: any)
    on(event: string, listener: (...args: any[]) => void): this
    emit(event: string, ...args: any[]): boolean
    handleUpgrade(req: any, socket: any, head: any, callback: (ws: any) => void): void
    close(callback?: () => void): void
  }
}
