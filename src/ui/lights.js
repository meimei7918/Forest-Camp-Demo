// The little menu beside a planted torch or street lamp: take it back, or (for a torch) upgrade it to a street lamp.
// The upgrade is a 綜合試煉 first, and the materials only go when it is passed.
import { emit } from '../core/events.js';
import * as inv from '../core/inventory.js';
import { ITEMS } from '../core/inventory.js';
import { trial } from '../core/trial.js';
import { esc, num, modal } from './common.js';
import { on } from '../core/events.js';

export const LAMP_COST = { ore: 1, wood: 1, fragment: 2, coin: 20 };
// REV2 2026-12-14 (user: no repeated quiz for an item already unlocked): the 綜合試煉 is asked only for the FIRST upgrade.
// Once 'gear:streetlamp' is passed (learn state, the same record the trial writes), later upgrades just pay the materials.
export const LAMP_TRIAL_KEY = 'gear:streetlamp';
export const lampUnlocked = () => !!window.__learn?.state?.().trials?.[LAMP_TRIAL_KEY];
const cost = c => Object.entries(c).map(([k, n]) => `<span class="${inv.count(k) >= n ? 'ok' : 'no'}">${ITEMS[k]} ${num(inv.count(k))}/${n}</span>`).join('　');

export function initLights(root) {
  const m = modal(root);
  on('torchmenu', ({ x, y, style, out }) => {
    const street = style === 'street';
    if (out) { // V2 Sprint 7: a torch the rain put out
      m.open(`<div class="card"><h2>熄掉的火把</h2><p class="sub">雨或強風把它吹熄了。用 1 根樹枝重新點燃（身上有 ${num(inv.count('branch'))}），或收回。雷恩工坊的防風路燈不會熄。</p>
      <div class="opts"><button data-a="light" ${inv.count('branch') > 0 ? '' : 'disabled'}>重新點燃</button><button data-a="take">收回</button></div><button class="close">關閉（Esc）</button></div>`);
      root.querySelector('.close').onclick = m.close;
      root.querySelector('[data-a=light]').onclick = () => { m.close(); emit('torchact', { act: 'light', x, y }); };
      root.querySelector('[data-a=take]').onclick = () => { m.close(); emit('torchact', { act: 'take', x, y }); };
      return;
    }
    m.open(`<div class="card"><h2>${street ? '路燈' : '火把'}</h2>
      <p class="sub">${street ? '亮度大、不會晃的路燈。' : '插在地上會一直亮。想要照得更亮更遠，就升級成路燈。'}</p>
      ${street ? '' : `<p><b>升級成路燈</b>：${cost(LAMP_COST)}</p><p class="sub">${lampUnlocked() ? '路燈做法已經學會了：直接用材料升級，不用再考。' : '第一次升級要過綜合試煉：3 題（HTML／CSS／JavaScript 混合，含一題要自己寫的）。通過才會用掉材料；之後再升級就不用考了。'}</p>`}
      <div class="opts">${street ? '' : `<button data-a="upgrade" ${inv.has(LAMP_COST) ? '' : 'disabled'}>${lampUnlocked() ? '升級' : '升級（先過試煉）'}</button>`}<button data-a="take">收回</button></div>
      <button class="close">關閉（Esc）</button></div>`);
    root.querySelector('.close').onclick = m.close;
    root.querySelector('[data-a=take]').onclick = () => { m.close(); emit('torchact', { act: 'take', x, y }); };
    const up = root.querySelector('[data-a=upgrade]');
    if (up) up.onclick = async () => { m.close(); await upgradeLamp(x, y); };
  });
}
// the upgrade itself (exported for tests): quiz only the first time, then just the materials
export async function upgradeLamp(x, y) {
  if (!lampUnlocked()) {
    const r = await trial({ key: 'gear:streetlamp', title: '路燈綜合試煉', packs: ['html-css-1', 'css-1', 'javascript-1'], n: 3 });
    if (!r.ok) { emit('toast', { text: '試煉先放著沒關係，材料沒動。' }); return { ok: false, quiz: true }; }
  }
  if (!inv.has(LAMP_COST)) { emit('toast', { text: '材料不夠了。' }); return { ok: false }; }
  inv.remove(LAMP_COST); emit('torchact', { act: 'upgrade', x, y }); return { ok: true };
}
