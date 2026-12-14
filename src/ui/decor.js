// The cabin's furniture catalogue, the kitchen and the bookshelf.
import { on, emit } from '../core/events.js';
import * as inv from '../core/inventory.js';
import { ITEMS } from '../core/inventory.js';
import { st, save } from '../core/story.js';
import { CATALOG, FREE_DECOR, ROOMS, owned, own } from '../core/decorcat.js';
import { buyFree, freeEntry } from '../world/freeplace.js';
import { level } from './build.js';
import { stage as settleStage } from '../core/settle.js'; // V2 Sprint 8C: 琪琪 lives in camp from the 小村 stage
const MAKER = { qi: { name: '琪琪', ok: () => settleStage() >= 3, why: '營地變成小村、琪琪搬來之後' }, ren: { name: '雷恩', ok: () => level('workshop') >= 1, why: '雷恩的工坊蓋好之後' } };
import { notebook } from './notebook.js';
import { esc, ico, num, modal } from './common.js';

const FISH = ['bass', 'bluegill', 'guppy', 'snail', 'clown', 'flounder', 'tench', 'eel', 'shell', 'dollar'];

export function initDecor(root) {
  const m = modal(root);
  const costTxt = c => Object.entries(c).map(([k, n]) => `${ico(k, 20)} ${n}`).join(' ');
  const can = c => inv.has(c);

  // one catalogue per building. Items for a higher building level show up locked until the building is upgraded.
  function catalog(building = 'home', note) {
    const lvl = num(level(building)), list = CATALOG[building] || [];
    const rows = list.map(f => {
      const have = owned(building, f.id), needA = f.need && !st.reports[f.need], needL = f.lv > lvl;
      const why = needA ? `（需要 ${f.need} 通關後的改建資格）` : needL ? `（${ROOMS[building]}升到 Lv${f.lv} 才能買）` : '';
      return `<li class="rec"><div><b>${esc(f.name)}</b>${f.lv ? ` <small>Lv${f.lv}</small>` : ''}<br><small>${esc(f.note)}${why}</small></div>
        ${have ? '<i>✔ 已擺放</i>' : `<button data-f="${f.id}" ${needA || needL || !can(f.cost) ? 'disabled' : ''}>${costTxt(f.cost)}</button>`}</li>`;
    }).join('');
    const nextLock = list.filter(f => f.lv > lvl).length;
    const frees = FREE_DECOR.filter(f => !f.chestOnly).map(f => {
      const mk = f.maker && MAKER[f.maker], away = mk && !mk.ok();
      const e = freeEntry(building, f.id), lock = f.lv > lvl || away, full = e.own >= f.cap;
      return `<li class="rec"><div><b>${esc(f.name)}</b> <small>Lv${f.lv}　${num(e.own)}／${f.cap}</small><br><small>${mk ? `${mk.name}做：` : ''}${esc(f.note)}${away ? `（${mk.why}才能請${mk.name}做）` : f.lv > lvl ? `（${ROOMS[building]}升到 Lv${f.lv} 才能買）` : ''}</small></div>
        <button data-fd="${f.id}" ${lock || full || !can(f.cost) ? 'disabled' : ''}>${full ? '已買滿' : costTxt(f.cost)}</button></li>`;
    }).join('');
    m.open(`<div class="card wide"><h2>${esc(ROOMS[building])}・改建目錄</h2><p class="sub">${ROOMS[building]}現在是 Lv${lvl}。升級之後會有更多家具可以買${nextLock ? `（還有 ${nextLock} 件鎖著）` : ''}。解鎖後會直接出現在房間裡。</p>
      <p class="sub">你有 ${ico('coin', 20)} ${num(inv.count('coin'))}　${ico('fragment', 20)} ${num(inv.count('fragment'))}　${ico('wood', 20)} ${num(inv.count('wood'))}　${ico('stone', 20)} ${num(inv.count('stone'))}</p>
      <ul class="qs">${rows}</ul><h3>小物（可重複購買、可自由擺放）</h3><p class="sub">${ROOMS[building]}升到 Lv1 之後，在房間裡按 Q 就能搬動家具、擺放小物。</p><ul class="qs">${frees}</ul>${note ? `<p class="fb">${esc(note)}</p>` : ''}<div class="row"><button class="up" ${lvl >= 2 ? 'disabled' : ''}>升級${esc(ROOMS[building])}</button><button class="close">關閉（Esc）</button></div></div>`);
    root.querySelector('.close').onclick = m.close;
    root.querySelector('.up').onclick = () => { m.close(); emit('buildpanel', { focus: building }); };
    root.querySelectorAll('[data-fd]').forEach(b => {
      b.onclick = () => {
        const f = FREE_DECOR.find(x => x.id === b.dataset.fd); if (!f || !can(f.cost) || f.lv > lvl || freeEntry(building, f.id).own >= f.cap || (f.maker && !MAKER[f.maker].ok())) return;
        inv.remove(f.cost); buyFree(building, f.id); catalog(building, f.maker ? `${MAKER[f.maker].name}幫你做好了一個${f.name}。進房間按 Q 擺放。` : `買了一個${f.name}。進房間按 Q 擺放。`);
      };
    });
    root.querySelectorAll('[data-f]').forEach(b => {
      b.onclick = () => {
        const f = list.find(x => x.id === b.dataset.f); if (!f || !can(f.cost)) return;
        inv.remove(f.cost); own(building, f.id); save();
        if (building === 'home') emit('cabinupdate', { id: f.id });
        emit('decorupdate', { building, id: f.id }); catalog(building, `${f.name}擺好了。`);
      };
    });
  }

  function kitchen(note) {
    const rows = FISH.filter(f => inv.count(f) > 0).map(f => `<li class="rec"><div>${ico(f, 28)} <b>${esc(ITEMS[f])}</b> ×${num(inv.count(f))}</div><button data-k="${f}" ${inv.count('branch') < 1 ? 'disabled' : ''}>烤（魚 1＋樹枝 1）</button></li>`).join('');
    m.open(`<div class="card"><h2>廚房</h2><p class="sub">樹枝 ${num(inv.count('branch'))}　烤魚 ${num(inv.count('grilled'))}。烤魚可以賣給阿禾，也比較喜歡。</p><ul class="qs">${rows || '<li class="rec">沒有可以烤的魚。到河邊釣幾條。</li>'}</ul>${note ? `<p class="fb">${esc(note)}</p>` : ''}<button class="close">關閉（Esc）</button></div>`);
    root.querySelector('.close').onclick = m.close;
    root.querySelectorAll('[data-k]').forEach(b => { b.onclick = () => { if (!inv.produce({ [b.dataset.k]: 1, branch: 1 }, { grilled: 1 })) return; kitchen('香噴噴！烤魚 +1'); }; });
  }

  function shelf() {
    m.open('<div class="card wide"><h2>書架</h2><div class="nb"></div><button class="close">關閉（Esc）</button></div>');
    root.querySelector('.close').onclick = m.close;
    notebook(root.querySelector('.nb'), 'wrong');
  }

  on('catalog', ({ building } = {}) => catalog(building || 'home')); on('kitchen', () => kitchen()); on('bookshelf', shelf);
}
