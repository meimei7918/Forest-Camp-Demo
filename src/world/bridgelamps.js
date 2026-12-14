// V2 Sprint 7 (GDD 照明: 橋梁可升級燈): a lamp mount at one head of every bridge. The bridges are the map's crossing cells
// ('b' in map.grid), grouped; the pier to Star Sand Island is left out (no island work this sprint).
// E on a mount with a street lamp in the bag stands it there (a normal LightGear street lamp, saved in forest-camp.torches,
// weatherproof, E on it takes it back as usual). The mount itself is not saved: it is free whenever no lamp stands on it.
// Art: a 6×3 px stone plinth drawn here (procedural), so the spot can be found by day.
import { emit, on } from '../core/events.js';
import * as inv from '../core/inventory.js';

// mount candidates around a bridge box [x0, y0, x1, y1]: beside each end, then above / below
const ENDS = ([x0, y0, x1, y1]) => { const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; return [[x0 - 12, y1 + 4], [x1 + 12, y1 + 4], [x0 - 14, cy], [x1 + 14, cy], [x0 - 22, y1 + 10], [x1 + 22, y1 + 10], [cx - 20, y0 - 12], [cx + 20, y1 + 14]]; };
// bridge boxes from the crossing cells of the walk grid
export function bridgeBoxes(map) {
  const T = map.tile, cl = [];
  map.grid.forEach((row, r) => { for (let c = 0; c < row.length; c++) if (row[c] === 'b') { let k = cl.find(q => q.some(([a, b]) => Math.abs(a - r) <= 1 && Math.abs(b - c) <= 1)); if (!k) cl.push(k = []); k.push([r, c]); } });
  const pier = map.gates?.pier?.deck;
  return cl.map(q => { const rs = q.map(p => p[0]), cs = q.map(p => p[1]); return [Math.min(...cs) * T, Math.min(...rs) * T, (Math.max(...cs) + 1) * T, (Math.max(...rs) + 1) * T]; })
    .filter(([x0, y0, x1, y1]) => !(pier && x1 > pier.x && x0 < pier.x + pier.w && y1 > pier.y - 8 && y0 < pier.y + pier.h + 8));
}

export class BridgeLamps {
  constructor(scene, gear) {
    this.s = scene; this.gear = gear; this.list = [];
    if (!scene.textures.exists('lampbase')) { const c = scene.textures.createCanvas('lampbase', 6, 3), g = c.getContext(); g.fillStyle = '#6f6a60'; g.fillRect(0, 0, 6, 3); g.fillStyle = '#9b958a'; g.fillRect(1, 0, 4, 1); c.refresh(); }
    bridgeBoxes(scene.map).forEach((box, i) => {
      const p = ENDS(box).map(([x, y]) => ({ x: Math.round(x), y: Math.round(y) })).find(q => this.ok(q.x, q.y)); if (!p) return;
      const it = { kind: 'tag', id: `bridgelamp:${i}`, label: '橋頭燈座（E：裝路燈）', x: p.x, y: p.y - 4, range: 16, px: p.x, py: p.y };
      it.base = scene.add.image(p.x, p.y, 'lampbase').setOrigin(0.5, 1).setDepth(p.y - 1);
      this.list.push(it); scene.targets.push(it);
    });
    on('interact', ({ id }) => { const it = this.list.find(l => l.id === id); if (it) this.fit(it); });
  }
  ok(x, y) { const s = this.s; return !s.waterAt?.(x, y) && !s.waterAt?.(x, y - 10) && !s.wetAt?.(x, y) && !s.blocked(x, y, 3) && !s.protectedAt?.(x, y, 2); }
  lampAt(it) { return this.gear.list.find(l => Math.abs(l.img.x - it.px) < 3 && Math.abs(l.img.y - it.py) < 3); }
  fit(it) {
    if (this.lampAt(it)) return emit('toast', { text: '這個燈座已經有燈了。' });
    if (inv.count('streetlamp') <= 0) return emit('toast', { text: '橋頭燈座：要一盞路燈。雷恩的正式工坊可以做防風路燈（工作台 → 製作），火把也能用綜合試煉升級。' });
    inv.remove({ streetlamp: 1 }); this.gear.add(it.px, it.py, 'street'); this.gear.save();
    emit('toast', { text: '橋頭的路燈立起來了，雨天也會亮。' });
  }
}
