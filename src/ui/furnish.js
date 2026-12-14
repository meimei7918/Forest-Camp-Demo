// The "整理家具" panel (Q inside a room): move the furniture you bought, set down small decor, take things back into the stock.
import { emit, on } from '../core/events.js';
import { CATALOG, FREE_DECOR, FREE_NAME, ROOMS } from '../core/decorcat.js';
import { movableOwned, freeEntry, unplaced, posOf, isStowed } from '../world/freeplace.js';
import { esc, ico, num, modal } from './common.js';

export function initFurnish(root) {
  const m = modal(root);
  const act = (building, a) => { m.close(); emit('furnact', { building, ...a }); };
  function show(b) {
    const moved = movableOwned(b);
    const rows = moved.map(e => isStowed(b, e.id) ? `<li class="rec"><div><b>${esc(e.name)}</b> <small>（收起來了）</small></div><div><button data-a="unstow" data-id="${esc(e.id)}">擺回去</button></div></li>` // V2 Sprint 8C
      : `<li class="rec"><div><b>${esc(e.name)}</b>${posOf(b, e.id) ? ' <small>（已移動）</small>' : ''}</div><div><button data-a="move" data-id="${esc(e.id)}">搬動</button>${posOf(b, e.id) ? ` <button data-a="reset" data-id="${esc(e.id)}">放回原位</button>` : ''} <button data-a="stow" data-id="${esc(e.id)}" title="還是你的，只是不擺出來">收起來</button></div></li>`).join('');
    const free = FREE_DECOR.map(f => {
      const e = freeEntry(b, f.id); if (!e.own) return '';
      const placed = e.pos.map((p, i) => `<button data-a="free" data-id="${f.id}" data-i="${i}">移 #${i + 1}</button> <button data-a="take" data-id="${f.id}" data-i="${i}" title="收回庫存">收 #${i + 1}</button>`).join(' ');
      return `<li class="rec"><div><b>${esc(f.name)}</b> <small>共 ${num(e.own)}　庫存 ${num(unplaced(b, f.id))}　已擺 ${num(e.pos.length)}</small><br>${placed}</div>
        <button data-a="new" data-id="${f.id}" ${unplaced(b, f.id) > 0 ? '' : 'disabled'}>擺一個</button></li>`;
    }).join('');
    m.open(`<div class="card wide"><h2>${esc(ROOMS[b])}・整理家具</h2>
      <p class="sub">選一件之後，用方向鍵走動調整位置：虛影變綠色就能放，按 E 放下；Esc 放回原處。撞到東西或擋住門口放不下。小物可以在目錄裡一直買。</p>
      <h3>買來的家具</h3><ul class="qs">${rows || '<li class="rec">還沒有可以搬動的家具。到目錄買幾件。</li>'}</ul>
      <h3>小物（可重複購買）</h3><ul class="qs">${free || '<li class="rec">還沒有小物。在改建目錄的「小物」區購買。</li>'}</ul>
      <div class="row"><button class="cat">開啟改建目錄</button><button class="close">關閉（Esc）</button></div></div>`);
    root.querySelector('.close').onclick = m.close;
    root.querySelector('.cat').onclick = () => { m.close(); emit('catalog', { building: b === 'home' ? 'home' : b }); };
    root.querySelectorAll('[data-a]').forEach(btn => { btn.onclick = () => act(b, { act: btn.dataset.a, id: btn.dataset.id, i: btn.dataset.i === undefined ? undefined : +btn.dataset.i }); });
  }
  on('furnmenu', ({ building }) => show(building));
}
