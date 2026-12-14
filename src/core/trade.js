// V2 Sprint 8B: professional trading with regional residents, tied to professional trust (Master GDD specs/ECONOMY.md 交易規則:
// 專業商品 1.10–1.20, 特殊訂單 1.20–1.45; GDD trust = flags 入住 → 實作合作 → 跨區合作, core/relations.js trustLevel).
//   trust 1 (入住)      the resident buys the goods of their trade at ×1.10 of the base price (daily limit)
//   trust 2 (實作合作)  ×1.15, and sells a little of their regional specialty (limited stock per day)
//   trust 3 (跨區合作)  ×1.20, and posts one limited special order per week (×1.20–1.45)
// Anti-arbitrage: a specialty is sold at ×2.5 of base (also above every processing break-even, see SPEC_MARKUP), and no resident ever pays more than ×1.20 for ordinary goods, so
// buy-and-resell always loses. A special order pays ×1.45 at most and is limited to one per week per resident.
// Prices and limits are TEST values (not user decisions). State: sites.data(id).trade = { day, sold, bought: {item: n}, wk: n }.
import * as inv from './inventory.js';
import * as sites from './sites.js';
import { clock } from './clock.js';
import { trustFlags, trustLevel } from './relations.js';
import { crossDone, done as coopDone, byId as coopById } from './coop.js';

export const PRO_MULT = [1, 1.10, 1.15, 1.20];
export const DAILY_SELL = 12; // units a resident buys per day
// V2 Sprint 8D: ×1.5 was not enough — the 56-day model (tools/audit/simulate8d.mjs) found bought grain → flour, ore → ingot,
// darkwood → dark plank and flour + salt → bread each profitable by 6–9 coins. Break-even is ×1.7–2.25, so ×2.5 (TEST).
export const SPEC_MARKUP = 2.5;
export const PRO = {
  quarry: { goods: ['ore', 'cut_stone', 'metal_ingot', 'metal_part', 'crystal'], spec: { item: 'ore', n: 3 },
    order: { need: { metal_part: 2, cut_stone: 4 }, mult: 1.30, text: '石恩要修礦坑的軌道' } },
  greenhouse: { goods: ['flower', 'herb', 'seed_fine', 'foxglove', 'flower_oil'], spec: { item: 'seed_fine', n: 2 },
    order: { need: { flower_oil: 3, seed_fine: 2 }, mult: 1.25, text: '芙蘿要寄一份花油樣品給遠方的植物園' } },
  apiary: { goods: ['honey', 'wild_honey', 'forest_honey', 'beeswax'], spec: { item: 'wild_honey', n: 2 },
    order: { need: { beeswax: 4, honey_jam: 1 }, mult: 1.35, text: '米菈要做一批蜂蠟燈芯' } },
  farm: { goods: ['grain', 'berry', 'fruit', 'dried'], spec: { item: 'grain', n: 4 },
    order: { need: { dried: 3, grain: 6 }, mult: 1.20, text: '禾生要準備冬天的種糧' } },
  mill: { goods: ['flour', 'bread', 'jam', 'honey_bread'], spec: { item: 'flour', n: 3 },
    order: { need: { bread: 4, honey_bread: 1 }, mult: 1.30, text: '艾文的老客人訂了一籃麵包' } },
  wizard: { goods: ['darkwood', 'darkwood_plank', 'crystal', 'mushroom'], spec: { item: 'darkwood', n: 3 },
    order: { need: { darkwood_plank: 2, crystal: 2 }, mult: 1.40, text: '莫里斯要修他的觀星台' } },
  herbalist: { goods: ['herb', 'foxglove', 'peat', 'remedy', 'mushroom'], spec: { item: 'peat', n: 3 },
    order: { need: { remedy: 1, herb: 6 }, mult: 1.45, text: '瑪琳要送藥去下游的村子' } },
};
const sellBase = () => tradeSell; let tradeSell = {}; // the camp's base prices (ui/npc.js SELL), injected to avoid a UI import
export const setBasePrices = t => { tradeSell = t; };
export const base = item => sellBase()[item] || 0;
export const trust = id => trustLevel(trustFlags({ staffed: sites.atLeast(id, 'staffed'), level: sites.level(id), cross: crossDone(id) }));
const td = id => { const d = sites.data(id); d.trade ||= { day: -1, sold: 0, bought: {}, wk: -1 }; if (d.trade.day !== clock.day) { d.trade.day = clock.day; d.trade.sold = 0; d.trade.bought = {}; } return d.trade; };
export const buyPrice = (id, item) => Math.round(base(item) * PRO_MULT[trust(id)]);
export const sellLeft = id => Math.max(0, DAILY_SELL - td(id).sold);
// X06 (地圖沒有說的事): 石恩 keeps more ore aside for you
export const specN = id => (PRO[id].spec.n + (id === 'quarry' && coopDone(coopById.X06) ? 3 : 0));
export const specLeft = id => Math.max(0, specN(id) - (td(id).bought[PRO[id].spec.item] || 0));
export const specPrice = id => Math.ceil(base(PRO[id].spec.item) * SPEC_MARKUP);
export const week = () => Math.floor(clock.day / 7);
export const orderOpen = id => trust(id) >= 3 && td(id).wk !== week();
export const orderPay = id => { const o = PRO[id].order; return Math.round(Object.entries(o.need).reduce((a, [k, n]) => a + base(k) * n, 0) * o.mult); };

export function sellTo(id, item, n = 1) {
  const P = PRO[id]; if (!P || !P.goods.includes(item)) return { ok: false, why: '這個他不收。' };
  if (trust(id) < 1) return { ok: false, why: '要先請他入住。' };
  const k = Math.min(n, sellLeft(id), inv.count(item)); if (k <= 0) return { ok: false, why: sellLeft(id) ? '你身上沒有。' : `今天收夠了（每天 ${DAILY_SELL} 個），明天再來。` };
  const p = buyPrice(id, item);
  inv.remove({ [item]: k }); inv.add('coin', p * k); td(id).sold += k; sites.persist();
  return { ok: true, text: `賣了 ${inv.ITEMS[item]} ×${k}，每個 ${p} 幣（專業收購 ×${PRO_MULT[trust(id)].toFixed(2)}）。` };
}
export function buySpec(id) {
  const P = PRO[id]; if (!P) return { ok: false }; if (trust(id) < 2) return { ok: false, why: '要到專業信任「實作合作」（據點升級一次）。' };
  if (specLeft(id) <= 0) return { ok: false, why: '今天留給你的賣完了。' };
  const p = specPrice(id), item = P.spec.item;
  if (inv.count('coin') < p) return { ok: false, why: '銅幣不夠。' }; if (inv.roomFor(item) < 1) return { ok: false, why: '背包和倉庫都放不下。' };
  inv.remove({ coin: p }); inv.add(item, 1); td(id).bought[item] = (td(id).bought[item] || 0) + 1; sites.persist();
  return { ok: true, text: `買了 1 份${inv.ITEMS[item]}（${p} 幣）。` };
}
export function fillOrder(id) {
  const P = PRO[id]; if (!P) return { ok: false }; if (trust(id) < 3) return { ok: false, why: '要到專業信任「跨區合作」（一起完成一段合作故事）。' };
  if (!orderOpen(id)) return { ok: false, why: '這週的訂單交過了，下週再來。' };
  if (!inv.has(P.order.need)) return { ok: false, why: `還差：${sites.lack(P.order.need).join('、')}` };
  const pay = orderPay(id); inv.remove(P.order.need); inv.add('coin', pay); td(id).wk = week(); sites.persist();
  return { ok: true, text: `${P.order.text}：交貨了，拿到 ${pay} 銅幣（特殊訂單 ×${P.order.mult.toFixed(2)}）。` };
}
