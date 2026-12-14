// FC-FINAL-011: where can the player survey next? Pure (no DOM, no save writes), so it can be tested on the real map.
// It reuses the well-site analysis (core/siteplan.js): the same terrain/collision raster and the same walking distance
// (Dijkstra, 8 directions). The only extra rule is the game's own region lock: a region the player may not enter yet is
// treated as impassable, exactly like CampScene bounces the hero out of it. So "walk" is a route that really exists now:
// water, cliffs, trees, rocks, buildings, an unbuilt bridge and the rockfall are all in the raster as obstacles.
// Units are tiles (1 tile = 8 world px). Nothing here invents terrain, ecology or resources.
import { walkDistance, nearestWalkable } from './siteplan.js';

export const STATUS = { SURVEYED: 'surveyed', OPEN: 'open', NO_ROUTE: 'no-route', LOCKED: 'locked', ISLAND: 'island' };
export const LABEL = { surveyed: '已測繪', open: '現在走得到', 'no-route': '區域開放，但現在沒有路', locked: '還不能進去', island: '要穿過石環' };
const COMPASS = ['東', '東南', '南', '西南', '西', '西北', '北', '東北'];
export const compass = (dx, dy) => (Math.hypot(dx, dy) < 1 ? '這裡' : COMPASS[((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8]);

// A gate that is still closed (unbuilt bridge, rockfall) is a solid rectangle in CampScene covering its cells' bounding box,
// but those cells are 'b' in the grid and siteplan.walkable treats 'b' as always walkable. Mark them as plain obstacles, in place.
// sites: [{ cells: [[row, col], …] }]
export function closeGates(R, sites) {
  for (const site of sites) {
    if (!site?.cells?.length) continue;
    const rs = site.cells.map(c => c[0]), cs = site.cells.map(c => c[1]);
    for (let y = Math.min(...rs); y <= Math.max(...rs); y++) for (let x = Math.min(...cs); x <= Math.max(...cs); x++) { const i = y * R.W + x; R.code[i] = 1; R.obst[i] = 1; }
  }
  return R;
}

// copy of the raster where every tile of a region the player may not enter is an obstacle (tiles with no region stay as they are)
export function maskRegions(R, allowed) {
  const obst = R.obst.slice();
  for (let i = 0; i < R.region.length; i++) { const g = R.region[i]; if (g !== 255 && !allowed(g)) obst[i] = 1; }
  return { ...R, obst };
}

// points: [{ reg, name, x, y }] in world px; start: [x, y] world px; has(reg), allowed(reg), missing(reg) → { lv, permits }
// gates: [{ id, R }] — the same raster with one closed gate (unbuilt bridge, rockfall) opened; used only to say WHICH gate a
// missing route waits for. It never turns a missing route into a route.
export function surveyReport({ R, points, start, has, allowed, missing = () => ({ lv: false, permits: [] }), island = 9, gates = [] }) {
  const T = R.tile, sx = Math.floor(start[0] / T), sy = Math.floor(start[1] / T);
  const W = walkDistance(maskRegions(R, allowed), sx, sy);
  const G = gates.map(g => ({ id: g.id, W: walkDistance(maskRegions(g.R, allowed), sx, sy) }));
  // for a locked point: once ITS region's lock is lifted (everything else as it is now), is a closed gate still in the way?
  // Only used to name the gate, never as a route.
  const lockedVia = (reg, tile) => { if (!gates.length) return []; const plus = r => allowed(r) || r === reg;
    if (Number.isFinite(reach(walkDistance(maskRegions(R, plus), sx, sy), tile))) return [];
    return gates.filter(g => Number.isFinite(reach(walkDistance(maskRegions(g.R, plus), sx, sy), tile))).map(g => g.id); };
  const reach = (WW, tile) => { const n = WW.start && nearestWalkable(R, tile[0], tile[1], 3); return n ? WW.d[n[1] * R.W + n[0]] : Infinity; };
  const list = points.map(p => {
    const dx = p.x - start[0], dy = p.y - start[1];
    const o = { reg: p.reg, name: p.name, x: p.x, y: p.y, tile: [Math.floor(p.x / T), Math.floor(p.y / T)], straight: Math.round(Math.hypot(dx, dy) / T), dir: compass(dx, dy), walk: null, need: null };
    if (has(p.reg)) return { ...o, status: STATUS.SURVEYED };
    if (p.reg === island) return { ...o, status: STATUS.ISLAND };
    if (!allowed(p.reg)) { const m = missing(p.reg) || {}; return { ...o, status: STATUS.LOCKED, need: { lv: !!m.lv, permits: Array.isArray(m.permits) ? [...m.permits] : [] }, via: lockedVia(p.reg, o.tile) }; }
    const d = reach(W, o.tile);
    return Number.isFinite(d) ? { ...o, status: STATUS.OPEN, walk: Math.round(d) } : { ...o, status: STATUS.NO_ROUTE, via: G.filter(g => Number.isFinite(reach(g.W, o.tile))).map(g => g.id) };
  });
  const open = list.filter(c => c.status === STATUS.OPEN).sort((a, b) => a.walk - b.walk);
  return { list, next: open[0] || null, start: [sx, sy] };
}

// the one sentence that says why a place is worth visiting, using only what the game knows
// the unsurveyed, not-yet-reachable point that is closest to opening up: blocked only by level and/or a main-line gate
// (not by a permit); nearest first. null when there is none.
export function soonest(list) {
  const ok = c => (c.status === STATUS.NO_ROUTE && c.via?.length) || (c.status === STATUS.LOCKED && !c.need?.permits?.length);
  return list.filter(ok).sort((a, b) => a.straight - b.straight)[0] || null;
}

// ---- FC-FINAL-012: the introductory survey point -------------------------------------------------------------------------
// The first survey the game points a new player to is 南野 (REQ: level 2, no permit). A NEW 南野 flag must be walkable from the
// spawn at that stage: level 2, no permits, every gate (bridges, rockfall) still closed. Opening a gate only adds routes, so a
// flag that passes this rule stays reachable later. Existing flags are never moved (they are only picked when none is saved).
export const INTRO_REG = 7;
export const introRule = (REQ, island = 9) => r => r !== island && (!REQ[r] || (REQ[r].lv <= 2 && !(REQ[r].permits || []).length));
// walking field from `start` (world px) over R masked to `allowed`; ok(x, y) uses the same tile snap as surveyReport
export function reachField(R, start, allowed) {
  const W = walkDistance(maskRegions(R, allowed), Math.floor(start[0] / R.tile), Math.floor(start[1] / R.tile));
  const at = (x, y) => { const n = W.start && nearestWalkable(R, Math.floor(x / R.tile), Math.floor(y / R.tile), 3); return n ? W.d[n[1] * R.W + n[0]] : Infinity; };
  return {
    ok: (x, y) => Number.isFinite(at(x, y)), walk: (x, y) => at(x, y),
    cells: reg => { const out = []; for (let i = 0; i < R.region.length; i++) if (R.region[i] === reg && Number.isFinite(W.d[i])) out.push(i); return out; },
    R,
  };
}
// Bounded, seedable choice of a flag position. fits(x, y) = the existing placement rules (region, distance from spawn, not
// blocked, not water). field = reachField or null (null: the old unconstrained rule). rand() in [0, 1).
// Returns { p: [x, y] | null, how: 'random' | 'cells' | 'unconstrained' | 'none' }.
export function chooseFlag({ reg, width, height, fits, field, rand = Math.random, tries = 600, cellTries = 400 }) {
  const rnd = (a, b) => a + rand() * (b - a);
  for (let k = 0; k < tries; k++) {
    const x = rnd(60, width - 60), y = rnd(60, height - 60);
    if (!fits(x, y) || (field && !field.ok(x, y))) continue;
    return { p: [Math.round(x), Math.round(y)], how: 'random' };
  }
  if (field) { // the random search missed: sample reachable tiles of the region directly (still bounded, still random)
    const cells = field.cells(reg), T = field.R.tile, Wd = field.R.W;
    for (let k = 0; k < cellTries && cells.length; k++) {
      const i = cells[Math.floor(rand() * cells.length)], x = (i % Wd) * T + T / 2, y = Math.floor(i / Wd) * T + T / 2;
      if (fits(x, y) && field.ok(x, y)) return { p: [Math.round(x), Math.round(y)], how: 'cells' };
    }
    // explicit safe fallback: no valid candidate. Use the old rule; the FC-011 guide still says honestly what blocks it.
    for (let k = 0; k < tries; k++) { const x = rnd(60, width - 60), y = rnd(60, height - 60); if (fits(x, y)) return { p: [Math.round(x), Math.round(y)], how: 'unconstrained' }; }
  }
  return { p: null, how: 'none' };
}

export function why(c) {
  if (!c) return '';
  return `${c.name}還沒畫進諾拉的地圖（地圖桌上那一區還是灰的）。到測量點（漂浮的黑色石碑）完成測量，這一區就會畫上去，也會算進地圖碎片的進度。`;
}
