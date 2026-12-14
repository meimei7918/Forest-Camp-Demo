// V2 Sprint 7 (Master GDD 資源再生). Pure helpers used by world/CampScene.js; seeded per spot and day, so the same save always regrows the same way.
//   flowers / herbs / mushrooms 1–3 days, reeds 2–3 days, ore veins 3–5 days; trees 2/3/5 and rocks 2/3/4 as before;
//   shaking: a tree once a day, a bush twice a day. Ground pickups (stones, branches) keep their 90 s move-and-regrow.
const h3 = (a, b, c) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1013904223); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0); };
export const plantDays = (x, y, day, reed) => (reed ? 2 + (h3(x, y, day) % 2) : 1 + (h3(x, y, day) % 3));
export const veinDays = (x, y, day) => 3 + (h3(x, y, day + 7) % 3);
export const SHAKES = { tree: 1, bush: 2 };
// V2 Sprint 7.4: seeded unit values for resource rolls (what regrows, where a ground pickup turns up next), so the same save and
// the same actions give the same world (CLAUDE.md: reproducible seeds). unit() is in [0, 1); stream() gives a fresh sequence.
export const unit = (a, b, c) => h3(a, b, c) / 4294967296;
export function stream(a, b, c) { let k = 0; return () => unit(a, b, Math.imul(c | 0, 1009) + k++); }
