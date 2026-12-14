// The four resident NPCs plus two travellers. Residents stay near their post, wander a short way and do their own small job
// (pin a note, read, hammer, draw). Travellers show up somewhere different each day and wander around that spot.
// Everyone is a real solid: the collision box moves with them, and they stop when you stand close.
// Weather and time of day change what they do: in the rain they hold an umbrella and stay close to their post; in fog the
// residents stay where they are and the travellers go indoors; in the evening everyone walks to the nearest building and goes
// in, and comes out again in the morning.
import { listen } from '../core/events.js';
import { clock } from '../core/clock.js';
import { weather } from '../core/weather.js';
import { MEMBERS, members } from '../core/settle.js';
import * as ROUT from '../core/routine.js'; // V2 Sprint 8A: daily routine of the camp residents
import { festivalToday } from '../core/season.js';
import { ellisAway, ELLIS_STONE } from '../core/opening.js'; // V2 Phase 1 (D2): 艾莉絲 is at the 花圃石碑 until she is met

const ORIGIN_Y = 26 / 32;
// V2 Sprint 5: new residents drawn with Pixel Crawler Free 2.11 sheets (assets/art/npc/pc/, unmodified, 1:1). The pack has ONE
// facing per sheet, so every direction plays that sheet and left is the mirror image. Idle and walk sheets can differ in frame
// size, so each has its own origin: x = centre of the figure, y = its lowest opaque row, both measured from the sheets in the
// browser (Sprint 5), so feet stand on the same ground line as the old cast. Collision box and depth (= feet y) are the same as
// every other NPC. Drawn 1:1: never scaled down to the old 12x20 cast. The existing cast keeps its sheets until the user decides.
export const PC_LOOK = {
  wizard: { sheet: 'wizard', fi: 32, fw: 64, oi: [16.5 / 32, 1], ow: [0.5, 1] },
  guard: { sheet: 'knight', fi: 32, fw: 64, oi: [14.5 / 32, 1], ow: [33 / 64, 1] },
  caravan: { sheet: 'tavernA', fi: 64, fw: 64, oi: [28.5 / 64, 48 / 64], ow: [28.5 / 64, 48 / 64] },
  herbalist: { sheet: 'peasant', fi: 64, fw: 64, oi: [0.5, 48 / 64], ow: [0.5, 48 / 64] },
  // 石恩 used 老周's sheet (wan2) since Sprint 3: two key NPCs looked identical. Now the hooded Rogue (earth-coloured cloak), unmodified.
  fortune: { sheet: 'wizard', fi: 32, fw: 64, oi: [16.5 / 32, 1], ow: [0.5, 1] }, // V2 Sprint 6 placeholder (robed figure; 莫里斯 lives far away in the shadow forest)
  miner: { sheet: 'rogue', fi: 32, fw: 64, oi: [16.5 / 32, 1], ow: [33 / 64, 1] },
};
const pcIdle = id => `pc-${PC_LOOK[id].sheet}-idle`, pcWalk = id => `pc-${PC_LOOK[id].sheet}-walk`;
const SPEED = 22;
export const PEOPLE = [
  { id: 'lia', at: 'lia', name: '莉亞', r: 38, act: 'pin' }, { id: 'ellis', at: 'ellis', name: '艾莉絲', r: 30, act: 'read' },
  { id: 'ren', at: 'ren', name: '雷恩', r: 52, act: 'hammer' }, { id: 'nora', at: 'mapper', name: '諾拉', r: 64, act: 'map' },
];
// FC-FINAL-016: people who arrive through a regional story (core/lake.js); they live by their own building, not at camp
export const REGIONAL = [{ id: 'fisher', name: '阿川', r: 26, act: 'look' }, { id: 'miner', name: '石恩', r: 24, act: 'look' },
  { id: 'botanist', name: '芙蘿', r: 22, act: 'look' }, { id: 'beekeeper', name: '米菈', r: 26, act: 'look' }, { id: 'farmer', name: '禾生', r: 24, act: 'look' }, { id: 'miller', name: '艾文', r: 20, act: 'look' },
  { id: 'wizard', name: '莫里斯', r: 18, act: 'look' }, { id: 'herbalist', name: '瑪琳', r: 22, act: 'look' }, { id: 'guard', name: '凱爾', r: 16, act: 'look' }, { id: 'caravan', name: '伊娜', r: 20, act: 'look' }, { id: 'fortune', name: '賽拉', r: 18, act: 'look' }]; // V2 Sprint 5 (Pixel Crawler looks, PC_LOOK) // V2 Sprint 3: 石恩 at the quarry (world/sites.js)
export const WILD = [{ id: 'wan1', name: '米娜', r: 70, act: 'read' }, { id: 'wan2', name: '老周', r: 90, act: 'look' }];
const rnd = (a, b) => a + Math.random() * (b - a);
const DIRS = { down: 0, up: 1, right: 2 };
const GO_SPEED = 34;
const UMBRELLA = [0xe0443e, 0x3f86e0, 0xf0c030, 0xef8a2a, 0xa05ad9, 0xe8709a];
const SHELTER = t => t === 'house' || t === 'institute' || t === 'house:orchard' || t?.startsWith('plot:');

export class People {
  constructor(scene) {
    this.scene = scene; this.wasPresent = {};
    for (const def of [...PEOPLE, ...WILD, ...REGIONAL, ...Object.values(MEMBERS)]) {
      const pc = PC_LOOK[def.id];
      if (pc) { for (const dir of Object.keys(DIRS)) { const ni = scene.textures.get(pcIdle(def.id)).frameTotal - 1, nw = scene.textures.get(pcWalk(def.id)).frameTotal - 1; scene.anims.create({ key: `${def.id}-idle-${dir}`, frames: scene.anims.generateFrameNumbers(pcIdle(def.id), { start: 0, end: ni - 1 }), frameRate: 4, repeat: -1 }); scene.anims.create({ key: `${def.id}-walk-${dir}`, frames: scene.anims.generateFrameNumbers(pcWalk(def.id), { start: 0, end: nw - 1 }), frameRate: 8, repeat: -1 }); } continue; }
      for (const [dir, r] of Object.entries(DIRS)) {
        scene.anims.create({ key: `${def.id}-idle-${dir}`, frames: scene.anims.generateFrameNumbers(`npc-${def.id}`, { start: r * 4, end: r * 4 + 3 }), frameRate: 3, repeat: -1 });
        scene.anims.create({ key: `${def.id}-walk-${dir}`, frames: scene.anims.generateFrameNumbers(`npcw-${def.id}`, { start: r * 6, end: r * 6 + 5 }), frameRate: 7, repeat: -1 });
      }
    }
    const baseOf = def => { const at = scene.map.pois[def.at]; return scene.freeSpot(at[0], at[1], 10); };
    this.list = PEOPLE.map(def => { const n = this.make(def, baseOf(def), false); n.post = { ...n.home }; return n; }); // post = workplace (Sprint 8A)
    const spots = scene.map.spawns.animals || [];
    this.spots = spots.length ? spots.map(s => [s[0], s[1]]) : [scene.map.spawn];
    this.wild = WILD.map((def, i) => this.make(def, this.wildSpot(i), true));
    members().forEach(m => this.join(m)); // 隊員 who moved in at 前哨站 / 小村 (see core/settle.js)
    // V2 Phase 1 (D2): until she is met (or day 4), 艾莉絲 stands at the 花圃石碑 copying it; no routine, no festival, not indoors by day
    const el = this.list.find(n => n.def.id === 'ellis');
    if (el && ellisAway()) { el.away = true; el.base = { ...el.post }; this.relocate(el, scene.freeSpot(ELLIS_STONE.x, ELLIS_STONE.y, 8)); el.post = { ...el.home }; el.door = el.home; if (el.inside && !this.shelterWanted(el)) { el.inside = false; this.show(el); } }
    listen('camp:settle', e => { const m = e.detail.member; if (m && !this.list.some(n => n.def.id === m.id)) this.join(m); });
    listen('camp:newday', () => this.wild.forEach((n, i) => { this.relocate(n, this.wildSpot(i)); n.door = null; n.inside = true; this.hide(n); }));
  }

  // a regional resident: home spot and door are their own building's (never a walk back to camp in the evening)
  settle(def, x, y, door) {
    if (this.list.some(n => n.def.id === def.id)) return null;
    const n = this.make(def, this.scene.freeSpot(x, y, 8), false); n.door = door; this.list.push(n);
    n.post = { ...n.home }; n.guest = true; // V2 Sprint 8C: comes to the camp festival (core/routine.js guestSlot)
    return n;
  }

  // V2 Sprint 5: a traveller who settles (老周 at the ranger cabin): the SAME person (id, affinity, dialogue, daily question) stops
  // wandering and lives at the site from now on
  adopt(id, x, y, door) {
    const i = this.wild.findIndex(n => n.def.id === id); if (i < 0) return this.list.find(n => n.def.id === id) || null;
    const n = this.wild.splice(i, 1)[0]; n.wild = false; n.target.wild = false; n.door = door;
    this.relocate(n, this.scene.freeSpot(x, y, 8)); this.list.push(n);
    n.post = { ...n.home }; n.guest = true; n.slot = undefined; // V2 Sprint 8C: a settled traveller comes to the festival too
    if (this.shelterWanted(n)) { n.inside = true; this.hide(n); } else { n.inside = false; this.show(n); }
    return n;
  }
  // a visitor who comes and goes (伊娜's caravan): shown only while `here()` says so
  visit(def, x, y, here, door) { const n = this.settle(def, x, y, door); if (n) n.here = here; return n; }

  join(m) {
    const sp = this.scene.map.spawn, p = this.scene.freeSpot(sp[0] + m.off[0], sp[1] + m.off[1], 10);
    const n = this.make(m, p, false); n.post = { ...n.home }; n.guest = true; this.list.push(n); // V2 Sprint 8C: settlers join the festival too
  }
  wildSpot(i) {
    const [x, y] = this.spots[(clock.day * 3 + i * 5) % this.spots.length];
    return this.scene.freeSpot(x, y, 10);
  }
  relocate(n, p) {
    n.home = { x: p.x, y: p.y }; n.x = p.x; n.y = p.y; n.state = 'idle'; n.t = 0; this.sync(n);
  }

  make(def, p, wild) {
    const scene = this.scene;
    const shadow = scene.add.image(p.x, p.y + 0.5, 'shadow').setTint(0x1c2a1c).setAlpha(0.35).setScale(1.2, 1);
    const pc = PC_LOOK[def.id];
    const spr = scene.add.sprite(p.x, p.y, pc ? pcIdle(def.id) : `npc-${def.id}`, 0).setOrigin(...(pc ? pc.oi : [0.5, ORIGIN_Y])).setDepth(p.y).play(`${def.id}-idle-down`);
    const target = { kind: 'npc', id: def.id, label: `和${def.name}說話`, x: p.x, y: p.y - 6, range: 26, o: { h: 30 }, wild };
    scene.targets.push(target);
    const rect = scene.solid(p.x - 5, p.y - 3, p.x + 5, p.y + 2);
    const n = { def, spr, shadow, target, rect, home: { x: p.x, y: p.y }, x: p.x, y: p.y, dir: 'down', state: 'idle', t: 0, dest: null, prop: null, wild, door: null, umb: null, inside: false, goT: 0 };
    if (this.shelterWanted(n)) { n.inside = true; this.hide(n); } // loaded in the evening: already indoors
    return n;
  }

  // V2 Phase 1 (D2): 艾莉絲 at the 花圃石碑. Once met (or from day 4) she goes back to her institute, but only while the hero is
  // far away, so nobody vanishes on screen. At night she is not drawn (she went back to her tent).
  updateAway(n, h) {
    const far = Math.hypot(h.x - n.x, h.y - n.y) > 300;
    if (!ellisAway() && far) { n.away = false; this.relocate(n, n.base); n.post = { ...n.base }; n.door = null; n.slot = undefined; if (n.inside && !this.shelterWanted(n)) { n.inside = false; this.show(n); } return; }
    const hr = clock.minutes / 60, night = hr < 7 || hr >= 19;
    if (night && !n.inside) { n.inside = true; this.hide(n); } else if (!night && n.inside) { n.inside = false; this.show(n); }
    if (!n.inside) { if (Math.hypot(h.x - n.x, h.y - n.y) < 42) this.face(n, h.x < n.x ? 'left' : 'right'); this.setAnim(n, 'idle'); }
  }

  // should this person be indoors right now? evenings and nights for everyone, fog for the travellers
  shelterWanted(n) {
    const h = clock.minutes / 60;
    if (n.here && !n.here()) return true;
    if (n.wild) return h < 8 || h >= 18.5 || weather.type === 'fog';
    if (n.post && ROUT.indoorsForWeather(n.def.id, weather.type)) return true; // V2 Sprint 8A: GDD 雨天室內 (residents)
    return h < 7 || h >= 19;
  }
  // the door of the building nearest to where they live
  doorOf(n) {
    if (n.door) return n.door;
    const s = this.scene; let best = null, bd = 1e9;
    for (const o of s.map.objects || []) {
      if (!SHELTER(o.tag)) continue;
      const d = Math.hypot(o.x + o.w / 2 - n.home.x, o.yb - n.home.y);
      if (d < bd) { bd = d; best = o; }
    }
    n.door = best ? s.freeSpot(best.x + best.w * 0.55, best.yb + 8, 8) : { x: n.home.x, y: n.home.y };
    return n.door;
  }
  hide(n) {
    n.spr.setVisible(false); n.shadow.setVisible(false); n.target.gone = true; n.rect.body.enable = false;
    this.endAct(n); this.dropUmbrella(n); n.state = 'idle';
  }
  show(n) { n.spr.setVisible(true); n.shadow.setVisible(true); n.target.gone = false; n.rect.body.enable = true; this.sync(n); }
  goIn(n, t) { n.state = 'go'; n.dest = this.doorOf(n); n.goT = t + 14000; n.inDoor = true; this.endAct(n); }
  comeOut(n, t) {
    const d = this.doorOf(n); n.inside = false; n.x = d.x; n.y = d.y; this.show(n);
    n.state = 'go'; n.dest = n.home; n.goT = t + 14000; n.inDoor = false;
  }
  umbrella(n, on) {
    if (on && !n.umb) n.umb = this.scene.add.image(n.x, n.y - 21, 'prop-umbrella').setTint(UMBRELLA[(n.def.id.length + n.def.id.charCodeAt(0)) % UMBRELLA.length]);
    else if (!on) this.dropUmbrella(n);
    if (n.umb) n.umb.setPosition(n.x + (n.dir === 'left' ? -1 : 1), n.y - 21 + (n.state === 'walk' || n.state === 'go' ? Math.sin(this.scene.time.now / 120) * 0.5 : 0)).setDepth(n.y + 1.5);
  }
  dropUmbrella(n) { n.umb?.destroy(); n.umb = null; }

  face(n, dir) { n.dir = dir; }
  sync(n) {
    n.spr.setPosition(n.x, n.y).setDepth(n.y); n.shadow.setPosition(n.x, n.y + 0.5).setDepth(n.y - 0.5);
    n.target.x = n.x; n.target.y = n.y - 6;
    n.rect.setPosition(n.x, n.y - 0.5); n.rect.body.updateFromGameObject();
  }
  setAnim(n, kind) {
    const dir = n.dir === 'left' ? 'right' : n.dir, key = `${n.def.id}-${kind}-${dir}`;
    n.spr.setFlipX(n.dir === 'left');
    if (n.spr.anims.currentAnim?.key !== key) { n.spr.anims.play(key); const pc = PC_LOOK[n.def.id]; if (pc) n.spr.setOrigin(...(kind === 'walk' ? pc.ow : pc.oi)); }
  }

  // what they do when they stop: a little prop held in front of them
  startAct(n, t) {
    const a = n.def.act; n.state = 'act'; n.t = t + rnd(4000, 7500); n.dir = a === 'hammer' ? 'right' : a === 'look' ? 'down' : n.dir;
    if (a === 'look') return;
    const tex = { pin: 'prop-paper', read: 'prop-book', hammer: 'prop-hammer', map: 'prop-map' }[a];
    n.prop = this.scene.add.image(n.x, n.y - 10, tex).setDepth(n.y + 1);
    n.propT = t;
  }
  endAct(n) { n.prop?.destroy(); n.prop = null; }
  // V2 Sprint 8C: a waypoint W with a clear straight walk from where they stand and on to their spot (shortest total), or null
  detour(n) {
    const s = this.scene, home = n.home;
    const clear = (a, b) => { const d = Math.hypot(b.x - a.x, b.y - a.y), k = Math.ceil(d / 6); for (let i = 1; i < k; i++) if (s.blocked(a.x + (b.x - a.x) * i / k, a.y + (b.y - a.y) * i / k, 7)) return false; return true; };
    let best = null, bd = 1e9;
    for (const c of [home, { x: n.x, y: n.y }]) for (const r of [24, 48, 72, 96]) for (let j = 0; j < 16; j++) {
      const W = { x: Math.round(c.x + Math.cos(j * Math.PI / 8) * r), y: Math.round(c.y + Math.sin(j * Math.PI / 8) * r) };
      if (s.blocked(W.x, W.y, 8)) continue;
      const cost = Math.hypot(W.x - n.x, W.y - n.y) + Math.hypot(home.x - W.x, home.y - W.y);
      if (cost < bd && clear(n, W) && clear(W, home)) { best = W; bd = cost; }
    }
    return best;
  }
  // V2 Sprint 8C: where a festival guest can step in: out of the hero's view (> 150 px; the view's half-diagonal is ~124 px), with a clear straight walk to their spot,
  // or a clear walk to one waypoint W that has a clear walk to the spot (the camp is dense around the fire). Tries the side of
  // their home first. Returns { P, W } or null (they try again a moment later; nothing is forced into view).
  entryFor(n, h) {
    const s = this.scene, home = n.home, a0 = Math.atan2(n.post.y - home.y, n.post.x - home.x);
    const clear = (a, b) => { const d = Math.hypot(b.x - a.x, b.y - a.y), k = Math.ceil(d / 6); for (let i = 1; i < k; i++) if (s.blocked(a.x + (b.x - a.x) * i / k, a.y + (b.y - a.y) * i / k, 7)) return false; return true; };
    const ring = (c, radii) => { const out = []; for (let j = 0; j < 12; j++) { const ang = a0 + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * (Math.PI / 6); for (const r of radii) { const p = { x: Math.round(c.x + Math.cos(ang) * r), y: Math.round(c.y + Math.sin(ang) * r) }; if (!s.blocked(p.x, p.y, 8)) out.push(p); } } return out; };
    const hidden = p => Math.hypot(h.x - p.x, h.y - p.y) > 150; // the view is ~205 × 141 world px (half-diagonal ~124) at the default zoom
    const far = ring(home, [190, 230, 270]).filter(hidden);
    for (const P of far) if (clear(P, home)) return { P, W: null };
    const mids = ring(home, [60, 100, 140]).filter(W => clear(W, home));
    for (const W of mids) for (const P of far) if (clear(P, W)) return { P, W };
    return null;
  }

  update(t = this.scene.time.now, dt = 16) {
    const s = this.scene, h = s.hero;
    const rain = weather.type === 'rain', fog = weather.type === 'fog';
    const fest = !!festivalToday(), fire = s.map.spawn;
    for (const n of [...this.list, ...this.wild]) {
      if (n.away) { this.updateAway(n, h); continue; } // V2 Phase 1 (D2)
      if (n.post) { // V2 Sprint 8A: a resident moves between post, campfire lunch, leisure spot and festival
        const sl = n.guest ? ROUT.guestSlot(clock.minutes, fest, weather.type) : ROUT.slot(n.def.id, clock.minutes, fest);
        if (sl !== n.slot) { n.slot = sl; const a = n.guest ? (sl === 'fest' ? ROUT.guestAnchor(this.list.filter(x => x.guest).indexOf(n), fire) : n.post) : ROUT.anchor(n.def.id, sl, n.post, fire), p = sl === 'post' ? a : s.freeSpot(a.x, a.y, 8); n.home = { x: p.x, y: p.y }; n.door = null;
          if (!n.inside && !(n.state === 'go' && n.inDoor)) { n.state = 'go'; n.dest = n.home; n.goT = t + 20000; n.inDoor = false; this.endAct(n); } }
      }
      const want = this.shelterWanted(n);
      if (n.inside) { if (want) continue; this.comeOut(n, t); }
      else if (want && !(n.state === 'go' && n.inDoor)) this.goIn(n, t);
      else if (!want && n.state === 'go' && n.inDoor) { n.dest = n.home; n.inDoor = false; } // the weather cleared on the way
      this.umbrella(n, rain);
      const near = Math.hypot(h.x - n.x, h.y - n.y);
      if (s.locked && near < 60) { this.setAnim(n, 'idle'); continue; }
      if (n.state === 'go') {
        const dx = n.dest.x - n.x, dy = n.dest.y - n.y, d = Math.hypot(dx, dy), step = GO_SPEED * dt / 1000;
        if (d < 3 || t > n.goT) {
          if (n.inDoor) { n.inside = true; this.hide(n); continue; }
          if (n.via && d < 3) { n.dest = n.via; n.via = null; continue; } // V2 Sprint 8C: festival guest past the waypoint
          n.stuck = !!n.post && d >= 3; n.via = null; // V2 Sprint 8C: a routine walk that timed out (blocked) tries a detour once idle
          n.state = 'idle'; n.t = t + rnd(1500, 3000); this.setAnim(n, 'idle'); continue;
        }
        let nx = n.x + dx / d * Math.min(step, d), ny = n.y + dy / d * Math.min(step, d);
        if (s.blocked(nx, ny, 7)) { // slide along whichever axis is open
          if (!s.blocked(nx, n.y, 7)) ny = n.y; else if (!s.blocked(n.x, ny, 7)) nx = n.x; else { nx = n.x; ny = n.y; }
        }
        if (near < 14 && Math.hypot(h.x - nx, h.y - ny) < near) { this.setAnim(n, 'idle'); continue; } // let the hero by
        n.x = nx; n.y = ny; this.face(n, Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down'); this.sync(n);
        this.setAnim(n, 'walk');
      } else if (n.state === 'walk') {
        if (fog && !n.wild) { n.state = 'idle'; n.t = t + 1000; continue; }
        if (near < 16) { this.setAnim(n, 'idle'); continue; } // let the hero by
        const dx = n.dest.x - n.x, dy = n.dest.y - n.y, d = Math.hypot(dx, dy), step = SPEED * dt / 1000;
        if (d < 2) { n.state = 'idle'; n.t = t + rnd(1500, 4000); }
        else {
          const nx = n.x + dx / d * Math.min(step, d), ny = n.y + dy / d * Math.min(step, d);
          if (s.blocked(nx, ny, 7)) { n.state = 'idle'; n.t = t + rnd(800, 2000); }
          else { n.x = nx; n.y = ny; this.face(n, Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down'); this.sync(n); }
        }
        this.setAnim(n, n.state === 'walk' ? 'walk' : 'idle');
      } else if (n.state === 'act') {
        if (t > n.t || near < 14 || rain || fog) { this.endAct(n); n.state = 'idle'; n.t = t + rnd(1500, 3500); }
        else this.animateProp(n, t);
        this.setAnim(n, 'idle');
      } else {
        // idle: look at the hero when close, otherwise after a while walk somewhere or do something
        if (near < 42) this.face(n, Math.abs(h.x - n.x) > Math.abs(h.y - n.y) ? (h.x < n.x ? 'left' : 'right') : h.y < n.y ? 'up' : 'down');
        this.setAnim(n, 'idle');
        // V2 Sprint 8C: a routine walk that was blocked first tries a visible detour through one waypoint (no teleport in view)
        if (n.stuck && t > n.t) { n.stuck = false; const W = this.detour(n); if (W) { n.state = 'go'; n.dest = W; n.via = n.home; n.goT = t + 20000; n.inDoor = false; continue; } }
        // V2 Sprint 8A: a resident whose straight walk to the routine spot was blocked switches there deterministically (GDD: no
        // world-wide pathfinding), but only while the hero can see neither point, so nobody pops in or out on screen.
        if (n.post && t > n.t && Math.hypot(n.x - n.home.x, n.y - n.home.y) > 60 && Math.hypot(h.x - n.x, h.y - n.y) > 260 && Math.hypot(h.x - n.home.x, h.y - n.home.y) > 260) {
          n.x = n.home.x; n.y = n.home.y; this.sync(n); n.t = t + 1500;
        }
        // V2 Sprint 8C: a festival guest far from camp while the hero is near the fire: they come in from just off-screen on the
        // side of their home and walk the last stretch (never appear in view)
        // (any routine walker — camp resident or guest — who is out of view and still far from their spot)
        else if (n.post && t > n.t && Math.hypot(n.x - n.home.x, n.y - n.home.y) > 60 && Math.hypot(h.x - n.x, h.y - n.y) > 150) {
          const E = this.entryFor(n, h);
          if (E) { n.x = E.P.x; n.y = E.P.y; this.sync(n); n.state = 'go'; n.dest = E.W || n.home; n.via = E.W ? n.home : null; n.goT = t + 30000; n.inDoor = false; continue; }
          n.t = t + 1500;
        }
        if (t > n.t) {
          if (near < 30) { n.t = t + 1500; }
          else if (fog) n.t = t + 2000; // stay put in the fog
          else if (n.def.act && !rain && Math.random() < 0.45) this.startAct(n, t);
          else {
            const a = rnd(0, 6.28), r = rnd(10, n.def.r * (rain ? 0.5 : 1)), d = { x: n.home.x + Math.cos(a) * r, y: n.home.y + Math.sin(a) * r * 0.7 };
            if (!s.blocked(d.x, d.y, 8)) { n.dest = d; n.state = 'walk'; } else n.t = t + 800;
          }
        }
      }
    }
  }

  animateProp(n, t) {
    const p = n.prop, a = n.def.act, k = (t - n.propT) / 1000;
    if (!p) return;
    const side = n.dir === 'left' ? -1 : 1;
    if (a === 'hammer') {
      p.setPosition(n.x + 7, n.y - 11).setOrigin(0.15, 0.9).setAngle(-70 + Math.abs(Math.sin(k * 5)) * 80).setDepth(n.y + 1);
      if (Math.abs(Math.sin(k * 5)) < 0.06 && !n.hit) { n.hit = true; this.spark(n); }
      if (Math.abs(Math.sin(k * 5)) > 0.5) n.hit = false;
    } else if (a === 'read') p.setPosition(n.x, n.y - 9 + Math.sin(k * 2) * 0.4).setDepth(n.y + 1);
    else if (a === 'pin') p.setPosition(n.x + 6 * side, n.y - 13 + Math.sin(k * 6) * 1).setDepth(n.y + 1);
    else p.setPosition(n.x + 5, n.y - 10 + Math.sin(k * 1.5) * 0.6).setDepth(n.y + 1);
  }
  spark(n) {
    const s = this.scene;
    s.add.particles(n.x + 11, n.y - 3, 'spark', { lifespan: 380, speed: { min: 14, max: 30 }, angle: { min: -150, max: -30 }, gravityY: 70, alpha: { start: 1, end: 0 }, emitting: false }).setDepth(n.y + 2).explode(5);
  }
}
