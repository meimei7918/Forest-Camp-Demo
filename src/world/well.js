// FC-FINAL-009 水井: the camp well, standing where the player planned it (core/projects.js sites.well, planned at Nora's
// 水井選址 and built from Lia's 營地計畫). Drawn like the outpost tent: a small procedural pixel sprite (no third-party
// art; there is no well in the project's licensed packs). Its collision box and E-spot come from core/wellplan.js and sit
// inside the 3×3 pad that the site check verified. A well built before sites were recorded has no place and is not drawn.
import { on, emit } from '../core/events.js';
import * as pj from '../core/projects.js';
import { wellGeom } from '../core/wellplan.js';

function texture(scene) {
  if (scene.textures.exists('prop-well')) return;
  const W = 22, H = 26, t = scene.textures.createCanvas('prop-well', W, H), x = t.getContext();
  const px = (c, a, b, w = 1, h = 1) => { x.fillStyle = c; x.fillRect(a, b, w, h); };
  px('#00000040', 2, 23, 18, 3);                                   // shadow
  px('#5b3a22', 3, 6, 2, 12); px('#5b3a22', 17, 6, 2, 12);         // posts
  px('#8a5a32', 1, 3, 20, 2); px('#6e4428', 3, 1, 16, 2);          // roof beam + ridge
  px('#4a2f1c', 5, 7, 12, 1);                                      // crank axle
  px('#7d7f86', 6, 8, 1, 5); px('#b88a4a', 9, 10, 4, 3); px('#7a5530', 9, 10, 4, 1); // rope + bucket
  px('#6f6f73', 2, 14, 18, 9);                                     // stone ring
  for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) px((r + c) % 2 ? '#8d8d92' : '#a4a4a8', 2 + c * 3 + (r % 2), 14 + r * 3, 2, 2);
  px('#23384a', 5, 14, 12, 2); px('#3f6f93', 6, 14, 10, 1);       // water inside the rim
  px('#4f4f54', 2, 22, 18, 1);
  t.refresh();
}

export class Well {
  constructor(scene) {
    this.s = scene; this.item = null; texture(scene);
    const w = pj.has('well') && pj.site('well');
    if (w && w.status === 'built') this.add(w.tile);
    on('sitebuilt', ({ id, tile }) => { if (id === 'well' && !this.item) this.add(tile); });
  }
  add(tile) {
    const s = this.s, T = s.map.tile, g = wellGeom(tile, T);
    if (!s.map.grid[tile[1]]) return; // corrupt place: keep the project, draw nothing (never crash)
    const img = s.add.image(g.x, g.y, 'prop-well').setOrigin(0.5, 1).setDepth(g.y);
    s.solid(...g.box); s.bucketBox(g.box);
    this.item = { kind: 'well', img, x: g.spot.x, y: g.spot.y, range: 24, label: '水井（E：看看）', tile: [...tile] };
    s.targets.push(this.item);
  }
  open() { emit('toast', { text: `營地的水井（格 ${this.item.tile[0]}, ${this.item.tile[1]}）。${pj.PROJECTS.well.fx}` }); }
}
