// The warehouse panel (the big chest at camp, later the storage house). V2 Sprint 6 (Master GDD 倉庫): unlocked after opening 5
// different treasure chests (nothing is used up); one shared total of 1,000 units (5,000 with the storage house); Lv2 links it to
// the backpack (learning trial), Lv3 sorts. The storage house is built on a spot the player picks (world/storagehouse.js), with
// materials handed in beforehand (core/escrow.js). Items move between the backpack and the chest here.
import { on, emit } from '../core/events.js';
import * as inv from '../core/inventory.js';
import * as sg from '../core/storage.js';
import * as escrow from '../core/escrow.js';
import { stats } from '../world/chests.js';
import { esc, num, modal } from './common.js';
import { trial } from '../core/trial.js';

export function initStorage(root) {
  const m = modal(root); let note = '';
  const name = k => inv.ITEMS[k] || k;
  const move = (k, n, to) => {
    if (to === 'store') { const have = Math.min(n, inv.bagCount(k)), took = sg.deposit(k, have); if (took) inv.removeBag(k, took); else note = '大箱子滿了。'; }
    else sg.withdraw(k, n);
    show();
  };
  function show() {
    if (!sg.built()) {
      const have = stats().opened, ok = have >= sg.NEED_CHESTS;
      m.open(`<div class="card wide"><h2>大箱子（倉庫）</h2><p class="sub">營地的工具箱上了鎖。打開過 ${sg.NEED_CHESTS} 個不同的野外寶箱之後，就會知道怎麼做一個大箱子放在它後面（寶箱不會被用掉）。</p>
        <p>你打開過 <b>${num(have)}</b>／${sg.NEED_CHESTS} 個寶箱。</p>
        <p class="sub">做好之後：背包最多 ${inv.MAX_KINDS} 種、每種 ${inv.MAX_EACH} 個（銅幣和靈感碎片不算）；大箱子不限種類，合計 ${num(sg.CHEST_CAP)} 個，背包放不下的會自動收進去。</p>
        <div class="row"><button class="mk"${ok ? '' : ' disabled'}>做大箱子</button><button class="close">關閉（Esc）</button></div></div>`);
      const b = root.querySelector('.mk'); if (b) b.onclick = () => { if (stats().opened >= sg.NEED_CHESTS) { sg.build(); note = '大箱子做好了！'; show(); } };
      root.querySelector('.close').onclick = m.close; return;
    }
    const bag = Object.entries(inv.all()).filter(([k, n]) => n > 0 && !inv.EXEMPT.includes(k));
    const L = num(sg.level(), 1), nx = sg.LEVELS[L + 1];
    // item names and counts come from stored (possibly imported) data: names are escaped, counts forced to numbers
    const row = (k, n, to) => `<li class="rec"><div><b>${esc(name(k))}</b> <small>${num(n)}</small></div><div><button data-m="${to}" data-k="${esc(k)}" data-n="1">${to === 'store' ? '存 1' : '取 1'}</button> <button data-m="${to}" data-k="${esc(k)}" data-n="${num(n)}">${to === 'store' ? '全存' : '全取'}</button></div></li>`;
    const boxHtml = L >= 3 ? sg.sorted().map(g => `<li class="rec"><b>${esc(g.name)}</b></li>${g.list.map(([k, n]) => row(k, n, 'take')).join('')}`).join('') : Object.entries(sg.items()).map(([k, n]) => row(k, n, 'take')).join('');
    // FC-FINAL-005: the upgrade counts (and pays from) the backpack and this warehouse together
    const costTxt = c => Object.entries(c).map(([k, n]) => `<span class="${sg.upgradeCount(k) >= n ? 'ok' : 'no'}">${esc(name(k))} ${num(sg.upgradeCount(k))}/${n}</span>`).join('　') + '<br><small>（背包＋大箱子合計）</small>';
    const up = nx ? `<div class="rec"><div><b>升級到 Lv${L + 1}</b><br><small>${esc(nx.text)}</small><br>${costTxt(nx.cost)}<br><small>先過一組綜合試煉（${nx.n} 題，答錯不扣任何東西）</small></div><button class="up"${sg.canPayUpgrade(nx.cost) ? '' : ' disabled'}>升級</button></div>` : '<p class="ok">已是最高等級。</p>';
    // the storage house: hand in materials, then pick the spot
    const H = sg.HOUSE.cost, hc = escrow.covered('storagehouse', H), hHeld = escrow.held('storagehouse');
    const hCost = Object.entries(H).map(([k, n]) => { const have = escrow.countFor('storagehouse', k); return `<span class="${have >= n ? 'ok' : 'no'}">${esc(name(k))} ${num(have)}/${n}${hHeld[k] ? `（已交 ${hHeld[k]}）` : ''}</span>`; }).join('　');
    const houseHtml = sg.house() ? `<p class="ok">倉庫小屋：已蓋好（5 個大箱子，合計 ${num(sg.HOUSE_CAP)}）。</p>`
      : `<div class="rec"><div><b>倉庫小屋</b><br><small>${esc(sg.HOUSE.text)}</small><br>${hCost}</div><div><button class="hand"${hc ? ' disabled' : ''}>先交身上有的</button> <button class="place"${hc ? '' : ' disabled'}>選位置蓋</button></div></div>`;
    const over = sg.over();
    m.open(`<div class="card wide"><h2>${sg.house() ? '倉庫小屋' : '大箱子'}　Lv${L}</h2>${note ? `<p class="ok">${esc(note)}</p>` : ''}
      <p class="sub">${esc(sg.LEVELS[L]?.text)}</p>
      <p><b>${num(sg.total())}</b>／${num(sg.capacity())} 個（種類不限）・背包 ${num(inv.kinds())}／${inv.MAX_KINDS} 種，每種最多 ${inv.MAX_EACH} 個。</p>
      ${over ? `<p class="warn">舊存檔裡的東西比新的容量多 ${num(over)} 個：全部都還在，只是要先取出一些，才能再存進來。</p>` : ''}
      ${L >= 3 ? '<div class="row"><button class="tidy">一鍵整理背包（每種留 5 個）</button></div>' : ''}
      <h3>升級</h3>${up}${houseHtml}
      <h3>背包</h3><ul class="qs">${bag.map(([k, n]) => row(k, n, 'store')).join('') || '<li class="rec">空的</li>'}</ul>
      <h3>${sg.house() ? '5 個大箱子' : '大箱子'}${L >= 3 ? '（已分類）' : ''}</h3><ul class="qs">${boxHtml || '<li class="rec">空的</li>'}</ul>
      <div class="row"><button class="close">關閉（Esc）</button></div></div>`);
    note = '';
    root.querySelectorAll('[data-m]').forEach(b => { b.onclick = () => move(b.dataset.k, +b.dataset.n, b.dataset.m); });
    const tb = root.querySelector('.tidy'); if (tb) tb.onclick = () => { const n = sg.tidy(); note = n ? `整理好了，收進 ${n} 個。` : '背包裡沒有超過 5 個的東西（或箱子滿了）。'; show(); };
    const hb = root.querySelector('.hand'); if (hb) hb.onclick = () => { const mv = escrow.contribute('storagehouse', H); note = Object.keys(mv).length ? `交進工地：${Object.entries(mv).map(([k, n]) => `${name(k)} ${n}`).join('、')}` : '身上沒有還缺的材料。'; show(); };
    const pb = root.querySelector('.place'); if (pb) pb.onclick = () => { m.close(); emit('storage:place', {}); };
    const ub = root.querySelector('.up'); if (ub) ub.onclick = async () => {
      if (!nx || !sg.canPayUpgrade(nx.cost)) return;
      root.hidden = true; const r = await trial({ key: `storage:${L + 1}`, title: `大箱子 Lv${L + 1} 綜合試煉`, packs: [], n: nx.n, hard: L >= 2 }); root.hidden = false; emit('lock', { on: true });
      if (!r.ok) { note = '試煉先放著也沒關係，材料沒有動。'; return show(); }
      if (!sg.canPayUpgrade(nx.cost)) return show();
      if (!sg.payUpgrade(nx.cost)) return show(); sg.setLevel(L + 1); note = `升到 Lv${L + 1}！`; emit('toast', { text: `大箱子升到 Lv${L + 1}：${nx.text}` }); show();
    };
    root.querySelector('.close').onclick = m.close;
  }
  on('inventory', () => { if (m.isOpen && sg.built()) show(); }); on('storage', () => { if (m.isOpen && sg.built()) show(); });
  on('interact', ({ id }) => { if (id === 'chest' || id === 'storagehouse') show(); });
}
