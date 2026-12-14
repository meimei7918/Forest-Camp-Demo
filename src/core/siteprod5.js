// V2 Sprint 5: what the five new regional sites do. Each region plays differently (no shared "collect a daily reward" loop):
//   巡山員小屋 (ranger, 老周)  — an observation ROUND: walk to the mountain cairns, each reads the real terrain (elevation tier and
//                               snow cover from world.json) plus today's season and weather; a full round logs a snowline record,
//                               finds crystal, and 老周 forecasts the weather (the game's own deterministic weather, so it is true).
//   暗林巫師小屋 (wizard, 莫里斯) — paid knowledge TRIALS (fee refunded if you fail or leave) whose first win gives the fog lantern
//                               (the shadow forest's fog stops halving your lamp); plus a darkwood-plank bench.
//   沼澤藥草師 (herbalist, 瑪琳) — SUPPLIES made from other regions' goods (honey, flower oil, bread, fruit) that are used elsewhere
//                               (miner → quarry, travel → ranger round, night → wizard fee, artisan → caravan order); every 5th
//                               batch pays a cooperation commission; the unfinished marsh recipe becomes 改良藥方.
//   南路守衛 + 商隊停靠點 (guard 凱爾, caravan 伊娜) — a SCHEDULE: the caravan comes every 5 days and stays 2, with finite stock and
//                               one-per-visit orders; 凱爾 shows the dates and takes pre-orders. Missing a visit never blocks anything.
// All numbers are TEST values (GDD marks them TEST). Save: inside forest-camp.sites (data per site), no new storage key.
import * as inv from './inventory.js';
import * as sites from './sites.js';
import { clock } from './clock.js';
import { calendar } from './calendar.js';
import { weather, forecast, regionWeather } from './weather.js';
import { snowCover } from './elevation.js';
import { emit, on } from './events.js';

const staffed = id => sites.state(id) === 'staffed';
const lv = id => sites.level(id);

// ---- ranger: the snowline round ------------------------------------------------------------------------------------------------
export const CAIRNS = 3; // + 1 at Lv2 (world/sites.js places 4; the 4th only counts from Lv2)
export const cairnCount = () => CAIRNS + (lv('ranger') >= 1 ? 1 : 0);
const BASE_T = [7, 15, 6, -3]; // spring summer autumn winter, °C at the lowlands (TEST)
const W_ADJ = { clear: 1, rain: -1, fog: 0 };
// a reading: the tier and the x position give snow cover (core/elevation.js); temperature drops 4 °C per tier (TEST lapse rate)
export function reading(level, x, d = clock.day, type = weather.type) {
  const t = BASE_T[calendar(d).idx] + (W_ADJ[type] ?? 0) - 4 * level;
  return { level, temp: t, snow: Math.round(snowCover(level, x) * 100) };
}
// the snowline estimate of one round: the tier where the temperature reaches 0 °C, from today's readings (linear fit on 2+ points)
export function snowline(rs) {
  if (rs.length < 2) return null;
  const n = rs.length, mx = rs.reduce((a, r) => a + r.level, 0) / n, my = rs.reduce((a, r) => a + r.temp, 0) / n;
  const sxx = rs.reduce((a, r) => a + (r.level - mx) ** 2, 0); if (!sxx) return null;
  const k = rs.reduce((a, r) => a + (r.level - mx) * (r.temp - my), 0) / sxx; if (k >= 0) return null;
  return Math.round((mx - my / k) * 10) / 10;
}
const rd = () => { const d = sites.data('ranger'); d.round ||= { day: 0, seen: {} }; d.log ||= []; return d; };
export const roundToday = () => { const d = rd(); return d.round.day === clock.day ? d.round.seen : {}; };
// observe cairn i (E at the cairn). The first full round (before 老周 moves in) is the recruit condition.
export function observe(i, level, x) {
  if (!sites.atLeast('ranger', 'repaired')) return { ok: false, why: '路標上的字被雪蓋住了。先把巡山員小屋修好，拿到觀測簿再來。' };
  if (i >= cairnCount()) return { ok: false, why: '這個路標要等小屋升級後才列入觀測。' };
  const d = rd(); if (d.round.day !== clock.day) d.round = { day: clock.day, seen: {} };
  if (d.round.seen[i]) return { ok: false, why: '這個路標今天已經記過了。' };
  const r = d.round.seen[i] = reading(level, x, clock.day, regionWeather(clock.day, 2).type) /* REV3: cairns stand on 雪山 (region 2): its own snow */; const n = Object.keys(d.round.seen).length;
  let text = `路標 ${i + 1}：${['低地', '山麓', '岩山', '亞高山', '高山雪地'][level]}，${r.temp}°C，積雪 ${r.snow}%。（今天 ${n}／${cairnCount()}）`;
  if (n >= cairnCount()) {
    const rs = Object.values(d.round.seen), line = snowline(rs);
    d.log.push({ day: clock.day, line, rs }); if (d.log.length > 14) d.log.shift();
    sites.setFlag('cairns');
    if (staffed('ranger')) {
      let c = 1 + (lv('ranger') >= 1 ? 1 : 0);
      if (inv.count('travel_supply') > 0) { inv.remove({ travel_supply: 1 }); c++; text += ' 用掉一份高山補給，多走了一段。'; }
      inv.add('crystal', c); text += ` 一輪觀測完成：雪線大約在第 ${line ?? '?'} 層。沿路撿到冰晶 ×${c}。`;
    } else text += ' 一輪觀測完成！把觀測簿交給老周吧。';
  }
  sites.persist(); emit('site', { id: 'ranger' });
  return { ok: true, text };
}
export const forecastDays = () => Array.from({ length: lv('ranger') >= 1 ? 3 : 1 }, (_, k) => ({ day: clock.day + k + 1, type: forecast(clock.day + k + 1) }));

// ---- wizard: paid trials and the fog lantern --------------------------------------------------------------------------------
export const TRIALS = { normal: { fee: 25, n: 3, hard: false, name: '霧中試煉' }, hard: { fee: 60, n: 4, hard: true, name: '困難試煉', lv: 1 } };
export const fogLamp = () => sites.flag('foglamp');
export function trialFee(k) { const t = TRIALS[k]; return inv.count('night_supply') > 0 ? Math.ceil(t.fee / 2) : t.fee; }
let pending = null; // { k, fee, night } while a trial is open
export function startTrial(k) {
  const t = TRIALS[k]; if (!t || !staffed('wizard')) return { ok: false, why: '莫里斯還沒有住下。' };
  if (t.lv && lv('wizard') < t.lv) return { ok: false, why: '困難試煉要等小屋升級。' };
  if (sites.usedToday('wizard', 'trial')) return { ok: false, why: '莫里斯今天只出一次題。明天早上 7 點再來。' };
  const fee = trialFee(k); if (inv.count('coin') < fee) return { ok: false, why: `學費 ${fee} 銅幣不夠。` };
  const night = fee < t.fee; inv.remove({ coin: fee, ...(night ? { night_supply: 1 } : {}) });
  pending = { k, fee, night }; emit('trial', { id: 'wizard', key: `wizard:${clock.day}:${k}`, title: `莫里斯的${t.name}`, n: t.n, hard: t.hard, note: '答錯或離開會退學費' });
  return { ok: true };
}
on('trialresult', ({ id, ok }) => {
  if (id !== 'wizard' || !pending) return; const p = pending; pending = null;
  if (!ok) { inv.add('coin', p.fee); if (p.night) inv.add('night_supply', 1); emit('toast', { text: `莫里斯把學費 ${p.fee} 銅幣退給你：「霧還在，明天再來。」` }); return; }
  sites.markUsed('wizard', 'trial');
  const first = sites.setFlag('foglamp'), dw = p.k === 'hard' ? 4 : 2;
  inv.add('darkwood', dw); if (p.k === 'hard') inv.add('crystal', 1);
  emit('toast', { text: `${first ? '莫里斯點亮你的燈：「霧燈。以後在暗林，你的燈不會被霧吃掉一半。」' : '試煉通過。'} 黑木 ×${dw}${p.k === 'hard' ? '、冰晶 ×1' : ''}` });
  emit('site', { id: 'wizard' });
});
export const PLANK = { need: { darkwood: 3, coin: 5 }, mins: 720 };
export function plank() {
  if (!staffed('wizard')) return { ok: false, why: '莫里斯還沒有住下。' };
  if (sites.queue('wizard', 'plank').length >= 1) return { ok: false, why: '工作台正在用。' };
  if (!inv.has(PLANK.need)) return { ok: false, why: `材料不夠：${sites.lack(PLANK.need).join('、')}` };
  inv.remove(PLANK.need); sites.enqueue('wizard', 'darkwood_plank', lv('wizard') >= 1 ? 2 : 1, { mins: PLANK.mins }, 'plank');
  return { ok: true, text: '莫里斯把黑木泡進藥水，大約 12 小時後變成黑木板。' };
}

// ---- herbalist: supplies across regions ----------------------------------------------------------------------------------------
export const HERB = {
  forest_supply: { name: '森林補給', need: { herb: 3, fruit: 1, coin: 8 }, use: '野外帶著走（可賣、可送禮）' },
  travel_supply: { name: '高山補給', need: { herb: 2, honey: 1, coin: 10 }, use: '雪山觀測一輪多走一段（多 1 塊冰晶）' },
  night_supply: { name: '夜行補給', need: { mushroom: 2, herb: 2, coin: 15 }, use: '莫里斯的試煉學費減半' },
  miner_supply: { name: '礦工補給', need: { herb: 2, bread: 1, coin: 12 }, use: '石恩的委託開採多 3 個礦石' },
  artisan_supply: { name: '工匠補給', need: { honey: 1, flower_oil: 1, coin: 15 }, use: '伊娜的商隊收購' },
  remedy: { name: '改良藥方', need: { herb: 3, peat: 1, reed: 1, honey: 1 }, use: '沒寫完的那一行：香草三份、泥炭一份、蘆葦，最後一味是蜂蜜', mins: 1080 },
};
export const herbCap = () => (lv('herbalist') >= 1 ? 4 : 2);
export const COOP_EVERY = 5, COOP_PAY = 40;
// "honey" in a recipe takes whichever honey you have (same rule as the mill)
export function herbNeed(k) {
  const need = { ...HERB[k].need };
  if (need.honey && inv.count('honey') < need.honey) for (const h of ['wild_honey', 'forest_honey']) if (inv.count(h) >= need.honey) { need[h] = need.honey; delete need.honey; break; }
  return need;
}
export function brew(k) {
  const r = HERB[k]; if (!r || !staffed('herbalist')) return { ok: false, why: '瑪琳還沒有住下。' };
  if (sites.queue('herbalist', 'herb').length >= herbCap()) return { ok: false, why: '藥台都在用。' };
  const need = herbNeed(k); if (!inv.has(need)) return { ok: false, why: `材料不夠：${sites.lack(need).join('、')}` };
  inv.remove(need); sites.enqueue('herbalist', k, k === 'travel_supply' && sites.flag('coop.X03') ? 2 : 1, { mins: r.mins || 720 }, 'herb'); // X03: 2 per batch
  const d = sites.data('herbalist'); d.coop = (d.coop || 0) + 1; let extra = '';
  if (d.coop % COOP_EVERY === 0) { inv.add('coin', COOP_PAY); extra = ` 合作滿 ${COOP_EVERY} 批，瑪琳分你 ${COOP_PAY} 銅幣佣金。`; }
  sites.persist();
  return { ok: true, text: `瑪琳開始做${r.name}，大約 ${(r.mins || 720) / 60} 小時後好。${extra}` };
}

// ---- guard + caravan: the schedule ---------------------------------------------------------------------------------------------
export const period = () => (lv('caravan') >= 1 ? 4 : 5);
export const stay = () => (lv('guard') >= 1 ? 3 : 2);
const startDay = () => sites.data('caravan').start || 0;
export function visitIndex(d = clock.day) { if (!staffed('caravan') || !startDay() || d < startDay()) return -1; const k = d - startDay(); return k % period() < stay() ? Math.floor(k / period()) : -1; }
export const visiting = (d = clock.day) => visitIndex(d) >= 0;
export function nextVisit(d = clock.day) { if (!staffed('caravan') || !startDay()) return null; for (let k = d; k < d + 30; k++) if (visiting(k) && !visiting(k - 1)) return k; return null; }
export const STOCK = { salt: { n: 6, price: 8 }, sugar: { n: 4, price: 10 }, glass: { n: 2, price: 25 } };
export const STOCK_LV2 = { dye: { n: 2, price: 20 } };
export const ORDERS = [
  { id: 'o1', need: { wild_honey: 5 }, pay: 125, text: '野花蜂蜜 5 罐' },
  { id: 'o2', need: { bread: 5, jam: 3 }, pay: 390, text: '麵包 5 個＋果醬 3 罐' },
  { id: 'o3', need: { metal_ingot: 5 }, pay: 300, text: '金屬錠 5 塊' },
  { id: 'o4', need: { artisan_supply: 2 }, pay: 110, text: '工匠補給 2 份' },
];
// V2 Sprint 8B fix: pre-orders are kept per visit (d.preBy[visitIndex]). Before, ordering for the NEXT visit while the caravan was
// here reset d.pre and silently dropped the reservations of the visit in progress. Older saves: d.pre/d.preFor become preBy once.
const cd = () => { const d = sites.data('caravan'); d.bought ||= {}; d.done ||= {}; d.pre ||= {}; d.preFor ??= -1; d.preBy ||= {};
  if (d.preFor >= 0 && Object.keys(d.pre).length && !d.preBy[d.preFor]) { d.preBy[d.preFor] = { ...d.pre }; d.pre = {}; }
  return d; };
export function stockLeft(item) {
  const i = visitIndex(); if (i < 0) return 0; const d = cd(), base = { ...STOCK, ...(lv('caravan') >= 1 ? STOCK_LV2 : {}) }[item]; if (!base) return 0;
  const pre = (d.preBy[i] || {})[item] || 0;
  const n = ['salt', 'sugar'].includes(item) && sites.flag('coop.X07') ? Math.ceil(base.n * 1.5) : base.n; // X07 第一支商隊
  return n + pre - ((d.bought[i] || {})[item] || 0);
}
export function buy(item) {
  const i = visitIndex(); if (i < 0) return { ok: false, why: '商隊不在。' };
  const p = ({ ...STOCK, ...STOCK_LV2 })[item]?.price; if (!p || stockLeft(item) <= 0) return { ok: false, why: '這次帶的賣完了。' };
  if (inv.count('coin') < p) return { ok: false, why: '銅幣不夠。' };
  if (inv.room(item) < 1) return { ok: false, why: '背包放不下了。' };
  inv.add(item, 1); inv.remove({ coin: p }); const d = cd(); (d.bought[i] ||= {})[item] = ((d.bought[i] || {})[item] || 0) + 1; sites.persist();
  return { ok: true, text: `買了 1 份${inv.ITEMS[item]}（${p} 幣）。` };
}
export const orderDone = id => { const i = visitIndex(); return i >= 0 && !!(cd().done[i] || {})[id]; };
export function fill(id) {
  const i = visitIndex(), o = ORDERS.find(x => x.id === id); if (i < 0 || !o) return { ok: false, why: '商隊不在。' };
  if (orderDone(id)) return { ok: false, why: '這張訂單這次已經交過了。' };
  if (!inv.has(o.need)) return { ok: false, why: `還差：${sites.lack(o.need).join('、')}` };
  inv.remove(o.need); inv.add('coin', o.pay); (cd().done[i] ||= {})[id] = clock.day; sites.persist();
  return { ok: true, text: `伊娜收下${o.text}，付你 ${o.pay} 銅幣。` };
}
// 凱爾's pre-order: reserve extra basic imports (salt, sugar) for the NEXT visit; paid when you buy them there
export const PRE_MAX = 6;
export function preorder(item) {
  if (!staffed('guard') || !staffed('caravan')) return { ok: false, why: '商隊還沒開始來。' };
  if (!['salt', 'sugar'].includes(item)) return { ok: false, why: '只能預訂鹽和糖。' };
  const d = cd(), nv = nextVisit(clock.day + (visiting() ? 1 : 0)); if (nv == null) return { ok: false, why: '還不知道下次什麼時候來。' };
  const idx = Math.floor((nv - startDay()) / period()), cur = visitIndex();
  for (const k of Object.keys(d.preBy)) if (+k < Math.min(idx, cur < 0 ? idx : cur)) delete d.preBy[k]; // past visits only
  const p = (d.preBy[idx] ||= {});
  if ((p[item] || 0) >= PRE_MAX) return { ok: false, why: `每次最多預訂 ${PRE_MAX} 份。` };
  p[item] = (p[item] || 0) + 1; d.preFor = idx; sites.persist();
  return { ok: true, text: `凱爾寫進信裡：下次商隊多帶 1 份${inv.ITEMS[item]}（第 ${nv} 天到）。` };
}
// the caravan's schedule starts on the day it was first invited
on('site', () => { if (staffed('caravan') && !sites.data('caravan').start) { sites.data('caravan').start = clock.day; sites.persist(); } });

// ---- the shadow forest's fog (region 3): darker than elsewhere all day; your lamp reaches half as far unless you have the fog lantern.
// Accessibility: a lighter fog that keeps the lamp at full range (a display preference, not progress: its own key, never in a save).
const FOG_KEY = 'forest-camp.lightfog';
export const lightFog = () => { try { return localStorage.getItem(FOG_KEY) === '1'; } catch (e) { return false; } };
export function setLightFog(v) { try { localStorage.setItem(FOG_KEY, v ? '1' : '0'); } catch (e) { /* private mode */ } emit('lampup', {}); }
export const SHADOW_REGION = 3;
// the darkness overlay inside the shadow forest: at least `floor` dark, tinted grey-green
export function shadowOverlay(o) {
  const floor = lightFog() ? 0.22 : 0.42, a = Math.max(o.a, floor), w = 0.5;
  return { r: Math.round(o.r + (34 - o.r) * w), g: Math.round(o.g + (48 - o.g) * w), b: Math.round(o.b + (44 - o.b) * w), a };
}
export const lampFactor = inShadow => (inShadow && !fogLamp() && !lightFog() ? (sites.flag('coop.X05') ? 0.75 : 0.5) : 1); // X05 黑暗中的燈
