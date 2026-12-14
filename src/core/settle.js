// 開拓階段: 營地 → 前哨站 → 小村. Each step is earned by building and exploring, not by chatting: it changes how the camp looks
// and a new 隊員 moves in. Population is the reward for building. Wrong answers never block anything here; the steps only ask for
// things you build or find.
import { emit, on } from './events.js';
import * as inv from './inventory.js';
import { st } from './story.js';
import { isOpen } from './world.js';
import { level as bLevel } from '../ui/build.js';
import { count as stoneCount, NEED_VILLAGE } from './stones.js';
import { registerMore } from './achievements.js';

const KEY = 'forest-camp.settle';
let s = { stage: 1 };
try { s = { ...s, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* first run */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* private mode */ } };

export const NAMES = { 1: '開拓營地', 2: '前哨站', 3: '小村' };
export const MEMBERS = {
  2: { id: 'yan', name: '小岩', title: '拓印員', act: 'read', off: [-62, -34], r: 40 },
  3: { id: 'qi', name: '琪琪', title: '木匠', act: 'hammer', off: [74, -26], r: 40 },
};
export const REWARD = { 2: { coin: 150, fragment: 5 }, 3: { coin: 400, fragment: 12 } };
// what each step asks for: [text, done?]
export const NEEDS = {
  2: () => [['蓋好木橋', isOpen('bridge')], ['工坊升到 Lv1', bLevel('workshop') >= 1], ['認識雷恩', !!st.met.ren]],
  3: () => [['公會升到 Lv1', bLevel('guild') >= 1], ['清好北邊的落石橋', isOpen('pass')], [`解讀 ${NEED_VILLAGE} 塊界碑（${Math.min(stoneCount(), NEED_VILLAGE)}/${NEED_VILLAGE}）`, stoneCount() >= NEED_VILLAGE]],
};
export const stage = () => s.stage;
export const members = () => Object.entries(MEMBERS).filter(([k]) => s.stage >= +k).map(([, m]) => m);
export const nextNeeds = () => (s.stage < 3 ? NEEDS[s.stage + 1]() : null);

export function check() {
  while (s.stage < 3 && NEEDS[s.stage + 1]().every(([, ok]) => ok)) {
    s.stage++; save();
    const r = REWARD[s.stage], m = MEMBERS[s.stage];
    for (const [k, v] of Object.entries(r)) if (k !== 'title') inv.add(k, v);
    emit('settle', { stage: s.stage, member: m });
    emit('toast', { text: `營地升級為「${NAMES[s.stage]}」！${m.title}${m.name}搬來了。銅幣 +${r.coin}、靈感碎片 +${r.fragment}` });
  }
}
export function initSettle() {
  for (const ev of ['build', 'gate', 'story', 'stone', 'newday']) on(ev, check);
  setTimeout(check, 1500); // old saves that already qualify
}

registerMore([
  { id: 'se_2', group: '建設', name: '前哨站', desc: '營地升級為前哨站，迎來第一位新隊員', test: () => s.stage >= 2, reward: { coin: 50 } },
  { id: 'se_3', group: '建設', name: '小村村長', desc: '營地升級為小村', test: () => s.stage >= 3, reward: { coin: 100, title: '村長' } },
]);
