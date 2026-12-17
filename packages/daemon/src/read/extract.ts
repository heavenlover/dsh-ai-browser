/**
 * 页面级辅助方法：read / find / shot / wait / eval / net / events。
 * 都基于原始 CDP（Runtime.evaluate 在隔离世界或主世界）与已采集的页面模型。
 */

/** 提取正文文本（text 模式）：去掉脚本/样式，按块级元素换行。 */
export const EXTRACT_TEXT_FN = String.raw`(sel) => {
  const root = sel ? findDeep(sel) : document.body;
  if (!root) return '';
  const SKIP = new Set(['SCRIPT','STYLE','NOSCRIPT','TEMPLATE','SVG']);
  const BLOCK = new Set(['P','DIV','SECTION','ARTICLE','MAIN','HEADER','FOOTER','ASIDE','NAV','H1','H2','H3','H4','H5','H6','LI','TR','BLOCKQUOTE','PRE','DT','DD','FIGCAPTION','CAPTION','TABLE','UL','OL','DL','FORM','FIELDSET']);
  const out = [];
  const T = (text) => { if (text) out.push(text) };
  const walk = (node) => {
    if (node.nodeType === 3) { const t = node.nodeValue.replace(/\s+/g, ' '); if (t.trim()) T(t); return; }
    if (node.nodeType !== 1) return;
    const tag = node.tagName;
    if (SKIP.has(tag)) return;
    const cs = getComputedStyle(node);
    if (cs.display === 'none' || cs.visibility === 'hidden') return;
    const block = BLOCK.has(tag);
    if (block) out.push('\n');
    const isBr = tag === 'BR';
    if (isBr) { out.push('\n'); return; }
    const kids = node.shadowRoot ? node.shadowRoot.childNodes : node.childNodes;
    for (const k of kids) walk(k);
    if (block) out.push('\n');
  };
  // selector support: __aib index is not available here in main world; accept a CSS selector string only
  const findDeep = () => null;
  walk(root);
  return out.join('').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}`

/** 提取链接列表。 */
export const EXTRACT_LINKS_FN = String.raw`(sel) => {
  const root = document.body;
  const out = [];
  const visit = (rootEl) => {
    const els = rootEl.querySelectorAll ? rootEl.querySelectorAll('a[href]') : [];
    for (const a of els) {
      const t = (a.innerText || a.getAttribute('aria-label') || a.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 100);
      const cs = getComputedStyle(a);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = a.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      out.push({ text: t || '(无文字)', href: a.href, target: a.getAttribute('target') || '' });
    }
    for (const el of rootEl.querySelectorAll ? rootEl.querySelectorAll('*') : []) if (el.shadowRoot) visit(el.shadowRoot);
  };
  visit(root);
  return out.slice(0, 300);
}`

/** 提取文章段落（articles 模式）：取 readable 的主要文本块。 */
export const EXTRACT_ARTICLES_FN = String.raw`() => {
  const candidates = [...document.querySelectorAll('article, main, [role="main"], .post, .content, .entry-content, .article')];
  const root = candidates.find(c => { const r = c.getBoundingClientRect(); return r.width > 200 && (c.innerText || '').length > 200 }) || document.body;
  const ps = [...root.querySelectorAll('h1,h2,h3,h4,p,li,blockquote,pre')]
    .filter(el => { const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (el.innerText || '').trim().length > 0 })
    .map(el => ({ tag: el.tagName.toLowerCase(), text: el.innerText.trim().replace(/\s+/g, ' ') }));
  // 去重（嵌套元素内文本重复）
  const seen = new Set();
  return ps.filter(x => { const k = x.text.slice(0, 80); if (seen.has(k)) return false; seen.add(k); return true }).slice(0, 200);
}`

/** 在已采集的页面模型里按文本搜索（语义搜索：名称/文本包含 query，大小写不敏感，按精确>前缀>包含排序）。 */
export function findInElements(
  elements: Array<{ i: number; role: string; name: string; text?: string; interactive?: boolean; isText?: boolean; frameId: string; framePath?: string }>,
  query: string,
  limit = 10,
): Array<{ ref: string; role: string; name: string; context?: string }> {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const scored = elements
    .map((e) => {
      const name = (e.name || '').toLowerCase()
      const text = (e.text || '').toLowerCase()
      let score = 0
      if (name === q) score = 100
      else if (name.startsWith(q)) score = 80
      else if (name.includes(q)) score = 60
      else if (text.includes(q)) score = 40
      if (score && e.interactive) score += 10
      if (score && e.role === 'link') score += 5
      return { e, score }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
  return scored.map(({ e }) => ({
    ref: `@e${e.i + 1}`,
    role: e.role,
    name: e.name,
    context: e.isText && e.text ? e.text.replace(/\s+/g, ' ').slice(0, 120) : undefined,
  }))
}
