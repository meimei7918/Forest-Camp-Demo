// The carved text of a 界碑 once it is decoded, and the list of everything decoded so far (小岩's notes).
import { on } from '../core/events.js';
import { STONES, has, all, ENDING, BASE_COUNT, baseCount, visible, portalReady, PORTAL_NEED } from '../core/stones.js';
import { esc, num, modal } from './common.js';

export function stoneCard(i, extra = '') {
  const t = STONES[i];
  return `<div class="card wide"><h2>${esc(t.name)}</h2><pre class="code">${esc(t.code)}</pre><p class="say">${esc(t.story)}</p><p class="sub">${esc(t.explain)}</p>${t.topic ? `<p class="sub">對應講義：${esc(t.topic)}</p>` : ''}${extra}<button class="close">關閉（Esc）</button></div>`;
}
export function notesHtml() {
  const row = (t, i) => `<li class="rec"><div><b>${has(i) ? '✔' : '○'} ${esc(t.name)}</b><br><small>${has(i) ? esc(t.story) : '還沒有解讀。野外有刻著字的石碑，走到旁邊按 E。'}</small></div>${has(i) ? `<button data-st="${i}">重讀</button>` : ''}</li>`;
  const base = STONES.map((t, i) => [t, i]).filter(([t]) => !t.ch), weekly = STONES.map((t, i) => [t, i]).filter(([t, i]) => t.ch && visible(i));
  return `<p>最初的界碑：已解讀 <b>${num(baseCount())}</b>／${BASE_COUNT} 塊。</p><ul class="qs">${base.map(([t, i]) => row(t, i)).join('')}</ul>${all() ? `<p class="say">${esc(ENDING)}</p>` : ''}`
    + (weekly.length ? `<p>每週新出現的界碑（跟著講義走）：</p><ul class="qs">${weekly.map(([t, i]) => row(t, i)).join('')}</ul>` : '')
    + (portalReady() ? '' : `<p class="sub">解讀 ${PORTAL_NEED} 塊最初的界碑，營地裡會有東西醒來。</p>`);
}
export function initStones(root) {
  const m = modal(root);
  on('stonelore', ({ i }) => { m.open(stoneCard(i)); root.querySelector('.close').onclick = m.close; });
}
