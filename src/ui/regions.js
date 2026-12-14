// The notice shown when you reach a region you may not enter yet (core/regions.js).
import { on, emit } from '../core/events.js';
import { PERMITS } from '../core/permit.js';
import { level } from '../core/progress.js';
import { NAMES, REQ, missing, GATE_NAME } from '../core/regions.js';
import { takePermit } from './permits.js';
import { esc, num, modal } from './common.js';

export function initRegions(root) {
  const m = modal(root); let quietUntil = 0;
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && !root.hidden) quietUntil = Date.now() + 3000; });
  on('regionlock', ({ id }) => {
    if (Date.now() < quietUntil || m.isOpen) return;
    const r = REQ[id], ms = missing(id);
    m.open(`<div class="card"><h2>${esc(NAMES[id])}還不能進去</h2>
      <p class="sub">要往這裡走，需要開拓等級和許可證。不用急，隨時可以再回來；你什麼都不會失去。</p>
      <ul class="req"><li class="${ms.lv ? 'no' : 'ok'}">${ms.lv ? '✘' : '✔'} 開拓等級 Lv${r.lv}（你現在 Lv${num(level())}）</li>
        ${r.permits.map(p => `<li class="${ms.permits.includes(p) ? 'no' : 'ok'}">${ms.permits.includes(p) ? '✘' : '✔'} ${esc(PERMITS[p].name)}${ms.permits.includes(p) ? `　<button class="rg" data-p="${p}">現在去考</button>` : ''}</li>`).join('')}${r.gate ? `<li class="${ms.gate ? 'no' : 'ok'}">${ms.gate ? '✘' : '✔'} ${esc(GATE_NAME[r.gate] || r.gate)}</li>` : ''}</ul>
      <p class="sub">開拓等級靠答題、試煉、怪物、作業回報和每週練習累積。</p>
      <button class="close">先不去（Esc）</button></div>`);
    root.querySelector('.close').onclick = () => { quietUntil = Date.now() + 3000; m.close(); };
    root.querySelectorAll('[data-p]').forEach(b => { b.onclick = async () => { m.close(); await takePermit(b.dataset.p); }; });
  });
  on('regionopen', ({ id }) => emit('toast', { text: `開拓許可通過：可以進入${NAMES[id]}了。` }));
}
