// V2 Sprint 6: the storage house (Master GDD BLD-007 / 倉庫「儲存屋使用玩家選址的近營地地塊」). The player picks the spot:
// placing mode shows the house where the hero stands (just above them); it is green on open camp ground and red when anything is
// in the way (trees, rocks, buildings, water, cliffs) or the spot is outside the camp area. Enter builds it there, Esc cancels.
// Materials are handed in beforehand (core/escrow.js key 'storagehouse') and paid only when the spot is confirmed.
// Art: Tiny Top-Down Village "Storage House" (assets/art/village/regional/storage.png), 1:1. Save: forest-camp.storage.house.
import { emit, on } from '../core/events.js';
import * as sg from '../core/storage.js';
import * as escrow from '../core/escrow.js';
import { clock } from '../core/clock.js';

export const NEAR = 560; // px from the camp spawn
const KEY = 'bld-r-storage';

export class StorageHouse {
  constructor(scene) {
    this.s = scene; this.img = null; this.ghost = null; this.placing = false;
    this.draw();
    on('storagehouse', () => this.draw());
    on('storage:place', () => this.begin());
    const kb = scene.input.keyboard;
    kb.on('keydown-ENTER', () => { if (this.placing) this.confirm(); });
    kb.on('keydown-ESC', () => { if (this.placing) this.cancel(); });
  }
  size() { const t = this.s.textures.get(KEY).getSourceImage(); return { w: t.width, h: t.height }; }
  // footprint (walls) of a house standing with its bottom edge at yb
  foot(x, yb) { const { w } = this.size(); return [x - w / 2 + 6, yb - 24, x + w / 2 - 6, yb - 2]; }
  draw() {
    const s = this.s, h = sg.house(); if (!h || this.img || !s.textures.exists(KEY)) return;
    this.img = s.add.image(h.x, h.yb, KEY).setOrigin(0.5, 1).setDepth(h.yb);
    const f = this.foot(h.x, h.yb); s.solid(...f); s.bucketBox?.(f);
    s.targets.push({ kind: 'tag', id: 'storagehouse', label: '進倉庫小屋（5 個大箱子）', x: h.x, y: h.yb + 8, range: 30 }); // E walks in (InteriorScene 'storage')
  }
  spot() { const hero = this.s.hero; return { x: Math.round(hero.x), yb: Math.round(hero.y - 18) }; }
  // why this spot cannot take the house ('' = fine)
  why(x, yb) {
    const s = this.s, sp = s.map.spawn, { w, h } = this.size();
    if (s.regionAtXY(x, yb) !== 4 || Math.hypot(x - sp[0], yb - sp[1]) > NEAR) return '要蓋在營地附近（營地區域內）。';
    for (let yy = yb - h * 0.55; yy <= yb + 6; yy += 6) for (let xx = x - w / 2; xx <= x + w / 2; xx += 6) {
      if (s.waterAt?.(xx, yy)) return '這裡有水。';
      if (s.onRoad?.(xx, yy, 3)) return '不要蓋在路上：路要留給大家走。';
      if (s.blocked(xx, yy, 1)) return '這裡有東西擋著（樹、石頭、建築或崖壁）。先清出一塊空地。';
    }
    return '';
  }
  begin() {
    if (this.placing || sg.house() || !this.s.textures.exists(KEY)) return;
    this.placing = true; emit('lock', { on: false });
    this.ghost = this.s.add.image(0, 0, KEY).setOrigin(0.5, 1).setAlpha(0.7).setDepth(99990);
    emit('toast', { text: '選一塊營地附近的空地：走到想蓋的位置（倉庫會出現在你頭上），綠色按 Enter 蓋下去，Esc 取消。' });
  }
  update() {
    if (!this.placing || !this.ghost) return;
    const { x, yb } = this.spot(), bad = this.why(x, yb);
    this.ghost.setPosition(x, yb).setTint(bad ? 0xff7070 : 0x90ff90); this.bad = bad;
  }
  confirm() {
    const { x, yb } = this.spot(), bad = this.why(x, yb);
    if (bad) return emit('toast', { text: bad });
    if (!escrow.pay('storagehouse', sg.HOUSE.cost)) return emit('toast', { text: '材料還不夠：先在大箱子的面板把材料交齊。' });
    sg.buildHouse(x, yb, clock.day); this.end();
    emit('toast', { text: '倉庫小屋蓋好了！裡面有 5 個大箱子，合計可以放 5,000 個。' });
  }
  cancel() { this.end(); emit('toast', { text: '先不蓋。材料還留在工地，不會不見。' }); }
  end() { this.placing = false; this.ghost?.destroy(); this.ghost = null; }
}
