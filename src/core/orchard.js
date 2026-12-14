// 果園: fruit trees you plant, water, keep free of pests, prune and harvest. Nothing ever dies or is taken away; neglect only
// means the tree waits. Pests and pruning each ask one question (the same free-to-fail questions as everywhere else).
// This file is the state and the rules; world/orchard.js draws it and ui/orchard.js is the panel.
import { emit, on } from './events.js';
import * as inv from './inventory.js';
import { clock } from './clock.js';
import { weather } from './weather.js';
import { gain } from './progress.js';
import { level } from '../ui/build.js';
import { bump } from './stats.js';
import { registerMore } from './achievements.js';
import { isWinter, season } from './calendar.js';

const KEY = 'forest-camp.orchard';
const FAV = { apple: 'autumn', orange: 'winter', pear: 'autumn', peach: 'summer' }; // harvested in its own season: one more fruit
export const SPECIES = {
  apple: { name: '蘋果', sapling: 'sapling_apple', color: '#d94a3a', leaf: '#4f9a4a' },
  orange: { name: '橘子', sapling: 'sapling_orange', color: '#f0912c', leaf: '#3f8f50' },
  pear: { name: '梨子', sapling: 'sapling_pear', color: '#c9d44a', leaf: '#5aa04a' },
  peach: { name: '水蜜桃', sapling: 'sapling_peach', color: '#f5a0a8', leaf: '#6aa850' },
};
export const STAGE_NAME = ['', '樹苗', '小樹', '成樹', '結果了'];
export const STAGE_AT = [0, 0, 3, 7, 10]; // growth days needed for stage 1..4
export const STAGE_AFTER_HARVEST = 7;
export const MAX_SLOTS = 12;
export const slotsOpen = () => Math.min(MAX_SLOTS, 4 + 4 * level('orchard'));

let st = { spot: null, slots: {}, day: 0, harvests: 0, q3: 0, sp: {}, planted: 0, tended: 0 };
try { st = { ...st, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* first run */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode */ } };
export const state = () => st;
export const setSpot = s => { st.spot = s; save(); };
export const slot = i => st.slots[i] || null;
export const stageOf = t => { let s = 1; for (let k = 2; k <= 4; k++) if (t.grow >= STAGE_AT[k]) s = k; return s; };
export const quality = t => 1 + (t.pruned ? 1 : 0) + (t.age > 0 && t.wd / t.age >= 0.8 ? 1 : 0);
export const saplings = () => Object.entries(SPECIES).map(([id, s]) => ({ id, ...s, n: inv.count(s.sapling) })).filter(x => x.n > 0);
const changed = () => { save(); emit('orchard', {}); };

export function plant(i, sp) {
  const S = SPECIES[sp]; if (!S || slot(i) || i >= slotsOpen() || inv.count(S.sapling) < 1) return false;
  inv.remove({ [S.sapling]: 1 });
  st.slots[i] = { sp, grow: 0, age: 0, wd: 0, wat: weather.type === 'rain', pest: false, pruned: false };
  st.planted++; bump('plant'); changed(); gain(3); return true;
}
export function water(i) { const t = slot(i); if (!t || t.wat) return false; t.wat = true; st.tended++; changed(); return true; }
export function clearPest(i) { const t = slot(i); if (!t || !t.pest) return false; t.pest = false; st.tended++; changed(); gain(3); return true; }
export function prune(i) { const t = slot(i); if (!t || t.pruned || stageOf(t) < 2) return false; t.pruned = true; st.tended++; changed(); gain(4); return true; }
export function remove(i) { if (!slot(i)) return false; delete st.slots[i]; changed(); return true; }
export function harvest(i) {
  const t = slot(i); if (!t || stageOf(t) < 4) return null;
  const q = quality(t), n = 2 + q + (FAV[t.sp] === season().id ? 1 : 0);
  if (!inv.giveAll({ [t.sp]: n })) { inv.fullToast(); return null; } // V2 Sprint 7.3: the fruit stays on the tree until there is room
  if (q === 3) { inv.add('coin', 10); inv.add('fragment', 1); st.q3++; }
  st.harvests++; st.sp[t.sp] = (st.sp[t.sp] || 0) + 1;
  t.grow = STAGE_AFTER_HARVEST; t.pruned = false; gain(4 + 2 * q); changed();
  return { sp: t.sp, n, q };
}

// one in-game day passes: watered, pest-free trees grow
export function advance(day = clock.day) {
  const rain = weather.type === 'rain';
  for (const t of Object.values(st.slots)) {
    if (t.wat && !t.pest && !isWinter()) t.grow++;
    t.age++; if (t.wat) t.wd++;
    t.wat = rain;
    if (stageOf(t) >= 2 && !t.pest && !isWinter() && Math.random() < 0.18) t.pest = true;
  }
  st.day = day; changed();
}
on('newday', e => { const day = e?.day ?? clock.day; if (st.day < day) advance(day); }); // V2 Sprint 4: one growth day per day crossed
if (!st.day) { st.day = clock.day; save(); }

export const needsCare = () => Object.entries(st.slots).filter(([i, t]) => +i < slotsOpen() && (!t.wat || t.pest)).length;

// the picture of a tree for the panel and the world: a string key that changes whenever it should look different
export const look = t => (t ? `${t.sp}${stageOf(t)}${t.wat ? '' : 'd'}${t.pest ? 'p' : ''}` : 'empty');

const kinds = n => Object.keys(st.sp).length >= n;
registerMore([
  { id: 'or_plant', group: '果園', name: '第一棵樹', desc: '種下一棵果樹', test: () => st.planted >= 1, reward: { coin: 30 } },
  { id: 'or_h1', group: '果園', name: '第一次收成', desc: '收成 1 次', test: () => st.harvests >= 1, reward: { coin: 40 } },
  { id: 'or_h10', group: '果園', name: '果園主人', desc: '累計收成 10 次', test: () => st.harvests >= 10, reward: { coin: 150, title: '果園主人' }, prog: () => [Math.min(st.harvests, 10), 10] },
  { id: 'or_h30', group: '果園', name: '果園大豐收', desc: '累計收成 30 次', test: () => st.harvests >= 30, reward: { coin: 400, title: '果園大亨' }, prog: () => [Math.min(st.harvests, 30), 30] },
  { id: 'or_q3', group: '果園', name: '三星果實', desc: '收成一次三星品質', test: () => st.q3 >= 1, reward: { fragment: 5 } },
  { id: 'or_sp4', group: '果園', name: '四種果樹', desc: '四種水果都收成過', test: () => kinds(4), reward: { coin: 120 }, prog: () => [Object.keys(st.sp).length, 4] },
  { id: 'or_full', group: '果園', name: '種滿果園', desc: '同時種滿 12 棵樹', test: () => Object.keys(st.slots).length >= MAX_SLOTS, reward: { coin: 200, title: '果園設計師' } },
  { id: 'or_dried', group: '果園', name: '做出果乾', desc: '製作果乾', test: c => c.made('dried') > 0, reward: { coin: 20 } },
  { id: 'or_jam', group: '果園', name: '做出果醬', desc: '製作果醬', test: c => c.made('jam') > 0, reward: { coin: 30 } },
  { id: 'or_juice', group: '果園', name: '做出果汁', desc: '製作果汁', test: c => c.made('juice') > 0, reward: { coin: 40 } },
  { id: 'or_pie', group: '果園', name: '做出水果派', desc: '製作水果派', test: c => c.made('pie') > 0, reward: { coin: 60, title: '甜點師' } },
]);
