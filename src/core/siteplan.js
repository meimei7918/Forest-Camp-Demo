// FC-FINAL-007 水井選址 (well site selection): the spatial analysis behind Nora's scenario on the map table.
// Pure functions over the game's OWN raster data — no DOM, no Phaser — so tests can run them in Node on the real map.
//
// Data (all real game data, nothing invented):
//   grid   world.json terrain grid, one character per 8 x 8 px tile: '0' open land, '1' cliff / plateau wall,
//          'w' water, 'b' water under a walkable crossing. In the game this is the live scene.map.grid.
//   biome  world.json region raster, same tiles: 0..8 (4 = 營地 / the camp region C).
//   boxes  collision boxes [x0, y0, x1, y1] in world px (trees, rocks, buildings …). In the game: the live scene.coll
//          buckets, the same boxes blocked() uses, so felled trees and broken rocks no longer count.
//   reserved  rectangles already promised to something else (the workshop / guild / farm plots).
// Units: 1 cell = 1 map tile = 8 world px. Every distance here is in TILES. The game has no verified physical scale, so
// nothing is reported in metres. Coordinates: x grows east, y grows south (screen / world px order).
// Teaching assumptions (not measurements): a well wants surface water nearby but not right at the bank, and needs a
// clear 3 x 3-tile pad. There is no groundwater, soil or elevation data in the game, and the scenario says so.

export const CODE = { OPEN: 0, CLIFF: 1, WATER: 2, CROSSING: 3 };
export const TERRAIN = ['空地', '懸崖／岩壁', '水面', '水上通道'];
export const DEFAULTS = Object.freeze({ minWater: 3, maxWater: 12, maxWalk: 45, region: 4 });
export const FOOT = 1;      // footprint half-size: (2 * FOOT + 1)^2 = 3 x 3 tiles
export const OPEN_R = 3;    // "room around it" is measured in a 7 x 7-tile window
export const CLEAR = 4;     // suggestions keep this many tiles free around the campfire (the camp's gathering space)
const SQ2 = Math.SQRT2;

export function buildRaster({ grid, biome, tile = 8, boxes = [], reserved = [], pad = 2 }) {
  const H = grid.length, W = Math.max(...grid.map(r => r.length)), n = W * H;
  const code = new Uint8Array(n), obst = new Uint8Array(n), resv = new Uint8Array(n), region = new Uint8Array(n).fill(255);
  for (let y = 0; y < H; y++) {
    const g = grid[y], b = biome?.[y];
    for (let x = 0; x < W; x++) {
      const ch = g[x], i = y * W + x;
      code[i] = ch === '0' ? 0 : ch === 'w' ? 2 : ch === 'b' ? 3 : 1;
      const rg = b ? +b[x] : NaN; if (Number.isInteger(rg)) region[i] = rg;
    }
  }
  // a cell is covered when its centre lies inside the box (grown by `pad` px, about the hero's half-width)
  const mark = (arr, [x0, y0, x1, y1], p) => {
    for (let ty = Math.max(0, Math.floor((y0 - p) / tile)); ty <= Math.min(H - 1, Math.floor((y1 + p) / tile)); ty++) {
      const cy = ty * tile + tile / 2; if (cy <= y0 - p || cy >= y1 + p) continue;
      for (let tx = Math.max(0, Math.floor((x0 - p) / tile)); tx <= Math.min(W - 1, Math.floor((x1 + p) / tile)); tx++) {
        const cx = tx * tile + tile / 2; if (cx > x0 - p && cx < x1 + p) arr[ty * W + tx] = 1;
      }
    }
  };
  for (const b of boxes) if (Array.isArray(b) && b.length >= 4 && b.every(Number.isFinite)) mark(obst, b, pad);
  for (const b of reserved) mark(resv, b, 0);
  return { W, H, tile, code, obst, resv, region };
}

export const inside = (r, x, y) => x >= 0 && y >= 0 && x < r.W && y < r.H;
export const isWater = (r, i) => r.code[i] === 2 || r.code[i] === 3;
export const walkable = (r, i) => (r.code[i] === 0 && !r.obst[i]) || r.code[i] === 3;
export const buildable = (r, i) => r.code[i] === 0 && !r.obst[i] && !r.resv[i];

// distance (tiles) from every cell to the nearest surface water: a two-pass chamfer transform (steps 1 and √2)
export function waterDistance(r) {
  const { W, H } = r, d = new Float64Array(W * H).fill(Infinity);
  for (let i = 0; i < d.length; i++) if (isWater(r, i)) d[i] = 0;
  const relax = (i, x, y, step) => { if (inside(r, x, y)) { const v = d[y * W + x] + step; if (v < d[i]) d[i] = v; } };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; relax(i, x - 1, y, 1); relax(i, x - 1, y - 1, SQ2); relax(i, x, y - 1, 1); relax(i, x + 1, y - 1, SQ2);
  }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const i = y * W + x; relax(i, x + 1, y, 1); relax(i, x + 1, y + 1, SQ2); relax(i, x, y + 1, 1); relax(i, x - 1, y + 1, SQ2);
  }
  return d;
}

export function nearestWalkable(r, x, y, maxR = 12) {
  for (let k = 0; k <= maxR; k++) for (let dy = -k; dy <= k; dy++) for (let dx = -k; dx <= k; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== k) continue;
    const px = x + dx, py = y + dy; if (inside(r, px, py) && walkable(r, py * r.W + px)) return [px, py];
  }
  return null;
}

// walking distance (tiles) from a start cell over walkable cells: Dijkstra, 8 directions, no cutting past a blocked corner
export function walkDistance(r, sx, sy) {
  const { W, H } = r, d = new Float64Array(W * H).fill(Infinity), start = nearestWalkable(r, sx, sy);
  if (!start) return { d, start: null };
  const hv = [], hi = []; // binary heap of (distance, cell)
  const push = (v, i) => { let k = hv.length; hv.push(v); hi.push(i); while (k) { const p = (k - 1) >> 1; if (hv[p] <= v) break; hv[k] = hv[p]; hi[k] = hi[p]; k = p; } hv[k] = v; hi[k] = i; };
  const pop = () => {
    const v = hv[0], i = hi[0], lv = hv.pop(), li = hi.pop();
    if (hv.length) { let k = 0; for (;;) { let c = 2 * k + 1; if (c >= hv.length) break; if (c + 1 < hv.length && hv[c + 1] < hv[c]) c++; if (hv[c] >= lv) break; hv[k] = hv[c]; hi[k] = hi[c]; k = c; } hv[k] = lv; hi[k] = li; }
    return [v, i];
  };
  const s = start[1] * W + start[0]; d[s] = 0; push(0, s);
  while (hv.length) {
    const [v, i] = pop(); if (v > d[i]) continue;
    const x = i % W, y = (i - x) / W;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy; if (!inside(r, nx, ny)) continue;
      const j = ny * W + nx; if (!walkable(r, j)) continue;
      if (dx && dy && (!walkable(r, y * W + nx) || !walkable(r, ny * W + x))) continue;
      const nv = v + (dx && dy ? SQ2 : 1); if (nv < d[j]) { d[j] = nv; push(nv, j); }
    }
  }
  return { d, start };
}

export function footprint(r, x, y, half = FOOT) {
  for (let dy = -half; dy <= half; dy++) for (let dx = -half; dx <= half; dx++) {
    const px = x + dx, py = y + dy; if (!inside(r, px, py) || !buildable(r, py * r.W + px)) return false;
  }
  return true;
}
export function openShare(r, x, y, rad = OPEN_R) {
  let n = 0, ok = 0;
  for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) { n++; const px = x + dx, py = y + dy; if (inside(r, px, py) && buildable(r, py * r.W + px)) ok++; }
  return ok / n;
}

// everything the scenario needs, computed once per opening: water distance + walking distance from the campfire
export function analyse(r, { start, facilities = [] }) {
  const wd = waterDistance(r), w = walkDistance(r, start[0], start[1]);
  return { r, wd, walk: w.d, start: w.start, facilities };
}
// walking distance to stand next to a site (the site itself, or one step from a neighbouring walkable cell)
export function siteWalk(A, x, y) {
  const { r } = A; let best = Infinity;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const px = x + dx, py = y + dy; if (!inside(r, px, py)) continue;
    const v = A.walk[py * r.W + px] + (dx || dy ? (dx && dy ? SQ2 : 1) : 0); if (v < best) best = v;
  }
  return best;
}
const r1 = v => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null);

export function measure(A, x, y) {
  const { r } = A;
  if (!inside(r, x, y)) return { x, y, outside: true };
  const i = y * r.W + x;
  let near = null;
  for (const f of A.facilities) { const dd = Math.hypot(f.x - x, f.y - y); if (!near || dd < near.dist) near = { name: f.name, dist: dd }; }
  const walk = siteWalk(A, x, y), straight = A.start ? Math.hypot(x - A.start[0], y - A.start[1]) : NaN;
  const why = r.code[i] !== 0 ? TERRAIN[r.code[i]] : r.resv[i] ? '預留的建地' : r.obst[i] ? '有樹、石頭或建築擋著' : null;
  return {
    x, y, region: r.region[i], terrain: TERRAIN[r.code[i]], water: r1(A.wd[i]), walk: r1(walk), straight: r1(straight),
    detour: Number.isFinite(walk) && straight > 0 ? Math.round((walk / straight) * 100) / 100 : null,
    footprint: footprint(r, x, y), open: Math.round(openShare(r, x, y) * 100), blockedBy: why,
    nearest: near ? { name: near.name, dist: r1(near.dist) } : null,
  };
}
export function passes(m, p = DEFAULTS) {
  return {
    area: m.region === p.region, footprint: !!m.footprint,
    minWater: m.water !== null && m.water >= p.minWater, maxWater: m.water !== null && m.water <= p.maxWater,
    walk: m.walk !== null && m.walk <= p.maxWalk,
  };
}
export const allPass = c => Object.values(c).every(Boolean);

// suitability filtering = intersection of: camp region ∩ clear 3x3 pad ∩ water band (buffer min..max) ∩ walk ≤ max
export function suitable(A, p = DEFAULTS) {
  const { r } = A, mask = new Uint8Array(r.W * r.H); let count = 0;
  for (let y = FOOT; y < r.H - FOOT; y++) for (let x = FOOT; x < r.W - FOOT; x++) {
    const i = y * r.W + x;
    if (r.region[i] !== p.region || !buildable(r, i)) continue;
    const wd = A.wd[i]; if (!(wd >= p.minWater && wd <= p.maxWater)) continue;
    if (!footprint(r, x, y) || !(siteWalk(A, x, y) <= p.maxWalk)) continue;
    mask[i] = 1; count++;
  }
  return { mask, count };
}

// Nora's three starting suggestions, each the best cell of the camp region for ONE criterion (ties: walk, then y, then x),
// at least 8 tiles apart. They come from the data, so a felled tree or a built bridge can move them.
export function suggest(A, p = DEFAULTS) {
  const { r } = A, cells = [];
  for (let y = FOOT; y < r.H - FOOT; y++) for (let x = FOOT; x < r.W - FOOT; x++) {
    const i = y * r.W + x;
    if (r.region[i] !== p.region || !buildable(r, i) || !(A.wd[i] >= p.minWater) || !footprint(r, x, y)) continue;
    const walk = siteWalk(A, x, y); if (!Number.isFinite(walk)) continue;
    if (A.start && Math.hypot(x - A.start[0], y - A.start[1]) < CLEAR) continue; // keep the campfire's gathering space open
    cells.push({ x, y, wd: A.wd[i], walk, open: openShare(r, x, y) });
  }
  const tie = (a, b) => a.walk - b.walk || a.y - b.y || a.x - b.x;
  const order = {
    water: [...cells].sort((a, b) => a.wd - b.wd || tie(a, b)),
    both: cells.filter(c => c.wd <= p.maxWater).sort(tie),
    camp: [...cells].sort(tie),
  };
  const LABEL = { water: ['A', '靠水的點', '離地表水最近（但不貼著岸邊）'], both: ['B', '折衷的點', '在取水範圍內、從營火走過去最近'], camp: ['C', '靠營火的點', '從營火走過去最近（不管水）'] };
  const out = [];
  for (const k of ['water', 'both', 'camp']) {
    const c = order[k].find(c => out.every(o => Math.hypot(o.x - c.x, o.y - c.y) >= 8));
    if (c) out.push({ id: LABEL[k][0], label: LABEL[k][1], why: LABEL[k][2], x: c.x, y: c.y });
  }
  return out;
}

// Nora's feedback on a decision: where the chosen site stands on each criterion against the other candidates, and what
// it gives up. Several answers can be reasonable; the text says so.
export function judge(choice, list, p = DEFAULTS) {
  const c = choice.m, ok = passes(c, p), lines = [];
  if (!c || c.outside) return { buildable: false, fits: false, lines: ['這個點在地圖外面。'] };
  if (!ok.area) lines.push('這裡不在營地範圍（區域 C）裡。營地計畫只蓋在營地裡，這是遊戲的規則。');
  if (!ok.footprint) lines.push(`這裡放不下 3×3 格的井台：${c.blockedBy || '旁邊有障礙'}。在地圖上換一格空地試試。`);
  if (lines.length) return { buildable: false, fits: false, lines };
  const others = list.filter(o => o !== choice && o.m && !o.m.outside && passes(o.m, p).footprint && passes(o.m, p).area);
  const rank = (key, better) => 1 + others.filter(o => o.m[key] !== null && better(o.m[key], c[key])).length;
  const n = others.length + 1;
  lines.push(`離地表水 ${c.water} 格（${n} 個候選裡第 ${rank('water', (a, b) => a < b)} 近）${!ok.minWater ? `，比你設的 ${p.minWater} 格還貼近岸邊：漲水或岸邊鬆軟時容易出事` : !ok.maxWater ? `，超過你設的 ${p.maxWater} 格，取水比較遠` : ''}。`);
  if (c.straight !== null && c.straight < CLEAR) lines.push(`它離營火只有 ${c.straight} 格，會佔掉營火旁大家活動的空地。`);
  lines.push(`從營火走過去 ${c.walk} 格（第 ${rank('walk', (a, b) => a < b)} 近），直線 ${c.straight} 格${c.detour >= 1.3 ? `，要繞路（繞路比 ${c.detour}），中間有水或障礙擋著` : ''}${!ok.walk ? `，超過你設的 ${p.maxWalk} 格` : ''}。`);
  lines.push(`周圍 7×7 格裡有 ${c.open}% 是空地（第 ${rank('open', (a, b) => a > b)} 寬敞）${c.nearest ? `；最近的設施是${c.nearest.name}（直線 ${c.nearest.dist} 格）` : ''}。`);
  const gaveUp = [];
  for (const o of others) {
    if (o.m.walk !== null && c.walk !== null && o.m.walk + 3 <= c.walk) gaveUp.push(`「${o.label}」走路近 ${r1(c.walk - o.m.walk)} 格`);
    else if (o.m.water !== null && o.m.water >= p.minWater && o.m.water + 2 <= c.water) gaveUp.push(`「${o.label}」離水近 ${r1(c.water - o.m.water)} 格`);
    else if (o.m.open >= c.open + 15) gaveUp.push(`「${o.label}」空地多 ${o.m.open - c.open}%`);
  }
  if (gaveUp.length) lines.push(`取捨：${gaveUp.join('；')}。你用這些換到了這個點的優點。`);
  const fits = allPass(ok);
  lines.push(fits ? '它同時符合你設的每一個條件。換一組條件，最好的點也會跟著變：選址沒有唯一的標準答案，重點是說得出根據。'
    : '它沒有符合你設的全部條件。如果你有理由（例如願意多走一點路），這也可以是個選擇，只是要知道自己放棄了什麼。');
  return { buildable: true, fits, lines };
}
