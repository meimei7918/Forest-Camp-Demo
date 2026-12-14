// The visible side of 營地改造 (core/remodel.js): the campfire's stone ring, log seats and blue flame, the notice board's pennants and
// hanging lantern, and the row of street lamps along the camp paths.
import { on, emit } from '../core/events.js';
import * as rm from '../core/remodel.js';
import * as inv from '../core/inventory.js';

const tex = (scene, key, w, h, paint) => { if (scene.textures.exists(key)) return; const t = scene.textures.createCanvas(key, w, h); paint(t.getContext()); t.refresh(); };

export class Remodel {
  constructor(scene) {
    this.s = scene; this.fireBits = []; this.boardBits = [];
    tex(scene, 'rm-ring', 56, 30, c => {
      for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283, x = 28 + Math.cos(a) * 24, y = 15 + Math.sin(a) * 11; c.fillStyle = '#2f2a26'; c.fillRect(Math.round(x) - 3, Math.round(y) - 2, 6, 5); c.fillStyle = i % 2 ? '#8a8478' : '#a39d90'; c.fillRect(Math.round(x) - 2, Math.round(y) - 2, 4, 3); }
    });
    tex(scene, 'rm-seat', 26, 14, c => { c.fillStyle = '#2f2a26'; c.fillRect(0, 3, 26, 10); c.fillStyle = '#8a5a30'; c.fillRect(1, 4, 24, 8); c.fillStyle = '#b98a50'; c.fillRect(1, 4, 24, 2); c.fillStyle = '#5a3c20'; c.fillRect(3, 8, 4, 1); c.fillRect(17, 9, 5, 1); c.fillStyle = '#e6c58a'; c.fillRect(0, 5, 2, 6); });
    tex(scene, 'rm-lantern', 10, 14, c => { c.fillStyle = '#2f2a26'; c.fillRect(4, 0, 2, 3); c.fillRect(1, 3, 8, 11); c.fillStyle = '#ffd070'; c.fillRect(2, 4, 6, 9); c.fillStyle = '#fff3c0'; c.fillRect(4, 6, 2, 4); });
    on('remodel', () => this.refresh());
    on('lampsset', ({ act }) => this.lamps(act));
    this.refresh();
  }

  refresh() {
    const s = this.s, st = rm.state(), fo = s.fireObj;
    for (const b of this.fireBits) b.destroy(); this.fireBits = [];
    if (fo) {
      const gx = fo.x + fo.w / 2, gy = fo.yb - 6;
      if (st.fire.ring) this.fireBits.push(s.add.image(gx, gy + 4, 'rm-ring').setDepth(fo.yb - 2));
      if (st.fire.seats) for (const dx of [-30, 30]) { const x = gx + dx, y = fo.yb + 2; this.fireBits.push(s.add.image(x, y, 'rm-seat').setOrigin(0.5, 1).setDepth(y)); }
      const tint = st.fire.blue ? 0x70b8ff : 0xffffff;
      if (s.fireSprite) { if (st.fire.blue) s.fireSprite.setTint(tint); else s.fireSprite.clearTint(); }
      if (s.glow) s.glow.setFillStyle(st.fire.blue ? 0x5aa0ff : 0xffa040, 0.1);
      if (s.fireLight) s.fireLight.glow.setTint(st.fire.blue ? 0x70b0ff : 0xff9a40);
    }
    for (const b of this.boardBits) { if (b.light) s.lighting.remove(b.light); b.img.destroy(); } this.boardBits = [];
    const bd = s.map.objects.find(o => o.tag === 'board');
    if (bd) {
      const cx = bd.x + bd.w / 2, top = bd.yb - bd.h;
      const f = rm.FLAGS.find(x => x[0] === st.board.flag);
      if (f && f[2]) {
        const key = `rm-flags-${f[0]}`;
        tex(s, key, 46, 12, c => { c.fillStyle = '#2f2a26'; c.fillRect(0, 1, 46, 1); for (let i = 0; i < 5; i++) { const x = 2 + i * 9; c.fillStyle = '#2f2a26'; c.beginPath(); c.moveTo(x - 1, 1); c.lineTo(x + 8, 1); c.lineTo(x + 3.5, 11); c.closePath(); c.fill(); c.fillStyle = f[2]; c.beginPath(); c.moveTo(x, 2); c.lineTo(x + 7, 2); c.lineTo(x + 3.5, 9); c.closePath(); c.fill(); } });
        this.boardBits.push({ img: s.add.image(cx, top + 15, key).setOrigin(0.5, 0).setDepth(bd.yb + 1) });
      }
      if (st.board.lantern) {
        const img = s.add.image(bd.x + bd.w - 2, top + 14, 'rm-lantern').setOrigin(0.5, 0).setDepth(bd.yb + 1);
        this.boardBits.push({ img, light: s.lighting.add({ x: img.x, y: img.y + 8, r: 40, warm: 0xffc878, sway: 0.8, flicker: 0.05 }) });
      }
    }
  }

  // ---- street lamps in a ring round the fire ---------------------------------------------------------------------
  slots() {
    const o = this.s.fireObj; if (!o) return [];
    const cx = o.x + o.w / 2, cy = o.yb - 6, out = [];
    for (const [r, n, off] of [[95, 6, 0.3], [150, 8, 0]]) for (let i = 0; i < n; i++) { const a = off + i / n * 6.283, p = this.s.freeSpot(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8, 12); out.push([p.x, p.y]); }
    return out;
  }
  lampsNear() { const o = this.s.fireObj; if (!o) return []; return this.s.gear.list.filter(l => l.style === 'street' && Math.hypot(l.img.x - (o.x + o.w / 2), l.img.y - o.yb) < 200); }
  lamps(act) {
    const g = this.s.gear;
    if (act === 'put') {
      const slots = this.slots().filter(p => !g.list.some(l => Math.hypot(l.img.x - p[0], l.img.y - p[1]) < 24));
      let n = 0;
      for (const [x, y] of slots) { if (inv.count('streetlamp') < 1) break; if (this.s.blocked(x, y, 2)) continue; inv.remove({ streetlamp: 1 }); g.add(x, y, 'street'); n++; }
      g.save(); emit('toast', { text: n ? `路燈擺好了（${n} 盞）。` : inv.count('streetlamp') ? '營地周圍的位置已經擺滿了。' : '背包裡沒有路燈。先把火把升級成路燈。' });
    } else if (act === 'take') {
      const l = this.lampsNear(); for (const it of l) { inv.add('streetlamp', 1); g.remove(it); } g.save(); emit('toast', { text: l.length ? `收回 ${l.length} 盞路燈。` : '營地周圍沒有路燈。' });
    }
    emit('remodel', {});
  }
}
