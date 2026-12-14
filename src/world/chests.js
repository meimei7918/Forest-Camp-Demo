// 野外寶箱: wooden, iron and gold chests lie around the wild regions. V2 Sprint 6: 5 chests refresh each morning and all of them
// every 5th day (new place, new tier); opened chests stay visibly open until their slot refreshes (core/chestcycle.js).
// Opening one is a small free-to-fail trial; the further from camp, the better the chest and the more questions it asks, and
// the more chests you have opened in total the more questions every chest asks (up to 5). Some chests are keepsakes: they
// come home as a furniture piece (小物「寶箱（收藏）」, placed with Q in a room). Nothing is ever lost by failing or walking away.
import { loot as ledgerLoot } from '../learn/ledger.js';
import { emit, listen } from '../core/events.js';
import * as inv from '../core/inventory.js';
import { trial } from '../core/trial.js';
import { buyFree } from './freeplace.js';
import { registerMore } from '../core/achievements.js';
import { gain } from '../core/progress.js';
import { built } from '../core/storage.js';
import { chestSpecialty } from '../core/economy.js';
import * as pj from '../core/projects.js';
import { clock } from '../core/clock.js';
import { rng } from './zones.js';
import * as cyc from '../core/chestcycle.js';

const KEY = 'forest-camp.chests';
const SAFE = 320;
// chests per region: 0 花野 1 岩地礦場 2 雪山 3 暗影森林 4 營地(none) 5 東谷湖 6 沼澤 7 南野 8 果樹林
const PER = { 0: 3, 1: 2, 2: 2, 3: 3, 4: 2, 5: 2, 6: 2, 7: 3, 8: 2 };
const ISLAND = 3; // the island's chests are placed by Island
const NAME = ['', '木', '鐵', '金'];
const rnd = (a, b) => a + Math.random() * (b - a);
// FC-FINAL-017: the day's chest layout is seeded by the game day, every chest has a stable id, and the ids opened today are
// saved (st.today). Before this, every page load re-rolled the chests with Math.random, so reloading the page refilled the
// chests that had just been opened (FC-016 audit: chest reload exploit). The morning re-roll is unchanged.
// V2 Sprint 6 (Master GDD CHEST-038): fixed chest SLOTS; 5 refresh each morning and all of them every 5th day (core/chestcycle.js).
// st.open = { 'slot@gen': day } opened chests (stay visibly opened until their slot refreshes); st.loot = { 'slot@gen': {item: n} }
// what did not fit when it was opened (kept in the chest, E to take). st.today (FC-017) is read once to carry over today's openings.
let st = { opened: 0, kept: 0, gold: 0, used: 0, today: { day: 0, ids: [] }, open: {}, loot: {} };
try { st = { ...st, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* first run */ }
st.open ||= {}; st.loot ||= {};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode */ } };
export const stats = () => st;
export const perDay = () => Object.values(PER).reduce((a, b) => a + b, 0) + ISLAND;
// the fixed slot list (order matters for the seeded daily picks): regional slots, 9 outpost slots, the island's
export const SLOTS = [...Object.entries(PER).flatMap(([reg, n]) => Array.from({ length: n }, (_, k) => `r${reg}:${k}`)), ...Array.from({ length: 9 }, (_, i) => `op:${i}`), ...Array.from({ length: ISLAND }, (_, i) => `isl:${i}`)];
// V2 Sprint 7.4: the 5 daily refreshes are drawn from the slots that always hold a chest (regions + island); an outpost's chest
// refreshes with the full refresh every 5th day
export const DAILY_POOL = SLOTS.map((id, i) => (id.startsWith('op:') ? -1 : i)).filter(i => i >= 0);
export const genOf = (day = clock.day) => Object.fromEntries(cyc.gens(day, SLOTS.length, DAILY_POOL).map((g, i) => [SLOTS[i], g]));
// FC-017 → Sprint 6: chests opened today under the old ids (same slot names) stay opened today
if (st.today?.day === clock.day && st.today.ids?.length) { const g = genOf(); for (const id of st.today.ids) if (g[id] && !st.open[`${id}@${g[id]}`]) st.open[`${id}@${g[id]}`] = clock.day; st.today.ids = []; }
export const spareChests = () => st.opened - st.used;
export const isOpened = key => !!st.open[key]; // V2 Sprint 6: 'slot@gen'
export function useChests(n) { if (spareChests() < n) return false; st.used += n; save(); return true; }
export const questionsFor = tier => Math.min(5, 1 + tier + Math.floor(st.opened / 8));

const LOOT = [ // [item, weight, base amount]
  ['wood', 2, 2], ['stone', 2, 2], ['berry', 2, 2], ['herb', 2, 2], ['mushroom', 2, 2], ['flower', 2, 2], ['wool', 1, 2], ['ore', 1, 1], ['egg', 1, 1],
];
// each region's chests lean towards that region's own material (see core/economy.js)
const pickLoot = reg => { const sp = chestSpecialty(reg), list = sp ? [...LOOT, [sp, 7, 2]] : LOOT; let r = Math.random() * list.reduce((a, l) => a + l[1], 0); for (const l of list) { if (r < l[1]) return l; r -= l[1]; } return list[0]; };

export class Chests {
  constructor(scene) {
    this.s = scene; this.list = []; this.busy = false;
    // REV2 2026-12-14: EPIC RPG World Village chests (assets/art/chest, loaded by CampScene as spritesheets epic-chest1..4).
    // chest-N = frame 0 (closed), chest-No = frame 8 (open). The procedural chests below stay as the fallback when the sheets are missing.
    for (let i = 1; i <= 3; i++) for (const open of [false, true]) {
      const key = `chest-${i}${open ? 'o' : ''}`, sh = `epic-chest${i}`; if (scene.textures.exists(key) || !scene.textures.exists(sh)) continue;
      const fr = scene.textures.getFrame(sh, open ? 8 : 0), t = scene.textures.createCanvas(key, fr.width, fr.height);
      t.getContext().drawImage(fr.source.image, fr.cutX, fr.cutY, fr.width, fr.height, 0, 0, fr.width, fr.height); t.refresh();
    }
    const cols = [['#6b4a2b', '#a8794a', '#e6be46'], ['#3b3f48', '#7a8494', '#d9dde6'], ['#8a6a14', '#e6be46', '#fff0a8']];
    cols.forEach(([d, m, l], i) => {
      for (const open of [false, true]) {
        const key = `chest-${i + 1}${open ? 'o' : ''}`; if (scene.textures.exists(key)) continue;
        const t = scene.textures.createCanvas(key, 18, 16), c = t.getContext();
        c.fillStyle = '#1c1a16'; c.fillRect(1, open ? 5 : 3, 16, open ? 11 : 13);
        c.fillStyle = d; c.fillRect(2, open ? 6 : 4, 14, open ? 9 : 11);
        c.fillStyle = m; c.fillRect(3, open ? 7 : 5, 12, open ? 7 : 9);
        c.fillStyle = d; c.fillRect(2, 9, 14, 1); // band
        c.fillStyle = l; c.fillRect(8, 8, 2, 3); // lock
        c.fillStyle = l; c.fillRect(2, open ? 6 : 4, 14, 1);
        if (open) { c.fillStyle = '#1c1a16'; c.fillRect(2, 1, 14, 4); c.fillStyle = d; c.fillRect(3, 2, 12, 2); c.fillStyle = '#fff6c8'; c.fillRect(4, 6, 10, 2); }
        t.refresh();
      }
    });
    this.roll();
    listen('camp:newday', () => this.roll());
    this.bigChest(); listen('camp:storagebuilt', () => this.bigChest());
  }

  // the warehouse: a big chest standing behind the toolbox at camp, once it has been made
  bigChest() {
    const s = this.s; if (this.big || !built()) return;
    const o = s.map.objects.find(o => o.tag === 'chest'); if (!o) return;
    if (!s.textures.exists('chest-big') && s.textures.exists('epic-chest4')) { // REV2: EPIC big chest (closed frame)
      const fr = s.textures.getFrame('epic-chest4', 0), t = s.textures.createCanvas('chest-big', fr.width, fr.height);
      t.getContext().drawImage(fr.source.image, fr.cutX, fr.cutY, fr.width, fr.height, 0, 0, fr.width, fr.height); t.refresh();
    }
    if (!s.textures.exists('chest-big')) {
      const t = s.textures.createCanvas('chest-big', 30, 24), c = t.getContext();
      c.fillStyle = '#1c1a16'; c.fillRect(0, 2, 30, 22); c.fillStyle = '#6b4a2b'; c.fillRect(1, 3, 28, 20); c.fillStyle = '#a8794a'; c.fillRect(2, 4, 26, 18);
      c.fillStyle = '#6b4a2b'; c.fillRect(1, 11, 28, 2); c.fillRect(7, 3, 2, 20); c.fillRect(21, 3, 2, 20); c.fillStyle = '#e6be46'; c.fillRect(1, 3, 28, 1); c.fillRect(13, 10, 4, 5); t.refresh();
    }
    this.big = s.add.image(o.x + o.w / 2 + 16, o.yb, 'chest-big').setOrigin(0.5, 1).setDepth(o.yb - 1);
  }

  clear() { for (const c of this.list) { c.img.destroy(); c.shadow.destroy(); const i = this.s.targets.indexOf(c); if (i >= 0) this.s.targets.splice(i, 1); } this.list = []; }

  // V2 Sprint 6: every slot shows the chest of its current generation; a slot refreshed this morning gets a new place and tier
  roll() {
    const s = this.s; this.clear();
    const sp = s.map.spawn, day = clock.day, g = genOf(day), c0 = cyc.cycleStart(day);
    // forget openings of chests that are gone (their slot has a newer generation)
    for (const k of Object.keys(st.open)) { const [slot, gen] = k.split('@'); if (g[slot] !== +gen) delete st.open[k]; }
    for (const k of Object.keys(st.loot)) { const [slot, gen] = k.split('@'); if (g[slot] !== +gen) delete st.loot[k]; }
    save();
    (s.island?.spots.chests || []).forEach((p, i) => { const id = `isl:${i}`, R = rng(g[id] * 104729 + 7 + i * 31); this.add(p[0], p[1], 2 + (R() < 0.3 ? 1 : 0), id, g[id], R() < 0.22); });
    for (const [reg, p] of Object.entries(pj.outposts())) { const id = `op:${reg}`; if (!(id in g)) continue; const Ro = rng(g[id] * 7349 + +reg), a = Ro() * 6.283, x = p[0] + Math.cos(a) * 34, y = p[1] + Math.sin(a) * 26; if (!s.blocked(x, y, 12)) this.add(Math.round(x), Math.round(y), +reg >= 2 ? 2 : 1, id, g[id], Ro() < 0.22); }
    for (const [reg, n] of Object.entries(PER)) for (let k = 0; k < n; k++) {
      const id = `r${reg}:${k}`, R = rng(g[id] * 104729 + 7 + SLOTS.indexOf(id) * 7919), rr = (a, b) => a + R() * (b - a);
      for (let tries = 0; tries < 300; tries++) {
        const x = rr(40, s.map.width - 40), y = rr(40, s.map.height - 40);
        if (s.regionAtXY(x, y) !== +reg || Math.hypot(x - sp[0], y - sp[1]) < (+reg === 4 ? 110 : SAFE) || s.blocked(x, y, 12) || s.waterAt(x, y) || this.onRoad(x, y) || this.hidden(x, y)) continue;
        const d = Math.hypot(x - sp[0], y - sp[1]);
        const tier = Math.min(3, (d > 1700 ? 3 : d > 900 ? 2 : 1) + (R() < 0.12 ? 1 : 0));
        this.add(Math.round(x), Math.round(y), tier, id, g[id], R() < 0.22); break;
      }
    }
    this.cycle = { day, c0 };
  }
  // GDD: no chests on roads (the road data layer, core/roads.js via scene.onRoad) and not fully hidden under a tree crown
  onRoad(x, y) { return !!this.s.onRoad?.(x, y, 10); }
  hidden(x, y) { return (this.s.trees || []).some(t => !t.gone && Math.abs(t.x - x) < (t.o.w || 0) * 0.35 && y < t.o.yb - 4 && y > t.o.yb - (t.o.h || 0) * 0.8); }

  add(x, y, tier, slot, gen, keep) {
    const s = this.s, key = `${slot}@${gen}`, opened = !!st.open[key], loot = st.loot[key];
    const shadow = s.add.image(x, y + 1, 'shadow').setTint(0x1c2a1c).setAlpha(0.3).setScale(1.2, 0.8);
    const img = s.add.image(x, y, `chest-${tier}${opened ? 'o' : ''}`).setOrigin(0.5, 1).setDepth(y);
    const c = { kind: 'chest', id: slot, key, gen, tier, keep, opened, reg: s.regionAtXY(x, y), img, shadow, x, y: y - 4, range: 22, label: '' };
    c.label = opened ? (loot ? `打開的寶箱（還有東西沒拿）` : '') : `${NAME[tier]}寶箱（${questionsFor(tier)} 題）${keep ? '・收藏款' : ''}`;
    this.list.push(c); if (!opened || loot) s.targets.push(c);
    return c;
  }

  async open(c) {
    if (c.opened) return this.takeLoot(c);
    if (this.busy) return; this.busy = true;
    const n = questionsFor(c.tier);
    const r = await trial({ key: `chest:${Date.now()}`, lock: `chest:${c.key}`, title: `${NAME[c.tier]}寶箱`, packs: [], n, hard: c.tier >= 2, note: '答對才打得開，沒有任何損失' });
    this.busy = false;
    if (!r.ok || !this.list.includes(c)) return emit('toast', { text: '寶箱還鎖著。想再試的時候再來，不會有任何損失。' });
    this.reward(c, r.mode);
  }
  // V2 Sprint 6: what did not fit stays in the opened chest until you have room (GDD: 滿包不能吞獎)
  async takeLoot(c) {
    const left = this.give(st.loot[c.key] || {});
    if (Object.keys(left).length) { st.loot[c.key] = left; save(); return emit('toast', { text: '還是放不下：背包和倉庫騰出空間再來拿。' }); }
    delete st.loot[c.key]; save(); const i = this.s.targets.indexOf(c); if (i >= 0) this.s.targets.splice(i, 1);
    emit('toast', { text: '寶箱裡剩下的東西都拿到了。' });
  }
  // give items as far as they fit; returns what is left over
  give(items) {
    const left = {};
    for (const [k, n] of Object.entries(items)) { const fit = Math.min(n, inv.roomFor(k)); if (fit > 0) inv.add(k, fit); if (n - fit > 0) left[k] = n - fit; }
    return left;
  }

  reward(c, mode) {
    const s = this.s, t = c.tier, ind = mode === 'independent', out = [];
    const coin = Math.round(rnd(14, 24) * t * t * (ind ? 1.3 : 1)), items = {};
    inv.add('coin', coin); out.push(`銅幣 ×${coin}`);
    for (let i = 0; i < t + 1; i++) { const [id, , base] = pickLoot(c.reg), k = Math.max(1, Math.round(base * (0.5 + t * 0.4))); items[id] = (items[id] || 0) + k; out.push(`${s.itemName(id)} ×${k}`); }
    const left = this.give(items);
    const frag = t - 1 + (ind ? 1 : 0) + (Math.random() < 0.4 ? 1 : 0);
    if (frag > 0) { const lt = ledgerLoot(frag); if (lt.frag) out.push(`靈感碎片 ×${lt.frag}`); if (lt.coin) { inv.add('coin', lt.coin); out.push(`銅幣 ×${lt.coin}（今天還沒學新東西，碎片換成銅幣）`); } } // V2 Sprint 6.1: shared ledger
    if (c.keep) { buyFree('home', 'fd_chest'); st.kept++; out.push('收藏款寶箱（小屋的小物，按 Q 擺放）'); }
    st.opened++; if (t === 3) st.gold++; st.open[c.key] = clock.day; if (Object.keys(left).length) st.loot[c.key] = left; save(); gain(2 + 2 * t);
    // the opened chest stays where it is, open, until its slot refreshes (GDD); it keeps an E spot only while loot is left in it
    c.opened = true;
    if (s.textures.exists(`epic-chest${t}`) && s.time?.addEvent) { let f = 0; s.time.addEvent({ delay: 70, repeat: 8, callback: () => { f++; if (f < 9) c.img.setTexture(`epic-chest${t}`, f); else c.img.setTexture(`chest-${t}o`); } }); } // REV2: lid opening animation, then the open still
    else c.img.setTexture(`chest-${t}o`);
    if (!st.loot[c.key]) s.targets.splice(s.targets.indexOf(c), 1); else c.label = '打開的寶箱（還有東西沒拿）';
    emit('toast', { text: `${NAME[t]}寶箱打開了！${out.join('、')}${Object.keys(left).length ? '。放不下的先留在寶箱裡，騰出空間再來拿。' : ''}` });
    emit('chestopened', {});
  }
}

registerMore([
  { id: 'ch_1', group: '探索', name: '第一個寶箱', desc: '打開一個野外寶箱', test: () => st.opened >= 1, reward: { coin: 30 } },
  { id: 'ch_10', group: '探索', name: '尋寶人', desc: '累計打開 10 個寶箱', test: () => st.opened >= 10, reward: { coin: 120, fragment: 3 }, prog: () => [Math.min(st.opened, 10), 10] },
  { id: 'ch_40', group: '探索', name: '寶箱獵人', desc: '累計打開 40 個寶箱', test: () => st.opened >= 40, reward: { coin: 400, title: '寶箱獵人' }, prog: () => [Math.min(st.opened, 40), 40] },
  { id: 'ch_gold', group: '探索', name: '金寶箱', desc: '打開一個金寶箱', test: () => st.gold >= 1, reward: { fragment: 5 } },
  { id: 'ch_keep', group: '探索', name: '寶箱收藏家', desc: '把收藏款寶箱帶回家', test: () => st.kept >= 1, reward: { coin: 80 } },
]);
