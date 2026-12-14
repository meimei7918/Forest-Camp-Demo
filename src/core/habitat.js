// FC-FINAL-012 habitat layer: what the land IS (natural habitat), decoupled from the rectangular gameplay regions (map.biome,
// which stays the rule layer: permits, levels, specialties). Computed at load from the world's own data — water and cliff
// cells in map.grid, and the real trees / flowers / rocks / reeds in map.objects — so it matches what the player sees.
// Regions only enter as a broad, blurred prior (e.g. the marsh region is wetter), and value noise jitters every threshold,
// so habitat edges are irregular and cross region borders.
// Techniques follow the WORLD-06 R3 visual build (hash value noise + fBm, chamfer distance fields, canopy density, distance-
// to-water wetland zoning, noise-jittered transitions), re-implemented here for this game's data. Pure module: no Phaser,
// no randomness (deterministic for a given map), no save data.
import { snowCover } from './elevation.js'; // FC-FINAL-015B

export const HAB = [
  { key: 'water', name: '水域', rgb: [64, 128, 200] },
  { key: 'riparian', name: '河岸林', rgb: [46, 132, 104] },
  { key: 'marsh', name: '沼澤濕地', rgb: [86, 112, 82] },
  { key: 'wet-meadow', name: '濕草甸', rgb: [104, 164, 150] },
  { key: 'forest', name: '混合林', rgb: [38, 92, 44] },
  { key: 'edge', name: '林緣', rgb: [104, 150, 66] },
  { key: 'glade', name: '林間空地', rgb: [176, 214, 120] },
  { key: 'meadow', name: '草原', rgb: [150, 196, 96] },
  { key: 'flower', name: '花草原', rgb: [226, 186, 120] },
  { key: 'rocky', name: '岩地', rgb: [160, 150, 128] },
  { key: 'alpine', name: '高山雪地', rgb: [214, 224, 232] },
  { key: 'orchard', name: '果園', rgb: [196, 150, 84] },
  { key: 'camp', name: '營地', rgb: [200, 170, 120] },
  { key: 'beach', name: '海岸沙灘', rgb: [232, 214, 160] },
  { key: 'cliff', name: '懸崖', rgb: [96, 84, 72] },
];
export const H = Object.fromEntries(HAB.map((h, i) => [h.key, i]));

// ---- deterministic noise (hash value noise + 3-octave fBm), tile coordinates ----------------------------------------------
const h32 = (a, b, c) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1013904223); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
const sm = t => t * t * (3 - 2 * t);
function vnoise(x, y, s, salt) {
  const fx = x / s, fy = y / s, x0 = Math.floor(fx), y0 = Math.floor(fy), u = sm(fx - x0), v = sm(fy - y0);
  const a = h32(x0, y0, salt), b = h32(x0 + 1, y0, salt), c = h32(x0, y0 + 1, salt), d = h32(x0 + 1, y0 + 1, salt);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const fbm = (x, y, s, salt) => 0.57 * vnoise(x, y, s, salt) + 0.29 * vnoise(x, y, s / 2, salt + 11) + 0.14 * vnoise(x, y, s / 4, salt + 23);

// two-pass chamfer distance (steps 1 and √2) from every cell to the nearest cell where src[i] is true
export function chamfer(src, W, Hh) {
  const d = new Float32Array(W * Hh).fill(1e9), D = Math.SQRT2;
  for (let i = 0; i < d.length; i++) if (src[i]) d[i] = 0;
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let v = d[i];
    if (x > 0) v = Math.min(v, d[i - 1] + 1); if (y > 0) { v = Math.min(v, d[i - W] + 1); if (x > 0) v = Math.min(v, d[i - W - 1] + D); if (x < W - 1) v = Math.min(v, d[i - W + 1] + D); } d[i] = v; }
  for (let y = Hh - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; let v = d[i];
    if (x < W - 1) v = Math.min(v, d[i + 1] + 1); if (y < Hh - 1) { v = Math.min(v, d[i + W] + 1); if (x < W - 1) v = Math.min(v, d[i + W + 1] + D); if (x > 0) v = Math.min(v, d[i + W - 1] + D); } d[i] = v; }
  return d;
}
// mean of `src` in a (2r+1)² box around every cell (summed-area table), cells outside the map count as 0
export function boxMean(src, W, Hh, r) {
  const S = new Float64Array((W + 1) * (Hh + 1));
  for (let y = 0; y < Hh; y++) { let row = 0; for (let x = 0; x < W; x++) { row += src[y * W + x]; S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + row; } }
  const out = new Float32Array(W * Hh), n = (2 * r + 1) ** 2;
  for (let y = 0; y < Hh; y++) { const y0 = Math.max(0, y - r), y1 = Math.min(Hh, y + r + 1);
    for (let x = 0; x < W; x++) { const x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1);
      out[y * W + x] = (S[y1 * (W + 1) + x1] - S[y0 * (W + 1) + x1] - S[y1 * (W + 1) + x0] + S[y0 * (W + 1) + x0]) / n; } }
  return out;
}

// map: { grid, biome, tile, objects, spawn, height } (map.grid / biome may include the island rows from extendMap)
export function buildHabitat(map, { salt = 1207 } = {}) {
  const T = map.tile, Hh = map.grid.length, W = Math.max(...map.grid.map(r => r.length)), N = W * Hh;
  const mainRows = Math.round((map.height || Hh * T) / T); // rows below this are the island added at runtime
  const water = new Uint8Array(N), cliff = new Uint8Array(N), reg = new Uint8Array(N).fill(255);
  for (let y = 0; y < Hh; y++) { const g = map.grid[y], b = map.biome?.[y];
    for (let x = 0; x < W; x++) { const i = y * W + x, ch = g[x]; if (ch === 'w' || ch === 'b') water[i] = 1; else if (ch === '1') cliff[i] = 1; const r = b ? +b[x] : NaN; if (Number.isInteger(r)) reg[i] = r; } }
  const wd = chamfer(water, W, Hh), cd = chamfer(cliff, W, Hh);
  // what grows where: counts of real map objects per tile
  const trees = new Float32Array(N), flowers = new Float32Array(N), rocks = new Float32Array(N), reeds = new Float32Array(N);
  for (const o of map.objects || []) {
    const x = Math.floor((o.x + (o.w || 0) / 2) / T), y = Math.floor((o.yb - 1) / T); if (x < 0 || y < 0 || x >= W || y >= Hh) continue; const i = y * W + x;
    if (o.kind === 'tree' || o.kind === 'stump') trees[i]++; else if (o.kind === 'flower') flowers[i]++; else if (o.kind === 'rock' || o.kind === 'crystal' || o.kind === 'stones') rocks[i]++; else if (o.kind === 'reed') reeds[i]++;
  }
  const norm = (a, q = 0.95) => { const v = Array.from(a).filter(x => x > 0).sort((p, r) => p - r); const top = v[Math.floor(v.length * q)] || 1; for (let i = 0; i < a.length; i++) a[i] = Math.min(1, a[i] / top); return a; };
  const canopy = norm(boxMean(trees, W, Hh, 5)), canopyWide = norm(boxMean(trees, W, Hh, 13)), flowerD = norm(boxMean(flowers, W, Hh, 5)), rockD = norm(boxMean(rocks, W, Hh, 6)), reedD = norm(boxMean(reeds, W, Hh, 4));
  // broad regional priors (blurred one-hot of the rule regions, ~22 tiles = 176 px): never a hard rectangle edge
  const prior = r => { const a = new Float32Array(N); for (let i = 0; i < N; i++) if (reg[i] === r) a[i] = 1; return boxMean(a, W, Hh, 22); };
  const P = { flowerland: prior(0), rockland: prior(1), snow: prior(2), lake: prior(5), marsh: prior(6), orchard: prior(8) };
  const sx = Math.floor(map.spawn[0] / T), sy = Math.floor(map.spawn[1] / T);

  const code = new Uint8Array(N);
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, j = fbm(x, y, 18, salt) - 0.5, j2 = fbm(x, y, 7, salt + 5) - 0.5;
    if (water[i]) { code[i] = H.water; continue; }
    if (cliff[i]) { code[i] = H.cliff; continue; }
    if (y >= mainRows) { code[i] = wd[i] <= 3 + 3 * j2 ? H.beach : H.meadow; continue; }
    const c = canopy[i], wet = P.marsh[i] + 0.5 * P.lake[i];
    const camp = Math.hypot(x - sx, y - sy) < 40 * (1 + 0.5 * j) && reg[i] === 4;
    if (camp && c < 0.5) { code[i] = H.camp; continue; }
    if (wd[i] <= 1.6 + 2 * j2 && c > 0.15) { code[i] = H.riparian; continue; }
    if (wet > 0.3 && wd[i] <= 3 + 12 * wet + 6 * j && c < 0.6) { code[i] = H.marsh; continue; }
    if ((wd[i] <= 4 + 5 * wet + 3 * j || reedD[i] > 0.5 + 0.3 * j) && c < 0.35) { code[i] = H['wet-meadow']; continue; }
    if (wd[i] <= 1.6 + 1.5 * j2) { code[i] = H.riparian; continue; }
    // FC-FINAL-015B: on the mountain, relative elevation decides: snow cover of the level -> alpine, bare high tiers -> rocky
    const lv = map.elev?.[y] ? map.elev[y].charCodeAt(x) - 48 : 0;
    if (lv > 0 && lv <= 4) {
      if (snowCover(lv, (x + 0.5) * T) > 0.5 + 0.3 * j && c < 0.55) { code[i] = H.alpine; continue; }
      if (lv >= 2 && c < 0.5 + 0.2 * j) { code[i] = H.rocky; continue; }
    } // FC-FINAL-015C: the lowland (L0) is never alpine: the snow region's name is a region, not an elevation
    if (cd[i] <= 1.5 + 2.5 * (j2 + 0.5) || rockD[i] > 0.55 + 0.3 * j || (P.rockland[i] + 0.35 * P.snow[i] > 0.55 + 0.3 * j && c < 0.45)) { code[i] = H.rocky; continue; }
    if (P.orchard[i] > 0.55 + 0.3 * j && c < 0.75) { code[i] = H.orchard; continue; }
    if (c > 0.5 + 0.25 * j) { code[i] = H.forest; continue; }
    if (c > 0.2 + 0.15 * j) { code[i] = H.edge; continue; }
    if (canopyWide[i] > 0.42 + 0.15 * j) { code[i] = H.glade; continue; }
    if (flowerD[i] > 0.4 + 0.3 * j || P.flowerland[i] > 0.6 + 0.35 * j) { code[i] = H.flower; continue; }
    code[i] = H.meadow;
  }
  // one 3×3 majority pass on land cells: removes single-tile speckles, keeps the irregular edges
  const out = code.slice(), cnt = new Uint16Array(HAB.length);
  for (let y = 1; y < Hh - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x; if (code[i] === H.water || code[i] === H.cliff) continue;
    cnt.fill(0); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) cnt[code[i + dy * W + dx]]++;
    let best = code[i]; for (let k = 0; k < cnt.length; k++) if (k !== H.water && k !== H.cliff && cnt[k] > cnt[best]) best = k;
    if (cnt[best] >= 5) out[i] = best;
  }
  const at = (px, py) => { const x = Math.floor(px / T), y = Math.floor(py / T); return x < 0 || y < 0 || x >= W || y >= Hh ? H.meadow : out[y * W + x]; };
  return { W, H: Hh, tile: T, code: out, at, key: c => HAB[c]?.key, name: c => HAB[c]?.name, wd, canopy };
}

// share of each habitat (tiles) inside each rule region: shows that habitats cross region borders
export function crossTab(hab, map) {
  const t = {}; const W = hab.W;
  for (let y = 0; y < hab.H; y++) { const b = map.biome[y]; for (let x = 0; x < W; x++) { const r = b ? +b[x] : -1; const k = HAB[hab.code[y * W + x]].key; (t[r] ||= {})[k] = (t[r][k] || 0) + 1; } }
  return t;
}

// ---- gameplay tables (habitat → what is found there). Item ids are the existing inventory ids. ------------------------------
// ground pickups (pool 'ground': stone / branch / mushroom)
export const GROUND_W = {
  forest: { branch: 0.5, mushroom: 0.42, stone: 0.08 }, edge: { branch: 0.5, mushroom: 0.2, stone: 0.3 }, glade: { branch: 0.35, mushroom: 0.25, stone: 0.4 },
  riparian: { stone: 0.55, branch: 0.35, mushroom: 0.1 }, marsh: { branch: 0.6, mushroom: 0.3, stone: 0.1 }, 'wet-meadow': { branch: 0.4, stone: 0.35, mushroom: 0.25 },
  meadow: { stone: 0.5, branch: 0.4, mushroom: 0.1 }, flower: { stone: 0.45, branch: 0.45, mushroom: 0.1 }, rocky: { stone: 0.88, branch: 0.08, mushroom: 0.04 },
  alpine: { stone: 0.92, branch: 0.06, mushroom: 0.02 }, orchard: { branch: 0.55, mushroom: 0.25, stone: 0.2 }, camp: { stone: 0.45, branch: 0.45, mushroom: 0.1 },
  beach: { stone: 0.7, branch: 0.3, mushroom: 0 },
};
// how likely a ground pickup sits in each habitat (relative), so pickups cluster where they make sense
export const GROUND_SUIT = { forest: 1, edge: 1.2, glade: 0.9, riparian: 1.1, marsh: 0.5, 'wet-meadow': 0.6, meadow: 0.6, flower: 0.5, rocky: 1.2, alpine: 0.8, orchard: 0.9, camp: 0.5, beach: 0.6 };
// regrowing plants (pool 'plant'): weight of each plant category by habitat
export const PLANT_W = {
  forest: { mushroom: 0.55, herb: 0.3, flower: 0.1, grass: 0.05, cattail: 0 }, edge: { flower: 0.35, herb: 0.35, mushroom: 0.2, grass: 0.1, cattail: 0 },
  glade: { flower: 0.6, herb: 0.25, grass: 0.15, mushroom: 0.05, cattail: 0 }, riparian: { herb: 0.35, grass: 0.3, cattail: 0.2, flower: 0.1, mushroom: 0.05 },
  marsh: { cattail: 0.6, grass: 0.3, herb: 0.1, flower: 0, mushroom: 0 }, 'wet-meadow': { grass: 0.4, cattail: 0.25, flower: 0.2, herb: 0.15, mushroom: 0 },
  meadow: { flower: 0.55, grass: 0.25, herb: 0.2, mushroom: 0, cattail: 0 }, flower: { flower: 0.8, herb: 0.15, grass: 0.05, mushroom: 0, cattail: 0 },
  rocky: { herb: 0.5, flower: 0.3, grass: 0.2, mushroom: 0, cattail: 0 }, alpine: { herb: 0.5, flower: 0.4, grass: 0.1, mushroom: 0, cattail: 0 },
  orchard: { flower: 0.5, herb: 0.3, grass: 0.1, mushroom: 0.1, cattail: 0 }, camp: { flower: 0.6, herb: 0.3, grass: 0.1, mushroom: 0, cattail: 0 },
  beach: { grass: 0.6, flower: 0.4, herb: 0, mushroom: 0, cattail: 0 },
};
// plant category of a plant sprite (the map's reed objects are cattails f_cat* or grass tufts f_gr*)
export const plantCat = (kind, tex) => (kind === 'mushroom' ? 'mushroom' : kind === 'flower' ? 'flower' : /^f_cat/.test(tex || '') ? 'cattail' : /^f_gr/.test(tex || '') ? 'grass' : 'herb');
