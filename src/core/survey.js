// 製圖師諾拉的地圖碎片: every wild region has one survey point. Standing at it and answering a short free-to-fail trial draws
// that region onto Nora's map. Fragments pay milestone rewards, and 6 of them are needed before the A4 map cave opens.
import { emit } from './events.js';
import * as inv from './inventory.js';
import { registerMore } from './achievements.js';

const KEY = 'forest-camp.survey';
export const NAMES = { 0: '花野', 1: '岩地礦場', 2: '雪山', 3: '暗影森林', 5: '東谷湖', 6: '沼澤', 7: '南野', 8: '果樹林', 9: '星砂島' };
export const HARD = [1, 2, 3, 6];
export const NEED_A4 = 6;
export const MILESTONES = [
  [2, { coin: 60, fragment: 3 }, '諾拉：「兩塊了，已經能看出營地周圍的輪廓。」'],
  [4, { coin: 120, fragment: 6, ore: 2 }, '諾拉送你一支測量用的鉛筆（礦石 ×2）。'],
  [6, { coin: 200, fragment: 10 }, '六塊碎片！雪山冰洞（A4 森林製圖）的門打開了。'],
  [8, { coin: 400, fragment: 20, title: '製圖師' }, '整張森林地圖完成了。你是真正的製圖師。'],
];
let st = { got: {}, pos: {}, paid: {} };
try { st = { ...st, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* first run */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode */ } };
export const count = () => Object.keys(st.got).filter(k => k !== '9').length; // 星砂島 is a bonus fragment, not one of the eight
export const has = reg => !!st.got[reg];
export const posOf = reg => st.pos[reg] || null;
export const setPos = (reg, p) => { st.pos[reg] = p; save(); };
export function record(reg, mode) {
  if (st.got[reg]) return false;
  st.got[reg] = { mode, at: Date.now() }; save();
  if (reg === 9) { inv.add('coin', 150); inv.add('fragment', 6); emit('toast', { text: '星砂島的地圖碎片到手！銅幣 +150、靈感碎片 +6' }); emit('survey', {}); return true; }
  emit('toast', { text: `${NAMES[reg]}的地圖碎片到手！（${count()}／8）` });
  for (const [n, reward, text] of MILESTONES) {
    if (count() < n || st.paid[n]) continue;
    st.paid[n] = 1; save();
    for (const [k, v] of Object.entries(reward)) if (k !== 'title') inv.add(k, v);
    setTimeout(() => emit('toast', { text: `${text}（${Object.entries(reward).filter(([k]) => k !== 'title').map(([k, v]) => `${inv.ITEMS[k]} ×${v}`).join('、')}${reward.title ? `、稱號「${reward.title}」` : ''}）` }), 1500);
  }
  emit('survey', {}); return true;
}
export const title = () => st.paid[8] ? '製圖師' : '';

registerMore([
  { id: 'sv_1', group: '探索', name: '第一塊地圖碎片', desc: '完成一個測量點', test: () => count() >= 1, reward: { coin: 30 } },
  { id: 'sv_4', group: '探索', name: '半張地圖', desc: '收集 4 塊地圖碎片', test: () => count() >= 4, reward: { coin: 100 }, prog: () => [Math.min(count(), 4), 4] },
  { id: 'sv_8', group: '探索', name: '製圖師', desc: '收集全部 8 塊地圖碎片', test: () => count() >= 8, reward: { coin: 300, title: '製圖師' }, prog: () => [count(), 8] },
]);
