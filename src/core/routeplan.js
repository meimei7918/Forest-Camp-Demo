// V2 Sprint 7.4 (Master GDD 道路 / ROAD-040 「以程式活動開發道路」): road route selection as a GIS activity at Nora's mapmaker
// house. The player picks a destination and how much each cost factor matters; the game builds a COST SURFACE on the 16 px road
// grid and finds the LEAST-COST PATH (Dijkstra, 8 neighbours). Comparing weightings shows why GIS route planning is a trade-off:
// the shortest line climbs and wades, the "dry" line is longer. The chosen route can then be laid as dirt road through the
// normal road layer (core/roads.js: paid tile by tile, never on water, the painted main road is left alone).
// Pure: no DOM, no Phaser, no storage. Input = the map JSON (grid / elev / biome) and optional extra blockers.
//   cost(step) = length × (1 + wWet·wet + wSlope·climb + wTree·trees) ; water, cliffs and off-map are impassable
//   wet   = the tile is in the marsh region or touches water (a road there needs a boardwalk and drains badly)
//   climb = the level changes between the two tiles (only stairs / ramps make that walkable at all)
//   trees = trees whose trunk stands in or right beside the cell (a road there means felling them)
// Content status: PROPOSED (activity text and weights are test values for human review; no learning reward is paid here).
export const T = 16;
export const PRESETS = {
  short: { name: '最短距離', wWet: 0, wSlope: 0, text: '只看距離：最短，但可能穿過濕地、上下坡。' },
  dry: { name: '避開濕地', wWet: 4, wSlope: 0.5, text: '濕地每格當 5 格算：路會繞開沼澤和水邊。' },
  flat: { name: '避開爬坡', wWet: 1, wSlope: 6, text: '換層（樓梯、坡道）很貴：路會沿同一層走。' },
  green: { name: '少砍樹', wWet: 1, wTree: 3, text: '每棵要砍的樹都很貴：路會從林間空地和草地繞過去。' },
};
export const DESTS = [
  { id: 'lake', name: '東谷湖', at: [2285, 1137] },
  { id: 'orchard', name: '果樹林', at: [2285, 1828] },
  { id: 'swamp', name: '沼澤', at: [1005, 1970] },
  { id: 'shadow', name: '暗影森林', at: [1005, 1099] },
  { id: 'meadow', name: '花野', at: [714, 700] },
  { id: 'bench', name: '礦坑上方台地', at: [1500, 420] },
];
const SWAMP = 6;

// the road grid: one cell per 16 px; a cell is passable when all four 8 px map tiles under it are walkable ground or bridge
export function surface(map, { blocked = null } = {}) {
  const k = T / map.tile, W = Math.floor(map.grid[0].length / k), H = Math.floor(map.grid.length / k);
  const pass = new Uint8Array(W * H), wet = new Uint8Array(W * H), lvl = new Int8Array(W * H), tree = new Uint8Array(W * H);
  for (const o of map.objects || []) if (o.kind === 'tree') { const cx = Math.floor((o.x + (o.w || 0) / 2) / T), cy = Math.floor((o.yb - 2) / T); for (let dy = -1; dy <= 0; dy++) for (let dx = -1; dx <= 1; dx++) { const X = cx + dx, Y = cy + dy; if (X >= 0 && Y >= 0 && X < W && Y < H && tree[Y * W + X] < 9) tree[Y * W + X]++; } }
  const at = (r, c) => map.grid[r]?.[c];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let ok = true, w = false, L = 0;
    for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++) {
      const r = y * k + dy, c = x * k + dx, ch = at(r, c);
      if (ch !== '0' && ch !== 'b') ok = false;
      if (+(map.biome?.[r]?.[c] ?? -1) === SWAMP) w = true;
      L = Math.max(L, +(map.elev?.[r]?.[c] ?? 0));
    }
    for (const [dy, dx] of [[-1, 0], [k, 0], [0, -1], [0, k]]) for (let i = 0; i < k; i++) { const ch = dy ? at(y * k + dy, x * k + i) : at(y * k + i, x * k + dx); if (ch === 'w') w = true; }
    const i = y * W + x;
    pass[i] = ok && !(blocked && blocked(x * T + T / 2, y * T + T / 2)) ? 1 : 0; wet[i] = w ? 1 : 0; lvl[i] = L;
  }
  return { W, H, pass, wet, lvl, tree };
}
const cellOf = (S, x, y) => [Math.floor(x / T), Math.floor(y / T)];
// nearest passable cell to a point (searching outward), or null
export function snap(S, x, y, max = 12) {
  const [cx, cy] = cellOf(S, x, y);
  for (let r = 0; r <= max; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const X = cx + dx, Y = cy + dy; if (X >= 0 && Y >= 0 && X < S.W && Y < S.H && S.pass[Y * S.W + X]) return [X, Y];
  }
  return null;
}
// binary heap of [cost, index]
function heap() { const a = []; return { push(c, i) { a.push([c, i]); let n = a.length - 1; while (n) { const p = (n - 1) >> 1; if (a[p][0] <= a[n][0]) break; [a[p], a[n]] = [a[n], a[p]]; n = p; } }, pop() { const top = a[0], last = a.pop(); if (a.length) { a[0] = last; let n = 0; for (;;) { const l = 2 * n + 1, r = l + 1; let m = n; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === n) break; [a[m], a[n]] = [a[n], a[m]]; n = m; } } return top; }, get size() { return a.length; } }; }
// least-cost path between two cells; returns { cells: [[x, y], …], cost } or null when unreachable
export function route(S, from, to, w = PRESETS.short) {
  const N = S.W * S.H, dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N);
  const s = from[1] * S.W + from[0], g = to[1] * S.W + to[0]; if (!S.pass[s] || !S.pass[g]) return null;
  const h = heap(); dist[s] = 0; h.push(0, s);
  while (h.size) {
    const [d, i] = h.pop(); if (done[i]) continue; done[i] = 1; if (i === g) break;
    const x = i % S.W, y = (i / S.W) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue; const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= S.W || Y >= S.H) continue;
      const j = Y * S.W + X; if (!S.pass[j] || done[j]) continue;
      if (dx && dy && (!S.pass[y * S.W + X] || !S.pass[Y * S.W + x])) continue; // no corner cutting past a blocked cell
      const len = dx && dy ? Math.SQRT2 : 1, climb = Math.abs(S.lvl[j] - S.lvl[i]);
      const c = d + len * (1 + (w.wWet || 0) * S.wet[j] + (w.wSlope || 0) * climb + (w.wTree || 0) * Math.min(3, S.tree[j]));
      if (c < dist[j]) { dist[j] = c; prev[j] = i; h.push(c, j); }
    }
  }
  if (!Number.isFinite(dist[g])) return null;
  const cells = []; for (let i = g; i >= 0; i = prev[i]) { cells.push([i % S.W, (i / S.W) | 0]); if (i === s) break; }
  return { cells: cells.reverse(), cost: Math.round(dist[g] * 10) / 10 };
}
// what a route means on the ground: length, wet cells, level changes
export function stats(S, r) {
  if (!r) return null;
  let len = 0, wet = 0, climbs = 0, trees = 0;
  r.cells.forEach(([x, y], n) => {
    const i = y * S.W + x; if (S.wet[i]) wet++; if (S.tree[i]) trees++;
    if (n) { const [px, py] = r.cells[n - 1], j = py * S.W + px; len += px !== x && py !== y ? Math.SQRT2 : 1; if (S.lvl[i] !== S.lvl[j]) climbs++; }
  });
  return { cells: r.cells.length, lengthPx: Math.round(len * T), wet, climbs, trees, cost: r.cost };
}
// compare every preset for one destination (the core of the activity)
export function compare(S, fromXY, dest) {
  const a = snap(S, ...fromXY), b = snap(S, ...dest.at); if (!a || !b) return null;
  return Object.fromEntries(Object.entries(PRESETS).map(([k, w]) => { const r = route(S, a, b, w); return [k, { route: r, stats: stats(S, r) }]; }));
}
// the comparison question: which preset gave the fewest wet cells / the shortest line (ties: the first in PRESETS order)
export function answerKey(cmp) {
  const ks = Object.keys(cmp).filter(k => cmp[k].stats);
  const by = f => ks.reduce((a, k) => (f(cmp[k].stats) < f(cmp[a].stats) ? k : a), ks[0]);
  return { driest: by(s => s.wet), shortest: by(s => s.lengthPx), flattest: by(s => s.climbs), greenest: by(s => s.trees) };
}

// V2 Sprint 8 prep (ROAD-040 "player-developed paths using programming activities"): the one-time programming task. The player
// writes the weight object of the cost function themselves; the game runs it and checks the route. Done once per save (flag
// 'routecode' in core/sites.js); after that the mapmaker can stake whole routes as dirt road. No fragments, no XP.
export const TASK = {
  dest: 'orchard',
  text: '寫一組權重，讓營火到果樹林的路：不經過濕地（0 格）、不用砍樹（0 棵），長度不超過最短距離的 1.1 倍。',
};
export const clampW = v => { const n = Number(v); return Number.isFinite(n) ? Math.max(0, Math.min(10, Math.round(n * 10) / 10)) : 0; };
export function runWeights(S, fromXY, dest, w) {
  const a = snap(S, ...fromXY), b = snap(S, ...dest.at); if (!a || !b) return null;
  const ww = { wWet: clampW(w.wWet), wSlope: clampW(w.wSlope), wTree: clampW(w.wTree) }, r = route(S, a, b, ww);
  return r ? { w: ww, route: r, stats: stats(S, r) } : null;
}
// pass/fail with the reason the player sees; `short` = the 最短距離 stats for the same destination
export function checkTask(st, short) {
  if (!st || !short) return { ok: false, why: '這組權重找不到路。' };
  if (st.wet > 0) return { ok: false, why: `還經過 ${st.wet} 格濕地：濕地的權重要再大一點。` };
  if (st.trees > 0) return { ok: false, why: `還要砍 ${st.trees} 棵樹：樹的權重要再大一點。` };
  if (st.lengthPx > short.lengthPx * 1.1) return { ok: false, why: `路長 ${st.lengthPx} px，超過最短距離 ${short.lengthPx} px 的 1.1 倍：權重太大，路繞太遠了。` };
  return { ok: true, why: `成功：0 格濕地、0 棵樹，路長 ${st.lengthPx} px（最短 ${short.lengthPx} px）。` };
}
