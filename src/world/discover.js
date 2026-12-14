// FC-FINAL-013 野外發現: small habitat-linked discoveries that appear somewhere in the wild every day (reasons to leave camp).
//   菇圈 a fairy ring of mushrooms under trees · 稀有花叢 a patch of rare flowers in a meadow or clearing · 露出的礦脈 an exposed
//   ore vein on rocky ground · 旅人的藏物 a traveller's small cache in a clearing far from camp · 觀察點 a place to stop and
//   observe the landscape (a short ecological note, a little XP).
// Rules: each kind only in its habitats (FC-012 habitat layer); only in regions the player may already enter (level / permits),
// not in the camp region (except 菇圈 / 稀有花叢 / 觀察點 on its wild outskirts, ≥ 380 px from the campfire, so there is something
// to find before the first region opens) and never on the island; only where you can walk from the campfire NOW (closed bridges / rockfall are walls,
// the same raster as the survey guide); not on water or collision. Placement is seeded by the day number (reproducible). Each
// discovery can be claimed once (forest-camp.discover remembers today's claims), no trial is asked, nothing is lost. They are
// NOT drawn on the map table: you find them by exploring, helped by a small glint and a hint when you come close.
import { emit, listen } from '../core/events.js';
import * as inv from '../core/inventory.js';
import { canKeep } from '../core/storage.js';
import { gain as gainXP } from '../core/progress.js';
import { clock } from '../core/clock.js';
import { HAB } from '../core/habitat.js';
import { REQ, met } from '../core/regions.js';
import { reachField } from '../core/surveyguide.js';
import { closeGates } from '../core/surveyguide.js';
import { buildRaster } from '../core/siteplan.js';

const KEY = 'forest-camp.discover';
let st = { v: 1, day: 0, taken: [], total: {}, notes: {} };
try { st = { ...st, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* first run */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode */ } };
export const stats = () => ({ total: { ...st.total }, notes: Object.keys(st.notes).length, today: st.day === clock.day ? st.taken.length : 0 });

export const KINDS = {
  fairy: { name: '菇圈', verb: '查看菇圈', habs: ['forest', 'edge'], n: 2, camp: true, far: 260, reward: [['mushroom', 3]], bonus: [['herb', 1, 0.5]], xp: 1,
    hint: '空氣裡有潮濕的蘑菇味，附近的樹下好像長了什麼。', found: '一圈蘑菇圍成了「仙女環」：菌絲在地下往外長，蘑菇就一圈圈冒出來。' },
  bloom: { name: '稀有花叢', verb: '看看花叢', habs: ['flower', 'glade', 'meadow'], n: 2, camp: true, far: 260, reward: [['flower', 2], ['foxglove', 1]], xp: 1,
    hint: '風裡有一陣特別的花香。', found: '開闊、陽光充足的草地上，毛地黃開成了一叢。' },
  vein: { name: '露出的礦脈', verb: '敲敲礦脈', habs: ['rocky', 'alpine'], n: 1, far: 300, reward: [['ore', 2], ['stone', 2]], bonus: [['crystal', 1, 1, 2]], xp: 1,
    hint: '岩壁上有東西反光。', found: '風化把岩石剝開，裡面的礦脈露出來了。' },
  cache: { name: '旅人的藏物', verb: '翻開藏物', habs: ['glade', 'edge', 'meadow'], n: 1, far: 700, reward: [['coin', 40]], bonus: [['berry', 3, 0.5], ['wood', 3, 0.5]], xp: 2,
    hint: '樹根旁的土好像被翻過，有人在這裡藏過東西？', found: '以前的旅人把補給藏在這裡，還留著一些。' },
  watch: { name: '觀察點', verb: '停下來觀察', habs: ['riparian', 'marsh', 'wet-meadow', 'rocky', 'alpine', 'edge'], n: 2, camp: true, far: 260, reward: [], xp: 3,
    hint: '這裡視野很好，可以停下來看看四周。', found: '' },
};
const NOTE = {
  riparian: '河岸林：樹根抓住河岸的土，水邊比較涼，也比較濕。', marsh: '沼澤：水淺、流得慢，香蒲和莎草長得密，青蛙和水鳥在這裡找食物。',
  'wet-meadow': '濕草甸：地下水離地面很近，草長得茂盛，但樹長不起來。', rocky: '岩地：土很薄，只有耐旱的小草和苔蘚能在石縫裡生長。',
  alpine: '高山雪地：風大、冷，植物都長得很矮，貼著地面躲風。', edge: '林緣：森林和草地的交界，陽光和遮蔭都有，動物最常在這裡出沒。',
};
const ORDER = ['fairy', 'bloom', 'vein', 'cache', 'watch'];
const mulberry = a => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const SPRITE = { fairy: ['atlas', 'f_mushcc'], bloom: ['atlas', 'o0393'], vein: ['atlas', 'f_rm1'], cache: ['chest-1', null], watch: ['atlas', 'f_flat'] };

export class Discoveries {
  constructor(scene) {
    this.s = scene; this.list = [];
    this.roll();
    listen('camp:newday', () => this.roll());
    // V2 Sprint 7.4: removed at shutdown — the scene's event emitter outlives scene.restart(), so old copies kept running near()
    this.tick = 0; const onUpdate = (t, dt) => { this.tick += dt; if (this.tick > 400) { this.tick = 0; this.near(); } };
    scene.events.on('update', onUpdate); scene.events.once('shutdown', () => scene.events.off('update', onUpdate));
  }
  clear() { for (const o of this.covered || []) if (o.active) o.setVisible(true); this.covered = []; for (const d of this.list) { d.img.destroy(); d.glint?.destroy(); const i = this.s.targets.indexOf(d); if (i >= 0) this.s.targets.splice(i, 1); } this.list = []; }
  // where today's discoveries are; exported for the tests (pure given the scene's world)
  places(day) {
    const s = this.s, h = s.habitat; if (!h) return [];
    const T = s.map.tile, rows = Math.round(s.map.height / T), rand = mulberry(day * 7919 + 13), sp = s.map.spawn;
    const open = r => r !== 4 && r !== 9 && (!REQ[r] || met(r));
    let field = null;
    try {
      const R = buildRaster({ grid: s.map.grid, biome: s.map.biome, tile: T, boxes: [...new Set([...s.coll.values()].flat())], pad: 5 });
      closeGates(R, Object.entries(s.sites || {}).filter(([, l]) => l && !l.opened).flatMap(([, l]) => l.map(e => e.site)));
      field = reachField(R, sp, r => r !== 9 && (!REQ[r] || met(r))); // the camp region is walkable, of course
    } catch (e) { return []; }
    const byHab = {}; for (let y = 0; y < rows; y++) for (let x = 0; x < h.W; x++) (byHab[HAB[h.code[y * h.W + x]].key] ||= []).push([x, y]);
    const out = [];
    const tall = (s.map.objects || []).filter(o => o.h >= 14 && o.yb); // FC-FINAL-014: tall map sprites, trees included (their whole crown, not 90 % of it)
    for (const kind of ORDER) {
      const K = KINDS[kind], pool = K.habs.flatMap(k => byHab[k] || []); if (!pool.length) continue;
      for (let n = 0, tries = 0; n < K.n && tries < 500; tries++) {
        const [tx, ty] = pool[Math.floor(rand() * pool.length)], x = tx * T + 4, y = ty * T + 6, reg = s.regionAtXY(x, y);
        const outskirts = reg === 4 && K.camp && Math.hypot(x - sp[0], y - sp[1]) >= 380; // early game: the camp region's wild edges
        if (!(open(reg) || outskirts) || Math.hypot(x - sp[0], y - sp[1]) < K.far || s.waterAt(x, y) || s.blocked(x, y, 12) || s.protectedAt?.(x, y, 14)) continue;
        if (out.some(d => Math.hypot(d.x - x, d.y - y) < 220) || s.targets.some(t => (t.kind === 'chest' || t.kind === 'survey') && Math.hypot(t.x - x, t.y - y) < 60)) continue;
        if (s.trees.some(t => Math.abs(t.x - x) < t.o.w / 2 + 6 && t.o.yb >= y && t.o.yb - y < t.o.h * 0.9)) continue; // not hidden behind a canopy
        if (y < 28 || x < 16 || x > s.map.width - 16 || y > s.map.height - 12) continue; // FC-FINAL-014: a sprite on the map edge is drawn half off the world
        if (tall.some(o => o.yb > y && o.yb - o.h < y - 2 && x > o.x - 6 && x < o.x + o.w + 6)) continue; // FC-FINAL-014: nor behind a sunflower, bush or rock drawn in front of it
        if (!field.ok(x, y)) continue;
        out.push({ id: `${day}:${kind}:${n}`, kind, x, y, reg, hab: HAB[h.at(x, y)].key }); n++;
      }
    }
    return out;
  }
  roll() {
    const s = this.s; this.clear();
    if (st.day !== clock.day) { st.day = clock.day; st.taken = []; save(); }
    for (const p of this.places(clock.day)) {
      if (st.taken.includes(p.id)) continue;
      const [tex, fr] = SPRITE[p.kind];
      const img = (fr ? s.add.image(p.x, p.y, tex, fr) : s.add.image(p.x, p.y, tex)).setOrigin(0.5, 1).setDepth(p.y);
      if (p.kind === 'cache') img.setTint(0xb8a080).setScale(0.8);
      const glint = s.add.particles(p.x, p.y - 8, 'spark', { lifespan: 700, speed: { min: 4, max: 10 }, scale: { start: 0.6, end: 0 }, alpha: { start: 0.9, end: 0 }, frequency: 1400, quantity: 1, tint: 0xfff2b0 }).setDepth(p.y + 1);
      const d = { ...p, img, glint, kind: 'discover', what: p.kind, label: KINDS[p.kind].verb, y: p.y - 4, py: p.y, range: 22, hinted: false };
      this.list.push(d); s.targets.push(d);
    }
    this.uncover();
  }
  // FC-FINAL-014: a grass tuft, sunflower or dead snag from the decor layers can still be drawn over a spot (those layers are
  // not map objects, and the habitat ground cover is laid out after the first roll). Hide just those decorations, never
  // anything you can gather or bump into; positions stay exactly as places() chose them.
  uncover() {
    const s = this.s; if (!this.list.length) return;
    const owned = new Set(s.targets.map(t => t.img).filter(Boolean));
    this.covered ||= [];
    for (const o of s.children.list) {
      if (o.type !== 'Image' || !o.visible || o.texture?.key !== 'atlas' || o.depth >= 9000 || owned.has(o) || o.body) continue;
      for (const d of this.list) {
        if (o.depth <= d.py || o.depth > d.py + 80 || Math.abs(o.x - d.x) > 90) continue;
        if (o.getBounds().contains(d.x, d.py - 5)) { o.setVisible(false); this.covered.push(o); break; }
      }
    }
  }
  near() {
    const h = this.s.hero; if (!h) return;
    for (const d of this.list) if (!d.hinted && Math.hypot(d.x - h.x, d.py - h.y) < 150) { d.hinted = true; emit('toast', { text: KINDS[d.what].hint }); }
  }
  open(d) {
    const K = KINDS[d.what], s = this.s;
    if (st.taken.includes(d.id)) return;
    const give = [...K.reward];
    for (const [id, n, p, reg] of K.bonus || []) if ((reg === undefined || reg === d.reg) && Math.random() < p) give.push([id, n]);
    const blocked = give.find(([id]) => id !== 'coin' && !canKeep(id));
    if (blocked) return emit('toast', { text: `背包和倉庫放不下${inv.ITEMS[blocked[0]] || blocked[0]}了，先整理一下再來（它會留在這裡到今天結束）。` });
    st.taken.push(d.id); st.total[d.what] = (st.total[d.what] || 0) + 1;
    let note = K.found;
    if (d.what === 'watch') { note = NOTE[d.hab] || '你停下來，記下這裡的地形、水和植物。'; st.notes[d.hab] = (st.notes[d.hab] || 0) + 1; }
    save();
    for (const [id, n] of give) { inv.add(id, n); s.add.text(d.x, d.py - 14, `+${n} ${inv.ITEMS[id] || id}`, { fontFamily: '"Noto Sans TC", sans-serif', fontSize: '7px', color: '#fff', stroke: '#14210f', strokeThickness: 2 }).setOrigin(0.5).setDepth(9900); }
    if (K.xp) gainXP(K.xp);
    emit('toast', { text: `發現：${K.name}（${HAB.find(x => x.key === d.hab)?.name || ''}）。${note}` });
    emit('discover', { kind: d.what, hab: d.hab, reg: d.reg });
    d.img.destroy(); d.glint?.destroy(); this.list = this.list.filter(x => x !== d); const i = s.targets.indexOf(d); if (i >= 0) s.targets.splice(i, 1);
  }
}
