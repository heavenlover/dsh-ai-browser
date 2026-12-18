/**
 * 本地测试夹具服务器（离线可用）：
 *   /s1   简单页：标题、段落、链接、按钮（点击计数）
 *   /spa  单页应用：按钮点击后插入新节点（测 diff / SPA 重渲染后唯一重绑）
 *   /form 登录表单：textbox + password + checkbox + select + submit；提交后显示欢迎语
 *   /list 大列表：60 条带链接 + “加载更多”按钮
 *   /frame 含 same-origin iframe（表单在 iframe 内）
 *   /shadow 含 open shadow root 的按钮
 *   /big   长页面（1 万字符文本 + 100 个链接），测预算截断
 * 用法：bun run tests/fixtures/server.ts [port]
 */
const PORT = Number(process.argv[2] || process.env.AIB_FIXTURE_PORT || 0)

const s1 = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：简单页</title></head>
<body><h1>简单页面</h1><p>这是第一段文字。</p><p>这是第二段文字，包含一个 <a href="/s2">第二个页面</a> 的链接。</p>
<button id="b1">点我</button><span id="out">未点击</span>
<script>document.getElementById('b1').onclick = () => { document.getElementById('out').textContent = '已点击 ' + (++window.n || (window.n=1)); }</script>
</body></html>`

const s2 = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：第二页</title></head><body><h1>第二页</h1><p>你点进来了。</p><a href="/s1">返回</a></body></html>`

const spa = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：SPA</title></head>
<body><div id="app"><h1>SPA</h1></div>
<script>
let n = 0;
// 每次点击都重建整个 app（模拟 React 等框架重渲染：旧节点被替换，旧 ref 失效）
function render() {
  const app = document.getElementById('app');
  app.innerHTML = '<h1>SPA</h1><p id="count">次数 ' + n + '</p><button id="add">添加条目</button><ul id="list">' + (n ? '<li>第 ' + n + ' 条</li>' : '') + '</ul>';
  app.querySelector('#add').onclick = () => { n++; render(); };
}
render();
</script></body></html>`

const form = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：登录表单</title></head>
<body><h1>登录</h1>
<form id="f" action="/form-submit" method="get">
  <label for="u">用户名</label><input id="u" name="user" type="text" required placeholder="输入用户名">
  <label for="p">密码</label><input id="p" name="pass" type="password" required>
  <label><input id="r" name="remember" type="checkbox"> 记住我</label>
  <label for="c">颜色</label><select id="c" name="color"><option value="red">红色</option><option value="green">绿色</option><option value="blue">蓝色</option></select>
  <button type="submit" id="go">提交</button>
</form>
<div id="err" style="color:red"></div>
<script>
document.getElementById('f').addEventListener('submit', (e) => {
  const u = document.getElementById('u').value, p = document.getElementById('p').value;
  if (!u) { e.preventDefault(); document.getElementById('err').textContent = '用户名不能为空'; }
  else { e.preventDefault(); document.getElementById('err').style.color = 'green'; document.getElementById('err').textContent = '欢迎 ' + u + '，颜色 ' + document.getElementById('c').value + '，记住=' + document.getElementById('r').checked; }
});
</script></body></html>`

const list = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：列表</title></head>
<body><h1>列表</h1><ul id="l">${Array.from({ length: 60 }, (_, i) => `<li><a href="/item?id=${i}">条目 ${i}</a> <span>描述 ${i}</span></li>`).join('')}</ul>
<button id="more">加载更多</button><script>document.getElementById('more').onclick = () => { const li = document.createElement('li'); li.innerHTML = '<a href="/item?more">更多条目</a>'; document.getElementById('l').appendChild(li); };</script></body></html>`

const frame = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：iframe</title></head>
<body><h1>带 iframe 的页面</h1><iframe src="/frame-inner" title="内嵌表单" width="400" height="200"></iframe><p>iframe 下方文字</p></body></html>`

const frameInner = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：iframe 内页</title></head>
<body><h2>内嵌表单</h2><form action="/frame-submit" method="get"><input name="q" placeholder="内嵌搜索" id="q"><button type="submit">搜索</button></form></body></html>`

const shadow = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：Shadow DOM</title></head>
<body><h1>Shadow DOM</h1><my-widget id="w"></my-widget>
<script>
customElements.define('my-widget', class extends HTMLElement {
  constructor() { super(); const r = this.attachShadow({ mode: 'open' }); r.innerHTML = '<div><h2>组件内标题</h2><button id="sb">阴影按钮</button><span id="so"></span></div>';
    r.getElementById('sb').onclick = () => { r.getElementById('so').textContent = '阴影已点击'; }; }
});
</script></body></html>`

const big = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：大页面</title></head><body><h1>大页面</h1>${
  Array.from({ length: 100 }, (_, i) => `<p>第 ${i} 段：${'这是一段很长的文字，用来把页面撑大，测试预算截断和续读。'.repeat(3)}</p><a href="/big?id=${i}">链接 ${i}</a>`).join('\n')
}</body></html>`

const dialog = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：弹窗</title></head>
<body><h1>弹窗测试</h1><button id="d">弹窗</button><p id="after">还没点</p>
<script>document.getElementById('d').onclick = () => { alert('这是一个提示框'); document.getElementById('after').textContent = '弹窗已关闭'; };</script></body></html>`

const download = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：下载</title></head>
<body><h1>下载测试</h1><a id="dl" href="/file.txt" download="hello.txt">下载文件</a><p>点击链接下载一个文本文件</p></body></html>`

const danger = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：敏感操作</title></head>
<body><h1>敏感操作</h1><button id="add">新增</button><button id="del">删除账户</button><p id="state">初始</p>
<script>
document.getElementById('add').onclick = () => { document.getElementById('state').textContent = '已新增'; };
document.getElementById('del').onclick = () => { document.getElementById('state').textContent = '已删除'; };
</script></body></html>`

const slow = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：延迟请求</title></head>
<body><h1>延迟请求</h1><button id="go">触发延迟请求</button><p id="out">等待中</p>
<script>
document.getElementById('go').onclick = async () => {
  document.getElementById('out').textContent = '请求中…';
  const r = await fetch('/slow-api');
  const t = await r.text();
  document.getElementById('out').textContent = '延迟完成：' + t;
};
</script></body></html>`

const editable = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：富文本</title></head>
<body><h1>富文本编辑</h1><div id="e" contenteditable="true" role="textbox" aria-label="可编辑区" style="border:1px solid #999;min-height:40px;padding:6px">输入…</div><p id="out">未提交</p><button id="b">检查</button>
<script>document.getElementById('b').onclick = () => { document.getElementById('out').textContent = '内容: ' + document.getElementById('e').innerText; };</script></body></html>`

const autoslow = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：自动延迟请求</title></head>
<body><h1>自动延迟请求</h1><p id="out">加载中</p>
<script>fetch('/slow-api').then(r => r.text()).then(t => { document.getElementById('out').textContent = '自动完成：' + t; });</script></body></html>`

const longtext = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：长文本</title></head><body><h1>长文本</h1>${Array.from({ length: 120 }, (_, i) => `<p>第 ${i} 段：为了测试游标续读而写成很长的一段说明文字，段落编号 ${i}，确保每段文字足够长。</p>`).join('')}<a href="/s1">回到简单页</a></body></html>`

const table = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：表格</title></head>
<body><h1>价格表</h1><table id="prices"><caption>服务价格</caption><thead><tr><th>服务</th><th>价格</th><th>备注</th></tr></thead><tbody>
<tr><td>基础版</td><td>¥10</td><td>个人</td></tr><tr><td>专业版</td><td>¥99</td><td>团队</td></tr><tr><td>企业版</td><td>¥999</td><td>定制</td></tr></tbody></table>
<p>说明：以上为月付价格。</p></body></html>`

const popup = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：弹窗</title></head>
<body><h1>弹窗测试</h1><button id="pop" onclick="window.open('/s2','_blank')">打开新窗口</button><a id="blank" href="/s2" target="_blank">新标签链接</a></body></html>`

const navPage = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：拖拽与双击</title></head>
<body><h1>拖拽测试</h1><div id="zone" style="width:200px;height:200px;background:#ddd" ondragover="event.preventDefault()" ondrop="document.getElementById('out').textContent='dropped'">拖放区</div>
<div id="out">初始状态</div>
<button id="dbl" ondblclick="document.getElementById('out').textContent='dblclicked'">双击我</button>
<div id="ctx" style="width:120px;height:40px;background:#eee" oncontextmenu="event.preventDefault();document.getElementById('out').textContent='contextmenu'">右键我</div>
<div style="height:2000px"></div><p id="bottom">底部文字</p>
</body></html>`

const pages: Record<string, string> = {
  '/s1': s1, '/s2': s2, '/spa': spa, '/form': form, '/list': list, '/frame': frame, '/frame-inner': frameInner,
  '/shadow': shadow, '/big': big,
  '/frame-submit': `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：iframe 提交</title></head><body><h1>iframe 已提交</h1><p>query=${''}</p></body></html>`,
  '/item': `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：条目</title></head><body><h1>条目页</h1><a href="/list">返回列表</a></body></html>`,
  '/dialog': dialog,
  '/download': download,
  '/danger': danger,
  '/slow': slow,
  '/longtext': longtext,
  '/autoslow': autoslow,
  '/editable': editable,
  '/table': table,
  '/popup': popup,
  '/nav': navPage,
}



const server: ReturnType<typeof Bun.serve> = Bun.serve({
  hostname: '127.0.0.1',
  port: PORT,
  fetch(req) {
    const u = new URL(req.url)
    if (u.pathname === '/slow-api') {
      return new Promise((resolve) => setTimeout(() => resolve(new Response('ok', { headers: { 'content-type': 'text/plain' } })), 800))
    }
    if (u.pathname === '/file.txt') {
      return new Response('hello from ai-browser fixture\n', { headers: { 'content-type': 'text/plain; charset=utf-8', 'content-disposition': 'attachment; filename="hello.txt"' } })
    }
    // 跨域 iframe（OOPIF）夹具：宿主用 127.0.0.1，iframe 用 localhost（不同 origin → 独立 renderer 进程）
    if (u.pathname === '/oopif' || u.pathname === '/oopif-inner') {
      const port = server.port
      const origin = `http://localhost:${port}`
      if (u.pathname === '/oopif') {
        return new Response(`<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：跨域 iframe</title></head><body><h1>外页</h1><iframe id="f" name="inn" src="${origin}/oopif-inner" width="420" height="220" style="border:1px solid #999"></iframe><p id="outer-out">外页状态：初始</p></body></html>`, { headers: { 'content-type': 'text/html; charset=utf-8' } })
      }
      return new Response(`<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：跨域子页</title></head><body style="margin:8px"><h2>跨域子页</h2><button id="b" onclick="document.getElementById('out').textContent='内层已点击'">内层按钮</button><input id="i" placeholder="内层输入" aria-label="内层输入框"><p id="out">内层状态：初始</p></body></html>`, { headers: { 'content-type': 'text/html; charset=utf-8' } })
    }
    const body = pages[u.pathname]
    if (!body) return new Response('not found', { status: 404 })
    if (u.pathname === '/frame-submit') {
      return new Response(body.replace('query=', `查询：${u.searchParams.get('q') ?? ''}`), { headers: { 'content-type': 'text/html; charset=utf-8' } })
    }
    return new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8' } })
  },
})
console.log(JSON.stringify({ port: server.port, url: `http://127.0.0.1:${server.port}` }))
