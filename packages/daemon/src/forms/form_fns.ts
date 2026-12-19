/**
 * U19 表单语义层 + U26 语义数据抽取：注入页面的纯函数（字符串常量，隔离世界 evaluate）。
 * - 不执行页面脚本、不 eval 用户传入的 JS（字段正则只做 RegExp 解析）。
 * - 不写 expando、不改 DOM。表单字段句柄在隔离世界里临时挂到 window.__aibf 上供 Runtime.callFunctionOn 取 objectId。
 */

/** 表单字段的 label / 错误信息 / 选项（FORMS_FN 与 FORM_POINTERS_FN 共用口径的轻量版本）。 */
const FORM_HELPERS = String.raw`
  const norm = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim()
  const isVisible = (el) => {
    if (!el || el.nodeType !== 1) return false
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return false
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0
  }
  const labelOf = (el) => {
    let t = '', src = ''
    if (el.labels && el.labels.length) { t = [...el.labels].map(l => (l.innerText || l.textContent || '')).join(' '); src = 'label' }
    if (!norm(t)) { const lb = el.getAttribute && el.getAttribute('aria-labelledby'); if (lb) { t = lb.split(/\s+/).map(id => document.getElementById(id)).filter(Boolean).map(n => (n.innerText || '').trim()).filter(Boolean).join(' '); if (norm(t)) src = 'aria-labelledby' } }
    if (!norm(t) && el.getAttribute) { const a = el.getAttribute('aria-label'); if (a && norm(a)) { t = a; src = 'aria-label' } }
    if (!norm(t)) { const ph = el.getAttribute && el.getAttribute('placeholder'); if (ph && norm(ph)) { t = ph; src = 'placeholder' } }
    if (!norm(t)) { const tit = el.getAttribute && el.getAttribute('title'); if (tit && norm(tit)) { t = tit; src = 'title' } }
    if (!norm(t)) { const nm = el.getAttribute && el.getAttribute('name'); if (nm && norm(nm)) { t = nm; src = 'name' } }
    if (!norm(t) && el.id) { t = el.id; src = 'id' }
    return { text: norm(t).replace(/[:：]\s*$/, ''), source: src }
  }
  const errorOf = (el) => {
    let err = ''
    try { if (el.willValidate && !el.checkValidity() && el.validationMessage) err = el.validationMessage } catch (e) { /* ignore */ }
    if (!err && el.getAttribute && el.getAttribute('aria-invalid') === 'true') {
      const ids = (el.getAttribute('aria-errormessage') || el.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean)
      const t = ids.map(id => document.getElementById(id)).filter(Boolean).map(n => (n.innerText || n.textContent || '').trim()).filter(Boolean).join(' ')
      if (t) err = t
    }
    return norm(err).slice(0, 200)
  }
  const isField = (el) => {
    const tag = el.tagName
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true
    if (tag === 'INPUT') { const t = String(el.type || 'text').toLowerCase(); return !['hidden', 'submit', 'button', 'reset', 'image', 'file'].includes(t) }
    return false
  }
`

export const FORMS_FN = String.raw`(mode) => {
${FORM_HELPERS}
  const fieldsOf = (root) => [...root.querySelectorAll('input,textarea,select')].filter(isField)
  const fieldOf = (el) => {
    const tag = String(el.tagName || '').toLowerCase()
    const type = tag === 'input' ? String(el.type || 'text').toLowerCase() : tag === 'select' ? 'select' : 'textarea'
    const lab = labelOf(el)
    let value
    if (type === 'checkbox' || type === 'radio') value = !!el.checked
    else if (type === 'password') value = el.value ? '••••' : ''
    else if (tag === 'select') value = el.multiple ? [...el.selectedOptions].map(o => o.value) : (el.value || '')
    else value = String(el.value ?? (el.isContentEditable ? el.innerText : '') ?? '').slice(0, 200)
    const options = tag === 'select' ? [...el.options].slice(0, 60).map(o => ({ value: o.value, label: (o.label || o.textContent || '').trim(), selected: o.selected })) : undefined
    const invalid = (() => { try { return (el.willValidate && !el.checkValidity()) || (el.getAttribute && el.getAttribute('aria-invalid') === 'true') } catch (e) { return false } })()
    const err = errorOf(el)
    return {
      tag, type, name: el.getAttribute('name') || undefined, id: el.id || undefined,
      label: lab.text || undefined, labelSource: lab.source || undefined,
      placeholder: el.getAttribute('placeholder') || undefined,
      required: !!el.required, disabled: !!el.disabled, readonly: !!el.readOnly,
      value, checked: type === 'checkbox' || type === 'radio' ? !!el.checked : undefined,
      options, invalid, error: err || undefined, password: type === 'password',
    }
  }
  const submitOf = (form) => {
    const b = form.querySelector('button[type=submit],input[type=submit],button:not([type])')
    if (!b || !isVisible(b)) return undefined
    return { text: norm(b.innerText || b.value || b.getAttribute('aria-label') || '').slice(0, 60), disabled: !!b.disabled }
  }
  const forms = [...document.forms]
  const out = []
  const build = (idx, form, fields, synthetic) => {
    const visible = fields.filter(isVisible)
    const errs = []
    if (form) {
      for (const n of form.querySelectorAll('[role=alert],[role=alertdialog],[aria-live=assertive],[aria-live=polite]')) {
        if (!isVisible(n)) continue
        const t = norm(n.innerText || ''); if (t) errs.push(t.slice(0, 200))
      }
    }
    const sub = form ? submitOf(form) : undefined
    return { index: idx, name: form ? (form.getAttribute('name') || form.id || undefined) : undefined, action: form ? (form.getAttribute('action') || '') : '', method: form ? (form.getAttribute('method') || 'get') : '', synthetic: !!synthetic, fields: visible.map(fieldOf), ...(sub ? { submit: sub } : {}), errors: errs.slice(0, 10) }
  }
  forms.forEach((form, i) => out.push(build(i, form, fieldsOf(form), false)))
  // 不在 <form> 里的可见字段（SPA 常见）：合成为一个 synthetic 表单
  const orphans = [...document.querySelectorAll('input,textarea,select')].filter(el => isField(el) && !el.form && !(el.closest && el.closest('form')) && isVisible(el))
  if (orphans.length) out.push(build(forms.length, null, orphans, true))
  // 信号
  const allFields = out.flatMap(f => f.fields)
  const loginWall = allFields.some(x => x.password)
  const otp = allFields.some(x => {
    const s = [x.name, x.id, x.label, x.placeholder].filter(Boolean).join(' ').toLowerCase()
    return x.type === 'one-time-code' || x.placeholder === 'one-time-code' || /验证码|校验码|动态码|otp|one-time|verification code|sms code|2fa/.test(s)
  })
  let captcha = false
  try { captcha = !!document.querySelector('iframe[src*="captcha" i],iframe[src*="hcaptcha" i],iframe[src*="turnstile" i],.g-recaptcha,.h-captcha,[class*="captcha" i],[id*="captcha" i]') } catch (e) { /* ignore */ }
  const cookieBanner = (() => {
    const all = [...document.querySelectorAll('div,section,aside,dialog,footer')].filter(el => {
      if (!isVisible(el)) return false
      const cs = getComputedStyle(el)
      if (cs.position !== 'fixed' && cs.position !== 'sticky' && !/cookie|隐私|privacy/i.test(el.id || '') && !/cookie|consent|privacy/i.test(el.getAttribute('class') || '')) return false
      const t = (el.innerText || '').toLowerCase()
      return t.length > 0 && t.length < 2000 && /cookie|隐私|privacy|同意|consent|接受|accept/.test(t)
    })
    for (const el of all) {
      const btns = [...el.querySelectorAll('button,a,[role=button]')].filter(isVisible).slice(0, 8).map(b => {
        const t = norm(b.innerText || b.getAttribute('aria-label') || '').slice(0, 60)
        const act = /接受|同意|allow|accept|ok/i.test(t) ? 'accept' : /必要|essential|reject|拒绝|decline/i.test(t) ? 'necessary' : 'other'
        return { text: t, action: act }
      })
      if (btns.length) return { text: norm(el.innerText || '').slice(0, 160), buttons: btns }
    }
    return null
  })()
  const hints = []
  if (loginWall) hints.push('登录墙：表单含密码框（可考虑 browser_handoff）')
  if (otp) hints.push('需要一次性验证码（OTP）')
  if (captcha) hints.push('检测到人机验证（captcha）')
  if (cookieBanner) hints.push('存在 Cookie 同意条（只提示，不会自动点击；请自行决定是否点击）')
  const result = { url: location.href, forms: out, signals: { loginWall, otp, captcha, cookieBanner }, hints }
  if (mode === 'validate') {
    const invalid = []
    for (const f of out) for (const x of f.fields) if (x.invalid || x.error) invalid.push({ label: x.label || x.name || x.placeholder || '(无名)', name: x.name, message: x.error || '(invalid)' })
    const formErrors = out.flatMap(f => f.errors)
    return { ...result, ok: invalid.length === 0 && formErrors.length === 0, invalid: invalid.slice(0, 50), formErrors: formErrors.slice(0, 20) }
  }
  return result
}`

/** 返回表单字段句柄表（按 DOM 顺序，带 label/name/type），并在隔离世界把元素挂到 window.__aibf[i]。 */
export const FORM_POINTERS_FN = String.raw`() => {
${FORM_HELPERS}
  const forms = [...document.forms]
  const list = []
  const add = (root) => { for (const el of root.querySelectorAll('input,textarea,select')) if (isField(el) && isVisible(el)) list.push(el) }
  for (const form of forms) add(form)
  const orphanRoot = { querySelectorAll: (s) => [...document.querySelectorAll(s)].filter(el => isField(el) && !el.form && !(el.closest && el.closest('form')) && isVisible(el)) }
  add(orphanRoot)
  window.__aibf = list
  return list.map((el) => ({ label: labelOf(el).text, name: el.getAttribute('name') || '', id: el.id || '', type: el.tagName === 'INPUT' ? String(el.type || 'text').toLowerCase() : el.tagName.toLowerCase(), tag: el.tagName.toLowerCase() }))
}`

/** U26：JSON-LD / meta / feeds / tables 的注入函数（纯读）。 */
export const EXTRACT_JSONLD_FN = String.raw`() => {
  const out = []; let invalid = 0
  for (const s of document.querySelectorAll('script[type="application/ld+json" i]')) {
    const raw = (s.textContent || '').trim(); if (!raw) continue
    try {
      const j = JSON.parse(raw)
      const push = (x) => { if (x && typeof x === 'object') out.push(x) }
      if (Array.isArray(j)) j.forEach(push)
      else if (j && Array.isArray(j['@graph'])) { push(j); j['@graph'].forEach(push) }
      else push(j)
    } catch (e) { invalid++ }
  }
  return { items: out.slice(0, 50), invalid }
}`

export const EXTRACT_META_FN = String.raw`() => {
  const m = (sel, attr) => { const el = document.querySelector(sel); return el ? (el.getAttribute(attr) || '') : '' }
  const og = {}, twitter = {}
  for (const el of document.querySelectorAll('meta[property^="og:"]')) og[el.getAttribute('property').slice(3)] = (el.getAttribute('content') || '').slice(0, 500)
  for (const el of document.querySelectorAll('meta[name^="twitter:"]')) twitter[el.getAttribute('name').slice(8)] = (el.getAttribute('content') || '').slice(0, 500)
  const alternates = []
  for (const el of document.querySelectorAll('link[rel="alternate"]')) alternates.push({ hreflang: el.getAttribute('hreflang') || '', href: el.getAttribute('href') || '', type: el.getAttribute('type') || '' })
  const icons = []
  for (const el of document.querySelectorAll('link[rel~="icon"]')) icons.push({ rel: el.getAttribute('rel') || '', href: el.getAttribute('href') || '', sizes: el.getAttribute('sizes') || '' })
  const canonical = m('link[rel="canonical"]', 'href')
  return {
    title: (document.title || '').slice(0, 300), description: m('meta[name="description"]', 'content').slice(0, 500),
    canonical: canonical ? (() => { try { return new URL(canonical, location.href).href } catch (e) { return canonical } })() : '',
    lang: document.documentElement.getAttribute('lang') || '', viewport: m('meta[name="viewport"]', 'content'),
    og, twitter, alternates: alternates.slice(0, 20), icons: icons.slice(0, 10),
  }
}`

export const EXTRACT_FEEDS_FN = String.raw`() => {
  const out = []
  for (const el of document.querySelectorAll('link[rel="alternate"]')) {
    const type = (el.getAttribute('type') || '').toLowerCase()
    if (/rss|atom|json|xml/.test(type) || /feed/i.test(el.getAttribute('href') || '')) out.push({ href: el.getAttribute('href') || '', type, title: el.getAttribute('title') || '' })
  }
  return out.slice(0, 30)
}`

/** U26 fields：按字段选择器在范围内抽值（text / 任意属性 / regex 捕获组 1）。 */
export const EXTRACT_FIELDS_FN = String.raw`(spec) => {
  const norm = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim()
  const root = spec.within ? document.querySelector(spec.within) : document
  if (!root) return { ok: false, reason: 'within not found' }
  const fields = spec.fields || {}
  const names = Object.keys(fields)
  const cols = {}
  let n = 0
  for (const name of names) {
    const f = fields[name] || {}
    let els = []
    try { els = [...root.querySelectorAll(f.selector)] } catch (e) { return { ok: false, reason: 'bad selector: ' + name, field: name } }
    const vals = []
    for (const el of els) {
      let v = ''
      if (!f.attr || f.attr === 'text') v = norm(el.innerText || el.textContent || '')
      else if (f.attr === 'href' || f.attr === 'src') { const a = el.getAttribute(f.attr); v = a ? (() => { try { return new URL(a, location.href).href } catch (e) { return a } })() : '' }
      else v = el.getAttribute(f.attr) || ''
      if (f.regex) {
        try {
          // 支持 /pattern/flags 与裸 pattern 两种写法
          const rs = String(f.regex); const rp = rs.match(/^\/(.+)\/([a-z]*)$/);
          const re = rp ? new RegExp(rp[1], rp[2]) : new RegExp(rs)
          const mm = v.match(re); v = mm ? (mm[1] !== undefined ? mm[1] : mm[0]) : ''
        } catch (e) { /* bad regex: keep raw */ }
      }
      vals.push(v.slice(0, 2048))
    }
    cols[name] = vals
    if (vals.length > n) n = vals.length
  }
  const rows = []
  for (let i = 0; i < n; i++) {
    const r = {}
    for (const name of names) { r[name] = cols[name][i] !== undefined ? cols[name][i] : null }
    rows.push(r)
  }
  return { ok: true, rows, counts: Object.fromEntries(names.map(n => [n, cols[n].length])) }
}`
