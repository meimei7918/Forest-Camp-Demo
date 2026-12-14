// V2 Sprint 8B: placed processing machines as real world objects (core/equip.js holds the data and rules).
// Art: PROCEDURAL pixel shapes drawn here (no new asset files): a small stone furnace and a wooden drying rack, in the game's
// existing palette. A machine shows a tiny marker when a batch is ready. Placement: camp region only, on open ground, not on
// top of another machine; it does not block walking (like the lanterns), so it can never trap the hero.
import { emit, on } from '../core/events.js';
import * as EQ from '../core/equip.js';
import { isNight } from '../core/weather.js';

const CAMP_REGION = 4;
function textures(scene) {
  if (scene.textures.exists('eq-furnace')) return;
  let g = scene.add.graphics();
  g.fillStyle(0x4a4038).fillRect(1, 4, 14, 14); g.fillStyle(0x6b5d50).fillRect(2, 5, 12, 12); // stone body
  g.fillStyle(0x7d6f62); for (const [x, y] of [[2, 5], [8, 5], [5, 9], [11, 9], [2, 13], [8, 13]]) g.fillRect(x, y, 5, 3); // stones
  g.fillStyle(0x2a2018).fillRect(5, 11, 6, 6); g.fillStyle(0xe8902a).fillRect(6, 13, 4, 4); g.fillStyle(0xffd060).fillRect(7, 14, 2, 3); // mouth + fire
  g.fillStyle(0x4a4038).fillRect(10, 0, 4, 5); // chimney
  g.generateTexture('eq-furnace', 16, 18); g.destroy();
  g = scene.add.graphics();
  g.fillStyle(0x6b4a2a).fillRect(1, 2, 2, 16).fillRect(17, 2, 2, 16).fillRect(1, 2, 18, 2).fillRect(1, 9, 18, 1); // frame
  g.fillStyle(0xc9a26a); for (const x of [4, 8, 12, 15]) g.fillRect(x, 4, 2, 4); // drying strips
  g.fillStyle(0xd8642a); for (const x of [5, 10, 14]) g.fillRect(x, 10, 2, 3);
  g.generateTexture('eq-rack', 20, 18); g.destroy();
}
export class EquipWorld {
  constructor(scene) {
    this.s = scene; this.objs = new Map(); textures(scene);
    this.offs = [on('equip', () => this.sync()), on('equip:place', ({ kind }) => this.place(kind))];
    this.sync();
    this.timer = scene.time.addEvent({ delay: 2000, loop: true, callback: () => this.marks() });
  }
  okSpot(x, y) {
    const s = this.s;
    if (s.regionAtXY(x, y) !== CAMP_REGION) return false;
    if (s.blocked(x, y, 6) || s.blocked(x, y - 8, 4)) return false;
    return !EQ.list().some(m => Math.hypot(m.x - x, m.y - y) < 22);
  }
  place(kind) {
    const s = this.s; if (s.locked || s.climbing || s.fishing) return;
    const p = s.frontPoint(18), r = EQ.place(kind, p.x, p.y, (x, y) => this.okSpot(x, y));
    emit('toast', { text: r.ok ? `${EQ.KINDS[kind].name}擺好了：走近按 E 使用。` : r.why });
  }
  sync() {
    const s = this.s, live = new Set(EQ.list().map(m => m.uid));
    for (const [uid, o] of this.objs) if (!live.has(uid) || o.m.x !== EQ.byUid(uid)?.x || o.m.y !== EQ.byUid(uid)?.y) { this.drop(o); this.objs.delete(uid); }
    for (const m of EQ.list()) {
      if (this.objs.has(m.uid)) { this.objs.get(m.uid).m = m; continue; }
      const img = s.add.image(m.x, m.y, `eq-${EQ.KINDS[m.kind].look}`).setOrigin(0.5, 1).setDepth(m.y);
      const mark = s.add.text(m.x, m.y - 24, '', { fontSize: '9px', color: '#ffe9a0', stroke: '#000', strokeThickness: 2 }).setOrigin(0.5, 1).setDepth(m.y + 1);
      const light = m.kind === 'furnace' && s.lighting ? s.lighting.add({ x: m.x, y: m.y - 4, r: 26, flicker: 0.06, warm: 0xff9a40, on: () => isNight() && EQ.byUid(m.uid)?.q.length > 0 }) : null;
      const target = { kind: 'equip', uid: m.uid, x: m.x, y: m.y - 4, range: 18, label: `使用${EQ.KINDS[m.kind].name}` };
      s.targets.push(target); this.objs.set(m.uid, { m: { ...m }, img, mark, light, target });
    }
    this.marks();
  }
  marks() { for (const [uid, o] of this.objs) { const m = EQ.byUid(uid); if (!m) continue; o.mark.setText(m.q.some(EQ.ready) ? '✔ 好了' : m.q.length ? '⏳' : ''); } }
  drop(o) { o.img.destroy(); o.mark.destroy(); if (o.light) this.s.lighting.remove(o.light); const i = this.s.targets.indexOf(o.target); if (i >= 0) this.s.targets.splice(i, 1); }
  destroy() { for (const o of this.objs.values()) this.drop(o); this.objs.clear(); this.offs.forEach(f => f?.()); this.timer?.remove(); }
}
