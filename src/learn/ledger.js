// V2 Sprint 6: ONE cumulative learning-reward ledger shared by every learning system (question bank and trials learn/ui.js,
// study station ui/study.js, weekly homework steps ui/week.js) and the daily learning subsidies (workshop drill, reading
// kiosk, lesson review, portfolio review, traveller question, institute).
// Master GDD (AI-AND-WEBGIS): first independent +2 fragments / +4 XP, guided +1 / +2, reference answer 0 / +1 (XP only the first
// time). Each reward group pays at most 2 fragments and 4 XP over its lifetime. Going from reference/guided to independent
// pays only the DIFFERENCE, and only with a question of the group not seen before (an equivalent variant), never by
// resubmitting the question whose answer was just read. Practice stays unlimited and gives feedback; it just pays nothing more.
// Group = the item's own `rewardGroup` when the data has one (none yet), else its id: equivalent variants share a group.
// Old completion records (made before the ledger) count as already paid at their rank, so nothing is paid twice on migration
// and nothing paid in the past is taken back.
// Daily subsidies: they may still pay coins (a game-day-limited currency), but fragments and XP only on a day the ledger
// recorded NEW learning (a first completion or a rank upgrade). Mastered material can be reviewed forever without refilling
// fragments. Save: forest-camp.ledger = { g: { [group]: { rank, frag, xp, ids: [id], day } }, newDay, sub: { [source]: day } }
import { emit } from '../core/events.js';
import * as inv from '../core/inventory.js';
import { clock } from '../core/clock.js';

const KEY = 'forest-camp.ledger';
export const PAY = Object.freeze({ independent: { frag: 2, xp: 4 }, guided: { frag: 1, xp: 2 }, reference: { frag: 0, xp: 1 } });
export const RANK = Object.freeze({ reference: 1, guided: 2, independent: 3 });
const MODES = ['', 'reference', 'guided', 'independent'];
let L = { g: {}, newDay: 0, sub: {} };
try { L = { ...L, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; L.g ||= {}; L.sub ||= {}; } catch (e) { /* first run */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(L)); } catch (e) { /* private mode */ } };

export const groupOf = (item, prefix = 'q') => `${prefix}:${item?.rewardGroup || item?.id || item}`;
export const entry = g => L.g[g] || null;
export const newLearningToday = () => L.newDay === clock.day;

// Work out (and record) what a successful attempt pays. Does NOT add anything: see award().
//   prev = the engine's own older record of this id (its mode), used once to seed groups that predate the ledger.
export function settle(group, mode, { id = group, prev = null } = {}) {
  if (!PAY[mode]) return { frag: 0, xp: 0, first: false, upgraded: false };
  let e = L.g[group];
  if (!e && prev && RANK[prev]) e = L.g[group] = { rank: RANK[prev], frag: PAY[prev].frag, xp: PAY[prev].xp, ids: [id], day: 0, seeded: true };
  if (!e) {
    L.g[group] = { rank: RANK[mode], frag: PAY[mode].frag, xp: PAY[mode].xp, ids: [id], day: clock.day };
    L.newDay = clock.day; save();
    return { ...PAY[mode], first: true, upgraded: false };
  }
  const seen = e.ids.includes(id);
  if (!seen) { e.ids.push(id); if (e.ids.length > 30) e.ids.shift(); }
  if (RANK[mode] <= e.rank || seen) { save(); return { frag: 0, xp: 0, first: false, upgraded: false, why: RANK[mode] <= e.rank ? 'done' : 'same-item' }; }
  const frag = Math.max(0, PAY[mode].frag - e.frag), xp = Math.max(0, PAY[mode].xp - e.xp);
  e.rank = RANK[mode]; e.frag += frag; e.xp += xp; e.day = clock.day; L.newDay = clock.day; save();
  return { frag, xp, first: false, upgraded: true };
}
// settle + pay the fragments now; XP is returned so the caller can emit it with its own event (progress.js gains it)
export function award(group, mode, opts) {
  const r = settle(group, mode, opts);
  if (r.frag) inv.add('fragment', r.frag);
  if (r.frag || r.xp) emit('ledger', { group, mode, ...r });
  return r;
}
export const bestMode = g => MODES[L.g[g]?.rank || 0] || null;

// a daily learning subsidy: fragments (and XP) only on a day with new learning, once per source per day. Coins stay the
// caller's business. Returns the fragments paid (0 when blocked).
export function subsidy(source, frag) {
  if (!frag || !newLearningToday() || L.sub[source] === clock.day) return 0;
  L.sub[source] = clock.day; save(); inv.add('fragment', frag); return frag;
}
// V2 Sprint 6.1: fragments found as LOOT after a question (treasure chests, knowledge monsters). The questions themselves are
// paid by award(); extra loot fragments are paid only on a day with new learning, otherwise as coins (COIN_PER_FRAG each), so
// re-answering mastered questions never refills fragments. Returns { frag, coin } (the caller adds the coins).
export const COIN_PER_FRAG = 6;
export function loot(frag) {
  if (!frag) return { frag: 0, coin: 0 };
  if (newLearningToday()) { inv.add('fragment', frag); return { frag, coin: 0 }; }
  return { frag: 0, coin: frag * COIN_PER_FRAG };
}
export const subsidyText = '（碎片只在「今天學到新東西」的日子發；已經會的內容可以一直複習）';
export const totals = () => Object.values(L.g).reduce((a, e) => ({ frag: a.frag + e.frag, xp: a.xp + e.xp, n: a.n + 1 }), { frag: 0, xp: 0, n: 0 });
export const _reset = () => { L = { g: {}, newDay: 0, sub: {} }; }; // tests only
