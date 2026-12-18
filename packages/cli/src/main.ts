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
  aib shot [--ref @eN] [--out file.png] [--annotate] [--grid] [--clip x,y,w,h] [--quality N]
  aib tabs [list|new <url>|close <tN>|switch <tN>]
  aib pause | aib resume [--note <text>]
  aib handoff <reason> [--note <text>] [--timeout ms]   交给用户接管并等待（面板里点「已完成，继续」）
  aib wait --for load|idle|network|text|ref|gone|selector|url|response|js [--text T] [--ref @eN] [--selector CSS] [--url U] [--js EXPR] [--timeout ms]
  aib find <query> [--limit N]
  aib downloads [--limit N]
  aib sessions
  aib session [status|save|restore|forget|reset|close]
  aib input <json-events>                              人类输入事件（mouse/key/text）→ page.input
  aib nav goto <url> | back | forward | reload
  aib inspect <@eN|CSS>
  aib trace [--tail N]
  aib status
  aib eval <js>

环境变量: AIB_HOME（数据目录） AIB_SESSION（会话 ID，默认 cli） AIB_HEADLESS=0（有头）`)
  process.exit(2)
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
      case 'resume': {
        const note = argValue(argv, '--note')
        await client.call('session.resume', { sessionId: SESSION, ...(note ? { note } : {}) })
        console.log('resumed' + (note ? ' (note: ' + note + ')' : ''))
        break
      }
      case 'handoff': {
        const reason = argv[1] || '请接管浏览器'
        const note = argValue(argv, '--note')
        const timeoutMs = Number(argValue(argv, '--timeout') || 300000)
        console.log(`handoff: ${reason}（等待用户在面板接管；Ctrl+C 退出 CLI 不影响 daemon）`)
        const r: any = await client.call('page.handoff', { sessionId: SESSION, reason, note, timeoutMs }, { timeoutMs: timeoutMs + 15000 })
        console.log(r?.resumed ? `resumed (${r.elapsedMs}ms)${r.note ? ' note=' + r.note : ''}` : `not resumed (${r?.timedOut ? 'timeout' : 'cancelled'})`)
        break
      }
      case 'wait': {
        const forWhat = argValue(argv, '--for') || 'load'
        const r: any = await client.call('page.wait', {
          sessionId: SESSION, for: forWhat, text: argValue(argv, '--text'), ref: argValue(argv, '--ref'),
          selector: argValue(argv, '--selector'), url: argValue(argv, '--url'), js: argValue(argv, '--js'),
          timeoutMs: argValue(argv, '--timeout') ? Number(argValue(argv, '--timeout')) : undefined,
        })
        console.log(r.ok ? `ok (${r.elapsedMs}ms)` : `timeout (${r.elapsedMs}ms)`)
        if (!r.ok) process.exitCode = 1
        break
      }
      case 'find': {
        const q = argv[1] || ''
        const r: any = await client.call('page.find', { sessionId: SESSION, query: q, limit: argValue(argv, '--limit') ? Number(argValue(argv, '--limit')) : undefined })
        for (const m of r.matches || []) console.log(`${m.ref} ${m.role} ${JSON.stringify(m.name)}${m.context ? ' — ' + m.context : ''}`)
        if (!(r.matches || []).length) console.log('(no match)')
        break
      }
      case 'downloads': {
        const r: any = await client.call('page.downloads', { sessionId: SESSION, limit: argValue(argv, '--limit') ? Number(argValue(argv, '--limit')) : 20 })
        for (const d of r.items || []) console.log(`${d.suggestedFilename} [${d.state}] ${d.path || d.error || ''}`)
        if (!(r.items || []).length) console.log('(no downloads)')
        break
      }
      case 'sessions': {
        const r: any = await client.call('sessions.list', {})
        for (const x of r.sessions || []) console.log(`${x.sessionId}  tabs=${x.tabs}  paused=${x.paused}  calls=${x.toolCalls}  ${x.url || ''}`)
        break
      }
      case 'session': {
        const sub = argv[1] || 'status'
        if (sub === 'save') { const r: any = await client.call('session.save', { sessionId: SESSION }); console.log(JSON.stringify(r)) }
        else if (sub === 'restore') { const r: any = await client.call('session.restore', { sessionId: SESSION }); console.log(JSON.stringify(r)) }
        else if (sub === 'forget') { const r: any = await client.call('session.forget', { sessionId: SESSION }); console.log(JSON.stringify(r)) }
        else if (sub === 'reset' || sub === 'close') { await client.call('session.close', { sessionId: SESSION }); console.log('closed') }
        else { const r: any = await client.call('panel.state', { sessionId: SESSION }); console.log(JSON.stringify(r, null, 2)) }
        break
      }
      case 'input': {
        const events = JSON.parse(argv[1] || '[]')
        const r: any = await client.call('page.input', { sessionId: SESSION, events })
        console.log(JSON.stringify(r))
        break
      }
      case 'nav': {
        const op = argv[1] || 'reload'
        const r: any = await client.call('page.nav', { sessionId: SESSION, op, url: argv[2] })
        console.log(JSON.stringify(r))
        break
      }
      case 'inspect': {
        const target = argv[1] || ''
        const r: any = await client.call('page.inspect', { sessionId: SESSION, ...(target.startsWith('@') ? { ref: target } : { selector: target }) })
        console.log(JSON.stringify(r, null, 2))
        break
      }
      case 'trace': {
        const tail = Number(argValue(argv, '--tail') || 20)
        const r: any = await client.call('session.trace', { sessionId: SESSION, tail })
        console.log(`# ${r.path} (${r.entries} entries, ${r.bytes} bytes)`)
        for (const l of r.tail || []) console.log(l)
        break
      }
      case 'status': {
        const st = await client.sessionState(SESSION)
        console.log(JSON.stringify({ daemon: info, session: st }, null, 2))
        break
      }
      case 'read': {
        const ref = argValue(argv, '--ref')
        const mode = argValue(argv, '--mode')
        if (mode || ref) {
          const r: any = await client.call('page.read', { sessionId: SESSION, mode: mode || 'text', ref })
          console.log(r.text)
          break
        }
        const s = await client.snapshot(SESSION, { detail: 'full' })
        console.log(s.text)
        break
      }
      case 'shot': {
        const clipArg = argValue(argv, '--clip')
        const clip = clipArg ? (() => { const [x, y, w, h] = clipArg.split(',').map(Number); return { x, y, w, h } })() : undefined
        const quality = argValue(argv, '--quality')
        const r: any = await client.call('page.shot', {
          sessionId: SESSION, ref: argValue(argv, '--ref'), annotate: argv.includes('--annotate'), grid: argv.includes('--grid'),
          clip, quality: quality ? Number(quality) : undefined,
        })
        console.log(r.path + ` (${r.width}x${r.height})`)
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
