// What the code from the bulletin board adds to the world: pictures placed in a region at a time of day, and rideable vehicles.
import { isNight, weather } from '../core/weather.js';
import { clock } from '../core/clock.js';
import { emit, listen } from '../core/events.js';

const COLX = [0, 1024, 2304, 3328], ROWY = [0, 704, 1584, 2288];
const CELL = { NW: [0, 0], N: [1, 0], NE: [2, 0], W: [0, 1], C: [1, 1], E: [2, 1], SW: [0, 2], S: [1, 2], SE: [2, 2] };

const visible = (time) => {
  const m = clock.minutes;
  if (time === 'day') return !isNight();
  if (time === 'night') return isNight();
  if (time === 'dawn') return m >= 330 && m < 480;
  if (time === 'dusk') return m >= 1020 && m < 1170;
  if (time === 'rain') return weather.type === 'rain';
  return true;
};

export class UserWorld {
  constructor(scene) {
    this.scene = scene; this.objs = []; this.riding = null;
    listen('camp:userworld', () => this.rebuild());
    this.rebuild();
  }

  texture(a) {
    const tm = this.scene.textures, key = `uw:${a.name}`;
    if (tm.exists(key) && tm.get(key).__src === a.data) return Promise.resolve(key);
    if (tm.exists(key)) tm.remove(key);
    return new Promise(res => {
      const f = k => { if (k === key) { tm.off('addtexture', f); tm.get(key).__src = a.data; res(key); } };
      tm.on('addtexture', f); tm.addBase64(key, a.data);
    });
  }

  clear() {
    if (this.riding) this.dismount(true);
    for (const o of this.objs) {
      o.img.destroy(); if (o.rect) this.scene.walls.remove(o.rect, true, true);
      this.scene.targets.splice(this.scene.targets.indexOf(o.target), 1);
    }
    this.objs = [];
  }

  async rebuild() {
    const s = this.scene, U = window.__userworld; this.clear();
    if (!U?.items?.length) return;
    const keys = {}; for (const a of U.assets) keys[a.name] = await this.texture(a);
    let moved = 0;
    for (const it of U.items) {
      const key = keys[it.name]; if (!key) continue;
      const [c, r] = CELL[it.region] || CELL.C;
      const px = Math.min(COLX[c + 1] - 8, Math.max(COLX[c] + 8, COLX[c] + it.x)), py = Math.min(ROWY[r + 1] - 8, Math.max(ROWY[r] + 12, ROWY[r] + it.y));
      const p = s.blocked(px, py, 8) ? s.freeSpot(px, py, 8) : { x: px, y: py };
      if (p.x !== px || p.y !== py) moved++;
      const img = s.add.image(p.x, p.y, key).setOrigin(0.5, 1).setDepth(p.y).setScale(it.scale);
      const w = img.displayWidth, h = img.displayHeight;
      const rect = it.solid && it.kind === 'place' ? s.solid(p.x - w * 0.3, p.y - 5, p.x + w * 0.3, p.y) : null;
      const target = it.kind === 'vehicle' ? { kind: 'vehicle', label: `騎上${it.name}（速度 ×${it.speed}）`, x: p.x, y: p.y - 3, range: 22, o: { h }, it } : null;
      if (target) s.targets.push(target);
      this.objs.push({ it, img, rect, target: target || { }, x: p.x, y: p.y });
    }
    if (moved) emit('toast', { text: `有 ${moved} 個東西不能放在原位（水、山壁或擋住路），已挪到最近的空地。` });
  }

  ride(target) {
    if (this.riding) return this.dismount();
    const o = this.objs.find(v => v.target === target); if (!o) return;
    this.riding = o; target.gone = true; this.scene.speedMul = o.it.speed;
    emit('toast', { text: `騎上${o.it.name}了。再按 E 下車。` });
  }

  dismount(silent) {
    const o = this.riding; if (!o) return;
    const s = this.scene, p = s.freeSpot(s.hero.x, s.hero.y + 6, 8);
    o.x = p.x; o.y = p.y; o.img.setPosition(p.x, p.y).setDepth(p.y); o.target.x = p.x; o.target.y = p.y - 3; o.target.gone = false;
    this.riding = null; s.speedMul = 1;
    if (!silent) emit('toast', { text: '下車了。' });
  }

  update() {
    const s = this.scene;
    for (const o of this.objs) {
      const vis = visible(o.it.time);
      if (o === this.riding) { o.img.setPosition(s.hero.x, s.hero.y + 1).setDepth(s.hero.y - 0.2).setVisible(true); continue; }
      o.img.setVisible(vis); if (o.target) o.target.gone = !vis; if (o.rect?.body) o.rect.body.enable = vis;
    }
  }
}
