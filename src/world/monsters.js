// 知識怪物: slimes, mushrooms, rock-backs, ghosts and snails that wander the wild regions. They are never dangerous:
// when one catches you, a short challenge appears (questions you got wrong before come first). Answer it and the monster
// is beaten and drops something; run away or close the panel and it just backs off for a while. Nothing is ever lost:
// no HP, no stamina, no coin fine (later design decisions; FAUNA-055 superseded).
// Art: Pixel Adventure 2 enemies by Pixel Frog (CC0 1.0; shipped here as monster.zip). They stay out of the camp itself.
// DEMO REV2 (2026-12-14): colour forms, pixel-exact size steps, 1/2/3 questions by size, more monsters at night, nightly respawn.
import { loot as ledgerLoot } from '../learn/ledger.js';
import { emit, listen } from '../core/events.js';
import * as inv from '../core/inventory.js';
import { clock, ROLL } from '../core/clock.js';
import { weather, isNight, regionWeather } from '../core/weather.js';
import { monstersOn } from '../core/opts.js';

const rnd = (a, b) => a + Math.random() * (b - a);
// FC-FINAL-017: every monster fills a stable slot "type:region:i" and the beaten slots are saved, so a page reload never brings
// beaten monsters (and their drops) straight back (FC-016 audit: monster reload exploit).
// DEMO REV2 (FAUNA-053, G2 §4 「夜間怪物較多，每夜更新」): the respawn is now NIGHTLY. A respawn cycle starts at dusk (19:30, the
// moment isNight() turns on) and runs until the next dusk; beaten slots stay beaten for the rest of that cycle, across reloads.
// Save key unchanged: forest-camp.mobs = { v: 2, cycle, day, ids }. An old { day, ids } save is read as cycle day-1 (beaten in
// that day's daylight), so it is honoured until that evening's dusk and then refilled; nothing reappears early.
const KEY = 'forest-camp.mobs';
export const DUSK = 1170; // 19:30, = isNight() start
// the cycle a moment belongs to: from 07:00 to 19:30 of game day d it is still last night's cycle (d-1); from 19:30 to the next
// 07:00 (clock.day stays d until 07:00) it is cycle d
export const cycleAt = (day = clock.day, minutes = clock.minutes) => (minutes >= DUSK || minutes < ROLL ? day : day - 1);
let beat = { v: 2, cycle: cycleAt(), day: clock.day, ids: [] };
try {
  const v = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (v && Array.isArray(v.ids)) beat = { v: 2, cycle: Number.isFinite(v.cycle) ? v.cycle : (v.day | 0) - 1, day: v.day | 0, ids: v.ids };
} catch (e) { /* first run */ }
const saveBeat = () => { try { localStorage.setItem(KEY, JSON.stringify(beat)); } catch (e) { /* private mode */ } };
const current = () => { const c = cycleAt(); if (beat.cycle !== c) { beat = { v: 2, cycle: c, day: clock.day, ids: [] }; saveBeat(); } return beat; };
// reproducible per slot and cycle: a reload in the same cycle puts the same monster (place, size, colour) in the same slot
const hash = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const seeded = str => { let a = hash(str); return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const SAFE = 300; // no monsters this close to the camp spawn
const NEAR_HERO = 220; // a dusk respawn never pops a monster in right next to the player
// the further from camp, the more of them (per-region multiplier) and the bigger they get; bigger ones pay more and ask more questions
const DENS = { 4: 1, 0: 1.3, 7: 1.6, 8: 1.8, 5: 1.8, 1: 2.2, 6: 2.2, 3: 2.6, 2: 3 };
// DEMO REV2 sizes: display scale 0.4 / 0.8 / 1.2 = 1 : 2 : 3. At the camera zoom of 2.5 that is exactly 1, 2 and 3 canvas
// pixels per sprite pixel, so all three sizes stay crisp pixel art (was 0.55 / 0.8 / 1.15).
export const SIZE_NAME = ['', '小', '中', '大'], SIZE_SCALE = [0, 0.4, 0.8, 1.2];
// BALANCE-TEST (DEMO REV2, not final): questions per encounter, coin and loot multipliers by size.
// GDD AI-AND-WEBGIS: 怪物普通1、高階2–3 (測試). Was always 1 question, coin x1/1.7/3, loot x1/1.5/2.2.
export const SIZE_QS = [0, 1, 2, 3];
export const SIZE_COIN = [0, 1, 2.2, 3.6], SIZE_LOOT = [0, 1, 1.6, 2.4];
// BALANCE-TEST: extra night-only monsters (+50 % of each region's slots), and the coin bonus of the rarest colour form
export const NIGHT_EXTRA = 0.5, RARE_COIN = 1.2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const countOf = (reg, n) => Math.ceil(n * (DENS[reg] || 1));
const WAKE = 420; // only the ones this near the hero are simulated
// DEMO REV2 colour forms. Pixel Adventure 2 is CC0 1.0 (licence verdict: tools/reports/DEMO-2026-12-14/REV2/monsters/MONSTERS.md),
// so modification is allowed; still, the PNG files stay untouched: the colour is applied at run time (WebGL ColorMatrix hue
// rotation, or a multiply tint for the grey rock and as the Canvas-renderer fallback). w = relative chance; the first form is
// the original art; the rare form pays RARE_COIN.
export const VARIANTS = {
  slime: [{ id: 'green', name: '綠', w: 6 }, { id: 'blue', name: '藍', w: 3, hue: 95, tint: 0x9cc8ff }, { id: 'violet', name: '紫', w: 1, hue: 165, tint: 0xd0a0ff, rare: true }],
  mush: [{ id: 'red', name: '紅', w: 6 }, { id: 'orange', name: '橙', w: 3, hue: 40, tint: 0xffe080 }, { id: 'violet', name: '紫', w: 1, hue: -70, tint: 0xc8a0ff, rare: true }],
  rock: [{ id: 'grey', name: '灰', w: 6 }, { id: 'ochre', name: '赭', w: 3, tint: 0xe8c090 }, { id: 'slate', name: '青', w: 1, tint: 0x9cc4e0, rare: true }],
  ghost: [{ id: 'cyan', name: '青', w: 6 }, { id: 'violet', name: '紫', w: 3, hue: 90, tint: 0xd0b0ff }, { id: 'rose', name: '緋', w: 1, hue: 150, tint: 0xffb0c8, rare: true }],
  snail: [{ id: 'pink', name: '粉', w: 6 }, { id: 'sea', name: '碧', w: 3, hue: 150, tint: 0xa0e0d0 }, { id: 'orange', name: '橙', w: 1, hue: 60, tint: 0xffd090, rare: true }],
};
export const pickVariant = (type, r) => { const L = VARIANTS[type] || [{ id: 'base', name: '', w: 1 }], tot = L.reduce((a, v) => a + v.w, 0); let x = r * tot; for (const v of L) { if ((x -= v.w) < 0) return v; } return L[0]; };
// regions: 0 花野 1 岩地礦場 2 雪山 3 暗影森林 4 營地 5 東谷湖 6 沼澤 7 南野 8 果樹林
export const TYPES = {
  slime: { name: '史萊姆', sheet: 'slime', fw: 44, fh: 30, n: 10, packs: ['html-css-1'], hard: false, regions: [[0, 4], [7, 4], [8, 3], [4, 3]], loot: [['leaf', 0.5, 2], ['berry', 0.3, 2], ['flower', 0.2, 1]], coin: [4, 9], speed: 16 },
  mush: { name: '傘菇菇', sheet: 'mush', fw: 32, fh: 32, n: 16, packs: ['css-1'], hard: false, regions: [[3, 4], [6, 3]], loot: [['mushroom', 0.6, 1], ['herb', 0.4, 1]], coin: [5, 10], speed: 20 },
  rock: { name: '岩背怪', sheet: 'rock', fw: 32, fh: 28, n: 14, packs: ['javascript-1'], hard: true, regions: [[1, 3], [2, 3]], loot: [['stone', 0.7, 2], ['ore', 0.3, 1]], coin: [8, 14], speed: 12 },
  ghost: { name: '夜遊幽靈', sheet: 'ghost', fw: 44, fh: 30, n: 10, packs: ['jquery-1'], hard: true, regions: [[3, 3], [6, 2]], loot: [['fragment', 0.6, 1], ['egg', 0.2, 1]], coin: [10, 16], speed: 18, night: true, float: true },
  snail: { name: '沼澤蝸牛', sheet: 'snail', fw: 38, fh: 24, n: 10, packs: ['html-css-1', 'css-1', 'javascript-1', 'jquery-1'], hard: false, regions: [[5, 3], [6, 2], [8, 2]], loot: [['snail', 0.5, 1], ['moss', 0.4, 1], ['shell', 0.2, 1]], coin: [4, 8], speed: 9 },
};

export class Monsters {
  constructor(scene) {
    this.scene = scene; this.list = []; this.uid = 0; this.busy = null; this.nextCheck = 0;
    for (const [id, T] of Object.entries(TYPES)) scene.anims.create({ key: `mon-${id}`, frames: scene.anims.generateFrameNumbers(`mon-${T.sheet}`, { start: 0, end: T.n - 1 }), frameRate: 10, repeat: -1 });
    this.cycle = cycleAt(); this.refill(); this.started = true;
    listen('camp:monsterresult', e => this.result(e.detail));
    listen('camp:newday', () => this.refill());
  }

  spot(reg, rand = Math.random) {
    const s = this.scene, sp = s.map.spawn, h = this.started ? s.hero : null, rr = (a, b) => a + rand() * (b - a);
    for (let k = 0; k < 400; k++) {
      const x = rr(40, s.map.width - 40), y = rr(40, s.map.height - 40);
      if (s.regionAtXY(x, y) !== reg || Math.hypot(x - sp[0], y - sp[1]) < SAFE || s.blocked(x, y, 14) || (s.landOk && !s.landOk(x, y, 10))) continue;
      if (h && Math.hypot(x - h.x, y - h.y) < NEAR_HERO) continue;
      return { x: Math.round(x), y: Math.round(y) };
    }
    return null;
  }
  spawn(type, reg, slot, nightOnly = false) {
    const rand = seeded(`${slot}@${this.cycle}`);
    const p = this.spot(reg, rand); if (!p) return null;
    const T = TYPES[type], s = this.scene;
    const shadow = s.add.image(p.x, p.y, 'shadow').setTint(0x1c2a1c).setAlpha(0.3);
    const dist = Math.hypot(p.x - s.map.spawn[0], p.y - s.map.spawn[1]), r = rand();
    const big = clamp((dist - 900) / 1800, 0, 0.5) + (nightOnly ? 0.1 : 0); // BALANCE-TEST: night extras are a little more often large
    const size = r < big ? 3 : r < clamp((dist - 500) / 1500, 0, 0.6) + big ? 2 : 1;
    const variant = pickVariant(type, rand());
    const spr = s.add.sprite(p.x, p.y, `mon-${T.sheet}`, 0).setOrigin(0.5, 1).setScale(SIZE_SCALE[size]).setDepth(p.y).play(`mon-${type}`);
    if (variant.hue && spr.preFX) spr.preFX.addColorMatrix().hue(variant.hue); // WebGL: a real colour form
    else if (variant.tint) spr.setTint(variant.tint); // grey art, or the Canvas renderer
    spr.anims.setProgress(rand());
    shadow.setScale(1.1 * SIZE_SCALE[size] / 0.7, 0.9 * SIZE_SCALE[size] / 0.7);
    const m = { uid: ++this.uid, slot, type, reg, size, variant, nightOnly, T, spr, shadow, x: p.x, y: p.y, home: p, state: 'wander', t: 0, dest: null, cool: 0, face: 1 };
    this.list.push(m);
    return m;
  }
  // every slot of the map; the "n" slots are the extra night-only monsters
  *slots() {
    for (const [id, T] of Object.entries(TYPES)) for (const [reg, n] of T.regions) {
      const c = countOf(reg, n);
      for (let i = 0; i < c; i++) yield [id, reg, `${id}:${reg}:${i}`, false];
      for (let i = 0; i < Math.ceil(c * NIGHT_EXTRA); i++) yield [id, reg, `${id}:${reg}:n${i}`, true];
    }
  }
  // beaten ones come back at the next dusk (nightly respawn); a new cycle also re-rolls the survivors (place, size, colour)
  refill() {
    const c = cycleAt();
    if (this.cycle !== c) {
      this.cycle = c;
      for (const m of this.list) { m.spr.destroy(); m.shadow.destroy(); }
      this.list = [];
    }
    const gone = current().ids;
    for (const [id, reg, slot, night] of this.slots()) if (!gone.includes(slot) && !this.list.some(m => m.slot === slot)) this.spawn(id, reg, slot, night);
  }
  // dev / tests: how many monsters exist and how many may show up right now (distance ignored)
  counts() { return { total: this.list.length, active: this.list.filter(m => this.active(m)).length, cycle: this.cycle, beaten: current().ids.length }; }

  wx(reg) { const k = `${clock.day}:${reg}`; if (this._wx?.k !== k) this._wx = { k, t: reg == null ? weather.type : regionWeather(clock.day, reg).type }; return this._wx.t; }
  active(m) {
    if (m.nightOnly && !isNight()) return false;
    // REV3: a night-type monster reacts to the weather of its own region (swamp rain, mountain snow), not the camp's
    if (m.T.night && !(isNight() || this.wx(m.reg) !== 'clear')) return false;
    return true;
  }

  update(t, dt) {
    const s = this.scene, h = s.hero, step = dt / 1000, allow = monstersOn();
    if (t > this.nextCheck) { this.nextCheck = t + 1000; if (!this.busy && cycleAt() !== this.cycle) this.refill(); } // dusk: the nightly respawn
    for (const m of this.list) {
      const near = Math.hypot(h.x - m.x, h.y - m.y), on = allow && near < WAKE && this.active(m);
      m.spr.setVisible(on); m.shadow.setVisible(on && !m.T.float);
      if (!on || s.locked || s.pano || this.busy) continue;
      const T = m.T;
      if (m.state === 'chase') {
        if (near > 150 || t < m.cool) m.state = 'wander';
        else if (near < 12) { this.fight(m); continue; }
        else this.move(m, h.x, h.y, T.speed * 1.9 * step);
      } else if (m.state === 'wander') {
        if (near < 70 && t > m.cool && !s.fishing && !s.climbing) { m.state = 'chase'; continue; }
        if (t > m.t) {
          const a = rnd(0, 6.28), r = rnd(6, 34); m.dest = { x: m.home.x + Math.cos(a) * r, y: m.home.y + Math.sin(a) * r }; m.t = t + rnd(2500, 5000);
        }
        const d = m.dest;
        if (d) { this.move(m, d.x, d.y, T.speed * 0.6 * step); if (Math.hypot(d.x - m.x, d.y - m.y) < 2) m.dest = null; }
      }
      const bob = T.float ? Math.sin(t / 400 + m.uid) * 2 - 6 : 0;
      m.spr.setPosition(m.x, m.y + bob).setDepth(m.y).setFlipX(m.face < 0);
      m.shadow.setPosition(m.x, m.y + 0.5).setDepth(m.y - 0.5);
    }
  }

  move(m, tx, ty, d) {
    const dx = tx - m.x, dy = ty - m.y, len = Math.hypot(dx, dy); if (len < 0.5) return;
    const nx = m.x + dx / len * Math.min(d, len), ny = m.y + dy / len * Math.min(d, len);
    if (this.scene.blocked(nx, ny, 8) || (this.scene.landOk && !this.scene.landOk(nx, ny))) { m.dest = null; return; } // FC-FINAL-015
    m.x = nx; m.y = ny; if (Math.abs(dx) > 1) m.face = dx > 0 ? 1 : -1;
  }

  label(m) { const v = m.variant && m.variant.name ? `${m.variant.name}色` : ''; return `${SIZE_NAME[m.size]}型${v}${m.T.name}`; }

  fight(m) {
    this.busy = m; m.state = 'fight';
    emit('monster', { uid: m.uid, lock: `mon:${m.slot}:${m.type}:${m.size}`, size: m.size, count: SIZE_QS[m.size], name: this.label(m), packs: m.T.packs, hard: m.T.hard, type: m.type, variant: m.variant?.id });
  }

  result({ uid, ok, mode, empty = false }) { // RELEASE: empty = no question could be drawn (learn/ui.js); its own toast already explains
    const m = this.list.find(x => x.uid === uid); this.busy = null; if (!m) return;
    const s = this.scene, T = m.T;
    if (!ok) { // backs off, nothing lost
      m.state = 'wander'; m.cool = s.time.now + 25000;
      const dx = m.x - s.hero.x, dy = m.y - s.hero.y, l = Math.hypot(dx, dy) || 1;
      for (let k = 0; k < 6; k++) { if (!s.blocked(m.x + dx / l * 6, m.y + dy / l * 6, 8) && (!s.landOk || s.landOk(m.x + dx / l * 6, m.y + dy / l * 6))) { m.x += dx / l * 6; m.y += dy / l * 6; } }
      if (!empty) emit('toast', { text: `${this.label(m)}退開了。沒有任何損失，想再挑戰的時候再靠近牠。` });
      return;
    }
    // beaten: a puff, a drop, a little coin
    this.list.splice(this.list.indexOf(m), 1);
    if (m.slot) { const b = current(); if (!b.ids.includes(m.slot)) { b.ids.push(m.slot); saveBeat(); } }
    s.tweens.add({ targets: [m.spr, m.shadow], alpha: 0, scale: { from: SIZE_SCALE[m.size], to: SIZE_SCALE[m.size] * 1.5 }, duration: 350, onComplete: () => { m.spr.destroy(); m.shadow.destroy(); } });
    s.add.particles(m.x, m.y - 8, 'leaf', { lifespan: 700, speed: { min: 20, max: 50 }, angle: { min: 0, max: 360 }, gravityY: 40, alpha: { start: 1, end: 0 }, emitting: false }).setDepth(9800).explode(10);
    const coin = rewardCoin(T, m.size, m.variant, mode);
    s.gain('coin', m.x, m.y - 18); inv.add('coin', coin - 1);
    const drops = [];
    for (const [id, p, n] of T.loot) if (Math.random() < p) { drops.push([id, n]); }
    if (!drops.length) drops.push([T.loot[0][0], 1]);
    for (const d of drops) d[1] = Math.max(1, Math.round(d[1] * SIZE_LOOT[m.size]));
    if (m.size === 3 && Math.random() < 0.6) { const lt = ledgerLoot(1); drops.push(lt.frag ? ['fragment', 1] : ['coin', lt.coin]); } // V2 Sprint 6.1: shared ledger
    drops.forEach(([id, n], i) => s.time.delayedCall(250 * (i + 1), () => { for (let k = 0; k < n; k++) s.gain(id, m.x + i * 6, m.y - 26 - i * 6); }));
    emit('toast', { text: `打倒了${this.label(m)}！銅幣 +${coin}${drops.map(([id, n]) => `、${s.itemName(id)} ×${n}`).join('')}` });
    emit('monsterkill', { type: m.type, mode, size: m.size, variant: m.variant?.id });
  }
}

// BALANCE-TEST coin for one beaten monster (r = 0..1 picks inside the type's coin range; tests pass it to check the bounds)
export const rewardCoin = (T, size, variant, mode, r = Math.random()) =>
  Math.round((T.coin[0] + r * (T.coin[1] - T.coin[0])) * SIZE_COIN[size] * (variant?.rare ? RARE_COIN : 1) * (mode === 'independent' ? 1.3 : 1));
