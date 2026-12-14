// V2 Sprint 7 (Master GDD 道路): the road data layer. Save key forest-camp.roads = { v: 1, t: { "tx,ty": kind } } on a 16 px grid.
// - The main road is the painted cream flagstone of the map (fixed; mine – camp – Southern Meadow); it is not stored here.
//   CampScene.pavedAt() detects it; it counts as stone slab for walking speed (+15 %).
// - Secondary roads are laid by the player (Nora's mapmaker house → 規劃道路), one tile at a time, paid on the spot:
//     dirt 2 coin (+5 %), gravel 2 stone + 5 coin (+10 %), stone slab 1 cut_stone + 10 coin (+15 %), boardwalk 2 wood + 8 coin.
//   The GDD gives the boardwalk no speed figure; it is the one kind that may be laid on wet (marsh / shore) ground, +5 %
//   (PROPOSED). It never turns water into walkable ground (that would change world geometry and needs approval).
// - Taking a tile up gives nothing back except the materials of a boardwalk's planks (wood); coins are labour.
import * as inv from './inventory.js';
import { emit } from './events.js';

export const KEY = 'forest-camp.roads';
export const TILE = 16, MAX_TILES = 600;
export const KINDS = {
  dirt: { name: '泥土路', cost: { coin: 2 }, bonus: 0.05 },
  gravel: { name: '碎石路', cost: { stone: 2, coin: 5 }, bonus: 0.10 },
  slab: { name: '石板路', cost: { cut_stone: 1, coin: 10 }, bonus: 0.15 },
  boardwalk: { name: '木棧道', cost: { wood: 2, coin: 8 }, bonus: 0.05, wet: true },
};
export const ORDER = ['dirt', 'gravel', 'slab', 'boardwalk'];
export const MAIN_BONUS = 0.15;

let tiles = {};
function load() {
  try { const r = JSON.parse(localStorage.getItem(KEY) || 'null'); tiles = r && r.v === 1 && r.t && typeof r.t === 'object' ? r.t : {}; } catch (e) { tiles = {}; }
  for (const [k, v] of Object.entries(tiles)) if (!KINDS[v] || !/^-?\d+,-?\d+$/.test(k)) delete tiles[k];
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ v: 1, t: tiles })); } catch (e) { /* private mode */ } };
load();
export const reload = load; // tests

export const tileOf = (x, y) => [Math.floor(x / TILE), Math.floor(y / TILE)];
export const kindAtTile = (tx, ty) => tiles[`${tx},${ty}`] || null;
export const kindAt = (x, y) => kindAtTile(...tileOf(x, y));
export const count = () => Object.keys(tiles).length;
export const list = () => Object.entries(tiles).map(([k, kind]) => { const [tx, ty] = k.split(',').map(Number); return { tx, ty, kind }; });
// any laid tile within r px of (x, y)
export function at(x, y, r = 0) {
  const [a, b] = tileOf(x - r, y - r), [c, d] = tileOf(x + r, y + r);
  for (let ty = b; ty <= d; ty++) for (let tx = a; tx <= c; tx++) if (tiles[`${tx},${ty}`]) return true;
  return false;
}
export const bonus = (x, y) => KINDS[kindAt(x, y)]?.bonus || 0;
export const canPay = kind => !!KINDS[kind] && inv.has(KINDS[kind].cost);
export const costText = kind => Object.entries(KINDS[kind].cost).map(([k, n]) => `${inv.ITEMS[k] || k} ${n}`).join('、');

// lay a tile; `why` is the world check ('' = the ground is fine). Returns '' or the reason it was not laid.
export function lay(tx, ty, kind, why = '') {
  const K = KINDS[kind]; if (!K) return '沒有這種路。';
  if (why) return why;
  const k = `${tx},${ty}`, old = tiles[k];
  if (old === kind) return '這裡已經是' + K.name + '了。';
  if (!old && count() >= MAX_TILES) return `道路最多 ${MAX_TILES} 格。`;
  if (!inv.has(K.cost)) return `材料不夠：${K.name}每格要 ${costText(kind)}。`;
  inv.remove(K.cost); tiles[k] = kind; save(); emit('roads', { tx, ty, kind });
  return '';
}
export function remove(tx, ty) {
  const k = `${tx},${ty}`, old = tiles[k]; if (!old) return false;
  delete tiles[k]; save();
  if (old === 'boardwalk') inv.giveAll?.({ wood: 2 });
  emit('roads', { tx, ty, kind: null });
  return true;
}
