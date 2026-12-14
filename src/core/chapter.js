// V2 Sprint 9: Chapter One「留給下一個人的地圖」— the ending event X08「一張新的地圖」(諾拉、艾莉絲、小岩、賽拉) and the
// registry of the ten regional WebGIS projects P01–P10 (Master GDD specs/NARRATIVE-AND-QUESTS.md, data/PROJECTS.csv).
//
// The ending's minimum conditions are the GDD's TEST draft: 小村, basic world survey, 4 regions revived, 2 cooperations,
// 6 pillars, 2 projects of different types. The thresholds below are TEST values (docs/DECISIONS.md), not balance decisions.
// Nothing here penalises anything: the conditions only open the ending; the game goes on after it.
// The ending is stored as a sites flag ('chapter.1'), so no new save key and no schema change.
// The reason the 繪石族 left stays open (GDD: 離開原因不定案，保留神祕感) — no line below explains it.
import * as sites from './sites.js';
import * as COOP from './coop.js';
import * as inv from './inventory.js';
import { emit } from './events.js';
import { count as loreCount } from './lore.js';
import { count as surveyCount } from './survey.js';
import { planDone, irrigation } from './siteprod.js';
import { unlocked } from './studystore.js';
import { has as projHas, site as projSite } from './projects.js';
import { registerMore } from './achievements.js';

const stored = (k, f) => { try { return f(JSON.parse(localStorage.getItem(k) || '{}')); } catch (e) { return 0; } };
const settleStage = () => stored('forest-camp.settle', o => o.stage || 1); // read lazily: core/settle.js imports the UI
let lakeStage = () => 0; export const setLakeStage = fn => { lakeStage = fn; }; // core/lake.js needs the world: wired by ui/site.js

// ---- P01–P10 --------------------------------------------------------------------------------------------------------------
// type: 'site' 選址與空間分析 / 'data' 資料與視覺化 / 'web' 網頁與系統 (TEST grouping for "2 different types")
export const TYPES = { site: '選址與空間分析', data: '資料與視覺化', web: '網頁與系統' };
// status: 'game' a game project on the live world (no curriculum review needed) / 'course' a curriculum chain (only counts
// once a human has published it and the player has unlocked it) / 'planned' not implemented in this release
export const PROJ = [
  { id: 'P01', region: '營地', name: '營地資訊系統', type: 'web', status: 'planned', done: () => false },
  { id: 'P02', region: '營地', name: '水井選址', type: 'site', status: 'game', where: '諾拉的地圖桌選位置，公告欄「營地計畫」開工', done: () => projHas('well') && projSite('well')?.status === 'built' },
  { id: 'P03', region: '花野', name: '蜂箱配置', type: 'site', status: 'game', where: '米菈的養蜂屋', done: () => planDone() },
  { id: 'P04', region: '岩地', name: '礦物調查（課程 Chain A）', type: 'data', status: 'course', where: '研究所（課程上線後）', done: () => unlocked('mineralMap') },
  { id: 'P05', region: '雪山', name: '高山觀測（雪線紀錄）', type: 'data', status: 'game', where: '老周的巡山員小屋：走完一輪路標', done: () => (sites.data('ranger').log || []).length > 0 },
  { id: 'P06', region: '暗影森林', name: '森林導航', type: 'web', status: 'planned', done: () => false },
  { id: 'P07', region: '東谷湖', name: '湖心棧橋', type: 'site', status: 'game', where: '阿川的漁寮：畫好棧橋並蓋好', done: () => lakeStage() >= 5 },
  { id: 'P08', region: '沼澤', name: '藥草分布', type: 'site', status: 'planned', done: () => false },
  { id: 'P09', region: '果樹林', name: '農地紀錄與自動灌溉', type: 'data', status: 'game', where: '禾生的農場', done: () => irrigation() },
  { id: 'P10', region: '南野', name: '區域商業（課程 Chain B）', type: 'web', status: 'course', where: '研究所（課程上線後）', done: () => unlocked('stockQuery') },
];
export const projDone = () => PROJ.filter(p => p.done());

// ---- the ending's conditions ------------------------------------------------------------------------------------------------
export const NEED = { stage: 3, survey: 4, regions: 4, coops: 2, pillars: 6, projects: 2, types: 2 }; // TEST
// a region is "revived" when a resident lives at one of its sites; the camp (region 4) is not a wild region
export const revived = () => [...new Set(Object.entries(sites.SITES).filter(([id, d]) => d.region !== 4 && sites.state(id) === 'staffed').map(([, d]) => d.region))];
export function conditions() {
  const pd = projDone(), types = new Set(pd.map(p => p.type)).size, coops = COOP.COOP.filter(COOP.done).length;
  return [
    ['營地升級為小村', settleStage() >= NEED.stage, `${Math.min(settleStage(), 3)}/3 階`],
    [`基本世界測繪：地圖碎片 ${NEED.survey} 塊`, surveyCount() >= NEED.survey, `${surveyCount()}/${NEED.survey}`],
    [`${NEED.regions} 個野外區域有居民入住`, revived().length >= NEED.regions, `${revived().length}/${NEED.regions}`],
    [`完成 ${NEED.coops} 個跨區合作`, coops >= NEED.coops, `${coops}/${NEED.coops}`],
    [`讀過 ${NEED.pillars} 根繪石族石柱`, loreCount() >= NEED.pillars, `${loreCount()}/${NEED.pillars}`],
    [`完成 ${NEED.projects} 個不同類型的區域專案`, pd.length >= NEED.projects && types >= NEED.types, `${pd.length} 個、${types} 類`],
  ];
}
export const ready = () => conditions().every(([, ok]) => ok);
export const isDone = () => sites.flag('chapter.1');
export const REWARD = { coin: 300, fragment: 10 }; // TEST

// the ending scene, built from what this player actually did (AI draft lines — need human review)
export function scene() {
  const L = [];
  const staffed = id => sites.state(id) === 'staffed', who = id => sites.SITES[id].npc.name;
  L.push(['諾拉', '我把這幾個禮拜的測量全攤在桌上了。你看——這已經不是一張空白的地圖。']);
  const reg = revived().map(r => Object.entries(sites.SITES).filter(([id, d]) => d.region === r && staffed(id)).map(([id]) => `${who(id)}`).join('、'));
  if (reg.length) L.push(['諾拉', `這裡住著${reg.slice(0, 5).join('；')}${reg.length > 5 ? '……還有更多' : ''}。每一個點，都是你走過去、請他們留下來的。`]);
  const cs = COOP.COOP.filter(COOP.done);
  if (cs.length) L.push(['艾莉絲', `我把合作的紀錄也畫上去：${cs.map(c => `「${c.title}」`).join('、')}。區域和區域之間，現在有線連著了。`]);
  L.push(['小岩', '石柱上的刻字我都拓下來了。他們把每塊地都記了下來，卻沒寫自己去了哪裡。']);
  const pd = projDone();
  if (pd.length) L.push(['艾莉絲', `還有你做的專案：${pd.map(p => p.name).join('、')}。這些不是課本上的練習，是真的留在這片土地上的東西。`]);
  if (staffed('fortune')) L.push(['賽拉', '牌面上沒有答案。不過我看得出來——下一個拿到這張地圖的人，會比你剛來的時候輕鬆得多。']);
  L.push(['諾拉', '繪石族留下的地圖，是給下一個人的。這一張，就是我們留給下一個人的。']);
  L.push(['', '第一章「留給下一個人的地圖」完成。營地的日子還會繼續——地圖上還有沒畫完的地方。']);
  return L;
}
export function finish() {
  if (isDone()) return { ok: false, why: '這一章已經完成了。' };
  const miss = conditions().filter(([, ok]) => !ok);
  if (miss.length) return { ok: false, why: `還差：${miss.map(([t]) => t).join('、')}` };
  if (!inv.giveAll(REWARD)) return { ok: false, why: '背包和倉庫放不下獎勵：先騰出空間。' };
  sites.setFlag('chapter.1'); emit('chapter', { n: 1 });
  return { ok: true, lines: scene() };
}
registerMore([{ id: 'ch_1', group: '主線', name: '一張新的地圖', desc: '完成第一章「留給下一個人的地圖」', test: () => isDone(), reward: { coin: 100, title: '繪圖的人' } }]);
