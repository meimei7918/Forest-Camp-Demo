// Buildings you can upgrade with wood, stone and coins. Each has Lv1 and Lv2; Lv3 is shown but locked.
// Kept deliberately small: no timers, nothing to feed, and everything that pays out does it by itself once a day.
import { subsidy } from '../learn/ledger.js';
import * as escrow from '../core/escrow.js';
import { atLeast as siteAt } from '../core/sites.js';
import { emit, on } from '../core/events.js';
import * as inv from '../core/inventory.js';
import { ITEMS } from '../core/inventory.js';
import { st } from '../core/story.js';
import { isOpen } from '../core/world.js';
import { clock } from '../core/clock.js';
import { esc, num } from './common.js';
import { level as lvlOf } from '../core/progress.js';
import { trial } from '../core/trial.js';
import { marketBonus, wellOn } from '../core/projects.js';
// FC-FINAL-017: a cost above the backpack's 20-per-kind limit can only be gathered once the warehouse is linked (倉庫 Lv2)
const overBag = c => Object.entries(c).filter(([k, n]) => !inv.EXEMPT.includes(k) && n > inv.MAX_EACH).map(([k]) => ITEMS[k]);
const bagNote = c => { const o = overBag(c); return o.length && !inv.linked() ? `<p class="muted">${esc(o.join('、'))}超過背包每種 ${inv.MAX_EACH} 個：可以分批交進工地（按「先交身上有的」），交了就不會不見。</p>` : ''; }; // V2 Sprint 6: escrow

const KEY = 'forest-camp.build';
let lv = { workshop: 0, guild: 0, farm: 0, home: 0, institute: 0, orchard: 0, lamp: 1, drillDay: 0, studyDay: 0 };
try { lv = { ...lv, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* first run */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(lv)); } catch (e) { /* private mode */ } };
export const level = id => lv[id] || 0;
export const _setLevel = (id, n) => { lv[id] = n; save(); emit('build', { id, level: n }); }; // dev mode / tests only (V2 Sprint 6.1 checks)

export const BUILD = {
  workshop: { packs: [['javascript-1'], ['javascript-1', 'html-css-1']], name: '工坊', plot: 'plot:workshop', can: () => isOpen('bridge') && lvlOf() >= 2, why: '蓋好木橋，並且開拓等級到 2。',
    cost: [{ wood: 16, stone: 8, coin: 100 }, { wood: 40, stone: 20, coin: 300, ore: 6, darkwood: 4 }],
    fx: ['錯題特訓：每天第一次完成，靈感碎片 +1', '錯題特訓：靈感碎片 +2；樹木與岩石重生快 1 天'] },
  guild: { packs: [['jquery-1'], ['jquery-1', 'javascript-1']], name: '公會', plot: 'plot:guild', can: () => lv.workshop >= 1 && lvlOf() >= 3, why: '工坊蓋好，並且開拓等級到 3。',
    cost: [{ wood: 20, stone: 8, coin: 150, reed: 4 }, { wood: 45, stone: 24, coin: 450, reed: 8, darkwood: 6 }],
    fx: ['Boss 回報的銅幣 +25%、碎片 +1；每日委託多 20% 銅幣', 'Boss 回報的銅幣 +50%、碎片 +2；每日委託多 40% 銅幣'] },
  farm: { packs: [['html-css-1', 'css-1'], ['html-css-1', 'css-1', 'javascript-1']], name: '農地', plot: 'plot:farm', can: () => isOpen('bridge'), why: '蓋好木橋、過河之後才能開墾。',
    cost: [{ wood: 12, coin: 80, wheat: 4 }, { wood: 30, stone: 10, coin: 250, wheat: 10, peat: 4 }],
    fx: ['每天早上自動收成：漿果 ×1、香草 ×1（水井完工後再多漿果 ×2、香草 ×1）', '每天早上自動收成：漿果 ×2、香草 ×1、野果 ×1（水井完工後再多漿果 ×2、香草 ×1）'] }, // FC-FINAL-017: text now matches the payout code below (farmDaily); the numbers themselves are unchanged
  home: { packs: [['html-css-1'], ['html-css-1', 'css-1']], name: '小屋', plot: 'house', can: () => lvlOf() >= 1, why: '開拓等級到 1（多做幾題挑戰）。',
    cost: [{ wood: 16, stone: 6, coin: 100 }, { wood: 40, stone: 15, coin: 320, darkwood: 6 }],
    // V2 Sprint 8C: the text now says what the morning supply (below, `if (h)`) actually gives; it promised wood that was never paid
    fx: ['每天早上小屋補給：樹枝 ×1', '每天早上小屋補給：樹枝 ×2、野花 ×1'] },
};
BUILD.institute = { packs: [['html-css-1', 'css-1', 'javascript-1', 'jquery-1'], ['html-css-1', 'css-1', 'javascript-1', 'jquery-1']], name: '研究所', plot: 'institute', can: () => !!st.met.ellis, why: '先認識艾莉絲。',
  cost: [{ wood: 12, stone: 8, coin: 100 }, { wood: 32, stone: 20, coin: 300, crystal: 4 }],
  fx: ['每天第一次完成新題目，額外 +1 靈感碎片；室內多了地形模型與黑板', '每天第一次完成新題目，額外 +2 靈感碎片；室內多了大書牆與望遠鏡'] };
BUILD.orchard = { packs: [['css-1'], ['css-1', 'html-css-1']], name: '果園小屋', plot: 'house:orchard', can: () => isOpen('bridge'), why: '蓋好木橋、過河之後才能整修。',
  cost: [{ wood: 16, coin: 100, wheat: 3 }, { wood: 36, stone: 10, coin: 280, peat: 4, fruit: 10 }],
  fx: ['阿禾收購價 +5%；果園多 4 格（共 8 格）；解鎖果乾與果醬；室內多了碗櫃與搖椅', '阿禾收購價 +10%；果園再多 4 格（共 12 格）；榨汁坊解鎖果汁與水果派；室內多了石砌壁爐與儲藏櫃'] };
// V2 Sprint 6: Lv3 of every camp building needs PROCESSED regional products and a staffed regional site, so the camp grows with
// the regions (GDD: 營地建築升級需要區域產品). Effects scale with the level where the code already does (payouts, bonuses);
// the building art stays the Lv2 art (no Lv3 sprite exists). Costs are TEST values.
const LV3 = {
  workshop: { cost: { coin: 500, wood: 30, metal_part: 4, cut_stone: 4 }, site: 'quarry', why: '石恩在採石場工作（岩地）。', fx: '雷恩的正式工坊：可以做防風燈與路燈；礦脈採收多 1 個礦石。' },
  guild: { cost: { coin: 600, wood: 30, darkwood_plank: 4, dye: 2 }, site: 'guard', why: '凱爾在南路守衛小屋（南野）。', fx: 'Boss 回報的銅幣 +75%、碎片 +3；每日委託多 60% 銅幣。' },
  farm: { cost: { coin: 450, wood: 30, peat: 6, glass: 2 }, site: 'farm', why: '禾生在果樹林的農地工作。', fx: '每天早上自動收成：漿果 ×3、香草 ×2、野果 ×1（水井另計）。' },
  home: { cost: { coin: 500, wood: 30, cut_stone: 4, glass: 2 }, site: 'mill', why: '艾文的磨坊開工了。', fx: '每天早上小屋補給：樹枝 ×3、野花 ×1，石砌的牆冬天更暖。' },
  institute: { cost: { coin: 500, glass: 4, crystal: 4 }, site: 'ranger', why: '巡山小屋修好了（雪山觀測）。', fx: '每天第一次完成新題目，額外 +3 靈感碎片。' },
  orchard: { cost: { coin: 500, wood: 30, sugar: 4, glass: 2 }, site: 'apiary', why: '米菈的蜂場開工了（花野）。', fx: '阿禾收購價 +15%。' },
};
for (const [id, x] of Object.entries(LV3)) { const b = BUILD[id]; b.cost.push(x.cost); b.fx.push(x.fx); b.packs.push(b.packs[1]); b.why3 = x.why; b.site3 = x.site; }
export const MAX_LV = 3;
const canAt = (id, L) => BUILD[id].can() && (L < 2 || siteAt(BUILD[id].site3, 'staffed'));
export const sellBonus = () => 0.05 * level('orchard') + marketBonus();
export const guildCommission = () => 1 + 0.2 * level('guild');
// workshop: once a day, finishing a wrong-answer drill pays out
export function drillBonus() {
  const n = level('workshop');
  if (!n || lv.drillDay === clock.day) return 0;
  lv.drillDay = clock.day; save();
  return subsidy('drill', n); // V2 Sprint 6: fragments only on a day with new learning (learn/ledger.js)
}
export const respawnBonus = () => (level('workshop') >= 2 ? 1 : 0);

// V2 Sprint 6: counts include materials already handed in for this level (core/escrow.js)
const ekOf = id => `build:${id}:${level(id) + 1}`;
const costTxt = (c, ek) => Object.entries(c).map(([k, n]) => { const h = ek ? escrow.heldOf(ek, k) : 0, have = h + inv.count(k); return `<span class="${have >= n ? 'ok' : 'no'}">${ITEMS[k]} ${num(have)}/${n}${h ? `（已交 ${h}）` : ''}</span>`; }).join('　');
const canHand = (id, c) => Object.entries(c).some(([k, n]) => k !== 'coin' && escrow.heldOf(ekOf(id), k) < n && inv.count(k) > 0) && !escrow.covered(ekOf(id), c);

const PACK_NAME = { 'html-css-1': 'HTML', 'css-1': 'CSS', 'javascript-1': 'JavaScript', 'jquery-1': 'jQuery' };
const TRIAL_N = [3, 5, 5];
const trialTxt = (packs, L) => `綜合試煉：${TRIAL_N[L]} 題（${packs.map(p => PACK_NAME[p]).join('＋')}，含一題要自己寫的）`;

// gear that is not a building: the hand lamp gets a brighter Lv2
export const lampLevel = () => lv.lamp || 1;
const GEAR = { lamp: { name: '手提燈', own: () => !!inv.ownedTools().lamp, why: '先到工作台做一盞手提燈。', cost: { ore: 2, fragment: 3, coin: 30 }, packs: ['html-css-1', 'css-1', 'javascript-1'], n: 3,
  fx: '玻璃罩加強：照亮範圍變大、光更穩，夜裡走遠一點也不怕。' } };

// V2 Sprint 3: compact rows (name, level, one status chip); only the focused / first buildable row is open, the rest expand on click.
export function buildPanel(focus) {
  const ids = Object.keys(BUILD), status = id => { const b = BUILD[id], L = num(level(id)); return L >= b.cost.length ? 'done' : !canAt(id, L) ? 'locked' : escrow.covered(ekOf(id), b.cost[L]) ? 'ready' : 'missing'; };
  const openId = focus || ids.find(id => status(id) === 'ready') || null;
  const CHIP = { done: ['完成', 'done'], locked: ['未解鎖', 'locked'], ready: ['可以動工', 'ready'], missing: ['缺材料', 'missing'] };
  const rows = ids.map(id => {
    const b = BUILD[id], L = num(level(id)), next = b.cost[L], unlocked = L < b.cost.length && canAt(id, L), stt = status(id); // stored level: number only (SEC-08)
    const btn = L >= b.cost.length ? '' : unlocked ? `<button class="${stt === 'ready' ? 'primary' : 'ghost'}" data-b="${id}" ${stt === 'ready' ? '' : 'disabled'}>${L ? '升級到 Lv' + (L + 1) : '動工 Lv1'}（先過試煉）</button>` : '';
    const body = `${L ? `<p class="ok">現在 Lv${L}：${esc(b.fx[L - 1])}</p>` : ''}${L < b.cost.length ? `<p>${L ? '下一級' : '蓋好後'}：${esc(b.fx[L])}</p>${unlocked ? costTxt(next, ekOf(id)) + (canHand(id, next) ? `<button class="ghost" data-hand="${id}">先交身上有的材料</button>` : '') + bagNote(next) + `<p class="muted">${esc(trialTxt(b.packs[L], L))}</p>` : `<p class="muted">解鎖條件：${esc(L >= 2 ? b.why3 : b.why)}</p>`}` : ''}${btn}`;
    return `<details class="bld${focus === id ? ' now' : ''}"${openId === id ? ' open' : ''}><summary><b>${esc(b.name)}</b> <span class="muted">Lv${L}</span> <span class="tag ${CHIP[stt][1]}">${CHIP[stt][0]}</span></summary><div class="bldbody">${body}</div></details>`;
  }).join('');
  const g = GEAR.lamp, gl = num(lampLevel(), 1);
  const gear = `<details class="bld"><summary><b>${g.name}</b> <span class="muted">Lv${gl}</span> <span class="tag ${gl >= 2 ? 'done' : 'missing'}">${gl >= 2 ? '完成' : '可升級'}</span></summary><div class="bldbody">${gl >= 2 ? `<p class="ok">${esc(g.fx)}</p>` : `<p>下一級：${esc(g.fx)}</p><p>${g.own() ? costTxt(g.cost) : esc(g.why)}</p><p class="muted">綜合試煉：${g.n} 題（HTML／CSS／JavaScript 各一類）</p>
    <button class="ghost" data-gear="lamp" ${g.own() && inv.has(g.cost) ? '' : 'disabled'}>升級（先過試煉）</button>`}</div></details>`;
  return `<div class="v2"><style>.v2 details.bld{border:1px solid #ffffff14;border-radius:8px;margin:4px 0;padding:4px 8px}.v2 details.bld>summary{cursor:pointer;display:flex;gap:8px;align-items:center}.v2 details.bld.now{border-color:#d9c27a88}
    .v2 .bldbody{padding:4px 0 6px}.v2 .tag{font-size:11px;border-radius:4px;padding:0 5px}.v2 .tag.ready{background:#3f6b3a}.v2 .tag.missing{background:#5a4630}.v2 .tag.locked{background:#444}.v2 .tag.done{background:#2f4a5a}</style>
    <p class="lead">升級前要先過一組綜合試煉；過了才扣材料。答錯、看提示都不扣東西。</p>${rows}<h3 style="margin:10px 0 4px">隨身器具</h3>${gear}</div>`;
}
export function wireBuild(root, again) {
  const away = async opts => { root.hidden = true; const r = await trial(opts); root.hidden = false; emit('lock', { on: true }); return r; };
  root.querySelectorAll('[data-b]').forEach(btn => {
    btn.onclick = async () => {
      const id = btn.dataset.b, b = BUILD[id], L = level(id), c = b.cost[L];
      if (!c || !canAt(id, L) || !escrow.covered(ekOf(id), c)) return;
      const r = await away({ key: `build:${id}:${L + 1}`, title: `${b.name} Lv${L + 1} 綜合試煉`, packs: b.packs[L], n: TRIAL_N[L], hard: L >= 1 });
      if (!r.ok) { emit('toast', { text: '試煉先放著也沒關係，材料沒有動。想好了再來。' }); return again(id); }
      if (!escrow.pay(`build:${id}:${L + 1}`, c)) return again(id);
      lv[id] = L + 1; save();
      emit('build', { id, level: lv[id] });
      emit('toast', { text: `${b.name} 升到 Lv${lv[id]}！${b.fx[lv[id] - 1]}` });
      again(id);
    };
  });
  root.querySelectorAll('[data-hand]').forEach(btn => { btn.onclick = () => { const id = btn.dataset.hand, mv = escrow.contribute(ekOf(id), BUILD[id].cost[level(id)]); if (Object.keys(mv).length) emit('toast', { text: `交進工地：${Object.entries(mv).map(([k, n]) => `${ITEMS[k]} ${n}`).join('、')}` }); again(id); }; });
  root.querySelectorAll('[data-gear]').forEach(btn => {
    btn.onclick = async () => {
      const g = GEAR.lamp;
      if (!g.own() || !inv.has(g.cost) || lampLevel() >= 2) return;
      const r = await away({ key: 'gear:lamp:2', title: '手提燈 Lv2 綜合試煉', packs: g.packs, n: g.n, hard: false });
      if (!r.ok || !inv.has(g.cost)) return again();
      inv.remove(g.cost); lv.lamp = 2; save(); emit('lampup', { level: 2 });
      emit('toast', { text: '手提燈升到 Lv2！照得更遠更穩。' });
      again();
    };
  });
}

// the institute pays a little for each day you learn something new
on('challenge', ({ mode } = {}) => {
  if (mode === 'reference') return; // V2: reading the reference answer is not "learning something new" for the subsidy
  const n = level('institute');
  if (!n || lv.studyDay === clock.day) return;
  lv.studyDay = clock.day; save(); inv.add('fragment', n);
  emit('toast', { text: `研究所補貼：今天第一次學到新東西，靈感碎片 +${n}` });
});

// the daily payouts
on('newday', () => {
  const got = [];
  const give = (id, n) => { if (n) { inv.add(id, n); got.push(`${ITEMS[id]} ×${n}`); } };
  const f = level('farm'), h = level('home');
  if (f) { give('berry', f + (wellOn() ? 2 : 0)); give('herb', Math.ceil(f / 2) + (wellOn() ? 1 : 0)); if (f >= 2) give('fruit', 1); }
  if (h) { give('branch', h); if (h >= 2) give('flower', 1); }
  if (got.length) emit('toast', { text: `今天早上的補給：${got.join('、')}` });
});
