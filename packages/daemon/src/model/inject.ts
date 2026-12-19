/**
 * 页面特征采集（隔离世界注入）。
 *
 * 设计（2026-12 修订）：
 *  - 注入脚本一次遍历文档（含 open shadow root），按 DOM 顺序为每个元素记录一个描述符，
 *    并把下标挂在元素的 expando 上（expando 属于隔离世界，主世界不可见，不进 DOM 属性，不改页面行为）。
 *  - 关闭 ShadowDOM 边界：shadow root 里的元素同样有描述符，靠 deep 遍历找回。
 *  - 不直接跨 iframe：iframe 由调用方对每个 frame 分别 evaluate 后按 frameId 归并。
 */
export const INJECT_FN = String.raw`(gen, stamp) => {
  const MAX = 4000;
  const INTERACTIVE_ROLES = new Set(['button','link','textbox','searchbox','combobox','listbox','option','checkbox','radio','switch','slider','spinbutton','menuitem','menuitemcheckbox','menuitemradio','tab','treeitem','gridcell']);
  const INTERACTIVE_TAGS = new Set(['A','BUTTON','INPUT','SELECT','TEXTAREA','SUMMARY','OPTION']);
  const TEXT_TAGS = new Set(['P','H1','H2','H3','H4','H5','H6','LI','DT','DD','BLOCKQUOTE','PRE','CODE','CAPTION','FIGCAPTION','TD','TH','TR','ARTICLE','SECTION','NAV','MAIN','ASIDE','HEADER','FOOTER','FORM','TABLE','UL','OL','DL']);
  const LANDMARKS = new Set(['main','navigation','banner','contentinfo','complementary','search','form','region','dialog','alertdialog']);
  const SKIP = new Set(['SCRIPT','STYLE','NOSCRIPT','TEMPLATE','META','LINK','HEAD']);

  const visible = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    // 1px 追踪像素
    if (r.width <= 1 && r.height <= 1) return false;
    return true;
  };

  const accName = (el) => {
    const aria = el.getAttribute('aria-label');
    if (aria && aria.trim()) return aria.trim().slice(0, 200);
    const lb = el.getAttribute('aria-labelledby');
    if (lb) {
      const t = lb.split(/\s+/).map(id => document.getElementById(id)).filter(Boolean).map(n => (n.innerText || '').trim()).filter(Boolean).join(' ');
      if (t) return t.slice(0, 200);
    }
    if (el.labels && el.labels.length) {
      const t = [...el.labels].map(l => (l.innerText || '').trim()).filter(Boolean).join(' ');
      if (t) return t.slice(0, 200);
    }
    if (el.tagName === 'INPUT' && ['button','submit','reset'].includes(el.type)) return (el.value || '').slice(0, 200);
    const tag = el.tagName;
    if (tag === 'A' || tag === 'BUTTON' || tag === 'SUMMARY') {
      const t = (el.innerText || '').trim();
      if (t) return t.split('\n')[0].slice(0, 200);
      const img = el.querySelector && el.querySelector('img[alt]');
      if (img && img.getAttribute('alt')) return img.getAttribute('alt').trim().slice(0, 200);
      const tit = el.getAttribute('title');
      if (tit) return tit.trim().slice(0, 200);
      return '';
    }
    const ph = el.getAttribute('placeholder');
    const tit = el.getAttribute('title');
    if (el.children.length === 0) {
      const t = (el.innerText || el.textContent || '').trim();
      if (t && t.length <= 200) return t;
    }
    if (ph) return ph;
    if (tit) return tit.trim().slice(0, 200);
    const img = el.querySelector && el.querySelector('img[alt]');
    if (img && img.getAttribute('alt')) return img.getAttribute('alt').trim().slice(0, 200);
    const t = (el.innerText || '').trim();
    return t ? t.split('\n')[0].slice(0, 200) : '';
  };

  const roleOf = (el) => {
    const explicit = el.getAttribute('role');
    if (explicit) return explicit.trim().toLowerCase();
    const tag = el.tagName;
    if (tag === 'A' && el.hasAttribute('href')) return 'link';
    if (tag === 'BUTTON') return 'button';
    if (tag === 'INPUT') {
      const t = (el.type || 'text').toLowerCase();
      if (t === 'checkbox') return 'checkbox';
      if (t === 'radio') return 'radio';
      if (t === 'submit' || t === 'button' || t === 'reset' || t === 'image') return 'button';
      if (t === 'range') return 'slider';
      if (t === 'number') return 'spinbutton';
      if (t === 'search') return 'searchbox';
      if (t === 'hidden') return 'hidden';
      return 'textbox';
    }
    if (tag === 'TEXTAREA') return 'textbox';
    if (tag === 'SELECT') return el.multiple ? 'listbox' : 'combobox';
    if (tag === 'OPTION') return 'option';
    if (/^H[1-6]$/.test(tag)) return 'heading';
    if (tag === 'IMG') return 'image';
    if (tag === 'NAV') return 'navigation';
    if (tag === 'MAIN') return 'main';
    if (tag === 'HEADER') return 'banner';
    if (tag === 'FOOTER') return 'contentinfo';
    if (tag === 'ASIDE') return 'complementary';
    if (tag === 'FORM') return 'form';
    if (tag === 'TABLE') return 'table';
    if (tag === 'TR') return 'row';
    if (tag === 'TD' || tag === 'TH') return 'cell';
    if (tag === 'DIALOG') return 'dialog';
    if (tag === 'SUMMARY') return 'button';
    if (tag === 'IFRAME') return 'iframe';
    if (tag === 'P') return 'paragraph';
    if (tag === 'LI') return 'listitem';
    if (tag === 'BLOCKQUOTE') return 'blockquote';
    if (tag === 'PRE' || tag === 'CODE') return 'code';
    if (tag === 'FIGCAPTION' || tag === 'CAPTION') return 'caption';
    if (tag === 'UL' || tag === 'OL') return 'list';
    if (tag === 'DL') return 'list';
    if (tag === 'DT') return 'term';
    if (tag === 'DD') return 'definition';
    if (['SPAN','STRONG','B','EM','I','SMALL','MARK','TIME','ABBR','CITE','Q','SUB','SUP','KBD','SAMP','VAR','U','S','INS','DEL','BDI','BDO'].includes(tag)) return 'text';
    return 'generic';
  };

  const out = [];
  const visit = (root, owner) => {
    // 深度优先、文档顺序
    const children = [];
    if (root.shadowRoot && root.shadowRoot.children) {
      for (const c of root.shadowRoot.children) children.push(c);
    } else if (root.children) {
      for (const c of root.children) children.push(c);
    }
    for (const el of children) {
      if (out.length >= MAX) return;
      if (SKIP.has(el.tagName)) continue;
      let myOwner = owner;
      const tag = el.tagName;
      let role = roleOf(el);
      // 未显式标注 role 的容器（div/section/main…）不当作有意义的独立节点：其文本由子节点表达，
      // 否则整段正文会被重复多次、撑爆 token。显式 role="region|dialog|alert|form|navigation" 等保留。
      const explicitRole = el.getAttribute('role');
      const INLINE_TEXT_TAGS = ['SPAN','STRONG','B','EM','I','SMALL','MARK','LABEL','TIME','ABBR','CITE','Q','SUB','SUP','KBD','SAMP','VAR','U','S','INS','DEL','BDI','BDO'];
      const opaque = !explicitRole && ['DIV','SECTION','ARTICLE','HEADER','FOOTER','ASIDE','MAIN','NAV','UL','OL','DL','TABLE','TBODY','TR'].includes(tag);
      const tabindex = el.getAttribute('tabindex');
      const contentEditable = el.getAttribute('contenteditable') === '' || el.getAttribute('contenteditable') === 'true';
      const interactive = INTERACTIVE_TAGS.has(tag) || INTERACTIVE_ROLES.has(role) || (tabindex !== null && tabindex !== '-1') ||
        el.hasAttribute('onclick') || contentEditable || (el.tagName === 'LABEL' && el.htmlFor) ||
        ['dialog','alertdialog'].includes(role);
      const isText = (TEXT_TAGS.has(tag) || role === 'heading' || role === 'text') && !interactive;
      const isLandmark = (LANDMARKS.has(role) && !opaque) || role === 'heading' || role === 'image' || role === 'table' || role === 'row' || role === 'cell';
      if (visible(el)) {
        const r = el.getBoundingClientRect();
        const extra = {};
        if (tag === 'A') {
          extra.href = el.getAttribute('href') || '';
          if (el.getAttribute('target')) extra.target = el.getAttribute('target');
        }
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
          const t = (el.type || tag.toLowerCase()).toLowerCase();
          extra.inputType = t;
          if (t === 'password') extra.value = '••••'; else extra.value = (el.value || '').slice(0, 200);
          if (el.getAttribute('placeholder')) extra.placeholder = el.getAttribute('placeholder');
          if (el.required) extra.required = true;
          if (el.disabled) extra.disabled = true;
          if (el.readOnly) extra.readonly = true;
          if (t === 'checkbox' || t === 'radio') extra.checked = !!el.checked;
          if (tag === 'SELECT') extra.options = [...el.options].slice(0, 40).map(o => ({ value: o.value, label: (o.label || o.textContent || '').trim(), selected: o.selected }));
        }
        if (tag === 'BUTTON' || tag === 'SUMMARY') { if (el.disabled) extra.disabled = true; }
        if (el.getAttribute('aria-expanded')) extra.expanded = el.getAttribute('aria-expanded');
        if (el.getAttribute('aria-selected')) extra.selected = el.getAttribute('aria-selected');
        if (el.getAttribute('aria-haspopup')) extra.haspopup = el.getAttribute('aria-haspopup');
        if (el.getAttribute('aria-checked')) extra.checked = el.getAttribute('aria-checked') === 'true';
        if (tag === 'IFRAME') extra.src = el.getAttribute('src') || '';
        if (tag === 'IMG') extra.alt = el.getAttribute('alt') || '';
        const text = isText ? (el.innerText || '').trim() : '';
        const meaningful = interactive || isText || isLandmark || role === 'dialog' || role === 'alertdialog' || (tag === 'TD' || tag === 'TH');
        if (meaningful && !opaque) {
          const idx = out.length;
          const d = { i: idx, tag, role, name: accName(el), interactive, isText, landmark: isLandmark && !interactive,
            rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
            owner: owner === undefined ? -1 : owner,
            extra };
          if (contentEditable) d.extra.contentEditable = true;
          if (contentEditable) d.extra.value = (el.innerText || el.textContent || '').trim().replace(/s+/g, ' ').slice(0, 200);
          if (isText) d.text = text;
          // 容器的 name 不应等于其整段正文（避免与文本块重复、过长）
          if (!interactive && d.name.length > 80) d.name = d.name.slice(0, 80) + "…";
          if (/^H[1-6]$/.test(tag)) d.headingLevel = Number(tag[1]);
          if (tag === 'IMG') d.text = extra.alt || '';
          if (tag === 'DIALOG' || role === 'dialog') d.open = el.hasAttribute('open');
          out.push(d);
          // stamp=false：只读采集（diff / find），不能覆盖快照写入的代际号。
          if (stamp !== false) { el.__aib = idx; el.__aibg = gen; }
          myOwner = idx;
        }
      }
      visit(el, myOwner);
    }
  };
  visit(document.documentElement, -1);
  return out;
}`

/**
 * 语义定位器（U23）：在隔离世界里按 Locator 找元素，返回元素对象（objectId）或候选描述符。
 * 与 INJECT_FN 共用同一份 roleOf / accName 口径（文本常量拼接注入）；不写 expando、不改代际号。
 * 参数：loc（Locator）, gen（当前快照代际号，仅用于候选描述 stale 标记）
 */
export const LOCATE_FN = String.raw`(loc, gen) => {
  const INTERACTIVE_ROLES = new Set(['button','link','textbox','searchbox','combobox','listbox','option','checkbox','radio','switch','slider','spinbutton','menuitem','menuitemcheckbox','menuitemradio','tab','treeitem','gridcell']);
  const accName = (el) => {
    const aria = el.getAttribute('aria-label');
    if (aria && aria.trim()) return aria.trim().slice(0, 200);
    const lb = el.getAttribute('aria-labelledby');
    if (lb) {
      const t = lb.split(/\s+/).map(id => document.getElementById(id)).filter(Boolean).map(n => (n.innerText || '').trim()).filter(Boolean).join(' ');
      if (t) return t.slice(0, 200);
    }
    if (el.labels && el.labels.length) {
      const t = [...el.labels].map(l => (l.innerText || '').trim()).filter(Boolean).join(' ');
      if (t) return t.slice(0, 200);
    }
    if (el.tagName === 'INPUT' && ['button','submit','reset'].includes(el.type)) return (el.value || '').slice(0, 200);
    const tag = el.tagName;
    if (tag === 'A' || tag === 'BUTTON' || tag === 'SUMMARY') {
      const t = (el.innerText || '').trim();
      if (t) return t.split('\n')[0].slice(0, 200);
      const img = el.querySelector && el.querySelector('img[alt]');
      if (img && img.getAttribute('alt')) return img.getAttribute('alt').trim().slice(0, 200);
      const tit = el.getAttribute('title');
      if (tit) return tit.trim().slice(0, 200);
      return '';
    }
    const ph = el.getAttribute('placeholder');
    const tit = el.getAttribute('title');
    if (el.children.length === 0) {
      const t = (el.innerText || el.textContent || '').trim();
      if (t && t.length <= 200) return t;
    }
    if (ph) return ph;
    if (tit) return tit.trim().slice(0, 200);
    const img = el.querySelector && el.querySelector('img[alt]');
    if (img && img.getAttribute('alt')) return img.getAttribute('alt').trim().slice(0, 200);
    const t = (el.innerText || '').trim();
    return t ? t.split('\n')[0].slice(0, 200) : '';
  };
  const roleOf = (el) => {
    const explicit = el.getAttribute('role');
    if (explicit) return explicit.trim().toLowerCase();
    const tag = el.tagName;
    if (tag === 'A' && el.hasAttribute('href')) return 'link';
    if (tag === 'BUTTON') return 'button';
    if (tag === 'INPUT') {
      const t = (el.type || 'text').toLowerCase();
      if (t === 'checkbox') return 'checkbox';
      if (t === 'radio') return 'radio';
      if (t === 'submit' || t === 'button' || t === 'reset' || t === 'image') return 'button';
      if (t === 'range') return 'slider';
      if (t === 'number') return 'spinbutton';
      if (t === 'search') return 'searchbox';
      if (t === 'hidden') return 'hidden';
      return 'textbox';
    }
    if (tag === 'TEXTAREA') return 'textbox';
    if (tag === 'SELECT') return el.multiple ? 'listbox' : 'combobox';
    if (tag === 'OPTION') return 'option';
    if (/^H[1-6]$/.test(tag)) return 'heading';
    if (tag === 'IMG') return 'image';
    if (tag === 'NAV') return 'navigation';
    if (tag === 'MAIN') return 'main';
    if (tag === 'HEADER') return 'banner';
    if (tag === 'FOOTER') return 'contentinfo';
    if (tag === 'ASIDE') return 'complementary';
    if (tag === 'FORM') return 'form';
    if (tag === 'TABLE') return 'table';
    if (tag === 'TR') return 'row';
    if (tag === 'TD' || tag === 'TH') return 'cell';
    if (tag === 'DIALOG') return 'dialog';
    if (tag === 'SUMMARY') return 'button';
    if (tag === 'IFRAME') return 'iframe';
    if (tag === 'P') return 'paragraph';
    if (tag === 'LI') return 'listitem';
    if (tag === 'BLOCKQUOTE') return 'blockquote';
    if (tag === 'PRE' || tag === 'CODE') return 'code';
    if (tag === 'FIGCAPTION' || tag === 'CAPTION') return 'caption';
    if (tag === 'UL' || tag === 'OL') return 'list';
    if (tag === 'DL') return 'list';
    if (tag === 'DT') return 'term';
    if (tag === 'DD') return 'definition';
    if (['SPAN','STRONG','B','EM','I','SMALL','MARK','TIME','ABBR','CITE','Q','SUB','SUP','KBD','SAMP','VAR','U','S','INS','DEL','BDI','BDO'].includes(tag)) return 'text';
    return 'generic';
  };
  // —— 定位器（target）：动作时现算，不写 expando、不改快照代际号 ——
  const isVisible = (el) => {
    if (!el || el.nodeType !== 1) return false
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return false
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0
  }
  const norm = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim()
  const normL = (s) => norm(s).toLowerCase()
  const labelOf = (el) => {
    let t = ''
    if (el.labels && el.labels.length) t = [...el.labels].map(l => (l.innerText || l.textContent || '')).join(' ')
    if (!t) {
      const lb = el.getAttribute && el.getAttribute('aria-labelledby')
      if (lb) t = lb.split(/\s+/).map(id => document.getElementById(id)).filter(Boolean).map(n => (n.innerText || '').trim()).filter(Boolean).join(' ')
    }
    if (!t && el.getAttribute) t = el.getAttribute('aria-label') || ''
    return norm(t).replace(/[:：]\s*$/, '')
  }
  const matchText = (pat, actual) => {
    if (pat === undefined || pat === null || pat === '') return true
    const p = String(pat)
    const a = norm(actual)
    const re = p.match(/^\/(.+)\/([a-z]*)$/)
    if (re) { try { return new RegExp(re[1], re[2].includes('i') ? re[2] : re[2] + 'i').test(a) } catch { return false } }
    if (p.length > 2 && p.startsWith('=') && p.endsWith('=')) return a.toLowerCase() === p.slice(1, -1).trim().toLowerCase()
    if (p.length > 1 && p.startsWith('=')) return a.toLowerCase() === p.slice(1).trim().toLowerCase()
    return a.toLowerCase().includes(p.toLowerCase())
  }
  const tagTestId = (el) => el.getAttribute ? (el.getAttribute('data-testid') || el.getAttribute('data-test-id') || el.getAttribute('data-cy') || el.getAttribute('data-qa') || '') : ''
  const desc = (el) => {
    const r = el.getBoundingClientRect()
    return { role: roleOf(el), name: accName(el), tag: String(el.tagName || '').toLowerCase(), rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }, stale: el.__aibg !== gen }
  }
  if (loc.selector) {
    let els = []
    try { els = Array.from(document.querySelectorAll(loc.selector)) } catch (e) { return { errors: 'BAD_SELECTOR' } }
    els = els.filter(isVisible)
    const n = loc.nth === undefined || loc.nth === null ? els.length : 1
    if (els.length === 0) return { matches: [] }
    if (loc.nth !== undefined && loc.nth !== null) {
      const el = els[Number(loc.nth)]
      if (!el) return { matches: els.slice(0, 8).map(desc) }
    } else if (els.length > 1) return { matches: els.slice(0, 8).map(desc) }
    for (const el of els) {
      if (loc.role && roleOf(el) !== String(loc.role).toLowerCase()) continue
      if (loc.name && !matchText(loc.name, accName(el))) continue
      if (loc.label && !matchText(loc.label, labelOf(el))) continue
      if (loc.text && !matchText(loc.text, el.innerText || el.textContent || '')) continue
      if (loc.placeholder && !matchText(loc.placeholder, el.getAttribute('placeholder') || '')) continue
      if (loc.testid && tagTestId(el) !== String(loc.testid)) continue
      if (loc.nth === undefined || loc.nth === null) return { el }
      return { el }
    }
    return { matches: els.slice(0, 8).map(desc) }
  }
  const all = []
  const visit = (root) => {
    if (!root || all.length >= 6000) return
    if (root.nodeType === 1) {
      const tag = root.tagName
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'TEMPLATE' || tag === 'HEAD') return
      all.push(root)
    }
    const kids = root.shadowRoot && root.shadowRoot.children ? root.shadowRoot.children : root.children
    if (kids) for (const c of kids) visit(c)
  }
  visit(document.documentElement)
  const hits = []
  for (const el of all) {
    if (loc.role && roleOf(el) !== String(loc.role).toLowerCase()) continue
    if (loc.testid && tagTestId(el) !== String(loc.testid)) continue
    if (loc.placeholder && !matchText(loc.placeholder, el.getAttribute('placeholder') || '')) continue
    if (loc.label && !matchText(loc.label, labelOf(el))) continue
    if (loc.name && !matchText(loc.name, accName(el))) continue
    if (loc.text) {
      const own = (el.innerText || el.textContent || '').trim()
      if (!own || !matchText(loc.text, own)) continue
      // 取最内层：若子元素也命中 text 则跳过本元素
      let inner = false
      for (const c of Array.from(el.children || [])) {
        const ct = (c.innerText || c.textContent || '').trim()
        if (ct && matchText(loc.text, ct)) { inner = true; break }
      }
      if (inner) continue
    }
    if (!isVisible(el)) continue
    hits.push(el)
  }
  if (hits.length === 0) return { matches: [] }
  if (hits.length === 1) return { el: hits[0] }
  if (loc.nth !== undefined && loc.nth !== null) {
    const el = hits[Number(loc.nth)]
    return el ? { el } : { matches: hits.slice(0, 8).map(desc) }
  }
  return { matches: hits.slice(0, 8).map(desc), total: hits.length }
}`
/** 按 (idx, gen) 找回元素（含 shadow root 深遍历）。gen 是快照代际号：重渲染后的新元素没有旧的 gen → 判定旧 ref 失效。 */
export const FIND_BY_INDEX_FN = String.raw`(idx, gen) => {
  const visit = (root) => {
    if (root.__aib === idx && (gen === undefined || root.__aibg === gen)) return root;
    const kids = root.shadowRoot && root.shadowRoot.children ? root.shadowRoot.children : root.children;
    if (kids) for (const c of kids) { const r = visit(c); if (r) return r; }
    return null;
  };
  return visit(document.documentElement);
}`

/** 快照后清理 expando。 */
export const CLEANUP_FN = String.raw`() => {
  const visit = (root) => { if (root.__aib !== undefined) delete root.__aib;
    const kids = root.shadowRoot && root.shadowRoot.children ? root.shadowRoot.children : root.children;
    if (kids) for (const c of kids) visit(c); };
  visit(document.documentElement); return true;
}`

/**
 * 在全量描述符集合上为每个候选分配紧凑 ref（@eN），并把 idx 返还给动作层。
 * 纯函数，便于单测。
 */
export interface RawElement {
  i: number
  /** 最近一个进入模型的祖先元素下标（-1=顶层）；within 精确子树过滤用。 */
  owner?: number
  tag: string
  role: string
  name: string
  interactive: boolean
  isText: boolean
  landmark: boolean
  rect: { x: number; y: number; w: number; h: number }
  text?: string
  headingLevel?: number
  open?: boolean
  extra: Record<string, any>
}

export interface RefEntry {
  ref: string
  idx: number
  role: string
  name: string
  frameId: string
  framePath: string
  /** 跨域 iframe（OOPIF）的本地 frame key（ooN）；同进程 iframe 为 undefined。 */
  frameKey?: string
  /** 用于“唯一重绑”的稳定键。 */
  key: string
  /** 快照时的视口坐标（用于标注截图/高亮）；iframe 内元素是 frame 内坐标。 */
  rect?: { x: number; y: number; w: number; h: number }
}

export interface AssignedRefs {
  refs: Map<string, RefEntry>
  byKey: Map<string, RefEntry[]>
  /** 按 ref 顺序排列的可见条目（供渲染）。 */
  list: RefEntry[]
}

/** 区分“必须有名字才算可交互”的角色：无名按钮通常是图标按钮，仍在但标记为 unnamed。 */
export function isInteractiveRole(role: string): boolean {
  return (
    [
      'button', 'link', 'textbox', 'searchbox', 'combobox', 'listbox', 'option', 'checkbox', 'radio', 'switch',
      'slider', 'spinbutton', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'tab', 'treeitem', 'gridcell',
      'dialog', 'alertdialog', 'summary',
    ].includes(role)
  )
}

export function elementKey(e: { role: string; name: string; extra?: Record<string, any> }): string {
  const href = e.extra?.href ? `|${e.extra.href}` : ''
  return `${e.role}|${e.name}${href}`
}
