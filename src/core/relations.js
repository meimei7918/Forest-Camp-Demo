// V2 Sprint 8A (Master GDD specs/NPC-DESIGN.md + data/NPC-DESIGN.csv, decision R03): one set of gift and trust rules.
//   Gifts: 2 per game week (days 1–7, 8–14, …) and at most 1 a day; on a birthday one extra gift that does not count against
//   the week. Gain: other +1, liked +4, loved +8; birthday gift ×2 (GDD; 阿禾 had ×3 before Sprint 8). Affinity never decays.
//   Personal affinity stays where it was (core/story.js st.aff; 阿禾: forest-camp.npc). Gift records: st.gift[id] = {d, w, n}
//   inside the existing forest-camp.story object (additive field; older saves simply have none).
//   Professional trust (GDD: flags, "不設第二條點數" — no second point bar): see TRUST below.
import { st, save } from './story.js';
import { clock } from './clock.js';

export const GIFT_DAY = 1, GIFT_WEEK = 2, BDAY_MULT = 2, BDAY_TALK = 4; // GDD: birthday chat +4, birthday gift ×2
export const GAIN = { love: 8, like: 4, other: 1 };
// preferences from data/NPC-DESIGN.csv (loved_draft / liked_draft), mapped to existing item ids only (core/inventory.js ITEMS).
// GDD rule: everyone has at least one early gift, and 星砂 / 貝殼 are never someone's only love — where the draft broke that
// (諾拉, 小岩) one mainland item is added and marked "+". 阿禾 keeps her original lists (ui/npc.js LOVES / LIKES).
export const PREFS = {
  lia: { love: ['flower', 'pie'], like: ['fruit', 'apple', 'jam'] },                 // 野花、果派 / 水果、果醬
  ellis: { love: ['starsand', 'foxglove'], like: ['reed', 'flower'] },               // 星砂、特殊植物 / 蘆葦、野花
  ren: { love: ['ore', 'metal_part'], like: ['stone', 'wood'] },                     // 礦石、金屬零件 / 石頭、木材
  nora: { love: ['starsand', 'dollar', 'crystal'], like: ['flower', 'crystal'] },    // 星砂、特殊貝殼 (+冰晶) / 野花、冰晶
  yan: { love: ['starsand', 'cut_stone'], like: ['stone', 'seashell'] },             // 拓印(no item)、星砂 (+精製石材) / 石頭、貝殼
  qi: { love: ['darkwood', 'honey'], like: ['wood', 'branch'] },                     // 特殊木材、蜂蜜 / 木材、樹枝
  wan1: { love: ['pie', 'foxglove'], like: ['fruit', 'apple'] },                     // 果派、特殊花 / 野果、蘋果
  wan2: { love: ['travel_supply', 'crystal'], like: ['mushroom', 'grilled'] },       // 高山補給、冰晶 / 蘑菇、烤魚
};
export const weekOf = day => Math.floor((Math.max(1, day) - 1) / 7);
const rec = id => { st.gift ||= {}; const r = st.gift[id]; return r && typeof r === 'object' ? r : { d: 0, w: -1, n: 0 }; };
// can this person take a gift today? { ok, why, left } — pure over a record, so tests and 阿禾's own record can use it
export function giftCheck(r, day, bday) {
  r = r || { d: 0, w: -1, n: 0 };
  const n = r.w === weekOf(day) ? r.n : 0;
  if (r.d === day) return { ok: false, why: '今天已經收過禮物了，明天再說。', left: Math.max(0, GIFT_WEEK - n) };
  if (!bday && n >= GIFT_WEEK) return { ok: false, why: `這個星期已經收過 ${GIFT_WEEK} 次禮物了，下星期再說。`, left: 0 };
  return { ok: true, why: '', left: GIFT_WEEK - n };
}
export function giftNext(r, day, bday) { // the record after one gift today
  r = r || { d: 0, w: -1, n: 0 };
  const w = weekOf(day), n = r.w === w ? r.n : 0;
  return { d: day, w, n: n + (bday ? 0 : 1) };
}
export function giftGain(prefs, item, bday) {
  const k = prefs?.love?.includes(item) ? 'love' : prefs?.like?.includes(item) ? 'like' : 'other';
  return { kind: k, gain: GAIN[k] * (bday ? BDAY_MULT : 1) };
}
export const canGift = (id, bday) => giftCheck(rec(id), clock.day, bday);
export function giveGift(id, item, bday) {
  const c = giftCheck(rec(id), clock.day, bday); if (!c.ok) return { ok: false, why: c.why };
  const g = giftGain(PREFS[id], item, bday);
  st.gift[id] = giftNext(rec(id), clock.day, bday); st.aff[id] = (st.aff[id] || 0) + g.gain; save();
  return { ok: true, ...g };
}

// ---- professional trust: flags, not points (GDD NPC-DESIGN 專業信任) ------------------------------------------------------
// 入住 (the person moved in) → basic trade; 實作合作 (a hands-on cooperation done together: the first upgrade of their site)
// → advanced services; 跨區合作 (a cross-character story finished, core/coop.js) → special recipes. Talking and gifts never
// change trust; trust never needs affinity 60. Derived from existing flags only — nothing new is saved for it.
export const TRUST_STEPS = [['staffed', '入住'], ['coop', '實作合作'], ['cross', '跨區合作']];
export function trustFlags({ staffed = false, level = 0, cross = false } = {}) { return { staffed: !!staffed, coop: !!staffed && level >= 1, cross: !!cross }; }
export const trustLevel = f => (f.cross ? 3 : f.coop ? 2 : f.staffed ? 1 : 0); // the furthest step reached; each step is its own flag
export const TRUST_NAME = ['初識', '入住', '實作合作', '跨區合作'];
