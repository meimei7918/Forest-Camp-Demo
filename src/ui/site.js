// V2 regional site panel (core/sites.js). One screen: where the site stands (a short step strip), the story line of the current
// state, ONE next step with its cost and a primary button (or what still has to happen first), then — once someone works
// there — that resident's services as compact rows. Opening the panel pauses the clock like every other window.
// Sprint 3: quarry. Sprint 4: greenhouse, apiary (P03 hive plan), farm (P09 irrigation), mill. Rules: core/siteprod.js.
import * as ROADS from '../core/roads.js'; // V2 Sprint 7: road planning at the mapmaker house
import { emit, on } from '../core/events.js';
import * as inv from '../core/inventory.js';
import { ITEMS } from '../core/inventory.js';
import * as sites from '../core/sites.js';
import { SITES } from '../core/sites.js';
import * as P from '../core/siteprod.js';
import { clock } from '../core/clock.js';
import { has as hasPermit } from '../core/permit.js';
import { unlocked as studyUnlocked } from '../core/studystore.js';
import { level as bLevel } from './build.js';
import { esc, ico, modal, sceneSteps } from './common.js';
import { openHivePlan, openFarmQuery, openRoutePlan } from './gisproj.js';
import * as P5 from '../core/siteprod5.js';
import * as escrow from '../core/escrow.js';
import * as FT from '../core/fortune.js';
import { PLACE } from '../world/sites.js';
import { NAMES as RNAMES } from '../core/regions.js';
import { LORE, has as loreHas } from '../core/lore.js';
import { WEATHER_LABEL, WEATHER_ICON, forecastKind, label as wxLabel, SNOW_REGION } from '../core/weather.js';
import * as COOP from '../core/coop.js'; // V2 Sprint 8: cross-character cooperation stories
import * as TRADE from '../core/trade.js'; // V2 Sprint 8B: professional trading tiers
import { SELL } from './npc.js';
import { stage as lakeStage } from '../core/lake.js';
import * as CH from '../core/chapter.js';
import { trustFlags, trustLevel, TRUST_NAME, TRUST_STEPS } from '../core/relations.js';
COOP.setUnlockCheck('mineralMap', () => studyUnlocked('mineralMap'));
CH.setLakeStage(lakeStage); // V2 Sprint 9: P07 counts once the pier is open
COOP.setLakeStage(lakeStage); // V2 Sprint 8B: X01 opens once 阿川 lives in the restored fishing hut
TRADE.setBasePrices(SELL);
let scene = null; // V2 Sprint 8B: the cooperation scene being shown (after completing it, or replayed)
// V2 Sprint 8B: professional trading tiers (core/trade.js): sell trade goods, buy the specialty, the weekly special order
function tradeServices(id) {
  const P = TRADE.PRO[id]; if (!P || !sites.atLeast(id, 'staffed')) return [];
  const t = TRADE.trust(id), out = [];
  const mine = P.goods.filter(k => inv.count(k) > 0);
  out.push({ id: 'tr:info', name: `📦 專業收購（×${TRADE.PRO_MULT[t].toFixed(2)}）`, sub: `收：${P.goods.map(k => ITEMS[k]).join('、')}。今天還收 ${TRADE.sellLeft(id)} 個。信任越高價越好：入住 ×1.10、實作合作 ×1.15、跨區合作 ×1.20。`, btn: '—' });
  for (const k of mine) out.push({ id: `tr:sell:${k}`, name: `賣 ${ITEMS[k]}`, sub: `每個 ${TRADE.buyPrice(id, k)} 幣（阿禾那裡基本價 ${TRADE.base(k)}），身上 ${inv.count(k)}`, btn: '賣 5', off: !TRADE.sellLeft(id), run: () => { const r = TRADE.sellTo(id, k, 5); return r.ok ? r.text : r.why; } });
  const sp = P.spec.item;
  out.push({ id: 'tr:spec', name: `🧺 地方特產：${ITEMS[sp]}`, sub: t >= 2 ? `每份 ${TRADE.specPrice(id)} 幣，今天還留 ${TRADE.specLeft(id)} 份。` : '專業信任到「實作合作」（據點升級一次）後才賣給你。', btn: '買 1', off: t < 2 || !TRADE.specLeft(id), run: () => { const r = TRADE.buySpec(id); return r.ok ? r.text : r.why; } });
  const o = P.order, need = Object.entries(o.need).map(([k, n]) => `${ITEMS[k] || k} ${Math.min(inv.count(k), n)}/${n}`).join('、');
  out.push({ id: 'tr:order', name: `📜 特殊訂單：${o.text}`, sub: t >= 3 ? (TRADE.orderOpen(id) ? `需要：${need}　→ ${TRADE.orderPay(id)} 幣（×${o.mult.toFixed(2)}，每週一張）` : '這週交過了，下週再來。') : '專業信任到「跨區合作」（一起完成一段合作故事）後才會找你。', btn: '交貨', off: t < 3 || !TRADE.orderOpen(id) || !inv.has(o.need), run: () => { const r = TRADE.fillOrder(id); return r.ok ? r.text : r.why; } });
  return out;
}
// V2 Sprint 8: cooperation stories as site services (shown once the resident lives here)
function coopServices(id) {
  if (!sites.atLeast(id, 'staffed')) return [];
  return COOP.forSite(id).map(c => { const s = COOP.status(c); if (s.st === 'hidden') return null;
    const need = Object.entries(c.need).map(([k, n]) => `${ITEMS[k] || k} ${Math.min(inv.count(k), n)}/${n}`).join('、');
    return { id: `coop:${c.id}`, name: `🤝 合作：${c.title}`, sub: s.st === 'done' ? `已完成（${c.cast}）：${c.result}${c.outcome ? `。從今以後：${c.outcome}` : ''}` : `${c.cast}。${s.why ? s.why + '。' : ''}需要：${need}　→ ${c.result}`,
      btn: s.st === 'done' ? (c.scene ? '回顧' : '—') : '交付', off: s.st !== 'ready' && s.st !== 'done', run: () => { if (s.st === 'done') { scene = c; return ''; } const r = COOP.complete(c); if (r.ok) scene = c; return r.ok ? r.text : r.why; } };
  }).filter(Boolean);
}
// V2 Sprint 8: professional trust = flags (GDD): 入住 → 實作合作 (first upgrade) → 跨區合作 (a cooperation story finished)
const trustFlagsOf = id => trustFlags({ staffed: sites.atLeast(id, 'staffed'), level: sites.level(id), cross: COOP.crossDone(id) });
const trustOfSite = id => trustLevel(trustFlagsOf(id));

const MKEY = 'forest-camp.mineday'; // the old mining-permit payout's day key; shared so the mine pays once a day either way
const mineDay = () => { try { return +localStorage.getItem(MKEY) || 0; } catch (e) { return 0; } };
const setMineDay = () => { try { localStorage.setItem(MKEY, String(clock.day)); } catch (e) { /* private mode */ } };
const hrs = m => (m >= 60 ? `${Math.ceil(m / 60)} 小時` : `${m} 分`);
const needTxt = need => Object.entries(need).map(([k, n]) => (k === 'coin' ? `${n} 幣` : `${ITEMS[k] || k} ${n}`)).join(' ＋ ');
const staffed = id => sites.atLeast(id, 'staffed');

// ---- quarry -------------------------------------------------------------------------------------------------------------
export const SMELT = { need: { ore: 3, coin: 5 }, out: 'metal_ingot', n: 1 };
export const DIG_FEE = 10;
export const SUPPLY_ORE = 3; // a 礦工補給 (mill) makes 石恩's dig that day bigger
export const digYield = () => ({ ore: 4 + 2 * sites.level('quarry') + (studyUnlocked('mineralMap') ? 2 : 0), stone: 6 });
const smeltCap = () => (sites.level('quarry') >= 1 ? 6 : 3);

// a production line row: start a batch, or take out what is ready
function lineRow(id, line, { name, sub, cap, can, start, label = '開始' }) {
  const q = sites.queue(id, line), ready = q.filter(sites.isReady), wait = q.filter(b => !sites.isReady(b));
  const next = wait.length ? Math.min(...wait.map(sites.minutesLeft)) : 0;
  return { id: `${line}`, name, sub: `${sub}（${q.length}/${cap}${wait.length ? `，最快 ${hrs(next)} 後好` : ''}）`,
    btn: ready.length ? `取出 ${ready.reduce((n, b) => n + b.n, 0)} 個` : label, off: !ready.length && (!can || q.length >= cap),
    run: () => { if (ready.length) { const d = sites.collect(id, line); return `取出：${d.map(b => `${ITEMS[b.out]} ×${b.n}`).join('、')}。`; } return start(); } };
}

const SERVICES = {
  quarry: () => {
    const out = [];
    if (!staffed('quarry') && hasPermit('mining')) out.push({ id: 'self', name: '自己敲礦脈', sub: '採礦許可證：每天一次，礦石與石頭', btn: mineDay() === clock.day ? '今天採過了' : '採', off: mineDay() === clock.day,
      run: () => { const ore = 3 + bLevel('workshop'), stone = 4; if (!inv.giveAll({ ore, stone })) return '背包和倉庫放不下礦石和石頭：先騰出空間（今天的次數沒有用掉）。'; setMineDay(); return `礦脈採收：礦石 +${ore}、石頭 +${stone}。`; } });
    if (!staffed('quarry')) return out;
    const y = digYield(), done = mineDay() === clock.day || sites.usedToday('quarry', 'dig'), sup = inv.count('miner_supply') > 0;
    out.push({ id: 'dig', name: '委託開採', sub: `石恩帶你挖：礦石 ${y.ore}${sup ? `＋${SUPPLY_ORE}（帶一份礦工補給）` : ''}、石頭 ${y.stone}（工錢 ${DIG_FEE} 幣，每天一次）${studyUnlocked('mineralMap') ? '・照礦物圖找富礦 +2' : ''}`,
      btn: done ? '今天挖過了' : `委託（${DIG_FEE} 幣）`, off: done || inv.count('coin') < DIG_FEE,
      run: () => { const ore = y.ore + (sup ? SUPPLY_ORE : 0); if (!inv.produce(sup ? { coin: DIG_FEE, miner_supply: 1 } : { coin: DIG_FEE }, { ore, stone: y.stone }, { quiet: true })) return '背包和倉庫放不下這次挖到的礦石和石頭：工錢沒有付，今天的次數也沒有用掉。'; sites.markUsed('quarry', 'dig'); setMineDay(); return `石恩挖到礦石 ${ore}、石頭 ${y.stone}。${sup ? '補給吃完了，他今天特別有力氣。' : ''}`; } });
    out.push(lineRow('quarry', 'smelt', { name: '熔煉金屬錠', sub: '礦石 3 ＋ 5 幣 → 金屬錠 1，隔天早上 07:00 好', cap: smeltCap(), can: inv.has(SMELT.need), label: '放進熔爐',
      start: () => { inv.remove(SMELT.need); sites.enqueue('quarry', SMELT.out, SMELT.n); return '礦石放進熔爐了，明天早上來拿。'; } }));
    const mapOk = studyUnlocked('mineralMap');
    out.push({ id: 'survey', name: '礦脈調查（礦物資訊圖）', sub: mapOk ? '完成：小地圖與地圖桌都看得到礦脈；委託開採多 2 個礦石' : '老礦工手記和諾拉的測量對不起來：修好地圖上的 Popup',
      btn: mapOk ? '看地圖桌' : '開始調查', off: false, keep: true,
      run: () => { if (mapOk) window.dispatchEvent(new CustomEvent('camp:openmaptable')); else emit('study', { chain: 'A' }); return null; } });
    return out;
  },

  greenhouse: () => {
    if (!staffed('greenhouse')) return [];
    const beds = sites.queue('greenhouse', 'bed'), ready = beds.filter(sites.isReady), cap = P.bedCap();
    const out = [{ id: 'beds', name: `育苗台 ${beds.length}/${cap}`, sub: beds.length ? beds.map(b => `${ITEMS[b.out]}${sites.isReady(b) ? '（好了）' : `（${Math.ceil(sites.minutesLeft(b) / 1440)} 天）`}`).join('、') : '空著。溫室沒有冬天，什麼季節都能種。',
      btn: ready.length ? `收成 ${ready.reduce((n, b) => n + b.n, 0)} 個` : '—', off: !ready.length,
      run: () => { const d = sites.collect('greenhouse', 'bed'); return `收成：${d.map(b => `${ITEMS[b.out]} ×${b.n}`).join('、')}。`; } }];
    for (const [k, b] of Object.entries(P.BEDS)) out.push({ id: `sow:${k}`, name: `種 ${b.name}`, sub: `${needTxt(b.need)} → ${ITEMS[b.out]} ${b.n}，${b.days} 天`, btn: '種下', off: beds.length >= cap || !inv.has(b.need),
      run: () => { const r = P.sow(k); return r.ok ? r.text : r.why; } });
    out.push(lineRow('greenhouse', 'oil', { name: '蒸花油', sub: `野花 5 ＋ 4 幣 → 花油 1，隔天早上好`, cap: P.oilCap(), can: inv.has(P.OIL.need), label: '蒸',
      start: () => { inv.remove(P.OIL.need); sites.enqueue('greenhouse', P.OIL.out, P.OIL.n, 1, 'oil'); return '芙蘿把野花放進蒸餾瓶。'; } }));
    return out;
  },

  apiary: () => {
    if (!staffed('apiary')) return [];
    const hs = P.hives(), wait = P.honeyWaiting();
    const out = [{ id: 'honey', name: `蜂箱 ${hs.length}/${P.hiveCap()}`, sub: hs.length ? hs.map((h, i) => { const r = P.hiveDaily(h); return `#${i + 1} 花 ${h.f}・樹 ${h.t} → ${r.n ? `${ITEMS[r.kind]} ${r.n}/天` : '太少花，不產蜜'}`; }).join('；') : '還沒放蜂箱。',
      btn: wait ? `收蜜 ${wait} 罐` : '還沒有蜜', off: !wait, run: () => { const g = P.collectHoney(); return Object.keys(g).length ? `收到：${Object.entries(g).map(([k, n]) => `${ITEMS[k]} ×${n}`).join('、')}。` : '背包和倉庫放不下：蜂蜜先留在蜂箱裡。'; } }];
    out.push({ id: 'plan', name: `蜂箱配置圖（WebGIS 專案 P03）${P.planDone() ? '・完成' : ''}`, sub: P.planDone() ? '每個蜂箱每天多 1 罐；世界裡看得到蜂的採蜜範圍。隨時可以重新配置。' : '用環域（buffer）算每個蜂箱周圍有多少花，替蜂箱找好位置。',
      btn: P.planDone() ? '重新配置' : '開始專案', off: false, keep: true, run: () => { openHivePlan(); return null; } });
    return out;
  },

  farm: () => {
    if (!staffed('farm')) return [];
    const d = sites.data('farm'), ps = P.plots().slice(0, P.plotCap()), seed = d.seed || 'wheat', c = P.CROPS[seed];
    const n = { empty: ps.filter(p => !p).length, dry: ps.filter(p => p && !p.wat && !P.ripe(p)).length, ripe: ps.filter(P.ripe).length };
    const fee = 5, done = sites.usedToday('farm', 'water');
    return [
      { id: 'status', name: `田地 ${ps.length} 塊`, sub: `空 ${n.empty}・要澆水 ${n.dry}・可收成 ${n.ripe}。到田邊按 E：空地種下、乾的澆水、熟了收成。${P.irrigation() ? '・自動灌溉中' : ''}`, btn: '—', off: true, run: () => null },
      { id: 'seed', name: `要種的作物：${c.name}`, sub: `${c.name}：${c.days} 天，收 ${ITEMS[c.out]} ${c.n}（種子 ${c.fee} 幣）${inv.count('seed_fine') ? `・有優質種子 ${inv.count('seed_fine')} 包：自動使用（快 1 天、多 2 個）` : ''}`,
        btn: '換一種', off: false, run: () => { const ks = Object.keys(P.CROPS); d.seed = ks[(ks.indexOf(seed) + 1) % ks.length]; sites.persist(); return null; } },
      { id: 'water', name: '請禾生澆水', sub: `今天所有乾的田一起澆（工錢 ${fee} 幣，每天一次）`, btn: done ? '今天澆過了' : `請他澆（${fee} 幣）`, off: done || !n.dry || inv.count('coin') < fee,
        run: () => { inv.remove({ coin: fee }); sites.markUsed('farm', 'water'); ps.forEach((p, i) => P.water(i)); return '禾生把田都澆好了。'; } },
      { id: 'query', name: `農地紀錄與自動灌溉（WebGIS 專案 P09）${P.irrigation() ? '・完成' : ''}`, sub: P.irrigation() ? '每天 07:00 自動澆所有種了東西、還沒熟的田。' : '把田地當成資料表，寫出「哪些田需要澆水」的查詢，再把它變成每天自動執行的規則。',
        btn: P.irrigation() ? '看規則' : '開始專案', off: false, keep: true, run: () => { openFarmQuery(); return null; } },
    ];
  },

  mill: () => {
    if (!staffed('mill')) return [];
    const q = sites.queue('mill', 'mill'), cap = P.millCap(), ready = q.filter(sites.isReady);
    const out = [{ id: 'take', name: `加工台 ${q.length}/${cap}`, sub: q.length ? q.map(b => `${ITEMS[b.out]}${sites.isReady(b) ? '（好了）' : `（${hrs(sites.minutesLeft(b))}）`}`).join('、') : '空著。',
      btn: ready.length ? `取出 ${ready.reduce((n, b) => n + b.n, 0)} 個` : '—', off: !ready.length, run: () => { const d = sites.collect('mill', 'mill'); return `取出：${d.map(b => `${ITEMS[b.out]} ×${b.n}`).join('、')}。`; } }];
    for (const [k, r] of Object.entries(P.MILL)) {
      const need = P.millNeed(k);
      out.push({ id: `mill:${k}`, name: r.name, sub: `${needTxt(need)} → ${ITEMS[r.out]} ${r.n()}，約 ${hrs(r.mins)}${k === 'miner_supply' ? '・帶去岩地，石恩委託開採多 3 個礦石' : ''}`,
        btn: '做', off: q.length >= cap || !inv.has(need), run: () => { const res = P.mill(k); return res.ok ? res.text : res.why; } });
    }
    return out;
  },

  // ---- V2 Sprint 6: camp buildings ------------------------------------------------------------------------------------------
  fortune: () => {
    if (!staffed('fortune')) return [];
    const d = sites.data('fortune'), seen = d.last?.day === clock.day;
    const read = () => { const lv2 = sites.level('fortune') >= 1 /* REV3: lv 1 = Lv2 (one upgrade) */, pl = Object.fromEntries(Object.entries(PLACE).map(([k, p]) => [k, [p.x, p.yb]]));
      const t = [FT.chestReading().text, FT.loreReading().text, lv2 ? FT.siteReading(pl).text : ''].filter(Boolean).join(' '); d.last = { day: clock.day, text: t }; sites.persist(); return t; };
    return [{ id: 'read', name: '今天的觀察', sub: seen ? d.last.text : '賽拉看今天的天色、風向和林子，告訴你寶箱和刻字大概在哪一帶（只說方向，不說位置）。每天一次，不用答題。', btn: seen ? '今天看過了' : '請她看看', off: seen, run: read }];
  },
  mapmaker: () => {
    if (!staffed('mapmaker')) return [];
    const lv2 = sites.level('mapmaker') >= 1 /* REV3: lv 1 = Lv2 */, closed = lv2 ? FT.chestReading().closed : {};
    const rows = RNAMES.slice(0, 9).map((n, r) => { const ss = Object.entries(SITES).filter(([, x]) => x.region === r && !x.planned), found = ss.filter(([id]) => sites.state(id) !== 'hidden').length, lr = LORE.filter(l => l.reg === r), lread = lr.filter(l => loreHas(l.id)).length;
      return `${n}：地點 ${found}/${ss.length}${lr.length ? `・刻字 ${lread}/${lr.length}` : ''}${lv2 ? `・寶箱 ${closed[r] || 0}` : ''}`; });
    return [{ id: 'atlas', name: '諾拉的牆上地圖', sub: rows.join('；') + (lv2 ? '。（寶箱：今天還沒打開的數量）' : '。'), btn: '—', off: true, run: () => null },
      { id: 'roads', name: '規劃道路', sub: `和諾拉一起規劃營地的次要道路，一格一格鋪、當場付：${ROADS.ORDER.map(k => `${ROADS.KINDS[k].name}（${ROADS.costText(k)}）`).join('、')}。石板主幹道是固定的。你已經鋪了 ${ROADS.count()} 格。`, btn: '開始規劃', off: false, keep: true, run: () => { emit('roads:plan'); return null; } },
      // V2 Sprint 7.4: road route selection (cost surface + least-cost path), core/routeplan.js + ui/gisproj.js
      { id: 'route', name: '道路選線（成本面）', sub: `選一個目的地，比較不同權重算出的最小成本路線（濕地、換層、要砍的樹），再寫一組權重做程式任務（一次）；完成後可以把整條路線一次鋪成泥土路。${sites.flag('routeplan') ? '比較題已完成。' : ''}${sites.flag('routecode') ? '程式任務已完成。' : ''}`, btn: '打開選線圖', off: false, keep: true, run: () => { openRoutePlan(); return null; } },
      { id: 'talk', name: '和諾拉說話', sub: '地圖、測量和她的問題，照舊。', btn: '說話', off: false, keep: true, run: () => { emit('npc', { id: 'nora' }); return null; } }];
  },

  // ---- V2 Sprint 5 ---------------------------------------------------------------------------------------------------------
  ranger: () => {
    if (!sites.atLeast('ranger', 'repaired')) return [];
    const seen = P5.roundToday(), n = Object.keys(seen).length, log = sites.data('ranger').log || [], last = log[log.length - 1];
    const out = [{ id: 'round', name: `雪線觀測：今天 ${n}/${P5.cairnCount()} 個路標`, sub: `到山上的路標按 E 記錄高度層、氣溫和積雪。走完一輪估出雪線${staffed('ranger') ? '，沿路找到冰晶（帶高山補給多 1 塊）' : '（第一輪是請老周入住的條件）'}。`, btn: '—', off: true, run: () => null }];
    if (log.length) out.push({ id: 'log', name: `觀測簿（${log.length} 筆）`, sub: log.slice(-4).map(r => `第 ${r.day} 天：雪線約第 ${r.line ?? '?'} 層（${r.rs.map(x => `${x.temp}°`).join(' / ')}）`).join('；'), btn: '—', off: true, run: () => null });
    if (staffed('ranger')) {
      out.push({ id: 'cast', name: '老周的天氣預報', sub: P5.forecastDays().map(f => `第 ${f.day} 天 營地${wxLabel(forecastKind(f.day, 4))}／雪山${wxLabel(forecastKind(f.day, SNOW_REGION))}`).join('、') + '。霧天暗林更暗、雨天適合補水。', btn: '—', off: true, run: () => null });
      out.push({ id: 'talk', name: '和老周說話', sub: '每天一題的山貨問答，還是照舊。', btn: '說話', off: false, keep: true, run: () => { emit('npc', { id: 'wan2' }); return null; } });
    }
    return out;
  },
  wizard: () => {
    const fogRow = { id: 'lightfog', name: `顯示：暗林的霧${P5.lightFog() ? '（淡）' : '（一般）'}`, sub: '看不清楚時可以把暗林的霧調淡；調淡時手提燈也不會變暗。只是顯示設定，不影響進度。', btn: P5.lightFog() ? '恢復一般' : '調淡', off: false, run: () => { P5.setLightFog(!P5.lightFog()); return P5.lightFog() ? '暗林的霧調淡了。' : '暗林的霧恢復一般。'; } };
    if (!staffed('wizard')) return [fogRow];
    const done = sites.usedToday('wizard', 'trial'), out = [];
    for (const [k, t] of Object.entries(P5.TRIALS)) {
      const fee = P5.trialFee(k), locked = t.lv && sites.level('wizard') < t.lv;
      out.push({ id: `trial:${k}`, name: `${t.name}（${t.n} 題）`, sub: locked ? '小屋升級後開放。' : `學費 ${fee} 幣${fee < t.fee ? '（夜行補給：半價）' : ''}；答錯或離開退費。通過：黑木 ${k === 'hard' ? 4 : 2}${k === 'hard' ? '、冰晶 1' : ''}${P5.fogLamp() ? '' : '，第一次通過拿到霧燈'}。每天一次。`,
        btn: done ? '今天出過題了' : `付 ${fee} 幣`, off: done || locked || inv.count('coin') < fee, keep: true, run: () => { const r = P5.startTrial(k); if (!r.ok) emit('toast', { text: r.why }); return null; } });
    }
    out.push(lineRow('wizard', 'plank', { name: '黑木板', sub: `${needTxt(P5.PLANK.need)} → 黑木板 ${sites.level('wizard') >= 1 ? 2 : 1}，約 12 小時`, cap: 1, can: inv.has(P5.PLANK.need), start: () => { const r = P5.plank(); return r.ok ? r.text : r.why; } }));
    out.push(fogRow);
    out.push({ id: 'lamp', name: `霧燈${P5.fogLamp() ? '：有了' : '：還沒有'}`, sub: '暗林常年起霧，燈的照明範圍只剩一半；有霧燈就不受影響。', btn: '—', off: true, run: () => null });
    return out;
  },
  herbalist: () => {
    if (!staffed('herbalist')) return [];
    const q = sites.queue('herbalist', 'herb'), cap = P5.herbCap(), ready = q.filter(sites.isReady), d = sites.data('herbalist');
    const out = [{ id: 'take', name: `藥台 ${q.length}/${cap}`, sub: (q.length ? q.map(b => `${ITEMS[b.out]}${sites.isReady(b) ? '（好了）' : `（${hrs(sites.minutesLeft(b))}）`}`).join('、') : '空著。') + `・合作 ${d.coop || 0} 批（每 ${P5.COOP_EVERY} 批分 ${P5.COOP_PAY} 幣）`,
      btn: ready.length ? `取出 ${ready.reduce((n, b) => n + b.n, 0)} 個` : '—', off: !ready.length, run: () => { const r = sites.collect('herbalist', 'herb'); return `取出：${r.map(b => `${ITEMS[b.out]} ×${b.n}`).join('、')}。`; } }];
    for (const [k, r] of Object.entries(P5.HERB)) {
      const need = P5.herbNeed(k);
      out.push({ id: `herb:${k}`, name: r.name, sub: `${needTxt(need)}・${r.use}`, btn: '做', off: q.length >= cap || !inv.has(need), run: () => { const res = P5.brew(k); return res.ok ? res.text : res.why; } });
    }
    return out;
  },
  guard: () => {
    if (!staffed('guard')) return [];
    const nv = P5.nextVisit(), out = [{ id: 'when', name: '商隊行程', sub: !staffed('caravan') ? '南路盡頭的停靠點修好、寫信之後，商隊才會開始來。' : P5.visiting() ? `商隊現在在停靠點（每 ${P5.period()} 天來一次，停 ${P5.stay()} 天）。` : `下次：第 ${nv} 天（每 ${P5.period()} 天來一次，停 ${P5.stay()} 天）。錯過也沒關係。`, btn: '—', off: true, run: () => null }];
    if (staffed('caravan')) for (const k of ['salt', 'sugar']) out.push({ id: `pre:${k}`, name: `預訂${ITEMS[k]}`, sub: `請凱爾寫信，下次商隊多帶 1 份（最多 ${P5.PRE_MAX} 份，到時再付錢）`, btn: '預訂', off: false, run: () => { const r = P5.preorder(k); return r.ok ? r.text : r.why; } });
    return out;
  },
  caravan: () => {
    if (!staffed('caravan')) return [];
    if (!P5.visiting()) return [{ id: 'away', name: '商隊不在', sub: `伊娜的馬車下次第 ${P5.nextVisit()} 天到（守衛小屋可以預訂）。`, btn: '—', off: true, run: () => null }];
    const out = [];
    for (const [k, v] of Object.entries({ ...P5.STOCK, ...(sites.level('caravan') >= 1 ? P5.STOCK_LV2 : {}) })) {
      const left = P5.stockLeft(k);
      out.push({ id: `buy:${k}`, name: `${ITEMS[k]}（剩 ${left}）`, sub: `${v.price} 幣一份${k === 'salt' ? '・磨坊做麵包會改用鹽' : ''}`, btn: '買 1', off: left <= 0 || inv.count('coin') < v.price, run: () => { const r = P5.buy(k); return r.ok ? r.text : r.why; } });
    }
    for (const o of P5.ORDERS) { const done = P5.orderDone(o.id); out.push({ id: `ord:${o.id}`, name: `收購：${o.text}`, sub: `付 ${o.pay} 幣・每次停靠一張`, btn: done ? '交過了' : '交貨', off: done || !inv.has(o.need), run: () => { const r = P5.fill(o.id); return r.ok ? r.text : r.why; } }); }
    return out;
  },
};

const STRIP = [['discovered', '發現'], ['cleared', '清理'], ['repaired', '修復'], ['staffed', '入住']];
// V2 Sprint 6: counts include what was handed in earlier for this step (core/escrow.js); "已交 n" shows it
const costHtml = (c, ek) => `<ul class="wbneed">${Object.entries(c).map(([k, n]) => { const h = ek ? escrow.heldOf(ek, k) : 0, have = h + inv.count(k); return `<li>${ico(k, 20)}<span>${esc(ITEMS[k] || k)}</span> <b class="${have >= n ? 'ok' : 'no'}">${have}/${n}</b>${h ? `<small class="muted">（已交 ${h}）</small>` : ''}</li>`; }).join('')}</ul>`;
const canHandIn = nx => nx && nx.lack.length && Object.entries(nx.cost).some(([k, n]) => k !== 'coin' && escrow.heldOf(nx.ek, k) < n && inv.count(k) > 0);
const RESIDENT = Object.fromEntries(Object.entries(SITES).filter(([, d]) => !d.planned && !d.npc.existing) /* 老周 keeps his own dialogue (ui/people.js) */.map(([id, d]) => [d.npc.id, id]));

export function initSites(root) {
  const m = modal(root);
  let cur = null, msg = '';
  function render() {
    const id = cur, d = SITES[id], st = sites.state(id), lv = sites.level(id), nx = sites.next(id), svc = [...(SERVICES[id]?.() || []), ...coopServices(id), ...tradeServices(id)];
    const strip = STRIP.map(([k, l]) => `<span class="step${sites.atLeast(id, k) ? ' done' : ''}${st === k ? ' now' : ''}">${l}</span>`).join('<i>›</i>') + (lv ? `<i>›</i><span class="step done now">Lv${lv + 1}</span>` : '');
    const title = sites.atLeast(id, 'repaired') ? d.name : d.ruinName;
    const btnTxt = nx ? (nx.kind === 'recruit' ? `請${d.npc.name}入住` : nx.kind === 'upgrade' ? '升級' : '動工') : '';
    m.open(`<div class="card wide v2 site"><style>.site .strip{display:flex;gap:4px;align-items:center;font-size:12px;margin:2px 0 8px;flex-wrap:wrap}.site .strip i{opacity:.4;font-style:normal}
      .site .step{padding:1px 8px;border-radius:10px;background:#ffffff10;opacity:.6}.site .step.done{background:#3f6b3a;opacity:1}.site .step.now{outline:1px solid #d9c27a}
      .site .svc{list-style:none;padding:0;margin:8px 0 0;display:grid;gap:4px;max-height:46vh;overflow:auto}.site .svc li{display:flex;gap:10px;align-items:center;padding:6px 8px;border-radius:6px;background:#ffffff08}.site .svc li div{flex:1;min-width:0}.site .svc li button{flex:0 0 auto;width:auto;white-space:nowrap}.site .svc small{display:block;opacity:.75}
      .site .blocked{color:#e8c07a;font-size:13px;margin:4px 0 0}</style>
      <h2>${esc(title)}</h2><div class="strip">${strip}</div>
      <p class="lead">${esc(d.story?.[st] || '')}</p>
      ${msg ? `<p class="ok">${esc(msg)}</p>` : ''}
      ${scene ? `<div class="scene" style="background:#00000040;border-left:3px solid #d9c27a;padding:6px 10px;margin:6px 0;border-radius:4px">${sceneSteps(scene.scene, { close: false, title: `《${scene.title}》` })}${scene.text ? `<p class="muted" style="margin:4px 0 0">${esc(scene.text)}</p>` : ''}<button class="ghost" data-unscene>收起</button></div>` : ''}
      ${nx ? `<div class="reco"><div class="grow"><small>下一步</small><b>${esc(nx.label)}</b><small>${esc(nx.text || '')}</small>${costHtml(nx.cost, nx.ek)}${canHandIn(nx) ? '<button class="ghost" data-handin style="margin-top:4px">先交身上有的材料（分批交，不會不見）</button>' : ''}${nx.blocked.map(t => `<p class="blocked">⏳ ${esc(t)}</p>`).join('')}</div>
        <button class="primary" data-next ${nx.lack.length || nx.blocked.length ? 'disabled' : ''}>${esc(btnTxt)}</button></div>` : ''}
      ${svc.length ? `<h3 style="margin:10px 0 0">${staffed(id) ? `${esc(d.npc.name)}的服務` : '可以做的事'}</h3><ul class="svc">${svc.map(s => `<li><div><b>${esc(s.name)}</b><small>${esc(s.sub)}</small></div>${s.btn === '—' ? '' : `<button class="ghost" data-svc="${esc(s.id)}" ${s.off ? 'disabled' : ''}>${esc(s.btn)}</button>`}</li>`).join('')}</ul>` : ''}
      <div class="foot"><span class="grow muted">${esc(d.npc.title)}：${staffed(id) ? esc(d.npc.name) : '還沒有人'}${staffed(id) ? `　專業信任：${TRUST_NAME[trustOfSite(id)]}（${TRUST_STEPS.map(([k, l]) => `${trustFlagsOf(id)[k] ? '✔' : '○'}${l}`).join(' ')}）` : ''}</span><button class="ghost close">關閉（Esc）</button></div></div>`);
    root.querySelector('.close').onclick = m.close;
    root.querySelector('[data-unscene]')?.addEventListener('click', () => { scene = null; render(); });
    root.querySelector('[data-handin]')?.addEventListener('click', () => {
      const mv = sites.handIn(id); msg = Object.keys(mv).length ? `交了：${Object.entries(mv).map(([k, n]) => `${ITEMS[k] || k} ${n}`).join('、')}。` : ''; render();
    });
    root.querySelector('[data-next]')?.addEventListener('click', () => {
      const r = sites.advance(id); msg = r.ok ? (r.step === 'upgrade' ? `${r.text}完成！` : '') : r.why;
      if (r.ok) emit('toast', { text: r.step === 'upgrade' ? `${d.name}升級了。` : r.text });
      render();
    });
    root.querySelectorAll('[data-svc]').forEach(b => { b.onclick = () => {
      const s = svc.find(x => x.id === b.dataset.svc); if (!s) return;
      if (s.keep) { m.close(); s.run(); return; }
      const t = s.run(); msg = t || ''; if (t) emit('toast', { text: t }); render();
    }; });
  }
  on('npc', ({ id }) => { if (RESIDENT[id]) emit('site:open', { id: RESIDENT[id] }); });
  on('interact', ({ id }) => { if (id?.startsWith('site:')) emit('site:open', { id: id.slice(5) }); });
  on('site:open', ({ id }) => {
    if (!SITES[id] || SITES[id].planned) return;
    if (sites.discover(id)) emit('toast', { text: SITES[id].story.discovered });
    cur = id; msg = ''; scene = null; render();
  });
  on('site', () => { if (cur && !root.hidden) render(); });
}
