// 成就: only "獨立完成" counts for the learning ones; everything else is about making, building, exploring and keeping at it.
// An achievement is checked from game state (never from a counter that could drift), pays out once, and is never taken back.
import { emit, on } from './events.js';
import * as inv from './inventory.js';
import { clock } from './clock.js';
import { st } from './story.js';
import { level as lvlOf, streak, best } from './progress.js';
import { killsTotal } from './monsterlog.js';
import { WATERS, dexOf } from './fish.js';
import { CATALOG, ROOMS, ownedList } from './decorcat.js';
import { level as bld, lampLevel } from '../ui/build.js';
import { made, seenCount, flag, setFlag } from './stats.js';
import { isOpen } from './world.js';
import * as wrongLog from '../learn/log.js';
import * as sch from './schedule.js';
import { passed } from './trial.js';

const KEY = 'forest-camp.ach';
let got = {};
try { got = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { got = {}; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(got)); } catch (e) { /* private mode */ } };

export const GROUPS = ['學習', '週計畫', '製作', '建設', '家具', '釣魚', '怪物', '果園', '探索', '成長'];
const ALL_FURN = Object.keys(ROOMS).reduce((n, b) => n + (CATALOG[b] || []).length, 0);

function snapshot() {
  const L = window.__learn, done = L?.ready ? L.state().done : {}, ind = {};
  let indTotal = 0, doneTotal = 0;
  for (const [id, d] of Object.entries(done)) {
    const pk = L.byId[id]?.pack; doneTotal++;
    if (d.mode === 'independent') { indTotal++; ind[pk] = (ind[pk] || 0) + 1; }
  }
  let weeks = {}; try { weeks = JSON.parse(localStorage.getItem('forest-camp.weeks') || '{}'); } catch (e) { weeks = {}; }
  const wk = Object.entries(weeks).map(([n, r]) => ({ n: +n, ...r }));
  const practiceWeeks = wk.filter(w => w.claimed?.practice).map(w => w.n).sort((a, b) => a - b);
  let run = 0, bestRun = 0;
  practiceWeeks.forEach((n, i) => { run = i && n === practiceWeeks[i - 1] + 1 ? run + 1 : 1; bestRun = Math.max(bestRun, run); });
  const dex = dexOf(), caught = {}; let catches = 0;
  for (const [k, v] of Object.entries(dex)) { catches += v; caught[k.split(':')[1]] = 1; }
  const tools = inv.ownedTools();
  return {
    ind, indTotal, doneTotal, level: lvlOf(), streak: streak(), best: best(), day: clock.day,
    tools, made, bld, lampLv: lampLevel(), kills: killsTotal(), catches, species: Object.keys(caught).filter(k => k !== 'bag').length,
    waterDone: r => WATERS[r].fish.filter(([f]) => f !== 'bag').every(([f]) => dex[`${r}:${f}`]),
    furn: Object.keys(ROOMS).reduce((n, b) => n + ownedList(b).length, 0), seen: seenCount(),
    trials: passed(''), permit: id => passed(`permit:${id}`) > 0, reports: st.reports || {},
    practiceWeeks: practiceWeeks.length, practiceRun: bestRun,
    quizPerfect: wk.some(w => w.quiz && w.quiz.first.indep === w.quiz.first.total),
    hwFull: wk.some(w => w.claimed?.hw && Object.values(w.steps || {}).length && Object.values(w.steps).every(s => s.mode === 'independent')),
    hwDone: wk.filter(w => w.claimed?.hw).length, filed: sch.history().filter(([, r]) => r.text !== '已上傳').length,
    wrongCleared: flag('hadWrong') && wrongLog.open().length === 0, hadWrong: wrongLog.open().length > 0,
  };
}

const A = (id, group, name, desc, test, reward, prog) => ({ id, group, name, desc, test, reward, prog });
const N = (id, group, name, desc, get, need, reward) => A(id, group, name, desc, c => get(c) >= need, reward, c => [Math.min(get(c), need), need]);
const PK = { html: 'html-css-1', css: 'css-1', js: 'javascript-1', jq: 'jquery-1' };

export const LIST = [
  // 學習
  N('first', '學習', '第一步', '獨立完成 1 題', c => c.indTotal, 1, { coin: 20 }),
  N('html20', '學習', '結構建築師', 'HTML 獨立完成 20 題', c => c.ind[PK.html] || 0, 20, { wood: 10, title: '結構建築師' }),
  N('css20', '學習', '造型師', 'CSS 獨立完成 20 題', c => c.ind[PK.css] || 0, 20, { flower: 10, title: '造型師' }),
  N('js30', '學習', '邏輯工匠', 'JavaScript 獨立完成 30 題', c => c.ind[PK.js] || 0, 30, { ore: 5, title: '邏輯工匠' }),
  N('jq20', '學習', '魔法師學徒', 'jQuery 獨立完成 20 題', c => c.ind[PK.jq] || 0, 20, { fragment: 8, title: '魔法師學徒' }),
  N('ind50', '學習', '穩紮穩打', '獨立完成 50 題', c => c.indTotal, 50, { fragment: 6 }),
  N('ind100', '學習', '百題達人', '獨立完成 100 題', c => c.indTotal, 100, { coin: 150, fragment: 10 }),
  N('ind200', '學習', '二百題的旅程', '獨立完成 200 題', c => c.indTotal, 200, { coin: 300, fragment: 20, title: '學者' }),
  N('trial1', '學習', '第一次綜合試煉', '通過 1 個綜合試煉', c => c.trials, 1, { coin: 30 }),
  N('trial5', '學習', '試煉老手', '通過 5 個綜合試煉', c => c.trials, 5, { fragment: 6 }),
  N('trial15', '學習', '試煉大師', '通過 15 個綜合試煉', c => c.trials, 15, { coin: 200, fragment: 12 }),
  A('permit_timber', '學習', '伐木許可', '取得伐木許可', c => c.permit('timber'), { wood: 8 }),
  A('permit_mining', '學習', '採礦許可', '取得採礦許可', c => c.permit('mining'), { ore: 3 }),
  A('permit_deep', '學習', '深水漁權', '取得深水漁權', c => c.permit('deep'), { coin: 60 }),
  A('permit_forage', '學習', '森林採集許可', '取得森林採集許可', c => c.permit('forage'), { herb: 5, mushroom: 3 }),
  A('permit_all', '學習', '四證在手', '取得全部許可證', c => ['timber', 'mining', 'deep', 'forage'].every(c.permit), { coin: 150, title: '持證開拓者' }),
  A('boss_a1', '學習', 'A1 完成', '回報作業 Boss A1', c => !!c.reports.A1, { coin: 40 }),
  A('boss_a2', '學習', 'A2 完成', '回報作業 Boss A2', c => !!c.reports.A2, { coin: 50 }),
  A('boss_a3', '學習', 'A3 完成', '回報作業 Boss A3', c => !!c.reports.A3, { coin: 60 }),
  A('boss_a4', '學習', 'A4 完成', '回報作業 Boss A4', c => !!c.reports.A4, { coin: 80 }),
  N('streak3', '學習', '連續三天', '連續學習 3 天', c => c.best, 3, { coin: 30 }),
  N('streak7', '學習', '全勤一週', '連續學習 7 天', c => c.best, 7, { fragment: 6, title: '全勤一週' }),
  N('streak14', '學習', '兩週不間斷', '連續學習 14 天', c => c.best, 14, { coin: 150 }),
  N('streak30', '學習', '一個月的習慣', '連續學習 30 天', c => c.best, 30, { coin: 400, fragment: 25, title: '習慣養成' }),
  A('wrong0', '學習', '錯題清零', '錯題本全部複習完', c => c.wrongCleared, { fragment: 10 }),
  // 週計畫
  N('wk1', '週計畫', '本週練習', '完成 1 週的練習', c => c.practiceWeeks, 1, { coin: 40 }),
  N('wk4', '週計畫', '週週不漏', '連續 4 週完成當週練習', c => c.practiceRun, 4, { coin: 200, title: '週週不漏' }),
  A('quiz100', '週計畫', '小考滿分', '單週小考獨立完成全部題目', c => c.quizPerfect, { coin: 50 }),
  N('hw1', '週計畫', '一週作業', '完成 1 次作業步驟', c => c.hwDone, 1, { coin: 40 }),
  A('hwfull', '週計畫', '不靠提示', '一週作業的每個步驟都獨立完成', c => c.hwFull, { coin: 100, title: '不靠提示' }),
  N('rep1', '週計畫', '第一次回報', '填寫 1 次回報', c => c.filed, 1, { coin: 20 }),
  N('rep10', '週計畫', '回報十次', '填寫 10 次回報', c => c.filed, 10, { coin: 100 }),
  N('rep30', '週計畫', '回報三十次', '填寫 30 次回報', c => c.filed, 30, { coin: 300, title: '穩定回報' }),
  // 製作
  A('mk_axe', '製作', '做出斧頭', '製作斧頭', c => !!c.tools.axe, { wood: 3 }),
  A('mk_pick', '製作', '做出鎬子', '製作鎬子', c => !!c.tools.pick, { stone: 3 }),
  A('mk_rod', '製作', '做出釣竿', '製作釣竿', c => !!c.tools.rod, { coin: 20 }),
  A('mk_lamp', '製作', '做出手提燈', '製作手提燈', c => !!c.tools.lamp, { coin: 30 }),
  A('mk_torch', '製作', '做出火把', '製作火把', c => c.made('torch') > 0, { branch: 4 }),
  A('mk_lantern', '製作', '做出掛燈', '製作掛燈', c => c.made('lantern') > 0, { coin: 30 }),
  A('mk_street', '製作', '做出路燈', '把火把升級成路燈', c => c.made('streetlamp') > 0, { coin: 60 }),
  N('mk_torch10', '製作', '火把工坊', '累計製作 10 次火把', c => c.made('torch'), 10, { branch: 10 }),
  // 建設
  ...[['workshop', '工坊'], ['guild', '公會'], ['farm', '農地'], ['home', '小屋'], ['institute', '研究所'], ['orchard', '果園小屋']].flatMap(([id, nm]) => [
    A(`b_${id}1`, '建設', `${nm} Lv1`, `把${nm}升到 Lv1`, c => c.bld(id) >= 1, { coin: 40 }),
    A(`b_${id}2`, '建設', `${nm} Lv2`, `把${nm}升到 Lv2`, c => c.bld(id) >= 2, { coin: 80, fragment: 3 }),
  ]),
  A('b_lamp2', '建設', '手提燈 Lv2', '升級手提燈', c => c.lampLv >= 2, { coin: 60 }),
  A('b_all', '建設', '全部滿級', '六棟建築都升到 Lv2', c => ['workshop', 'guild', 'farm', 'home', 'institute', 'orchard'].every(b => c.bld(b) >= 2), { coin: 300, title: '營地建設者' }),
  A('bridge', '建設', '木橋完工', '蓋好木橋', () => isOpen('bridge'), { coin: 50 }),
  A('pass', '建設', '落石清開', '清開北邊的橋', () => isOpen('pass'), { coin: 70 }),
  // 家具：每 3 到 5 件一個
  ...[3, 6, 10, 15, 20, 25, 30, 40].filter(n => n <= ALL_FURN).map(n => N(`f${n}`, '家具', `佈置 ${n} 件`, `擁有 ${n} 件家具`, c => c.furn, n, { coin: 20 + n * 4, ...(n >= 20 ? { title: n >= 30 ? '室內設計師' : '佈置能手' } : {}) })),
  // 釣魚
  N('fish1', '釣魚', '第一條魚', '釣到 1 條魚', c => c.catches, 1, { coin: 10 }),
  N('fish50', '釣魚', '釣魚五十', '累計釣到 50 條魚', c => c.catches, 50, { coin: 120 }),
  N('fish200', '釣魚', '釣魚二百', '累計釣到 200 條魚', c => c.catches, 200, { coin: 400, title: '釣魚達人' }),
  N('sp5', '釣魚', '五種魚', '釣到 5 種不同的魚', c => c.species, 5, { coin: 60 }),
  N('sp10', '釣魚', '十種魚', '釣到 10 種不同的魚', c => c.species, 10, { coin: 150 }),
  N('sp15', '釣魚', '魚圖鑑完成', '釣到 15 種不同的魚', c => c.species, 15, { coin: 300, title: '魚圖鑑' }),
  ...Object.entries(WATERS).map(([r, w]) => A(`water${r}`, '釣魚', `${w.name}集滿`, `${w.name}的魚（除了塑膠袋）全部釣過`, c => c.waterDone(+r), { coin: 50 + 10 * r })),
  // 怪物
  N('kill1', '怪物', '第一隻怪物', '打倒 1 隻知識怪物', c => c.kills, 1, { coin: 15 }),
  N('kill10', '怪物', '怪物獵人', '打倒 10 隻', c => c.kills, 10, { coin: 80 }),
  N('kill50', '怪物', '獵人 50', '打倒 50 隻', c => c.kills, 50, { coin: 250, title: '獵人' }),
  N('kill150', '怪物', '獵人 150', '打倒 150 隻', c => c.kills, 150, { coin: 600, fragment: 20 }),
  // 探索
  N('see3', '探索', '走出營地', '走過 3 個區域', c => c.seen, 3, { coin: 30 }),
  N('see6', '探索', '走遍半張地圖', '走過 6 個區域', c => c.seen, 6, { coin: 80 }),
  N('see9', '探索', '地圖全開', '走過全部 9 個區域', c => c.seen, 9, { coin: 200, title: '探險家' }),
  // 成長
  N('day3', '成長', '營地第三天', '在營地度過 3 天', c => c.day, 3, { coin: 20 }),
  N('day10', '成長', '營地第十天', '在營地度過 10 天', c => c.day, 10, { coin: 80 }),
  N('day30', '成長', '營地一個月', '在營地度過 30 天', c => c.day, 30, { coin: 300 }),
  N('lv3', '成長', '開拓 Lv3', '開拓等級 3', c => c.level, 3, { coin: 30 }),
  N('lv5', '成長', '開拓 Lv5', '開拓等級 5', c => c.level, 5, { coin: 80 }),
  N('lv8', '成長', '開拓 Lv8', '開拓等級 8', c => c.level, 8, { coin: 200 }),
  N('lv10', '成長', '開拓 Lv10', '開拓等級 10', c => c.level, 10, { coin: 400, title: '資深開拓者' }),
];
export const registerMore = list => { for (const a of list) if (!LIST.some(x => x.id === a.id)) LIST.push(a); };

export const unlocked = id => !!got[id];
export const count = () => Object.keys(got).length;
export const titles = () => LIST.filter(a => got[a.id] && a.reward?.title).map(a => a.reward.title);
export const rewardText = r => Object.entries(r || {}).filter(([k]) => k !== 'title').map(([k, n]) => `${inv.ITEMS[k] || k} ×${n}`).concat(r?.title ? [`稱號「${r.title}」`] : []).join('、');
export const status = () => { const c = snapshot(); return LIST.map(a => ({ ...a, got: !!got[a.id], at: got[a.id], p: a.prog ? a.prog(c) : null })); };

export function check() {
  if (wrongLog.open().length) setFlag('hadWrong');
  const c = snapshot(), fresh = [];
  for (const a of LIST) { if (got[a.id]) continue; let ok = false; try { ok = !!a.test(c); } catch (e) { ok = false; } if (ok) { got[a.id] = clock.day || 1; fresh.push(a); } }
  if (!fresh.length) return;
  save();
  for (const a of fresh) for (const [k, n] of Object.entries(a.reward || {})) if (k !== 'title') inv.add(k, n);
  emit('toast', { text: fresh.length > 2 ? `🏆 解鎖 ${fresh.length} 個成就：${fresh.slice(0, 3).map(a => a.name).join('、')}…（日誌可看全部）` : `🏆 成就解鎖：${fresh.map(a => `${a.name}（${rewardText(a.reward)}）`).join('；')}` });
  emit('achievement', { ids: fresh.map(a => a.id) });
}

export function initAchievements() {
  let t; const soon = () => { clearTimeout(t); t = setTimeout(check, 400); };
  for (const ev of ['challenge', 'tools', 'build', 'gate', 'monsterkill', 'progress', 'newday', 'trialresult', 'weekquizdone', 'permit', 'story', 'lampup', 'torchact', 'region', 'fishresult', 'inventory']) on(ev, soon);
  setInterval(check, 5000); setTimeout(check, 2500);
}
