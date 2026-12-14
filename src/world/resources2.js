// DEMO 2026-12-14 REV2 resources: wild fruit trees by species, removable bushes by size, decorative boulders and the thinned
// rocky-region pebbles. Rules live here; CampScene.js only calls in (buildObjects, addTree, interact, labelOf, pluck,
// saveResources, loadResources, respawn). The layer (assets/maps/world/resources-rev2.json, made by tools/demo/resources-rev2.mjs)
// is keyed by each object's own position (x, yb) — the same identity as forest-camp.resources and forest-camp.cleared — so
// world.json, object ids and older saves are untouched. Without the layer file everything behaves as before (bushes still get
// sizes and can be cut, since that needs no map data).
//
// Approved rules used (docs/master-gdd/specs/WORLD-AND-TERRAIN.md 再生與事件, docs/DECISIONS.md D5):
//   D5: wild fruit trees cannot be chopped with an ordinary axe; renewable, harvested by season.
//   trees 2/3/5 days, rocks 2/3/4 (unchanged, CampScene TREE_NEED / ROCK_NEED); bushes rummaged 1–2× a day (unchanged).
// Every number marked BALANCE-TEST below is new in REV2 and only a starting value for a balance pass.
import { emit } from '../core/events.js';
import * as inv from '../core/inventory.js';
import { ITEMS } from '../core/inventory.js';
import { clock } from '../core/clock.js';
import { season, isWinter } from '../core/calendar.js';

// --- wild fruit trees ---------------------------------------------------------------------------------------------------
// days until a picked tree bears again: within the approved tree range (2–5 days), longer for the more valuable fruit
export const FRUIT_DAYS = { fruit: 2, apple: 3, pear: 3, orange: 4, peach: 5 }; // BALANCE-TEST
export const FRUIT_BASE = 2; // BALANCE-TEST: fruit per harvest
// the fruit's own season gives one more (same mapping as the player orchard, core/orchard.js FAV); oranges also bear in winter
export const FRUIT_SEASON = { apple: 'autumn', orange: 'winter', pear: 'autumn', peach: 'summer' }; // 野果 (fruit) already gets the existing summer / autumn gather bonus (core/season.js)
export const bears = sp => !isWinter() || sp === 'orange';
export const fruitYield = (sp, seasonId = season().id) => FRUIT_BASE + (FRUIT_SEASON[sp] === seasonId ? 1 : 0);

// --- bushes ----------------------------------------------------------------------------------------------------------------
// size from the sprite height: small sprigs (≤ 17 px, no collision), medium (23–32 px), large thickets (≥ 39 px)
export const bushSize = o => (o.h < 20 ? 1 : o.h < 36 ? 2 : 3);
export const BUSH_HP = [0, 1, 2, 3];                                                     // BALANCE-TEST: axe swings
export const BUSH_DROPS = [null, { branch: 1 }, { branch: 1, leaf: 1 }, { branch: 2, leaf: 1, berry: 1 }]; // BALANCE-TEST
export const BUSH_NEED = [0, 2, 3, 4];                                                   // BALANCE-TEST: days (inside the 2–5 range)
export const SIZE_NAME = ['', '小', '中', '大'];
// REV3 (approved exploit fix): ordinary trees and bushes keep a daily record that is saved with the resources, so leaving the
// area or reloading cannot reset it. Climbing an ordinary tree: CLIMB_PICKS picks a day. 野果 (wild fruit) from one ordinary
// tree: at most WILD_FRUIT_PER_DAY a day, whether shaken or picked (before: unlimited, 50 % every 3.5 s while climbing).
export const CLIMB_PICKS = 3;            // BALANCE-TEST
export const WILD_FRUIT_PER_DAY = 1;     // BALANCE-TEST

const at = o => `${o.x},${o.yb}`;

export class Resources2 {
  constructor(scene, layer) {
    this.s = scene;
    this.fruitAt = new Map((layer?.fruitTrees || []).map(e => [`${e.x},${e.yb}`, e]));
    this.rockAt = new Map((layer?.rocks || []).map(e => [`${e.x},${e.yb}`, e.role]));
    this.picked = new Map(); // "x,yb" -> due day (a harvested fruit tree bears again on that day)
    this.cut = [];           // { o, day, need, t } cut bushes waiting to regrow
    this.canopy = new Map(); // REV3: 'x,yb' -> { day, pick, shake, fruit } today's record for an ordinary tree or bush
  }

  // ---- rocks: 'remove' = not built at all; 'decor' = drawn and solid, but no mining target
  skip(o) { return o.kind === 'rock' && this.rockAt.get(at(o)) === 'remove'; }
  isDecor(o) { return o.kind === 'rock' && this.rockAt.get(at(o)) === 'decor'; }

  // ---- fruit trees
  tree(t) {
    const e = this.fruitAt.get(at(t.o)); if (!e) return t;
    t.fruit = e; this.look(t); return t;
  }
  ripe(t) { return !!t.fruit && bears(t.fruit.sp) && !(this.picked.get(at(t.o)) > clock.day); }
  look(t) { if (t.fruit && t.img?.setFrame) t.img.setFrame(this.ripe(t) ? t.fruit.show : t.fruit.bare); }
  label(t, tool, climbing) {
    const nm = ITEMS[t.fruit.sp];
    if (climbing) return this.ripe(t) ? `摘${nm}（C 下樹）` : '還沒結果（C 下樹）';
    if (tool === 'axe') return `野生${nm}樹（不能砍）`;
    return (this.ripe(t) ? `採${nm}` : `${nm}樹・還沒結果`) + '　C 爬樹';
  }
  use(t) {
    const s = this.s;
    if (s.tool === 'axe') return emit('toast', { text: `野生果樹不能砍：它每隔幾天就會再結${ITEMS[t.fruit.sp]}。收起斧頭（按 1），按 E 採果。` });
    if (this.ripe(t)) return this.harvest(t);
    return s.shake(t, 8000, [['branch', 0.6], ['leaf', 0.4]]); // no fruit on it: shaking only brings down twigs and leaves
  }
  harvest(t) {
    if (!this.ripe(t)) { const d = (this.picked.get(at(t.o)) || clock.day) - clock.day; return emit('toast', { text: bears(t.fruit.sp) ? `這棵樹的果子摘完了，${d} 天後再來。` : '冬天不結果，春天再來。' }); }
    const sp = t.fruit.sp, n = fruitYield(sp);
    if (inv.roomFor(sp) < n) return inv.fullToast(); // the fruit stays on the tree until there is room
    this.picked.set(at(t.o), clock.day + FRUIT_DAYS[sp]);
    this.look(t);
    const s = this.s;
    s.tweens?.add({ targets: t.img, angle: { from: -2, to: 2 }, duration: 70, yoyo: true, repeat: 3, onComplete: () => t.img.setAngle?.(0) });
    for (let i = 1; i < n; i++) inv.add(sp, 1);
    s.gain(sp, t.img.x, t.img.y - Math.min(t.o.h, 40));
    s.saveResources();
    emit('toast', { text: `採到 ${n} 個${ITEMS[sp]}${FRUIT_SEASON[sp] === season().id ? '（正當季，多 1 個）' : ''}。${FRUIT_DAYS[sp]} 天後會再結果。` });
    return { sp, n };
  }

  // ---- bushes
  bushLabel(b, tool) { return tool === 'axe' ? `砍${SIZE_NAME[b.size]}灌木（${BUSH_HP[b.size]} 下）` : b.label; }
  chopBush(b) {
    const s = this.s;
    s.swing?.use('axe');
    b.hp = (b.hp ?? BUSH_HP[b.size]) - 1;
    s.tweens?.add({ targets: b.img, angle: { from: -3, to: 3 }, duration: 50, yoyo: true, repeat: 2, onComplete: () => b.img.setAngle?.(0) });
    s.chips?.(b.x, b.y - 4, [0x5f8a3a, 0x8a5a2e], 6);
    if (b.hp > 0) return;
    this.removeBush(b, clock.day);
    const drops = BUSH_DROPS[b.size];
    let k = 0; for (const [id, n] of Object.entries(drops)) for (let i = 0; i < n; i++) { const dx = k++ * 5; if (s.time) s.time.delayedCall(120 * k, () => s.gain(id, b.x + dx, b.y - 8)); else s.gain(id, b.x, b.y); }
    s.saveResources();
    emit('toast', { text: `灌木清掉了，${BUSH_NEED[b.size]} 天後會再長出來。` });
  }
  removeBush(b, day) {
    const s = this.s;
    if (b.rect) { s.walls.remove(b.rect, true, true); b.rect = null; }
    if (b.o.collide) s.unbucket(b.o.collide);
    const i = s.targets.indexOf(b); if (i >= 0) s.targets.splice(i, 1);
    b.img.setVisible(false); b.hp = undefined;
    this.cut.push({ o: b.o, day, need: BUSH_NEED[b.size], t: b });
  }

  // ---- REV3 daily record (today only; a new day starts clean)
  daily(o) { const k = at(o); let r = this.canopy.get(k); if (!r || r.day !== clock.day) { r = { day: clock.day, pick: 0, shake: 0, fruit: 0 }; this.canopy.set(k, r); } return r; }
  // what one roll of 野果 becomes: the tree's daily wild-fruit allowance used up -> a leaf instead
  wildFruit(r, id) { if (id !== 'fruit') return id; if (r.fruit >= WILD_FRUIT_PER_DAY) return 'leaf'; r.fruit++; return id; }

  // ---- saving: two extra fields in forest-camp.resources (older saves lack them; RES_V unchanged)
  save() {
    return { fruit: [...this.picked].filter(([, d]) => d > clock.day).map(([k, d]) => [...k.split(',').map(Number), d]),
      bushes: this.cut.map(c => [c.o.x, c.o.yb, c.day]),
      canopy: [...this.canopy].filter(([, r]) => r.day === clock.day && (r.pick || r.shake || r.fruit)).map(([k, r]) => [...k.split(',').map(Number), r.day, r.pick, r.shake, r.fruit]) }; // REV3
  }
  load(rec) {
    this.picked.clear(); this.cut = []; this.canopy.clear();
    if (!rec || typeof rec !== 'object') return;
    const list = a => (Array.isArray(a) ? a.slice(0, 5000) : []), ok = e => Array.isArray(e) && Number.isFinite(e[0]) && Number.isFinite(e[1]) && Number.isFinite(e[2]);
    const maxDays = Math.max(...Object.values(FRUIT_DAYS));
    const cnt = v => (Number.isFinite(v) ? Math.max(0, Math.min(99, Math.trunc(v))) : 0);
    for (const e of list(rec.canopy)) if (ok(e) && e[2] === clock.day) this.canopy.set(`${e[0]},${e[1]}`, { day: clock.day, pick: cnt(e[3]), shake: cnt(e[4]), fruit: cnt(e[5]) }); // REV3: only today's record counts
    for (const e of list(rec.fruit)) if (ok(e) && this.fruitAt.has(`${e[0]},${e[1]}`) && e[2] > clock.day) this.picked.set(`${e[0]},${e[1]}`, Math.min(Math.trunc(e[2]), clock.day + maxDays));
    const bushes = new Map(this.s.targets.filter(t => t.kind === 'bush').map(t => [at(t.o), t]));
    for (const e of list(rec.bushes)) { const b = ok(e) && bushes.get(`${e[0]},${e[1]}`); if (!b) continue; bushes.delete(`${e[0]},${e[1]}`); this.removeBush(b, Math.min(Math.trunc(e[2]), clock.day)); }
    for (const t of this.s.trees || []) this.look(t);
  }
  // new morning / reload: bushes that are due grow back, fruit trees show fruit again when due (and by season)
  respawn() {
    const s = this.s;
    for (const c of [...this.cut]) {
      if (clock.day - c.day < c.need) continue;
      this.cut.splice(this.cut.indexOf(c), 1);
      const b = c.t; b.img.setVisible(true);
      if (b.o.collide) { b.rect = s.solid(...b.o.collide); s.bucketBox(b.o.collide); }
      if (!s.targets.includes(b)) s.targets.push(b);
    }
    for (const [k, d] of [...this.picked]) if (d <= clock.day) this.picked.delete(k);
    for (const t of s.trees || []) this.look(t);
  }
}
