// The orchard in the fruit-tree region: a grid of plots near the 果園小屋. Trees are drawn from small generated pixel sprites and
// every plot is an interaction target ("orch:N"); the panel lives in ui/orchard.js and the rules in core/orchard.js.
import { on, listen } from '../core/events.js';
import * as orch from '../core/orchard.js';

const FRUIT_REGION = 8;

function drawTree(ctx, sp, stage, dry, pest) {
  const S = orch.SPECIES[sp], px = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const H = [0, 12, 22, 34, 38][stage], cx = 20;
  px(cx - 1, 46 - H * 0.55, 3, H * 0.55, '#6b4a2b'); // trunk
  const r = [0, 6, 10, 13, 14][stage], cy = 46 - H * 0.55 - r + 3;
  for (let dy = -r; dy <= r; dy += 2) { const w = Math.floor(Math.sqrt(r * r - dy * dy)); px(cx - w, cy + dy, w * 2 + 1, 2, dry ? '#8aa05a' : S.leaf); }
  px(cx - r + 2, cy - 2, 3, 2, '#ffffff22');
  if (stage === 4) for (const [fx, fy] of [[-6, -2], [5, -4], [-2, 4], [7, 3], [0, -8], [-8, 5]]) px(cx + fx, cy + fy, 3, 3, S.color);
  if (pest) for (const [bx, by] of [[-5, 0], [4, 3]]) { px(cx + bx, cy + by, 3, 2, '#2b1d1d'); px(cx + bx - 1, cy + by + 1, 5, 1, '#2b1d1d'); }
  if (dry) { px(30, 6, 7, 9, '#4aa3df'); px(31, 4, 5, 3, '#4aa3df'); px(32, 7, 2, 3, '#bfe6ff'); }
}

export class Orchard {
  constructor(scene) {
    this.scene = scene; this.items = [];
    if (!scene.textures.exists('orch_soil')) {
      const c = scene.textures.createCanvas('orch_soil', 36, 18), g = c.getContext('2d');
      g.fillStyle = '#5a3d27'; g.fillRect(4, 4, 28, 12); g.fillStyle = '#6b4a2f'; g.fillRect(2, 6, 32, 8); g.fillStyle = '#4a3220'; for (let x = 6; x < 30; x += 6) g.fillRect(x, 8, 3, 2);
      c.refresh();
    }
    this.layout();
    listen('camp:orchard', () => this.refresh());
    on('region', () => {});
  }

  tex(key) {
    const s = this.scene;
    if (s.textures.exists(key)) return key;
    const m = /^([a-z]+)(\d)(d?)(p?)$/.exec(key);
    const c = s.textures.createCanvas(key, 40, 48), g = c.getContext('2d');
    drawTree(g, m[1], +m[2], !!m[3], !!m[4]); c.refresh();
    return key;
  }

  // no big clear rectangle exists in the forest, so take the 12 clearest spots around the 果園小屋 (at least 44px apart) once and keep them
  layout() {
    const s = this.scene, T = s.map.tile; let spot = orch.state().spot;
    const objs = (s.map.objects || []).filter(o => o.h > 40);
    const covered = (x, y) => objs.some(o => x > o.x - 14 && x < o.x + (o.w || 32) + 14 && y > o.yb - o.h - 6 && y < o.yb + 10);
    const ok = (x, y) => !s.blocked(x, y, 10) && !covered(x, y) && !s.waterAt(x, y) && +(s.map.biome[Math.floor(y / T)]?.[Math.floor(x / T)]) === FRUIT_REGION;
    if (!spot || !spot.pts) {
      const hut = (s.map.objects || []).find(o => o.tag === 'house:orchard');
      const hx = hut ? hut.x + (hut.w || 0) / 2 : s.map.width / 2, hy = hut ? hut.yb : s.map.height / 2, cand = [];
      for (let y = hy - 320; y < hy + 320; y += 10) for (let x = hx - 360; x < hx + 360; x += 10) { const d = Math.hypot(x - hx, y - hy); if (d > 70 && ok(x, y)) cand.push([d, x, y]); }
      cand.sort((a, b) => a[0] - b[0]);
      const pts = [];
      for (const [, x, y] of cand) { if (pts.length >= orch.MAX_SLOTS) break; if (pts.every(([px, py]) => Math.hypot(px - x, py - y) >= 44)) pts.push([x, y]); }
      spot = { pts }; orch.setSpot(spot);
    }
    this.spot = spot;
    for (let i = 0; i < Math.min(orch.MAX_SLOTS, spot.pts.length); i++) {
      const [x, y] = spot.pts[i];
      const soil = s.add.image(x, y, 'orch_soil').setOrigin(0.5, 0.8).setDepth(y - 30);
      const tree = s.add.image(x, y, this.tex('apple1')).setOrigin(0.5, 1).setDepth(y).setVisible(false);
      const it = { kind: 'tag', id: `orch:${i}`, label: '', x, y: y - 2, range: 24, soil, tree, i };
      this.items.push(it); s.targets.push(it);
    }
    this.refresh();
  }

  refresh() {
    const open = orch.slotsOpen();
    for (const it of this.items) {
      const t = orch.slot(it.i), on_ = it.i < open;
      it.soil.setVisible(on_).setAlpha(on_ ? 1 : 0);
      it.range = on_ ? 24 : -1; // a plot that is not open yet cannot be reached
      if (t && on_) { it.tree.setTexture(this.tex(orch.look(t))).setVisible(true); }
      else it.tree.setVisible(false);
      const S = t && orch.SPECIES[t.sp];
      it.label = !on_ ? '' : !t ? '果園空地（E：種樹）' : `${S.name}樹・${orch.STAGE_NAME[orch.stageOf(t)]}${t.pest ? '（有蟲）' : !t.wat ? '（口渴）' : ''}（E）`;
    }
  }
}
