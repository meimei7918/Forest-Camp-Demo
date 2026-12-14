// REV2 2026-12-14: falling snow that follows the weather where the hero stands (core/weather.js weather.local.kind === 'snow'):
// the Snow Mountain on its snowy days, and any region on a winter snow day. Procedural: a 3x3 white pixel cross drawn here
// ('flake'; tinting the green 'leaf' texture white still shows green), no art files. A small pool of sprites wraps around the camera view; a strong
// wind blows it sideways. Nothing is saved.
import { weather, SNOW_REGION } from '../core/weather.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const N = 120;
// a tiny procedural snowflake (white pixel cross), made once per game
export function ensureFlake(scene) {
  if (scene.textures.exists('flake')) return;
  const g = scene.make.graphics({ x: 0, y: 0, add: false });
  g.fillStyle(0xffffff, 1); g.fillRect(1, 0, 1, 3); g.fillRect(0, 1, 3, 1); g.generateTexture('flake', 3, 3); g.destroy();
}

export class SnowFx {
  constructor(scene) {
    this.s = scene; this.list = []; this.on = false; this.last = 0;
    ensureFlake(scene);
    for (let i = 0; i < N; i++) {
      const img = scene.add.image(0, 0, 'flake').setDepth(9986).setScale(rnd(0.55, 1)).setTint(i % 3 ? 0xffffff : 0xe4f0ff).setAlpha(rnd(0.6, 0.95)).setVisible(false);
      this.list.push({ img, ox: Math.random(), oy: Math.random(), vx: rnd(-8, 8), vy: rnd(18, 38), ph: rnd(0, 6.28) });
    }
  }
  // how many flakes show: heavy on the mountain, lighter elsewhere (winter); none when it is not snowing here
  count() { const L = weather.local; return L.kind !== 'snow' ? 0 : weather.region === SNOW_REGION ? N : Math.round(N * 0.55); }
  update(t) {
    const n = this.count();
    if (!n && !this.on) return;
    this.on = n > 0;
    const dt = Math.min(0.1, ((t || 0) - this.last) / 1000 || 0.016); this.last = t || 0;
    const v = this.s.cameras.main.worldView, W = v.width + 40, H = v.height + 40, blow = weather.local.wind ? 46 : 0;
    this.list.forEach((p, i) => {
      if (i >= n) { if (p.img.visible) p.img.setVisible(false); return; }
      if (!p.img.visible) p.img.setVisible(true);
      p.ox += (p.vx + blow + Math.sin(p.ph + (t || 0) / 650) * 6) * dt / W; p.oy += p.vy * (blow ? 1.3 : 1) * dt / H;
      if (p.oy > 1) { p.oy -= 1; p.ox = Math.random(); } if (p.ox > 1) p.ox -= 1; if (p.ox < 0) p.ox += 1;
      p.img.setPosition(v.x - 20 + p.ox * W, v.y - 20 + p.oy * H);
    });
  }
}
