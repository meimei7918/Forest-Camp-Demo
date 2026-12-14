// V2 Sprint 8A (Master GDD specs/NPC-DESIGN.md 行程: 「早上職業地點，下午調查/交易，傍晚住處/聚會，雨天室內」; 未招募居民不參加節日).
// Pure: where a camp resident wants to be follows only the clock, the weather and the festival calendar, so nothing is saved
// and an old save simply starts using it. Deterministic switching, no world-wide path simulation (GDD).
//   07:00–12:00 at their post (莉亞 board, 艾莉絲 institute, 雷恩 workshop, 諾拉 map table)
//   12:00–17:00 afternoon: survey / trade spot near camp      17:00–19:00 evening gathering at the campfire
//   19:00 → indoors (world/people.js, unchanged)               rain → indoors all day (residents only)
//   festival day (season day 14), 10:00–18:00: at the campfire festival (only residents who live here: all four do)
// Offsets are px from the campfire (map spawn); world/people.js snaps every anchor with freeSpot().
export const RESIDENTS = ['lia', 'ellis', 'ren', 'nora'];
export const FIELD = { lia: [-96, 60], ellis: [118, -10], ren: [-60, 110], nora: [90, 96] };
export const GATHER = { lia: [-30, 26], ellis: [30, 24], ren: [-8, 40], nora: [16, 44] };
export const FEST = { lia: [-22, -30], ellis: [24, -30], ren: [-40, 14], nora: [40, 12] };

// 'post' | 'field' | 'gather' | 'fest'
export function slot(id, minutes, festival) {
  if (!RESIDENTS.includes(id)) return 'post';
  const h = minutes / 60;
  if (festival && h >= 10 && h < 18) return 'fest';
  if (h < 12) return 'post';
  if (h < 17) return 'field';
  return 'gather';
}
export const indoorsForWeather = (id, weatherType) => RESIDENTS.includes(id) && weatherType === 'rain';
export function anchor(id, sl, post, fire) {
  const off = { field: FIELD, gather: GATHER, fest: FEST }[sl]?.[id];
  return off ? { x: fire[0] + off[0], y: fire[1] + off[1] } : { x: post.x, y: post.y };
}
// V2 Sprint 8C: recruited residents who live elsewhere (regional sites, 阿川, 老周, settlers) come to the camp festival 10:00–18:00
// and otherwise keep to their own place. In rain they stay home (no festival trip). Unrecruited people never come (GDD).
// They stand on a wider ring around the campfire; arrival is handled in world/people.js (they walk in from just off-screen).
export function guestSlot(minutes, festival, weatherType) { const h = minutes / 60; return festival && weatherType !== 'rain' && h >= 10 && h < 18 ? 'fest' : 'post'; }
export function guestAnchor(i, fire) { const a = -Math.PI / 2 + (i * 2.399963) /* golden angle: never two on one spot */, r = 74 + (i % 3) * 14; return { x: Math.round(fire[0] + Math.cos(a) * r), y: Math.round(fire[1] + Math.sin(a) * r * 0.7) }; }
export const SLOT_NAME = { post: '工作', field: '調查／交易', gather: '傍晚聚會', fest: '祭典' };
