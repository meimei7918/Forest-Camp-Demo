// The cabinet panel: move materials between the backpack and one cabinet (4 kinds, 100 of each).
import { on } from '../core/events.js';
import * as inv from '../core/inventory.js';
import * as cb from '../core/cabinet.js';
import { esc, num, modal } from './common.js';

export function initCabinet(root) {
  const m = modal(root); let cur = null, note = '';
  const name = k => inv.ITEMS[k] || k;
  function show() {
    const u = cb.unit(cur.building, cur.uid); if (!u) return m.close();
    const bag = Object.entries(inv.all()).filter(([k, n]) => n > 0 && !inv.EXEMPT.includes(k));
    const inside = Object.entries(u.items).filter(([, n]) => n > 0);
    // item keys and counts come from stored (possibly imported) data (SEC-08)
    const btn = (to, k, n, t, off) => `<button data-m="${to}" data-k="${esc(k)}" data-n="${num(n)}"${off ? ' disabled' : ''}>${t}</button>`;
    const row = (k, n, to) => { const room = to === 'put' ? cb.roomFor(u, k) : inv.room(k); return `<li class="rec"><div><b>${esc(name(k))}</b> <small>${num(n)}</small></div><div>${btn(to, k, 1, to === 'put' ? '放 1' : '取 1', room < 1)} ${btn(to, k, 10, '10', room < 1)} ${btn(to, k, 999, '全部', room < 1)}</div></li>`; };
    m.open(`<div class="card wide"><h2>櫃子 ${num(cur.uid) + 1}</h2>${note ? `<p class="ok">${esc(note)}</p>` : ''}
      <p class="sub">這個櫃子放了 ${num(cb.kinds(u))}／${cb.KINDS} 種，每種最多 ${cb.MAX} 個。放滿 4 種之後，只能再放已經有的那幾種。</p>
      <h3>櫃子裡</h3><ul class="qs">${inside.map(([k, n]) => row(k, n, 'take')).join('') || '<li class="rec">空的</li>'}</ul>
      <h3>背包</h3><ul class="qs">${bag.map(([k, n]) => row(k, n, 'put')).join('') || '<li class="rec">空的</li>'}</ul>
      <div class="row"><button class="close">關閉（Esc）</button></div></div>`);
    note = '';
    root.querySelectorAll('[data-m]').forEach(b => {
      b.onclick = () => {
        const k = b.dataset.k, n = +b.dataset.n, moved = b.dataset.m === 'put' ? cb.deposit(cur.building, cur.uid, k, n) : cb.withdraw(cur.building, cur.uid, k, n);
        if (!moved) note = b.dataset.m === 'put' ? '放不進去（櫃子滿了，或已經有 4 種）。' : '背包放不下了。';
        show();
      };
    });
    root.querySelector('.close').onclick = m.close;
  }
  on('cabinet', d => { cur = d; note = ''; show(); });
}
