// 營地計畫 and 區域據點: the list of big builds, and the travel list of outposts (莉亞 → 營地計畫, or E at an outpost).
import { emit, on } from '../core/events.js';
import * as pj from '../core/projects.js';
import * as inv from '../core/inventory.js';
import { esc, ico, num, modal } from './common.js';
import { wellStatus, liveCheck, wellWhere } from './wellsite.js';

const cost = c => Object.entries(c).map(([k, n]) => `<span class="${inv.count(k) >= n ? 'ok' : 'no'}">${ico(k, 16)}${inv.ITEMS[k]} ${num(inv.count(k))}/${n}</span>`).join('　');

// FC-FINAL-009: the well row follows the planned site (Nora's 水井選址 → saved plan → live check → build at that tile).
// The original route stays available, clearly marked as "no place on the map" (it is how older saves built the well).
const WELL_TXT = {
  none: '還沒有預定井位。先到諾拉的「水井選址」用地圖分析，選好位置再開工。',
  planned: w => `預定井位：格（${w.plan.tile.join(', ')}）・${esc(w.plan.label)}${w.plan.fits ? '・當時符合你設的全部條件' : '・當時有條件沒達到（你自己的取捨）'}<br>現場檢查：✔ 現在可以在這裡開工（3×3 空地、在營地裡、走得到、不擋路）。`,
  invalid: w => `預定井位：格（${w.plan.tile.join(', ')}）・${esc(w.plan.label)}<br><span class="no">現場檢查：✘ 這塊地現在不能蓋——${w.reasons.map(esc).join(' ')}</span><br>材料不會被扣。請回諾拉那裡換一個位置。`,
  built: w => `已經蓋在格（${w.plan.tile.join(', ')}）・${esc(w.plan.label)}，${esc(wellWhere(w.plan.tile))}。走過去按 E 可以看看；諾拉地圖桌上是藍色「井」。`,
  'built-legacy': '已經蓋好了（舊存檔：那時還沒有記錄井的位置，所以地圖上沒有畫出來；功能照舊）。',
};
const WHERE = { peat: '泥炭：沼澤的灌木和寶箱', wheat: '麥稈：南野的灌木和寶箱', stone: `石頭：背包每種最多 ${inv.MAX_EACH} 個，30 個要靠連通背包的倉庫（Lv2）` };
const wellNote = w => {
  const t = WELL_TXT[w.state]; let x = `<br><small>${typeof t === 'function' ? t(w) : t}</small>`;
  if (w.state === 'built' || w.state === 'built-legacy') return x;
  const miss = Object.entries(pj.PROJECTS.well.cost).filter(([k, n]) => inv.count(k) < n && WHERE[k]).map(([k]) => WHERE[k]);
  if (miss.length) x += `<br><small class="sub">去哪裡找：${miss.map(esc).join('；')}。</small>`;
  return x + '<br><small class="sub">兩種蓋法的效果一樣。「在預定井位開工」：井蓋在你選的地上，看得到、會擋路、地圖上有記號。「照舊建造」：原本的方式，井不會出現在世界裡。</small>';
};
function wellButtons(w) {
  if (w.state === 'built' || w.state === 'built-legacy') return '';
  return `<div style="display:flex;flex-wrap:wrap;gap:6px;flex-basis:100%">${w.state === 'planned' ? (pj.lack(pj.PROJECTS.well.cost) ? `<button data-well="build" disabled title="還缺：${esc(pj.lack(pj.PROJECTS.well.cost))}">在預定井位開工（材料還不夠）</button>` : '<button data-well="build">在預定井位開工</button>') : ''}<button data-well="plan">${w.plan ? '到諾拉那裡重新選址' : '到諾拉那裡選位置'}</button><button data-pj="well" style="opacity:.75;font-size:12px" title="原本的建造方式：只完成計畫，井不會出現在地圖上">照舊建造（不放到地圖上）</button></div>`;
}
export function projectsHtml() {
  const w = wellStatus(true);
  const rows = Object.entries(pj.PROJECTS).map(([id, p]) => `<li class="rec"${id === 'well' ? ' style="flex-wrap:wrap"' : ''}><div><b>${p.icon} ${esc(p.name)}${pj.has(id) ? ' ✔' : ''}</b><br><small>${esc(p.fx)}</small>${id === 'well' ? wellNote(w) : ''}${pj.has(id) ? '' : `<br><small>${cost(p.cost)}</small>`}</div>${pj.has(id) ? '' : id === 'well' ? wellButtons(w) : `<button data-pj="${id}">建造</button>`}</li>`).join('');
  const out = Object.entries(pj.OUTPOST_REGIONS).map(([r, n]) => `<li class="rec"><div><b>⛺ ${esc(n)}據點${pj.hasOutpost(r) ? ' ✔' : ''}</b><br><small>每天早上多一個寶箱，可傳送。</small>${pj.hasOutpost(r) ? '' : `<br><small>${cost(pj.outpostCost(+r))}</small>`}</div>${pj.hasOutpost(r) ? '' : `<button data-op="${r}">在這裡蓋</button>`}</li>`).join('');
  return `<h4>營地計畫</h4><ul class="qs">${rows}</ul><h4>區域據點</h4><p class="sub">要站在那個區域裡，按「在這裡蓋」，據點會蓋在你面前。</p><ul class="qs">${out}</ul>`;
}
export function wireProjects(root, again) {
  root.querySelectorAll('[data-pj]').forEach(b => { b.onclick = () => { b.disabled = true; pj.build(b.dataset.pj); again(); }; });
  root.querySelectorAll('[data-well]').forEach(b => {
    b.onclick = () => {
      if (b.dataset.well === 'plan') { root.querySelector('.close')?.click(); window.dispatchEvent(new CustomEvent('camp:openwellsite')); return; }
      root.querySelectorAll('[data-well],[data-pj="well"]').forEach(x => { x.disabled = true; }); // one click = one attempt
      const r = pj.buildAtSite('well', liveCheck); // re-checks the site against the live world, then pays, then builds
      if (!r.ok) emit('toast', { text: r.reasons.join(' ') });
      again();
    };
  });
  root.querySelectorAll('[data-op]').forEach(b => { b.onclick = () => { emit('outpostbuild', { reg: +b.dataset.op }); setTimeout(again, 80); }; });
}
export function initProjects(root) {
  const m = modal(root);
  on('outposttravel', () => {
    const sc = window.game?.scene.getScene('camp'), sp = sc?.map.spawn || [0, 0];
    const dests = [['營地', sp[0], sp[1]], ...Object.entries(pj.outposts()).map(([r, p]) => [`${pj.OUTPOST_REGIONS[r]}據點`, p[0], p[1] + 14])];
    m.open(`<div class="card"><h2>傳送</h2><p class="sub">不花任何東西。</p><ul class="qs">${dests.map(([n], i) => `<li class="rec"><b>${esc(n)}</b><button data-i="${i}">前往</button></li>`).join('')}</ul><div class="row"><button class="close">關閉（Esc）</button></div></div>`);
    root.querySelector('.close').onclick = m.close;
    root.querySelectorAll('[data-i]').forEach(b => { b.onclick = () => { const [label, x, y] = dests[+b.dataset.i]; m.close(); emit('teleport', { x, y, label }); }; });
  });
}
