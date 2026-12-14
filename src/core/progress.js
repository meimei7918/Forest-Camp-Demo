// 開拓等級 and the study streak: everything you learn (new questions, trials, permits, monsters, Boss reports) earns a little
// experience, and learning on consecutive days builds a streak. Both only ever give things, nothing is taken away.
import { emit, on } from './events.js';
import * as inv from './inventory.js';
import { clock } from './clock.js';

const KEY = 'forest-camp.progress';
// V2 Sprint 6: slower XP (Master GDD XP-LEVELS.csv v2 TEST column). Old saves keep the level they already reached (never
// demoted); the next level needs the new total. FC-017 table: [0, 15, 40, 75, 120, 180, 260, 360, 480, 620, 800, 1000].
export const XP_AT = [0, 20, 60, 130, 230, 360, 520, 720, 970, 1270, 1620, 2050];
let p = { xp: 0, lvl: 1, streak: 0, last: 0, best: 0, once: {} };
try { p = { ...p, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* first run */ }
p.once ||= {};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* private mode */ } };

export const level = () => p.lvl;
export const streak = () => (p.last === clock.day || p.last === clock.day - 1 ? p.streak : 0);
export const best = () => p.best;
export const xpInfo = () => {
  const lo = XP_AT[p.lvl - 1], hi = XP_AT[p.lvl] ?? null;
  return { xp: p.xp, lo, hi, lvl: p.lvl, pct: hi ? Math.min(100, Math.round(100 * (p.xp - lo) / (hi - lo))) : 100 };
};
// one more free fish a day every three levels
export const levelFree = () => Math.floor(p.lvl / 3);

const STREAK_PAY = { 3: { coin: 40, text: '連續學習 3 天：銅幣 +40' }, 7: { fragment: 5, ore: 3, text: '連續學習 7 天：靈感碎片 +5、礦石 +3' }, 14: { coin: 150, fragment: 10, text: '連續學習 14 天：銅幣 +150、靈感碎片 +10' }, 30: { coin: 400, fragment: 20, text: '連續學習 30 天！銅幣 +400、靈感碎片 +20' } };

function touchStreak() {
  if (p.last === clock.day) return;
  p.streak = p.last === clock.day - 1 ? p.streak + 1 : 1;
  p.last = clock.day; p.best = Math.max(p.best, p.streak);
  const pay = STREAK_PAY[p.streak];
  if (pay) { for (const k of ['coin', 'fragment', 'ore']) if (pay[k]) inv.add(k, pay[k]); emit('toast', { text: pay.text }); }
  save(); emit('progress', {});
}

export function gain(xp) {
  touchStreak();
  p.xp += xp;
  while (p.lvl < XP_AT.length && p.xp >= XP_AT[p.lvl]) {
    p.lvl++;
    const coin = 25 * p.lvl, frag = 2 + (p.lvl % 3 === 0 ? 2 : 0);
    inv.add('coin', coin); inv.add('fragment', frag); if (p.lvl % 3 === 0) inv.add('ore', 2);
    emit('toast', { text: `開拓等級 Lv${p.lvl}！銅幣 +${coin}、靈感碎片 +${frag}${p.lvl % 3 === 0 ? '、礦石 +2，每天免挑戰釣魚多 1 條' : ''}。` });
  }
  save(); emit('progress', {});
}

// learning XP comes from the shared ledger (learn/ledger.js): it says how much a first completion / upgrade is worth
on('challenge', ({ mode, xp }) => gain(Number.isFinite(xp) ? xp : mode === 'independent' ? 4 : mode === 'guided' ? 2 : 1));
// non-learning XP (GDD: landmarks 5–10, surveys 10–20, repairs 20–35, residents 15–25, industry 20–40), each once
export function gainOnce(key, xp) { if (p.once[key]) return false; p.once[key] = clock.day; gain(xp); return true; }
// a trial pays XP once per trial (chests pay by the chest itself; a day-stamped key counts as the same trial every day)
const trialKey = k => String(k || '').replace(/:\d+(?=:|$)/g, '');
on('trialresult', ({ ok, key }) => { if (ok && key && !String(key).startsWith('chest:')) gainOnce(`trial:${trialKey(key)}`, 12); });
on('permit', ({ ok, id }) => { if (ok) gainOnce(`permit:${id || 'x'}`, 10); });
on('site', ({ id, step } = {}) => { if (id && step) gainOnce(`site:${id}:${step}`, { clear: 10, repair: 25, recruit: 20, upgrade: 30 }[step] || 0); });
on('lore', ({ id } = {}) => { if (id) gainOnce(`lore:${id}`, 6); });
on('monsterkill', () => gain(3));
on('perk', () => gain(60));
on('askqwin', () => gain(2));
