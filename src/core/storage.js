// 倉庫 (V2 Sprint 6, Master GDD 倉庫 / STO-034, STO-035, BLD-007):
//   backpack   15 kinds × 20 each (core/inventory.js; coins and fragments exempt, unchanged)
//   大箱子      unlocked after opening 5 different treasure chests (nothing is used up); ONE shared total of 1,000 units, any kinds
//   倉庫小屋    built on a spot the player picks near camp (world/storagehouse.js); holds 5 large chests = 5,000 units in total
// Levels of the big chest: Lv1 manual + catches what the backpack cannot hold; Lv2 linked to the backpack (crafting, building,
// orders and selling use what it holds) — learning trial; Lv3 sorting (tidy the backpack, sorted view by category).
// Anything that does not fit stays where it was (backpack, ground, the chest that held it, a finished production batch).
// Old saves: FC-017 capped each kind (200 / 400 / 999). Those amounts are kept as they are, even above the new total: nothing is
// cut. Deposits simply wait until the total is under the capacity again (GDD: 存檔遷移超額…不能截斷).
// Costs are GDD TEST values. V2 Sprint 6.1: the storage house takes 木板 (plank, sawn from wood ×2 at the workbench) instead of
// the provisional wood ×16; wood already handed in for it is given back (escrow.release) when the save loads.
import { emit } from './events.js';
import * as inv from './inventory.js';
import * as escrow from './escrow.js';

const KEY = 'forest-camp.storage';
export const NEED_CHESTS = 5;
export const CHEST_CAP = 1000, HOUSE_CHESTS = 5, HOUSE_CAP = CHEST_CAP * HOUSE_CHESTS;
export const LEVELS = {
  1: { text: '手動存取；背包放不下的會自動收進來。種類不限：大箱子合計 1,000 個，蓋好倉庫小屋後 5 個大箱子合計 5,000 個。' },
  2: { text: '與背包相連：製作、建設、委託、賣東西缺的素材，會直接從大箱子拿。', cost: { coin: 150, plank: 4, stone: 10 }, n: 3 }, // REV3: GDD 木板 4 (DECISIONS 2026-12-13: use plank wherever the GDD asks for planks)
  3: { text: '分類整理：一鍵把背包整理進來（每種留 5 個），箱子裡的東西按類別排好。', cost: { coin: 450, metal_part: 4, fragment: 6 }, n: 5 },
};
export const HOUSE = { cost: { coin: 500, plank: 8, cut_stone: 4 }, text: '在營地附近自己選一塊空地蓋倉庫小屋：裡面放 5 個大箱子，合計 5,000 個。' };
let st = { built: false, items: {}, level: 1, house: null };
try { st = { ...st, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* first run */ }
st.items ||= {};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode */ } };
export const built = () => st.built;
export const level = () => (st.built ? st.level || 1 : 0);
export const house = () => st.house;
export const total = () => Object.values(st.items).reduce((a, n) => a + (n > 0 ? n : 0), 0);
export const capacity = () => (!st.built ? 0 : st.house ? HOUSE_CAP : CHEST_CAP);
export const free = () => Math.max(0, capacity() - total());
export const over = () => Math.max(0, total() - capacity()); // > 0 only for an old save above the new total (kept, never cut)
export const maxEach = () => capacity(); // kept for older callers: there is no per-kind limit any more
export function setLevel(n) { st.level = n; save(); applyLink(); emit('storage', {}); emit('inventory', { counts: inv.all() }); }
export const items = () => ({ ...st.items });
export const stored = id => st.items[id] || 0;
export function build() { if (st.built) return; st.built = true; st.level = 1; save(); emit('storagebuilt', {}); }
export function buildHouse(x, yb, day = 0) { if (!st.built || st.house) return false; st.house = { x: Math.round(x), yb: Math.round(yb), day }; save(); emit('storage', {}); emit('storagehouse', { x, yb }); return true; }
// returns how many were taken in
export function deposit(id, n) {
  if (!st.built || inv.EXEMPT.includes(id)) return 0;
  const put = Math.min(n, free()); if (put <= 0) return 0;
  st.items[id] = stored(id) + put; save(); emit('storage', {}); return put;
}
// moves from the warehouse to the backpack as far as the backpack has room; returns how many moved
export function withdraw(id, n) {
  const k = Math.min(n, stored(id), inv.room(id)); if (k <= 0) return 0;
  st.items[id] -= k; if (!st.items[id]) delete st.items[id]; save(); inv.add(id, k); emit('storage', {}); return k;
}
inv.onOverflow((id, n) => deposit(id, n));
// FC-FINAL-005: true when one more `id` fits in the backpack or, failing that, in the warehouse (a pickup can then be taken safely)
export const canKeep = id => inv.room(id) > 0 || (st.built && free() > 0);
// V2 Sprint 6: batch room (backpack + warehouse) lives in inventory.js; the warehouse registers its free room there
inv.setExtraRoom(() => (st.built ? free() : 0));
export const roomFor = inv.roomFor, giveAll = inv.giveAll;
// V2 Sprint 6.1 migration: wood handed in for the house under the old cost comes back (what fits; the rest stays held, not lost)
if (!st.house) escrow.release('storagehouse', HOUSE.cost);

// FC-FINAL-005: the warehouse's own upgrade is paid from the backpack and the warehouse together.
export const upgradeCount = id => inv.bagCount(id) + stored(id);
export const canPayUpgrade = cost => Object.entries(cost).every(([k, n]) => upgradeCount(k) >= n);
// takes the cost exactly once (backpack first, then the warehouse); checks again first and takes nothing if it falls short
export function payUpgrade(cost) {
  if (!canPayUpgrade(cost)) return false;
  for (const [k, n] of Object.entries(cost)) {
    const fromBag = inv.removeBag(k, Math.min(n, inv.bagCount(k)));
    if (n > fromBag) take(k, n - fromBag);
  }
  return true;
}

// Lv2 and up: the backpack counts what the warehouse holds
// V2 Sprint 8B: equipment automation takes inputs from / puts outputs into the warehouse only (core/equip.js runAuto)
export const takeStored = (id, n) => take(id, n);
function take(id, n) { const k = Math.min(n, stored(id)); if (k <= 0) return 0; st.items[id] -= k; if (!st.items[id]) delete st.items[id]; save(); emit('storage', {}); return k; }
function applyLink() { inv.setLink(st.built && (st.level || 1) >= 2 ? { count: stored, take } : null); }
applyLink();
// Lv3: everything in the backpack above 5 of each goes into the warehouse
export function tidy(keep = 5) {
  let moved = 0;
  for (const [k, n] of Object.entries(inv.all())) { if (inv.EXEMPT.includes(k) || n <= keep) continue; const put = deposit(k, n - keep); if (put) { inv.removeBag(k, put); moved += put; } }
  return moved;
}
// Lv3 sorted view: items grouped by a simple category (raw / crop & food / crafted / special), alphabetical inside
const CAT = [
  ['原料', ['wood', 'branch', 'stone', 'ore', 'leaf', 'reed', 'peat', 'wheat', 'wool', 'moss', 'darkwood', 'crystal']],
  ['採集與食物', ['berry', 'fruit', 'apple', 'orange', 'pear', 'peach', 'herb', 'flower', 'foxglove', 'mushroom', 'egg', 'grain', 'flour', 'bread', 'honey', 'wild_honey', 'forest_honey', 'jam', 'juice', 'pie', 'dried', 'honey_bread', 'honey_jam']],
  ['加工品', ['plank', 'metal_ingot', 'metal_part', 'cut_stone', 'beeswax', 'flower_oil', 'darkwood_plank', 'salt', 'sugar', 'glass', 'dye']],
];
export function sorted() {
  const groups = CAT.map(([name]) => ({ name, list: [] })), other = { name: '其他', list: [] };
  for (const [k, n] of Object.entries(st.items)) { const g = CAT.findIndex(([, ids]) => ids.includes(k)); (g >= 0 ? groups[g] : other).list.push([k, n]); }
  return [...groups, other].filter(g => g.list.length).map(g => ({ ...g, list: g.list.sort((a, b) => b[1] - a[1]) }));
}
