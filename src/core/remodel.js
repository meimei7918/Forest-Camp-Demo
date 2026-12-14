// 營地改造: what the player has changed about the camp itself. Buildings get new wall and roof colours, the campfire gets a ring of
// stones, log seats or a blue flame, the notice board gets pennants and a lantern, the cabin gets new wall and floor tints.
// Colours cost a little coin and, for the nicer ones, a washed-up material from 星砂島. Changing back is always free.
import { emit } from './events.js';
import * as inv from './inventory.js';

const KEY = 'forest-camp.remodel';
let st = { paint: {}, fire: { blue: false, ring: false, seats: false }, board: { flag: 'none', lantern: false }, cabin: { wall: 'none', floor: 'none', roof: 'red' } };
try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); st = { ...st, ...o, fire: { ...st.fire, ...o.fire }, board: { ...st.board, ...o.board }, cabin: { ...st.cabin, ...o.cabin } }; } catch (e) { /* first run */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode */ } emit('remodel', {}); };
export const state = () => st;

export const COIN = 20;
// id, label, colour, material needed (null = free apart from the coin)
export const WALLS = [
  ['none', '原本的顏色', null, null], ['cream', '米白', '#e8dcc0', null], ['sage', '薄荷綠', '#9ccfb0', ['starsand', 1]], ['sky', '天空藍', '#8fb8dd', ['starsand', 1]],
  ['rose', '珊瑚粉', '#ee9a8a', ['coral', 1]], ['lilac', '貝殼紫', '#b9a0d6', ['seashell', 1]],
];
export const ROOFS = [
  ['none', '原本的顏色', null, null], ['brown', '深棕', '#6b4a2b', null], ['green', '森林綠', '#3f7a4a', null], ['red', '珊瑚紅', '#d9503e', ['coral', 1]],
  ['blue', '海藍', '#3a6fa8', ['starsand', 1]], ['white', '貝殼白', '#efe6d6', ['seashell', 1]], ['gold', '金黃', '#d9a82e', ['starsand', 2]],
];
export const FLAGS = [['none', '不掛', null, null], ['green', '綠色小旗', '#3f9a55', null], ['red', '紅色小旗', '#c9423a', ['coral', 1]], ['blue', '藍色小旗', '#3a7ac4', ['starsand', 1]], ['pearl', '珍珠白小旗', '#f4ecd6', ['seashell', 1]]];
export const CABIN = [['none', '原本', null, null], ['warm', '暖黃', 0xffe6b0, null], ['mint', '薄荷', 0xcfeedd, ['starsand', 1]], ['rose', '粉紅', 0xf6cfc8, ['coral', 1]], ['lilac', '淡紫', 0xe0d4f2, ['seashell', 1]]];
export const CABIN_ROOFS = [['red', '紅屋頂', '#d9503e', null], ['green', '綠屋頂', '#3f7a4a', null], ['blue', '藍屋頂', '#3a6fa8', ['starsand', 1]]];
export const FIRE = {
  ring: { label: '石頭圍圈', need: { stone: 8 } }, seats: { label: '兩個木頭座位', need: { wood: 6 } }, blue: { label: '藍色火焰', need: { starsand: 3 } },
};
export const LANTERN = { wood: 2, coin: 30 };

export const hutColors = id => { const p = st.paint[id] || {}; return { wall: WALLS.find(w => w[0] === p.wall)?.[2] || null, roof: ROOFS.find(r => r[0] === p.roof)?.[2] || null }; };
const can = need => Object.entries(need).every(([k, n]) => inv.count(k) >= n);
const lack = need => Object.entries(need).filter(([k, n]) => inv.count(k) < n).map(([k, n]) => `${inv.ITEMS[k]} ${inv.count(k)}/${n}`).join('、');
function charge(extra) {
  const need = { coin: COIN, ...(extra ? { [extra[0]]: extra[1] } : {}) };
  if (!can(need)) { emit('toast', { text: `材料不夠：${lack(need)}` }); return false; }
  inv.remove(need); return true;
}
export const costText = extra => `${COIN} 銅幣${extra ? `、${inv.ITEMS[extra[0]]} ×${extra[1]}` : ''}`;

export function paint(id, part, choice, list) {
  const cur = (st.paint[id] || {})[part];
  if (cur === choice) return true;
  const row = list.find(x => x[0] === choice); if (!row) return false;
  if (choice !== 'none' && !charge(row[3])) return false;
  (st.paint[id] ||= {})[part] = choice; save(); return true;
}
export function cabin(part, choice) {
  const cur = st.cabin[part]; if (cur === choice) return true;
  const row = (part === 'roof' ? CABIN_ROOFS : CABIN).find(x => x[0] === choice); if (!row) return false;
  if (choice !== 'none' && (part !== 'roof' || row[3]) && !charge(row[3])) return false;
  st.cabin[part] = choice; save(); return true;
}
export function flag(choice) {
  if (st.board.flag === choice) return true;
  const row = FLAGS.find(x => x[0] === choice); if (!row) return false;
  if (choice !== 'none' && !charge(row[3])) return false;
  st.board.flag = choice; save(); return true;
}
export function lantern(on) {
  if (st.board.lantern === on) return true;
  if (on) { if (!can({ wood: LANTERN.wood, coin: LANTERN.coin })) { emit('toast', { text: `材料不夠：${lack({ wood: LANTERN.wood, coin: LANTERN.coin })}` }); return false; } inv.remove({ wood: LANTERN.wood, coin: LANTERN.coin }); }
  st.board.lantern = on; save(); return true;
}
export function fire(key, on) {
  if (st.fire[key] === on) return true;
  if (on) { const need = FIRE[key].need; if (!can(need)) { emit('toast', { text: `材料不夠：${lack(need)}` }); return false; } inv.remove(need); }
  st.fire[key] = on; save(); return true;
}
