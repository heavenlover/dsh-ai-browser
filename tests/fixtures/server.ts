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

// v0.5 夹具页面：/styled（带样式表 + 资源）与 /console（控制台/异常）、/storage（读写 localStorage）
// v0.5 动作测试夹具：/async-btn（点击后 1s 出现 #later）与 /typing（记录 input 事件次数）
const asyncBtn = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：异步按钮</title></head>
<body><h1>异步按钮</h1><button id="go" onclick="setTimeout(function(){ var b = document.createElement('button'); b.id = 'later'; b.textContent = '后来才出现'; b.onclick = function(){ document.getElementById('res').textContent = 'later-clicked' }; document.body.appendChild(b); document.getElementById('res').textContent = 'later-visible' }, 900)">开始</button><p id="res">初始</p></body></html>`

const typing = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：逐字输入</title></head>
<body><h1>逐字输入</h1><input id="t" aria-label="打字框" placeholder="在这里输入"><p id="ev">input 事件 0 次</p>
<script>var n = 0; document.getElementById('t').addEventListener('input', function(){ n++; document.getElementById('ev').textContent = 'input 事件 ' + n + ' 次'; });</script></body></html>`

const styled = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：带样式</title>
<style>
  #sb { color: rgb(220, 20, 60); background-color: rgb(255, 240, 200); padding: 6px 12px; border: 1px solid rgb(0, 0, 0); }
  .box { display: flex; gap: 4px; }
</style></head>
<body><h1>样式页面</h1><div class="box"><button id="sb">样式按钮</button><span id="st">文本</span></div>
<img src="/pixel.png" alt="像素" width="1" height="1"><script src="/fixture.js"></script></body></html>`

const consolePage = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：控制台</title></head>
<body><h1>控制台页面</h1><button id="emit" onclick="console.error('err-from-click'); console.log('log-from-click'); setTimeout(function(){ throw new Error('boom-from-click') }, 0)">触发</button>
<script>console.log('on-load-log');</script></body></html>`

const storagePage = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：存储</title></head>
<body><h1>存储页面</h1><p id="out">未读</p><script>localStorage.setItem('preset','preset-value'); document.getElementById('out').textContent = '预置 ' + localStorage.getItem('preset');</script></body></html>`

// v0.5 网络可控性夹具：/api-page（点击按钮 fetch /api/json）与 /net-page
const apiPage = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：API 页面</title></head>
<body><h1>API 页面</h1><button id="go" onclick="fetch('/api/json').then(function(r){ return r.json() }).then(function(j){ document.getElementById('out').textContent = JSON.stringify(j) }).catch(function(e){ document.getElementById('out').textContent = 'fetch 失败: ' + e.message })">拉取</button><p id="out">初始</p></body></html>`

// v0.5 媒体夹具：/media-page（audio + img + data-src；点击按钮播放带签名 URL 的 mp3）
const mediaPage = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：媒体页面</title></head>
<body><h1>媒体页面</h1>
<audio id="au" controls src="/d/本地/music/Blueming-IU.mp3?sign=abc123" preload="none"></audio>
<img id="im" src="/pixel.png" alt="像素图">
<video id="vi" src="/video/movie.mp4" width="160" height="90"></video>
<div data-src="/d/本地/music/Always Online-林俊杰.mp3?sign=zzz">延迟音频</div>
<button id="play" onclick="var a=document.getElementById('au'); a.play().catch(function(){}); var b=new Audio('/d/本地/music/Always Online-林俊杰.mp3?sign=zzz'); window.__b=b;">播放</button>
<p id="out">初始</p></body></html>`

// v0.6 表单夹具：/signup（label/for、placeholder-only、aria-label、required email、password、OTP、select(label≠value)、radio、checkbox 同意；提交时校验，不通过则 [role=alert]+aria-invalid，通过则跳 /signup-ok）
const signup = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：注册表单</title>
<style>body{font-family:sans-serif;margin:24px} .err{color:#c00} .captcha{font-size:11px;display:inline-block;border:1px solid #ccc;padding:2px}</style></head>
<body><h1>注册</h1>
<form id="signup-form" name="signup" action="/signup-ok" method="get" novalidate>
  <div><label for="email">邮箱 <span aria-hidden="true">*</span>:</label><input id="email" name="email" type="email" required></div>
  <div><input name="nickname" placeholder="昵称（可选）"></div>
  <div><input name="phone" aria-label="手机号码" type="tel"></div>
  <div><label>密码：<input name="password" type="password" required></label></div>
  <div><label for="otp">短信验证码：</label><input id="otp" name="otp" autocomplete="one-time-code" maxlength="6"></div>
  <div><label for="city">城市：</label><select id="city" name="city" required>
    <option value="">请选择</option><option value="bj">北京 Beijing</option><option value="sh">上海 Shanghai</option><option value="sz">深圳 Shenzhen</option>
  </select></div>
  <fieldset><legend>性别</legend><label><input type="radio" name="gender" value="f"> 女</label><label><input type="radio" name="gender" value="m"> 男</label></fieldset>
  <div><label><input id="agree" name="agree" type="checkbox"> 同意《用户协议》</label></div>
  <div id="form-msg" role="alert" style="display:none" class="err"></div>
  <div id="otp-hint"></div>
  <div class="captcha" id="captcha-box">我不是机器人</div>
  <button type="submit" id="submit-btn">注册</button>
</form>
<p id="signup-status">初始</p>
<div style="position:fixed;left:0;right:0;bottom:0;background:#ffe;border-top:1px solid #cc9;padding:8px" id="cookie-banner">
  我们使用 Cookie 改善体验。<button type="button" id="cookie-accept" onclick="this.parentNode.remove()">接受全部</button><button type="button" onclick="this.parentNode.remove()">仅必要</button></div>
<script>
document.getElementById('signup-form').addEventListener('submit', function(ev){
  ev.preventDefault();
  var email = document.getElementById('email'); var pw = document.querySelector('input[name=password]'); var city = document.getElementById('city'); var agree = document.getElementById('agree');
  var msg = document.getElementById('form-msg'); msg.style.display = 'none'; msg.textContent = '';
  email.setAttribute('aria-invalid', 'false');
  email.setCustomValidity('');
  var ok = true;
  if (!/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(email.value)) { email.setCustomValidity('请输入有效的邮箱地址'); email.setAttribute('aria-invalid', 'true'); ok = false; }
  if (!pw.value) { ok = false; }
  if (!city.value) { ok = false; }
  if (!agree.checked) { ok = false; }
  if (!ok) { msg.textContent = '请检查标红的字段后重试'; msg.style.display = 'block'; document.getElementById('signup-status').textContent = '校验失败'; return; }
  location.href = '/signup-ok?email=' + encodeURIComponent(email.value) + '&city=' + encodeURIComponent(city.value);
});
</script></body></html>`
const signupOk = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：注册成功</title></head><body><h1>注册成功</h1><p id="ok-msg">欢迎加入</p><a href="/signup">返回</a></body></html>`
const cookiesPage = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：Cookie 同意条</title></head><body><h1>内容页</h1><p>正文内容。</p>
<div id="consent" style="position:fixed;bottom:0;left:0;right:0;background:#222;color:#fff;padding:10px">我们使用 Cookie 和类似技术来提供和改进服务。请阅读隐私政策并选择。<button id="c-ok">接受全部</button><button id="c-no">仅必要</button><button id="c-set">设置</button></div></body></html>`

// v0.6 语义定位器夹具：/rerender（按钮把整个区域 DOM 替换后，同 role/name 的按钮仍在；还包含两个同名「删除」按钮与一个 aria-label 无文本图标按钮）
const rerender = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：重渲染</title></head><body>
<h1>重渲染</h1>
<div id="zone">
  <button id="reborn" type="button" data-act="reborn">重新渲染</button>
  <button id="save" data-testid="save-btn" type="button" data-act="save" aria-label="保存">💾</button>
  <button id="save2" type="button" data-act="save" aria-label="保存">💾</button>
  <button class="del" type="button" data-act="del1">删除</button>
  <button class="del" type="button" data-act="del2">删除</button>
  <input id="q" placeholder="搜索">
  <a href="/s1" id="more" data-act="more">了解更多</a>
</div>
<p id="reborn-msg">未点</p><p id="save-msg">未保存</p><p id="del-msg">未删</p><p id="q-msg">未输入</p>
<button id="do-rerender" type="button">替换 DOM</button>
<p id="rerendered">未重渲染</p><p id="async-msg">无</p><button id="async-go" type="button">稍后出现</button>
<p id="form-msg2">未提交</p><button id="late2" type="button" style="display:none">隐藏按钮</button>
<input id="email" placeholder="邮箱" type="email" aria-label="邮箱">
<select id="city" aria-label="城市"><option value="">请选择</option><option value="bj">北京 Beijing</option><option value="sh">上海 Shanghai</option></select>
<input id="agree" type="checkbox"><label for="agree">同意</label>
<p id="f-msg"></p>
<script>
window.__n = 0;
function setText(id, t) { document.getElementById(id).textContent = t; }
document.getElementById('zone').addEventListener('click', function(ev) {
  var b = ev.target.closest ? ev.target.closest('[data-act]') : null; if (!b) return;
  var a = b.getAttribute('data-act');
  if (a === 'reborn') setText('reborn-msg', '点击生效 ' + (++window.__n));
  else if (a === 'save') setText('save-msg', '已保存');
  else if (a === 'del1') setText('del-msg', '删了第一个');
  else if (a === 'del2') setText('del-msg', '删了第二个');
  else if (a === 'more') ev.preventDefault();
});
document.getElementById('zone').addEventListener('input', function(ev) { if (ev.target.id === 'q') setText('q-msg', '输入：' + ev.target.value); });
document.getElementById('do-rerender').addEventListener('click', function() {
  var z = document.getElementById('zone');
  z.innerHTML = '<button id="reborn2" type="button" data-act="reborn">重新渲染</button>' +
    '<button type="button" data-act="save" aria-label="保存">💾</button>' +
    '<button class="del" type="button" data-act="del1">删除</button>' +
    '<button class="del" type="button" data-act="del2">删除</button>' +
    '<input placeholder="搜索">' +
    '<a href="/s1" data-act="more">了解更多</a>';
  setText('rerendered', '已重渲染');
});
document.getElementById('async-go').addEventListener('click', function() {
  setTimeout(function() {
    var b = document.createElement('button'); b.textContent = '后来才出现的按钮'; b.id = 'late'; b.type = 'button';
    b.addEventListener('click', function() { setText('async-msg', '异步按钮已点') });
    document.body.appendChild(b);
  }, 700);
});
document.getElementById('late2').addEventListener('click', function() { setText('form-msg2', '隐藏按钮已点') });
</script>
</body></html>`

// v0.6 抽取夹具：/product（JSON-LD Product + 一条坏 JSON-LD + OG/Twitter meta + RSS link + 3x3 表格 + 两个商品卡片）
const product = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>夹具：商品页</title>
<meta name="description" content="一个用于测试抽取的商品页面">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="canonical" href="/product">
<link rel="alternate" type="application/rss+xml" title="Feed" href="/feed.xml">
<link rel="alternate" hreflang="en" href="/product?lang=en">
<link rel="icon" href="/pixel.png">
<meta property="og:title" content="测试商品">
<meta property="og:image" content="https://example.com/og.png">
<meta property="og:type" content="product">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"机械键盘","offers":{"@type":"Offer","price":"399.00","priceCurrency":"CNY"},"aggregateRating":{"@type":"AggregateRating","ratingValue":"4.6","reviewCount":"128"}}</script>
<script type="application/ld+json">{ this is not json </script>
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebSite","name":"测试站"},{"@type":"BreadcrumbList","itemListElement":[{"position":1,"name":"首页"}]}]}</script>
</head><body><h1>测试商品</h1>
<div class="cards">
  <div class="card"><h3 class="title">键盘</h3><span class="price">¥12.50</span><a class="buy" href="/buy?sku=K1">购买</a></div>
  <div class="card"><h3 class="title">鼠标</h3><span class="price">¥88.00</span><a class="buy" href="/buy?sku=M2">购买</a></div>
</div>
<table id="spec"><caption>规格</caption><thead><tr><th>参数</th><th>值</th><th>备注</th></tr></thead><tbody><tr><td>连接</td><td>蓝牙</td><td>双模</td></tr><tr><td>重量</td><td>520g</td><td>含电池</td></tr></tbody></table>
<p>正文：这是一个测试商品页面。</p></body></html>`

// v0.6 验证夹具：/verify（按钮出 console.error、请求 500、保存成功；页面初始干净）
const verifyPage = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：验证</title></head><body>
<h1>验证页面</h1>
<button id="err" type="button" onclick="console.error('boom')">出个错</button>
<button id="bad" type="button" onclick="fetch('/api/500').catch(function(){})">坏请求</button>
<button id="save" type="button" onclick="fetch('/api/save').then(function(r){ return r.json() }).then(function(){ var li=document.createElement('li'); li.textContent='已保存'; document.getElementById('items').appendChild(li); document.getElementById('status').textContent='已保存' })">保存</button>
<button id="slow-save" type="button" onclick="setTimeout(function(){ document.getElementById('late-msg').textContent='稍后才好' }, 400)">慢保存</button>
<ul id="items"></ul>
<p id="status">未保存</p><p id="late-msg">未出现</p>
<button id="clean" type="button" onclick="location.href='/verify?clean=1'">干净页</button>
</body></html>`

const pages: Record<string, string> = {
  '/signup': signup, '/signup-ok': signupOk, '/cookies': cookiesPage, '/rerender': rerender, '/product': product, '/verify': verifyPage,
  '/s1': s1, '/s2': s2, '/spa': spa, '/form': form, '/list': list, '/frame': frame, '/frame-inner': frameInner,
  '/shadow': shadow, '/big': big,
  '/frame-submit': `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：iframe 提交</title></head><body><h1>iframe 已提交</h1><p>query=${''}</p></body></html>`,
  '/item': `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>夹具：条目</title></head><body><h1>条目页</h1><a href="/list">返回列表</a></body></html>`,
  '/dialog': dialog,
  '/download': download,
  '/danger': danger,
  '/slow': slow, '/styled': styled, '/async-btn': asyncBtn, '/typing': typing, '/api-page': apiPage, '/console': consolePage, '/storage': storagePage, '/media-page': mediaPage,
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
    if (u.pathname === '/api/json') {
      return new Response(JSON.stringify({ ok: true, source: 'real', items: ['a', 'b', 'c'] }), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } })
    }
    if (u.pathname === '/slow-api') {
      return new Promise((resolve) => setTimeout(() => resolve(new Response('ok', { headers: { 'content-type': 'text/plain' } })), 800))
    }
    if (u.pathname === '/api/500') {
      return new Response(JSON.stringify({ ok: false, error: 'boom' }), { status: 500, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } })
    }
    if (u.pathname === '/api/save') {
      return new Response(JSON.stringify({ ok: true, saved: true }), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } })
    }
    if (u.pathname === '/feed.xml') {
      return new Response('<?xml version="1.0"?><rss version="2.0"><channel><title>测试新闻源</title><item><title>条目一</title><link>/a</link></item></channel></rss>', { headers: { 'content-type': 'application/rss+xml; charset=utf-8' } })
    }
    if (u.pathname.startsWith('/d/') || u.pathname.startsWith('/video/')) {
      // 媒体直链夹具：/d/本地/music/Blueming-IU.mp3?sign=abc123 等（无真实音频内容，只回假字节）
      const name = decodeURIComponent(u.pathname.split('/').pop() || 'media')
      if (/\.(mp4|webm|mov)$/i.test(name)) return new Response(Buffer.from([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70]), { headers: { 'content-type': 'video/mp4' } })
      return new Response(Buffer.from([0x49, 0x44, 0x33, 0x04, 0, 0, 0, 0, 0, 0]), { headers: { 'content-type': 'audio/mpeg' } })
    }
    if (u.pathname === '/pixel.png') {
      // 1x1 透明 PNG
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')
      return new Response(png, { headers: { 'content-type': 'image/png', 'cache-control': 'no-store' } })
    }
    if (u.pathname === '/fixture.js') {
      return new Response('window.__fixtureLoaded = true;', { headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-store' } })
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
