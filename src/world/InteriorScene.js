import { emit } from '../core/events.js';
import { tick } from '../core/clock.js';
import { Lighting } from './lighting.js';
import { overlay, isNight } from '../core/weather.js';
import { ROOMS, CATALOG, owned, ownedList } from '../core/decorcat.js';
import { level } from '../ui/build.js';
import { BASE, LOOK, ITEMS, addItem, drawShell } from './furniture.js';
import { VI_SCALE } from './viart.js';
import { FreePlace, posOf, isStowed } from './freeplace.js';
import * as sg from '../core/storage.js';

const W = 256, H = 184, FLOOR_Y = 32, SPEED = 64, EDGE = 168;
const ORIGIN = { x: 0.5, y: 26 / 32 };
const DOOR = { x: 128, y: 172 };

// The inside of the institute, workshop, guild, farmhouse and orchard cottage. Everything you buy for a room shows up here,
// and the catalogue gets longer each time the building is upgraded.
export class InteriorScene extends Phaser.Scene {
  constructor() { super('interior'); }

  init(data) { this.building = data.building; }

  create() {
    const b = this.building, look = LOOK[b] || LOOK.home;
    this.locked = false; this.targets = []; this.furn = {};
    emit('indoors', { on: true, name: ROOMS[b] });
    this.physics.world.setBounds(0, 0, W, H);
    this.walls = this.physics.add.staticGroup();
    this.add.rectangle(0, 0, W, H, 0x2b1f16).setOrigin(0).setDepth(-3);
    drawShell(this, look, FLOOR_Y, EDGE, W); // REV2: Village (interiors) wall, floor, posts and windows per building (furniture.js LOOK)
    this.add.rectangle(0, EDGE, W, 16, 0x3b2a1c).setOrigin(0).setDepth(-1);
    this.add.rectangle(DOOR.x - 12, EDGE, 24, 16, 0x6b4a2c).setOrigin(0).setDepth(-1);
    this.add.rectangle(DOOR.x - 8, EDGE + 2, 16, 14, 0x2b1f16).setOrigin(0).setDepth(-1);
    this.solid(0, 0, W, FLOOR_Y + 6);
    this.solid(0, EDGE, DOOR.x - 12, 16); this.solid(DOOR.x + 12, EDGE, W - DOOR.x - 12, 16);
    this.targets.push({ id: 'door', label: '出去', x: DOOR.x, y: DOOR.y, range: 16 });
    this.lighting = new Lighting(this, { strength: 0.85 });
    this.lighting.add({ x: 128, y: 70, r: 80, warm: 0xffd090 });
    for (const [, wx] of look.win || []) this.lighting.add({ x: wx, y: 24, r: 34, warm: 0xcfe6ff, on: () => !isNight() });
    for (const id of BASE[b] || []) addItem(this, id);
    if (b === 'institute') this.lessonShelves();
    if (b === 'storage') this.storeChests();
    for (const e of CATALOG[b] || []) if (owned(b, e.id)) this.place(e.id);
    new FreePlace(this, b);
    this.hint = this.add.text(0, 0, 'E', { fontFamily: '"Noto Sans TC", sans-serif', fontSize: '6px', color: '#fff', backgroundColor: '#000b', padding: { x: 2, y: 1 } })
      .setOrigin(0.5, 1).setDepth(9999).setResolution(4).setVisible(false);
    this.title = this.add.text(128, 20, ROOMS[b], { fontFamily: '"Noto Sans TC", sans-serif', fontSize: '7px', color: '#fff', stroke: '#2b1f16', strokeThickness: 2 }).setOrigin(0.5).setDepth(9998).setResolution(4);
    this.tweens.add({ targets: this.title, alpha: 0, delay: 2200, duration: 800 });
    this.buildHero();
    this.keys = this.input.keyboard.addKeys({ up: 'W', down: 'S', left: 'A', right: 'D', up2: 'UP', down2: 'DOWN', left2: 'LEFT', right2: 'RIGHT', act: 'E', furn: 'Q' });
    const cam = this.cameras.main;
    cam.setBackgroundColor('#171c18').setZoom(1.9).centerOn(W / 2, H / 2);
    cam.fadeIn(250, 0, 0, 0);
    this.onLock = e => { this.locked = !!e.detail.on; };
    this.onFurn = e => { if (e.detail.building === b && !this.furn[e.detail.id]) this.place(e.detail.id); };
    window.addEventListener('camp:lock', this.onLock); window.addEventListener('camp:decorupdate', this.onFurn);
    this.events.once('shutdown', () => { window.removeEventListener('camp:lock', this.onLock); window.removeEventListener('camp:decorupdate', this.onFurn); });
  }

  // one clickable shelf per pair of lectures (up to four along the back wall); they all open the same 課堂書櫃
  lessonShelves() {
    const n = window.__lessonCount || 0, spots = [40, 216, 76, 150];
    if (n > 2) addItem(this, 'b_shelf', [76, 50]);
    if (n > 4) addItem(this, 'b_shelf2', [150, 50]);
    spots.slice(0, Math.max(2, Math.min(4, 2 + Math.ceil(Math.max(0, n - 2) / 2)))).forEach(x => this.targets.push({ id: 'lessons', label: `課堂書櫃（${n} 份講義）`, x: x + 17, y: 62, range: 24 }));
  }

  makeWindow() {
    const w = this.textures.createCanvas('window', 22, 18), x = w.getContext();
    x.fillStyle = '#5a3d27'; x.fillRect(0, 0, 22, 18); x.fillStyle = '#a7d3ea'; x.fillRect(2, 2, 18, 14);
    x.fillStyle = '#ffffff55'; x.fillRect(3, 3, 6, 4); x.fillStyle = '#5a3d27'; x.fillRect(10, 2, 2, 14); x.fillRect(2, 8, 18, 2); w.refresh();
  }

  solid(x, y, w, h) {
    const r = this.add.rectangle(x + w / 2, y + h / 2, w, h).setVisible(false);
    this.physics.add.existing(r, true); this.walls.add(r);
    return r;
  }

  place(id) { if (this.furn[id] || !ITEMS[id] || isStowed(this.building, id)) return; const h = addItem(this, id, posOf(this.building, id)); if (h) this.furn[id] = h; }

  buildHero() {
    this.hero = this.physics.add.sprite(DOOR.x, 158, 'idle', 0).setOrigin(ORIGIN.x, ORIGIN.y);
    this.hero.body.setSize(10, 6).setOffset(11, 22);
    this.hero.setCollideWorldBounds(true);
    this.physics.add.collider(this.hero, this.walls);
    this.facing = 'up';
    this.shadow = this.add.image(this.hero.x, this.hero.y, 'shadow').setTint(0x1c2a1c).setAlpha(0.35).setScale(1.2, 1);
    this.play('idle-up');
  }

  play(key) {
    const [kind, dir] = key.split('-');
    this.hero.setFlipX(dir === 'left');
    const real = dir === 'left' ? `${kind}-right` : key;
    if (this.hero.anims.currentAnim?.key !== real) this.hero.anims.play(real);
  }

  update(t, dt) {
    if (!this.locked) tick(dt);
    const k = this.keys;
    let vx = 0, vy = 0;
    if (!this.locked) {
      vx = (k.right.isDown || k.right2.isDown) - (k.left.isDown || k.left2.isDown);
      vy = (k.down.isDown || k.down2.isDown) - (k.up.isDown || k.up2.isDown);
    }
    if (vx || vy) {
      this.facing = Math.abs(vx) >= Math.abs(vy) && vx ? (vx > 0 ? 'right' : 'left') : (vy > 0 ? 'down' : 'up');
      const n = Math.hypot(vx, vy);
      this.hero.setVelocity((vx / n) * SPEED, (vy / n) * SPEED);
      this.play(`walk-${this.facing}`);
    } else { this.hero.setVelocity(0, 0); this.play(`idle-${this.facing}`); }
    this.hero.setDepth(this.hero.y);
    this.shadow.setPosition(this.hero.x, this.hero.y + 0.5).setDepth(this.hero.y - 0.5);
    this.lighting.update(t, overlay());
    let best = null, bd = Infinity;
    for (const it of this.targets) { const d = Math.hypot(it.x - this.hero.x, it.y - this.hero.y); if (d < it.range && d < bd) { best = it; bd = d; } }
    this.near = this.locked || this.fp.carry ? null : best;
    if (this.fp.carry) { this.fp.update(); if (Phaser.Input.Keyboard.JustDown(k.act)) this.fp.confirm(); }
    else if (!this.locked && Phaser.Input.Keyboard.JustDown(k.furn)) this.fp.open();
    this.hint.setVisible(!!this.near);
    if (this.near) this.hint.setText(`E ${this.near.label}`).setPosition(this.near.x, this.near.y - 30);
    if (this.near && Phaser.Input.Keyboard.JustDown(k.act)) this.use(this.near);
  }

  use(it) {
    const b = this.building, id = it.id;
    if (id === 'door') return this.leave();
    if (id === 'lessons') return emit('lessons', {});
    if (id === 'plan') return emit('catalog', { building: b });
    if (id === 'desk') return emit('interact', { id: 'institute' });
    if (id === 'bench') return emit('interact', { id: 'workbench' });
    if (id === 'drill') return emit('wrongdrill', {});
    if (id === 'quests') return emit('interact', { id: 'board' });
    if (id === 'kitchen') return emit('kitchen', {});
    if (id === 'cabinet') return emit('cabinet', { building: b, uid: it.uid ?? 0 });
    if (id === 'store') return emit('interact', { id: 'storagehouse' }); // the shared warehouse panel
    const say = {
      i_model: '小石頭堆成的山和河。艾莉絲說，這就是「資料」變成「地圖」的第一步。', i_scope: '遠方的雪山看起來好小。', w_forge: '爐火很旺。以後的金屬工具會從這裡開始。',
      g_table: '地圖上插著小旗，每一面都是你去過的地方。', f_seeds: `農地 Lv${level('farm')}：每天早上自動收成，不用照顧。`, f_hive: '嗡嗡嗡。蜜蜂很忙，不用管牠們。', o_hearth: '烤蘋果的香味。暖暖的。',
    }[id];
    if (say) emit('toast', { text: say });
  }

  // V2 Sprint 6.1: the storage house's five large chests (1,000 each, one shared total of 5,000). They fill in order, so each
  // label shows its share of the total; an old save above 5,000 shows the extra on the last chest (kept, never cut).
  storeChests() {
    this.store = [0, 1, 2, 3, 4].map(i => {
      const x = 48 + i * 40, yb = 98;
      this.add.image(x, yb, 'vi-chest_big').setOrigin(0.5, 1).setScale(VI_SCALE).setDepth(yb); // REV2: Village chest (was chest-big)
      this.solid(x - 11, yb - 10, 22, 10);
      const t = { id: 'store', n: i, label: '', x, y: yb + 6, range: 18 }; this.targets.push(t); return t;
    });
    const fill = () => { const tot = sg.total(); this.store.forEach((t, i) => { const n = i < 4 ? Math.min(sg.CHEST_CAP, Math.max(0, tot - i * sg.CHEST_CAP)) : Math.max(0, tot - 4 * sg.CHEST_CAP); t.label = `大箱子 ${i + 1}：${n.toLocaleString()} / ${sg.CHEST_CAP.toLocaleString()}（合計 ${tot.toLocaleString()} / ${sg.capacity().toLocaleString()}）`; }); };
    fill(); const on = () => fill(); window.addEventListener('camp:storage', on);
    this.events.once('shutdown', () => window.removeEventListener('camp:storage', on));
  }

  leave() {
    this.locked = true;
    const cam = this.cameras.main;
    cam.fadeOut(250, 0, 0, 0);
    cam.once('camerafadeoutcomplete', () => {
      const camp = this.scene.get('camp');
      camp.exitInterior(this.building);
      emit('indoors', { on: false });
      camp.scene.setVisible(true);
      this.scene.stop();
      this.scene.resume('camp');
      camp.cameras.main.fadeIn(250, 0, 0, 0);
    });
  }
}
