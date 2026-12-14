// DEMO 2026-12-14 REV2 (water): a slowly animated ForgottenMemories water pattern over the painted lakes and rivers.
//
// Builds on CampScene.buildWaterMasked(), which already finds the water painted in ground.png pixel by pixel (scene.wet).
// That older layer drew the whole 192x96 sheet block as one static tile that swayed a few pixels, fully opaque, and its mask
// also took blue pixels inside bridge cells ('b'). This layer replaces it (the old one is only hidden, see setEnabled):
//   * the six 32x96 frames of the sheet are cycled at a calm rate (FRAME_MS) on one tilemap layer that drifts very slowly;
//   * the mask is an alpha mask: full strength in open water, fading to ALPHA_EDGE at the shore, so the painted shoreline
//     shading in ground.png stays visible;
//   * only pixels painted as water count (planks, posts, lily pads, rocks and the lake island fail the colour test). In bridge
//     cells ('b': unbuilt crossings painted as open water, and the east-lake pier whose planks are painted into ground.png)
//     the pattern also keeps BRIDGE_CUT px away from planks and posts. Built bridge decks are sprites above this layer.
// Gameplay (collision, wetAt, waterAt) is untouched: this is drawing only.
// Disable: ?nowater=1 or window.__noWater = true before load (the old layer stays); at runtime window.__FC_WATER.setEnabled(false).
// Asset: assets/art/water/fm-water-6f.png (see assets/art/water/SOURCES.md).

export const WATER_KEY = 'fm-water6';
const FRAMES = 6;
const FRAME_MS = 260; // ~3.8 frames a second: calm
const DRIFT_X = 1 / 420, DRIFT_Y = 1 / 950; // px per ms (about 2.4 and 1 px a second)
const ALPHA_IN = 0.92, ALPHA_EDGE = 0.4, RAMP = 6; // mask alpha in open water / on the shore line / ramp width in px
const BRIDGE_CUT = 3; // px: inside bridge cells the pattern keeps this far from anything that is not painted water
const PAD_MAX = 1200, PAD_FEATHER = 1; // px: largest enclosed dry blob treated as a pad (lily pads ~300 px; the pier deck and island are far bigger) / soft edge
const DEPTH = 0.2; // above ground (-1), under the pier deck (0.5), site art (1), waterfalls (2) and everything that stands

export function preloadWater(scene) {
  scene.load.spritesheet(WATER_KEY, 'assets/art/water/fm-water-6f.png', { frameWidth: 32, frameHeight: 96 });
}

export function waterDisabled() {
  try { return !!window.__noWater || /[?&]nowater=1\b/.test(window.location.search); } catch (e) { return false; }
}

// the alpha (0..255) of every world pixel: pure function of the grid and the painted-water bitmap, so it can be tested
export function waterAlpha(grid, T, wet, W, H) {
  const GW = grid[0].length, GH = Math.min(grid.length, Math.floor(H / T));
  const cell = (tx, ty) => (tx >= 0 && ty >= 0 && tx < GW && ty < GH ? grid[ty][tx] : '0');
  // per cell: 1 = painted water may show the pattern (a 'w' or 'b' cell or a cell touching one: painted shore water spills a
  // little past the grid), 2 = a bridge cell (see the cutoff below). Same cells as CampScene.buildWaterMasked().
  const ok = new Uint8Array(GW * GH);
  for (let ty = 0; ty < GH; ty++) for (let tx = 0; tx < GW; tx++) {
    let near = false;
    for (let j = -1; j <= 1 && !near; j++) for (let i = -1; i <= 1; i++) { const n = cell(tx + i, ty + j); if (n === 'w' || n === 'b') { near = true; break; } }
    ok[ty * GW + tx] = cell(tx, ty) === 'b' ? 2 : near ? 1 : 0;
  }
  const inside = new Uint8Array(W * H);
  for (let y = 0; y < GH * T; y++) { const r = Math.floor(y / T) * GW; for (let x = 0; x < GW * T; x++) if (wet[y * W + x] && ok[r + Math.floor(x / T)]) inside[y * W + x] = 1; }
  // REV2b: small dry blobs enclosed by water (lily pads, stones in the water) are not shore: the shore ramp ignores them,
  // so their painted dark rings get the full pattern up to the pad edge (only a PAD_FEATHER px soft edge). Blobs that touch
  // a cell far from water or the map edge, or are bigger than PAD_MAX (the pier deck, the island), stay land: ramp / cut as before.
  const pad = new Uint8Array(W * H), seen = new Uint8Array(W * H), stack = new Int32Array(Math.min(W * H, 1 << 21)), comp = [];
  const cellOk = (p) => ok[Math.floor(Math.floor(p / W) / T) * GW + Math.floor((p % W) / T)];
  for (let s = 0; s < W * H; s++) {
    if (inside[s] || seen[s] || (Math.floor(s / W) >= GH * T) || (s % W) >= GW * T || !cellOk(s)) continue;
    let top = 0, isPad = true; comp.length = 0; stack[top++] = s; seen[s] = 1;
    while (top) {
      const p = stack[--top]; if (comp.length <= PAD_MAX) comp.push(p); else isPad = false;
      const x = p % W, y = (p - x) / W;
      if (x === 0 || y === 0 || x >= GW * T - 1 || y >= GH * T - 1) { isPad = false; continue; }
      for (const q of [p - 1, p + 1, p - W, p + W]) {
        if (inside[q] || seen[q]) continue;
        if (!cellOk(q)) { isPad = false; continue; } // reaches land far from water (bridge decks are too big to count)
        if (top >= stack.length) { isPad = false; continue; }
        seen[q] = 1; stack[top++] = q;
      }
    }
    if (isPad && comp.length <= PAD_MAX) for (const p of comp) pad[p] = 1;
  }
  // distance to the nearest dry, non-pad pixel (chamfer 3-4, in thirds of a pixel), capped
  const CAP = RAMP * 3 + 3, d = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) d[i] = inside[i] || pad[i] ? CAP : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (!d[i]) continue; let v = d[i];
    if (x > 0) v = Math.min(v, d[i - 1] + 3); else v = Math.min(v, 3);
    if (y > 0) { v = Math.min(v, d[i - W] + 3); if (x > 0) v = Math.min(v, d[i - W - 1] + 4); if (x < W - 1) v = Math.min(v, d[i - W + 1] + 4); } else v = Math.min(v, 3);
    d[i] = v;
  }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const i = y * W + x; if (!d[i]) continue; let v = d[i];
    if (x < W - 1) v = Math.min(v, d[i + 1] + 3); else v = Math.min(v, 3);
    if (y < H - 1) { v = Math.min(v, d[i + W] + 3); if (x < W - 1) v = Math.min(v, d[i + W + 1] + 4); if (x > 0) v = Math.min(v, d[i + W - 1] + 4); } else v = Math.min(v, 3);
    d[i] = v;
  }
  const out = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    if (!d[i]) continue;
    if (cellOk(i) === 2) { // bridge cell: never near the deck, never on a seam (water with something dry on both sides)
      if (d[i] < 3 * BRIDGE_CUT) continue;
      if (inside[i] && !pad[i]) {
        const x = i % W, y = (i - x) / W, dry = (q) => q >= 0 && q < W * H && !inside[q];
        let l = false, r = false, u = false, dn = false;
        for (let k = 1; k <= BRIDGE_CUT; k++) { if (x - k >= 0 && dry(i - k)) l = true; if (x + k < W && dry(i + k)) r = true; if (dry(i - k * W)) u = true; if (dry(i + k * W)) dn = true; }
        if ((l && r) || (u && dn)) continue;
      }
    }
    const t = Math.min(1, (d[i] / 3 - 1) / (RAMP - 1));
    out[i] = Math.round(255 * (ALPHA_EDGE + (ALPHA_IN - ALPHA_EDGE) * t));
  }
  // pads: their own pixels never, the water pixels touching them softened over PAD_FEATHER px
  const soft = Math.round(255 * ALPHA_IN * 0.8);
  for (let i = 0; i < W * H; i++) {
    if (!pad[i]) continue;
    out[i] = 0;
    for (let j = -PAD_FEATHER; j <= PAD_FEATHER; j++) for (let k = -PAD_FEATHER; k <= PAD_FEATHER; k++) {
      const q = i + j * W + k; if (q < 0 || q >= W * H || !inside[q] || pad[q]) continue;
      const lim = Math.max(Math.abs(j), Math.abs(k)) <= 1 ? soft : Math.round((soft + 255 * ALPHA_IN) / 2);
      if (out[q] > lim) out[q] = lim;
    }
  }
  return out;
}

// call right after buildWaterMasked() succeeded (it sets scene.wet and scene.waterTiles = [old layer])
export function buildAnimatedWater(scene) {
  if (waterDisabled()) return null;
  try {
    const m = scene.wet, map = scene.map;
    if (!m || !map?.grid || scene.renderer.type !== Phaser.WEBGL || !scene.textures.exists(WATER_KEY)) return null;
    const { W, H } = m;
    const alpha = waterAlpha(map.grid, map.tile, m.a, W, H);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const cx = cv.getContext('2d'), img = cx.createImageData(W, H), px = img.data;
    for (let i = 0, j = 0; i < W * H; i++, j += 4) { const a = alpha[i]; if (a) { px[j] = px[j + 1] = px[j + 2] = 255; px[j + 3] = a; } }
    cx.putImageData(img, 0, 0);
    if (scene.textures.exists('fm-water-mask')) scene.textures.remove('fm-water-mask');
    scene.textures.addCanvas('fm-water-mask', cv);
    const maskImg = scene.make.image({ x: 0, y: 0, key: 'fm-water-mask', add: false }).setOrigin(0);
    // ONE tilemap layer of 32x96 cells (not a TileSprite: in Phaser 3.80 WebGL a TileSprite redraws its frame into a
    // power-of-two canvas, stretching 96 px to 128 px with smoothing, so the pixel art would be resampled). The layer culls
    // to the camera and samples the sheet 1:1. One spare row/column lets it drift and wrap.
    const FW = 32, FH = 96, cols = Math.ceil(W / FW) + 1, rows = Math.ceil(H / FH) + 1;
    const tm = scene.make.tilemap({ tileWidth: FW, tileHeight: FH, width: cols, height: rows });
    const ts = tm.addTilesetImage(WATER_KEY, WATER_KEY, FW, FH, 0, 0);
    const layer = tm.createBlankLayer('fm-water', ts, -FW, -FH).setDepth(DEPTH);
    layer.fill(0);
    layer.setMask(maskImg.createBitmapMask());
    const old = scene.waterTiles || [];
    let on = true, frame = 0;
    const apply = () => { layer.setVisible(on); for (const o of old) o.setVisible(!on); scene.waterTiles = on ? null : old; }; // null: CampScene.update stops swaying the old one
    apply();
    const tick = (t) => {
      if (!on) return;
      const f = Math.floor(t / FRAME_MS) % FRAMES;
      if (f !== frame) { frame = f; layer.fill(f); }
      layer.x = -FW + (Math.round(t * DRIFT_X) % FW);
      layer.y = -FH + (Math.round(t * DRIFT_Y) % FH);
    };
    scene.events.on('update', tick);
    scene.events.once('shutdown', () => { scene.events.off('update', tick); });
    const api = { layer, mask: maskImg, setEnabled(v) { on = !!v; apply(); return on; }, get enabled() { return on; } };
    scene.waterFx = api;
    try { window.__FC_WATER = api; } catch (e) { /* no window */ }
    return api;
  } catch (e) {
    console.warn('[water] animated layer skipped, the old one stays', e);
    return null;
  }
}
