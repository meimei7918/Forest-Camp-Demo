// 季節與節日: 28 days a season, 4 seasons a year. Day 1 is the first day of spring. Each season changes the weather odds, the
// colour of the light, what bites, what you find when gathering and what 阿禾 pays well for. Each season has one festival
// (day 14) with three small tasks and a reward, and every villager has a birthday. Nothing here ever takes anything away.
import { emit, on } from './events.js';
import * as inv from './inventory.js';
import { clock } from './clock.js';
import { registerMore } from './achievements.js';
import { st } from './story.js';
import { killsToday } from './monsterlog.js';

import { SEASON_DAYS, SEASONS, calendar, season, isWinter } from './calendar.js';
import { weather } from './weather.js'; // V2 Sprint 8C: optional weather-sensitive fishing and gathering
export { SEASON_DAYS, SEASONS, calendar, season, isWinter };

// which fish like which season (multiplies their weight)
export const FISH_SEASON = {
  spring: { guppy: 1.6, moss: 1.5, clown: 1.3 }, summer: { bass: 1.5, clown: 1.6, shell: 1.4, bluegill: 1.2 },
  autumn: { tench: 1.8, bluegill: 1.4, flounder: 1.4, snail: 1.3 }, winter: { octo: 2, star: 2, eel: 1.8, guppy: 0.4, clown: 0.5 },
};
// V2 Sprint 8C (optional, never a penalty): some fish bite better in rain or fog (their weights only go up; other fish keep their
// weights, so their share of catches is a little smaller on those days). No catch, tool or item is lost in any weather.
export const FISH_WEATHER = { rain: { bass: 1.3, tench: 1.5, eel: 1.6, snail: 1.4 }, fog: { moss: 1.4, flounder: 1.3 } };
export function weightedRoll(table, type = weather.type) { // REV3: callers pass the weather where it happens
  const S = FISH_SEASON[season().id] || {}, WX = FISH_WEATHER[type] || {}, w = table.map(([k, p]) => [k, p * (S[k] || 1) * (WX[k] || 1)]), sum = w.reduce((a, [, p]) => a + p, 0);
  let r = Math.random() * sum; for (const [k, p] of w) { if (r < p) return k; r -= p; } return w[0][0];
}
// an extra item now and then when gathering in the right season
const GATHER = { spring: ['flower', 'herb'], summer: ['berry', 'fruit'], autumn: ['mushroom', 'fruit', 'leaf'], winter: ['wool', 'ore', 'branch'] };
export const gatherBonus = id => (GATHER[season().id] || []).includes(id) && Math.random() < 0.4;
export const inDemand = id => season().demand.includes(id);
// V2 Sprint 8C: an extra find in rain or fog (checked only when the season bonus did not trigger)
const GATHER_WEATHER = { rain: ['mushroom', 'herb', 'reed'], fog: ['mushroom', 'foxglove'] };
export const weatherBonus = (id, type = weather.type) => (GATHER_WEATHER[type] || []).includes(id) && Math.random() < 0.35;
export const WEATHER_TIP = { rain: '雨天（選做）：鱸魚、金鯉、黑鰻比較會上鉤；菇、香草、蘆葦比較好找。', fog: '霧天（選做）：綠藻球、泥鯰比較多；菇和毛地黃比較好找。' };

// ---- festivals -------------------------------------------------------------------------------------------------
export const FEST_DAY = 14;
const todayN = id => todayGain(id);
const sum = ids => ids.reduce((n, i) => n + todayGain(i), 0);
const FISH = ['bass', 'clown', 'flounder', 'octo', 'bluegill', 'guppy', 'snail', 'axolotl', 'eel', 'tench', 'moss', 'shell', 'dollar', 'star'];
export const FESTIVALS = [
  { name: '花朝節', blurb: '春天的花開了，大家採花、掛花，把整個營地妝點起來。', tasks: [
    { text: '今天採 8 朵野花', get: () => [Math.min(todayN('flower'), 8), 8] },
    { text: '（選做）節日試煉 5 題：不做也能領節慶獎勵', trial: true },
    { text: '今天和 2 位村民聊天', get: () => [Math.min(talked(), 2), 2] }], reward: { coin: 150, fragment: 8, flower: 6 } },
  { name: '螢火夜', blurb: '夏夜的河邊亮著螢火蟲，大家釣魚、聊天、比誰釣得多。', tasks: [
    { text: '今天釣到 3 條魚', get: () => [Math.min(sum(FISH), 3), 3] },
    { text: '（選做）節日試煉 5 題：不做也能領節慶獎勵', trial: true },
    { text: '今天打倒 3 隻知識怪物', get: () => [Math.min(killsToday(), 3), 3] }], reward: { coin: 160, fragment: 8, ore: 2 } },
  { name: '豐收祭', blurb: '秋天收成，阿禾今天的收購價特別好（加一成，所有加成合計最多 +25%）。', tasks: [
    { text: '今天收到 6 個水果', get: () => [Math.min(sum(['apple', 'orange', 'pear', 'peach', 'fruit']), 6), 6] },
    { text: '（選做）節日試煉 5 題：不做也能領節慶獎勵', trial: true },
    { text: '今天賺到 100 銅幣', get: () => [Math.min(todayN('coin'), 100), 100] }], reward: { coin: 200, fragment: 10, wood: 10 } },
  { name: '星燈節', blurb: '冬夜最長，大家把燈點亮，互相問候。', tasks: [
    { text: '今天做出 2 個火把或掛燈', get: () => [Math.min(sum(['torch', 'lantern']), 2), 2] },
    { text: '（選做）節日試煉 5 題：不做也能領節慶獎勵', trial: true },
    { text: '今天和 3 位村民聊天', get: () => [Math.min(talked(), 3), 3] }], reward: { coin: 220, fragment: 12, stone: 8 } },
];
export const festivalToday = () => { const c = calendar(); return c.dayIn === FEST_DAY ? { ...FESTIVALS[c.idx], idx: c.idx, year: c.year } : null; };
export const festKey = () => { const c = calendar(); return `${c.year}-${c.idx}`; };
export const nextFestival = () => { const c = calendar(); const left = c.dayIn <= FEST_DAY ? FEST_DAY - c.dayIn : SEASON_DAYS - c.dayIn + FEST_DAY; return { left, ...(c.dayIn <= FEST_DAY ? FESTIVALS[c.idx] : FESTIVALS[(c.idx + 1) % 4]) }; };
export const festTrialKey = () => `fest:${festKey()}`;
export const festTrialDone = () => !!window.__learn?.state().trials[festTrialKey()];
export const festTasks = () => { const f = festivalToday(); return f ? f.tasks.map(t => { const [cur, need] = t.trial ? [festTrialDone() ? 1 : 0, 1] : t.get(); return { text: t.text, cur, need, trial: !!t.trial, optional: !!t.trial, ok: cur >= need }; }) : []; };

const FKEY = 'forest-camp.fest';
let fs = { claimed: {}, told: 0 };
try { fs = { ...fs, ...JSON.parse(localStorage.getItem(FKEY) || '{}') }; } catch (e) { /* first run */ }
const fsave = () => { try { localStorage.setItem(FKEY, JSON.stringify(fs)); } catch (e) { /* private mode */ } };
export const festClaimed = () => !!fs.claimed[festKey()];
export const festTotal = () => Object.keys(fs.claimed).length;
export function claimFestival() {
  const f = festivalToday(); if (!f || festClaimed() || !festTasks().every(t => t.ok || t.optional)) return false; // V2 Sprint 8C: GDD 無強制五題 — the trial is optional
  fs.claimed[festKey()] = 1; fsave();
  for (const [k, n] of Object.entries(f.reward)) inv.add(k, n);
  emit('toast', { text: `${f.name}完成！${Object.entries(f.reward).map(([k, n]) => `${inv.ITEMS[k]} ×${n}`).join('、')}` });
  emit('festivaldone', {}); return true;
}
export const festReward = f => Object.entries(f.reward).map(([k, n]) => `${inv.ITEMS[k]} ×${n}`).join('、');

// ---- birthdays -------------------------------------------------------------------------------------------------
export const BIRTHDAYS = { lia: [0, 5, '莉亞'], hao: [2, 2, '阿禾'], wan1: [0, 20, '米娜'], ellis: [1, 9, '艾莉絲'], ren: [2, 21, '雷恩'], nora: [3, 3, '諾拉'], wan2: [3, 25, '老周'] };
export const birthdayToday = () => { const c = calendar(); return Object.entries(BIRTHDAYS).filter(([, [s, d]]) => s === c.idx && d === c.dayIn).map(([id, [, , n]]) => ({ id, name: n })); };
export const isBirthday = id => birthdayToday().some(b => b.id === id);

// ---- what you gathered today (diffs of the inventory) ---------------------------------------------------------
const GKEY = 'forest-camp.gains';
let gains = { day: 0, g: {} }, last = inv.all();
try { gains = { ...gains, ...JSON.parse(localStorage.getItem(GKEY) || '{}') }; } catch (e) { /* first run */ }
if (gains.day !== clock.day) gains = { day: clock.day, g: {} };
export function todayGain(id) { if (gains.day !== clock.day) gains = { day: clock.day, g: {} }; return gains.g[id] || 0; }
on('inventory', ({ counts }) => {
  if (gains.day !== clock.day) gains = { day: clock.day, g: {} };
  for (const [k, v] of Object.entries(counts)) { const d = v - (last[k] || 0); if (d > 0 && k !== '_') gains.g[k] = (gains.g[k] || 0) + d; }
  last = { ...counts };
  try { localStorage.setItem(GKEY, JSON.stringify(gains)); } catch (e) { /* private mode */ }
});
const talked = () => Object.entries(st.talk || {}).filter(([k, v]) => !k.endsWith('q') && v === clock.day).length;

// ---- the day starts ---------------------------------------------------------------------------------------------
export function announceDay() {
  const c = calendar(), f = festivalToday(), b = birthdayToday(), msgs = [];
  if (c.dayIn === 1) msgs.push(`${c.season.name}天來了。${c.season.note}`);
  if (f && fs.told !== clock.day) msgs.push(`今天是${f.name}！日誌裡的「日曆」可以看節日任務。`);
  if (b.length && fs.told !== clock.day) msgs.push(`今天是${b.map(x => x.name).join('、')}的生日，聊天和送禮好感加倍。`);
  if (msgs.length) { fs.told = clock.day; fsave(); emit('toast', { text: msgs.join('　') }); }
  emit('season', { id: c.season.id, day: c.dayIn });
}
on('newday', () => { announceDay(); });
setTimeout(announceDay, 3500);

registerMore([
  { id: 'fest_spring', group: '成長', name: '花朝節', desc: '完成花朝節任務', test: () => Object.keys(fs.claimed).some(k => k.endsWith('-0')), reward: { coin: 60 } },
  { id: 'fest_summer', group: '成長', name: '螢火夜', desc: '完成螢火夜任務', test: () => Object.keys(fs.claimed).some(k => k.endsWith('-1')), reward: { coin: 60 } },
  { id: 'fest_autumn', group: '成長', name: '豐收祭', desc: '完成豐收祭任務', test: () => Object.keys(fs.claimed).some(k => k.endsWith('-2')), reward: { coin: 60 } },
  { id: 'fest_winter', group: '成長', name: '星燈節', desc: '完成星燈節任務', test: () => Object.keys(fs.claimed).some(k => k.endsWith('-3')), reward: { coin: 60 } },
  { id: 'fest_all', group: '成長', name: '節日常客', desc: '四個節日都完成過', test: () => [0, 1, 2, 3].every(i => Object.keys(fs.claimed).some(k => k.endsWith(`-${i}`))), reward: { coin: 250, title: '節日常客' } },
  { id: 'year1', group: '成長', name: '營地一年', desc: '在營地度過一整年（112 天）', test: c => c.day >= 113, reward: { coin: 600, fragment: 30, title: '營地一年' } },
]);
