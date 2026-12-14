// V2 sprint: the workbench is a crafting screen first. Before, interacting with it opened the question picker, with crafting
// as the 4th tab next to the whole question bank. Now: category tabs → item cards → one detail panel with a single 製作 button.
// Nothing about recipes or costs changed — it calls the same inventory functions (inv.craft / inv.make) as before.
// The question bank (出題/題目列表/題組) is still one click away under 「練習題目」, so every old function stays reachable.
import * as inv from '../core/inventory.js';
import { ITEMS } from '../core/inventory.js';
import { esc, ico } from './common.js';
import { level as bLevel } from './build.js';
import * as EQ from '../core/equip.js'; // V2 Sprint 8B: equipment kits
import { emit } from '../core/events.js';

const WHERE = {"branch":"野外撿","stone":"野外撿","wool":"阿禾的店","fragment":"第一次答對練習題","ore":"礦坑","fruit":"果樹"};
const INFO = { axe: '砍樹用', pick: '敲大石頭用', rod: '去河邊釣魚用', lamp: '隨身的燈，天黑時按 F 打開' };
const CATS = [['tools', '工具'], ['lights', '燈具'], ['food', '加工'], ['equip', '設備']];

function entries(cat, orchardLevel) {
  if (cat === 'equip') return Object.entries(EQ.KINDS).map(([kind, K]) => {
    const can = EQ.canLearn(kind), recs = Object.values(K.recipes).map(r => r.name).join('、');
    return { id: K.item, name: K.name, out: 1, count: inv.count(K.item),
      note: `自己操作的加工設備：${recs}。擺在營地空地，走近按 E。不收代工費，但要燃料或副料，也要時間。已擺 ${EQ.list().filter(m => m.kind === kind).length} 台。`,
      need: Object.entries(K.build).map(([k, n]) => ({ k, n, have: inv.count(k) })),
      lock: can ? null : `${K.teacherName}入住後才會教你做（他的據點入住）。`, state: !can ? 'locked' : inv.has(K.build) ? 'ready' : 'missing',
      make: () => { const r = EQ.craftKit(kind); if (!r.ok) emit('toast', { text: r.why }); else emit('toast', { text: r.text }); return r.ok; } };
  });
  if (cat === 'tools') return Object.entries(inv.RECIPES).map(([id, need]) => {
    const owned = !!inv.ownedTools()[id];
    return { id, name: inv.TOOLS[id], note: INFO[id], need: Object.entries(need).map(([k, n]) => ({ k, n, have: inv.count(k) })),
      state: owned ? 'done' : inv.has(need) ? 'ready' : 'missing', doneText: '已擁有', count: null, make: () => inv.craft(id), out: 1 };
  });
  return Object.entries(inv.MAKES).filter(([, m]) => (cat === 'food') === (m.group === '加工')).map(([id, m]) => {
    const locked = (m.lv && orchardLevel() < m.lv) || (m.ws && bLevel('workshop') < m.ws);
    return { id, name: ITEMS[id], note: m.note, out: m.n, count: inv.count(id),
      need: Object.entries(m.need).map(([k, n]) => (k === 'fruit' && m.anyFruit ? { k: 'fruit', label: '水果（任何種類）', n, have: inv.fruitCount() } : { k, n, have: inv.count(k) })),
      lock: locked ? (m.ws ? `工坊升到 Lv${m.ws} 後解鎖（雷恩的加工）` : `果園小屋升到 Lv${m.lv} 後解鎖`) : null, state: locked ? 'locked' : inv.canMake(id) ? 'ready' : 'missing', make: () => inv.make(id) };
  });
}

const STYLE = `<style>.wb .wbtabs{display:flex;gap:6px;margin:6px 0 10px}.wb .wbtabs button.on{background:#4b5f3c;border-color:#9fbf7a}
.wb .wbgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px}
.wb .wbc{display:flex;flex-direction:column;align-items:center;gap:2px;padding:8px 4px;min-height:96px;position:relative;text-align:center}
.wb .wbc.on{outline:2px solid #d9c27a}.wb .wbc small{opacity:.75;font-size:11px}.wb .wbc .tag{font-size:11px;border-radius:4px;padding:0 4px;margin-top:2px}
.wb .tag.ready{background:#3f6b3a}.wb .tag.missing{background:#5a4630}.wb .tag.locked{background:#444}.wb .tag.done{background:#2f4a5a}
.wb .wbdet{margin-top:12px;padding:10px;border:1px solid #ffffff22;border-radius:8px;display:grid;grid-template-columns:72px 1fr;gap:10px;align-items:start}
.wb .wbneed{list-style:none;padding:0;margin:6px 0;display:flex;flex-wrap:wrap;gap:6px 14px}.wb .wbneed li{display:flex;align-items:center;gap:4px}
.wb .ok{color:#9fd3a8}.wb .no{color:#f2a08a}.wb .wbfoot{display:flex;gap:8px;justify-content:space-between;margin-top:12px;flex-wrap:wrap}
.wb .primary{font-weight:bold;padding:6px 18px}.wb .msg{min-height:1.4em}</style>`;

export function openWorkbench(root, { orchardLevel = () => 0, onPractice, close } = {}) {
  let cat = 'tools', sel = null, msg = '';
  const render = () => {
    const list = entries(cat, orchardLevel);
    if (!list.some(e => e.id === sel)) sel = (list.find(e => e.state === 'ready') || list[0])?.id || null; // open on something useful
    const it = list.find(e => e.id === sel);
    const card = e => `<button class="wbc${e.id === sel ? ' on' : ''}" data-id="${e.id}">${ico(e.id, 40)}<span>${esc(e.name)}</span>
      ${e.count !== null ? `<small>身上有 ${e.count}</small>` : ''}<span class="tag ${e.state}">${{ ready: '可製作', missing: '缺材料', locked: '未解鎖', done: e.doneText || '完成' }[e.state]}</span></button>`;
    const det = it ? `<div class="wbdet"><div>${ico(it.id, 64)}</div><div><h3 style="margin:0">${esc(it.name)}${it.out > 1 ? ` ×${it.out}` : ''}</h3>
      <p class="sub" style="margin:2px 0">${esc(it.note || '')}</p>
      ${it.lock ? `<p class="warn">${esc(it.lock)}</p>` : `<ul class="wbneed">${it.need.map(n => `<li>${ico(n.k, 20)}<span>${esc(n.label || ITEMS[n.k] || n.k)}</span> <b class="${n.have >= n.n ? 'ok' : 'no'}">${n.have}/${n.n}</b></li>`).join('')}</ul>`}
      <button class="primary" data-make ${it.state === 'ready' ? '' : 'disabled'}>${it.state === 'done' ? '已擁有' : '製作'}</button>
      ${it.state === 'missing' ? `<p class="muted">去哪找：${[...new Set(it.need.filter(n => n.have < n.n).map(n => `${esc(n.label || ITEMS[n.k] || n.k)}→${WHERE[n.k] || '探索'}`))].join('、')}</p>` : ''}</div></div>` : '';
    const bag = inv.hasBag();
    root.innerHTML = `<div class="card wide wb v2">${STYLE}<h2>工作台</h2>${bag ? '' : '<div class="goal">🎒 <b>新手目標</b> 先到「練習」答對 2 題，做出背包</div>'}
      <div class="wbtabs" role="tablist">${CATS.map(([k, l]) => `<button role="tab" data-cat="${k}" class="${k === cat ? 'on' : ''}" aria-selected="${k === cat}">${l}</button>`).join('')}</div>
      <div class="wbgrid">${list.map(card).join('')}</div>${det}<p class="msg ok" aria-live="polite">${esc(msg)}</p>
      <div class="foot"><button class="${bag ? 'ghost' : 'primary'}" data-practice title="推薦練習、課程主題、全部題目與題組">練習 →</button><button class="ghost close">關閉（Esc）</button></div></div>`;
    root.querySelectorAll('[data-cat]').forEach(b => { b.onclick = () => { cat = b.dataset.cat; sel = null; msg = ''; render(); }; });
    root.querySelectorAll('.wbc').forEach(b => { b.onclick = () => { sel = b.dataset.id; msg = ''; render(); }; });
    root.querySelector('[data-make]')?.addEventListener('click', () => { if (it?.make()) { msg = `做好了：${it.name}${it.out > 1 ? ` ×${it.out}` : ''}`; } render(); });
    root.querySelector('[data-practice]').onclick = () => onPractice?.();
    root.querySelector('.close').onclick = () => close?.();
    root.querySelector('.wbc.on')?.focus();
  };
  render();
}
