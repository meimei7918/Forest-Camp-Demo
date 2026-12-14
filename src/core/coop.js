// V2 Sprint 8A/8B: cross-character cooperation stories (Master GDD specs/NARRATIVE-AND-QUESTS.md 跨角色支線草案 X01–X07).
// One-time: discovered when every listed site has its resident, completed once by handing in cross-region materials at any of
// the participating sites. Never repeatable (sites flag 'coop.Xnn' + the XP once-key), so it can't be farmed.
// GDD rules kept: early cooperation never asks for an exclusive material of a region that isn't open (every input comes from a
// site the story already needs staffed, or is a basic material); no two-way loops (no story's reward is an input of a story it
// unlocks, and rewards are not cheaper than their inputs); XP 合作 25–60 (TEST values). Story lines are AI-written DRAFTS.
// X08 (the chapter ending) is Sprint 9. V2 Sprint 8B: X01 uses 阿川's existing lake story (core/lake.js, no duplicate lake site):
// it opens once 阿川 lives in the restored fishing hut (lake stage ≥ 3) and 石恩 lives at the quarry; it can be handed in at the
// quarry or at the lake. Every story now has a short scene (scene: [speaker, line]) shown when it is completed and re-readable
// afterwards, and a PERSISTENT outcome (outcome: text; the effect lives where the system is, reading perk('Xnn')):
//   X01 +2 free catches a day (core/perks.js)        X02 芙蘿's flower beds give 7 instead of 5 (core/siteprod.js BEDS)
//   X03 瑪琳's 高山補給 gives 2 per batch (siteprod5.js) X04 艾文 waives the fee on honey bread / honey jam (siteprod.js millNeed)
//   X05 lamp reaches 75% (not 50%) in the shadow forest without the fog lantern (siteprod5.js lampFactor)
//   X06 石恩 sets aside +3 ore a day for you (core/trade.js)  X07 the caravan brings 50% more salt and sugar (siteprod5.js stockLeft)
// Outcomes and scene lines are AI-written DRAFTS and TEST balance values, not user decisions.
import * as inv from './inventory.js';
import * as sites from './sites.js';
import { gainOnce } from './progress.js';
import { emit } from './events.js';

export const COOP = [
  { id: 'X01', title: '一支新的釣竿', cast: '雷恩、石恩、阿川', sites: ['quarry'], needLake: 3,
    need: { metal_part: 2, plank: 2, reed: 4 }, xp: 35, give: { coin: 60 },
    text: '阿川把祖父的舊竿拆開給雷恩看，石恩挑了一塊夠韌的金屬。新竿子比舊的輕，阿川說：「這下連湖心都甩得到了。」', result: '高階漁具',
    outcome: '每天多 2 次免費釣魚', scene: [['阿川', '我祖父的竿子，竿頭斷了三次，每次都是自己接回去的。'], ['雷恩', '接頭用金屬零件，竿身用木板削，比原來輕一半。'], ['石恩', '這塊料子我挑過，彎了也不會斷。'], ['阿川', '……走，去湖邊試試。']] },
  { id: 'X02', title: '沒有名字的花', cast: '艾莉絲、芙蘿、小岩', sites: ['greenhouse'],
    need: { flower: 6, foxglove: 2, seed_fine: 1 }, xp: 25, give: { seed_fine: 2 },
    text: '芙蘿把那朵花種在溫室角落，艾莉絲替它寫了第一頁紀錄，小岩在旁邊拓下石碑花圃上的花紋。它還沒有名字，但已經有了紀錄。', result: '植物紀錄',
    outcome: '芙蘿的花床每批 7 朵（原本 5）', scene: [['芙蘿','它不在我的任何一本圖鑑裡。'],['艾莉絲','那我們就從第一頁開始寫。'],['小岩','石碑花圃上有一樣的花紋，我拓下來了。'],['芙蘿','那它就不是沒有名字——只是還沒被叫過。']] },
  { id: 'X03', title: '雪山的補給', cast: '老周、瑪琳、禾生', sites: ['ranger', 'herbalist', 'farm'],
    need: { grain: 4, herb: 4, crystal: 2 }, xp: 40, give: { travel_supply: 2 },
    text: '禾生的穀子、瑪琳的藥草、老周記得的山上需要什麼——三個人第一次一起配出一份上山的補給。', result: '高山補給 ×2',
    outcome: '瑪琳的高山補給每批 2 份', scene: [['老周','山上缺的不是吃的，是暖的。'],['瑪琳','藥草我能配，熱量得靠穀子。'],['禾生','今年的穀子夠，拿去吧。'],['老周','三個人的東西，背上山就是一個人的命。']] },
  { id: 'X04', title: '花蜜與麵包', cast: '米菈、艾文、禾生', sites: ['apiary', 'mill', 'farm'],
    need: { wild_honey: 2, flour: 3, grain: 2 }, xp: 40, give: { honey_bread: 2 },
    text: '米菈的蜂蜜、禾生的穀子、艾文的磨坊。第一爐蜂蜜麵包出爐時，三個人都說是自己的功勞。', result: '食品配方（蜂蜜麵包）',
    outcome: '艾文做蜂蜜麵包、蜂蜜果醬不收工錢', scene: [['米菈','這一罐是今年第一批的花蜜。'],['艾文','揉進麵團裡，烤的時候整個磨坊都是香的。'],['禾生','穀子是我的，記得。'],['艾文','好好好，三個人的功勞——工錢以後就免了。']] },
  { id: 'X05', title: '黑暗中的燈', cast: '莫里斯、雷恩、諾拉', sites: ['wizard', 'mapmaker'],
    need: { darkwood_plank: 2, metal_part: 1, beeswax: 2 }, xp: 45, give: { lamp: 1 },
    text: '莫里斯說暗林的霧會吃掉普通的光。雷恩把黑木板和金屬零件拼成燈罩，諾拉在地圖上標出每一盞燈該掛的地方。', result: '森林燈具（手提燈）',
    outcome: '暗林裡沒有霧燈時，燈光也能照到 75%（原本一半）', scene: [['莫里斯','暗林的霧會吃光，普通的燈撐不過十步。'],['雷恩','燈罩用黑木板，反光的那面用金屬。'],['諾拉','我把每一盞該掛的位置標在地圖上了。'],['莫里斯','……比我想的亮。']] },
  { id: 'X06', title: '地圖沒有說的事', cast: '石恩、諾拉', sites: ['quarry', 'mapmaker'], needUnlock: 'mineralMap',
    need: { ore: 6, cut_stone: 2 }, xp: 35, give: { coin: 40 },
    text: '石恩的老手記和諾拉的礦物圖對不起來的地方，兩個人一起去看了。手記是對的一半，地圖是對的另一半。', result: '礦物圖補記',
    outcome: '石恩每天多留 3 份礦石給你', scene: [['石恩','手記上這裡寫的是「有礦」。'],['諾拉','圖上這裡是空的——因為我們沒有樣本。'],['石恩','那就一起去挖一個樣本。'],['諾拉','手記是對的一半，地圖是另一半。我補上了。']] },
  { id: 'X07', title: '第一支商隊', cast: '莉亞、阿禾、凱爾、伊娜', sites: ['guard', 'caravan'],
    need: { plank: 4, bread: 3, jam: 2 }, xp: 50, give: { coin: 80 },
    text: '凱爾守住了南路，伊娜帶來第一批貨，阿禾第一次不用自己背著攤子走。莉亞在公告欄貼上：「商隊每五天來一次。」', result: '商業網絡',
    outcome: '商隊每次多帶 50% 的鹽和糖', scene: [['凱爾','南路清乾淨了，馬車過得去。'],['伊娜','第一車帶了鹽、糖和玻璃，下一車會更多。'],['阿禾','我終於不用自己背著攤子走了。'],['莉亞','公告欄貼上去了：商隊每五天來一次。']] },
];
export const byId = Object.fromEntries(COOP.map(c => [c.id, c]));
const unlockedFn = { mineralMap: () => false };
let lakeStage = () => 0; // core/lake.js stage(), injected (ui/site.js) to keep this module free of the lake's UI-side imports
export const setLakeStage = fn => { lakeStage = fn; };
// a finished story's lasting effect (read by the system it changes)
export const perk = id => sites.flag(`coop.${id}`);
export const setUnlockCheck = (k, fn) => { unlockedFn[k] = fn; };
export const done = c => sites.flag(`coop.${c.id}`);
export function status(c) {
  if (done(c)) return { st: 'done' };
  const wait = c.sites.filter(s => !sites.atLeast(s, 'staffed')).map(s => sites.SITES[s]?.npc?.name || s);
  if (c.needLake && lakeStage() < c.needLake) wait.push('阿川（修好東谷湖的漁寮）');
  if (wait.length) return { st: 'hidden', why: `還要等：${wait.join('、')}入住` };
  if (c.needUnlock && !unlockedFn[c.needUnlock]()) return { st: 'locked', why: '要先完成諾拉的礦物資訊圖' };
  const lack = sites.lack(c.need);
  return { st: lack.length ? 'open' : 'ready', lack };
}
export function complete(c) {
  const s = status(c); if (s.st !== 'ready') return { ok: false, why: s.why || `還缺：${(s.lack || []).join('、')}` };
  if (!sites.setFlag(`coop.${c.id}`)) return { ok: false, why: '已經完成過了' };
  inv.remove(c.need); // backpack first, then the linked storage (倉庫 Lv2), like every site hand-in
  for (const [k, n] of Object.entries(c.give)) inv.add(k, n);
  gainOnce(`coop.${c.id}`, c.xp);
  emit('coop', { id: c.id });
  return { ok: true, text: `合作完成：《${c.title}》（${c.cast}）。得到：${Object.entries(c.give).map(([k, n]) => `${inv.ITEMS[k] || k} ×${n}`).join('、')}，經驗 +${c.xp}。${c.outcome ? `從今以後：${c.outcome}。` : ''}` };
}
// professional trust step 3 (跨區合作): the resident took part in a finished cooperation
export const crossDone = siteId => COOP.some(c => c.sites.includes(siteId) && done(c));
export const forSite = siteId => COOP.filter(c => c.sites.includes(siteId));
