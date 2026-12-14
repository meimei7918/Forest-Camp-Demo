// V2 Sprint 8B: player-operated processing equipment (Master GDD specs/ECONOMY.md 代工與自動化: 初期NPC代工，中期自建設備，後期自動化).
// A machine is a real object in the world: built at the workbench (a kit), placed on open ground in the camp, used with E.
//   - recipes are the GDD's (data/PRODUCTION-RECIPES.csv); a player machine has no service fee but costs a build, a fuel/extra
//     input and time (GDD: 自動化免NPC代工費不代表無時間/設備成本). TEST values.
//   - loading takes the WHOLE input of a batch at once (backpack first, then linked storage); nothing is taken if anything is short.
//   - finished batches wait in the machine; collecting hands out only what fits (backpack + warehouse), the rest stays (never lost).
//   - Lv2 (upgrade in place): 2 slots, faster; needs the teacher's professional trust step 實作合作 (their site upgraded once).
//   - automation (Lv2 + warehouse Lv2 link): every game-day rollover, finished batches go straight into the warehouse if they fit,
//     then empty slots are refilled from the WAREHOUSE only (never from the backpack) — so it only uses what you stored.
//   - a machine can be moved or picked up only when it is empty, so no input or output can disappear.
// Save: forest-camp.equip = { list: [{ uid, kind, x, y, lv, auto, q: [{ r, out, n, at }] }], next }. Times are absolute game
// minutes (core/sites.js now()), the same clock as the regional queues: no offline production, multi-day jumps handled.
import { emit } from './events.js';
import * as inv from './inventory.js';
import * as sites from './sites.js';

const KEY = 'forest-camp.equip';
let st = { list: [], next: 1, lv2: {} };
try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); if (v && Array.isArray(v.list)) st = { list: v.list, next: v.next || v.list.length + 1, lv2: v.lv2 || {} }; } catch (e) { /* first run */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode */ } emit('equip', {}); };

// ordinary fish only (GDD: 普通魚 must be an explicit whitelist; rare fish are never used up silently)
export const ORDINARY_FISH = ['guppy', 'bluegill', 'clown', 'bass'];
export const KINDS = {
  furnace: {
    name: '小熔爐', item: 'furnace_kit', teacher: 'quarry', teacherName: '石恩',
    build: { stone: 12, cut_stone: 2, coin: 60 },
    recipes: { ingot: { name: '金屬錠', need: { ore: 3, branch: 2 }, out: 'metal_ingot', n: 1, mins: 1440 } }, // GDD: ore 3 (+ fee 5 at 石恩's; here branch as fuel), 1 day
    lv2: { cost: { metal_part: 2, cut_stone: 2, coin: 120 }, slots: 2, speed: 0.5 },
    look: 'furnace',
  },
  rack: {
    name: '乾燥架', item: 'rack_kit', teacher: 'farm', teacherName: '禾生',
    build: { wood: 10, plank: 2, reed: 4, coin: 30 },
    recipes: {
      dried: { name: '果乾', need: { fruit: 2 }, out: 'dried', n: 1, mins: 720 },                     // GDD dried: fruit 2 (fee 2 at the mill)
      dried_fish: { name: '乾魚', need: { fish: 2, salt: 1 }, out: 'dried_fish', n: 1, mins: 1440 },  // GDD dried_fish: ordinary fish 2 + salt 1
    },
    lv2: { cost: { plank: 4, metal_part: 1, coin: 80 }, slots: 2, speed: 0.5 },
    look: 'rack',
  },
};
export const MAX_MACHINES = 6;
export const list = () => st.list;
export const byUid = uid => st.list.find(m => m.uid === uid) || null;
export const slots = m => (m.lv >= 2 ? KINDS[m.kind].lv2.slots : 1);
export const minsOf = (m, r) => Math.round(KINDS[m.kind].recipes[r].mins * (m.lv >= 2 ? KINDS[m.kind].lv2.speed : 1));
export const ready = b => b.at <= sites.now();

// who can teach the blueprint: the resident of the teacher site lives there (trust step 入住)
export const canLearn = kind => sites.atLeast(KINDS[kind].teacher, 'staffed');
export const canUpgradeTrust = kind => sites.atLeast(KINDS[kind].teacher, 'staffed') && sites.level(KINDS[kind].teacher) >= 1; // 實作合作

// "fish" in a recipe = ordinary fish from the whitelist, cheapest kinds first (never rare fish)
export function resolveNeed(need, have = inv.count) {
  const out = {};
  for (const [k, n] of Object.entries(need)) {
    if (k !== 'fish') { out[k] = n; continue; }
    let left = n;
    for (const f of ORDINARY_FISH) { const t = Math.min(left, have(f) - (out[f] || 0)); if (t > 0) { out[f] = (out[f] || 0) + t; left -= t; } if (!left) break; }
    if (left) out.fish = left; // still short: reported as missing
  }
  return out;
}
export const lackOf = need => Object.entries(need).filter(([k, n]) => k === 'fish' || inv.count(k) < n).map(([k, n]) => (k === 'fish' ? `普通魚 還差 ${n}` : `${inv.ITEMS[k] || k} ${inv.count(k)}/${n}`));

// ---- building and placing -------------------------------------------------------------------------------------------------
export function craftKit(kind) {
  const K = KINDS[kind]; if (!K) return { ok: false, why: '沒有這種設備。' };
  if (!canLearn(kind)) return { ok: false, why: `要先請${K.teacherName}入住，向他學做法。` };
  if (!inv.has(K.build)) return { ok: false, why: `材料不夠：${lackOf(K.build).join('、')}` };
  if (inv.roomFor(K.item) < 1) return { ok: false, why: '背包和倉庫都放不下了。' };
  inv.remove(K.build); inv.add(K.item, 1);
  return { ok: true, text: `做好一組${K.name}零件。打開背包，選它再按「擺放」，放在營地的空地上。` };
}
export function place(kind, x, y, okSpot) {
  const K = KINDS[kind]; if (!K || inv.count(K.item) < 1) return { ok: false, why: '沒有設備零件。' };
  if (st.list.length >= MAX_MACHINES) return { ok: false, why: `設備最多 ${MAX_MACHINES} 台。` };
  if (okSpot && !okSpot(x, y)) return { ok: false, why: '這裡放不下：要在營地裡、沒有東西擋住的空地。' };
  inv.remove({ [K.item]: 1 });
  let lv = 1; if ((st.lv2[kind] || 0) > 0) { st.lv2[kind]--; lv = 2; }
  const m = { uid: st.next++, kind, x: Math.round(x), y: Math.round(y), lv, auto: false, q: [] }; st.list.push(m); save();
  return { ok: true, m };
}
// pick up (back into the bag) or move: only when the machine is empty, so nothing inside can be lost
export function pickUp(uid) {
  const m = byUid(uid); if (!m) return { ok: false, why: '找不到。' };
  if (m.q.length) return { ok: false, why: '裡面還有東西在做或等你拿，先拿完才能收起來。' };
  if (inv.roomFor(KINDS[m.kind].item) < 1) return { ok: false, why: '背包和倉庫都放不下。' };
  st.list = st.list.filter(x => x !== m); inv.add(KINDS[m.kind].item, 1);
  if (m.lv >= 2) st.lv2[m.kind] = (st.lv2[m.kind] || 0) + 1; // an upgraded machine stays upgraded when placed again
  save(); return { ok: true, lv: m.lv };
}
export function moveTo(uid, x, y, okSpot) {
  const m = byUid(uid); if (!m) return { ok: false, why: '找不到。' };
  if (m.q.length) return { ok: false, why: '裡面還有東西，先拿完才能搬。' };
  if (okSpot && !okSpot(x, y)) return { ok: false, why: '這裡放不下。' };
  m.x = Math.round(x); m.y = Math.round(y); save(); return { ok: true };
}
export function upgrade(uid) {
  const m = byUid(uid); if (!m) return { ok: false, why: '找不到。' }; const K = KINDS[m.kind];
  if (m.lv >= 2) return { ok: false, why: '已經是 Lv2。' };
  if (!canUpgradeTrust(m.kind)) return { ok: false, why: `${K.teacherName}要先和你一起把他的據點升級一次（專業信任「實作合作」），才會教你改良。` };
  if (!inv.has(K.lv2.cost)) return { ok: false, why: `材料不夠：${lackOf(K.lv2.cost).join('、')}` };
  inv.remove(K.lv2.cost); m.lv = 2; save(); return { ok: true, text: `${K.name}升到 Lv2：可以同時做 ${K.lv2.slots} 批，時間減半。` };
}
// ---- running -------------------------------------------------------------------------------------------------------------
export function load(uid, r) {
  const m = byUid(uid); if (!m) return { ok: false, why: '找不到。' }; const R = KINDS[m.kind].recipes[r]; if (!R) return { ok: false, why: '沒有這個做法。' };
  if (m.q.length >= slots(m)) return { ok: false, why: '設備正在用，等這一批好了再放。' };
  const need = resolveNeed(R.need);
  if (need.fish || !inv.has(need)) return { ok: false, why: `材料不夠：${lackOf(need).join('、')}` };
  inv.remove(need); // one atomic step (backpack first, then the linked warehouse)
  m.q.push({ r, out: R.out, n: R.n, at: sites.now() + minsOf(m, r) }); m.last = r; save();
  return { ok: true, text: `放進去了：${R.name}，大約 ${Math.round(minsOf(m, r) / 60)} 小時後好。` };
}
export function collect(uid) {
  const m = byUid(uid); if (!m) return { ok: false, got: [] };
  const done = m.q.filter(ready); if (!done.length) return { ok: false, why: '還沒好。', got: [] };
  const given = done.filter(b => inv.giveAll({ [b.out]: b.n }));
  m.q = m.q.filter(b => !given.includes(b)); save();
  return { ok: given.length > 0, got: given, left: done.length - given.length, why: given.length < done.length ? '背包和倉庫放不下：剩下的成品先留在設備裡。' : '' };
}
export function setAuto(uid, on, linked) {
  const m = byUid(uid); if (!m) return { ok: false };
  if (on && (m.lv < 2 || !linked)) return { ok: false, why: '自動化要設備 Lv2，而且倉庫要升到 Lv2（和背包連通）。' };
  m.auto = !!on; save(); return { ok: true };
}
// automation, once per game day (also for days skipped while sleeping): deliver to the warehouse, refill from the warehouse
export function runAuto(store) {
  if (!store || !store.linked()) return [];
  const log = [];
  for (const m of st.list) {
    if (!m.auto || m.lv < 2) continue;
    for (const b of m.q.filter(ready)) { if (store.free() < b.n) break; store.deposit(b.out, b.n); m.q.splice(m.q.indexOf(b), 1); log.push({ uid: m.uid, out: b.out, n: b.n }); }
    const r0 = KINDS[m.kind].recipes[m.last] ? m.last : Object.keys(KINDS[m.kind].recipes)[0]; // the recipe you last loaded
    while (m.q.length < slots(m)) {
      const need = resolveNeed(KINDS[m.kind].recipes[r0].need, store.stored);
      if (need.fish || !Object.entries(need).every(([k, n]) => store.stored(k) >= n)) break;
      for (const [k, n] of Object.entries(need)) store.take(k, n);
      m.q.push({ r: r0, out: KINDS[m.kind].recipes[r0].out, n: KINDS[m.kind].recipes[r0].n, at: sites.now() + minsOf(m, r0) }); log.push({ uid: m.uid, refill: r0 });
    }
  }
  if (log.length) save();
  return log;
}
export const _reset = () => { st = { list: [], next: 1, lv2: {} }; }; // tests only
