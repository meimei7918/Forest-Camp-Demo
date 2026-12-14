// Butterflies, birds and farm animals. They are decoration, so they are cheap: no physics, no pathfinding.
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const lerp = (a, b, k) => a + (b - a) * k;
import { birdSheet, BIRD_SCALE } from '../core/fauna.js';

// Butterflies flutter in short, unequal bursts: wander, dart, hover, or rest on a flower.
export class Butterflies {
  constructor(scene, spots, n = 7) {
    this.scene = scene; this.spots = spots; this.hero = scene.hero; this.list = [];
    const tints = [0xf6e27a, 0xffffff, 0x9cc7f0, 0xf2a0c0, 0xf0a050];
    for (let i = 0; i < n; i++) {
      const s = pick(spots);
      const img = scene.add.image(s.x, s.y - 8, 'bfly-open').setTint(tints[i % tints.length]).setDepth(9000);
      this.list.push({ img, spot: s, h: rnd(0, 6.28), turn: 0, speed: 0, cur: 0, mode: 'wander', timer: rnd(0, 600), phase: rnd(0, 6.28), rate: rnd(80, 130), bob: rnd(0.6, 1.4) });
    }
  }
  pickMode(b) {
    const r = Math.random();
    if (r < 0.18) { b.mode = 'rest'; b.speed = 0; b.timer = rnd(1500, 4000); b.land = true; return; }
    b.land = false;
    if (r < 0.32) { b.mode = 'hover'; b.speed = 0; b.timer = rnd(500, 1800); return; }
    if (r < 0.5) { b.mode = 'dart'; b.speed = rnd(32, 48); b.h += rnd(-2.4, 2.4); b.turn = rnd(-5, 5); b.timer = rnd(120, 320); return; }
    b.mode = 'wander'; b.speed = rnd(8, 24); b.turn = rnd(-3.2, 3.2); b.timer = rnd(250, 900);
    if (Math.random() < 0.3) { b.spot = pick(this.spots); }
    const d = Math.hypot(b.spot.x - b.img.x, b.spot.y - 8 - b.img.y);
    if (d > 60 || Math.random() < 0.25) b.h = Math.atan2(b.spot.y - 8 - b.img.y, b.spot.x - b.img.x) + rnd(-0.9, 0.9);
  }
  // the map is big and the flowers are everywhere, so keep the butterflies in the part of it you are standing in
  gather(t) {
    if (t < (this.nextGather || 0)) return;
    this.nextGather = t + 6000;
    const h = this.hero, near = this.spots.filter(sp => Math.abs(sp.x - h.x) < 260 && Math.abs(sp.y - h.y) < 200);
    if (!near.length) return;
    for (const b of this.list) {
      if (Math.hypot(b.img.x - h.x, b.img.y - h.y) < 340) continue;
      const sp = pick(near); b.spot = sp; b.img.setPosition(sp.x + rnd(-30, 30), sp.y - 8); b.mode = 'wander'; b.timer = 0;
    }
  }
  update(t, dt, active0 = true, share = 1) { // V2 Sprint 7.4: share = the part of the swarm out in this season (core/fauna.js)
    const s = dt / 1000, map = this.scene.map, n = Math.round(share * this.list.length);
    if (active0 && n) this.gather(t);
    for (const [bi, b] of this.list.entries()) {
      const img = b.img, active = active0 && bi < n;
      if (!active) { img.setAlpha(Math.max(0, img.alpha - dt / 1500)); img.setVisible(img.alpha > 0.01); if (!img.visible) continue; }
      else if (img.alpha < 1) { if (!img.visible) { const sp = pick(this.spots); img.setPosition(sp.x, sp.y - 8); b.spot = sp; img.setVisible(true); } img.setAlpha(Math.min(1, img.alpha + dt / 1500)); }
      b.timer -= dt;
      if (b.timer <= 0) this.pickMode(b);
      // the hero startles them
      if (Math.hypot(this.hero.x - img.x, this.hero.y - img.y) < 20 && b.mode !== 'dart') {
        b.mode = 'dart'; b.land = false; b.speed = 46; b.timer = 450; b.turn = rnd(-4, 4);
        b.h = Math.atan2(img.y - this.hero.y, img.x - this.hero.x) + rnd(-0.5, 0.5);
      }
      b.h += b.turn * s;
      if (img.x < 6 || img.x > map.width - 6 || img.y < 6 || img.y > map.height - 6) b.h = Math.atan2(map.height / 2 - img.y, map.width / 2 - img.x);
      b.cur = lerp(b.cur, b.speed, 0.12);
      img.x += Math.cos(b.h) * b.cur * s;
      img.y += Math.sin(b.h) * b.cur * s + Math.sin(t / 110 * b.bob + b.phase) * 0.22;
      if (b.land && b.mode === 'rest') { // settle onto the flower and fold the wings
        const gy = b.spot.y - 3; img.y = lerp(img.y, gy, 0.08); b.speed = 0;
        img.setTexture(Math.floor(t / 900 + b.phase) % 3 ? 'bfly-shut' : 'bfly-open');
      } else {
        const rate = b.mode === 'hover' ? b.rate * 1.6 : b.mode === 'dart' ? b.rate * 0.7 : b.rate;
        const glide = b.mode === 'wander' && b.cur > 18 && Math.sin(t / 700 + b.phase) > 0.8; // short glides, wings open and still
        img.setTexture(glide ? 'bfly-open' : Math.floor(t / rate + b.phase) % 2 ? 'bfly-open' : 'bfly-shut');
      }
      if (b.mode !== 'dart' && this.scene.waterAt?.(img.x, img.y + 8)) b.h = Math.atan2(b.spot.y - 8 - img.y, b.spot.x - img.x); // V2 Sprint 7: back over land
      img.setAngle(Math.sin(t / 200 + b.phase) * 12);
    }
  }
}

// Birds: tree-top perchers that flit and chirp, plus flocks that cross the sky and sometimes land to forage.
// Ducks drift about on the lakes; frogs sit on the banks, hop now and then and plop into the water when you come close.
export class Pond {
  constructor(scene, ducks, frogs) {
    this.scene = scene; this.hero = scene.hero; this.list = [];
    // Marshmellow duck sheet: 32px frames, 15 per row. Row 10 floats, row 11 swims
    for (const [key, row, n, rate] of [['duck-float', 10, 5, 4], ['duck-swim', 11, 5, 7]]) if (!scene.anims.exists(key)) scene.anims.create({ key, frames: scene.anims.generateFrameNumbers('duck', { start: row * 15, end: row * 15 + n - 1 }), frameRate: rate, repeat: -1 });
    // V2 Sprint 7 (GDD 動物): ducks only on water, frogs only in the shallows or right at the water's edge (a spawn point that
    // no longer fits the painted water is skipped, not moved)
    const W = (x, y) => !!scene.waterAt?.(x, y), nearW = (x, y) => [[14, 0], [-14, 0], [0, 14], [0, -14], [10, 10], [-10, -10]].some(([dx, dy]) => W(x + dx, y + dy));
    if (scene.waterAt) { ducks = ducks.filter(([x, y]) => W(x, y)); frogs = frogs.filter(([x, y]) => W(x, y) || nearW(x, y)); }
    this.skipped = { ducks: ducks.length, frogs: frogs.length };
    for (const [x, y] of ducks) {
      const img = scene.add.sprite(x, y, 'duck', 150).setOrigin(0.5, 0.7).setScale(0.7).setDepth(y);
      img.anims.play(`duck-float`); img.anims.setProgress(Math.random());
      this.list.push({ kind: 'duck', img, home: { x, y }, tx: x, ty: y, wait: rnd(0, 3000), ph: rnd(0, 6.28) });
    }
    for (const [x, y] of frogs) {
      const img = scene.add.image(x, y, 'frog').setDepth(y);
      this.list.push({ kind: 'frog', img, home: { x, y }, ox: x, oy: y, wait: rnd(1000, 7000), hop: 0, away: 0 });
    }
  }
  update(t, dt, night, frogs = 1) { // V2 Sprint 7.4: frogs = 0 in winter (hibernating, hidden); ducks stay
    const s = dt / 1000, h = this.hero;
    for (const o of this.list) {
      const img = o.img;
      if (o.kind !== 'duck') { if (!frogs) { if (img.visible) img.setVisible(false); o.hid = true; continue; } if (o.hid) { o.hid = false; o.away = 0; img.setVisible(true).setPosition(o.home.x, o.home.y); } }
      if (Math.abs(img.x - h.x) > 420 || Math.abs(img.y - h.y) > 320) continue; // off screen
      if (o.kind === 'duck') {
        o.wait -= dt;
        if (o.wait <= 0) {
          const a = rnd(0, 6.28), r = rnd(8, 34), x = o.home.x + Math.cos(a) * r, y = o.home.y + Math.sin(a) * r * 0.6;
          if (this.scene.waterAt(x, y)) { o.tx = x; o.ty = y; }
          o.wait = rnd(2500, 7000);
        }
        const dx = o.tx - img.x, dy = o.ty - img.y, d = Math.hypot(dx, dy);
        if (d > 1) { const v = night ? 3 : 8; img.x += dx / d * v * s; img.y += dy / d * v * s; img.setFlipX(dx < 0); if (img.anims.currentAnim?.key !== 'duck-swim') img.anims.play('duck-swim'); }
        else if (img.anims.currentAnim?.key !== 'duck-float') img.anims.play('duck-float');
        img.setDepth(img.y);
      } else {
        o.wait -= dt;
        const near = Math.hypot(h.x - img.x, h.y - img.y) < 26;
        if (o.hop > 0) { o.hop -= dt; const k = 1 - o.hop / 280; img.setPosition(lerp(o.ox, o.hx, k), lerp(o.oy, o.hy, k) - Math.sin(k * Math.PI) * 4); if (o.hop <= 0) { img.setPosition(o.hx, o.hy); } }
        else if (o.away > 0) { o.away -= dt; img.setVisible(false); if (o.away <= 0) { img.setVisible(true).setPosition(o.home.x, o.home.y); } }
        else if (near) { o.ox = img.x; o.oy = img.y; o.hx = img.x + (img.x < h.x ? -12 : 12); o.hy = img.y + 3; o.hop = 280; o.away = 9000 + 280; this.splash(o.hx, o.hy); }
        else if (o.wait <= 0) { o.ox = img.x; o.oy = img.y; o.hx = img.x + rnd(-5, 5); o.hy = img.y + rnd(-3, 3); o.hop = 280; o.wait = rnd(2500, 8000); img.setFlipX(o.hx < o.ox); }
        img.setDepth(img.y);
      }
    }
  }
  splash(x, y) {
    this.scene.add.particles(x, y, 'spark', { lifespan: 500, speed: { min: 10, max: 22 }, angle: { min: -130, max: -50 }, gravityY: 60, alpha: { start: 0.9, end: 0 }, tint: 0xcfe8f5, emitting: false }).setDepth(9800).explode(5);
  }
}

// Fireflies drift along the water's edge on clear evenings. Only the stretch of shore near the hero is populated.
export class Fireflies {
  constructor(scene, spots, n = 30) {
    this.scene = scene; this.list = []; this.near = []; this.nearAt = -1e9;
    this.spots = spots;
    for (let i = 0; i < n; i++) {
      const img = scene.add.image(0, 0, 'light').setBlendMode(Phaser.BlendModes.ADD).setTint(0xe4ff8a).setScale(0.045).setDepth(9992).setAlpha(0);
      this.list.push({ img, ph: rnd(0, 6.28), h: rnd(0, 6.28), x: 0, y: 0, sx: 0, sy: 0, has: false });
    }
  }
  update(t, dt, active) {
    const s = dt / 1000, hero = this.scene.hero;
    if (t > this.nearAt) {
      this.nearAt = t + 1500;
      this.near = active ? this.spots.filter(p => Math.abs(p[0] - hero.x) < 220 && Math.abs(p[1] - hero.y) < 170) : [];
    }
    for (const f of this.list) {
      if ((!f.has || Math.hypot(f.sx - hero.x, f.sy - hero.y) > 300) && this.near.length) {
        const p = this.near[Math.floor(Math.random() * this.near.length)];
        f.sx = p[0] + rnd(-10, 10); f.sy = p[1] + rnd(-12, 4); f.x = f.sx; f.y = f.sy; f.has = true;
      }
      const goal = active && f.has && this.near.length ? 0.5 + Math.sin(t / 600 + f.ph) * 0.45 : 0;
      f.img.setAlpha(lerp(f.img.alpha, goal, 0.05));
      if (f.img.alpha < 0.01) { f.img.setVisible(false); if (!active) f.has = false; continue; }
      f.img.setVisible(true);
      f.h += rnd(-1.5, 1.5) * s;
      f.x += Math.cos(f.h) * 7 * s + (f.sx - f.x) * 0.4 * s; f.y += Math.sin(f.h) * 7 * s + (f.sy - f.y) * 0.4 * s + Math.sin(t / 900 + f.ph) * 0.1;
      f.img.setPosition(f.x, f.y);
    }
  }
}

const FLAP = ['up', 'm1', 'down', 'm2'];   // the Garden Birds sheets face left, so flipX means "heading right"
export class Birds {
  constructor(scene, perches, hero, landZones) {
    this.scene = scene; this.hero = hero; this.zones = landZones; this.flocks = [];
    this.list = perches.map(p => {
      const b = scene.add.image(p.x, p.y, `bird-perch-${p.sp ?? 4}`).setDepth(p.depth + 1).setFlipX(Math.random() < 0.5).setScale(BIRD_SCALE); // V2 Sprint 7: smaller birds (GDD 縮小鳥比例)
      return { img: b, home: p, sp: p.sp ?? 4, state: 'perch', until: rnd(500, 3000) };
    });
    this.active = true;
    const loop = () => { if (this.active) this.spawnFlock(Math.random() < 0.4); scene.time.delayedCall(rnd(14000, 32000), loop); };
    scene.time.delayedCall(6000, loop);
  }
  flap(o, t) { o.img.setTexture(`bird-${FLAP[Math.floor(t / o.rate + o.ph) % 4]}-${o.sp}`); }

  spawnFlock(land) {
    const cam = this.scene.cameras.main.worldView, map = this.scene.map;
    let fromLeft = Math.random() < 0.5; const n = Math.round(rnd(3, 8));
    // V2 Sprint 7: never start a flock outside the map (at the map edge the camera's side may lie beyond it)
    if (fromLeft && cam.x - 40 < 0) fromLeft = false; if (!fromLeft && cam.right + 40 > map.width) { if (cam.x - 40 < 0) return; fromLeft = true; }
    const y0 = Phaser.Math.Clamp(cam.y + rnd(12, cam.height * 0.7), 20, map.height - 20);
    const dir = fromLeft ? 1 : -1;
    const leader = { x: fromLeft ? cam.x - 40 : cam.right + 40, y: y0, speed: rnd(38, 58), wob: rnd(0, 6.28) };
    let dest = { x: fromLeft ? cam.right + 60 : cam.x - 60, y: y0 + rnd(-30, 20) };
    if (land && this.zones.length) {
      for (let i = 0; i < 8; i++) { const z = pick(this.zones); dest = { x: rnd(z[0] + 10, z[2] - 10), y: rnd(z[1] + 8, z[3] - 4) }; if (!this.scene.waterAt?.(dest.x, dest.y)) break; } // V2 Sprint 7: no landing on water
      if (this.scene.waterAt?.(dest.x, dest.y)) land = false;
    }
    const V = Math.random() < 0.5; // loose cluster or V shape
    const sp = birdSheet(this.scene.region ?? 4); // the species of the region you are in (V2 Sprint 7: core/fauna.js)
    const members = [];
    for (let i = 0; i < n; i++) {
      const k = Math.ceil(i / 2) * (i % 2 ? 1 : -1);
      const off = V ? { x: -Math.abs(k) * 9 * dir, y: k * 7 } : { x: rnd(-22, 22), y: rnd(-14, 14) };
      const img = this.scene.add.image(leader.x + off.x, leader.y + off.y, `bird-up-${sp}`).setDepth(9500).setScale(BIRD_SCALE);
      const sh = this.scene.add.image(img.x + 4, img.y + 15, 'shadow').setTint(0x101810).setAlpha(0.18).setDepth(8990).setScale(0.8, 0.6);
      members.push({ img, sh, sp, off, ph: rnd(0, 6.28), rate: rnd(70, 120), follow: rnd(0.03, 0.09), glide: 0, spot: null, mode: 'fly', peckAt: 0 });
    }
    this.flocks.push({ leader, dest, land, members, state: 'fly', until: 0, dir });
  }

  updateFlock(f, t, dt) {
    const s = dt / 1000, L = f.leader;
    if (f.state === 'fly') {
      const dx = f.dest.x - L.x, dy = f.dest.y - L.y, d = Math.hypot(dx, dy);
      L.x += dx / d * L.speed * s; L.y += dy / d * L.speed * s + Math.sin(t / 700 + L.wob) * 0.25;
      if (f.land && d < 14) { f.state = 'land'; f.until = t + rnd(11000, 19000); for (const m of f.members) { m.spot = { x: f.dest.x + rnd(-22, 22), y: f.dest.y + rnd(-10, 10) }; m.mode = 'land'; } }
      else if (!f.land && d < 12) { f.state = 'done'; }
      for (const m of f.members) {
        const tx = L.x + m.off.x + Math.sin(t / 500 + m.ph) * 4, ty = L.y + m.off.y + Math.cos(t / 420 + m.ph) * 3;
        m.img.x = lerp(m.img.x, tx, m.follow); m.img.y = lerp(m.img.y, ty, m.follow);
        m.img.setFlipX(f.dest.x > L.x);
        if (m.glide > 0) { m.glide -= dt; m.img.setTexture(`bird-up-${m.sp}`); } else { this.flap(m, t); if (Math.random() < 0.004) m.glide = rnd(300, 800); }
      }
    } else if (f.state === 'land') {
      const scare = Math.hypot(this.hero.x - f.dest.x, this.hero.y - f.dest.y) < 44;
      let down = 0;
      for (const m of f.members) {
        const img = m.img;
        if (m.mode === 'land') {
          img.x = lerp(img.x, m.spot.x, 0.05); img.y = lerp(img.y, m.spot.y, 0.05);
          img.setFlipX(m.spot.x > img.x); this.flap(m, t);
          if (Math.hypot(img.x - m.spot.x, img.y - m.spot.y) < 1.5) { m.mode = 'ground'; m.peckAt = t + rnd(200, 1200); img.setTexture(`bird-perch-${m.sp}`).setDepth(m.spot.y + 1); }
        } else if (m.mode === 'ground') {
          down++;
          if (t > m.peckAt) { // peck, hop or look around
            const r = Math.random();
            if (r < 0.55) { m.peck = t + 160; } else if (r < 0.8) { m.hop = t + 220; m.spot.x += rnd(-6, 6); img.setFlipX(Math.random() < 0.5); } else img.setFlipX(!img.flipX);
            m.peckAt = t + rnd(350, 1500);
          }
          const pk = m.peck && t < m.peck ? 1 : 0, hp = m.hop && t < m.hop ? -Math.sin((m.hop - t) / 220 * Math.PI) * 3 : 0;
          img.x = lerp(img.x, m.spot.x, 0.2); img.y = m.spot.y + pk + hp;
          img.setScale(BIRD_SCALE, BIRD_SCALE * (pk ? 0.85 : 1)).setOrigin(0.5, pk ? 0.85 : 0.5); // REV2: keep the bird scale on the ground (was reset to 1)
          m.sh.setPosition(img.x, m.spot.y + 3).setAlpha(0.2);
        }
      }
      if (scare || t > f.until) { // everyone bursts into the air, a little out of step
        f.state = 'scatter';
        f.members.forEach(m => {
          m.mode = 'scatter'; m.delay = rnd(0, 350); m.vx = rnd(-1, 1) * 40 + (f.dir * 25); m.vy = rnd(-55, -30); m.img.setScale(BIRD_SCALE).setOrigin(0.5).setDepth(9500); // REV2: keep the bird scale in flight (was reset to 1)
        });
        f.until = t + 4500;
      }
    } else if (f.state === 'scatter') {
      for (const m of f.members) {
        m.delay -= dt; if (m.delay > 0) continue;
        m.img.x += m.vx * s; m.img.y += m.vy * s; m.vy -= 6 * s; m.vx *= 1.002;
        m.img.setFlipX(m.vx > 0); this.flap(m, t); m.sh.setAlpha(0.12).setPosition(m.img.x + 4, m.img.y + 22);
      }
      if (t > f.until) f.state = 'done';
    }
    if (f.state === 'fly' || f.state === 'scatter') for (const m of f.members) if (m.mode !== 'ground') m.sh.setPosition(m.img.x + 4, m.img.y + 15);
  }

  update(t, dt, active = true) {
    this.active = active;
    for (const f of this.flocks) {
      if (!active && f.state === 'fly') { f.state = 'scatter'; f.until = t + 2500; f.members.forEach(m => { m.mode = 'scatter'; m.delay = 0; m.vx = f.dir * 40; m.vy = -50; }); }
      if (!active && f.state === 'land') f.until = 0;
      this.updateFlock(f, t, dt);
    }
    this.flocks = this.flocks.filter(f => {
      if (f.state === 'done') { f.members.forEach(m => { m.img.destroy(); m.sh.destroy(); }); return false; }
      return true;
    });
    for (const o of this.list) {
      const img = o.img;
      if (o.state === 'perch') {
        img.setVisible(active);
        if (!active) continue;
        const near = Math.hypot(this.hero.x - img.x, this.hero.y - o.home.base) < 38;
        if (near) this.scare(o, t);
        else if (t > o.until) {
          const r = Math.random();
          if (r < 0.4) img.setFlipX(!img.flipX);
          else if (r < 0.7) this.scene.tweens.add({ targets: img, y: o.home.y - 2, duration: 90, yoyo: true });
          else this.chirp(img);
          o.until = t + rnd(1200, 4500);
        }
      } else if (o.state === 'away' && t > o.until) {
        img.setVisible(true).setPosition(o.home.x + pick([-150, 150]), o.home.y - rnd(60, 100));
        this.flyTo(o, o.home.x, o.home.y, 2400, () => { o.state = 'perch'; img.setTexture(`bird-perch-${o.sp}`).setDepth(o.home.depth + 1); o.until = t + 3000; });
      }
    }
  }
  // a felled tree (or a stolen egg) sends its birds off for good
  treeFelled(base) {
    for (const o of this.list) if (o.home.base === base && o.state === 'perch') { this.scare(o, this.scene.time.now); o.until = Infinity; }
  }
  chirp(img) {
    this.scene.add.particles(img.x + (img.flipX ? -3 : 3), img.y - 4, 'spark', {
      lifespan: 700, speed: { min: 8, max: 16 }, angle: { min: -120, max: -60 }, alpha: { start: 1, end: 0 }, tint: 0xfff2b0, emitting: false,
    }).setDepth(9800).explode(3);
  }
  scare(o, t) {
    const toRight = this.hero.x < o.img.x;
    this.flyTo(o, o.img.x + (toRight ? 170 : -170), o.img.y - rnd(70, 110), 2200, () => { o.state = 'away'; o.until = t + rnd(14000, 24000); o.img.setVisible(false); });
  }
  flyTo(o, x, y, ms, then) {
    o.state = 'fly'; const img = o.img;
    img.setFlipX(x > img.x).setDepth(9500);
    const flap = this.scene.time.addEvent({ delay: 90, loop: true, callback: () => img.setTexture(`bird-${FLAP[(o.fi = ((o.fi ?? 0) + 1) % 4)]}-${o.sp}`) });
    this.scene.tweens.add({ targets: img, x, y, duration: ms, ease: 'Sine.easeInOut', onComplete: () => { flap.remove(); then && then(); } });
  }
}

// Sheep and pigs wander near a home point, stop to graze, and shuffle away when the hero rushes past.
const KINDS = {
  sheep: { speed: 12, run: 30, label: '摸摸綿羊', item: 'wool', cool: 60000, msg: '剪了一點羊毛。' },
  pig: { speed: 15, run: 34, label: '摸摸小豬', item: 'mushroom', cool: 45000, chance: 0.5, msg: '小豬在地上嗅到了蘑菇！' },
};
export class Animals {
  constructor(scene, defs) {
    this.scene = scene; this.list = [];
    for (const skin of new Set(defs.map(d => d.skin || d.kind))) {
      if (!scene.textures.exists(skin)) continue; // art is optional so the world still runs without it
      const mk = (key, r, a, b, rate) => scene.anims.create({ key: `${skin}-${key}`, frames: scene.anims.generateFrameNumbers(skin, { start: r * 6 + a, end: r * 6 + b }), frameRate: rate, repeat: -1 });
      mk('walk-up', 0, 0, 5, 7); mk('idle-up', 1, 0, 3, 3);
      mk('walk-down', 2, 0, 5, 7); mk('idle-down', 3, 0, 3, 3);
      mk('walk-side', 4, 0, 5, 7); mk('idle-side', 5, 0, 3, 3);
    }
    for (const d of defs) {
      const skin = d.skin || d.kind;
      if (!scene.textures.exists(skin)) continue;
      const spr = scene.add.sprite(d.x, d.y, skin, 0).setOrigin(0.5, 0.85);
      const a = { spr, kind: d.kind, skin, cfg: KINDS[d.kind], home: { x: d.x, y: d.y }, dir: 'down', mode: 'idle', timer: rnd(500, 3000), tx: d.x, ty: d.y, cool: 0, hold: 0 };
      a.target = { kind: 'animal', animal: a, x: d.x, y: d.y, range: 22, label: a.cfg.label };
      scene.targets.push(a.target);
      this.list.push(a); this.anim(a);
    }
  }
  anim(a) {
    const side = a.dir === 'left' || a.dir === 'right';
    a.spr.setFlipX(a.dir === 'left');
    const key = `${a.skin}-${a.mode === 'idle' ? 'idle' : 'walk'}-${side ? 'side' : a.dir}`;
    if (a.spr.anims.currentAnim?.key !== key) a.spr.anims.play(key);
  }
  pet(a, scene) { // returns the item gained, if any
    if (a.mode === 'sleep') return 'zzz';
    a.mode = 'idle'; a.hold = scene.time.now + 2500; a.timer = 2500;
    a.dir = Math.abs(scene.hero.x - a.spr.x) > Math.abs(scene.hero.y - a.spr.y) ? (scene.hero.x < a.spr.x ? 'left' : 'right') : (scene.hero.y < a.spr.y ? 'up' : 'down');
    this.anim(a);
    scene.add.particles(a.spr.x, a.spr.y - 14, 'heart', { lifespan: 900, speedY: { min: -26, max: -16 }, speedX: { min: -6, max: 6 }, alpha: { start: 1, end: 0 }, emitting: false }).setDepth(9800).explode(3);
    if (scene.time.now < a.cool) return null;
    if (a.cfg.chance && Math.random() > a.cfg.chance) return null;
    a.cool = scene.time.now + a.cfg.cool;
    return a.cfg.item;
  }
  update(t, dt, sleepy = false, still = false) {
    const s = dt / 1000, sc = this.scene, h = sc.hero;
    for (const a of this.list) {
      const spr = a.spr;
      if (sleepy) {
        if (a.mode !== 'sleep') {
          a.tx = a.home.x; a.ty = a.home.y; if (a.mode !== 'run') a.mode = 'walk';
          if (Math.hypot(a.tx - spr.x, a.ty - spr.y) < 3 || a.timer < -20000) { a.mode = 'sleep'; a.dir = 'down'; spr.anims.stop(); spr.setFrame(18).setScale(1, 0.88).setTint(0xb8bcd0); a.zAt = t + 1200; }
        } else if (t > a.zAt) {
          a.zAt = t + 2400;
          const z = sc.add.text(spr.x + 6, spr.y - 14, 'z', { fontFamily: 'sans-serif', fontSize: '7px', color: '#e8eeff' }).setDepth(9999).setResolution(4);
          sc.tweens.add({ targets: z, x: z.x + 6, y: z.y - 12, alpha: 0, duration: 1800, onComplete: () => z.destroy() });
        }
      } else if (a.mode === 'sleep') { a.mode = 'idle'; a.timer = rnd(500, 2500); spr.setScale(1).clearTint(); }
      if (a.mode === 'sleep') { spr.setDepth(spr.y); a.target.x = spr.x; a.target.y = spr.y - 4; continue; }
      if (still && a.mode === 'idle') a.timer = Math.max(a.timer, 500);
      const hd = Math.hypot(h.x - spr.x, h.y - spr.y), rushed = hd < 20 && h.body.speed > 20 && t > a.hold;
      if (rushed) { // shuffle away from the hero
        const ang = Math.atan2(spr.y - h.y, spr.x - h.x);
        a.tx = spr.x + Math.cos(ang) * 28; a.ty = spr.y + Math.sin(ang) * 28; a.mode = 'run'; a.timer = 900;
      }
      a.timer -= dt;
      if (a.mode === 'idle' && a.timer <= 0 && !sleepy) {
        const ang = rnd(0, 6.28), r = rnd(10, 34);
        a.tx = Phaser.Math.Clamp(a.home.x + Math.cos(ang) * r, 8, sc.map.width - 8); a.ty = Phaser.Math.Clamp(a.home.y + Math.sin(ang) * r, 8, sc.map.height - 8);
        if (Math.random() < 0.7 && (sc.landOk ? sc.landOk(a.tx, a.ty, 9) : !sc.blocked(a.tx, a.ty, 8))) { a.mode = 'walk'; a.timer = 6000; } else a.timer = rnd(800, 2500);
      }
      if (a.mode === 'walk' || a.mode === 'run') {
        const dx = a.tx - spr.x, dy = a.ty - spr.y, d = Math.hypot(dx, dy), sp = (a.mode === 'run' ? a.cfg.run : a.cfg.speed) * s;
        if (d < 1.5 || a.timer <= 0) { a.mode = 'idle'; a.timer = rnd(1500, 5000); }
        else {
          const nx = spr.x + dx / d * sp, ny = spr.y + dy / d * sp;
          if (sc.landOk ? !sc.landOk(nx, ny) : sc.blocked(nx, ny, 5)) { a.mode = 'idle'; a.timer = rnd(600, 1500); } // FC-FINAL-015: whole footprint on dry land
          else { spr.x = nx; spr.y = ny; a.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down'); }
        }
      }
      this.anim(a);
      spr.setDepth(spr.y); a.target.x = spr.x; a.target.y = spr.y - 4;
    }
  }
}
