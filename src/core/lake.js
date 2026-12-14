// FC-FINAL-016: East Valley Lake (東谷湖) regional development, the first complete regional story.
// Stages (each one persistent, none repeats its reward):
//   0 the lake is reachable once the river bridge is built (existing gate);
//   1 `seen`     the player has stood on the dock and seen the island and the broken crossing (story note);
//   2 `hut`      the abandoned fisherman's shack by the dock is restored (coins + materials + the fisherman's moving fee);
//   3 `fisher`   老漁夫 阿川 has moved in: island lore, a fish-buying service with a small fee;
//   4 `plan`     with 諾拉, the player picked the right crossing line on the map (a small spatial check, not a quiz);
//   5 world gate `pier` the crossing is built (materials + coins); planks appear, the crossing cells open;
//   6 the island: the A2 cave (existing optional challenge) and the 繪石族 lake pillar (core/lore.js, one-time reward).
// Saved under its own key; older saves have no key and start at stage 0 (nothing is reset or taken away).
import { emit } from './events.js';
import * as inv from './inventory.js';
import { isOpen, open as openGate } from './world.js';
import { now as gameNow } from './sites.js';
import { resolveNeed } from './equip.js';

const KEY = 'forest-camp.lake';
export const st = { seen: 0, hut: 0, fisher: 0, plan: 0, tries: 0, trades: 0 };
try { Object.assign(st, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* first run */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode */ } emit('lake', { ...st }); };

export const HUT_COST = { wood: 20, stone: 8, reed: 6, coin: 150 }; // restoring the shack; the coins include 阿川's moving fee
export const PIER_COST = { wood: 20, stone: 12, reed: 10, coin: 200 }; // every item within one backpack stack (MAX_EACH 20)
export const FEE = 5; // the fisherman's service fee per trade
export const PREMIUM = 1.2; // he pays 20% over the camp merchant for fresh fish
export const FISH = ['bass', 'bluegill', 'guppy', 'snail', 'axolotl', 'tench', 'moss', 'clown', 'flounder', 'octo', 'eel', 'shell', 'dollar', 'star'];

const lack = need => Object.entries(need).filter(([k, n]) => inv.count(k) < n).map(([k, n]) => `${inv.ITEMS[k]} ${inv.count(k)}/${n}`);
export const stage = () => (isOpen('pier') ? 5 : st.plan ? 4 : st.fisher ? 3 : st.hut ? 2 : st.seen ? 1 : 0);

export function markSeen() { if (st.seen) return false; st.seen = 1; save(); return true; }

// restore the shack: one payment, one time. Returns { ok, reasons }
export function restoreHut() {
  if (st.hut) return { ok: false, reasons: ['漁寮已經修好了。'] };
  if (!isOpen('bridge')) return { ok: false, reasons: ['先蓋好木橋。'] };
  const l = lack(HUT_COST); if (l.length) return { ok: false, reasons: [`材料不夠：${l.join('、')}`] };
  inv.remove(HUT_COST); st.hut = 1; st.fisher = 1; save();
  emit('build', { id: 'fisher', level: 1 });
  return { ok: true, reasons: [] };
}

// the crossing check with 諾拉: candidate lines from the dock; only one lands on island ground with the shortest open-water span
export function choosePlan(id, candidates) {
  if (st.plan) return { ok: true, already: true };
  const c = candidates.find(k => k.id === id); if (!c) return { ok: false };
  st.tries++;
  if (c.best) { st.plan = 1; save(); return { ok: true }; }
  save(); return { ok: false, why: c.why };
}

export function buildPier() {
  if (isOpen('pier')) return { ok: false, reasons: ['棧橋已經蓋好了。'] };
  if (!st.fisher) return { ok: false, reasons: ['先修好漁寮，讓阿川搬來。'] };
  if (!st.plan) return { ok: false, reasons: ['先和諾拉在地圖上確認棧橋的路線。'] };
  const l = lack(PIER_COST); if (l.length) return { ok: false, reasons: [`材料不夠：${l.join('、')}`] };
  inv.remove(PIER_COST); openGate('pier');
  return { ok: true, reasons: [] };
}

// V2 Sprint 8B: 阿川's 漁寮 processing (Master GDD data/PRODUCTION-RECIPES.csv, building 漁寮): an NPC service with a fee, opened
// once he lives in the hut (stage ≥ 3). "fish" = ORDINARY fish only (core/equip.js whitelist); rare fish are never used.
// Inputs are taken whole at the start; finished batches wait in st.q until they fit (never lost). Times: GDD "unknown" → TEST 1 day.
export const PROC = {
  dried_fish: { name: '乾魚', need: { fish: 2, salt: 1 }, fee: 3, out: 'dried_fish', n: 1, mins: 1440 },
  fish_oil: { name: '魚油', need: { fish: 3 }, fee: 5, out: 'fish_oil', n: 1, mins: 1440 },
  fish_supply: { name: '水產補給組', need: { dried_fish: 1, bread: 1 }, fee: 5, out: 'fish_supply', n: 1, mins: 720 },
};
export const PROC_CAP = 2;
export const procQueue = () => (st.q ||= []);
export const procNeed = k => ({ ...resolveNeed(PROC[k].need), coin: PROC[k].fee });
export function procStart(k) {
  const R = PROC[k]; if (!R) return { ok: false, why: '沒有這個做法。' };
  if (stage() < 3) return { ok: false, why: '阿川還沒搬回漁寮。' };
  if (procQueue().length >= PROC_CAP) return { ok: false, why: `阿川一次最多做 ${PROC_CAP} 批。` };
  const need = procNeed(k); if (need.fish || !inv.has(need)) return { ok: false, why: '材料不夠（普通魚：孔雀魚、藍鰓太陽魚、橘紋魚、鱸魚）。' };
  inv.remove(need); procQueue().push({ out: R.out, n: R.n, at: gameNow() + R.mins }); save();
  return { ok: true, text: `阿川開始做${R.name}（工錢 ${R.fee} 幣），大約 ${R.mins / 60} 小時後好。` };
}
export function procCollect() {
  const done = procQueue().filter(b => b.at <= gameNow()); if (!done.length) return { ok: false, got: [] };
  const got = done.filter(b => inv.giveAll({ [b.out]: b.n })); st.q = procQueue().filter(b => !got.includes(b)); save();
  return { ok: got.length > 0, got, left: done.length - got.length };
}

// 阿川 buys fresh fish: every fish in the bag (and, with the Lv2 storage link, in the big chest — REV3) at 1.2 x the camp price, minus one flat fee per trade
export function fishOffer(SELL) {
  const lines = FISH.map(id => [id, inv.count(id)]).filter(([, n]) => n > 0).map(([id, n]) => ({ id, n, each: Math.round((SELL[id] || 1) * PREMIUM) }));
  const gross = lines.reduce((s, l) => s + l.n * l.each, 0);
  return { lines, gross, net: Math.max(0, gross - FEE) };
}
export function sellFish(SELL) {
  const o = fishOffer(SELL); if (!o.lines.length || o.net <= 0) return { ok: false, offer: o };
  for (const l of o.lines) inv.remove({ [l.id]: l.n });
  inv.add('coin', o.net); st.trades++; save();
  return { ok: true, offer: o };
}
