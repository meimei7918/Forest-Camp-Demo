// FC-FINAL-012: the habitat layer made visible. Two parts, both purely decorative (no collision, no interaction, not saved):
//  1. a soft habitat tint over the pre-rendered ground (marsh darker and olive, wet meadow blue-green, rocky ground grey,
//     flower meadows warm …), blurred and noise-modulated so transitions are gradual and never follow the region rectangles;
//  2. clustered ground cover from the game's existing decor frames (the same d_* / f_peb / tuft art the map already uses as
//     non-interactive decor — never the sprites of gatherable plants), chosen per habitat.
// Paths, plazas and bare soil (painted ground where red ≥ green) get no tint and no cover, so roads stay crisp.
import { HAB, H, fbm, boxMean } from '../core/habitat.js';

// tint per habitat: [r, g, b, alpha] (alpha before the grass/noise modulation). R3-style: tints stay light so the art dominates.
const TINT = {
  riparian: [36, 104, 78, 0.16], marsh: [64, 84, 52, 0.30], 'wet-meadow': [70, 132, 118, 0.20], forest: [28, 62, 32, 0.16], edge: [70, 110, 48, 0.05],
  glade: [196, 224, 124, 0.12], meadow: [176, 204, 104, 0.07], flower: [236, 196, 132, 0.13], rocky: [150, 140, 118, 0.20], alpine: [226, 234, 242, 0.18],
  orchard: [204, 168, 96, 0.10],
};
// ground cover per habitat: d = chance per tile inside a cluster, thr = fBm threshold for clusters (higher = sparser patches),
// bare = may sit on bare ground, set = [frame, weight]. Frames ≤ 16 px tall are baked flat; taller ones are y-sorted images.
const COVER = {
  marsh: { d: 0.30, thr: 0.42, set: [['d_g0', 3], ['d_g1', 3], ['d_g2', 3], ['d_b0', 1], ['d_b1', 1], ['tuft-b', 2]] },
  'wet-meadow': { d: 0.20, thr: 0.45, set: [['d_g0', 2], ['d_g1', 2], ['d_t0', 2], ['d_t1', 2], ['d_h1', 1], ['d_h2', 1], ['d_sb', 1]] },
  riparian: { d: 0.16, thr: 0.45, bare: true, set: [['d_g1', 2], ['d_g2', 2], ['d_b0', 2], ['f_peb0', 1], ['f_peb1', 1], ['f_peb2', 1]] },
  forest: { d: 0.06, thr: 0.5, set: [['d_b0', 2], ['d_b1', 2], ['d_t0', 1], ['d_t1', 1]] },
  edge: { d: 0.10, thr: 0.48, set: [['d_t0', 2], ['d_t1', 2], ['d_b0', 1], ['d_bell', 1], ['tuft-a', 2]] },
  glade: { d: 0.16, thr: 0.44, set: [['d_p0', 2], ['d_p1', 2], ['d_o0', 1], ['d_h0', 1], ['d_t0', 2], ['d_bell', 1]] },
  meadow: { d: 0.09, thr: 0.48, set: [['d_t0', 3], ['d_t1', 3], ['tuft-a', 3], ['tuft-b', 3], ['d_p0', 1], ['d_sb', 1]] },
  flower: { d: 0.22, thr: 0.42, set: [['d_s0', 1], ['d_s1', 1], ['d_l0', 2], ['d_l1', 2], ['d_l2', 2], ['d_p0', 2], ['d_p1', 2], ['d_o0', 2], ['d_h0', 2]] },
  rocky: { d: 0.12, thr: 0.46, bare: true, set: [['f_peb0', 3], ['f_peb1', 3], ['f_peb2', 3], ['f_rs0', 1], ['f_rs1', 1], ['d_t0', 1]] },
  alpine: { d: 0.07, thr: 0.5, bare: true, set: [['f_peb0', 2], ['f_peb1', 2], ['f_peb2', 2], ['d_sb', 1]] },
  orchard: { d: 0.08, thr: 0.48, set: [['d_p0', 2], ['d_o0', 2], ['d_t0', 2], ['d_t1', 2]] },
};
const MAX_TALL = 1600;
const h32 = (a, b, c) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1013904223); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

export function buildHabitatFx(scene, hab) {
  const map = scene.map, T = map.tile, W = hab.W, rows = Math.round(map.height / T), Wpx = map.width, Hpx = map.height;
  const ground = scene.textures.get('ground').getSourceImage();
  const gc = document.createElement('canvas'); gc.width = ground.width; gc.height = ground.height;
  const gx = gc.getContext('2d', { willReadFrequently: true }); gx.drawImage(ground, 0, 0);
  const px = gx.getImageData(0, 0, gc.width, gc.height).data;
  // grassiness of each tile from the painted ground: 1 = green ground, 0 = path / bare soil / rock / snow
  const grass = new Float32Array(W * rows);
  for (let y = 0; y < rows; y++) for (let x = 0; x < W; x++) {
    let g = 0; for (const [ox, oy] of [[2, 2], [6, 2], [4, 4], [2, 6], [6, 6]]) { const o = ((y * T + oy) * gc.width + x * T + ox) * 4; if (px[o + 1] > px[o] + 2) g++; }
    grass[y * W + x] = g / 5;
  }
  // 1. tint: one pixel per tile, smoothed up to world size
  const tc = document.createElement('canvas'); tc.width = W; tc.height = rows; const tx = tc.getContext('2d'), td = tx.createImageData(W, rows);
  for (let y = 0; y < rows; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, t = TINT[HAB[hab.code[i]].key]; if (!t) continue;
    const a = t[3] * (0.25 + 0.75 * grass[i]) * (0.7 + 0.6 * fbm(x, y, 5, 77)), o = i * 4;
    td.data[o] = t[0]; td.data[o + 1] = t[1]; td.data[o + 2] = t[2]; td.data[o + 3] = Math.round(255 * Math.min(1, a));
  }
  tx.putImageData(td, 0, 0);
  const out = document.createElement('canvas'); out.width = Wpx; out.height = Hpx; const ox = out.getContext('2d');
  ox.imageSmoothingEnabled = true; ox.filter = 'blur(5px)'; ox.drawImage(tc, 0, 0, Wpx, Hpx); ox.filter = 'none';

  // FC-FINAL-015: mountain transitions, painted in 2px blocks (decorative only). Snow does not stop at the rule-region edge:
  // irregular snow patches thin out over the rocky slopes below the snow mountain, bare rock shows through near the snow's
  // lower edge, and scree is scattered over the foothills where meadow meets the rocky mountain.
  let mountainPx = 0;
  try { mountainPx = paintMountains(ox, map, T, W, rows, scene, px, gc.width); } catch (e) { /* decorative */ }

  // FC-FINAL-013: natural trails (from the generated landscape) painted as worn dirt with ragged, dithered edges in the colours
  // of the existing roads. Decorative paint, but their corridors were kept free of new obstacles by the generator.
  const trailTiles = new Set();
  const wet = (x, y) => (scene.wetAt ? scene.wetAt(x, y) : false); // FC-FINAL-015: painted water, pixel-precise
  const nearWet = (x, y, r) => wet(x, y) || wet(x - r, y) || wet(x + r, y) || wet(x, y - r) || wet(x, y + r);
  const PAL = [[150, 120, 86], [158, 128, 92], [140, 110, 80], [166, 138, 100]];
  // FC-FINAL-015C: a dirt trail never paints over the paved (cream flagstone) roads: it branches off them
  const GPX = px, GW0 = gc.width, paved = (x, y) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= GW0 || y >= gc.height) return false; const o = (y * GW0 + x) * 4, r = GPX[o], g = GPX[o + 1], b = GPX[o + 2]; return r >= g && r - g <= 16 && g > b + 22 && r > 128; };
  const nearPaved = (x, y) => paved(x, y) || paved(x - 3, y) || paved(x + 3, y) || paved(x, y - 3) || paved(x, y + 3);
  for (const t of scene.terrain13?.trails || []) {
    for (let k = 0; k + 1 < t.pts.length; k++) {
      const [x0, y0] = t.pts[k], [x1, y1] = t.pts[k + 1], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2));
      for (let m = 0; m <= n; m++) {
        const x = x0 + (x1 - x0) * m / n, y = y0 + (y1 - y0) * m / n, r = 4.5 + 2.5 * fbm(x / 8, y / 8, 4, 515);
        trailTiles.add(Math.floor(x / T) + ',' + Math.floor(y / T));
        for (let dy = -7; dy <= 7; dy += 2) for (let dx = -7; dx <= 7; dx += 2) {
          const d = Math.hypot(dx, dy); if (d > r) continue;
          const px = Math.round((x + dx) / 2) * 2, py = Math.round((y + dy) / 2) * 2, h = h32(px, py, 17);
          if (d > r - 2 && h < 0.5) continue; // ragged edge
          if (nearWet(px + 1, py + 1, 3)) continue; // FC-FINAL-015: a trail stops at the shore instead of being painted over the water
          if (nearPaved(px + 1, py + 1)) continue;
          const c = PAL[Math.floor(h * 4) % 4]; ox.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${d > r - 2 ? 0.55 : 0.9})`; ox.fillRect(px, py, 2, 2);
        }
      }
    }
  }
  // FC-FINAL-014: older decoration (flowers, tufts, small props from the map's decor layer) standing on a trail's worn
  // centre made the path look overgrown. Hide only pure scenery whose base is on the centreline: nothing you can gather,
  // nothing with collision. Deterministic (same map, same trails, same result).
  let trailCleared = 0;
  if (trailTiles.size) {
    const owned = new Set(scene.targets.map(t => t.img).filter(Boolean));
    const solid = new Set((map.objects || []).filter(o => o.collide || o.tag || o.gate).map(o => `${Math.round(o.x)},${Math.round(o.yb)}`)); // never leave an invisible wall, never hide a sign, lamp or landmark
    const seg = (px, py, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / L)); return Math.hypot(px - a[0] - u * dx, py - a[1] - u * dy); };
    const lines = (scene.terrain13?.trails || []).map(t => t.pts);
    for (const o of scene.children.list) {
      if (o.type !== 'Image' || !o.visible || o.texture?.key !== 'atlas' || o.depth >= 9000 || owned.has(o) || o.body || o.displayHeight > 40 || solid.has(`${Math.round(o.x)},${Math.round(o.y)}`)) continue;
      const bx = o.x + (0.5 - o.originX) * o.displayWidth, by = o.y + (1 - o.originY) * o.displayHeight;
      if (!trailTiles.has(Math.floor(bx / T) + ',' + Math.floor(by / T))) continue;
      if (lines.some(p => p.some((q, i) => i && seg(bx, by, p[i - 1], q) < 4.5))) { o.setVisible(false); trailCleared++; }
    }
  }
  // FC-FINAL-015C: nothing grows through a paved road. Pure scenery (no body, not gatherable, no sign / landmark) whose base stands
  // on the flagstones is hidden; the same paved() test keeps the new ground cover below off the road.
  let roadCleared = 0;
  { const owned = new Set(scene.targets.map(t => t.img).filter(Boolean));
    const keep = new Set((map.objects || []).filter(o => o.collide || o.tag || o.gate).map(o => `${Math.round(o.x)},${Math.round(o.yb)}`));
    for (const o of scene.children.list) {
      if (o.type !== 'Image' || !o.visible || o.texture?.key !== 'atlas' || o.depth >= 9000 || owned.has(o) || o.body || (o.displayHeight > 64 && !scene.protectedAt?.(o.x, o.y, 2)) || keep.has(`${Math.round(o.x)},${Math.round(o.y)}`)) continue;
      const bx = o.x + (0.5 - o.originX) * o.displayWidth, by = o.y + (1 - o.originY) * o.displayHeight - 1;
      if (scene.blocked?.(bx, by - 3, 0)) continue; // never leave an invisible collider behind
      if (scene.protectedAt?.(bx, by, 2)) { o.setVisible(false); roadCleared++; continue; } // ramps, ladder, footbridges, gate sites stay bare
      let n = 0; for (let dy = -12; dy <= 6; dy += 2) for (let dx = -16; dx <= 16; dx += 2) if (paved(bx + dx, by + dy)) n++;
      if (n >= 34) { o.setVisible(false); roadCleared++; } // >= 20 % of the 17 x 10 samples around the base are flagstone (stepping stones leave grass between them)
    } }
  // 2. ground cover, kept clear of collision, of every interactive target and of each other
  const near = new Map(), key = (x, y) => `${Math.floor(x / 16)},${Math.floor(y / 16)}`;
  for (const t of scene.targets) { const x = t.cx ?? t.x, y = t.cy ?? t.y; if (Number.isFinite(x)) (near.get(key(x, y)) || near.set(key(x, y), []).get(key(x, y))).push([x, y]); }
  const clear = (x, y, r) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const p of near.get(`${Math.floor(x / 16) + a},${Math.floor(y / 16) + b}`) || []) if (Math.hypot(p[0] - x, p[1] - y) < r) return false; return true; };
  const atlas = scene.textures.get('atlas'), aimg = atlas.getSourceImage(), used = new Set();
  const frame = n => { if (atlas.has(n)) { const f = atlas.get(n); return { img: aimg, sx: f.cutX, sy: f.cutY, w: f.cutWidth, h: f.cutHeight, atlas: true }; } if (scene.textures.exists(n)) { const im = scene.textures.get(n).getSourceImage(); return { img: im, sx: 0, sy: 0, w: im.width, h: im.height }; } return null; };
  const frames = {}; let flat = 0, tall = 0; const tallList = [];
  ox.imageSmoothingEnabled = false;
  for (let y = 1; y < rows - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, k = HAB[hab.code[i]].key, c = COVER[k]; if (!c) continue;
    if (map.grid[y][x] !== '0' || (!c.bare && grass[i] < 0.6) || trailTiles.has(x + ',' + y)) continue;
    if (fbm(x, y, 6, 301) < c.thr || h32(x, y, 911) > c.d) continue;
    const wx = x * T + 1 + h32(x, y, 3) * 6, wy = y * T + 2 + h32(x, y, 5) * 6;
    if (nearWet(wx, wy - 1, 4) || nearPaved(wx, wy - 1) || scene.protectedAt?.(wx, wy, 3) || scene.blocked(wx, wy, 3) || !clear(wx, wy, 12) || used.has(key(wx, wy) + ':' + Math.floor(wx / 8))) continue;
    let r = h32(x, y, 7) * c.set.reduce((n, s) => n + s[1], 0), name = c.set[0][0]; for (const [n, w] of c.set) { r -= w; if (r < 0) { name = n; break; } }
    const f = frames[name] ||= frame(name); if (!f) continue;
    used.add(key(wx, wy) + ':' + Math.floor(wx / 8));
    if (f.h <= 16) { ox.drawImage(f.img, f.sx, f.sy, f.w, f.h, Math.round(wx - f.w / 2), Math.round(wy - f.h), f.w, f.h); flat++; }
    else tallList.push([wx, wy, name, h32(x, y, 13)]);
  }
  // the tall plants: y-sorted images, the most clustered first if there are too many
  tallList.sort((a, b) => a[3] - b[3]);
  for (const [wx, wy, name] of tallList.slice(0, MAX_TALL)) { const img = frames[name].atlas ? scene.add.image(wx, wy, 'atlas', name) : scene.add.image(wx, wy, name); img.setOrigin(0.5, 1).setDepth(wy - 4); tall++; }
  if (scene.textures.exists('habfx')) scene.textures.remove('habfx');
  scene.textures.addCanvas('habfx', out);
  const layer = scene.add.image(0, 0, 'habfx').setOrigin(0).setDepth(-0.9);
  return { layer, flat, tall, tallCandidates: tallList.length, trails: (scene.terrain13?.trails || []).length, trailCleared, roadCleared, mountainPx };
}

function paintMountains(ox, map, T, W, rows, scene, gpx, GW) {
  const reg = new Float32Array(W * rows), snow = new Float32Array(W * rows), rock = new Float32Array(W * rows);
  for (let y = 0; y < rows; y++) for (let x = 0; x < W; x++) { const r = +map.biome[y]?.[x]; reg[y * W + x] = r; if (r === 2) snow[y * W + x] = 1; if (r === 1) rock[y * W + x] = 1; }
  // painted snow per tile (light pixels of ground.png): its edges are dissolved, wherever they are (the paint has straight seams)
  const white = (x, y) => { const o = (y * GW + x) * 4; return gpx[o] > 196 && gpx[o + 1] > 200 && gpx[o + 2] > 206; };
  const pw = new Float32Array(W * rows);
  for (let y = 0; y < rows; y++) for (let x = 0; x < W; x++) { let k = 0; for (const [a, b] of [[1, 1], [6, 1], [3, 4], [1, 6], [6, 6]]) if (white(x * T + a, y * T + b)) k++; pw[y * W + x] = k / 5; }
  const S0 = boxMean(snow, W, rows, 9), PW = boxMean(pw, W, rows, 4), R = boxMean(rock, W, rows, 8);
  const S = PW; void S0; // FC-FINAL-015C: snow edges only where snow is actually painted; the snow *region* alone no longer whitens the lowland
  const wet = (x, y) => (scene.wetAt ? scene.wetAt(x, y) : false);
  const lerp = (A, px, py) => { const fx = Math.max(0, Math.min(W - 1.001, px / T - 0.5)), fy = Math.max(0, Math.min(rows - 1.001, py / T - 0.5)), x0 = Math.floor(fx), y0 = Math.floor(fy), u = fx - x0, v = fy - y0, a = A[y0 * W + x0], b = A[y0 * W + x0 + 1], c = A[(y0 + 1) * W + x0], d = A[(y0 + 1) * W + x0 + 1]; return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v; }; // smooth between tile centres
  let n = 0; const own = map.ownSnow || [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, ch = map.grid[y][x]; if (ch !== '0' || (map.elev?.[y] && map.elev[y][x] !== '0')) continue; // FC-FINAL-015B: the massif paints its own snow
    if (own.some(b => x * T >= b[0] && x * T < b[2] && y * T >= b[1] && y * T < b[3])) continue; // V2 Sprint 7.2: a map box that paints its own snow (prototype maps only)
    const s = S[i], rp = R[i];
    const band = s > 0.06 && s < 0.94, scree = rp > 0.08 && rp < 0.7 && reg[i] !== 1 && reg[i] !== 2;
    if (!band && !scree) continue;
    for (let by = 0; by < T; by += 2) for (let bx = 0; bx < T; bx += 2) {
      const px = x * T + bx, py = y * T + by; if (wet(px, py)) continue;
      if (band) {
        const sv = lerp(S, px, py), v = sv * 1.3 - 0.2 + (fbm(px / 9, py / 9, 5, 911) - 0.5) * 2.0 + (fbm(px / 3, py / 3, 3, 913) - 0.5) * 0.35;
        if (v > 0.58) { ox.fillStyle = 'rgba(234,240,245,0.93)'; ox.fillRect(px, py, 2, 2); n++; continue; }
        if (v > 0.52) { ox.fillStyle = 'rgba(200,210,222,0.7)'; ox.fillRect(px, py, 2, 2); n++; continue; } // blue-grey snow edge
        if (v < 0.46 && sv < 0.85 && white(px, py)) { const k = fbm(px / 3, py / 3, 3, 57); ox.fillStyle = k > 0.55 ? 'rgba(124,128,98,0.82)' : k > 0.45 ? 'rgba(126,118,106,0.85)' : 'rgba(104,98,90,0.8)'; /* bare ground and rock showing through */ ox.fillRect(px, py, 2, 2); n++; continue; }
      }
      if (scree) {
        const h = fbm(px / 5, py / 5, 4, 433), r2 = (Math.imul(px, 2654435761) ^ Math.imul(py, 1597334677)) >>> 0;
        if (h > 0.56 && (r2 % 1000) / 1000 < lerp(R, px, py) * 0.55) { const c = [[150, 140, 124], [122, 114, 102], [170, 160, 140]][r2 % 3]; ox.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},0.85)`; ox.fillRect(px, py, 2, 2); n++; }
      }
    }
  }
  return n;
}
