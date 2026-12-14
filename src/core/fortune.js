// V2 Sprint 6: 賽拉's readings (Master GDD: 占卜師提供探索情報/遺跡/敘事 — exploration intel, not another quiz). Every reading is
// built from the real game state of today, so it is true and changes with the world; she never gives exact coordinates
// (GDD lore rule: no precise markers for unread places), only a region and a compass direction from the campfire.
import { clock } from './clock.js';
import * as cyc from './chestcycle.js';
import { SLOTS, DAILY_POOL, genOf, isOpened } from '../world/chests.js';
import { LORE, has as loreRead } from './lore.js';
import { NAMES } from './regions.js';
import { SITES, state } from './sites.js';

export const SPAWN = [1649, 1205];
const DIRS = ['東', '東南', '南', '西南', '西', '西北', '北', '東北'];
export const dir = (x, y, from = SPAWN) => DIRS[Math.round(((Math.atan2(y - from[1], x - from[0]) + 2 * Math.PI) % (2 * Math.PI)) / (Math.PI / 4)) % 8];
export const far = (x, y, from = SPAWN) => { const d = Math.hypot(x - from[0], y - from[1]); return d < 500 ? '不遠' : d < 1100 ? '要走一段路' : '很遠'; };

// today's chests: which regions got new chests this morning, and how many chests are still closed per region
export function chestReading(day = clock.day) {
  const g = genOf(day), fresh = {}, closed = {};
  for (const i of cyc.changed(day, SLOTS.length, DAILY_POOL)) { const m = /^r(\d+):/.exec(SLOTS[i]); if (m) fresh[m[1]] = (fresh[m[1]] || 0) + 1; }
  for (const s of SLOTS) { const m = /^r(\d+):/.exec(s); if (m && !isOpened(`${s}@${g[s]}`)) closed[m[1]] = (closed[m[1]] || 0) + 1; }
  const best = Object.entries(closed).sort((a, b) => b[1] - a[1])[0];
  const freshTxt = Object.entries(fresh).map(([r, n]) => `${NAMES[r]} ${n}`).join('、');
  return { full: cyc.isFullDay(day), fresh, closed, best: best ? +best[0] : null,
    text: `${cyc.isFullDay(day) ? '今天是大換新的日子：每個寶箱都換了地方。' : `今天早上換新的寶箱：${freshTxt || '沒有'}。`}${best ? `還關著最多的是${NAMES[best[0]]}（${best[1]} 個）。` : ''}下一次全部換新：第 ${cyc.cycleStart(day) + cyc.FULL_EVERY} 天。` };
}
// the next unread carved landmark: region and direction only
export function loreReading() {
  const l = LORE.find(x => !loreRead(x.id));
  return l ? { id: l.id, text: `${NAMES[l.reg]}有一個你還沒讀過的刻字（${l.where}），在營火的${dir(l.x, l.y)}方，${far(l.x, l.y)}。` } : { id: null, text: '繪石族的刻字你都讀過了。剩下的故事，要你自己往下寫。' };
}
// the nearest hidden site (Lv2): region and direction only
export function siteReading(place = {}) { // place: { siteId: [x, y] } (world/sites.js PLACE)
  const hidden = Object.entries(SITES).filter(([id, d]) => !d.planned && state(id) === 'hidden');
  if (!hidden.length) return { id: null, text: '附近的地點你都找到了。' };
  // REV3: the nearest undiscovered site to the campfire (Lv2 text: 最近一個), not the first in the list
  const far = ([k]) => (place[k] ? Math.hypot(place[k][0] - SPAWN[0], place[k][1] - SPAWN[1]) : Infinity);
  const [id, d] = hidden.slice().sort((a, b) => far(a) - far(b))[0], p = place[id];
  return { id, text: `${NAMES[d.region]}還有一個你沒發現的地方${p ? `，大約在營火的${dir(p[0], p[1])}方` : ''}。賽拉只說：「${d.story.discovered.slice(0, 18)}……」` };
}
