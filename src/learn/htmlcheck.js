// RELEASE: HTML / CSS checks and the live preview WITHOUT running learner code (replaces the paused SEC-01 path).
//
// What changed against the original grader (Game_webgis-main/src/learn/runner.js): that one rendered the learner page in a
// same-origin iframe WITH allow-scripts and eval'd code in it (SEC-01). Here no learner script ever runs:
//   1. sanitize(): the learner markup is parsed with DOMParser (an inert document: no scripts, no handlers, no loads) and
//      every scripting or navigation feature is removed: <script>, <noscript>, frames, <object>/<embed>, <base>,
//      <meta http-equiv>, <link> (no external loads), <template>, all on* attributes, srcdoc, and javascript:/vbscript:/data:
//      URLs. Only the cleaned markup is ever rendered.
//   2. 'dom' tests (structure, text, attributes, inline style) are judged on the inert DOMParser document: nothing renders.
//   3. 'style' / 'zorder' tests need the browser's CSS cascade (default styles, inheritance, shorthands, specificity), so the
//      CLEANED markup is laid out in a hidden iframe whose sandbox has NO allow-scripts ("allow-same-origin" only, so this
//      page can read computed styles). Scripts, handlers, forms, popups and navigation are all blocked by the sandbox, the
//      sanitizer removed them first, and the document inherits the game's CSP (script-src 'self', no unsafe-*).
//   4. the preview shown to the player uses sandbox="" (no flags at all): an opaque origin with no scripts and no access to
//      the game. The page CSP is unchanged.
// Same judging rules as the original grader (count, text, attr, inline style, computed style with the same normalisation,
// z-index then document order).

const DROP = 'script,noscript,iframe,frame,frameset,object,embed,applet,base,meta[http-equiv],link,template,portal,svg script';
const URL_ATTRS = ['href', 'src', 'action', 'formaction', 'xlink:href', 'poster', 'background', 'data', 'srcset', 'ping', 'cite', 'longdesc', 'manifest'];
const BAD_URL = /^\s*(javascript|vbscript|data)\s*:/i;
const NAMED = { red: 'rgb(255, 0, 0)', blue: 'rgb(0, 0, 255)', black: 'rgb(0, 0, 0)', green: 'rgb(0, 128, 0)', powderblue: 'rgb(176, 224, 230)' };
const norm = v => (v === 'bold' ? '700' : (NAMED[v] || v));
const short = v => { const t = typeof v === 'string' ? JSON.stringify(v) : v === undefined ? 'undefined' : JSON.stringify(v); return t.length > 60 ? `${t.slice(0, 57)}…` : t; };
export const PAGE_KINDS = Object.freeze(['dom', 'style', 'zorder']);
export const MAX_HTML = 65536;

// learner text -> inert Document (DOMParser never runs scripts or loads anything)
export function parseInert(code, P = globalThis.DOMParser) { return new P().parseFromString(String(code || ''), 'text/html'); }

// learner text -> cleaned full HTML document text (see 1. above). Returns '' when the parser is missing.
export function sanitize(code, P = globalThis.DOMParser) {
  if (typeof P !== 'function') return '';
  const d = parseInert(String(code || '').slice(0, MAX_HTML), P);
  d.querySelectorAll(DROP).forEach(e => e.remove());
  for (const e of d.querySelectorAll('*')) {
    for (const a of [...e.attributes]) {
      const n = a.name.toLowerCase();
      if (n.startsWith('on') || n === 'srcdoc' || n === 'is' || n === 'autofocus' || (URL_ATTRS.includes(n) && BAD_URL.test(a.value))) e.removeAttribute(a.name);
      else if (n === 'style' && /url\s*\(|expression\s*\(|@import/i.test(a.value)) e.removeAttribute(a.name); // no CSS loads
    }
    if (e.tagName === 'FORM') e.removeAttribute('action');
  }
  // <style> blocks may not load anything either (url(), @import)
  for (const s of d.querySelectorAll('style')) s.textContent = s.textContent.replace(/@import[^;]*;?/gi, '').replace(/url\s*\([^)]*\)/gi, 'none');
  return `<!doctype html>${d.documentElement.outerHTML}`;
}

// 'dom' test on the inert document (no rendering at all). Same rule as the original grader.
export function judgeDom(t, doc) {
  let els; try { els = [...doc.querySelectorAll(t.selector)]; } catch (e) { return { ok: false, note: '選擇器無法使用' }; }
  let ok = els.length > 0 && (t.count == null || els.length === t.count);
  if (ok && t.text != null) ok = els.some(e => e.textContent.trim() === t.text);
  if (ok && t.attr) ok = els.some(e => Object.entries(t.attr).every(([k, v]) => e.getAttribute(k) === v));
  if (ok && t.style) ok = els.some(e => Object.entries(t.style).every(([k, v]) => e.style[k] === v));
  return { ok, note: '' };
}

// hidden, script-less layout frame for computed styles. Resolves to the frame (caller must remove it) or null.
export function layoutFrame(html, doc = globalThis.document, ms = 3000) {
  return new Promise(resolve => {
    if (!doc || !doc.body) return resolve(null);
    const f = doc.createElement('iframe');
    f.setAttribute('sandbox', 'allow-same-origin'); // NO allow-scripts: nothing in this document can run
    f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1; f.className = 'fc-layout';
    f.style.cssText = 'position:fixed;left:-9999px;top:0;width:800px;height:600px;border:0;visibility:hidden';
    let done = false; const end = v => { if (done) return; done = true; resolve(v); };
    const t = setTimeout(() => { f.remove(); end(null); }, ms);
    f.onload = () => { clearTimeout(t); end(f.contentDocument ? f : (f.remove(), null)); };
    f.srcdoc = html;
    doc.body.appendChild(f);
  });
}

export function judgeStyle(t, d, w) {
  let e; try { e = d.querySelector(t.selector); } catch (x) { return { ok: false, note: '選擇器無法使用' }; }
  if (!e) return { ok: false, note: `找不到 ${t.selector}` };
  const v = norm(w.getComputedStyle(e).getPropertyValue(t.prop));
  return { ok: v === t.expect, note: v === t.expect ? '' : `你的是 ${short(v)}` };
}
export function judgeZorder(t, d, w) {
  let A, B; try { A = d.querySelector(t.above); B = d.querySelector(t.below); } catch (x) { return { ok: false, note: '選擇器無法使用' }; }
  if (!A || !B) return { ok: false, note: '' };
  const z = e => { const v = parseInt(w.getComputedStyle(e).zIndex, 10); return Number.isNaN(v) ? 0 : v; };
  const ok = z(A) !== z(B) ? z(A) > z(B) : !!(A.compareDocumentPosition(B) & 2 /* Node.DOCUMENT_POSITION_PRECEDING */);
  return { ok, note: '' };
}

// runs every page test of a question. -> [{ ok, note }] in test order, or null when no safe layout is possible.
export async function judgePage(tests, code, { doc = globalThis.document, P = globalThis.DOMParser } = {}) {
  if (typeof P !== 'function') return null;
  const inert = parseInert(String(code || '').slice(0, MAX_HTML), P);
  const needLayout = tests.some(t => t.kind === 'style' || t.kind === 'zorder');
  let f = null;
  if (needLayout) { f = await layoutFrame(sanitize(code, P), doc); if (!f) return null; }
  try {
    return tests.map(t => t.kind === 'dom' ? judgeDom(t, inert)
      : t.kind === 'style' ? judgeStyle(t, f.contentDocument, f.contentWindow)
        : judgeZorder(t, f.contentDocument, f.contentWindow));
  } finally { if (f) f.remove(); }
}

// the player-facing preview: cleaned markup in a frame with NO sandbox flags (opaque origin, no scripts)
export function previewFrame(doc = globalThis.document) {
  const f = doc.createElement('iframe');
  f.setAttribute('sandbox', '');
  f.setAttribute('referrerpolicy', 'no-referrer');
  f.className = 'preview-frame'; f.title = '頁面預覽（不執行程式）';
  return f;
}
export function showPreview(f, code, P = globalThis.DOMParser) { f.srcdoc = sanitize(code, P); }
