// 營地改造 (G, or 莉亞 → 營地改造): pick colours for the buildings and the cabin, dress up the campfire and the notice board, and
// put street lamps out along the paths. Trying things costs nothing to look at; each change costs a little coin and, for the nicer colours,
// a material from 星砂島. Changing back is free.
import { emit, on } from '../core/events.js';
import * as rm from '../core/remodel.js';
import * as inv from '../core/inventory.js';
import { level } from './build.js';
import { esc, ico, num, modal } from './common.js';

const BUILD = { workshop: '工坊', guild: '公會', farm: '農地' };
const TABS = [['bld', '建築顏色'], ['fire', '營火'], ['board', '佈告欄'], ['lamp', '路燈'], ['cabin', '小屋']];

export function initRemodel(root) {
  const m = modal(root);
  let tab = 'bld';
  const have = () => ['seashell', 'coral', 'starsand'].map(k => `${ico(k, 20)}${num(inv.count(k))}`).join('　');
  const chip = (on_, label, attr, sub = '') => `<button class="chip${on_ ? ' on' : ''}" ${attr}>${esc(label)}${sub ? `<br><small>${esc(sub)}</small>` : ''}</button>`;
  const sw = row => (typeof row[2] === 'string' ? `<i style="display:inline-block;width:12px;height:12px;border-radius:3px;background:${row[2]};vertical-align:-1px;margin-right:4px"></i>` : '');
  const opt = (row, cur, attr) => chip(cur === row[0], row[1], attr, row[3] ? rm.costText(row[3]) : row[0] === 'none' ? '' : rm.costText(null)).replace('<button class="chip', `<button style="min-width:84px" class="chip`).replace('>' + esc(row[1]), `>${sw(row)}${esc(row[1])}`);

  function view() {
    const st = rm.state();
    let body = '';
    if (tab === 'bld') {
      const built = Object.keys(BUILD).filter(id => id !== 'home' && level(id) > 0);
      body = built.length ? built.map(id => {
        const p = st.paint[id] || {};
        return `<div class="grp"><b>${BUILD[id]}</b></div><div class="grp"><b>牆</b>${rm.WALLS.map(r => opt(r, p.wall || 'none', `data-pb="${id}" data-part="wall" data-c="${r[0]}"`)).join('')}</div><div class="grp"><b>屋頂</b>${rm.ROOFS.map(r => opt(r, p.roof || 'none', `data-pb="${id}" data-part="roof" data-c="${r[0]}"`)).join('')}</div>`;
      }).join('') : '<p class="sub">還沒有蓋好的建築。到「建設」蓋工坊、公會或農地，就能幫它們上色。</p>';
    } else if (tab === 'fire') {
      body = Object.entries(rm.FIRE).map(([k, f]) => `<div class="rec"><div><b>${st.fire[k] ? '✔ ' : ''}${esc(f.label)}</b><br><small>${Object.entries(f.need).map(([i, n]) => `${inv.ITEMS[i]} ×${n}`).join('、')}${st.fire[k] ? '　（已設置，點一下拆掉，不退材料）' : ''}</small></div><button data-fire="${k}">${st.fire[k] ? '拆掉' : '設置'}</button></div>`).join('');
    } else if (tab === 'board') {
      body = `<div class="grp"><b>小旗</b>${rm.FLAGS.map(r => opt(r, st.board.flag, `data-flag="${r[0]}"`)).join('')}</div>
        <div class="rec"><div><b>${st.board.lantern ? '✔ ' : ''}掛燈籠</b><br><small>木材 ×${rm.LANTERN.wood}、${rm.LANTERN.coin} 銅幣。天黑時佈告欄旁邊會亮。</small></div><button data-lan="${st.board.lantern ? 0 : 1}">${st.board.lantern ? '拆掉' : '掛上'}</button></div>`;
    } else if (tab === 'lamp') {
      body = `<p class="sub">路燈要先把火把升級（插好火把後走到旁邊按 E，通過綜合試煉）。背包裡有路燈，就能一次沿營地的小路擺好；也能一次全部收回來。</p>
        <div class="rec"><div><b>背包裡的路燈</b><br><small>${num(inv.count('streetlamp'))} 盞</small></div><div><button data-lamps="put">沿小路擺放</button> <button data-lamps="take">全部收回</button></div></div>
        <p class="sub">想擺在別的地方：按 T 插火把／路燈，用 E 收回。</p>`;
    } else {
      body = `<div class="grp"><b>屋頂（升級後外觀會變大）</b>${rm.CABIN_ROOFS.map(r => opt(r, st.cabin.roof || 'red', `data-cab="roof" data-c="${r[0]}"`)).join('')}</div>
        <div class="grp"><b>牆</b>${rm.CABIN.map(r => opt([r[0], r[1], typeof r[2] === 'number' ? '#' + r[2].toString(16).padStart(6, '0') : null, r[3]], st.cabin.wall, `data-cab="wall" data-c="${r[0]}"`)).join('')}</div>
        <div class="grp"><b>地板</b>${rm.CABIN.map(r => opt([r[0], r[1], typeof r[2] === 'number' ? '#' + r[2].toString(16).padStart(6, '0') : null, r[3]], st.cabin.floor, `data-cab="floor" data-c="${r[0]}"`)).join('')}</div>
        <p class="sub">屋內的家具擺設，在小屋裡按 Q。</p>`;
    }
    root.innerHTML = `<div class="card wide"><div class="tabs">${TABS.map(([k, l]) => `<button class="tab${tab === k ? ' on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div><h2>營地改造</h2>
      <p class="sub">材料：${have()}　銅幣 ${num(inv.count('coin'))}。星砂、珊瑚、貝殼在星砂島的沙灘上撿。換回原樣不用錢。</p>${body}<div class="row"><button class="close">關閉（Esc）</button></div></div>`;
    root.querySelector('.close').onclick = m.close;
    root.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => { tab = b.dataset.tab; view(); }; });
    root.querySelectorAll('[data-pb]').forEach(b => { b.onclick = () => { rm.paint(b.dataset.pb, b.dataset.part, b.dataset.c, b.dataset.part === 'wall' ? rm.WALLS : rm.ROOFS); view(); }; });
    root.querySelectorAll('[data-fire]').forEach(b => { b.onclick = () => { rm.fire(b.dataset.fire, !st.fire[b.dataset.fire]); view(); }; });
    root.querySelectorAll('[data-flag]').forEach(b => { b.onclick = () => { rm.flag(b.dataset.flag); view(); }; });
    root.querySelectorAll('[data-lan]').forEach(b => { b.onclick = () => { rm.lantern(b.dataset.lan === '1'); view(); }; });
    root.querySelectorAll('[data-lamps]').forEach(b => { b.onclick = () => { emit('lampsset', { act: b.dataset.lamps }); setTimeout(view, 60); }; });
    root.querySelectorAll('[data-cab]').forEach(b => { b.onclick = () => { rm.cabin(b.dataset.cab, b.dataset.c); view(); }; });
  }
  const open = () => { if (!root.hidden || document.querySelector('.modal:not([hidden])')) return; tab = 'bld'; m.open(''); view(); };
  on('openremodel', open);
  window.addEventListener('keydown', e => { if ((e.key === 'g' || e.key === 'G') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) { if (m.isOpen) m.close(); else open(); } });
}
