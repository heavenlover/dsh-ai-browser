/**
 * aib —— dsh-ai-browser 调试 CLI（脱离 DSH 也能直接驱动浏览器）。
 * 用法见下方 usage()。
 */
import { parseArgs } from 'node:util'
import { connect, ensureDaemon, aiBrowserHome, type ClientOptions } from '@dsh-ai-browser/client'

const SESSION = process.env.AIB_SESSION || 'cli'

function usage(): never {
  console.error(`aib — dsh-ai-browser CLI

  aib daemon [status|start|stop]
  aib open <url> [--new-tab] [--detail outline|full]
  aib snap [--detail outline|full|focus] [--within @eN] [--budget N]
  aib act <json-steps>        例如: aib act '[{"type":"click","ref":"@e3"}]'
  aib read [--ref @eN]        读取元素/页面正文（简单文本提取）
  aib shot [--ref @eN] [--out file.png]
  aib tabs [list|new <url>|close <tN>|switch <tN>]
  aib pause | aib resume
  aib status
  aib eval <js>

环境变量: AIB_HOME（数据目录） AIB_SESSION（会话 ID，默认 cli） AIB_HEADLESS=0（有头）`)
}

function opts(): ClientOptions {
  return { home: process.env.AIB_HOME }
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2)
  const cmd = argv[0]
  if (!cmd || cmd === '-h' || cmd === '--help' || cmd === 'help') usage()

  if (cmd === 'daemon') {
    const sub = argv[1] || 'status'
    if (sub === 'stop') {
      const { client } = await connect(opts())
      try { await client.call('daemon.shutdown') } catch { /* 可能已断开 */ }
      client.close()
      console.log('daemon shutdown requested')
      return
    }
    const info = await ensureDaemon(opts())
    console.log(JSON.stringify(info, null, 2))
    if (sub === 'start') return
    if (sub === 'status') {
      const { client } = await connect(opts())
      console.log(JSON.stringify(await client.call('daemon.info'), null, 2))
      client.close()
    }
    return
  }

  const { client, info } = await connect(opts())
  try {
    switch (cmd) {
      case 'open': {
        const url = argv[1]
        if (!url) usage()
        const newTab = argv.includes('--new-tab')
        const detail = argValue(argv, '--detail') || 'outline'
        const r = await client.open(SESSION, url, { newTab })
        console.log(`tab=${r.tab} sid=${r.sid}`)
        console.log(`# ${r.status}`)
        console.log(r.text)
        if (detail === 'full') {
          const s = await client.snapshot(SESSION, { detail: 'full' })
          console.log(s.text)
        }
        break
      }
      case 'snap': {
        const detail = argValue(argv, '--detail') || 'outline'
        const within = argValue(argv, '--within')
        const budget = argValue(argv, '--budget')
        const s = await client.snapshot(SESSION, { detail, within, budget: budget ? Number(budget) : undefined })
        console.log(`# ${s.status}  (sid=${s.sid}, ${s.elementCount} 元素, ${s.bytes} 字节)`)
        console.log(s.text)
        if (s.truncated) console.log(`… 已截断，可用 cursor 续读`)
        break
      }
      case 'act': {
        const steps = JSON.parse(argv[1] || '[]')
        const r = await client.act(SESSION, { steps, observe: true })
        console.log(JSON.stringify(r.steps, null, 2))
        if (r.diff && Object.keys(r.diff).length) console.log('diff:', JSON.stringify(r.diff, null, 2))
        if (r.text) console.log(`# ${r.status}  (sid=${r.sid})`)
        if (r.text) console.log(r.text)
        if (!r.ok) process.exitCode = 1
        break
      }
      case 'tabs': {
        const sub = argv[1] || 'list'
        const arg = argv[2]
        const tabs = await client.tabs(SESSION, sub as any, sub === 'new' ? { url: arg } : { tab: arg })
        for (const t of tabs) console.log(`${t.active ? '*' : ' '} ${t.id}  ${t.url}  ${JSON.stringify(t.title)}`)
        break
      }
      case 'pause':
        await client.pause(SESSION, true)
        console.log('paused')
        break
      case 'resume':
        await client.pause(SESSION, false)
        console.log('resumed')
        break
      case 'status': {
        const st = await client.sessionState(SESSION)
        console.log(JSON.stringify({ daemon: info, session: st }, null, 2))
        break
      }
      case 'read': {
        const ref = argValue(argv, '--ref')
        const s = await client.snapshot(SESSION, { detail: 'full', within: ref })
        console.log(s.text)
        break
      }
      case 'shot': {
        const out = argValue(argv, '--out') || `${aiBrowserHome(opts())}/shots/shot-${Date.now()}.png`
        const r = await client.call('page.shot', { sessionId: SESSION, ref: argValue(argv, '--ref'), out })
        console.log(r.path)
        break
      }
      case 'eval': {
        const r = await client.call('page.eval', { sessionId: SESSION, code: argv[1] || '' })
        console.log(typeof r.value === 'string' ? r.value : JSON.stringify(r.value, null, 2))
        break
      }
      default:
        usage()
    }
  } finally {
    client.close()
  }
}

function argValue(argv: string[], flag: string): string | undefined {
  const i = argv.indexOf(flag)
  if (i < 0) return undefined
  return argv[i + 1]
}

main().catch((e: any) => {
  const code = e?.code ? `[${e.code}] ` : ''
  console.error(`${code}${e?.message ?? e}`)
  process.exit(1)
})
