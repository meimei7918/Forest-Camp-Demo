// V2: what the regional sites (core/sites.js) put into the world.
//   Every placed site: its building (a ruin until repaired, then the built art; same collision box), an E spot at the door, the
//   resident by the door once staffed, and discovery by walking close. The building's footprint is always clear of trees and
//   bushes (the house stands there); the site's `lot` (field, yard) is cleared by the 清理 step. Clearing is redone on every load
//   from the saved site state, so no extra save data: removed trees are not felled trees and never regrow inside a lot.
//   Quarry (Sprint 3): rubble before clearing, the gatehouse, the mineral-map markers. Sprint 4: farm plots, hives (+ buffer
//   rings after project P03), the lost seed box by the meadow pond.
// Building art: Tiny Top-Down Village (Pixel-Deck), 1:1 like the lake's hut. Plots, crops, hives and the seed box are drawn in
// code (Canvas fillRect), like the well — no third-party art and no generative images.
import * as sites from '../core/sites.js';
import { SITES } from '../core/sites.js';
import * as P from '../core/siteprod.js';
import { unlocked as studyUnlocked } from '../core/studystore.js';
import { emit, on, listen } from '../core/events.js';
import { REGIONAL } from './people.js';
import * as P5 from '../core/siteprod5.js';
import { levelAt } from '../core/elevation.js';

// x = building centre, yb = bottom of the building art, npc = where the resident lives, lot = what 清理 clears [x0, y0, x1, y1]
// the snowline cairns of the ranger round: one on each elevation tier L1..L4 (core/elevation.js); the 4th counts from cabin Lv2
export const CAIRN_AT = [[2520, 496], [2488, 320], [2536, 208], [2720, 152]];
export const PLACE = {
  quarry: { x: 1300, yb: 498, npc: [1348, 516], rubble: [[1288, 494, 'f_rs3'], [1309, 497, 'f_rs2'], [1298, 503, 'f_rs2']], own: true },
  greenhouse: { x: 444, yb: 368, npc: [482, 384], lot: [380, 296, 520, 400], seedbox: [290, 392] },
  apiary: { x: 664, yb: 456, npc: [704, 470], lot: [596, 384, 736, 512], hives: [[606, 512], [724, 512]] },
  farm: { x: 2552, yb: 2040, npc: [2588, 2056], lot: [2598, 1962, 2776, 2078], plots: { x: 2620, y: 1996, dx: 42, dy: 50 } },
  mill: { x: 2944, yb: 2186, npc: [2902, 2196], lot: [2888, 2104, 3004, 2202] },
  // V2 Sprint 5: spots from a reachability scan of world.json (100x100 px walkable around each door, nearest to the region's lore pillar)
  ranger: { x: 2412, yb: 576, npc: [2448, 590], lot: [2368, 570, 2476, 620] },
  wizard: { x: 396, yb: 1296, npc: [432, 1310], lot: [352, 1290, 460, 1340] },
  herbalist: { x: 852, yb: 2016, npc: [890, 2030], lot: [808, 2010, 916, 2060] },
  mapmaker: { x: 1190, yb: 1272, npc: [1232, 1288], lot: [1146, 1266, 1250, 1300] }, // V2 Sprint 6: below the road south of the institute
  fortune: { x: 1090, yb: 940, npc: [1132, 954], lot: [1046, 934, 1150, 970] }, // V2 Sprint 6; DEMO 2026-12-14: now on the raised L1 terrace (tools/demo/patch-fortune-terrace.mjs)
  guard: { x: 1692, yb: 1776, npc: [1728, 1790], lot: [1648, 1770, 1756, 1820] },
  caravan: { x: 1900, yb: 1896, npc: [1944, 1910], lot: [1856, 1890, 1964, 1940] },
};
const inside = (x, y, r) => x > r[0] && x < r[2] && y > r[1] && y < r[3];
const CROP_COL = { wheat: ['#7fb050', '#c8b048', '#e8c84a'], berry: ['#5f9a4a', '#4f8a40', '#d0384a'] };

export class SiteWorld {
  constructor(scene) {
    this.scene = scene; this.art = {}; this.rub = {}; this.who = {}; this.marks = []; this.tg = {}; this.cleared = {}; this.plotIt = []; this.hiveIt = []; this.rings = null; this.box = null;
    this.textures();
    this.draw();
    listen('camp:site', () => this.draw());
    listen('camp:studyunlock', () => this.draw());
    on('interact', ({ id }) => this.interact(id));
  }
  placeOf(id) { return PLACE[id]; }

  textures() {
    const s = this.scene, mk = (key, w, h, fn) => { if (s.textures.exists(key)) return; const c = s.textures.createCanvas(key, w, h), g = c.getContext('2d'); fn((x, y, ww, hh, col) => { g.fillStyle = col; g.fillRect(x, y, ww, hh); }); c.refresh(); };
    mk('plot_soil', 30, 18, px => { px(2, 3, 26, 13, '#5a3d27'); px(1, 5, 28, 9, '#6b4a2f'); for (let x = 4; x < 27; x += 6) px(x, 6, 3, 7, '#4a3220'); });
    for (const [crop, col] of Object.entries(CROP_COL)) for (let st = 0; st < 3; st++) mk(`crop_${crop}_${st}`, 28, 22, px => {
      const h = [5, 10, 15][st];
      for (let x = 4; x < 25; x += 6) { px(x + 1, 20 - h, 2, h, col[0]); px(x, 20 - h + 2, 1, 3, col[0]); px(x + 3, 20 - h + 4, 1, 3, col[0]); }
      if (st === 2) for (let x = 4; x < 25; x += 6) { if (crop === 'wheat') px(x, 20 - h - 3, 4, 5, col[2]); else { px(x, 20 - h + 1, 3, 3, col[2]); px(x + 2, 20 - h + 6, 3, 3, col[2]); } }
      if (st === 1) for (let x = 4; x < 25; x += 6) px(x, 20 - h, 4, 3, col[1]);
    });
    mk('plot_drop', 7, 9, px => { px(2, 0, 3, 2, '#4aa3df'); px(1, 2, 5, 5, '#4aa3df'); px(2, 3, 2, 2, '#bfe6ff'); px(2, 7, 3, 1, '#2b6f9a'); });
    mk('hive_box', 14, 18, px => { px(1, 16, 12, 2, '#00000040'); px(2, 4, 10, 12, '#c98a2b'); px(2, 7, 10, 1, '#8a5a1e'); px(2, 11, 10, 1, '#8a5a1e'); px(1, 2, 12, 3, '#7a4a20'); px(6, 13, 2, 2, '#2a1a0a'); px(3, 5, 2, 1, '#e8b860'); });
    mk('cairn', 14, 16, px => { px(1, 14, 12, 2, '#00000040'); px(2, 10, 10, 5, '#7d7f86'); px(3, 6, 8, 5, '#9a9ca3'); px(4, 2, 6, 5, '#b4b6bc'); px(5, 0, 4, 3, '#c9cbd0'); px(3, 11, 3, 1, '#5d5f66'); px(7, 7, 3, 1, '#6d6f76'); px(6, 1, 2, 1, '#e8eaee'); });
    mk('seedbox', 12, 10, px => { px(0, 8, 12, 2, '#00000040'); px(1, 2, 10, 7, '#8a5a32'); px(1, 1, 10, 2, '#b07a44'); px(5, 4, 2, 2, '#e0c060'); px(2, 6, 8, 1, '#6b4426'); });
  }

  // take natural objects out of a rectangle (no reward, nothing saved: redone on every load from the site state)
  clearRect(r, kinds = ['tree', 'bush', 'stump', 'rock', 'flower', 'herb', 'mushroom', 'stones'], pred = () => true) {
    const s = this.scene;
    const drop = t => { if (t.rect) { s.walls.remove(t.rect, true, true); t.rect = null; } if (t.o?.collide) s.unbucket(t.o.collide); t.img?.destroy(); t.gone = true; };
    const hit = t => kinds.includes(t.kind) && inside(t.x, t.o ? t.o.yb : t.y, r) && pred(t);
    for (const t of s.targets.filter(hit)) { drop(t); s.targets.splice(s.targets.indexOf(t), 1); if (t.f && s.felled?.includes(t.f)) { s.felled.splice(s.felled.indexOf(t.f), 1); s.saveResources?.(); } }
    for (const arr of [s.trees, s.rocks, s.flowers, s.plantSpots]) if (arr) for (let i = arr.length - 1; i >= 0; i--) if (arr[i].gone || hit(arr[i])) { if (!arr[i].gone) drop(arr[i]); arr.splice(i, 1); }
    // ground decoration (small painted flowers and grass tufts, atlas frames d_*): not interactive, simply not drawn here
    if (kinds.includes('flower')) for (const c of s.children.list.filter(c => c.type === 'Image' && c.texture?.key === 'atlas' && String(c.frame?.name).startsWith('d_') && inside(c.x, c.y, r))) c.destroy();
  }

  draw() {
    const s = this.scene;
    for (const [id, p] of Object.entries(PLACE)) {
      const d = SITES[id], st = sites.state(id), built = sites.atLeast(id, 'repaired');
      if (id === 'quarry') { this.quarry(p, d, st); continue; }
      const key = `bld-r-${built ? d.art.built : d.art.ruin}`;
      if (!this.cleared[`${id}:foot`] && s.textures.exists(key)) { // the building always stands: its footprint is clear from the start
        const w = s.textures.get(key).getSourceImage().width, h = s.textures.get(key).getSourceImage().height;
        p.w = w; p.h = h; this.clearRect([p.x - w / 2 - 4, p.yb - h * 0.55, p.x + w / 2 + 4, p.yb + 10]);
        // trees standing in front whose crown would hide the house (base below the door, top above the eaves)
        this.clearRect([p.x - w / 2 - 26, p.yb, p.x + w / 2 + 26, p.yb + 80], ['tree', 'bush'], t => t.o.yb - (t.o.h || 0) < p.yb - 12);
        // V2 Sprint 5: big trees further in front whose crown still reaches over the house or the resident's spot (the south has 230-px oaks)
        const over = (t, [x0, y0, x1, y1]) => t.x + (t.o.w || 0) / 2 > x0 && t.x - (t.o.w || 0) / 2 < x1 && t.o.yb - (t.o.h || 0) < y1 && t.o.yb > y0;
        const house = [p.x - w / 2, p.yb - h, p.x + w / 2, p.yb], spot = p.npc ? [p.npc[0] - 14, p.npc[1] - 30, p.npc[0] + 14, p.npc[1] + 2] : house;
        this.clearRect([p.x - w / 2 - 160, p.yb - 40, p.x + w / 2 + 160, p.yb + 260], ['tree'], t => (t.o.yb > p.yb && over(t, house)) || (t.o.yb > spot[3] && over(t, spot)));
        this.cleared[`${id}:foot`] = 1;
        const wall = [p.x - w / 2 + 6, p.yb - 22, p.x + w / 2 - 6, p.yb - 3]; s.solid(...wall); s.bucketBox?.(wall);
        this.tg[id] = { kind: 'tag', id: `site:${id}`, label: '', x: p.x, y: p.yb + 8, range: 30 }; s.targets.push(this.tg[id]);
      }
      if (p.lot && sites.atLeast(id, 'cleared') && !this.cleared[`${id}:lot`]) { this.clearRect(p.lot); this.cleared[`${id}:lot`] = 1; if (st === 'cleared') s.chips?.(p.x, p.yb, [0x6b4a2b, 0x7fb36a], 12); }
      const want = built ? 'built' : 'ruin';
      if (this.art[id]?.k !== want && s.textures.exists(key)) {
        const old = this.art[id]?.img, img = s.add.image(p.x, p.yb, key).setOrigin(0.5, 1).setDepth(p.yb);
        if (old) { img.setAlpha(0); s.tweens.add({ targets: img, alpha: 1, duration: 900, onComplete: () => old.destroy() }); }
        this.art[id] = { k: want, img };
      }
      if (this.tg[id]) this.tg[id].label = built ? d.name : d.ruinName;
      this.settle(id, p, d);
    }
    this.farm(); this.apiary(); this.seedbox(); this.minerals(); this.cairns();
  }

  settle(id, p, d) {
    const s = this.scene;
    if (sites.state(id) === 'staffed' && !this.who[id] && s.people && d.npc.existing) { this.who[id] = s.people.adopt(d.npc.id, p.npc[0], p.npc[1], { x: p.x, y: p.yb + 4 }); return; } // V2 Sprint 5: 老周 settles
    if (id === 'caravan') { if (sites.state(id) === 'staffed' && !this.who[id] && s.people) { const def = REGIONAL.find(x => x.id === 'caravan'); this.who[id] = s.people.visit(def, p.npc[0], p.npc[1], () => P5.visiting(), { x: p.x, y: p.yb + 4 }); } return; }
    if (sites.state(id) === 'staffed' && !this.who[id] && s.people) {
      const def = REGIONAL.find(x => x.id === d.npc.id);
      if (def) this.who[id] = s.people.settle(def, p.npc[0], p.npc[1], { x: p.x, y: p.yb + 4 }); // lives here; evenings indoors
    }
  }

  quarry(p, d, st) {
    const s = this.scene, id = 'quarry';
    const rubble = !sites.atLeast(id, 'cleared');
    if (rubble && !this.rub[id]) this.rub[id] = p.rubble.filter(([, , f]) => s.map.frames[f]).map(([x, y, f]) => s.add.image(x, y, 'atlas', f).setOrigin(0.5, 1).setDepth(y));
    if (!rubble && this.rub[id]) { this.rub[id].forEach(i => i.destroy()); this.rub[id] = null; s.chips?.(p.x, p.yb, [0x8a8a8a, 0x6a5a4a], 12); }
    if (sites.atLeast(id, 'repaired') && !this.art[id] && s.textures.exists(`bld-r-${d.art.built}`)) {
      const img = this.art[id] = s.add.image(p.x, p.yb, `bld-r-${d.art.built}`).setOrigin(0.5, 1).setDepth(p.yb).setAlpha(0);
      s.tweens.add({ targets: img, alpha: 1, duration: 900 });
      // V2 Sprint 4 review: one block from the cliff foot to the front wall. The old open gate (x±9) led into a walkable strip
      // between the cliff and the back wall, where the hero was drawn behind the roof. The E spot stays in front (yb+8, range 30).
      const r = [p.x - 38, p.yb - 22, p.x + 38, p.yb - 2], back = [p.x - 52, p.yb - 38, p.x + 52, p.yb - 21];
      s.solid(...r); s.bucketBox?.(r); s.solid(...back); s.bucketBox?.(back);
    }
    this.settle(id, p, d);
    const t = s.targets.find(x => x.kind === 'tag' && x.id === d.tag);
    if (t) t.label = sites.atLeast(id, 'repaired') ? d.name : d.ruinName;
  }

  // ---- farm plots: soil once the field is cleared; usable once 禾生 works there ----------------------------------------------
  farm() {
    const s = this.scene, p = PLACE.farm; if (!sites.atLeast('farm', 'cleared')) return;
    const n = sites.atLeast('farm', 'staffed') ? P.plotCap() : 4;
    while (this.plotIt.length < n) {
      const i = this.plotIt.length, x = p.plots.x + (i % 4) * p.plots.dx, y = p.plots.y + Math.floor(i / 4) * p.plots.dy;
      const soil = s.add.image(x, y, 'plot_soil').setOrigin(0.5, 0.8).setDepth(y - 20);
      const crop = s.add.image(x, y + 2, 'crop_wheat_0').setOrigin(0.5, 1).setDepth(y).setVisible(false);
      const drop = s.add.image(x + 12, y - 16, 'plot_drop').setDepth(y + 1).setVisible(false);
      const it = { kind: 'tag', id: `farm:${i}`, label: '', x, y: y - 2, range: 18, soil, crop, drop, i };
      this.plotIt.push(it); s.targets.push(it);
    }
    const on = sites.atLeast('farm', 'staffed'), ps = P.plots(), seed = sites.data('farm').seed || 'wheat';
    for (const it of this.plotIt) {
      const pl = ps[it.i], c = pl && P.CROPS[pl.crop];
      if (pl) { const stage = P.ripe(pl) ? 2 : pl.grow >= P.needDays(pl) / 2 ? 1 : 0; it.crop.setTexture(`crop_${pl.crop}_${stage}`).setVisible(true); } else it.crop.setVisible(false);
      it.drop.setVisible(!!pl && !pl.wat && !P.ripe(pl));
      it.label = !on ? '' : !pl ? `種${P.CROPS[seed].name}（${P.CROPS[seed].fee} 幣）` : P.ripe(pl) ? `收成${c.name}` : !pl.wat ? '澆水' : `${c.name}・還要 ${P.needDays(pl) - pl.grow} 天`;
    }
  }

  // ---- hives: two default spots by the house (their buffers overlap — project P03 is how you do better) ----------------------
  apiary() {
    const s = this.scene, p = PLACE.apiary; if (!sites.atLeast('apiary', 'staffed')) return;
    const { flowers, trees } = meadowPts(s);
    if (!P.hives().length) P.setHives(P.assign(p.hives.map(([x, y]) => { const q = (s.drySpot || s.freeSpot).call(s, x, y, 6); return { x: q[0] ?? q.x ?? x, y: q[1] ?? q.y ?? y }; }), flowers, trees));
    const hs = P.hives(), fresh = P.assign(hs, flowers, trees);
    if (fresh.some((h, i) => h.f !== hs[i].f || h.t !== hs[i].t)) { hs.forEach((h, i) => { h.f = fresh[i].f; h.t = fresh[i].t; }); sites.persist(); }
    this.hiveIt.forEach(it => { it.img.destroy(); s.targets.splice(s.targets.indexOf(it), 1); }); this.hiveIt = [];
    hs.forEach((h, i) => { const img = s.add.image(h.x, h.y, 'hive_box').setOrigin(0.5, 1).setDepth(h.y); const it = { kind: 'tag', id: `hive:${i}`, label: '', x: h.x, y: h.y - 2, range: 18, img }; this.hiveIt.push(it); s.targets.push(it); });
    const wait = P.honeyWaiting(); this.hiveIt.forEach(it => { it.label = wait ? `收蜜（${wait} 罐）` : '蜂箱'; });
    this.rings?.destroy(); this.rings = null;
    if (P.planDone()) { const g = this.rings = s.add.graphics().setDepth(3); g.lineStyle(1, 0xffe08a, 0.45); hs.forEach(h => g.strokeCircle(h.x, h.y - 4, P.HIVE_R)); }
  }

  // ---- the lost seed box (an exploration clue: appears once the greenhouse is repaired) ---------------------------------------
  seedbox() {
    const s = this.scene, want = sites.atLeast('greenhouse', 'repaired') && !sites.flag('seedbox');
    if (want && !this.box) {
      const [x0, y0] = PLACE.greenhouse.seedbox, q = (s.drySpot || s.freeSpot).call(s, x0, y0, 6), x = q[0] ?? q.x ?? x0, y = q[1] ?? q.y ?? y0;
      const img = s.add.image(x, y, 'seedbox').setOrigin(0.5, 1).setDepth(y);
      const tw = s.tweens.add({ targets: img, y: y - 2, duration: 700, yoyo: true, repeat: -1 });
      this.box = { img, tw, t: { kind: 'tag', id: 'seedbox', label: '撿起種子盒', x, y: y - 2, range: 18 } }; s.targets.push(this.box.t);
    }
    if (!want && this.box) { this.box.tw.stop(); this.box.img.destroy(); s.targets.splice(s.targets.indexOf(this.box.t), 1); this.box = null; }
  }

  minerals() { // the mineral map (Chain A): a steady marker over every ore deposit rock that is still standing
    const s = this.scene;
    if (studyUnlocked('mineralMap') && !this.marks.length) for (const r of s.rocks || []) if (r.vein) this.marks.push({ r, g: s.add.text(r.x, r.y - 22, '◆', { fontSize: '7px', color: '#7fd8ff', stroke: '#0d1a22', strokeThickness: 2 }).setOrigin(0.5).setDepth(r.y + 40) });
  }

  interact(id) {
    if (!id) return;
    if (id.startsWith('farm:')) {
      if (!sites.atLeast('farm', 'staffed')) return emit('toast', { text: '田地清好了。等農舍修好、禾生回來，就能種東西。' });
      const i = +id.slice(5), pl = P.plots()[i];
      if (!pl) { const seed = sites.data('farm').seed || 'wheat', r = P.plant(i, seed, true); emit('toast', { text: r.ok ? r.text : r.why }); }
      else if (P.ripe(pl)) { const r = P.harvest(i); if (r) { emit('toast', { text: `收成${r.name}：${r.n} 個。` });} }
      else if (!pl.wat) { P.water(i); emit('toast', { text: '澆好了。明天早上它會長一天。' }); }
      else emit('toast', { text: `今天澆過了，還要 ${P.needDays(pl) - pl.grow} 天。` });
      return this.farm();
    }
    if (id.startsWith('hive:')) {
      const wait = P.honeyWaiting();
      if (!wait) return emit('toast', { text: '蜂箱裡還沒有蜜。蜂只採範圍內的花；冬天不產蜜。' });
      const g = P.collectHoney(); if (!Object.keys(g).length) return this.apiary(); emit('toast', { text: `收到：${Object.entries(g).map(([k, n]) => `${k === 'beeswax' ? '蜂蠟' : { honey: '普通蜂蜜', wild_honey: '野花蜂蜜', forest_honey: '森林蜂蜜' }[k]} ×${n}`).join('、')}。` });
      return this.apiary();
    }
    if (id.startsWith('cairn:')) {
      const i = +id.slice(6), [x, y] = CAIRN_AT[i], r = P5.observe(i, levelAt(this.scene.map, x, y), x);
      emit('toast', { text: r.ok ? r.text : r.why }); return this.cairns();
    }
    if (id === 'seedbox') {
      if (sites.setFlag('seedbox')) emit('toast', { text: '池塘邊的草叢裡卡著一個木盒，裡面整整齊齊排著一包包種子，盒蓋寫著「芙」。拿去溫室給芙蘿吧。' });
      return this.seedbox();
    }
  }

  // V2 Sprint 5: the cairns stand from the start (old stone piles); they only count once the cabin is repaired (core/siteprod5.js)
  cairns() {
    const s = this.scene; this.cairnIt ||= [];
    if (!this.cairnIt.length) CAIRN_AT.forEach(([x, y], i) => {
      if (!this.cleared[`cairn${i}`]) { this.clearRect([x - 12, y - 14, x + 12, y + 8]); this.cleared[`cairn${i}`] = 1; }
      const img = s.add.image(x, y, 'cairn').setOrigin(0.5, 1).setDepth(y); s.solid(x - 5, y - 4, x + 5, y);
      const t = { kind: 'tag', id: `cairn:${i}`, label: '', x, y: y + 6, range: 22 }; s.targets.push(t); this.cairnIt.push({ img, t });
    });
    const seen = P5.roundToday(), on = sites.atLeast('ranger', 'repaired');
    this.cairnIt.forEach(({ img, t }, i) => { t.label = !on ? '舊路標' : i >= P5.cairnCount() ? '路標（小屋 Lv2 後觀測）' : seen[i] ? `路標 ${i + 1}（今天記過了）` : `觀測路標 ${i + 1}`; img.setTint(on && seen[i] ? 0xd8e8ff : 0xffffff); });
  }

  // discovery: walking close to a hidden site finds it (the ruin is visible before; this is when its story starts)
  update() {
    for (const m of this.marks) m.g.setVisible(!m.r.gone);
    const h = this.scene.hero; if (!h || (this.tick = (this.tick || 0) + 1) % 20) return;
    for (const [id, p] of Object.entries(PLACE)) if (id !== 'quarry' && sites.state(id) === 'hidden' && Math.hypot(h.x - p.x, h.y - p.yb) < 110) {
      if (sites.discover(id)) emit('toast', { text: `發現：${SITES[id].ruinName}。${SITES[id].story.discovered}` });
    }
  }
}

export function meadowPts(s) {
  const m = (x, y) => s.regionAtXY(x, y) === 0;
  return { flowers: (s.flowers || []).filter(f => m(f.cx, f.cy)).map(f => [f.cx, f.cy]), trees: (s.trees || []).filter(t => m(t.x, t.o.yb)).map(t => [t.x, t.o.yb]) };
}
