// 阿禾, the travelling merchant. Shows up at the camp from 08:00 to 18:00.
import { clock } from '../core/clock.js';
import { isOpen } from '../core/world.js';
import { reachable } from '../core/regions.js';
import { emit } from '../core/events.js';

const ORCHARD = 8; // her orchard house (pois.hao) stands in 果樹林, which asks for 開拓等級 3 and 伐木許可 (core/regions.js)

const ORIGIN_Y = 26 / 32;

export class Merchant {
  constructor(scene) {
    this.scene = scene;
    const p = this.stand();
    scene.anims.create({ key: 'npc-idle-down', frames: scene.anims.generateFrameNumbers('npc-idle', { start: 0, end: 3 }), frameRate: 3, repeat: -1 });
    this.shadow = scene.add.image(p.x, p.y + 0.5, 'shadow').setTint(0x1c2a1c).setAlpha(0.35).setScale(1.2, 1);
    this.spr = scene.add.sprite(p.x, p.y, 'npc-idle', 0).setOrigin(0.5, ORIGIN_Y).setDepth(p.y);
    this.spr.play('npc-idle-down');
    this.target = { kind: 'npc', id: 'hao', label: '和阿禾說話', x: p.x, y: p.y - 6, range: 26, o: { h: 30 } };
    scene.targets.push(this.target);
    this.rect = scene.solid(p.x - 5, p.y - 3, p.x + 5, p.y + 2);
  }
  // she sets up a stall by the camp until the bridge is built, then moves into the orchard house on the far bank.
  // FC-FINAL-017: ...but only once the player may also enter 果樹林. The bridge asks for no level, so before this a player
  // could build it at 開拓等級 1-2 and find her shop locked away behind the orchard's level/permit gate (FC-016 audit).
  wantsOrchard() { return isOpen('bridge') && reachable(ORCHARD); }
  stand() {
    this.atOrchard = this.wantsOrchard();
    const [x, y] = this.atOrchard ? this.scene.map.pois.hao : [this.scene.map.pois.spawn[0] - 70, this.scene.map.pois.spawn[1] + 14];
    return this.scene.freeSpot(x, y, 12);
  }
  moveIn() {
    const p = this.stand(), s = this.scene;
    this.spr.setPosition(p.x, p.y).setDepth(p.y); this.shadow.setPosition(p.x, p.y + 0.5);
    this.target.x = p.x; this.target.y = p.y - 6;
    s.walls.remove(this.rect, true, true); this.rect = s.solid(p.x - 5, p.y - 3, p.x + 5, p.y + 2);
  }
  // called every frame; re-checks the orchard condition twice a second and moves her when it changes (level-up, permit)
  follow(t) {
    if (t < (this.checkAt || 0)) return; this.checkAt = t + 500;
    if (this.wantsOrchard() === this.atOrchard) return;
    this.moveIn();
    if (this.atOrchard) emit('toast', { text: '阿禾把攤子搬進果樹林的小屋了（橋的東南邊）。' });
  }
  get present() { const h = clock.minutes / 60; return h >= 8 && h < 18; }
  update(t = 0) {
    this.follow(t);
    const on = this.present;
    this.spr.setVisible(on); this.shadow.setVisible(on); this.target.gone = !on;
    if (!on) return;
    const h = this.scene.hero;
    this.spr.setFlipX(h.x < this.spr.x && Math.abs(h.x - this.spr.x) > 6);
  }
}
