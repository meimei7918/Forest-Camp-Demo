// 花野 (Flower Field, region 0) exploration layer — FC-V1-001a.
// A fixed, reproducible layer of natural terrain on top of the existing map: tree groves with a narrow trail, a boulder
// field with a pass, and the open meadow kept open. It is planned at load time from world.json alone (seeded, no
// Math.random), so the same map always gives the same layout, and nothing is written to the save.
// Every candidate obstacle reuses a tree / rock sprite the map already uses (same atlas frame, same collision box offsets)
// and is skipped when it would sit outside the region, on water / cliffs, on an existing object, near a key place (POIs,
// signs, ramps, gates, the known trail), inside a route corridor, or when it would cut off any spot the hero could reach
// before (checked with the hero's own 10x6 feet box, not single tiles).
// `slots` only reserve positions (resource / event / build) for later tasks; nothing is spawned there yet.
// This module has no Phaser or browser dependency: tests/v1_001_zones.test.mjs runs the planner on synthetic maps.

export const REGION = 0;             // biome digit of 花野 (NW)
export const CELL = 4;               // reachability grid, px
export const HERO = [5, 4, 5, 2];    // feet box around (hero.x, hero.y): left, up, right, down (CampScene.buildHero: 10x6 body)
export const SEED = 1204;
export const SLOT_TYPES = ['resource', 'event', 'build'];
export const REGION_RECT = [0, 0, 1024, 704]; // tools/regions/world.py COLX/ROWY; the planner still reads the real biome grid

// Positions are in world pixels inside 花野. Routes start at the hub (the existing trail clearing).
export const LAYOUT = {
  hub: [620, 466],
  hubR: 50,
  edge: 24,                          // obstacles keep this far from the region border (other regions stay reachable)
  // the existing grass trail into 花野 and its clearing (tools/regions/build.py TRAILS.WNW / HUBS): never built over
  roads: [{ pts: [[700, 780], [660, 660], [640, 540], [620, 470]], half: 34 }],
  glades: [{ c: [96, 104], r: 40 }, { c: [330, 288], r: 26 }, { c: [910, 84], r: 34 }],
  routes: [
    // the direct way: a narrow trail through the grove, lined by trees once it is inside the forest
    { id: 'forest-trail', kind: 'direct', half: 12, edgeFrom: 2, pts: [[620, 466], [548, 420], [470, 372], [392, 322], [318, 280], [246, 236], [176, 186], [118, 128]] },
    // the long, easy way round the grove, along the west edge of the meadow, to the same hidden corner
    { id: 'meadow-loop', kind: 'outer', half: 26, pts: [[620, 466], [540, 560], [430, 612], [300, 640], [170, 640], [70, 590], [52, 470], [52, 330], [56, 200], [84, 124], [118, 128]] },
    // a branch up through the boulders to a rocky overlook
    { id: 'rock-pass', kind: 'branch', half: 14, pts: [[620, 466], [690, 400], [742, 340], [800, 286], [846, 226], [884, 160], [904, 96]] },
  ],
  forest: [
    { c: [210, 330], r: 120, n: 34, gap: 2, tall: 0.7 },
    { c: [330, 170], r: 110, n: 30, gap: 2, tall: 0.7 },
    { c: [420, 250], r: 60, n: 10, gap: 3, tall: 0.5 },
    { c: [470, 110], r: 90, n: 16, gap: 4, tall: 0.4 },
    { c: [190, 70], r: 60, n: 10, gap: 3, tall: 0.5 },
    { c: [200, 480], r: 100, n: 18, gap: 6, tall: 0.3 },
  ],
  rocks: [
    { c: [700, 120], n: 4 }, { c: [790, 190], n: 3 }, { c: [880, 250], n: 4 }, { c: [960, 150], n: 3 },
    { c: [740, 260], n: 3 }, { c: [840, 90], n: 3 }, { c: [930, 320], n: 2 }, { c: [660, 220], n: 2 },
  ],
  lone: [[560, 640], [860, 560], [760, 430], [930, 420]],
  slots: [
    { id: 'meadow-flowers', type: 'resource', zone: 'meadow', at: [520, 520] },
    { id: 'meadow-east', type: 'resource', zone: 'meadow', at: [800, 630] },
    { id: 'meadow-event', type: 'event', zone: 'meadow', at: [430, 470] },
    { id: 'meadow-site', type: 'build', zone: 'meadow', at: [820, 520], size: [64, 48] },
    { id: 'grove-wood', type: 'resource', zone: 'forest', at: [262, 404] },
    { id: 'grove-herbs', type: 'resource', zone: 'forest', at: [384, 204] },
    { id: 'grove-glade', type: 'event', zone: 'forest', at: [330, 288] },
    { id: 'boulder-stone', type: 'resource', zone: 'rocks', at: [770, 226] },
    { id: 'boulder-ore', type: 'resource', zone: 'rocks', at: [902, 204] },
    { id: 'hidden-corner', type: 'event', zone: 'forest', at: [92, 100], rare: true },
    { id: 'overlook', type: 'resource', zone: 'rocks', at: [906, 88], rare: true },
  ],
};

// ---- small geometry helpers ---------------------------------------------------------------------------------------
const inflate = (b, d) => [b[0] - d, b[1] - d, b[2] + d, b[3] + d];
const overlap = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const rectPt = (b, x, y) => Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3]));
function rectSeg(b, [x0, y0], [x1, y1]) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2));
  let d = Infinity;
  for (let i = 0; i <= n; i++) d = Math.min(d, rectPt(b, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n));
  return d;
}
export function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const num = v => typeof v === 'number' && Number.isFinite(v);
const pt = v => Array.isArray(v) && v.length >= 2 && num(v[0]) && num(v[1]);

// 32 px buckets of boxes
function boxIndex(list) {
  const m = new Map();
  const add = b => { for (let i = Math.floor(b[0] / 32); i <= Math.floor(b[2] / 32); i++) for (let j = Math.floor(b[1] / 32); j <= Math.floor(b[3] / 32); j++) { const k = i + ',' + j; (m.get(k) || m.set(k, []).get(k)).push(b); } };
  const hit = q => { for (let i = Math.floor(q[0] / 32); i <= Math.floor(q[2] / 32); i++) for (let j = Math.floor(q[1] / 32); j <= Math.floor(q[3] / 32); j++) { const l = m.get(i + ',' + j); if (l) for (const b of l) if (overlap(q, b)) return true; } return false; };
  for (const b of list) add(b);
  return { add, hit };
}

// every solid box the map itself puts down (objects with a collision box, solid decor). Dug-out roots are still counted,
// so the plan never depends on what the player has done.
export function baseBoxes(map) {
  const out = [];
  for (const o of map.objects || []) if (Array.isArray(o.collide) && o.collide.length === 4 && o.collide.every(num)) out.push(o.collide.slice());
  for (const d of map.decor || []) if (Array.isArray(d) && num(d[0]) && num(d[1]) && d[3]) out.push([d[0] - 5, d[1] - 4, d[0] + 5, d[1]]);
  return out;
}

const tileAt = (rows, T, x, y) => { const r = rows?.[Math.floor(y / T)]; return r ? r[Math.floor(x / T)] : undefined; };
export const regionAt = (map, x, y) => { const c = tileAt(map.biome, map.tile, x, y); return c === undefined ? -1 : +c; };

// tree and rock sprites already used in the map, with their collision offsets. 花野's own first; others only as fallback.
export function templates(map) {
  const pick = (kind, regs) => {
    const seen = new Map();
    for (const reg of regs) {
      for (const o of map.objects || []) {
        if (o.kind !== kind || o.tag || o.gate || !Array.isArray(o.collide) || !map.frames?.[o.sprite] || seen.has(o.sprite)) continue;
        if (![o.x, o.yb, o.w, o.h, ...o.collide].every(num) || regionAt(map, o.x + o.w / 2, o.yb - 1) !== reg) continue;
        const c = [o.collide[0] - o.x, o.collide[1] - o.yb, o.collide[2] - o.x, o.collide[3] - o.yb];
        if (c[2] - c[0] < 4 || c[3] - c[1] < 2 || c[0] < -2 || c[2] > o.w + 2 || c[3] > 2 || c[1] < -o.h - 2) continue; // box must sit on the sprite
        seen.set(o.sprite, { sprite: o.sprite, w: o.w, h: o.h, c, ...(num(o.tier) ? { tier: o.tier } : {}) });
      }
      if (seen.size >= 3) break;
    }
    return [...seen.values()].sort((a, b) => (a.sprite < b.sprite ? -1 : a.sprite > b.sprite ? 1 : 0));
  };
  return { trees: pick('tree', [REGION, 4, 7, 8]), rocks: pick('rock', [REGION, 1, 4]) };
}

// ---- the planner --------------------------------------------------------------------------------------------------
export function planZones(map, { layout = LAYOUT, seed = SEED } = {}) {
  const plan = { version: 1, region: REGION, ok: false, reason: '', items: [], routes: [], slots: [], zones: {}, skipped: {}, rejected: 0, templates: { trees: 0, rocks: 0 } };
  const T = map?.tile, G = map?.grid, B = map?.biome;
  if (!num(T) || !Array.isArray(G) || !Array.isArray(B) || !G.length) { plan.reason = 'no-grid'; return plan; }
  const RC = String(REGION), W = map.width || G[0].length * T, H = G.length * T;
  let rx0 = Infinity, ry0 = Infinity, rx1 = -1, ry1 = -1;
  B.forEach((row, ty) => { for (let tx = 0; tx < row.length; tx++) if (row[tx] === RC) { rx0 = Math.min(rx0, tx); rx1 = Math.max(rx1, tx); ry0 = Math.min(ry0, ty); ry1 = Math.max(ry1, ty); } });
  if (rx1 < 0) { plan.reason = 'no-region'; return plan; }
  plan.rect = [rx0 * T, ry0 * T, (rx1 + 1) * T, (ry1 + 1) * T];
  const tpl = templates(map);
  plan.templates = { trees: tpl.trees.length, rocks: tpl.rocks.length };
  if (!tpl.trees.length) { plan.reason = 'no-tree-sprites'; return plan; }

  // reachability grid over the region and a margin around it
  const C = CELL, ax = Math.max(0, plan.rect[0] - 64), ay = Math.max(0, plan.rect[1] - 64);
  const cols = Math.ceil((Math.min(W, plan.rect[2] + 64) - ax) / C), rows = Math.ceil((Math.min(H, plan.rect[3] + 64) - ay) / C), N = cols * rows;
  const cx = i => ax + i * C + C / 2, cy = j => ay + j * C + C / 2;
  const base = baseBoxes(map), baseIdx = boxIndex(base);
  const heroBox = (x, y) => [x - HERO[0], y - HERO[1], x + HERO[2], y + HERO[3]];
  const tilesOk = (b, test) => {
    if (b[0] < 0 || b[1] < 0 || b[2] > W || b[3] > H) return false;
    for (let ty = Math.floor(b[1] / T); ty <= Math.floor((b[3] - 0.001) / T); ty++) for (let tx = Math.floor(b[0] / T); tx <= Math.floor((b[2] - 0.001) / T); tx++) if (!test(ty, tx)) return false;
    return true;
  };
  const ground = (ty, tx) => G[ty]?.[tx] === '0';
  const free0 = new Uint8Array(N);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const hb = heroBox(cx(i), cy(j)); free0[j * cols + i] = tilesOk(hb, ground) && !baseIdx.hit(hb) ? 1 : 0; }
  const blockN = new Uint16Array(N), stamp = new Uint32Array(N), queue = new Int32Array(N); let gen = 0;
  const free = k => free0[k] === 1 && blockN[k] === 0;
  const cellOf = (x, y) => { const i = Math.floor((x - ax) / C), j = Math.floor((y - ay) / C); return i < 0 || j < 0 || i >= cols || j >= rows ? -1 : j * cols + i; };
  const bfs = (from, ok = free) => { gen++; let h = 0, t = 0, n = 0; if (from < 0 || !ok(from)) return 0; queue[t++] = from; stamp[from] = gen; while (h < t) { const k = queue[h++]; n++; const i = k % cols; for (const q of [i > 0 ? k - 1 : -1, i < cols - 1 ? k + 1 : -1, k - cols, k + cols]) if (q >= 0 && q < N && stamp[q] !== gen && ok(q)) { stamp[q] = gen; queue[t++] = q; } } return n; };
  const snap = (x, y, R, ok) => { // nearest cell centre within R px passing ok()
    let best = -1, bd = Infinity; const r = Math.ceil(R / C), i0 = Math.floor((x - ax) / C), j0 = Math.floor((y - ay) / C);
    for (let j = j0 - r; j <= j0 + r; j++) for (let i = i0 - r; i <= i0 + r; i++) { if (i < 0 || j < 0 || i >= cols || j >= rows) continue; const k = j * cols + i, d = Math.hypot(cx(i) - x, cy(j) - y); if (d <= R && d < bd && ok(k)) { bd = d; best = k; } }
    return best;
  };
  const centre = k => [cx(k % cols), cy(Math.floor(k / cols))];

  // what the hero could reach before anything is added
  const hub = snap(layout.hub[0], layout.hub[1], 64, free);
  if (hub < 0) { plan.reason = 'hub-blocked'; return plan; }
  bfs(hub);
  const reach0 = new Uint8Array(N); let reachCount = 0;
  for (let k = 0; k < N; k++) if (stamp[k] === gen) { reach0[k] = 1; reachCount++; }
  plan.hub = centre(hub);

  // places to keep clear
  const circles = [], rects = [], polys = [];
  const near = (x, y, r) => x > ax - r - 8 && y > ay - r - 8 && x < ax + cols * C + r + 8 && y < ay + rows * C + r + 8;
  const circle = (x, y, r, why) => { if (num(x) && num(y) && near(x, y, r)) circles.push([x, y, r, why]); };
  for (const v of Object.values(map.pois || {})) if (pt(v)) circle(v[0], v[1], 48, 'poi');
  for (const e of map.extra || []) circle(e?.x, e?.y, 40, 'poi');
  for (const s of map.signs || []) circle(s?.x, s?.y, 30, 'poi');
  if (pt(map.spawn)) circle(map.spawn[0], map.spawn[1], 80, 'poi');
  for (const a of map.spawns?.animals || []) if (pt(a)) circle(a[0], a[1], 40, 'spawn');
  for (const key of ['ducks', 'frogs']) for (const a of map.spawns?.[key] || []) if (pt(a)) circle(a[0], a[1], 16, 'spawn');
  for (const r of map.ramps || []) if (Array.isArray(r) && num(r[0]) && num(r[2]) && num(r[3])) { circle(r[0], r[3], 64, 'ramp'); circle(r[0] + r[2], r[3] + 50, 64, 'ramp'); }
  for (const g of Object.values(map.gates || {})) for (const s of g?.sites || []) if (num(s?.x) && num(s?.y)) rects.push([inflate([s.x, s.y, s.x + 104, s.y + 40], 40), 'gate']);
  for (const c of map.cascades || []) if (Array.isArray(c) && c.slice(0, 4).every(num)) rects.push([inflate([c[0] - c[2] / 2, c[1], c[0] + c[2] / 2, c[1] + c[3]], 24), 'water']);
  const PLANT = new Set(['flower', 'herb', 'reed', 'mush']);
  for (const o of map.objects || []) {
    if (![o.x, o.yb, o.w].every(num)) continue;
    const x = o.x + o.w / 2;
    if (o.tag || o.gate) circle(x, o.yb, 28, 'object');
    else if (PLANT.has(o.kind)) circle(x, o.yb, 10, 'object');
    else if (!Array.isArray(o.collide)) circle(x, o.yb, o.kind === 'tree' || o.kind === 'rock' ? 12 : 16, 'object');
  }
  for (const d of map.decor || []) if (Array.isArray(d) && num(d[0]) && num(d[1])) circle(d[0], d[1], 10, 'object');
  circle(plan.hub[0], plan.hub[1], layout.hubR, 'hub');
  for (const g of layout.glades) circle(g.c[0], g.c[1], g.r, 'glade');
  for (const s of layout.slots) if (s.type === 'build') rects.push([inflate([s.at[0] - s.size[0] / 2, s.at[1] - s.size[1], s.at[0] + s.size[0] / 2, s.at[1]], 6), 'slot']); else circle(s.at[0], s.at[1], 18, 'slot');
  for (const r of layout.roads) polys.push([r.pts, r.half, 'road']);

  // routes: snap the waypoints onto ground the hero can already reach, then keep their corridors clear
  const routes = layout.routes.map(r => ({ id: r.id, kind: r.kind, half: r.half, edgeFrom: r.edgeFrom, ok: false, reason: '', pts: [] }));
  // existing water in 花野 becomes a lakeside branch (nothing is painted or invented when there is none)
  let wn = 0, wx = 0, wy = 0;
  B.forEach((row, ty) => { for (let tx = 0; tx < row.length; tx++) if (row[tx] === RC && G[ty]?.[tx] === 'w') { wn++; wx += tx * T + T / 2; wy += ty * T + T / 2; } });
  plan.zones.water = { tiles: wn, used: false };
  if (wn >= 8) {
    wx /= wn; wy /= wn;
    const nearWater = k => { const [x, y] = centre(k); return reach0[k] === 1 && !tilesOk(inflate(heroBox(x, y), 8), ground) && regionAt(map, x, y) === REGION; };
    const shore = snap(wx, wy, 600, nearWater);
    if (shore >= 0) {
      const at = centre(shore);
      routes.push({ id: 'lakeside', kind: 'water', half: 18, ok: false, reason: '', pts: [], raw: [layout.hub, at] });
      plan.zones.water.used = true; plan.zones.water.shore = at;
      circle(at[0], at[1], 18, 'slot');
    }
  }
  for (const r of routes) {
    const raw = r.raw || layout.routes.find(x => x.id === r.id).pts; delete r.raw;
    for (const [x, y] of raw) { const k = snap(x, y, 48, q => reach0[q] === 1); if (k < 0) { r.reason = 'waypoint'; break; } r.pts.push(centre(k)); }
    if (!r.reason) polys.push([r.pts, r.half, 'route']);
  }

  // ---- placing --------------------------------------------------------------------------------------------------
  const placed = [], newIdx = boxIndex([]);
  const skip = why => { plan.skipped[why] = (plan.skipped[why] || 0) + 1; return false; };
  const ring = (i0, j0, i1, j1) => { // free / blocked around a block of cells, in walking order
    const out = [], st = (i, j) => (i < 0 || j < 0 || i >= cols || j >= rows ? 0 : free(j * cols + i) ? 1 : 0);
    for (let i = i0 - 1; i <= i1 + 1; i++) out.push(st(i, j0 - 1));
    for (let j = j0; j <= j1 + 1; j++) out.push(st(i1 + 1, j));
    for (let i = i1; i >= i0 - 1; i--) out.push(st(i, j1 + 1));
    for (let j = j1; j >= j0; j--) out.push(st(i0 - 1, j));
    let runs = 0; for (let k = 0; k < out.length; k++) if (out[k] && !out[(k + out.length - 1) % out.length]) runs++;
    return out.every(Boolean) ? 1 : runs;
  };
  const tryPlace = (zone, kind, t, cxBox, cyBox, gap) => {
    const ox = Math.round(cxBox - (t.c[0] + t.c[2]) / 2), oyb = Math.round(cyBox - (t.c[1] + t.c[3]) / 2);
    const c = [ox + t.c[0], oyb + t.c[1], ox + t.c[2], oyb + t.c[3]];
    if (!tilesOk(inflate(c, layout.edge), (ty, tx) => B[ty]?.[tx] === RC)) return skip('region');
    if (!tilesOk(inflate(c, 2), ground)) return skip('terrain');
    if (newIdx.hit(inflate(c, gap))) { plan.rejected++; return false; }
    if (baseIdx.hit(inflate(c, 3))) return skip('existing');
    for (const [x, y, r, why] of circles) if (rectPt(c, x, y) < r) return skip(why);
    for (const [b, why] of rects) if (overlap(c, b)) return skip(why);
    for (const [pts, half, why] of polys) for (let s = 1; s < pts.length; s++) if (rectSeg(c, pts[s - 1], pts[s]) < half) return skip(why);
    // the hero must still reach every spot it could reach before
    const i0 = Math.max(0, Math.floor((c[0] - HERO[2] - ax) / C)), i1 = Math.min(cols - 1, Math.floor((c[2] + HERO[0] - ax) / C));
    const j0 = Math.max(0, Math.floor((c[1] - HERO[3] - ay) / C)), j1 = Math.min(rows - 1, Math.floor((c[3] + HERO[1] - ay) / C));
    const hit = []; let hi0 = cols, hj0 = rows, hi1 = -1, hj1 = -1; // the blocked cells form an exact rectangle
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (overlap(heroBox(cx(i), cy(j)), c)) { hit.push(j * cols + i); hi0 = Math.min(hi0, i); hi1 = Math.max(hi1, i); hj0 = Math.min(hj0, j); hj1 = Math.max(hj1, j); }
    let lost = 0, changed = 0;
    for (const k of hit) { if (free(k)) { changed++; if (reach0[k]) lost++; } blockN[k]++; }
    reachCount -= lost;
    // shortcut: when the free cells around the block form one unbroken run, nothing can be cut off; otherwise flood-fill
    if (changed && ring(hi0, hj0, hi1, hj1) > 1 && bfs(hub) !== reachCount) {
      for (const k of hit) blockN[k]--; reachCount += lost;
      return skip('reach');
    }
    newIdx.add(c);
    placed.push({ zone, kind, sprite: t.sprite, x: ox, yb: oyb, w: t.w, h: t.h, collide: c, ...(t.tier ? { tier: t.tier } : {}) });
    return true;
  };
  const R = rng(seed);
  const byH = [...tpl.trees].sort((a, b) => a.h - b.h || (a.sprite < b.sprite ? -1 : 1));
  const tree = tall => (R() < tall ? byH[Math.floor(byH.length / 2 + R() * Math.ceil(byH.length / 2)) % byH.length] : byH[Math.floor(R() * byH.length)]);
  const boxW = t => t.c[2] - t.c[0];

  // 1. trees lining the narrow trail where it runs through the grove
  for (const r of routes) {
    if (r.reason || r.edgeFrom === undefined) continue;
    for (let s = r.edgeFrom + 1; s < r.pts.length; s++) {
      const [x0, y0] = r.pts[s - 1], [x1, y1] = r.pts[s], L = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / L, uy = (y1 - y0) / L;
      for (let d = 0; d < L; d += 18) for (const side of [-1, 1]) {
        const t = tree(0.5), off = r.half + boxW(t) / 2 + 2 + R() * 9, along = d + (R() - 0.5) * 10;
        tryPlace('forest', 'tree', t, x0 + ux * along - uy * off * side, y0 + uy * along + ux * off * side, 2);
      }
    }
  }
  // 2. the groves: clumps, denser in the middle, with gaps the hero cannot squeeze through
  for (const f of layout.forest) {
    let got = 0;
    for (let a = 0; a < f.n * 5 && got < f.n; a++) {
      const ang = R() * Math.PI * 2, rad = f.r * Math.pow(R(), 0.65), t = tree(f.tall);
      if (tryPlace('forest', 'tree', t, f.c[0] + Math.cos(ang) * rad, f.c[1] + Math.sin(ang) * rad * 0.8, f.gap)) got++;
    }
  }
  // 3. the boulder field: tight groups of rocks with open ground between them
  if (tpl.rocks.length) {
    const big = [...tpl.rocks].sort((a, b) => boxW(b) - boxW(a) || (a.sprite < b.sprite ? -1 : 1));
    for (const g of layout.rocks) {
      const members = [];
      for (let a = 0; a < g.n * 6 && members.length < g.n; a++) {
        const t = members.length ? big[Math.floor(R() * big.length)] : big[Math.floor(R() * Math.ceil(big.length / 3))];
        let x = g.c[0], y = g.c[1];
        if (members.length) {
          const m = members[Math.floor(R() * members.length)], ang = R() * Math.PI * 2, d = (boxW(m.t) / 2 + boxW(t) / 2) * (0.9 + R() * 0.5) + 2;
          x = m.x + Math.cos(ang) * d; y = m.y + Math.sin(ang) * d * 0.7;
        } else { x += (R() - 0.5) * 12; y += (R() - 0.5) * 12; }
        if (tryPlace('rocks', 'rock', t, x, y, 1)) members.push({ t, x, y });
      }
    }
  }
  // 4. a few lone trees in the meadow, for depth
  for (const [x, y] of layout.lone) tryPlace('meadow', 'tree', tree(0.8), x + (R() - 0.5) * 12, y + (R() - 0.5) * 12, 6);

  placed.forEach((it, i) => { it.id = `fz${i}`; });
  plan.items = placed;
  plan.zones.forest = placed.filter(i => i.zone === 'forest').length;
  plan.zones.rocks = placed.filter(i => i.zone === 'rocks').length;
  plan.zones.meadow = placed.filter(i => i.zone === 'meadow').length;

  // ---- after placing: walkable paths along the routes, reachable slots ---------------------------------------------
  bfs(hub);
  const reach = new Uint8Array(N); for (let k = 0; k < N; k++) if (stamp[k] === gen) reach[k] = 1;
  const clear = new Int16Array(N).fill(-1); // steps to the nearest cell the hero cannot stand on
  { let h = 0, t = 0; for (let k = 0; k < N; k++) { const i = k % cols, j = Math.floor(k / cols); if (!free(k) || i === 0 || j === 0 || i === cols - 1 || j === rows - 1) { clear[k] = 0; queue[t++] = k; } }
    while (h < t) { const k = queue[h++], i = k % cols; for (const q of [i > 0 ? k - 1 : -1, i < cols - 1 ? k + 1 : -1, k - cols, k + cols]) if (q >= 0 && q < N && clear[q] < 0) { clear[q] = clear[k] + 1; queue[t++] = q; } } }
  const search = (a, b, k) => {
    const ok = q => reach[q] === 1 && (clear[q] > k || q === a || q === b);
    const par = new Int32Array(N).fill(-1); gen++; let h = 0, t = 0; queue[t++] = a; stamp[a] = gen;
    while (h < t) { const q0 = queue[h++]; if (q0 === b) break; const i = q0 % cols; for (const q of [i > 0 ? q0 - 1 : -1, i < cols - 1 ? q0 + 1 : -1, q0 - cols, q0 + cols]) if (q >= 0 && q < N && stamp[q] !== gen && ok(q)) { stamp[q] = gen; par[q] = q0; queue[t++] = q; } }
    if (stamp[b] !== gen) return null;
    const out = []; for (let q = b; q !== -1; q = par[q]) out.push(q);
    return out.reverse();
  };
  // the shortest way; a roomier way (further from obstacles) only when it is barely longer, so a narrow trail stays the trail
  const path = (a, b) => {
    const tight = a < 0 || b < 0 ? null : search(a, b, 0); if (!tight) return null;
    for (const k of [3, 2, 1]) { const p = search(a, b, k); if (p && p.length <= tight.length * 1.25 + 8) return p; }
    return tight;
  };
  for (const r of routes) {
    if (r.reason) continue;
    const cells = [];
    for (let s = 1; s < r.pts.length; s++) {
      const p = path(cellOf(...r.pts[s - 1]), cellOf(...r.pts[s]));
      if (!p) { r.reason = 'blocked'; break; }
      cells.push(...(cells.length ? p.slice(1) : p));
    }
    if (r.reason) continue;
    r.path = cells.filter((_, i) => i % 3 === 0 || i === cells.length - 1).map(centre);
    r.len = Math.round(r.path.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - r.path[i - 1][0], p[1] - r.path[i - 1][1]) : 0), 0));
    r.minClear = Math.min(...cells.slice(1, -1).map(k => clear[k])) * C;
    r.ok = true;
  }
  plan.routes = routes;
  const slotList = layout.slots.map(s => ({ ...s }));
  if (plan.zones.water.used) slotList.push({ id: 'shore', type: 'event', zone: 'water', at: plan.zones.water.shore });
  plan.slots = slotList.map(s => {
    const out = { id: s.id, type: s.type, zone: s.zone, rare: !!s.rare, ok: false, reason: '' };
    const k = snap(s.at[0], s.at[1], 24, q => reach[q] === 1);
    if (k < 0) { out.reason = 'unreachable'; return out; }
    [out.x, out.y] = centre(k);
    if (s.type === 'build') {
      const box = [s.at[0] - s.size[0] / 2, s.at[1] - s.size[1], s.at[0] + s.size[0] / 2, s.at[1]];
      out.box = box;
      if (!tilesOk(box, ground) || baseIdx.hit(box) || newIdx.hit(box)) { out.reason = 'space'; return out; }
    }
    out.ok = true; return out;
  });
  plan.reachLost = 0; for (let k = 0; k < N; k++) if (reach0[k] && free(k) && !reach[k]) plan.reachLost++;
  plan.ok = true;
  return plan;
}

// ---- check the layout data itself (used by the tests) -------------------------------------------------------------
export function checkLayout(L = LAYOUT) {
  const bad = [], [x0, y0, x1, y1] = REGION_RECT, inR = p => pt(p) && p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1;
  if (!inR(L.hub)) bad.push('hub');
  if (!(L.edge >= HERO[0] + HERO[2])) bad.push('edge');
  const ids = new Set();
  if (!Array.isArray(L.routes) || L.routes.length < 2) bad.push('routes');
  for (const r of L.routes || []) {
    if (!/^[a-z][a-z-]*$/.test(r.id) || ids.has(r.id)) bad.push(`route ${r.id}`); ids.add(r.id);
    if (!(r.half * 2 >= HERO[0] + HERO[2] + 12)) bad.push(`route ${r.id} too narrow`);
    if (!Array.isArray(r.pts) || r.pts.length < 2 || !r.pts.every(inR)) bad.push(`route ${r.id} points`);
    if (r.pts?.[0]?.[0] !== L.hub[0] || r.pts?.[0]?.[1] !== L.hub[1]) bad.push(`route ${r.id} start`);
  }
  for (const f of L.forest || []) if (!inR(f.c) || !(f.r > 0) || !(f.n > 0) || !(f.gap >= 0)) bad.push('forest');
  for (const g of L.rocks || []) if (!inR(g.c) || !(g.n > 0)) bad.push('rocks');
  for (const p of L.lone || []) if (!inR(p)) bad.push('lone');
  for (const g of L.glades || []) if (!inR(g.c) || !(g.r > 0)) bad.push('glade');
  const sids = new Set();
  for (const s of L.slots || []) {
    if (!/^[a-z][a-z-]*$/.test(s.id) || sids.has(s.id)) bad.push(`slot ${s.id}`); sids.add(s.id);
    if (!SLOT_TYPES.includes(s.type) || !inR(s.at)) bad.push(`slot ${s.id} type/at`);
    if (s.type === 'build' && !(Array.isArray(s.size) && s.size[0] >= 32 && s.size[1] >= 24)) bad.push(`slot ${s.id} size`);
  }
  for (const t of SLOT_TYPES) if (!(L.slots || []).some(s => s.type === t)) bad.push(`no ${t} slot`);
  if ((L.slots || []).filter(s => s.rare).length < 1) bad.push('no rare slot');
  return bad;
}

// obstacles near places the save already knows (hero position, outpost, survey flag, tablets) are left out this time;
// the save itself is never changed
export function suppress(plan, points = []) {
  const keep = [], pts = points.filter(p => p && num(p.x) && num(p.y) && num(p.r));
  for (const it of plan.items || []) if (!pts.some(p => rectPt(it.collide, p.x, p.y) < p.r)) keep.push(it);
  return { keep, dropped: (plan.items || []).length - keep.length };
}

// counts only (what the user's read-only check prints)
export function summary(plan) {
  return {
    ok: plan.ok, reason: plan.reason || undefined, templates: plan.templates, zones: plan.zones,
    items: (plan.items || []).length, skipped: plan.skipped, rejected: plan.rejected, reachLost: plan.reachLost,
    routes: (plan.routes || []).map(r => ({ id: r.id, ok: r.ok, reason: r.reason || undefined, len: r.len, minClear: r.minClear })),
    slots: (plan.slots || []).map(s => ({ id: s.id, type: s.type, ok: s.ok, reason: s.reason || undefined })),
  };
}

// puts the planned trees and rocks into the scene with the scene's own helpers (same drawing, depth, collision,
// chopping / mining and regrowth as the map's own). Roots the player dug out stay dug out.
export function buildZoneItems(scene, items) {
  const built = [];
  for (const it of items) {
    const o = { kind: it.kind, sprite: it.sprite, x: it.x, yb: it.yb, w: it.w, h: it.h, collide: it.collide.slice(), r: 'NW', zone: it.zone, ...(it.tier ? { tier: it.tier } : {}) };
    if (o.kind === 'tree') {
      if (scene.clearedKeys?.has(scene.rootKey(o))) { scene.addSoil(o.x + o.w / 2, o.yb); continue; }
      scene.addTree(o); scene.bucketBox(o.collide);
    } else {
      const img = scene.add.image(o.x, o.yb, 'atlas', o.sprite).setOrigin(0, 1).setDepth(o.yb);
      const rect = scene.solid(...o.collide); scene.bucketBox(o.collide);
      scene.addRock(o, img, rect);
    }
    built.push(o);
  }
  return built;
}
