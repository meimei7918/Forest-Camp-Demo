import { emit } from '../core/events.js';
import { tick } from '../core/clock.js';
import { rest } from './rest.js';
import { Lighting } from './lighting.js';
import { overlay, isNight } from '../core/weather.js';
import { st } from '../core/story.js';
import { addItem, drawShell, LOOK } from './furniture.js';
import { VI_SCALE } from './viart.js';
import { FreePlace, posOf, isStowed } from './freeplace.js';
import * as rm from '../core/remodel.js';
import { level as buildLevel } from '../ui/build.js'; // REV2 (furnish): the cabin interior grows with the home level
const rmTint = part => { const c = rm.CABIN.find(r => r[0] === rm.state().cabin[part]); return c && c[2] ? c[2] : 0; };

const W = 256, H = 184, FLOOR_Y = 32, SPEED = 64, EDGE = 168, OX = 32;
const ORIGIN = { x: 0.5, y: 26 / 32 };
const DOOR = { x: 128, y: 172 };
const FURN_DEPTH = 0;

// The cabin interior: one room with a bed, stove, table and a door back to camp.
export class CabinScene extends Phaser.Scene {
  constructor() { super('cabin'); }

  create() {
    this.locked = false;
    emit('indoors', { on: true });
    this.drawBedTexture();
    this.buildRoom();
    this.buildHero();
    this.targets = [
      { id: 'bed', label: '睡覺（睡到天亮並存檔）', x: 182, y: 74, range: 22 },
      { id: 'stove', label: '爐子', x: 62, y: 44, range: 20 },
      { id: 'table', label: '木桌（改建目錄）', x: 128, y: 76, range: 22 },
      { id: 'door', label: '出去', x: DOOR.x, y: DOOR.y, range: 16 },
    ];
    this.furn = {};
    // indoors: the stove, the candles and a lamp on the table light the room after dark; the window lets daylight in
    this.lighting = new Lighting(this, { strength: 0.85 });
    // flickering: stove, candles. Steady: the table lamp and the window.
    this.lighting.add({ x: 62, y: 38, r: 52, flicker: 0.12, warm: 0xff9a40 });
    this.lighting.add({ x: 128, y: 60, r: 44, flicker: 0.1, warm: 0xffc070 });
    this.lighting.add({ x: 128, y: 66, r: 58, warm: 0xffd090 });
    for (const [, wx] of LOOK.home.win) this.lighting.add({ x: wx, y: 24, r: 34, warm: 0xcfe6ff, on: () => !isNight() }); // REV2: the two Village windows
    for (const id of Object.keys(st.cabin)) if (st.cabin[id]) this.addFurn(id);
    this.building = 'home'; new FreePlace(this, 'home');
    this.hint = this.add.text(0, 0, 'E', { fontFamily: '"Noto Sans TC", sans-serif', fontSize: '6px', color: '#fff', backgroundColor: '#000b', padding: { x: 2, y: 1 } })
      .setOrigin(0.5, 1).setDepth(9999).setResolution(4).setVisible(false);
    this.onFurn = e => { if (!this.furn[e.detail.id]) this.addFurn(e.detail.id); };
    window.addEventListener('camp:cabinupdate', this.onFurn);
    this.keys = this.input.keyboard.addKeys({ up: 'W', down: 'S', left: 'A', right: 'D', up2: 'UP', down2: 'DOWN', left2: 'LEFT', right2: 'RIGHT', act: 'E', furn: 'Q' });
    const cam = this.cameras.main;
    cam.setBackgroundColor('#171c18').setZoom(1.9).centerOn(W / 2, H / 2);
    cam.fadeIn(250, 0, 0, 0);
    this.onLock = e => { this.locked = !!e.detail.on; };
    window.addEventListener('camp:lock', this.onLock);
    this.events.once('shutdown', () => { window.removeEventListener('camp:lock', this.onLock); window.removeEventListener('camp:cabinupdate', this.onFurn); });
  }

  drawBedTexture() {
    if (this.textures.exists('bed')) return;
    const t = this.textures.createCanvas('bed', 30, 36), c = t.getContext();
    c.fillStyle = '#5a3d27'; c.fillRect(0, 0, 30, 36);
    c.fillStyle = '#7a5736'; c.fillRect(1, 1, 28, 34);
    c.fillStyle = '#e9e1cf'; c.fillRect(3, 6, 24, 27);
    c.fillStyle = '#ffffff'; c.fillRect(5, 7, 20, 7);
    c.fillStyle = '#d6cfbd'; c.fillRect(5, 13, 20, 1);
    c.fillStyle = '#4f8a5a'; c.fillRect(3, 17, 24, 16);
    c.fillStyle = '#3f6e48'; c.fillRect(3, 17, 24, 2);
    c.fillStyle = '#5a3d27'; c.fillRect(0, 33, 30, 3);
    t.refresh();
    if (!this.textures.exists('window')) {
      const w = this.textures.createCanvas('window', 22, 18), x = w.getContext();
      x.fillStyle = '#5a3d27'; x.fillRect(0, 0, 22, 18);
      x.fillStyle = '#a7d3ea'; x.fillRect(2, 2, 18, 14);
      x.fillStyle = '#ffffff55'; x.fillRect(3, 3, 6, 4);
      x.fillStyle = '#5a3d27'; x.fillRect(10, 2, 2, 14); x.fillRect(2, 8, 18, 2);
      w.refresh();
    }
  }

  solid(x, y, w, h) {
    const r = this.add.rectangle(x + w / 2, y + h / 2, w, h).setVisible(false);
    this.physics.add.existing(r, true);
    this.walls.add(r);
    return r;
  }

  buildRoom() {
    this.physics.world.setBounds(0, 0, W, H);
    this.walls = this.physics.add.staticGroup();
    this.add.rectangle(0, 0, W, H, 0x2b1f16).setOrigin(0).setDepth(-3);
    // DEMO 2026-12-14 REV2: one art style — EPIC RPG World Village (interiors) V1.3: olive plaster wall with timber posts, plank floor,
    // furniture; 1:1 crops shown at VI_SCALE 0.5. The house-remodel tint still applies to wall and floor. Was: Pixel Crawler (2026-12-14).
    const shell = drawShell(this, LOOK.home, FLOOR_Y, EDGE, W), wt = rmTint('wall'), ft = rmTint('floor');
    if (wt) shell.walls.forEach(i => i.setTint(wt)); if (ft) shell.floors.forEach(i => i.setTint(ft));
    // bottom edge with a doorway
    this.add.rectangle(0, EDGE, W, 16, 0x3a2418).setOrigin(0).setDepth(-1);
    this.add.rectangle(0, EDGE, W, 2, 0x1e120c).setOrigin(0).setDepth(-1);
    this.add.rectangle(DOOR.x - 12, EDGE, 24, 16, 0x6b4428).setOrigin(0).setDepth(-1);
    this.add.rectangle(DOOR.x - 9, EDGE + 2, 18, 14, 0x1e120c).setOrigin(0).setDepth(-1);
    this.add.image(128, 92, 'vi-rug_green').setScale(VI_SCALE).setDepth(-1);
    // furniture (origin bottom-centre, depth = base line)
    const put = (key, x, yb, depth = yb) => this.add.image(x, yb, `vi-${key}`).setOrigin(0.5, 1).setScale(VI_SCALE).setDepth(depth);
    put('stove', 62, 46);
    put('bed', 182, 72);
    put('chest', 100, 44);
    put('table_round', 128, 88);
    put('chair_side', 112, 88); put('chair_side', 144, 88).setFlipX(true); put('chair_back', 128, 104);
    put('plant', 16, 162); put('plant_tall', 212, 48);
    // collision for the furniture bases and walls
    this.solid(0, 0, W, FLOOR_Y + 6);
    this.solid(0, EDGE, DOOR.x - 12, 16); this.solid(DOOR.x + 12, EDGE, W - DOOR.x - 12, 16);
    this.solid(51, 36, 23, 10); this.solid(170, 38, 24, 34); this.solid(92, 37, 16, 7);
    this.solid(119, 78, 18, 10); this.solid(108, 82, 8, 6); this.solid(140, 82, 8, 6); this.solid(123, 98, 10, 6);
    this.solid(10, 156, 12, 6); this.solid(208, 42, 8, 6);
    // REV2 (furnish): Home Lv1 / Lv2 add built-in Village furniture (not catalogue items), so each upgrade shows inside too
    const L = buildLevel('home');
    if (L >= 1) { put('nightstand', 158, 64); put('low_shelf', 36, 156); put('candles_gold', 100, 30, 45); this.add.image(60, 150, 'vi-rug_straw').setScale(VI_SCALE).setDepth(-0.9); this.solid(150, 54, 17, 10); this.solid(26, 148, 21, 8); }
    if (L >= 2) { put('wardrobe', 236, 92); put('armchair', 80, 132); put('globe', 98, 132); this.add.image(128, 60, 'vi-map').setOrigin(0.5, 0).setScale(VI_SCALE).setDepth(-1).setY(4); this.solid(226, 80, 20, 12); this.solid(74, 124, 12, 8); this.solid(93, 126, 9, 6); }
  }

  // furniture you unlock from the table's catalogue (costs coins or inspiration fragments; see ui/decor.js)
  addFurn(id) {
    if (this.furn[id]) return;
    const put = (key, x, yb, depth = yb) => this.add.image(x, yb, key).setOrigin(0.5, 1).setDepth(depth);
    const tex = (key, w, h, fn) => { if (this.textures.exists(key)) return; const t = this.textures.createCanvas(key, w, h), c = t.getContext(); fn(c); t.refresh(); };
    const R = (c, col, x, y, w, h) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    const F = this.furn;
    if (id === 'fireplace') {
      put('vi-fireplace_tall', 26, 46, 45).setScale(VI_SCALE); // REV2: the Village hearth with chimney (its fire is part of the art)
      this.solid(5, 36, 42, 10);
      this.lighting.add({ x: 26, y: 40, r: 60, flicker: 0.16, warm: 0xff8a30 });
      this.targets.push({ id: 'fireplace', label: '壁爐（烤火休息）', x: 26, y: 52, range: 20 });
    } else if (id === 'bookshelf') {
      put('vi-bookcase', 238, 48, 49).setScale(VI_SCALE);
      this.solid(227, 30, 22, 18);
      this.targets.push({ id: 'bookshelf', label: '書架（錯題本・練習紀錄）', x: 238, y: 54, range: 22 });
    } else if (id === 'rug2') {
      F.rug2 = this.add.image(214, 108, 'vi-rug_blue').setScale(VI_SCALE).setDepth(-0.9); // REV2: Village blue rug
    } else if (id === 'kitchen') {
      put('vi-sack_shelf', 20, 112, 113).setScale(VI_SCALE); put('vi-stove_small', 44, 112, 113).setScale(VI_SCALE); // REV2: shelf + small stove
      this.solid(12, 102, 44, 10);
      this.lighting.add({ x: 44, y: 100, r: 30, warm: 0xffe8b0 });
      this.targets.push({ id: 'kitchen', label: '廚房（烤魚）', x: 36, y: 118, range: 22 });
    } else if (id === 'bath') {
      tex('fz-bath', 42, 28, c => {
        R(c, '#5a6a78', 0, 3, 42, 25); R(c, '#e8eef2', 1, 4, 40, 22); R(c, '#9ec8e0', 4, 7, 34, 15); R(c, '#bfe0f0', 6, 9, 14, 3);
        R(c, '#c0c8d0', 36, 0, 3, 6); R(c, '#c0c8d0', 33, 0, 6, 2); R(c, '#5a6a78', 0, 25, 4, 3); R(c, '#5a6a78', 38, 25, 4, 3);
      });
      put('fz-bath', 224, 152, 153);
      this.solid(203, 140, 42, 12);
      this.targets.push({ id: 'bath', label: '浴缸（泡澡休息）', x: 224, y: 158, range: 22 });
    }
    else { if (isStowed('home', id)) return; const h = addItem(this, id, posOf('home', id)); if (!h) return; F[id] = h; return; }
    F[id] = true;
  }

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
    if (it.id === 'door') return this.leave();
    if (it.id === 'bed') return rest(this, 'sleep', () => emit('savegame', {}));
    if (it.id === 'stove') return emit('toast', { text: '小爐子。想煮東西的話，到改建目錄解鎖廚房。' });
    if (it.id === 'table') return emit('catalog', {});
    if (it.id === 'bookshelf' || it.id === 'labdesk') return emit('bookshelf', {});
    if (it.id === 'kitchen') return emit('kitchen', {});
    if (it.id === 'cabinet') return emit('cabinet', { building: 'home', uid: it.uid ?? 0 });
    const say = { sofa: '軟軟的沙發。坐了一會兒，腦袋清楚了點。', globe: ['花野、岩地、雪山……山下的城鎮在哪裡呢？', '地球儀轉啊轉，停在你住的這片森林。'], aquarium: '小魚慢悠悠地游。', piano: '叮、叮、咚。彈得不太好，但很開心。' }[it.id];
    if (say) return emit('toast', { text: Array.isArray(say) ? say[Math.floor(Math.random() * say.length)] : say });
    if (it.id === 'fireplace' || it.id === 'bath') return rest(this, 'nap', () => emit('savegame', {}));
  }

  leave() {
    this.locked = true;
    const cam = this.cameras.main;
    cam.fadeOut(250, 0, 0, 0);
    cam.once('camerafadeoutcomplete', () => {
      const camp = this.scene.get('camp');
      const door = camp.targets.find(t => t.id === 'house');
      if (door) { camp.hero.setPosition(door.x, door.y + 10); camp.facing = 'down'; }
      emit('indoors', { on: false });
      camp.scene.setVisible(true);
      this.scene.stop();
      this.scene.resume('camp');
      camp.cameras.main.fadeIn(250, 0, 0, 0);
    });
  }
}
