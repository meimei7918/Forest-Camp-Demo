// V2 Phase 1 (DECISIONS D7, GDD/SRS v1.0 §1.1, §0.3): the advance expedition's first camp — temporary tents, supplies and two
// expedition members beside the campfire. They stand until the camp becomes a 前哨站 (core/settle.js stage 2): then the tents
// are struck and the members leave (gone at once, and not drawn after a reload).
// Art: the canvas-drawn tent already used by the regional outposts (world/outposts.js) and two canvas-drawn supply boxes —
// no image files. The members use Pixel Crawler Free 2.11 sheets already in assets/art/npc/pc/ (unmodified, 1:1): tavernB
// (not used by any other character) and peasant (瑪琳's sheet; she lives in the swamp and only appears much later). Transitional.
// Placement: open grass west of the campfire, checked clear of colliders, interaction targets, plots and the board–campfire path.
import { listen } from '../core/events.js';
import { camp0Active } from '../core/opening.js';
import { ensureTentTexture } from './outposts.js';

const TENTS = [[1526, 1214], [1562, 1222]];
const BOXES = [['prop-crate', 1586, 1214], ['prop-crate', 1597, 1219], ['prop-sack', 1584, 1224]];
const MEMBERS = [
  { id: 'pio1', sheet: 'peasant', x: 1604, y: 1236, flip: true, origin: [0.5, 48 / 64] },
  { id: 'pio2', sheet: 'tavernB', x: 1544, y: 1242, flip: false, origin: [0.5, 48 / 64] },
];

function textures(scene) {
  ensureTentTexture(scene);
  if (!scene.textures.exists('prop-crate')) {
    const t = scene.textures.createCanvas('prop-crate', 12, 11), x = t.getContext();
    x.fillStyle = '#4a3322'; x.fillRect(0, 1, 12, 10); x.fillStyle = '#a8794a'; x.fillRect(1, 2, 10, 8);
    x.fillStyle = '#7a5434'; x.fillRect(1, 5, 10, 1); x.fillRect(5, 2, 1, 8); x.fillStyle = '#c99a62'; x.fillRect(1, 2, 10, 1); t.refresh();
  }
  if (!scene.textures.exists('prop-sack')) {
    const t = scene.textures.createCanvas('prop-sack', 9, 9), x = t.getContext();
    x.fillStyle = '#5b4a33'; x.fillRect(1, 2, 7, 7); x.fillRect(0, 4, 9, 4); x.fillStyle = '#c8b48a'; x.fillRect(2, 3, 5, 5); x.fillRect(1, 5, 7, 2);
    x.fillStyle = '#8a7652'; x.fillRect(3, 1, 3, 2); t.refresh();
  }
}

export class Camp0 {
  constructor(scene) {
    this.s = scene; this.parts = []; this.boxes = []; this.targets = [];
    if (!camp0Active()) return;
    textures(scene);
    const box = r => { const rect = scene.solid(...r); scene.bucketBox(r); this.boxes.push([rect, r]); };
    for (const [x, y] of TENTS) { this.parts.push(scene.add.image(x, y, 'prop-tent').setOrigin(0.5, 1).setDepth(y)); box([x - 12, y - 6, x + 12, y]); }
    for (const [k, x, y] of BOXES) { this.parts.push(scene.add.image(x, y, k).setOrigin(0.5, 1).setDepth(y)); box([x - 5, y - 4, x + 5, y]); }
    for (const m of MEMBERS) {
      const key = `pc-${m.sheet}-idle`; if (!scene.textures.exists(key)) continue;
      const anim = `pio-${m.sheet}`;
      if (!scene.anims.exists(anim)) scene.anims.create({ key: anim, frames: scene.anims.generateFrameNumbers(key, { start: 0, end: scene.textures.get(key).frameTotal - 2 }), frameRate: 3, repeat: -1 });
      this.parts.push(scene.add.image(m.x, m.y + 0.5, 'shadow').setTint(0x1c2a1c).setAlpha(0.35).setScale(1.2, 1));
      this.parts.push(scene.add.sprite(m.x, m.y, key, 0).setOrigin(...m.origin).setDepth(m.y).setFlipX(m.flip).play(anim));
      box([m.x - 5, m.y - 3, m.x + 5, m.y + 2]);
      const t = { kind: 'npc', id: m.id, label: '和先遣隊員說話', x: m.x, y: m.y - 6, range: 26, o: { h: 30 } };
      scene.targets.push(t); this.targets.push(t);
    }
    listen('camp:settle', () => { if (!camp0Active()) this.retire(); });
  }
  retire() {
    const s = this.s;
    for (const p of this.parts) p.destroy();
    for (const [rect, r] of this.boxes) { rect.destroy(); s.unbucket(r); }
    for (const t of this.targets) { const i = s.targets.indexOf(t); if (i >= 0) s.targets.splice(i, 1); }
    this.parts = []; this.boxes = []; this.targets = [];
  }
}
