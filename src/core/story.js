// Story state (who you have met, boss reports, cabin furniture) and the main-line stages shown on screen.
import { emit } from './events.js';
import { count, hasBag, ownedTools } from './inventory.js';
import { isOpen } from './world.js';
import { ellisAway, ELLIS_STONE, TRAIL_ENTRY } from './opening.js'; // V2 Phase 1: the expedition opening (D2)

const KEY = 'forest-camp.story';
export const st = { met: {}, aff: {}, talk: {}, reports: {}, checks: {}, cabin: {}, comm: {}, hintLvl: {} };
try { Object.assign(st, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* first run */ }
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode */ } emit('story', {}); };

export const PACK = { html: ['html-css-1'], css: ['css-1'], webpage: ['html-css-1', 'css-1'], js: ['javascript-1'], jq: ['jquery-1'] };
// how many questions of the given packs are done (mode doesn't matter here: this only opens doors, it is not a score)
export function doneIn(packs) {
  const L = window.__learn; if (!L?.ready) return 0;
  return Object.keys(L.state().done).filter(id => packs.includes(L.byId[id]?.pack)).length;
}
export const doneAll = () => (window.__learn?.ready ? Object.keys(window.__learn.state().done).length : 0);

export const BRIDGE = { wood: 10, stone: 6, q: 6 };
export const PASS = { stone: 8, q: 5 };

const need = (have, n) => `${Math.min(have, n)}/${n}`;
// main line: the first unfinished stage is what the screen shows
import { level as bLevel } from '../ui/build.js';
import { level as xpLevel } from './progress.js';
const stored = (k, f) => { try { return f(JSON.parse(localStorage.getItem(k) || '{}')); } catch (e) { return 0; } }; // read lazily so this file needs no import of the world modules
const surveyCount = () => stored('forest-camp.survey', o => Object.keys(o.got || {}).length);
const stoneCount = () => stored('forest-camp.stones', o => Object.keys(o.done || {}).length);
const baseStones = () => stored('forest-camp.stones', o => Object.keys(o.done || {}).filter(k => +k < 6).length);
const islandVisits = () => stored('forest-camp.island', o => o.visits || 0);
const settleStage = () => stored('forest-camp.settle', o => o.stage || 1);
const chestStats = () => ({ opened: stored('forest-camp.chests', o => o.opened || 0) });
// `at` says where to go: a map tag, a place name, an NPC, or "the nearest unfinished survey point / chest" (see ui/guide.js)
export const STAGES = [
  { id: 'lia', title: '到營地公告欄找莉亞', at: { tag: 'board' }, hint: () => '營火北邊的公告欄。按 E 說話。', done: () => !!st.met.lia },
  { id: 'bag', title: '在工作台照雷恩的圖紙做出背包', at: { tag: 'workbench' }, hint: () => `工作台在營火旁。已完成 ${need(doneAll(), 2)} 題`, done: () => hasBag() },
  // V2 Phase 1 (D2): 艾莉絲 has not come back to camp; she is copying the 花圃石碑 in 花野. From day 4 she is back at her institute.
  { id: 'ellis', title: '找到兩天沒回營地的艾莉絲', at: { xy: sc => (!ellisAway() ? null : sc.regionAtXY(sc.hero.x, sc.hero.y) === 4 ? TRAIL_ENTRY : ELLIS_STONE), tag: 'institute' }, hint: () => (ellisAway() ? '莉亞說她往西北的花野去了，要看一塊刻字的石碑。營地西北角的林緣有一條小徑，地上有腳印。' : '艾莉絲回到營地西邊的研究所了。'), done: () => !!st.met.ellis },
  { id: 'bridge', title: '建好木橋，通往河的東岸', at: { tag: 'bridge' }, hint: () => `${ownedTools().axe ? '' : '還沒有斧頭：先撿樹枝 3、石頭 2（營地附近地上就有），到工作台「製作」斧頭，再砍樹拿木材。'}木材 ${need(count('wood'), BRIDGE.wood)}、石頭 ${need(count('stone'), BRIDGE.stone)}、HTML／CSS 題 ${need(doneIn(PACK.webpage), BRIDGE.q)}（營地東邊河上的木橋工地）`, done: () => isOpen('bridge') }, // FC-FINAL-014: say how to get the axe
  { id: 'ren', title: '過橋，找東岸工坊的雷恩', at: { poi: 'ren' }, hint: () => '橋的東端再往東走一小段。', done: () => !!st.met.ren },
  { id: 'tools', title: '做出斧頭、鎬子與釣竿', at: { tag: 'workbench' }, hint: () => `在工作台製作。已有 ${Object.values(ownedTools()).filter(Boolean).length}/3 樣`, done: () => ['axe', 'pick', 'rod'].every(k => ownedTools()[k]) },
  { id: 'home', title: '把小屋整修到 Lv1', at: { tag: 'house' }, hint: () => `小屋在營火附近，按 E 進去再到改建，或到公告欄的「建設」。需要開拓等級 1（現在 Lv${xpLevel()}）`, done: () => bLevel('home') >= 1 },
  { id: 'survey', title: '幫諾拉測量：收集 2 塊地圖碎片', at: { survey: true }, hint: () => `到野外的測量點（漂浮的黑色石碑）按 E（${Math.min(surveyCount(), 2)}/2）。南野最近（開拓等級 2；測量點若在河的東岸，還要先蓋好木橋）；花野要經過需要許可證的區域。諾拉的地圖桌會算出現在走不走得到。`, done: () => surveyCount() >= 2 },
  { id: 'chest', title: '打開第一個野外寶箱', at: { chest: true }, hint: () => '寶箱散在各個區域，每天早上換位置。木寶箱最容易。', done: () => chestStats().opened >= 1 },
  { id: 'pass', title: '清理落石，打開北邊的橋', at: { tag: 'rockfall' }, hint: () => `鎬子、石頭 ${need(count('stone'), PASS.stone)}、JavaScript 題 ${need(doneIn(PACK.js), PASS.q)}（岩地礦場北邊的橋被落石堵住）`, done: () => isOpen('pass') },
  { id: 'workshop', title: '蓋好工坊', at: { tag: 'plot:workshop' }, hint: () => '營火附近的空地。木材、石頭、銅幣和一組試煉。需要木橋與開拓等級 2。', done: () => bLevel('workshop') >= 1 },
  { id: 'stone', title: '找到並解讀第一塊界碑', at: { stone: true }, hint: () => '野外立著刻有程式的石碑（繪石族留下的），走到旁邊按 E，看懂它印出什麼。', done: () => stoneCount() >= 1 },
  { id: 'outpost', title: '讓營地升級為前哨站', at: { tag: 'board' }, hint: () => '需要：木橋、工坊 Lv1、認識雷恩。到公告欄找莉亞的「營地發展」查看。升級後新隊員小岩搬來。', done: () => settleStage() >= 2 },
  { id: 'village', title: '讓營地升級為小村', at: { tag: 'board' }, hint: () => `需要：公會 Lv1、清好北邊落石橋、解讀 3 塊界碑（${Math.min(stoneCount(), 3)}/3）。升級後木匠琪琪搬來。`, done: () => settleStage() >= 3 },
  { id: 'portal', title: '解讀 4 塊界碑，喚醒營地的石環', at: { stone: true }, hint: () => `最初的 6 塊界碑散在野外各處，已解讀 ${Math.min(baseStones(), 4)}/4。第四塊讀完，營地東北邊的石環會醒來。`, done: () => baseStones() >= 4 },
  { id: 'chapter', title: '第一章：請諾拉把地圖攤開', at: { tag: 'board' }, hint: () => '公告欄找莉亞，「營地發展」裡列著還差什麼。不需要全部居民或全部滿級。', done: () => stored('forest-camp.sites', o => !!(o._flags && o._flags['chapter.1'])) },
  { id: 'island', title: '穿過石環，前往星砂島', at: { portal: true }, hint: () => '營地東北邊的石環，走到旁邊按 E。島上有新的材料、測量點和第九塊界碑。', done: () => islandVisits() >= 1 },
];
// the homework bosses (A1–A4) are optional side missions on the notice board; they pay perks but never block the main line
export const current = () => STAGES.find(s => !s.done()) || null;
