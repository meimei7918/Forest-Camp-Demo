// What bites where. Every water body has its own table; hard fish (d 2–3) ask a question before they come up, and after
// FREE catches a day without a challenge, every fish does. Nothing is ever taken away for a wrong answer.
import { clock } from './clock.js';
import { extraFree } from './perks.js';

export const FRAME = { bass: 0, clown: 1, flounder: 2, octo: 3, bluegill: 4, guppy: 5, snail: 6, axolotl: 7, eel: 8, tench: 9, moss: 10, bag: 11, shell: 12, dollar: 13, star: 14 };
// d = how hard it is to land: 1 just needs good timing, 2 and 3 also need a correct answer
export const DEF = { bass: 2, clown: 1, flounder: 2, octo: 3, bluegill: 1, guppy: 1, snail: 1, axolotl: 3, eel: 3, tench: 3, moss: 1, bag: 1, shell: 1, dollar: 2, star: 3 };
export const FREE = 6;

// region id (0–8, same order as the biome map) → water body name and [fish, weight]
export const WATERS = {
  0: { name: '花野小池', fish: [['clown', 0.3], ['guppy', 0.22], ['snail', 0.14], ['shell', 0.12], ['bluegill', 0.1], ['moss', 0.08], ['bag', 0.04]] },
  1: { name: '礦場水潭', fish: [['bluegill', 0.28], ['dollar', 0.2], ['shell', 0.2], ['bass', 0.18], ['moss', 0.08], ['bag', 0.06]] },
  2: { name: '雪山冰湖', fish: [['bass', 0.3], ['bluegill', 0.25], ['guppy', 0.2], ['octo', 0.1], ['moss', 0.1], ['bag', 0.05]] },
  3: { name: '暗影池', fish: [['flounder', 0.26], ['snail', 0.2], ['moss', 0.18], ['eel', 0.12], ['bluegill', 0.14], ['bag', 0.1]] },
  4: { name: '營地河', fish: [['bass', 0.22], ['bluegill', 0.26], ['guppy', 0.2], ['snail', 0.1], ['moss', 0.1], ['clown', 0.04], ['bag', 0.08]] },
  5: { name: '東谷湖', fish: [['bass', 0.22], ['bluegill', 0.18], ['guppy', 0.14], ['shell', 0.12], ['tench', 0.14], ['star', 0.06], ['dollar', 0.08], ['bag', 0.06]] },
  6: { name: '沼澤', fish: [['flounder', 0.26], ['snail', 0.2], ['moss', 0.2], ['axolotl', 0.1], ['eel', 0.08], ['shell', 0.08], ['bag', 0.08]] },
  7: { name: '南野溪', fish: [['guppy', 0.28], ['bluegill', 0.24], ['clown', 0.14], ['snail', 0.1], ['tench', 0.08], ['moss', 0.08], ['bag', 0.08]] },
  8: { name: '果樹林池', fish: [['clown', 0.26], ['guppy', 0.2], ['bluegill', 0.2], ['dollar', 0.14], ['shell', 0.1], ['bag', 0.1]] },
};
WATERS[9] = { name: '星砂灣', fish: [['clown', 0.24], ['flounder', 0.2], ['octo', 0.14], ['star', 0.12], ['shell', 0.12], ['eel', 0.08], ['bag', 0.1]] };
export const waterOf = region => WATERS[region] || WATERS[4];

const DAY_KEY = 'forest-camp.fishday', DEX_KEY = 'forest-camp.fishdex';
let day = { day: 0, n: 0 }, dex = {};
try { day = { ...day, ...JSON.parse(localStorage.getItem(DAY_KEY) || '{}') }; dex = JSON.parse(localStorage.getItem(DEX_KEY) || '{}'); } catch (e) { /* first run */ }
const keep = () => { try { localStorage.setItem(DAY_KEY, JSON.stringify(day)); localStorage.setItem(DEX_KEY, JSON.stringify(dex)); } catch (e) { /* private mode */ } };
// free catches left today (resets with the in-game day)
export const freeMax = () => FREE + extraFree();
export const freeLeft = () => Math.max(0, freeMax() - (day.day === clock.day ? day.n : 0));
export function useFree() { if (day.day !== clock.day) day = { day: clock.day, n: 0 }; day.n++; keep(); return freeLeft(); }
export function caught(id, region) { const k = `${region}:${id}`; const first = !dex[k]; dex[k] = (dex[k] || 0) + 1; keep(); return first; }
export const dexOf = () => ({ ...dex });
