// V2 Phase 1 (2026-12-13, docs/DECISIONS.md D1–D3, D7): the expedition opening.
// ORIGINAL (GDD/SRS v1.0 §1.1, §4.2, §7.1): the player joins the frontier's advance expedition at a simple camp; 艾莉絲 is found
// by following clues on Day 2; old land deeds lie hidden in the forest. NEW (user, 2026-12-13): the map stops at the river (D1);
// the first meeting with 艾莉絲 is at the 花圃石碑 (D2); deeds are registered through 莉亞 and grant *specific* rights (D3).
// Pure: no Phaser, no DOM. State lives in existing save objects (forest-camp.story `deeds`, an extra field old saves simply lack).
import { clock } from './clock.js';
import { st, save } from './story.js';
import { has as loreHas } from './lore.js';
import { stage as settleStage } from './settle.js';

// ---- 艾莉絲 is away at the 花圃石碑 until met (D2) ----------------------------------------------------------------------
export const ELLIS_FALLBACK_DAY = 4; // from this day on she is back at her institute even if nobody found her (no soft-lock)
export const ELLIS_STONE = { x: 690, y: 664 }; // stands beside the 花圃石碑 (core/lore.js meadow: 668, 646), copying it
export const ellisAway = () => !st.met.ellis && clock.day < ELLIS_FALLBACK_DAY;

// ---- TEMPORARY Phase-1 forest-edge trail (user decision 2026-12-13, option A "code-only trail") --------------------------
// 花野 has no gate, but it touches the camp only at one corner point (x 1024, y 704), so a normal walk clips the locked 岩地
// (region 1) or 暗影森林 (region 3). This box covers only region-1 ground at that corner: the region lock is not applied inside
// it, so the player can step from camp to 花野. It is NOT a grant: leaving the box into the rest of 岩地 is still refused,
// and no region-3 ground is included. Map, collision and biome data are unchanged. REMOVE when the terrain phase rebuilds
// the corner (set TRAIL = null).
export const TRAIL = { x0: 1024, y0: 656, x1: 1064, y1: 704 };
export const inTrail = (x, y) => !!TRAIL && x >= TRAIL.x0 && x < TRAIL.x1 && y >= TRAIL.y0 && y < TRAIL.y1;
export const TRAIL_ENTRY = { x: 1048, y: 716 }; // camp side of the trail (guide arrow target while in camp)

// ---- Stage-0 expedition camp (D7) ------------------------------------------------------------------------------------
// tents, supplies and two expedition members stand at the camp until it becomes a 前哨站 (core/settle.js stage 2)
export const camp0Active = () => settleStage() < 2;

// ---- Old land deeds (D3) ------------------------------------------------------------------------------------------------
// One deed fragment lies at each 繪石族 landmark (core/lore.js); reading the landmark is how it is found (exploration only:
// no challenge). 莉亞 verifies and registers it. `use` is the specific purpose written on the deed; WHICH development right a
// registered deed grants in the game is still to be proposed and approved (DECISIONS D3), so registering changes no rules yet.
export const DEEDS = [
  { id: 'meadow', name: '花野向陽坡的地契', use: '玻璃屋（溫室）用地' },
  { id: 'rocky', name: '礦坑旁的地契', use: '石料場' },
  { id: 'snow', name: '雪線下的地契', use: '觀測站' },
  { id: 'forest', name: '林間小路的地契', use: '燈道的通行權' },
  { id: 'marsh', name: '沼澤邊的地契', use: '藥草田' },
  { id: 'south', name: '南方舊路的地契', use: '路權與驛站用地' },
  { id: 'orchard', name: '老果園的地契', use: '果園與農地' },
  { id: 'lake', name: '湖岸的地契', use: '棧橋與漁場' },
];
const reg = () => (st.deeds && typeof st.deeds === 'object' && !Array.isArray(st.deeds) ? st.deeds : (st.deeds = {}));
export const deedFound = id => loreHas(id);
export const deedRegistered = id => !!reg()[id];
export const deedsFound = () => DEEDS.filter(d => deedFound(d.id));
export const deedsWaiting = () => deedsFound().filter(d => !deedRegistered(d.id));
export function registerDeed(id) {
  if (!DEEDS.some(d => d.id === id) || !deedFound(id) || deedRegistered(id)) return false;
  reg()[id] = clock.day; save(); return true;
}
export const deedOf = id => DEEDS.find(d => d.id === id) || null;
