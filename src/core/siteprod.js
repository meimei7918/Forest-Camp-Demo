// V2 Sprint 4: what each regional site produces, and the rules of the two regional WebGIS projects. Pure rules + save data
// (core/sites.js `data(id)`); the world (world/sites.js) draws plots and hives, the panel (ui/site.js) shows the services.
//
// 花野溫室 (greenhouse, 芙蘿): growing beds that ignore the season (the greenhouse has no winter) + a flower-oil still.
// 花野養蜂屋 (apiary, 米菈): hives that make honey from the flowers inside their buffer (r = HIVE_R). WHERE a hive stands decides
//   how much and which honey: dense meadow → 野花蜂蜜, forest edge (trees + flowers) → 森林蜂蜜, sparse → 普通蜂蜜. Flowers inside
//   two buffers are shared (each flower feeds only its nearest hive). Project P03 「蜂箱配置」 (buffer + attribute table).
// 果樹林農場 (farm, 禾生): field plots in the world: plant (seed fee), water (rain waters too), harvest. Nothing dies; an unwatered
//   or winter field just waits. Project P09 「農地紀錄與自動灌溉」 (data model + query + event) waters matching plots every 07:00.
// 池畔磨坊 (mill, 艾文): a processing line — flour, bread, honey bread, honey jam, miner supply (cross-region recipes).
// Numbers are the GDD test baseline (PRODUCTION-RECIPES.csv / ECONOMY-BALANCE.csv) where it has them; others are marked TEST.
import * as inv from './inventory.js';
import * as sites from './sites.js';
import { clock } from './clock.js';
import { calendar } from './calendar.js';
import { weather } from './weather.js';
import { emit } from './events.js';

const winterOn = d => calendar(d).idx === 3;
const seasonId = () => calendar().season.id;
const staffed = id => sites.atLeast(id, 'staffed');

// ---- greenhouse ------------------------------------------------------------------------------------------------------------
export const BEDS = {
  flower: { name: '野花苗', need: { flower: 1 }, out: 'flower', n: 5, days: 2 },
  herb: { name: '香草苗', need: { herb: 1 }, out: 'herb', n: 4, days: 2 },
  seed_fine: { name: '優質種子', need: { flower: 2, herb: 1 }, out: 'seed_fine', n: 2, days: 3 },
  foxglove: { name: '毛地黃（失落的藥用植物）', need: { foxglove: 1, flower: 2 }, out: 'foxglove', n: 3, days: 3 },
};
export const OIL = { need: { flower: 5, coin: 4 }, out: 'flower_oil', n: 1 }; // GDD flower_oil: flower 5, fee 4, sell 20
export const bedCap = () => (sites.level('greenhouse') >= 1 ? 4 : 2);
export const oilCap = () => (sites.level('greenhouse') >= 1 ? 2 : 1);
export function sow(kind) {
  const b = BEDS[kind]; if (!b || !staffed('greenhouse')) return { ok: false, why: '溫室還沒有人照顧。' };
  if (sites.queue('greenhouse', 'bed').length >= bedCap()) return { ok: false, why: '育苗台都種滿了。' };
  if (!inv.has(b.need)) return { ok: false, why: `需要 ${Object.entries(b.need).map(([k, n]) => `${inv.ITEMS[k]} ${n}`).join('、')}` };
  // V2 Sprint 8B: X02 (沒有名字的花) — 芙蘿's flower beds give 7 instead of 5
  const bn = b.out === 'flower' && sites.flag('coop.X02') ? 7 : b.n;
  inv.remove(b.need); sites.enqueue('greenhouse', b.out, bn, b.days, 'bed');
  return { ok: true, text: `芙蘿把${b.name}種下了，${b.days} 天後的早上可以收。` };
}

// ---- apiary --------------------------------------------------------------------------------------------------------------
export const HIVE_R = 72;          // buffer radius in world px (9 tiles)
export const HIVE_STORE = 6;       // a hive holds at most this many jars; then the bees just wait
export const hiveCap = () => (sites.level('apiary') >= 1 ? 4 : 2);
export const HONEY = ['honey', 'wild_honey', 'forest_honey'];
// f = flowers assigned to the hive (shared flowers go to the nearest hive), t = trees inside the buffer
export function honeyRule(f, t) {
  if (f >= 60) return { kind: 'wild_honey', n: 2 };
  if (t >= 5 && f >= 20) return { kind: 'forest_honey', n: f >= 50 ? 2 : 1 };
  if (f >= 25) return { kind: 'honey', n: 2 };
  if (f >= 10) return { kind: 'honey', n: 1 };
  return { kind: 'honey', n: 0 };
}
export const planDone = () => !!sites.data('apiary').plan;
export const hives = () => (sites.data('apiary').hives ||= []);
// positions + the coverage the world measured for them (world/sites.js calls this after placing or moving)
export function setHives(list) {
  const old = hives(), out = list.slice(0, hiveCap()).map((h, i) => ({ x: Math.round(h.x), y: Math.round(h.y), f: h.f | 0, t: h.t | 0, store: old[i]?.store || {} }));
  sites.data('apiary').hives = out; sites.persist(); emit('site', { id: 'apiary' });
}
// buffer + attribute count: every flower inside a hive's buffer feeds only its NEAREST hive; trees are counted per buffer
export function assign(list, flowers, trees, r = HIVE_R) {
  const out = list.map(h => ({ ...h, f: 0, t: 0 }));
  for (const [x, y] of flowers) { let best = -1, bd = r; out.forEach((h, i) => { const d = Math.hypot(h.x - x, h.y - y); if (d < bd) { bd = d; best = i; } }); if (best >= 0) out[best].f++; }
  for (const [x, y] of trees) for (const h of out) if (Math.hypot(h.x - x, h.y - y) < r) h.t++;
  return out;
}
// the P03 plan check: every hive placed, each feeds on >= 25 flowers (2 jars a day), no two buffers overlap
export function planCheck(list) {
  const placed = list.length >= hiveCap(), rich = list.length > 0 && list.every(h => h.f >= 25);
  const apart = list.every((a, i) => list.every((b, j) => j <= i || Math.hypot(a.x - b.x, a.y - b.y) >= 2 * HIVE_R));
  return { placed, rich, apart, ok: placed && rich && apart };
}
export function completePlan() { const d = sites.data('apiary'); if (d.plan) return false; d.plan = clock.day; sites.persist(); emit('site', { id: 'apiary' }); return true; }
// P09: the query is checked on a fixed test table (every case) and must also hold on the player's real plots
export const TEST_ROWS = [
  { id: 'T1', crop: '小麥', planted: true, watered: false, ready: false, days: 1 }, { id: 'T2', crop: '漿果', planted: true, watered: false, ready: false, days: 0 },
  { id: 'T3', crop: '小麥', planted: true, watered: true, ready: false, days: 2 }, { id: 'T4', crop: '（空）', planted: false, watered: false, ready: false, days: 0 },
  { id: 'T5', crop: '漿果', planted: true, watered: false, ready: true, days: 3 }, { id: 'T6', crop: '小麥', planted: true, watered: true, ready: true, days: 4 },
];
export const TEST_ANSWER = ['T1', 'T2'];
export function completeIrrigation(conds) { const d = sites.data('farm'); if (d.irrigation) return false; d.irrigation = { day: clock.day, rule: conds }; for (const p of plots()) if (p && !ripe(p)) p.wat = true; sites.persist(); emit('site', { id: 'farm' }); return true; }
export const hiveDaily = h => { const r = honeyRule(h.f, h.t); return { kind: r.kind, n: r.n ? r.n + (planDone() ? 1 : 0) : 0 }; };
const stored = h => Object.values(h.store || {}).reduce((a, b) => a + b, 0);
export function collectHoney() {
  let n = 0; const got = {};
  for (const h of hives()) for (const [k, v] of Object.entries(h.store || {})) if (v > 0) { got[k] = (got[k] || 0) + v; n += v; }
  if (n >= 3 && sites.level('apiary') >= 1) got.beeswax = 1;
  // V2 Sprint 7.3: all or nothing — if the honey does not fit (backpack + warehouse), it stays in the hives
  if (!inv.giveAll(got)) { inv.fullToast(); return {}; }
  for (const h of hives()) h.store = {};
  sites.persist(); emit('site', { id: 'apiary' });
  return got;
}
export const honeyWaiting = () => hives().reduce((a, h) => a + stored(h), 0);
// the cheapest honey the player has (recipes that say "honey" take any kind, plain first)
export const anyHoney = () => HONEY.find(k => inv.count(k) > 0) || null;

// ---- farm ----------------------------------------------------------------------------------------------------------------
export const CROPS = {
  wheat: { name: '小麥', out: 'grain', n: 4, days: 4, fee: 4, fav: 'summer' },
  berry: { name: '漿果', out: 'berry', n: 4, days: 3, fee: 3, fav: 'spring' },
};
export const plotCap = () => (sites.level('farm') >= 1 ? 8 : 4);
export const plots = () => { const d = sites.data('farm'); d.plots ||= []; while (d.plots.length < 8) d.plots.push(null); return d.plots; };
export const irrigation = () => !!sites.data('farm').irrigation;
export const needDays = p => Math.max(1, CROPS[p.crop].days - (p.fine ? 1 : 0));
export const ripe = p => !!p && p.grow >= needDays(p);
export function plant(i, crop, fine = false) {
  const c = CROPS[crop], ps = plots();
  if (!staffed('farm')) return { ok: false, why: '農場還沒有人管理。' };
  if (!c || i >= plotCap() || ps[i]) return { ok: false, why: '這塊田不能種。' };
  if (inv.count('coin') < c.fee) return { ok: false, why: `種子要 ${c.fee} 銅幣。` };
  if (fine && inv.count('seed_fine') < 1) fine = false;
  inv.remove(fine ? { coin: c.fee, seed_fine: 1 } : { coin: c.fee });
  ps[i] = { crop, grow: 0, wat: weather.type === 'rain' || irrigation(), fine, day: clock.day };
  sites.persist(); emit('site', { id: 'farm' });
  return { ok: true, text: `種下${c.name}${fine ? '（優質種子）' : ''}。${needDays(ps[i])} 天後可以收成。` };
}
export function water(i) { const p = plots()[i]; if (!p || p.wat || ripe(p)) return false; p.wat = true; sites.persist(); emit('site', { id: 'farm' }); return true; }
export function harvest(i) {
  const ps = plots(), p = ps[i]; if (!ripe(p)) return null;
  const c = CROPS[p.crop], n = c.n + (p.fine ? 2 : 0) + (c.fav === seasonId() ? 1 : 0);
  if (!inv.giveAll({ [c.out]: n })) { inv.fullToast(); return null; } // V2 Sprint 7.3: the ripe crop stays in the field
  ps[i] = null;
  const d = sites.data('farm'); d.harvests = (d.harvests || 0) + 1;
  sites.persist(); emit('site', { id: 'farm' });
  return { out: c.out, n, name: c.name };
}

// ---- P09: the plots as a data table, and the irrigation rule that comes out of the project ---------------------------------
// one row per open plot: the same fields the project's query builder offers
export const plotRows = () => plots().slice(0, plotCap()).map((p, i) => ({ id: `F${i + 1}`, crop: p ? CROPS[p.crop].name : '（空）', planted: !!p, watered: !!p && !!p.wat, ready: ripe(p), days: p ? p.grow : 0 }));
// the plots that really need water now (the project's answer is checked against this, live)
export const needWater = () => plotRows().filter(r => r.planted && !r.watered && !r.ready).map(r => r.id);
export function runQuery(conds, rows = plotRows()) { // conds = [{ field, op: '==' | '!=', value }], joined with AND
  const val = v => (v === 'true' ? true : v === 'false' ? false : v);
  return rows.filter(r => conds.every(c => (c.op === '!=' ? r[c.field] !== val(c.value) : r[c.field] === val(c.value)))).map(r => r.id);
}

// ---- mill ------------------------------------------------------------------------------------------------------------------
// GDD: flour grain 3 / fee 3 / sell 22; bread flour 1 + salt 1 / fee 3 / sell 40 / 0.5 day (no salt item: 艾文 supplies it, fee 5);
// honey_bread bread + honey / fee 5 / 75; honey_jam jam + honey / fee 5 / 68; miner_supply herb 2 + bread 1 / fee 12 (GDD lists it
// under the swamp herbalist, who is not built yet: 艾文 packs it until then — TEST).
export const MILL = {
  flour: { name: '麵粉', need: { grain: 3, coin: 3 }, out: 'flour', n: () => (sites.level('mill') >= 1 ? 2 : 1), mins: 360 },
  bread: { name: '麵包', need: { flour: 1, coin: 5 }, out: 'bread', n: () => 1, mins: 720 },
  honey_bread: { name: '蜂蜜麵包', need: { bread: 1, honey: 1, coin: 5 }, out: 'honey_bread', n: () => 1, mins: 720 },
  honey_jam: { name: '蜂蜜果醬', need: { jam: 1, honey: 1, coin: 5 }, out: 'honey_jam', n: () => 1, mins: 720 },
  miner_supply: { name: '礦工補給', need: { herb: 2, bread: 1, coin: 12 }, out: 'miner_supply', n: () => 1, mins: 720 },
};
export const millCap = () => (sites.level('mill') >= 1 ? 4 : 2);
// the actual items a recipe takes: "honey" becomes whichever honey the player has
export function millNeed(k) {
  const need = { ...MILL[k].need };
  if (need.honey) { const h = anyHoney(); if (h && h !== 'honey') { need[h] = need.honey; delete need.honey; } }
  // V2 Sprint 5: bread's 5-coin fee stood in for salt (provisional); with salt from 伊娜's caravan the mill uses 1 salt instead
  if (k === 'bread' && inv.count('salt') > 0) { delete need.coin; need.salt = 1; }
  if ((k === 'honey_bread' || k === 'honey_jam') && sites.flag('coop.X04')) delete need.coin; // V2 Sprint 8B: X04 花蜜與麵包
  return need;
}
export function mill(k) {
  const r = MILL[k]; if (!r || !staffed('mill')) return { ok: false, why: '磨坊還沒有人。' };
  if (sites.queue('mill', 'mill').length >= millCap()) return { ok: false, why: '加工台都在忙。' };
  const need = millNeed(k); if (!inv.has(need)) return { ok: false, why: `材料不夠：${sites.lack(need).join('、')}` };
  inv.remove(need); sites.enqueue('mill', r.out, r.n(), { mins: r.mins }, 'mill');
  return { ok: true, text: `艾文開始做${r.name}，大約 ${r.mins / 60} 小時後好。` };
}

// ---- the day passes (core/sites.js runs this once for EVERY day crossed, d = that day, last = today) -------------------------
sites.onDaily((d, last) => {
  // farm: watered fields grow one day (not in winter); then tomorrow's water: irrigation, or rain on the last day
  if (staffed('farm')) for (const p of plots()) {
    if (!p) continue;
    if (p.wat && !winterOn(d) && !ripe(p)) p.grow++;
    p.wat = irrigation() || (last && weather.type === 'rain');
  }
  // apiary: every hive fills by its daily honey (not in winter), up to its store
  if (staffed('apiary') && !winterOn(d)) for (const h of hives()) {
    const r = hiveDaily(h); if (!r.n) continue;
    const room = HIVE_STORE - stored(h); if (room <= 0) continue;
    h.store ||= {}; h.store[r.kind] = (h.store[r.kind] || 0) + Math.min(room, r.n);
  }
});
