// 星砂島: a small island strip appended below the camp map and reached through the stone ring at camp (it wakes once four of the
// first stones are decoded). New materials wash up on the beach every day, there is a map fragment, three chests and a stone of its own.
// The map grid is extended at runtime, so collision, region lookup, fishing and the hero all work on it like on the rest of the world.
import { emit, on } from '../core/events.js';
import * as inv from '../core/inventory.js';
import * as sg from '../core/stones.js';
import { clock } from '../core/clock.js';
import { festivalToday } from '../core/season.js';

export const ISLAND_REG = 9;
const H = 576, KEY = 'forest-camp.island';
const rng = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const BEACH = [['seashell', 0.4], ['coral', 0.3], ['starsand', 0.3]];
const LABEL = { seashell: '撿貝殼', coral: '撿珊瑚', starsand: '捧星砂' };
let st = { day: -1, got: [], visits: 0 };
try { st = { ...st, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* first run */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode */ } };
export const visits = () => st.visits;

// grow map.grid / map.biome by the island rows; call before the walls are built
export function extendMap(map) {
  if (map.island) return;
  const T = map.tile, cols = map.grid[0].length, rows = H / T, y0 = map.height, cx = map.width / 2, cy = y0 + H / 2, rx = 300, ry = 220;
  const shape = (x, y) => { const dx = (x - cx) / rx, dy = (y - cy) / ry, a = Math.atan2(dy, dx); return Math.hypot(dx, dy) / (1 + 0.08 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 5 + 2)); };
  for (let r = 0; r < rows; r++) {
    let g = '';
    for (let c = 0; c < cols; c++) g += shape(c * T + T / 2, y0 + r * T + T / 2) < 0.84 ? '0' : 'w';
    map.grid.push(g); map.biome.push('9'.repeat(cols));
  }
  map.worldH = y0 + H; map.island = { y0, cx, cy, rx, ry, shape, landing: [cx, cy + 96], portal: [cx, cy + 62] };
}

export class Island {
  constructor(scene) {
    this.s = scene; const m = scene.map; this.m = m.island; this.picks = []; this.spots = {}; this.targets = [];
    this.draw(); this.textures(); this.scatter(); this.portalHere(); this.campPortal();
    on('newday', () => this.beach());
    on('portalgo', ({ to }) => this.go(to));
    this.beach();
  }

  // ---- ground ---------------------------------------------------------------------------------------------------
  draw() {
    const s = this.s, m = s.map, I = this.m, W = m.width, r = rng(77);
    const tex = s.textures.createCanvas('island-ground', W, H), c = tex.getContext();
    const Q = 4; // 4px cells: finer grain than the 8px collision tiles
    for (let ty = 0; ty < H / Q; ty++) for (let tx = 0; tx < W / Q; tx++) {
      const d = I.shape(tx * Q + Q / 2, I.y0 + ty * Q + Q / 2), n = r();
      let col;
      if (d >= 1.02) col = n < 0.07 ? '#3a86b4' : n < 0.12 ? '#2a6a98' : '#2f77a6';
      else if (d >= 0.84) col = n < 0.2 ? '#7cc4dc' : '#5cb0d0';
      else if (d >= 0.7) col = n < 0.25 ? '#f1e2b0' : n < 0.4 ? '#d9c68e' : '#e8d6a0';
      else col = n < 0.1 ? '#74b260' : n < 0.18 ? '#639f51' : n < 0.21 ? '#7ebd69' : '#6aa957';
      c.fillStyle = col; c.fillRect(tx * Q, ty * Q, Q, Q);
    }
    for (let i = 0; i < 520; i++) { // foam flecks on the shallows
      const a = r() * 6.283, k = 0.88 + r() * 0.1, x = I.cx + Math.cos(a) * I.rx * k * 1.05, y = I.cy - I.y0 + Math.sin(a) * I.ry * k * 1.05;
      c.fillStyle = '#ffffffaa'; c.fillRect(Math.round(x), Math.round(y), 3, 1);
    }
    tex.refresh(); s.add.image(0, I.y0, 'island-ground').setOrigin(0).setDepth(-1);
  }

  textures() {
    const s = this.s, mk = (k, w, h, f) => { if (s.textures.exists(k)) return; const t = s.textures.createCanvas(k, w, h); f(t.getContext()); t.refresh(); };
    mk('isle-seashell', 12, 10, c => { c.fillStyle = '#7a4a3a'; c.fillRect(1, 8, 10, 1); c.fillStyle = '#f2b6a8'; c.fillRect(2, 4, 8, 4); c.fillRect(4, 2, 4, 2); c.fillStyle = '#fbd9cf'; c.fillRect(3, 4, 1, 3); c.fillRect(6, 3, 1, 4); c.fillRect(8, 4, 1, 3); });
    mk('isle-coral', 12, 12, c => { c.fillStyle = '#c8433e'; c.fillRect(5, 4, 2, 8); c.fillRect(2, 2, 2, 6); c.fillRect(8, 1, 2, 7); c.fillRect(2, 7, 4, 1); c.fillRect(6, 6, 4, 1); c.fillStyle = '#ee7a6a'; c.fillRect(2, 2, 1, 2); c.fillRect(8, 1, 1, 2); c.fillRect(5, 4, 1, 2); });
    mk('isle-starsand', 12, 8, c => { c.fillStyle = '#d9c68e'; c.fillRect(1, 4, 10, 3); c.fillRect(3, 3, 6, 1); c.fillStyle = '#bfe3ff'; c.fillRect(3, 2, 1, 1); c.fillRect(7, 3, 1, 1); c.fillRect(5, 5, 1, 1); c.fillStyle = '#ffffff'; c.fillRect(5, 2, 1, 1); c.fillRect(9, 5, 1, 1); });
    mk('isle-palm', 30, 46, c => {
      c.fillStyle = '#6b4a2b'; c.fillRect(14, 16, 4, 30); c.fillStyle = '#8a6238'; c.fillRect(14, 16, 2, 30); c.fillStyle = '#5a3d20'; for (let y = 20; y < 44; y += 6) c.fillRect(14, y, 4, 1);
      c.fillStyle = '#2f7a3f'; for (const [x, y, w] of [[4, 8, 12], [16, 8, 12], [8, 4, 14], [2, 13, 10], [18, 13, 10]]) c.fillRect(x, y, w, 3);
      c.fillStyle = '#4aa356'; for (const [x, y, w] of [[6, 9, 8], [17, 9, 8], [10, 5, 10]]) c.fillRect(x, y, w, 1); c.fillStyle = '#6b4a2b'; c.fillRect(13, 12, 3, 3); c.fillRect(17, 12, 3, 3);
    });
    mk('isle-pillar', 18, 36, c => { c.fillStyle = '#2f2a26'; c.fillRect(2, 2, 14, 34); c.fillStyle = '#9a9488'; c.fillRect(3, 3, 12, 32); c.fillStyle = '#6a6458'; c.fillRect(3, 30, 12, 5); c.fillRect(12, 4, 3, 26); c.fillStyle = '#7fb3d9'; for (const [y, w] of [[8, 6], [12, 4], [16, 7]]) c.fillRect(5, y, w, 1); });
    mk('isle-ring', 40, 36, c => {
      c.fillStyle = '#2f2a26'; c.fillRect(0, 30, 40, 6); c.fillStyle = '#8a8478'; c.fillRect(1, 31, 38, 4);
      for (const x of [3, 31]) { c.fillStyle = '#2f2a26'; c.fillRect(x - 1, 4, 10, 28); c.fillStyle = '#9a9488'; c.fillRect(x, 5, 8, 26); c.fillStyle = '#7fb3d9'; c.fillRect(x + 2, 9, 4, 1); c.fillRect(x + 2, 14, 3, 1); }
      c.fillStyle = '#2f2a26'; c.fillRect(2, 1, 36, 6); c.fillStyle = '#9a9488'; c.fillRect(3, 2, 34, 4);
    });
    mk('isle-glow', 24, 24, c => { const g = c.createRadialGradient(12, 12, 1, 12, 12, 12); g.addColorStop(0, '#bfe9ffff'); g.addColorStop(1, '#7fb3d900'); c.fillStyle = g; c.fillRect(0, 0, 24, 24); });
  }

  // ---- things on the island -------------------------------------------------------------------------------------
  scatter() {
    const s = this.s, I = this.m, r = rng(4242), spots = [];
    const land = d => { for (let k = 0; k < 400; k++) { const x = I.cx + (r() - 0.5) * I.rx * 2, y = I.cy + (r() - 0.5) * I.ry * 2, sh = I.shape(x, y); if (sh < d[1] && sh > d[0] && Math.hypot(x - I.landing[0], y - I.landing[1]) > 50) return [Math.round(x), Math.round(y)]; } return null; };
    const far = (p, d) => spots.every(q => Math.hypot(q[0] - p[0], q[1] - p[1]) > d);
    const place = (d, gap) => { for (let k = 0; k < 60; k++) { const p = land(d); if (p && far(p, gap)) { spots.push(p); return p; } } return null; };
    this.spots.survey = place([0.1, 0.5], 80); this.spots.stone = place([0.1, 0.5], 80);
    this.spots.chests = [place([0.1, 0.62], 60), place([0.1, 0.62], 60), place([0.1, 0.62], 60)].filter(Boolean);
    for (let i = 0; i < 16; i++) { const p = place([0.05, 0.62], 32); if (!p) continue; const img = s.add.image(p[0], p[1], 'isle-palm').setOrigin(0.5, 1).setDepth(p[1]); const box = [p[0] - 4, p[1] - 5, p[0] + 4, p[1]]; s.solid(...box); s.bucketBox(box); void img; }
    for (const p of [[-70, -40], [70, -40], [-70, 20], [70, 20]]) { const x = Math.round(I.cx + p[0]), y = Math.round(I.cy + p[1]); s.add.image(x, y, 'isle-pillar').setOrigin(0.5, 1).setDepth(y); const box = [x - 7, y - 5, x + 7, y]; s.solid(...box); s.bucketBox(box); }
    this.sand = Array.from({ length: 60 }, () => { for (let k = 0; k < 200; k++) { const x = I.cx + (r() - 0.5) * I.rx * 2, y = I.cy + (r() - 0.5) * I.ry * 2, sh = I.shape(x, y); if (sh > 0.7 && sh < 0.82) return [Math.round(x), Math.round(y)]; } return null; }).filter(Boolean);
  }

  // new things wash up every morning (the same spots for the same day)
  beach() {
    for (const p of this.picks) { p.img.destroy(); const i = this.s.targets.indexOf(p); if (i >= 0) this.s.targets.splice(i, 1); }
    this.picks = [];
    if (st.day !== clock.day) { st.day = clock.day; st.got = []; save(); }
    const r = rng(clock.day * 31 + 7), idx = [...this.sand.keys()].sort(() => r() - 0.5).slice(0, festivalToday() ? 24 : 12); // festival days bring a tide of extra finds
    idx.forEach((k, n) => {
      if (st.got.includes(n)) return;
      let w = r(), item = BEACH[0][0]; for (const [it, p] of BEACH) { if (w < p) { item = it; break; } w -= p; }
      const [x, y] = this.sand[k], img = this.s.add.image(x, y, `isle-${item}`).setOrigin(0.5, 1).setDepth(y);
      const c = { kind: 'isle', item, n, img, x, y: y - 3, range: 16, label: LABEL[item] };
      this.picks.push(c); this.s.targets.push(c);
    });
  }
  take(c) {
    const item = c.item; inv.add(item, 1);
    st.got.push(c.n); save(); c.img.destroy(); this.picks.splice(this.picks.indexOf(c), 1); this.s.targets.splice(this.s.targets.indexOf(c), 1);
    emit('toast', { text: `${inv.ITEMS[item]} ×1` });
  }

  // ---- the two stone rings --------------------------------------------------------------------------------------
  ring(x, y, label, kind) {
    const s = this.s, glow = s.add.image(x, y - 20, 'isle-glow').setScale(2.8).setDepth(y - 1).setAlpha(0), a = s.add.image(x - 26, y, 'angel-l').setOrigin(0.5, 1).setScale(0.34).setDepth(y), b = s.add.image(x + 26, y, 'angel-r').setOrigin(0.5, 1).setScale(0.3).setFlipX(true).setDepth(y);
    // RELEASE: the statue images are left out of the public build (licence UNKNOWN); then only the glow marks the spot
    if (!s.textures.exists('angel-l') || !s.textures.exists('angel-r')) { a.setVisible(false); b.setVisible(false); }
    const img = { setTint: t => { a.setTint(t); b.setTint(t); }, destroy: () => { a.destroy(); b.destroy(); } };   // two angels facing each other: a symbol, not a ring
    for (const bx of [x - 26, x + 26]) { const box = [bx - 8, y - 5, bx + 8, y]; s.solid(...box); s.bucketBox(box); }
    const c = { kind: 'portal', to: kind, img, glow, x, y: y + 8, range: 26, label };
    s.targets.push(c); s.tweens.add({ targets: glow, alpha: { from: 0.25, to: 0.8 }, duration: 1400, yoyo: true, repeat: -1 });
    return c;
  }
  portalHere() { const I = this.m; this.back = this.ring(I.portal[0], I.portal[1], '石環（回營地）', 'camp'); }
  // FC-FINAL-015: freeSpot() only checked the centre, so the right angel (26px off) stood in the river. Both statues, the space
  // between them and the landing spot below must be on open dry ground.
  ringSpot(x0, y0) {
    const s = this.s, dry = (x, y) => !s.blocked(x, y, 6) && !s.waterAt(x, y) && !(s.wetAt && (s.wetAt(x, y) || s.wetAt(x - 10, y) || s.wetAt(x + 10, y)));
    const ok = (x, y) => [-40, -26, -13, 0, 13, 26, 40].every(dx => dry(x + dx, y) && dry(x + dx, y - 8)) && dry(x, y + 26) && dry(x, y + 40);
    for (let r = 0; r < 240; r += 6) for (let a = 0; a < 6.28; a += 0.3) {
      const x = Math.round(x0 + Math.cos(a) * r), y = Math.round(y0 + Math.sin(a) * r);
      if (ok(x, y)) return { x, y };
    }
    return s.freeSpot(x0, y0, 48);
  }
  // FC-FINAL-015C: the camp's stone ring stood on the paved road with grass tufts and flowers growing through the statues.
  // It now gets a clearing of its own: open, unpaved grass beside the road (so the road is its approach), off every ramp and
  // gate site, dry; scenery inside the clearing is hidden. Deterministic: same map, same spot.
  campSpot(x0, y0) {
    const s = this.s, src = s.textures.get('ground').getSourceImage(), R = 260, gx0 = Math.max(0, x0 - R - 60), gy0 = Math.max(0, y0 - R - 60);
    const cv = document.createElement('canvas'); cv.width = 2 * R + 120; cv.height = 2 * R + 120;
    const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(src, -gx0, -gy0); const D = cx.getImageData(0, 0, cv.width, cv.height).data;
    const pix = (x, y) => { const o = ((Math.round(y) - gy0) * cv.width + Math.round(x) - gx0) * 4; return [D[o], D[o + 1], D[o + 2]]; };
    const grass = (x, y) => { const [r, g, b] = pix(x, y); return g > r + 4 && g > b + 8; };
    const paved = (x, y) => { const [r, g, b] = pix(x, y); return r >= g && r - g <= 16 && g > b + 22 && r > 128; };
    const dry = (x, y) => !s.blocked(x, y, 6) && !s.waterAt(x, y) && !(s.wetAt && s.wetAt(x, y)) && !s.protectedAt?.(x, y, 6);
    const ok = (x, y) => {
      let bad = 0; for (let dy = -16; dy <= 40; dy += 4) for (let dx = -46; dx <= 46; dx += 4) { if (!grass(x + dx, y + dy)) bad++; if (bad > 6) return false; }
      for (let dy = -10; dy <= 40; dy += 10) for (let dx = -44; dx <= 44; dx += 11) if (!dry(x + dx, y + dy)) return false;
      for (let d = 50; d <= 110; d += 4) if (paved(x - d, y + 10) || paved(x + d, y + 10) || paved(x, y + 40 + d - 50)) return true; // the road leads here
      return false;
    };
    for (let r = 0; r < R; r += 6) for (let a = 0; a < 6.28; a += 0.25) {
      const x = Math.round(x0 + Math.cos(a) * r), y = Math.round(y0 + Math.sin(a) * r);
      if (ok(x, y)) return { x, y };
    }
    return null;
  }
  clearRing(x, y) { // scenery only: nothing with a body, nothing you can interact with, nothing tall (trees keep their place)
    const s = this.s, owned = new Set(s.targets.map(t => t.img).filter(Boolean)); let n = 0;
    for (const o of s.children.list) {
      if (o.type !== 'Image' || !o.visible || o.body || owned.has(o) || o.depth >= 9000 || o.displayHeight > 48 || String(o.texture?.key).startsWith('angel')) continue;
      const bx = o.x + (0.5 - o.originX) * o.displayWidth, by = o.y + (1 - o.originY) * o.displayHeight;
      if (bx > x - 52 && bx < x + 52 && by > y - 22 && by < y + 46) { o.setVisible(false); n++; }
    }
    return n;
  }
  campPortal() {
    const s = this.s, sp = s.map.spawn, p = this.campSpot(sp[0] + 150, sp[1] - 120) || this.ringSpot(sp[0] + 150, sp[1] - 120);
    this.campAt = [p.x, p.y]; this.out = this.ring(p.x, p.y, '沉睡的石環', 'island'); this.cleared = this.clearRing(p.x, p.y);
    const sync = () => { this.out.glow.setVisible(sg.portalReady()); this.out.label = sg.portalReady() ? '石環（前往星砂島）' : '沉睡的石環'; this.out.img.setTint(sg.portalReady() ? 0xffffff : 0x9a9a9a); };
    sync(); on('stone', sync);
  }
  open(c) {
    if (c.kind === 'isle') return this.take(c);
    if (c.to === 'island' && !sg.portalReady()) return emit('toast', { text: `石環還在沉睡。再解讀 ${sg.PORTAL_NEED - sg.baseCount()} 塊最初的界碑，它就會醒來。` });
    emit('portalgo', { to: c.to });
  }
  go(to) {
    const s = this.s, cam = s.cameras.main; if (s.locked || s.teleporting) return;
    s.teleporting = true; s.hero.setVelocity(0, 0); cam.fadeOut(350, 255, 255, 255);
    cam.once('camerafadeoutcomplete', () => {
      const dest = to === 'island' ? this.m.landing : [this.campAt[0], this.campAt[1] + 26];
      s.hero.setPosition(dest[0], dest[1]); cam.centerOn(dest[0], dest[1]); s.safe = { x: dest[0], y: dest[1] };
      if (to === 'island') { st.visits++; save(); emit('islandvisit', {}); }
      cam.fadeIn(450, 255, 255, 255); s.teleporting = false;
    });
  }
}
