// V2 Sprint 8D (Master GDD specs/ECONOMY.md 交易): ONE formula for what 阿禾 pays, used by every screen that shows or pays a price.
//   affinity 陌生 1.00 / 熟識 1.02 / 朋友 1.05 / 摯友 1.08   (before Sprint 8: 1.00 / 1.05 / 1.10 / 1.20)
//   + building bonuses (market, orchard: ui/build.js sellBonus, unchanged)
//   × 1.10 when the item is in seasonal demand or it's the harvest festival (before: ×1.2 each, and they stacked)
//   multiplied, total capped at ×1.25 (GDD 建議相乘、總上限1.25); rounded per item, at least 1.
// Base prices (ui/npc.js SELL) are NOT changed. Specialist buyers keep their own separate rates (阿川 ×1.2 for fish: core/lake.js;
// caravan orders: fixed pay), as the GDD lists them apart. TEST values.
export const AFF_MULT = [1, 1.02, 1.05, 1.08];
export const DEMAND_MULT = 1.10, CAP = 1.25;
export const sellMult = ({ tier = 0, bonus = 0, demand = false, festival = false } = {}) =>
  Math.min(CAP, (AFF_MULT[tier] + bonus) * (demand || festival ? DEMAND_MULT : 1));
export const sellPrice = (base, o) => Math.max(1, Math.round(base * sellMult(o)));
