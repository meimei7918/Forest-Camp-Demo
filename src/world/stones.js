// The 界碑 of the 繪石族: one tablet per region in the wild (placed once, then remembered). Reading what the carved code prints decodes it.
import { emit, on } from '../core/events.js';
import * as sg from '../core/stones.js';

const SAFE = 300;
const rnd = (a, b) => a + Math.random() * (b - a);
export class Stones {
  constructor(scene) {
    this.s = scene; this.list = []; this.busy = false;
    for (const [k, c] of [['stone-new', ['#8a8478', '#5f5a52', '#7fb3d9']], ['stone-got', ['#9a9488', '#6a6458', '#5fd08a']]]) {
      if (scene.textures.exists(k)) continue;
      const t = scene.textures.createCanvas(k, 16, 24), x = t.getContext();
      x.fillStyle = '#2f2a26'; x.fillRect(2, 3, 12, 21); x.fillRect(3, 2, 10, 1);
      x.fillStyle = c[0]; x.fillRect(3, 3, 10, 20); x.fillRect(4, 2, 8, 1);
      x.fillStyle = c[1]; x.fillRect(3, 20, 10, 3); x.fillRect(11, 4, 2, 16);
      x.fillStyle = c[2]; for (const [a, b, w] of [[5, 6, 5], [5, 9, 3], [5, 12, 6], [5, 15, 4]]) x.fillRect(a, b, w, 1);
      t.refresh();
    }
    sg.STONES.forEach((st, i) => { if (!sg.visible(i)) return; let p = sg.posOf(i); if (p && this.s.protectedAt?.(p[0], p[1], 18)) p = null; p = p || this.pick(st.reg, i); /* FC-FINAL-015C: a stone saved on a ramp or gate site moves (same save fields) */ if (p) this.add(i, p); });
    window.__stoneHas = sg.has;
    on('stone', () => this.list.forEach(c => c.img.setTexture(sg.has(c.i) ? 'stone-got' : 'stone-new')));
    on('customdone', ({ token, indep, quit }) => {
      if (!String(token).startsWith('stone:') || quit) return;
      const i = +token.slice(6); sg.decode(i, indep ? 'independent' : 'guided'); emit('stonelore', { i });
    });
  }
  pick(reg, i) {
    const s = this.s, sp = s.map.spawn;
    if (reg === 9) { const p = s.island?.spots.stone; if (p) sg.setPos(i, p); return p || null; }
    for (let k = 0; k < 600; k++) {
      const x = rnd(60, s.map.width - 60), y = rnd(60, s.map.height - 60);
      if (s.regionAtXY(x, y) !== reg || Math.hypot(x - sp[0], y - sp[1]) < SAFE || s.blocked(x, y, 14) || s.waterAt(x, y) || s.protectedAt?.(x, y, 18)) continue;
      if (s.survey?.list.some(c => Math.hypot(c.x - x, c.y - y) < 40)) continue; // keep clear of the survey flags
      const p = [Math.round(x), Math.round(y)]; sg.setPos(i, p); return p;
    }
    return null;
  }
  add(i, [x, y]) {
    const s = this.s, img = s.add.image(x, y, sg.has(i) ? 'stone-got' : 'stone-new').setOrigin(0.5, 1).setDepth(y);
    s.solid(x - 6, y - 4, x + 6, y);
    const c = { kind: 'stone', i, img, x, y: y - 8, range: 26, label: `界碑・${sg.STONES[i].name}` };
    this.list.push(c); s.targets.push(c);
  }
  open(c) {
    if (this.busy) return;
    if (sg.has(c.i)) return emit('stonelore', { i: c.i });
    emit('askcustom', { title: `界碑・${sg.STONES[c.i].name}`, questions: [sg.question(c.i)], token: `stone:${c.i}` });
  }
}
