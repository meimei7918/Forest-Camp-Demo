// FC-FINAL-016: what the East Valley Lake story and the 繪石族 discoveries put into the world.
// - the fisherman's shack (abandoned house art until restored, then the fisherman's hut; Tiny Top-Down Village, 1:1);
// - 阿川, who lives by it once it is restored;
// - the dock end, where the broken crossing is built (gate 'pier', see CampScene.openGate);
// - E targets on the carved landmarks (core/lore.js);
// - the first time the player stands on the dock, the island and the broken crossing are noticed (persistent).
import { emit, listen } from '../core/events.js';
import * as lake from '../core/lake.js';
import { LORE, has as loreHas } from '../core/lore.js';
import { isOpen } from '../core/world.js';
import { REGIONAL } from './people.js';

export class LakeWorld {
  constructor(scene) {
    this.scene = scene; const L = scene.map.lake, pg = scene.map.gates?.pier;
    this.ok = !!(L?.hut && pg); if (!this.ok) return;
    this.L = L; this.pg = pg; this.t = 0;
    const h = L.hut;
    this.hutTarget = { kind: 'tag', id: 'lake:hut', label: '', x: h.x, y: h.yb + 6, range: 24 };
    scene.targets.push(this.hutTarget);
    const r = [h.x - h.w / 2 + 6, h.yb - 12, h.x + h.w / 2 - 6, h.yb]; scene.solid(...r); scene.bucketBox(r); // the walls; the front stays open
    this.pierTarget = { kind: 'tag', id: 'lake:pier', label: '', x: pg.deck.x + 4, y: pg.deck.y + 13, range: 24 }; // on the last planks, where the closed crossing stops the player
    scene.targets.push(this.pierTarget);
    for (const l of LORE) scene.targets.push({ kind: 'tag', id: `lore:${l.id}`, label: '', lore: l.id, x: l.x, y: l.y + 8, range: 22 });
    this.draw();
    listen('camp:lake', () => this.draw());
    listen('camp:gate', () => this.draw());
    listen('camp:lore', () => this.labels());
  }

  draw() {
    const s = this.scene, h = this.L.hut, key = lake.st.hut ? 'bld-r-fisher' : 'bld-r-abandoned';
    if (this.hutKey !== key) {
      const fresh = !!this.hutImg; this.hutImg?.destroy(); this.hutKey = key;
      this.hutImg = s.add.image(h.x, h.yb, key).setOrigin(0.5, 1).setDepth(h.yb);
      if (fresh) { this.hutImg.setAlpha(0); s.tweens.add({ targets: this.hutImg, alpha: 1, duration: 900 }); s.chips(h.x, h.yb - 20, [0xb98a50, 0x8a5a2e], 16); }
    }
    if (lake.st.fisher && !this.fisher && s.people) {
      const def = REGIONAL.find(d => d.id === 'fisher');
      this.fisher = s.people.settle(def, this.L.fisher[0], this.L.fisher[1], { x: h.x + 4, y: h.yb + 8 });
    }
    this.labels();
  }
  labels() {
    this.hutTarget.label = lake.st.hut ? '阿川的漁夫小屋' : '廢棄的漁寮';
    this.pierTarget.label = isOpen('pier') ? '湖心棧橋' : '斷掉的棧橋';
    for (const t of this.scene.targets) if (t.lore) t.label = loreHas(t.lore) ? '再看一次刻字' : '看看上面刻了什麼';
  }

  // cheap check, a few times a second: standing on the dock for the first time
  update() {
    if (!this.ok || lake.st.seen || ++this.t % 15) return;
    const p = this.scene.hero, d = this.pg.deck;
    if (p.x > d.x - 90 && p.x < d.x && p.y > d.y - 4 && p.y < d.y + d.h + 4 && lake.markSeen())
      emit('toast', { text: '湖中間的島上有一個洞口，旁邊立著一根石柱。棧橋只蓋到一半，剩下幾根斷掉的木樁。岸邊那間廢棄的漁寮，也許有人知道島上的事。' });
  }
}
