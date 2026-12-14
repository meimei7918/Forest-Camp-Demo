// 綜合試煉: a short mixed set of questions that gates an upgrade or a permit. Wrong answers and hints still cost nothing;
// you just can't move on until each question is solved, and you can walk away at any time (nothing is lost, the set re-rolls).
// The challenge panel in learn/ui.js runs it; callers just await the result.
import { emit, on } from './events.js';

let seq = 0;
const waiting = {};
// opts: { key, title, packs: [pack ids], n, hard, note }  →  { ok, mode }  (mode = the weakest completion mode in the set)
export function trial(opts) {
  if (!window.__learn?.ready) { emit('toast', { text: '題庫還在載入，等一下再試。' }); return Promise.resolve({ ok: false }); }
  return new Promise(res => { const id = ++seq; waiting[id] = res; emit('trial', { id, ...opts }); });
}
on('trialresult', ({ id, ok, mode }) => { const r = waiting[id]; delete waiting[id]; if (r) r({ ok: !!ok, mode }); });

// how many trials have been passed for a key prefix (used for 開拓等級 and the daily trial)
export const passed = (prefix = '') => {
  const t = window.__learn?.state().trials || {};
  return Object.keys(t).filter(k => k.startsWith(prefix)).length;
};
