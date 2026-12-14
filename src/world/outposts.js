// 區域據點 (core/projects.js): a small tent and a signpost in a wild region. E opens the travel list; every morning one more chest
// appears nearby (see Chests.roll).
import { on, emit } from '../core/events.js';
import * as pj from '../core/projects.js';

// the small canvas-drawn tent (no image file); also used by the Stage-0 expedition camp (world/camp0.js, V2 Phase 1)
export function ensureTentTexture(scene) {
  if (!scene.textures.exists('prop-tent')) { const t = scene.textures.createCanvas('prop-tent', 30, 22), x = t.getContext(); x.fillStyle = '#2f2a26'; x.beginPath(); x.moveTo(15, 1); x.lineTo(29, 20); x.lineTo(1, 20); x.fill(); x.fillStyle = '#d9b57a'; x.beginPath(); x.moveTo(15, 3); x.lineTo(27, 19); x.lineTo(3, 19); x.fill(); x.fillStyle = '#c9423a'; x.fillRect(12, 8, 6, 11); t.refresh(); }
}

export class Outposts {
  constructor(scene) {
    this.s = scene; this.list = [];
    ensureTentTexture(scene);
    for (const [reg, p] of Object.entries(pj.outposts())) this.add(+reg, p);
    on('outpostbuild', ({ reg }) => this.build(reg));
  }
  add(reg, [x, y]) {
    const s = this.s, img = s.add.image(x, y, 'prop-tent').setOrigin(0.5, 1).setDepth(y);
    const box = [x - 12, y - 6, x + 12, y]; s.solid(...box); s.bucketBox(box);
    const c = { kind: 'outpost', reg, img, x, y: y + 6, range: 24, label: `${pj.OUTPOST_REGIONS[reg]}據點（E：傳送）` };
    this.list.push(c); s.targets.push(c);
  }
  build(reg) {
    const s = this.s;
    if (pj.hasOutpost(reg)) return emit('toast', { text: '這個區域已經有據點了。' });
    if (s.regionAtXY(s.hero.x, s.hero.y) !== reg) return emit('toast', { text: `要站在${pj.OUTPOST_REGIONS[reg]}裡才能蓋據點。` });
    const p = s.frontPoint(26);
    if (s.blocked(p.x, p.y, 16)) return emit('toast', { text: '這裡太擠了，換個空地。' });
    const pos = [Math.round(p.x), Math.round(p.y)];
    if (pj.buildOutpost(reg, pos)) { this.add(reg, pos); s.chests?.roll(); }
  }
  open() { emit('outposttravel', {}); }
}
