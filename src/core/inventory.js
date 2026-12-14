import { bump } from './stats.js';
import { emit } from './events.js';
import { torchBatch } from './perks.js';

export const ITEMS = {
  branch: '樹枝', leaf: '樹葉', crystal: '冰晶', darkwood: '黑木', reed: '蘆葦', peat: '泥炭', wheat: '麥稈', seashell: '貝殼', coral: '珊瑚', starsand: '星砂', fruit: '野果', berry: '漿果',
  flower: '野花', herb: '香草', foxglove: '毛地黃', wool: '羊毛', fragment: '靈感碎片', mushroom: '蘑菇', wood: '木材', stone: '石頭', ore: '礦石', egg: '鳥蛋', coin: '銅幣', lantern: '掛燈', lamp: '手提燈', torch: '火把', streetlamp: '路燈',
  bass: '鱸魚', bluegill: '藍鰓太陽魚', guppy: '孔雀魚', snail: '淡水螺', axolotl: '六角恐龍', tench: '金鯉', moss: '綠藻球', bag: '塑膠袋', grilled: '烤魚',
  sapling_apple: '蘋果樹苗', sapling_orange: '橘子樹苗', sapling_pear: '梨子樹苗', sapling_peach: '水蜜桃樹苗', apple: '蘋果', orange: '橘子', pear: '梨子', peach: '水蜜桃', jam: '果醬', juice: '果汁', pie: '水果派', dried: '果乾',
  metal_ingot: '金屬錠', metal_part: '金屬零件', cut_stone: '精製石材',
  // V2 Sprint 4: 花野 and 果樹林 sites (core/siteprod.js)
  grain: '穀粒', flour: '麵粉', bread: '麵包', honey: '蜂蜜', wild_honey: '野花蜂蜜', forest_honey: '森林蜂蜜', beeswax: '蜂蠟',
  honey_bread: '蜂蜜麵包', honey_jam: '蜂蜜果醬', flower_oil: '花油', seed_fine: '優質種子', miner_supply: '礦工補給',
  salt: '鹽', sugar: '糖', glass: '玻璃', dye: '染料', darkwood_plank: '黑木板', plank: '木板', remedy: '改良藥方', forest_supply: '森林補給', travel_supply: '高山補給', night_supply: '夜行補給', artisan_supply: '工匠補給', // V2 Sprint 5
  clown: '橘紋魚', flounder: '泥鯰', octo: '橘章魚', eel: '黑鰻', shell: '河蚌', dollar: '沙錢貝', star: '紅海星',
  furnace_kit: '小熔爐（零件）', rack_kit: '乾燥架（零件）', dried_fish: '乾魚', fish_oil: '魚油', fish_supply: '水產補給組', // V2 Sprint 8B: player equipment (core/equip.js)
};

const KEY = 'forest-camp.inventory';
let counts = {};
try { counts = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { counts = {}; }

const save = () => { try { localStorage.setItem(KEY, JSON.stringify(counts)); } catch (e) { /* private mode */ } };

// The backpack holds at most 15 kinds of things and 20 of each (coins and fragments are not counted). What does not fit goes to the
// warehouse when there is one (see core/storage.js), otherwise it stays behind. Saves that already hold more keep it.
export const MAX_KINDS = 15, MAX_EACH = 20, EXEMPT = ['coin', 'fragment'];
export const kinds = () => Object.keys(counts).filter(k => counts[k] > 0 && !EXEMPT.includes(k)).length;
export const room = id => (EXEMPT.includes(id) ? Infinity : counts[id] > 0 ? Math.max(0, MAX_EACH - counts[id]) : kinds() < MAX_KINDS ? MAX_EACH : 0);
let overflow = null, warned = 0;
export const onOverflow = fn => { overflow = fn; };
export function add(id, n = 1) {
  const put = Math.min(n, room(id)), rest = n - put;
  if (put > 0) { counts[id] = (counts[id] || 0) + put; save(); emit('inventory', { counts: { ...counts } }); }
  if (rest > 0) {
    const kept = overflow ? overflow(id, rest) : 0;
    if (kept < rest && Date.now() - warned > 4000) { warned = Date.now(); emit('toast', { text: `背包放不下${ITEMS[id] || id}了（最多 ${MAX_KINDS} 種、每種 ${MAX_EACH} 個）。用寶箱做大箱子倉庫，會自動收下放不下的東西；倉庫升到 Lv2 後，蓋房子和製作才會直接用倉庫裡的素材。` }); }
  }
}
// Once the warehouse is linked to the backpack (core/storage.js, Lv2), what the backpack lacks is counted from, and taken out of, the warehouse.
let link = null;
export const setLink = l => { link = l; };
export const linked = () => !!link; // FC-FINAL-017: true from 倉庫 Lv2 on
export const all = () => ({ ...counts });
export const bagCount = id => counts[id] || 0;
export const count = id => (counts[id] || 0) + (link ? link.count(id) : 0);
export const has = need => Object.entries(need).every(([k, n]) => count(k) >= n);
export function remove(need) {
  for (const [k, n] of Object.entries(need)) { const fromBag = Math.min(counts[k] || 0, n); counts[k] = (counts[k] || 0) - fromBag; if (n > fromBag && link) link.take(k, n - fromBag); }
  save(); emit('inventory', { counts: { ...counts } });
}
// takes only from the backpack (used when you put things into a cabinet)
export function removeBag(id, n) { const t = Math.min(n, counts[id] || 0); if (t > 0) { counts[id] -= t; save(); emit('inventory', { counts: { ...counts } }); } return t; }

// tools are crafted at the workbench
export const TOOLS = { axe: '斧頭', pick: '鎬子', rod: '釣竿', lamp: '手提燈' };
export const RECIPES = {
  axe: { branch: 3, stone: 2 },
  pick: { branch: 3, stone: 3, fragment: 2 },
  rod: { branch: 3, wool: 1, fragment: 1 },
  lamp: { branch: 2, ore: 1, stone: 1, fragment: 2 },
};
// things you can make again and again (placeable lights); `n` is how many one batch gives
export const MAKES = {
  torch: { need: { branch: 3, wool: 1 }, n: 2, note: '按 T 插在地上，會一直亮。' },
  lantern: { need: { branch: 2, ore: 1, fragment: 1 }, n: 1, note: '按 L 擺在地上，天黑後會亮。' },
  dried: { need: { fruit: 2 }, anyFruit: true, n: 1, lv: 1, group: '加工', note: '任何水果都行，放得久，賣得比生的好。' },
  jam: { need: { fruit: 3 }, anyFruit: true, n: 1, lv: 1, group: '加工', note: '任何水果三個煮成一罐。' },
  juice: { need: { fruit: 2, herb: 1 }, anyFruit: true, n: 1, lv: 2, group: '加工', note: '榨汁坊：水果加一點香草。' },
  pie: { need: { fruit: 3, egg: 1 }, anyFruit: true, n: 1, lv: 2, group: '加工', note: '榨汁坊的烤爐：水果加一顆鳥蛋。' },
  // V2 Sprint 3 (GDD PRODUCTION-RECIPES, test values): workshop processing; the coin is 雷恩's fee
  cut_stone: { need: { stone: 5, coin: 3 }, n: 1, ws: 1, group: '加工', note: '工坊：把石頭切成方正的石材，蓋房子和升級礦坑用。' },
  metal_part: { need: { metal_ingot: 1, wood: 1, coin: 5 }, n: 1, ws: 1, group: '加工', note: '工坊：金屬錠加木頭做成零件。金屬錠在礦坑熔煉。' },
  // V2 Sprint 6.1: 木板 (GDD board / plank) — sawn from wood at the basic workbench; used for the storage house (test values)
  plank: { need: { wood: 2 }, n: 1, group: '加工', note: '把 2 份木材鋸成 1 片木板。倉庫小屋等建築要用木板。' },
  // V2 Sprint 7 (GDD 照明: 進階燈雷恩工房、正式燈具耐候): the weatherproof street lamp, made at 雷恩's formal workshop (test values)
  streetlamp: { need: { torch: 1, metal_part: 1, glass: 1, coin: 10 }, n: 1, ws: 1, note: '雷恩工坊的防風路燈：雨天和強風都不會熄。按 T 立起來，也可以裝在橋頭的燈座上。' },
};
// the orchard's fruit counts as one pile for recipes that say `anyFruit`
export const FRUITS = ['apple', 'orange', 'pear', 'peach', 'fruit'];
export const fruitCount = () => FRUITS.reduce((n, k) => n + count(k), 0);
const rest = m => { const { fruit, ...r } = m.need; return m.anyFruit ? r : m.need; };
export const canMake = id => { const m = MAKES[id]; return !!m && has(rest(m)) && (!m.anyFruit || fruitCount() >= m.need.fruit); };
function takeFruit(n) { for (const k of FRUITS) { const t = Math.min(n, count(k)); if (t) { remove({ [k]: t }); n -= t; } } }
// which fruit takeFruit(n) would use (same order), for the room check
function fruitPlan(n) { const p = {}; for (const k of FRUITS) { const t = Math.min(n, count(k)); if (t) { p[k] = t; n -= t; } } return p; }
export function make(id) {
  const m = MAKES[id]; if (!m || !canMake(id)) return false;
  const out = id === 'torch' ? torchBatch() : m.n, take = m.anyFruit ? { ...fruitPlan(m.need.fruit), ...rest(m) } : m.need;
  // V2 Sprint 7.3: never consume the materials when the product cannot be kept (backpack + warehouse full)
  if (!fitsAfter(take, { [id]: out })) { fullToast(); return false; }
  if (m.anyFruit) { takeFruit(m.need.fruit); remove(rest(m)); } else remove(m.need); add(id, out); bump(id); return true;
}
const TKEY = 'forest-camp.tools';
let tools = {};
try { tools = JSON.parse(localStorage.getItem(TKEY) || '{}'); } catch (e) { tools = {}; }
export const ownedTools = () => ({ ...tools });
export function craft(id) {
  if (tools[id] || !has(RECIPES[id])) return false;
  remove(RECIPES[id]); tools[id] = true;
  try { localStorage.setItem(TKEY, JSON.stringify(tools)); } catch (e) { /* private mode */ }
  emit('tools', { tools: { ...tools }, fresh: id });
  return true;
}

// The backpack is earned by finishing basic challenges (see src/learn/stub.js).
const BAG_KEY = 'forest-camp.bag';
let bag = false;
try { bag = localStorage.getItem(BAG_KEY) === '1'; } catch (e) { bag = false; }
export const hasBag = () => bag;
export function unlockBag() {
  if (bag) return;
  bag = true;
  try { localStorage.setItem(BAG_KEY, '1'); } catch (e) { /* private mode */ }
  emit('bag', { unlocked: true, fresh: true });
}

// V2 Sprint 6: room for whole batches (production outputs, chest loot). The warehouse registers its free room here (core/storage.js),
// which keeps sites.js / chests.js free of an import of storage.js (that made an import cycle).
let extraRoom = () => 0;
export function setExtraRoom(fn) { extraRoom = fn; }
export const roomFor = id => (EXEMPT.includes(id) ? Infinity : room(id) + extraRoom());
// V2 Sprint 7.3: would `give` fit after `take` leaves the backpack? Simulates the backpack (15 kinds × 20, each new kind takes a
// slot, inputs that run out free theirs) and counts what does not fit against the warehouse's free room. Inputs drawn from a
// linked warehouse are not credited (conservative).
export function fitsAfter(take = {}, give = {}) {
  const c = { ...counts };
  for (const [k, n] of Object.entries(take)) if (n > 0) c[k] = (c[k] || 0) - Math.min(c[k] || 0, n);
  let short = 0;
  for (const [k, n] of Object.entries(give)) {
    if (!(n > 0) || EXEMPT.includes(k)) continue;
    const used = Object.keys(c).filter(x => c[x] > 0 && !EXEMPT.includes(x)).length;
    const r = c[k] > 0 ? Math.max(0, MAX_EACH - c[k]) : used < MAX_KINDS ? MAX_EACH : 0, put = Math.min(n, r);
    c[k] = (c[k] || 0) + put; short += n - put;
  }
  return short <= extraRoom();
}
const FULL_TEXT = '背包和倉庫放不下這些成品：材料沒有被拿走，騰出空間再來。';
export const fullToast = () => emit('toast', { text: FULL_TEXT });
// hand out a set of items only if ALL of them fit: true = given, false = nothing given
export function giveAll(items) {
  const need = Object.entries(items).filter(([, n]) => n > 0);
  if (!fitsAfter({}, items)) return false;
  for (const [k, n] of need) add(k, n);
  return true;
}
// take inputs and hand out outputs as one step: nothing happens unless the inputs are there and every output fits
export function produce(take, give, { quiet = false } = {}) {
  if (!has(take)) return false;
  if (!fitsAfter(take, give)) { if (!quiet) fullToast(); return false; }
  remove(take); for (const [k, n] of Object.entries(give)) if (n > 0) add(k, n);
  return true;
}
