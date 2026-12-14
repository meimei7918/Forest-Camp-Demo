// V2 Sprint 7: draws the player's secondary roads (core/roads.js) and runs road planning. Planning starts from Nora's mapmaker
// house (服務 → 規劃道路). While planning, the tile under the hero is outlined (green = can lay, red = cannot);
// Enter lays the chosen kind there, Backspace takes a tile up, Q changes the kind, Esc stops. Paid tile by tile.
// Art: procedural 16 px pixel tiles drawn here (no asset files), coloured to sit with the painted dirt and flagstone roads.
import { emit, on } from '../core/events.js';
import * as roads from '../core/roads.js';

const T = roads.TILE;
// deterministic per-pixel noise, so every tile of a kind looks the same run to run
const n2 = (x, y, s) => { let h = Math.imul(x + 31 * s, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const PAINT = {
  dirt: (x, y) => { const v = n2(x, y, 1); return v < 0.12 ? [128, 102, 74] : v > 0.9 ? [170, 142, 108] : [152, 123, 92]; },
  gravel: (x, y) => { const v = n2(x, y, 2); return v < 0.25 ? [112, 108, 100] : v < 0.45 ? [150, 146, 136] : v > 0.92 ? [186, 182, 170] : [132, 120, 102]; },
  slab: (x, y) => { const gx = x % 8 === 0 || (y % 8 === 0) || (x === 4 && y > 8); const v = n2(x, y, 3); return gx ? [150, 136, 108] : v < 0.1 ? [188, 172, 136] : [204, 190, 154]; },
  boardwalk: (x, y) => { const gap = y % 4 === 3, nail = (x === 2 || x === 13) && y % 4 === 1; const v = n2(x, y, 4); return gap ? [70, 48, 32] : nail ? [60, 56, 52] : v < 0.15 ? [128, 88, 56] : [150, 106, 66]; },
};

export class RoadWorld {
  constructor(scene) {
    this.s = scene; this.imgs = new Map(); this.planning = false; this.kind = 'dirt'; this.ghost = null;
    for (const k of roads.ORDER) this.makeTex(k);
    for (const t of roads.list()) this.put(t.tx, t.ty, t.kind);
    scene.roadLayer = roads; // CampScene.onRoad() asks roads.at()
    on('roads', e => this.put(e.tx, e.ty, e.kind));
    on('roads:plan', () => this.begin());
    const kb = scene.input.keyboard;
    kb.on('keydown-ENTER', e => { if (this.planning && !e?.repeat) this.lay(); });
    kb.on('keydown-BACKSPACE', () => { if (this.planning) this.take(); });
    kb.on('keydown-Q', e => { if (this.planning && !e?.repeat) this.next(); }); // a held key repeats: one press, one step
    kb.on('keydown-ESC', () => { if (this.planning) this.end(true); });
  }
  makeTex(k) {
    const key = `road-${k}`; if (this.s.textures.exists(key)) return;
    const c = this.s.textures.createCanvas(key, T, T), g = c.getContext();
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const [r, gg, b] = PAINT[k](x, y); g.fillStyle = `rgb(${r},${gg},${b})`; g.fillRect(x, y, 1, 1); }
    c.refresh();
  }
  put(tx, ty, kind) {
    const k = `${tx},${ty}`; this.imgs.get(k)?.destroy(); this.imgs.delete(k);
    if (kind) this.imgs.set(k, this.s.add.image(tx * T, ty * T, `road-${kind}`).setOrigin(0).setDepth(kind === 'boardwalk' ? 3 : 0.5));
  }
  feet() { const h = this.s.hero; return roads.tileOf(h.x, h.y + 6); }
  // why the tile under the hero cannot take this kind of road ('' = fine)
  why(tx, ty, kind) {
    const s = this.s, cx = tx * T + T / 2, cy = ty * T + T / 2;
    if (s.pavedAt?.(cx, cy) || s.mainRoadAt?.(cx, cy)) return '這裡已經是石板主幹道了。'; // V2 Sprint 7.4: the whole main-road band
    const wet = s.waterAt?.(cx, cy) || s.wetAt?.(cx, cy), shore = wet || [[20, 0], [-20, 0], [0, 20], [0, -20]].some(([dx, dy]) => s.waterAt?.(cx + dx, cy + dy));
    if (kind === 'boardwalk') { if (!shore) return '木棧道只鋪在濕地、沼澤和水邊。'; }
    else if (wet) return '濕地和水邊鋪不了這種路：用木棧道。';
    for (const [dx, dy] of [[0, 0], [-6, 0], [6, 0]]) if (s.blocked(cx + dx, cy + dy, 0) && !s.waterAt?.(cx + dx, cy + dy)) return '這裡有東西擋著。';
    return '';
  }
  begin() {
    if (this.planning) return;
    this.planning = true;
    this.ghost = this.s.add.rectangle(0, 0, T, T).setOrigin(0).setStrokeStyle(1, 0x90ff90).setFillStyle(0x90ff90, 0.18).setDepth(99990);
    this.say();
  }
  say(extra = '') {
    const K = roads.KINDS[this.kind];
    emit('toast', { text: `${extra}規劃道路：${K.name}（每格 ${roads.costText(this.kind)}，走路快 ${Math.round(K.bonus * 100)}%）。走到要鋪的地方按 Enter，Backspace 拆掉，Q 換路種，Esc 結束。` });
  }
  next() { const o = roads.ORDER; this.kind = o[(o.indexOf(this.kind) + 1) % o.length]; this.say(); }
  lay() {
    const [tx, ty] = this.feet(), why = roads.lay(tx, ty, this.kind, this.why(tx, ty, this.kind));
    if (why) emit('toast', { text: why });
  }
  take() { const [tx, ty] = this.feet(); if (!roads.remove(tx, ty)) emit('toast', { text: '這格沒有你鋪的路（石板主幹道是固定的）。' }); }
  update() {
    if (!this.planning || !this.ghost) return;
    const [tx, ty] = this.feet(), bad = this.why(tx, ty, this.kind) || (roads.canPay(this.kind) ? '' : 'pay');
    const col = bad ? 0xff7070 : 0x90ff90;
    this.ghost.setPosition(tx * T, ty * T).setStrokeStyle(1, col).setFillStyle(col, 0.18);
  }
  end(say) { this.planning = false; this.ghost?.destroy(); this.ghost = null; if (say) emit('toast', { text: `道路規劃結束。你鋪的路一共 ${roads.count()} 格。` }); }
  // walking-speed bonus at (x, y): a laid tile, else the painted stone main road
  speed(x, y) { return roads.bonus(x, y) || (this.s.mainRoadAt?.(x, y) || this.s.pavedAt?.(x, y) ? roads.MAIN_BONUS : 0); } // V2 Sprint 7.4: no flicker between the stones
}
