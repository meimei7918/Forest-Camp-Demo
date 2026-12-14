// 書架／研究所的筆記本：錯題、練習紀錄、錯誤類型。只記錄，不扣任何東西。
import { emit } from '../core/events.js';
import { entries, REASONS, setWhy } from '../learn/log.js';
const GENERIC = new Set(['html', 'css', 'javascript', 'js', 'jquery']);
import { esc, num, pct } from './common.js';

const MODE = { independent: '獨立完成', guided: '提示協助', reference: '參考答案' };

// paints the notebook into `el`; `tab` is one of wrong / record / kinds
export function notebook(el, tab = 'wrong', rerender = () => {}) {
  const L = window.__learn;
  if (!L?.ready) { el.innerHTML = '<p class="sub">題庫還在載入。</p>'; return; }
  // stored wrong-book entries may come from an imported save: counts are forced to numbers before any HTML is made
  const q = id => L.byId[id], done = L.state().done, book = entries().map(e => ({ ...e, n: num(e.n) }));
  const mode = m => (Object.hasOwn(MODE, m) ? MODE[m] : '');
  const tabs = `<div class="tabs">${[['wrong', '錯題本'], ['diag', '診斷'], ['record', '練習紀錄'], ['kinds', '錯誤類型']].map(([k, l]) => `<button class="tab${tab === k ? ' on' : ''}" data-nb="${k}">${l}</button>`).join('')}</div>`;
  let body = '';
  if (tab === 'wrong') {
    const open = book.filter(e => !e.resolved && q(e.id)), fixed = book.filter(e => e.resolved && q(e.id));
    const li = (e, label) => `<li class="rec" style="flex-wrap:wrap"><div><b>${esc(q(e.id).title)}</b> <small>${esc(e.cat)}・錯 ${e.n} 次</small></div><button data-q="${esc(e.id)}">${label}</button><div style="width:100%"><small>為什麼錯？</small> ${REASONS.map(([k, l]) => `<button class="chip${e.why === k ? ' on' : ''}" data-why="${esc(e.id)}|${k}">${l}</button>`).join('')}</div></li>`;
    body = `<ul class="qs">${open.map(e => li(e, '再做一次')).join('') || '<li class="rec">目前沒有待複習的錯題。</li>'}</ul>
      ${open.length ? '<div class="row"><button class="drill">錯題特訓（最多 5 題）</button></div>' : ''}
      ${fixed.length ? `<details><summary>已經改正的 ${fixed.length} 題</summary><ul class="qs">${fixed.map(e => li(e, '複習')).join('')}</ul></details>` : ''}`;
  } else if (tab === 'diag') {
    const wrongBy = {}, doneBy = {}, why = {};
    const topics = id => (q(id).tags || []).filter(t => !GENERIC.has(t)).slice(0, 3);
    book.forEach(e => { if (!q(e.id)) return; topics(e.id).forEach(t => { wrongBy[t] = (wrongBy[t] || 0) + e.n; }); if (e.why) why[e.why] = (why[e.why] || 0) + 1; });
    Object.keys(done).forEach(id => { if (q(id)) topics(id).forEach(t => { doneBy[t] = (doneBy[t] || 0) + 1; }); });
    const rows = Object.keys(wrongBy).map(t => ({ t, w: wrongBy[t], d: doneBy[t] || 0, rate: wrongBy[t] / (wrongBy[t] + (doneBy[t] || 0)) })).sort((a, b) => b.rate - a.rate || b.w - a.w).slice(0, 8);
    const whyRows = REASONS.filter(([k]) => why[k]).map(([k, l]) => `${l} ${why[k]}`).join('、');
    body = rows.length ? `<p class="sub">依「答錯次數 ÷（答錯＋答對）」排序，越前面越需要補。這只是參考，不是成績。</p>${rows.map(r => `<div class="rec"><div><b>${esc(r.t)}</b> <small>答錯 ${r.w} 次、答對 ${r.d} 題</small></div><div class="bar"><i style="width:${pct(100 * r.rate)}%"></i></div><button data-tag="${esc(r.t)}">練這個主題</button></div>`).join('')}<p class="sub">${whyRows ? `你標的原因：${whyRows}。` : '在「錯題本」幫每一題標上「為什麼錯」，這裡就會統計原因。'}</p><p class="sub">${rows[0] ? `建議：先把「${esc(rows[0].t)}」練 5 題，再回到上面看看有沒有進步。` : ''}</p>` : '<p class="sub">還沒有錯題可以診斷。</p>';
  } else if (tab === 'record') {
    const rows = Object.entries(done).filter(([id]) => q(id)).map(([id, d]) => `<li class="rec"><div><b>${esc(q(id).title)}</b> <small>${esc(L.packs.find(p => p.id === q(id).pack)?.title || '')}</small></div><i>${mode(d.mode)}${num(d.hints) ? ` H${num(d.hints)}` : ''}</i></li>`);
    body = `<p class="sub">共 ${rows.length} 題。「獨立完成」才算成就，其他的是學習過程，一樣有效。</p><ul class="qs">${rows.join('') || '<li class="rec">還沒有紀錄。</li>'}</ul>`;
  } else {
    const n = {}; book.forEach(e => { n[e.cat] = (n[e.cat] || 0) + e.n; });
    const total = Object.values(n).reduce((a, b) => a + b, 0) || 1;
    body = `<p class="sub">看看自己常卡在哪一類，下次練習就知道往哪邊補。</p>${Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="rec"><div><b>${esc(k)}</b> <small>${num(v)} 次</small></div><div class="bar"><i style="width:${pct(100 * v / total)}%"></i></div></div>`).join('') || '<p class="sub">還沒有紀錄，這是好事。</p>'}`;
  }
  el.innerHTML = tabs + body;
  el.querySelectorAll('[data-nb]').forEach(b => { b.onclick = () => { notebook(el, b.dataset.nb, rerender); }; });
  el.querySelectorAll('[data-why]').forEach(b => { b.onclick = () => { const [id, k] = b.dataset.why.split('|'); setWhy(id, k); notebook(el, tab, rerender); }; });
  el.querySelectorAll('[data-tag]').forEach(b => { b.onclick = () => emit('tagdrill', { tag: b.dataset.tag }); });
  el.querySelectorAll('[data-q]').forEach(b => { b.onclick = () => emit('askq', { id: b.dataset.q }); });
  const d = el.querySelector('.drill'); if (d) d.onclick = () => emit('wrongdrill', {});
}
