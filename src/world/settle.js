// What the camp looks like at each 開拓階段 (core/settle.js): tents, lantern posts and a banner at 前哨站, a market stall and a bigger banner at 小村.
import { on } from '../core/events.js';
import { stage, NAMES } from '../core/settle.js';

function tex(scene, key, w, h, paint) {
  if (scene.textures.exists(key)) return;
  const t = scene.textures.createCanvas(key, w, h), x = t.getContext();
  paint(x); t.refresh();
}
const poly = (x, pts, c) => { x.fillStyle = c; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fill(); };
function makeTextures(scene) {
  tex(scene, 'prop-tent', 30, 22, x => {
    poly(x, [[15, 1], [29, 20], [1, 20]], '#2f2a26'); poly(x, [[15, 3], [27, 19], [3, 19]], '#d9b57a');
    poly(x, [[15, 3], [20, 19], [10, 19]], '#c9423a'); poly(x, [[15, 10], [19, 19], [11, 19]], '#3a2a1a');
    x.fillStyle = '#2f2a26'; x.fillRect(14, 0, 2, 3); x.fillStyle = '#e6be46'; x.fillRect(16, 0, 4, 2);
  });
  tex(scene, 'prop-banner', 16, 40, x => {
    x.fillStyle = '#5a3c20'; x.fillRect(2, 2, 2, 38); x.fillStyle = '#e6be46'; x.fillRect(1, 0, 4, 3);
    x.fillStyle = '#2f2a26'; x.fillRect(4, 4, 11, 12); x.fillStyle = '#3f9a55'; x.fillRect(4, 5, 10, 10);
    x.fillStyle = '#f4ecd6'; x.fillRect(7, 8, 4, 1); x.fillRect(8, 8, 2, 5); x.fillStyle = '#e6be46'; x.fillRect(4, 14, 10, 1);
  });
  tex(scene, 'prop-banner2', 22, 54, x => {
    x.fillStyle = '#5a3c20'; x.fillRect(2, 2, 3, 52); x.fillStyle = '#e6be46'; x.fillRect(1, 0, 5, 3);
    x.fillStyle = '#2f2a26'; x.fillRect(5, 4, 16, 20); x.fillStyle = '#3a7ac4'; x.fillRect(5, 5, 15, 18);
    x.fillStyle = '#f4ecd6'; x.fillRect(9, 9, 7, 1); x.fillRect(12, 9, 1, 8); x.fillRect(9, 17, 7, 1);
    x.fillStyle = '#e6be46'; x.fillRect(5, 22, 15, 1); poly(x, [[5, 24], [20, 24], [12, 29]], '#e6be46');
  });
  tex(scene, 'prop-lantern', 10, 26, x => {
    x.fillStyle = '#5a3c20'; x.fillRect(4, 6, 2, 20); x.fillRect(2, 24, 6, 2);
    x.fillStyle = '#2f2a26'; x.fillRect(1, 0, 8, 8); x.fillStyle = '#ffd070'; x.fillRect(2, 1, 6, 6); x.fillStyle = '#fff3c0'; x.fillRect(4, 2, 2, 3);
  });
  tex(scene, 'prop-stall', 36, 28, x => {
    x.fillStyle = '#2f2a26'; x.fillRect(2, 8, 2, 20); x.fillRect(32, 8, 2, 20);
    for (let i = 0; i < 6; i++) { x.fillStyle = i % 2 ? '#f4ecd6' : '#c9423a'; x.fillRect(i * 6, 0, 6, 9); }
    x.fillStyle = '#2f2a26'; x.fillRect(0, 9, 36, 1);
    x.fillStyle = '#8a5a30'; x.fillRect(3, 18, 30, 4); x.fillStyle = '#5a3c20'; x.fillRect(3, 22, 30, 6);
    x.fillStyle = '#e0443e'; x.fillRect(8, 15, 4, 3); x.fillStyle = '#f0c030'; x.fillRect(15, 15, 4, 3); x.fillStyle = '#7fb36a'; x.fillRect(23, 15, 4, 3);
  });
}

export class Settle {
  constructor(scene) {
    this.s = scene; this.built = {}; this.sign = null;
    makeTextures(scene);
    this.apply(stage());
    on('settle', ({ stage: k }) => this.apply(k));
  }
  put(key, dx, dy, solid) {
    const s = this.s, sp = s.map.spawn, p = s.freeSpot(sp[0] + dx, sp[1] + dy, 14);
    const img = s.add.image(p.x, p.y, key).setOrigin(0.5, 1).setDepth(p.y);
    if (solid) s.solid(p.x - solid[0], p.y - solid[1], p.x + solid[0], p.y);
    return img;
  }
  apply(k) {
    const s = this.s;
    for (let n = 2; n <= k; n++) {
      if (this.built[n]) continue; this.built[n] = true;
      if (n === 2) {
        this.put('prop-tent', -84, -30, [11, 6]); this.put('prop-lantern', -34, 54); this.put('prop-lantern', 44, 54);
        this.banner = this.put('prop-banner', 0, -78, [3, 2]);
      }
      if (n === 3) {
        this.put('prop-tent', 96, -22, [11, 6]); this.put('prop-stall', 122, 20, [15, 4]); this.put('prop-lantern', 78, 30); this.put('prop-lantern', -78, 20); this.put('prop-lantern', 8, 86);
        this.banner?.setTexture('prop-banner2');
      }
    }
    if (k >= 2) {
      const sp = s.map.spawn;
      this.sign?.destroy();
      this.sign = s.add.text(sp[0], sp[1] - 74, NAMES[k], { fontFamily: '"Noto Sans TC", sans-serif', fontSize: '7px', color: '#3a2a14', backgroundColor: '#f4ecd6', padding: { x: 3, y: 2 } }).setOrigin(0.5, 0).setDepth(sp[1] - 74);
    }
  }
}
