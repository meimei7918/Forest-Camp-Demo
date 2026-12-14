// 營地計畫: big, expensive things the camp builds together. They are where the surplus goes, and each one makes the camp work a
// little better (more free fishing, a better price at the market, a shown map of chests, faster ore, a daily review bonus).
// 區域據點: an outpost in a wild region: its own chest each morning, and a place to travel to from any other outpost or the camp.
import { emit, on } from './events.js';
import * as inv from './inventory.js';
import { registerMore } from './achievements.js';
import { normalisePlan } from './wellplan.js';

const KEY = 'forest-camp.projects';
// FC-FINAL-009: st.sites = { well: <plan> } (see core/wellplan.js): where a project is planned / was built. Optional: older saves have
// no `sites` and behave exactly as before; a well built before this existed stays built, with no invented location.
let st = { built: {}, outposts: {}, sites: {} };
try { st = { ...st, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* first run */ }
if (!st.sites || typeof st.sites !== 'object' || Array.isArray(st.sites)) st.sites = {};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode */ } emit('projects', {}); };

export const PROJECTS = {
  dock: { name: '碼頭', icon: '⚓', cost: { wood: 40, stone: 10, reed: 12, coin: 400 }, fx: '每天免挑戰釣魚 +3 條。' },
  market: { name: '市集攤位', icon: '🏪', cost: { wood: 30, wheat: 10, reed: 6, coin: 500 }, fx: '阿禾收購價 +10%。' },
  tower: { name: '瞭望塔', icon: '🗼', cost: { wood: 50, darkwood: 12, stone: 30, coin: 600 }, fx: '小地圖上一直顯示所有寶箱位置（不用先開放區域）。' },
  crane: { name: '礦場起重機', icon: '🏗️', cost: { wood: 30, stone: 40, ore: 12, crystal: 6, coin: 700 }, fx: '敲石頭掉礦石的機率 +50%。' },
  reading: { name: '讀書亭', icon: '📚', cost: { wood: 25, peat: 8, crystal: 4, coin: 450 }, fx: '每天第一次完成「今日複習」的題目，靈感碎片 +3。' },
  well: { name: '水井', icon: '🪣', cost: { stone: 30, wood: 20, peat: 8, wheat: 8, coin: 350 }, fx: '每天早上農地與小屋的補給多 2 個漿果、1 個香草。' },
};
export const OUTPOST_REGIONS = { 0: '花野', 1: '岩地礦場', 2: '雪山', 3: '暗影森林', 5: '東谷湖', 6: '沼澤', 7: '南野', 8: '果樹林' };
// outpost cost: the region's own material is the main part
const OWN = { 0: 'flower', 1: 'ore', 2: 'crystal', 3: 'darkwood', 5: 'reed', 6: 'peat', 7: 'wheat', 8: 'fruit' };
export const outpostCost = reg => ({ wood: 20, stone: 10, coin: 250, [OWN[reg]]: reg === 1 || reg === 0 || reg === 8 ? 12 : 8 });

export const has = id => !!st.built[id];
export const outposts = () => st.outposts;
export const hasOutpost = reg => !!st.outposts[reg];
const can = need => Object.entries(need).every(([k, n]) => inv.count(k) >= n);
export const lack = need => Object.entries(need).filter(([k, n]) => inv.count(k) < n).map(([k, n]) => `${inv.ITEMS[k]} ${inv.count(k)}/${n}`).join('、');
export function build(id) {
  const p = PROJECTS[id]; if (!p || st.built[id]) return false;
  if (!can(p.cost)) { emit('toast', { text: `材料不夠：${lack(p.cost)}` }); return false; }
  inv.remove(p.cost); st.built[id] = Date.now(); save();
  emit('toast', { text: `${p.name}完成了！${p.fx}` }); return true;
}
export function buildOutpost(reg, pos) {
  if (st.outposts[reg]) return false;
  const c = outpostCost(reg);
  if (!can(c)) { emit('toast', { text: `材料不夠：${lack(c)}` }); return false; }
  inv.remove(c); st.outposts[reg] = pos; save();
  emit('toast', { text: `${OUTPOST_REGIONS[reg]}據點完成！每天早上多一個寶箱，也能從這裡傳送。` }); return true;
}
// ---- FC-FINAL-009: planned sites (only the well uses this) -------------------------------------------------------------------
export const site = id => normalisePlan(st.sites[id]); // cleaned copy, or null
export function planSite(id, plan) { // a planning decision: never builds, never pays
  if (!PROJECTS[id] || st.built[id]) return false;
  const p = normalisePlan({ ...plan, status: 'planned' }); if (!p) return false;
  st.sites[id] = p; save(); return true;
}
// Build at the planned site, as one step: check the live site → check materials → pay (bag, then linked warehouse, as build())
// → mark built + record the location in the same save. Returns { ok, reasons }. Nothing is paid when any check fails.
export function buildAtSite(id, check) {
  const p = PROJECTS[id], plan = site(id);
  if (!p) return { ok: false, reasons: ['沒有這個計畫。'] };
  if (st.built[id]) return { ok: false, reasons: [`${p.name}已經蓋好了。`] };
  if (!plan) return { ok: false, reasons: ['還沒有選好位置。'] };
  const c = check(plan.tile);
  if (!c || !c.ok) return { ok: false, reasons: c?.reasons?.length ? c.reasons : ['這個位置現在不能蓋。'], invalid: true };
  if (!can(p.cost)) return { ok: false, reasons: [`材料不夠：${lack(p.cost)}`] };
  inv.remove(p.cost);
  st.built[id] = Date.now(); st.sites[id] = { ...plan, status: 'built', builtDay: c.day ?? null }; save();
  emit('toast', { text: `${p.name}完成了！${p.fx}` }); emit('sitebuilt', { id, tile: [...plan.tile] });
  return { ok: true, reasons: [] };
}
export const extraFreeFish =() => (has('dock') ? 3 : 0);
export const marketBonus = () => (has('market') ? 0.1 : 0);
export const towerOn = () => has('tower');
export const oreBoost = () => (has('crane') ? 1.5 : 1);
export const readingBonus = () => has('reading');
export const wellOn = () => has('well');

registerMore([
  { id: 'pj_1', group: '建設', name: '第一項營地計畫', desc: '完成一項營地計畫', test: () => Object.keys(st.built).length >= 1, reward: { coin: 100 } },
  { id: 'pj_all', group: '建設', name: '小村工程隊', desc: '完成全部 6 項營地計畫', test: () => Object.keys(st.built).length >= 6, reward: { coin: 400, title: '工程隊長' }, prog: () => [Object.keys(st.built).length, 6] },
  { id: 'op_4', group: '建設', name: '據點網', desc: '建好 4 個區域據點', test: () => Object.keys(st.outposts).length >= 4, reward: { coin: 300 }, prog: () => [Object.keys(st.outposts).length, 4] },
]);
void on;
