// The permit prompt (shown where you are stopped), the 許可證 tab list, and the mine that opens with the mining permit.
import { emit, on } from '../core/events.js';
import * as inv from '../core/inventory.js';
import { clock } from '../core/clock.js';
import { trial } from '../core/trial.js';
import { PERMITS, has } from '../core/permit.js';
import { level } from './build.js';
import { esc, modal } from './common.js';

const PACK_NAME = { 'html-css-1': 'HTML', 'css-1': 'CSS', 'javascript-1': 'JavaScript', 'jquery-1': 'jQuery' };
const MKEY = 'forest-camp.mineday';
const info = id => { const p = PERMITS[id]; return `${esc(p.what)}。試煉：${p.n} 題（${p.packs.map(x => PACK_NAME[x]).join('＋')}，含一題要自己寫的）。`; };

export async function takePermit(id) {
  const p = PERMITS[id];
  const r = await trial({ key: `permit:${id}`, title: `${p.name}・綜合試煉`, packs: p.packs, n: p.n, hard: false });
  emit('toast', { text: r.ok ? `取得${p.name}！${p.what}。` : '試煉先放著沒關係，隨時可以再來。' });
  emit('permit', { id, ok: r.ok });
  return r.ok;
}

// the list shown in 莉亞's 許可證 tab
export function permitPanel() {
  return `<ul class="qs">${Object.entries(PERMITS).map(([id, p]) => `<li class="rec"><div><b>${esc(p.name)}</b> ${has(id) ? '<span class="ok">已取得</span>' : ''}<br><small>${info(id)}</small></div>${has(id) ? '<button disabled>已通過</button>' : `<button data-permit="${id}">去考</button>`}</li>`).join('')}</ul>
    <p class="sub">許可證只管「額外」的好東西，主線不需要。試煉隨時可以放棄，答錯、看提示都不扣東西。</p>`;
}
export function wirePermit(root, again) {
  root.querySelectorAll('[data-permit]').forEach(b => {
    b.onclick = async () => { root.hidden = true; await takePermit(b.dataset.permit); root.hidden = false; emit('lock', { on: true }); again(); };
  });
}

export function initPermits(root) {
  const m = modal(root);
  on('permitask', ({ id }) => {
    const p = PERMITS[id]; if (!p) return;
    if (!window.__learn?.ready) return emit('toast', { text: '題庫還在載入，等一下再試。' });
    m.open(`<div class="card"><h2>需要${esc(p.name)}</h2><p>${info(id)}</p><p class="sub">不需要的話直接關掉就好，主線完全不受影響。</p>
      <div class="opts"><button data-a="go">現在去考（綜合試煉）</button></div><button class="close">先不用（Esc）</button></div>`);
    root.querySelector('.close').onclick = m.close;
    root.querySelector('[data-a=go]').onclick = async () => { m.close(); await takePermit(id); };
  });
  // the mine: with the mining permit it pays out ore once a day
  // V2 Sprint 3: the mine is the quarry site (ui/site.js). The permit's daily payout is its 「自己敲礦脈」 service there,
  // with the same numbers and the same day key (forest-camp.mineday), until 石恩 runs the mine.
  on('interact', ({ id }) => { if (id === 'mine') emit('site:open', { id: 'quarry' }); });
}
