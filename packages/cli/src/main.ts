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
  aib console [--level error,warning] [--since N] [--limit N] [--clear]   (DevTools Console)
  aib dom <html|styles|rules|outline> <@eN|CSS> [--depth N]              (DevTools Elements)
  aib storage [cookies|local|session] [--op set --kind local --key K --value V --approved]  (DevTools Application)
  aib perf [metrics|navigation|resources] [--top N]                      (DevTools Performance)
  aib assert <json>      例如: aib assert '{"text":"欢迎","selector":"#ok","visible":true}'
  aib env <json>         例如: aib env '{"viewport":{"width":480,"height":800},"color_scheme":"dark"}'
  aib net [list|detail <id> [--with-body]|block <p>|unblock <p>|mock <p> --body B [--status N]|unmock <p>|rewrite <p> --url U]
  aib pdf [--format A4] [--landscape]
  aib forms [list|validate] | forms fill '<json values>'
  aib extract <jsonld|meta|feeds|tables|table|fields> [--index N] [--fields JSON] [--within CSS] [--save [name]] [--format json|csv]
  aib pick <x> <y>       元素拾取（面板同款）：返回 @eN / 选择器
  aib highlight <css|@eN> [--label L] [--ttl ms]   面板画面上框出元素（browser_highlight）
  aib ask <question> [--options a,b,c] [--multi] [--answer <choice>]   向面板提问（无面板时需 --answer 直接应答）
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
      case 'console': {
        const r: any = await client.call('page.console', { sessionId: SESSION, level: argValue(argv, '--level'), since: argValue(argv, '--since') ? Number(argValue(argv, '--since')) : undefined, limit: argValue(argv, '--limit') ? Number(argValue(argv, '--limit')) : undefined, clear: argv.includes('--clear') })
        for (const e of r.items ?? []) console.log(`#${e.seq} [${e.level}] ${e.text}${e.loc ? ' (' + e.loc + ')' : ''}${e.stack ? '\n    ' + e.stack : ''}`)
        if (!(r.items ?? []).length) console.log('（没有控制台消息）')
        console.log(`cursor=${r.cursor}`)
        break
      }
      case 'dom': {
        const op = argv[1] || 'html'
        const sel = argv[2] || ''
        const r: any = await client.call('page.dom', { sessionId: SESSION, op, ...(sel.startsWith('@') ? { ref: sel } : { selector: sel }), depth: argValue(argv, '--depth') ? Number(argValue(argv, '--depth')) : undefined })
        if (op === 'html') console.log(r.html ?? '')
        else if (op === 'outline') console.log((r.lines ?? []).join('\n'))
        else console.log(JSON.stringify(r, null, 1))
        break
      }
      case 'storage': {
        const op = argv[1] || 'cookies'
        const r: any = await client.call('page.storage', { sessionId: SESSION, op, kind: argValue(argv, '--kind'), key: argValue(argv, '--key'), value: argValue(argv, '--value'), approved: argv.includes('--approved') })
        console.log(JSON.stringify(r, null, 1))
        break
      }
      case 'perf': {
        const op = argv[1] || 'metrics'
        const r: any = await client.call('page.perf', { sessionId: SESSION, op, top: argValue(argv, '--top') ? Number(argValue(argv, '--top')) : undefined })
        console.log(JSON.stringify(r, null, 1))
        break
      }
      case 'assert': {
        const r: any = await client.call('page.assert', { sessionId: SESSION, ...(JSON.parse(argv[1] || '{}')) })
        console.log(r.message); for (const c of r.checks ?? []) console.log(`${c.ok ? '✓' : '✗'} ${c.name}: 期望 ${JSON.stringify(c.expected)}, 实际 ${JSON.stringify(c.actual)}`)
        process.exitCode = r.ok ? 0 : 1; break
      }
      case 'env': {
        const r: any = await client.call('page.env', { sessionId: SESSION, ...(JSON.parse(argv[1] || '{}')) })
        console.log(JSON.stringify(r, null, 1))
        break
      }
      case 'net': {
        const op = argv[1] || 'list'
        const p = argv[2]
        const r: any = await client.call('page.net', { sessionId: SESSION, op, ...(op === 'detail' ? { id: p, with_body: argv.includes('--with-body') } : op === 'mock' ? { pattern: p, body: argValue(argv, '--body'), status: argValue(argv, '--status') ? Number(argValue(argv, '--status')) : undefined } : op === 'rewrite' ? { pattern: p, url: argValue(argv, '--url') } : { pattern: p }) })
        console.log(r.text ?? JSON.stringify(r, null, 1))
        break
      }
      case 'pdf': {
        const r: any = await client.call('page.pdf', { sessionId: SESSION, format: argValue(argv, '--format'), landscape: argv.includes('--landscape') })
        console.log(`${r.path} (${r.bytes} bytes)`)
        break
      }
      case 'forms': {
        const op = argv[1] || 'list'
        const values = op === 'fill' ? JSON.parse(argv[2] || '{}') : undefined
        const r: any = await client.call('page.forms', { sessionId: SESSION, op, values })
        console.log(JSON.stringify(r, null, 1))
        break
      }
      case 'extract': {
        const op = argv[1] || 'meta'
        const saveArg = argValue(argv, '--save')
        const r: any = await client.call('page.extract', { sessionId: SESSION, op, index: argValue(argv, '--index') ? Number(argValue(argv, '--index')) : undefined, fields: argValue(argv, '--fields') ? JSON.parse(argValue(argv, '--fields') as string) : undefined, within: argValue(argv, '--within'), save: argv.includes('--save') ? (saveArg && saveArg !== 'true' ? saveArg : true) : undefined, format: argValue(argv, '--format') })
        console.log(JSON.stringify(r, null, 1))
        break
      }
      case 'pick': {
        const x = Number(argv[1]), y = Number(argv[2])
        const r: any = await client.call('page.pickAt', { sessionId: SESSION, x, y })
        console.log(JSON.stringify(r, null, 1))
        break
      }
      case 'highlight': {
        const t = argv[1] || ''
        const r: any = await client.call('page.highlight', { sessionId: SESSION, ...(t.startsWith('@') ? { ref: t } : t ? { selector: t } : {}), label: argValue(argv, '--label'), ttlMs: argValue(argv, '--ttl') ? Number(argValue(argv, '--ttl')) : undefined })
        console.log(JSON.stringify(r, null, 1))
        break
      }
      case 'ask': {
        const q = argv[1] || ''
        const opts = (argValue(argv, '--options') || '').split(',').map((x) => x.trim()).filter(Boolean)
        const ans = argValue(argv, '--answer')
        const p = client.call('page.ask', { sessionId: SESSION, question: q, options: opts.length ? opts : undefined, multi: argv.includes('--multi'), timeoutMs: ans ? 15000 : 120000 })
        if (ans) { await new Promise((r) => setTimeout(r, 300)); await client.call('page.answer', { sessionId: SESSION, choice: ans }); }
        console.log(JSON.stringify(await p, null, 1))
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
