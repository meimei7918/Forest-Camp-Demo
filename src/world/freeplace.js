// Moving furniture around inside a room (Q), from building Lv1 on. Purchased furniture can be picked up and set down somewhere
// else; small decor (plants, stools, lamps…) is bought as many as you like and placed freely. Nothing is lost by moving things:
// cancelling puts the piece back where it was, and anything can be taken back into the stock.
import { emit } from '../core/events.js';
import { st, save } from '../core/story.js';
import { CATALOG, FREE_DECOR, owned } from '../core/decorcat.js';
import { level } from '../ui/build.js';
import { ITEMS, addItem, makeTex } from './furniture.js';

const W = 256, FLOOR = 38, EDGE = 168, DOOR = 128;
const layout = b => ((st.layout ||= {})[b] ||= {});
const stock = b => ((st.free ||= {})[b] ||= {}); // id -> { own, pos: [[x, yb], …] }

export const movable = id => { const it = ITEMS[id]; return !!it && !it.wall && !it.free; };
export const movableOwned = b => (CATALOG[b] || []).filter(e => owned(b, e.id) && movable(e.id));
export const freeEntry = (b, id) => stock(b)[id] || { own: 0, pos: [] };
// the cabinet that is not standing anywhere yet and has the lowest number (its contents are kept in story state, see core/cabinet.js)
const nextUnit = (b, id) => { const e = stock(b)[id], used = new Set(e.pos.map(p => p[2])); for (let k = 0; k < e.own; k++) if (!used.has(k)) return k; return e.own; };
export const buyFree = (b, id) => { const e = (stock(b)[id] ||= { own: 0, pos: [] }); e.own++; save(); };
export const canBuyFree = (b, f) => level(b) >= f.lv && freeEntry(b, f.id).own < f.cap;
export const unplaced = (b, id) => freeEntry(b, id).own - freeEntry(b, id).pos.length;
export const posOf = (b, id) => layout(b)[id];
// V2 Sprint 8C: bought furniture can be put away (still owned, not standing in the room) and set back later. Kept in st.stowed
// (an extra field of forest-camp.story; old saves simply have none, so everything stands as before).
const stowMap = b => ((st.stowed ||= {})[b] ||= {});
export const isStowed = (b, id) => !!(st.stowed && st.stowed[b] && st.stowed[b][id]);

export class FreePlace {
  constructor(scene, building) {
    this.s = scene; this.b = building; this.carry = null; this.free = [];
    scene.fp = this;
    for (const [id, e] of Object.entries(stock(building))) e.pos.forEach((p, i) => this.free.push({ id, i, h: addItem(scene, id, p) }));
    this.onAct = e => { if (e.detail.building === building) this.act(e.detail); };
    this.onKey = e => { if (e.key === 'Escape' && this.carry) this.cancel(); };
    window.addEventListener('camp:furnact', this.onAct); window.addEventListener('keydown', this.onKey);
    scene.events.once('shutdown', () => { window.removeEventListener('camp:furnact', this.onAct); window.removeEventListener('keydown', this.onKey); });
  }

  open() {
    if (this.carry) return;
    if (level(this.b) < 1) return emit('toast', { text: '房間升到 Lv1 之後，就能自由搬動、擺放家具（按 Q）。' });
    emit('furnmenu', { building: this.b });
  }

  act({ act, id, i }) {
    const s = this.s;
    if (act === 'move') { const h = s.furn[id]; if (h?.destroy) this.begin({ kind: 'catalog', id, from: [h.x, h.yb], h }); }
    else if (act === 'reset') { const h = s.furn[id]; if (h?.destroy) { h.destroy(); delete layout(this.b)[id]; s.furn[id] = addItem(s, id); save(); } }
    else if (act === 'stow') { const h = s.furn[id]; if (h?.destroy) { h.destroy(); s.furn[id] = null; stowMap(this.b)[id] = true; save(); emit('toast', { text: '收起來了：之後在「整理家具」裡可以擺回去。' }); } }
    else if (act === 'unstow') { if (isStowed(this.b, id)) { delete stowMap(this.b)[id]; s.furn[id] = addItem(s, id, posOf(this.b, id)); save(); } }
    else if (act === 'new') { if (unplaced(this.b, id) > 0) this.begin({ kind: 'new', id }); }
    else if (act === 'free') { const f = this.free.find(x => x.id === id && x.i === i); if (f) this.begin({ kind: 'free', id, i, from: stock(this.b)[id].pos[i], h: f.h, f }); }
    else if (act === 'take') { const f = this.free.find(x => x.id === id && x.i === i); if (f) this.removeFree(f); }
  }

  removeFree(f) {
    f.h?.destroy(); stock(this.b)[f.id].pos.splice(f.i, 1);
    this.free.splice(this.free.indexOf(f), 1);
    for (const g of this.free) if (g.id === f.id && g.i > f.i) g.i--;
    save();
  }

  begin(c) {
    const s = this.s, it = ITEMS[c.id];
    if (c.h) c.h.destroy();
    if (c.kind === 'catalog') s.furn[c.id] = null;
    const key = makeTex(s, c.id);
    c.ghost = s.add.image(s.hero.x, s.hero.y, key).setOrigin(0.5, 1).setAlpha(0.7).setDepth(9000).setScale(it?.scale || 1); // REV2: Village crops are shown at 0.5
    c.x = c.from ? c.from[0] : s.hero.x; c.yb = c.from ? c.from[1] : s.hero.y;
    this.carry = c;
    emit('toast', { text: `搬動${it ? '' : ''}中：走動調整位置，E 放下，Esc 放回原處。` });
  }

  footprint(it, x, yb) {
    return it.solid ? [x - it.w / 2 + it.solid[0], yb - it.h + it.solid[1], it.solid[2], it.solid[3]] : [x - 4, yb - 4, 8, 4];
  }
  valid(it, x, yb) {
    const s = this.s, [fx, fy, fw, fh] = this.footprint(it, x, yb);
    if (it.rug) return x - it.w / 2 >= 4 && x + it.w / 2 <= W - 4 && yb - it.h >= FLOOR - 4 && yb <= EDGE - 1;
    if (fx < 4 || fx + fw > W - 4 || fy < FLOOR + 6 || fy + fh > EDGE - 2) return false;
    const hit = (ax, ay, aw, ah, bx, by, bw, bh) => ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
    if (hit(fx, fy, fw, fh, DOOR - 18, EDGE - 34, 36, 34)) return false;
    for (const w of s.walls.getChildren()) { const b = w.body; if (b && hit(fx - 1, fy - 1, fw + 2, fh + 2, b.x, b.y, b.width, b.height)) return false; }
    const hb = s.hero.body; if (hit(fx, fy, fw, fh, hb.x - 2, hb.y - 2, hb.width + 4, hb.height + 4)) return false;
    return true;
  }

  // V2 Sprint 8C: accessibility. A piece may not cut the room in two: from the door the hero must still reach where they stand and
  // every spot they could reach before (bed, shelves, cabinets…). Coarse 4-px grid flood fill, obstacles grown by the hero's size.
  reach(extra) {
    const s = this.s, C = 4, GW = Math.ceil(W / C), GH = Math.ceil(EDGE / C), block = new Uint8Array(GW * GH), PX = 5, PY = 3;
    const mark = (x, y, w, h) => { for (let gy = Math.max(0, Math.floor((y - PY) / C)); gy <= Math.min(GH - 1, Math.floor((y + h + PY) / C)); gy++) for (let gx = Math.max(0, Math.floor((x - PX) / C)); gx <= Math.min(GW - 1, Math.floor((x + w + PX) / C)); gx++) block[gy * GW + gx] = 1; };
    for (const w of s.walls.getChildren()) { const b = w.body; if (b) mark(b.x, b.y, b.width, b.height); }
    if (extra) mark(...extra);
    const seen = new Uint8Array(GW * GH), q = [], start = Math.floor((EDGE - 6) / C) * GW + Math.floor(DOOR / C);
    seen[start] = 1; q.push(start);
    while (q.length) { const i = q.pop(), x = i % GW, y = (i / GW) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, j = ny * GW + nx; if (nx < 0 || ny < 0 || nx >= GW || ny >= GH || seen[j] || block[j]) continue; seen[j] = 1; q.push(j); } }
    const near = (px, py, r) => { for (let gy = Math.max(0, Math.floor((py - r) / C)); gy <= Math.min(GH - 1, Math.floor((py + r) / C)); gy++) for (let gx = Math.max(0, Math.floor((px - r) / C)); gx <= Math.min(GW - 1, Math.floor((px + r) / C)); gx++) if (seen[gy * GW + gx]) return true; return false; };
    return { near };
  }
  accessible(it, x, yb) {
    if (it.rug) return true; // rugs are walked over
    const before = this.reach(null), after = this.reach(this.footprint(it, x, yb)), h = this.s.hero;
    if (!after.near(h.x, h.y, 8)) return false;
    return (this.s.targets || []).every(t => !before.near(t.x, t.y, (t.range || 16) - 2) || after.near(t.x, t.y, (t.range || 16) - 2));
  }

  update() {
    const c = this.carry; if (!c) return;
    const s = this.s, it = ITEMS[c.id], h = s.hero, f = s.facing;
    const dx = f === 'left' ? -(it.w / 2 + 8) : f === 'right' ? it.w / 2 + 8 : 0, dy = f === 'up' ? -(it.solid ? it.solid[3] + 8 : 12) : f === 'down' ? 14 : 2;
    c.x = Math.round((h.x + dx) / 2) * 2; c.yb = Math.round((h.y + dy + (f === 'up' ? 0 : 2)) / 2) * 2;
    c.ok = this.valid(it, c.x, c.yb);
    c.ghost.setPosition(c.x, c.yb).setTint(c.ok ? 0xbfffc0 : 0xff9a8a).setDepth(Math.max(9000, c.yb));
  }

  confirm() {
    const c = this.carry; if (!c) return;
    if (!c.ok) return emit('toast', { text: '這裡放不下（撞到東西或擋住門口）。換個位置。' });
    if (!this.accessible(ITEMS[c.id], c.x, c.yb)) return emit('toast', { text: '放這裡會把路堵住：從門口走不到你站的地方，或走不到床、櫃子這些東西。換個位置。' });
    const s = this.s, pos = [c.x, c.yb], old = c.kind === 'free' ? stock(this.b)[c.id].pos[c.i] : null;
    if (c.id === 'fd_cabinet') pos.push(old && old.length > 2 ? old[2] : nextUnit(this.b, c.id)); // a cabinet keeps its contents when it is moved or taken back
    c.ghost.destroy(); this.carry = null;
    if (c.kind === 'catalog') { layout(this.b)[c.id] = pos; s.furn[c.id] = addItem(s, c.id, pos); }
    else if (c.kind === 'new') { const e = stock(this.b)[c.id]; e.pos.push(pos); this.free.push({ id: c.id, i: e.pos.length - 1, h: addItem(s, c.id, pos) }); }
    else { stock(this.b)[c.id].pos[c.i] = pos; c.f.h = addItem(s, c.id, pos); }
    save();
  }

  cancel() {
    const c = this.carry; if (!c) return;
    const s = this.s; c.ghost.destroy(); this.carry = null;
    if (c.kind === 'catalog') s.furn[c.id] = addItem(s, c.id, c.from);
    else if (c.kind === 'free') c.f.h = addItem(s, c.id, c.from);
  }
}
