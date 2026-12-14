// Things that drift through the air with the season: petals in spring, falling leaves in autumn, snow in winter.
// A small pool of sprites that wrap around the camera view (cheaper and steadier than a particle emitter that follows the camera).
import { on } from '../core/events.js';
import { calendar } from '../core/calendar.js';
import { weather } from '../core/weather.js';
import { ensureFlake } from './weatherfx.js';

const CFG = {
  spring: { n: 30, tint: [0xffb6c8, 0xffd6e0, 0xffffff], size: 1.8, vx: [-6, 10], vy: [8, 16], sway: 6 },
  autumn: { n: 36, tint: [0xd9822b, 0xc2562a, 0xe0a030, 0x9a5a2a], size: 2.1, vx: [-26, -6], vy: [10, 22], sway: 8 },
  winter: { n: 70, tint: [0xffffff, 0xeaf4ff], size: 1.3, vx: [-6, 6], vy: [16, 32], sway: 4 },
};
const rnd = (a, b) => a + Math.random() * (b - a);

export class SeasonFx {
  constructor(scene) { this.s = scene; this.id = null; this.list = []; on('season', () => this.set()); this.set(); }
  set() {
    const id = calendar().season.id; if (id === this.id) return; this.id = id;
    this.list.forEach(p => p.img.destroy()); this.list = [];
    const c = CFG[id]; if (!c) return;
    const v = this.s.cameras.main.worldView;
    for (let i = 0; i < c.n; i++) {
      if (id === 'winter') ensureFlake(this.s); // REV2: white flakes (the white-tinted green leaf showed green)
      const img = this.s.add.image(0, 0, id === 'winter' ? 'flake' : 'leaf').setDepth(9985).setScale(c.size * rnd(0.7, 1.3)).setTint(c.tint[i % c.tint.length]).setAlpha(rnd(0.55, 0.9));
      this.list.push({ img, ox: Math.random(), oy: Math.random(), vx: rnd(...c.vx), vy: rnd(...c.vy), ph: rnd(0, 6.28), spin: id === 'winter' ? 0 : rnd(-90, 90) });
    }
    this.cfg = c; this.last = 0; void v;
  }
  update(t) {
    if (!this.list.length) return;
    // REV2 2026-12-14: winter flakes only fall when the sky where the hero stands is snowing or overcast (a clear or foggy
    // winter day shows none), so the falling snow agrees with the HUD weather; world/weatherfx.js adds the heavy snowfall.
    const show = this.id !== 'winter' || weather.local.kind === 'snow' || weather.local.kind === 'cloudy';
    if (show !== this.shown) { this.shown = show; this.list.forEach(p => p.img.setVisible(show)); }
    if (!show) return;
    const dt = Math.min(0.1, ((t || 0) - this.last) / 1000 || 0.016); this.last = t || 0;
    const v = this.s.cameras.main.worldView, W = v.width + 40, H = v.height + 40;
    for (const p of this.list) {
      p.ox += (p.vx + Math.sin(p.ph + (t || 0) / 700) * this.cfg.sway) * dt / W; p.oy += p.vy * dt / H;
      if (p.oy > 1) { p.oy -= 1; p.ox = Math.random(); } if (p.ox > 1) p.ox -= 1; if (p.ox < 0) p.ox += 1;
      p.img.setPosition(v.x - 20 + p.ox * W, v.y - 20 + p.oy * H); if (p.spin) p.img.angle += p.spin * dt;
    }
  }
}
