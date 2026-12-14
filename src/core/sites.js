// V2 regional development sites — one reusable engine for every region's main buildings.
//
//   hidden → discovered → cleared → repaired → staffed (a resident moved in) → Lv2 …
//
// A site is data (SITES below): region, cost of each step, the resident, optional extra conditions on a step (`req`: something
// you must DO, not buy — find a lost seed box, plant a fruit tree, come back in the morning, another site working), and its
// production lines. Region-specific rules (crops, beds, hives, recipes) live in core/siteprod.js; the panel is ui/site.js; the
// world drawing is world/sites.js. Sprint 3 built the quarry; Sprint 4 adds the meadow greenhouse and apiary and the orchard farm
// and mill. Sprint 5 adds the mountain ranger cabin, the shadow-forest wizard cottage, the swamp herbalist, the southern guard post
// and the caravan stop (GDD ids ranger / wizard / herbalist / guard / caravan; they replace the unplaced snow / swamp stubs).
//
// Save: forest-camp.sites = { [siteId]: { st, lv, used: { [service]: day }, queue: [batch], data: {...} }, _day, _flags }
//   batch = { line, out, n, at } (at = absolute game minute it is ready, see now()) — Sprint 3 batches { out, n, ready: day }
//   are still read (ready at 07:00 of that day). `data` holds site-specific state (plots, beds, hives, project flags).
// Older saves have no key or no `data` / `_day`: everything starts empty; nothing is invented or paid twice.
import { emit, on } from './events.js';
import * as inv from './inventory.js';
import { clock, ROLL } from './clock.js';
import { has as loreRead, LORE } from './lore.js';
import * as escrow from './escrow.js';

const KEY = 'forest-camp.sites';
export const STATES = ['hidden', 'discovered', 'cleared', 'repaired', 'staffed'];
const rank = s => STATES.indexOf(s);

let S = {};
try { S = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { S = {}; }
if (typeof S !== 'object' || Array.isArray(S)) S = {};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private mode */ } };
export const persist = save;
const rec = id => { const r = (S[id] ||= { st: 'hidden', lv: 0, used: {}, queue: [] }); r.used ||= {}; r.queue ||= []; r.data ||= {}; return r; };
export const data = id => rec(id).data;

// small story flags shared by all sites (a found seed box, a first harvest...)
export const flag = k => !!(S._flags && S._flags[k]);
export function setFlag(k) { S._flags ||= {}; if (S._flags[k]) return false; S._flags[k] = clock.day; save(); emit('site', { flag: k }); return true; }

// absolute game time in minutes, counted so that a game day (07:00 → 07:00) is [day*1440, day*1440+1440)
export const now = () => clock.day * 1440 + ((clock.minutes - ROLL + 1440) % 1440);
export const nextMorning = () => (clock.day + 1) * 1440;

// Costs follow the GDD test baseline (BUILDING-COSTS.csv); materials stay within one backpack stack (≤ 20).
export const SITES = {
  quarry: {
    region: 1, tag: 'mine', name: '岩地礦坑', ruinName: '廢棄的礦坑', art: { ruin: 'abandoned2', built: 'mine' },
    npc: { id: 'miner', name: '石恩', title: '礦工', sprite: 'wan2' },
    steps: {
      clear: { cost: { coin: 80, branch: 6 }, label: '清開入口', text: '把入口的碎石和斷木清開，至少能進去看看。' },
      repair: { cost: { coin: 300, wood: 20, stone: 20 }, label: '修復礦坑門樓', text: '換掉鬆掉的支架，把坑口的門樓重新砌起來。' },
      recruit: { cost: { coin: 180, herb: 3 }, label: '請石恩入住', text: '付他第一個月的工錢，再送一點香草當礦工補給。' },
    },
    upgrades: [{ cost: { coin: 700, cut_stone: 4, metal_part: 2 }, label: '礦坑 Lv2', fx: '委託開採多 2 個礦石；熔爐一次可排 6 批。' }],
    story: {
      discovered: '礦坑口堆滿碎石，坑口的石砌門樓只剩幾截斷牆。牆上掛著一頂舊礦工帽，帽沿用小刀刻著「石恩」。',
      cleared: '入口清出來了。往裡看，支架鬆了好幾根，門樓也得重新砌好，才有人肯在這裡工作。',
      repaired: '門樓修好的那天傍晚，一個扛著十字鎬的人站在門口：「這是我爸的礦坑。我叫石恩。」他說願意回來，只是需要一點本錢。',
      staffed: '石恩搬到礦坑旁住下。他翻出一本老礦工手記：「上面記的礦點，跟諾拉量的對不起來。你會看那種一點就跳出框框的地圖嗎？」',
    },
  },

  // ---- 花野 (region 0, open from the start) -----------------------------------------------------------------------------
  greenhouse: {
    region: 0, name: '花野溫室', ruinName: '倒塌的玻璃溫室', art: { ruin: 'abandoned2', built: 'florist' },
    npc: { id: 'botanist', name: '芙蘿', title: '植物研究員' },
    steps: {
      clear: { cost: { coin: 60, branch: 4 }, label: '清掉碎玻璃和藤蔓', text: '溫室的骨架還在，地上全是碎玻璃和爬進來的藤蔓。' },
      repair: { cost: { coin: 200, wood: 12, stone: 6, flower: 6 }, label: '修好溫室', text: '補上木框，把育苗台重新排好，門口種一排野花當記號。' },
      recruit: { cost: { coin: 120, herb: 2 }, label: '請芙蘿回來', text: '把種子收藏盒還給她，再付一點育苗的本錢。',
        req: [{ ok: () => flag('seedbox'), text: '先找回芙蘿的種子收藏盒（溫室修好後，花野的池塘邊會有線索）' }] },
    },
    upgrades: [{ cost: { coin: 450, wood: 10, metal_part: 1 }, label: '溫室 Lv2', fx: '育苗台從 2 格變 4 格；花油一次可蒸 2 批。' }],
    story: {
      discovered: '花叢裡有一座倒掉的玻璃溫室。育苗台上還插著手寫的木牌：「不要怕種下去。——芙」',
      cleared: '碎玻璃清乾淨了。溫室的木框大多還能用，只要補幾根、把育苗台排回去。',
      repaired: '溫室修好了。傍晚，一個背著空背包的人在門口徘徊：「我是芙蘿……我把種子盒弄丟了，沒有它我不敢再種。」她說最後一次看到盒子，是在池塘邊。',
      staffed: '芙蘿在溫室住下，把每一粒種子都登記在小本子上。「溫室裡沒有冬天。你帶什麼來，我都試著幫你種。」',
    },
  },
  apiary: {
    region: 0, name: '花野養蜂屋', ruinName: '空蕩的養蜂屋', art: { ruin: 'abandoned', built: 'beekeeper' },
    npc: { id: 'beekeeper', name: '米菈', title: '養蜂人' },
    steps: {
      clear: { cost: { coin: 50, branch: 4 }, label: '清出蜂箱空地', text: '把倒下的舊蜂箱和雜草移開，留出放蜂箱的空地。' },
      repair: { cost: { coin: 180, wood: 14, stone: 4 }, label: '修復養蜂屋', text: '修好屋頂和取蜜台，再釘兩個新蜂箱。' },
      recruit: { cost: { coin: 120, flower: 6 }, label: '請米菈入住', text: '她只在早上來看蜂；帶一把野花給她。',
        req: [{ ok: () => clock.minutes >= 7 * 60 && clock.minutes < 12 * 60, text: '米菈只在早上（07:00–12:00）來看蜂箱，那時候再來找她' }] },
    },
    upgrades: [{ cost: { coin: 400, wood: 12, metal_part: 1 }, label: '養蜂屋 Lv2', fx: '蜂箱從 2 個變 4 個；收蜜時多一塊蜂蠟。' }],
    story: {
      discovered: '花野中間有一間空的養蜂屋，門口的舊蜂箱倒在地上，偶爾還有幾隻蜜蜂飛回來找家。',
      cleared: '空地清出來了。只要修好屋子、釘兩個新蜂箱，蜜蜂就有地方回來。',
      repaired: '新蜂箱擺好的那天早上，一個戴著面紗的人蹲在箱子旁數蜜蜂：「這些是我的蜂……我是米菈。我早上都會來看牠們。」',
      staffed: '米菈搬進養蜂屋。「蜂只會飛到附近的花。箱子放哪裡，蜜就是什麼味道——不信你把箱子搬到樹林邊試試。」',
    },
  },

  // ---- 果樹林 (region 8, 開拓 Lv3 + 伐木許可) ----------------------------------------------------------------------------
  farm: {
    region: 8, name: '果樹林農場', ruinName: '荒廢的農舍', art: { ruin: 'abandoned', built: 'farmhouse' },
    npc: { id: 'farmer', name: '禾生', title: '農人' },
    steps: {
      clear: { cost: { coin: 40, branch: 6 }, label: '開墾田地', text: '把田裡長滿的灌木和小樹清掉，翻出原本的田埂。' },
      repair: { cost: { coin: 160, wood: 16, stone: 6 }, label: '修好農舍', text: '換掉破掉的門窗，修好倉庫和收穫鐘的架子。' },
      recruit: { cost: { coin: 100, fruit: 4 }, label: '請禾生管理農場', text: '帶一點果樹林的野果給他，請他把田交給你們一起種。',
        req: [{ ok: () => plantedTrees() >= 1, text: '禾生想先看你種下一棵果樹（在果園種一棵樹苗；樹苗向阿禾買）' }] },
    },
    upgrades: [{ cost: { coin: 400, wood: 10, metal_part: 2 }, label: '農場 Lv2', fx: '田地從 4 塊變 8 塊。' }],
    story: {
      discovered: '果樹林裡有一間荒廢的農舍，旁邊的田長滿了灌木。屋簷下掛著一口沒有鐘錘的收穫鐘。',
      cleared: '田埂清出來了，土還是黑的。農舍修好之後，這裡就能重新種東西。',
      repaired: '農舍修好了。一個穿著草帽的人站在田邊看了很久：「我叫禾生。這塊田以前是我種的。」他不急著答應：「你先種一棵樹給我看。」',
      staffed: '禾生回到農舍，把收穫鐘掛回去。「田不用種滿，也不會因為你忙就枯死。下雨的日子它自己喝水，其他日子要有人澆。」',
    },
  },
  mill: {
    region: 8, name: '池畔磨坊', ruinName: '停擺的磨坊', art: { ruin: 'abandoned2', built: 'mill' },
    npc: { id: 'miller', name: '艾文', title: '磨坊主' },
    steps: {
      clear: { cost: { coin: 80, branch: 6 }, label: '清掉水道的淤泥', text: '池塘邊的水道塞滿落葉和泥，水車轉不動。' },
      repair: { cost: { coin: 300, wood: 20, stone: 12 }, label: '修好水車和石磨', text: '換掉斷掉的葉片，把石磨重新架好。' },
      recruit: { cost: { coin: 150, grain: 6 }, label: '請艾文經營磨坊', text: '帶第一袋穀子給他試磨。',
        req: [{ ok: () => atLeast('farm', 'staffed'), text: '艾文要先確定附近有人種穀子（果樹林農場要先有禾生）' }] },
    },
    upgrades: [{ cost: { coin: 650, cut_stone: 4, metal_part: 2 }, label: '磨坊 Lv2', fx: '加工台從 2 格變 4 格；一批穀子磨出 2 份麵粉。' }],
    story: {
      discovered: '池塘東岸有一座停擺的磨坊，水車卡在淤泥裡。門上貼著一張褪色的紙：「失敗的配方也要留著。——艾文」',
      cleared: '水道通了，水又流過水車底下。只差把葉片和石磨修好。',
      repaired: '水車轉起來的聲音傳到很遠。一個捲著袖子的人走過來，一臉嚴肅地敲了敲石磨：「還能用。我是艾文。有穀子嗎？」',
      staffed: '艾文在磨坊住下。「浪費是最貴的東西。你帶穀子來，我磨成粉；有粉就有麵包；有蜂蜜，就有更好的麵包。」',
    },
  },

  // ---- V2 Sprint 5 ----------------------------------------------------------------------------------------------------------
  // 雪山 (region 2): 老周 keeps his id, affinity, dialogue and daily question; once staffed his travels end at the cabin.
  ranger: {
    region: 2, name: '巡山員小屋', ruinName: '積雪的小木屋', art: { ruin: 'abandoned', built: 'hunter' },
    npc: { id: 'wan2', name: '老周', title: '巡山員', existing: true },
    steps: {
      clear: { cost: { coin: 70, branch: 6 }, label: '鏟掉門口的積雪', text: '門被雪堵住了，窗台上還放著一本凍硬的觀測簿。' },
      repair: { cost: { coin: 260, wood: 14, stone: 8 }, label: '修好小屋和火爐', text: '補屋頂、換門板，把火爐重新砌好。' },
      recruit: { cost: { coin: 150, crystal: 1 }, label: '請老周當巡山員', text: '把三個路標的觀測紀錄交給他，再帶一塊冰晶當見面禮。',
        req: [{ ok: () => flag('cairns'), text: '先完成一輪雪線觀測：雪山上三個舊路標都要去看一次（靠近按 E）' }] },
    },
    upgrades: [{ cost: { coin: 450, cut_stone: 2, metal_part: 1 }, label: '巡山員小屋 Lv2', fx: '天氣預報從 1 天變 3 天；每輪觀測多找到 1 塊冰晶。' }],
    story: {
      discovered: '雪線下有一間被雪埋了一半的小木屋。觀測簿最後一頁停在很多年前：「雪線，第三個路標。」之後就沒有了。',
      cleared: '雪鏟開了。屋子還算結實，只是火爐塌了、屋頂漏雪。',
      repaired: '小屋修好、火爐點起來了。觀測簿停在最後一天——要接著寫，得有人再走一次那三個路標。老周說：「那一行，我一直想把它寫完。」',
      staffed: '老周在小屋住下，把觀測簿翻到新的一頁。「雪線會動，路也會變。每天走一圈，把看到的寫下來，下一個人就不會迷路。」',
    },
  },
  // 暗影森林 (region 3): fog all day; the cottage is found by light, not by time of day
  wizard: {
    region: 3, name: '暗林巫師小屋', ruinName: '霧裡的歪斜小屋', art: { ruin: 'abandoned2', built: 'wizard' },
    npc: { id: 'wizard', name: '莫里斯', title: '巫師' },
    steps: {
      clear: { cost: { coin: 60, branch: 6 }, label: '撥開纏住門口的藤蔓', text: '小屋歪在霧裡，門口的刻字柱寫著：「沒有燈的人，看不到這扇門。」' },
      repair: { cost: { coin: 240, darkwood: 6, stone: 6 }, label: '用黑木修好小屋', text: '只有暗林的黑木撐得住這裡的濕氣。' },
      recruit: { cost: { coin: 180, mushroom: 3 }, label: '請莫里斯住下', text: '他喜歡蘑菇，也喜歡帶著燈來找他的人。',
        req: [{ ok: () => !!inv.ownedTools().lamp, text: '莫里斯只見帶著燈走進霧裡的人（先在工作台做一盞手提燈）' }] },
    },
    upgrades: [{ cost: { coin: 500, crystal: 2, metal_part: 1 }, label: '巫師小屋 Lv2', fx: '試煉多一種：困難試煉（獎勵加倍）；黑木板一次做 2 片。' }],
    story: {
      discovered: '霧裡有一間歪斜的小屋，屋簷掛著一盞早就熄掉的燈。門口的柱子上刻著方向，但每個箭頭都指向不同的地方。',
      cleared: '藤蔓撥開了。屋子的木頭濕得發黑，普通木材在這裡撐不了多久。',
      repaired: '小屋修好了，屋簷的燈卻還是暗的。一個戴尖帽的人從霧裡走出來：「你有燈嗎？沒有燈的人，問的問題都是黑的。」',
      staffed: '莫里斯在小屋住下，點亮了屋簷的燈。「霧不會散。但你可以學會在霧裡看路——付一點學費，我出題。」',
    },
  },
  // 沼澤 (region 6): 瑪琳 finishes the unfinished recipe on the marsh pillar
  herbalist: {
    region: 6, name: '沼澤藥草師之家', ruinName: '泥地上的空屋', art: { ruin: 'abandoned', built: 'herbalist' },
    npc: { id: 'herbalist', name: '瑪琳', title: '藥草師' },
    steps: {
      clear: { cost: { coin: 60, branch: 6 }, label: '清掉淹進屋裡的泥', text: '屋子半泡在泥裡，曬藥的架子倒在門口。' },
      repair: { cost: { coin: 220, wood: 12, reed: 6 }, label: '架高地板、修好曬藥架', text: '用蘆葦編新的屋頂，把地板架高，水就淹不進來。' },
      recruit: { cost: { coin: 150, honey: 1 }, label: '請瑪琳回來', text: '她想要一罐蜂蜜：藥方的最後一味要用到。',
        req: [{ ok: () => loreRead('marsh'), text: '瑪琳想知道你讀過「沒寫完的藥方」沒有（沼澤裡的刻字柱，靠近按 E）' }] },
    },
    upgrades: [{ cost: { coin: 550, flower_oil: 2, cut_stone: 2 }, label: '藥草師之家 Lv2', fx: '藥台從 2 格變 4 格；補給品的效果延長到一整天。' }],
    story: {
      discovered: '沼澤邊有一間泡在泥裡的空屋。窗邊排著乾掉的盆栽，桌上壓著一張寫到一半的藥方。',
      cleared: '泥清掉了。地板要架高、屋頂要重編，不然下一場雨又會淹進來。',
      repaired: '屋子修好的傍晚，一個背著藥簍的人站在門口：「我是瑪琳。那張藥方……你讀過刻字柱了嗎？最後一行，我一直沒有寫。」',
      staffed: '瑪琳把藥方攤在桌上，旁邊放著你帶來的蜂蜜。「每個地方的東西都不一樣。花野的蜜、果樹林的麵包、這裡的泥炭——混在一起，才是能帶上路的補給。」',
    },
  },
  // V2 Sprint 6: 營地 (region 4). GDD BLD-006 製圖師之家 (south of the institute, a forest clearing below the road) and BLD-005
  // 占卜師帳篷 (west side of camp). Coins follow data/BUILDING-COSTS.csv (TEST); materials are provisional. Their Lv2 needs
  // regional products, which ties the camp's growth to the regions (GDD: 營地建築與區域發展連動).
  mapmaker: {
    region: 4, name: '製圖師之家', ruinName: '林間空地上的舊工具棚', art: { ruin: 'abandoned2', built: 'mapmaker' },
    npc: { id: 'nora', name: '諾拉', title: '製圖師', existing: true },
    steps: {
      clear: { cost: { coin: 50, branch: 6 }, label: '清出林間空地', text: '研究所南邊，路的下方有一塊被灌木蓋住的空地，中間是一座倒了一半的工具棚。' },
      repair: { cost: { coin: 200, wood: 14, stone: 6 }, label: '蓋起製圖師之家', text: '要一張大桌子、一面掛地圖的牆，和一扇朝北、光線穩定的窗。' },
      recruit: { cost: { coin: 0 }, label: '請諾拉搬進來', text: '諾拉想先看到地圖上有東西可畫。',
        req: [{ ok: () => Object.entries(S).filter(([k, r]) => !k.startsWith('_') && r?.st && r.st !== 'hidden').length >= 4, text: '在野外找到 4 個地點（廢屋、空地都算），諾拉才有東西可畫。' }] },
    },
    upgrades: [{ cost: { coin: 400, glass: 2, cut_stone: 2 }, label: '製圖師之家 Lv2', fx: '玻璃製圖桌：地圖上會標出每一區今天還沒打開的寶箱數。' }],
    story: {
      discovered: '研究所南邊、路的下方，灌木圍著一座倒了一半的工具棚。棚子裡有一捲泡過水的地圖。',
      cleared: '空地清出來了，陽光從樹冠的缺口照下來。諾拉說：「這裡很好，安靜，光線也穩。」',
      repaired: '製圖師之家蓋好了。牆上還是空的，諾拉站在門口看了很久。',
      staffed: '諾拉把第一張圖釘上牆：營火、研究所，和你走過的每一個地點。「地圖不是畫完的，是一起走出來的。」',
    },
  },
  fortune: {
    region: 4, name: '占卜師帳篷', ruinName: '營地西邊的空帳篷架', art: { ruin: 'abandoned', built: 'fortune' },
    npc: { id: 'fortune', name: '賽拉', title: '占卜師' },
    steps: {
      clear: { cost: { coin: 30, branch: 4 }, label: '扶正帳篷架', text: '營地西邊的林緣，有一座被風吹倒的帳篷架，布還綁在上面。' },
      repair: { cost: { coin: 120, wood: 8, reed: 4 }, label: '重新搭好帳篷', text: '用蘆葦繩綁緊，換一塊不透光的布。' },
      recruit: { cost: { coin: 100, mushroom: 2 }, label: '請賽拉留下來', text: '她說蘑菇長在哪裡，就說明那裡的土是什麼樣子。',
        req: [{ ok: () => LORE.some(l => loreRead(l.id)), text: '賽拉想先知道你讀過任何一座繪石族的刻字（各區的石碑、石柱，靠近按 E）。' }] },
    },
    upgrades: [{ cost: { coin: 350, darkwood_plank: 2, dye: 2 }, label: '占卜師帳篷 Lv2', fx: '每天的觀察多一條：最近一個還沒發現的地點在哪個方向。' }],
    story: {
      discovered: '營地西邊的林緣，一座倒下的帳篷架。布上縫著星星和一條彎彎的河。',
      cleared: '帳篷架扶正了。從這裡看得到整個營地，也看得到遠方的林線。',
      repaired: '帳篷搭好的晚上，一個戴著頭巾的人坐在門口：「我叫賽拉。我不替人決定方向，只說我看到的。」',
      staffed: '賽拉把一籃蘑菇放在桌上：「它們長在哪裡，就說明那裡的土是什麼樣子。路也是一樣。」',
    },
  },
  // 南野 (region 7): the guard post opens the south road; the caravan stop needs it
  guard: {
    region: 7, name: '南路守衛小屋', ruinName: '倒掉的哨站', art: { ruin: 'abandoned2', built: 'guard' },
    npc: { id: 'guard', name: '凱爾', title: '守衛' },
    steps: {
      clear: { cost: { coin: 80, branch: 8 }, label: '扶正倒下的路障', text: '哨站的路障倒在路中間，舊路標指著南方：「往南三天」。' },
      repair: { cost: { coin: 280, wood: 16, stone: 10 }, label: '修好哨站和瞭望台', text: '換掉爛掉的柱子，把瞭望台架高，看得到南路的盡頭。' },
      recruit: { cost: { coin: 180, bread: 2 }, label: '請凱爾守南路', text: '帶兩個麵包給他：守夜的人總是餓的。',
        req: [{ ok: () => loreRead('south'), text: '凱爾要先確認你看過路口的舊路標（南野的刻字柱，靠近按 E）' }] },
    },
    upgrades: [{ cost: { coin: 500, cut_stone: 4, metal_part: 1 }, label: '守衛小屋 Lv2', fx: '商隊停留從 2 天變 3 天；預訂數量加倍。' }],
    story: {
      discovered: '南野的路口有一座倒掉的哨站。路標還立著，指著南方：「往南三天」。',
      cleared: '路障扶正了。哨站要修好，才有人願意走這條路。',
      repaired: '哨站修好的那天，一個穿著盔甲的人把舊路標擦乾淨：「我是凱爾。這條路，以前有人走了沒回來。要我守，我得先知道你懂這條路的故事。」',
      staffed: '凱爾在哨站住下。「路守住了，商隊才會來。路的盡頭有一個停靠點——修好它，我幫你寫信給商隊。」',
    },
  },
  caravan: {
    region: 7, name: '南野商隊停靠點', ruinName: '長滿草的停靠點', art: { ruin: 'abandoned', built: 'stable' },
    npc: { id: 'caravan', name: '伊娜', title: '商隊商人' },
    steps: {
      clear: { cost: { coin: 100, branch: 6 }, label: '割草、整平停車場', text: '停靠點的空地長滿了草，舊貨架倒在一邊。' },
      repair: { cost: { coin: 400, wood: 20, metal_part: 1 }, label: '修好貨棚和拴馬柱', text: '貨棚要能遮雨，拴馬柱要夠結實。' },
      recruit: { cost: { coin: 0 }, label: '寫信請商隊來', text: '凱爾幫你寫信。商隊每 5 天來一次，停 2 天；錯過也沒關係，下次還會來。',
        req: [{ ok: () => atLeast('guard', 'staffed'), text: '沒有人守路，商隊不敢來（先請凱爾守南路）' }] },
    },
    upgrades: [{ cost: { coin: 750, cut_stone: 4, metal_part: 2 }, label: '停靠點 Lv2', fx: '商隊改成每 4 天來一次；每次多帶一種貨。' }],
    story: {
      discovered: '南路盡頭有一片長滿草的空地，旁邊是倒掉的貨棚。地上還有車輪壓過的舊痕跡。',
      cleared: '草割掉了，空地很平，馬車停得下。',
      repaired: '貨棚和拴馬柱都修好了。凱爾說：「現在只差一封信。」',
      staffed: '第一支商隊來了。領頭的人跳下車：「我是伊娜！你們這裡有什麼特產？我帶了南方的鹽、糖和玻璃——不划算的交易我也做，只要下次你還記得我。」',
    },
  },
};

// the existing orchard's planted-tree count (core/orchard.js), read from its own save so this file has no import cycle
const plantedTrees = () => { try { return +(JSON.parse(localStorage.getItem('forest-camp.orchard') || '{}').planted) || 0; } catch (e) { return 0; } };

export const state = id => rec(id).st;
export const level = id => rec(id).lv;
export const atLeast = (id, s) => rank(state(id)) >= rank(s);
// V2 Sprint 6: a step's cost counts what was handed in earlier (core/escrow.js)
const lackE = (ek, need) => Object.entries(need).filter(([k, n]) => escrow.countFor(ek, k) < n).map(([k, n]) => `${inv.ITEMS[k] || k} ${escrow.countFor(ek, k)}/${n}`);
export function handIn(id) { const n = next(id); if (!n) return {}; const m = escrow.contribute(n.ek, n.cost); emit('site', { id }); return m; }
export const heldFor = id => { const n = next(id); return n ? escrow.held(n.ek) : {}; };
export const lack = need => Object.entries(need).filter(([k, n]) => inv.count(k) < n).map(([k, n]) => `${inv.ITEMS[k] || k} ${inv.count(k)}/${n}`);

const STEP_OF = { discovered: 'clear', cleared: 'repair', repaired: 'recruit' };
const AFTER = { clear: 'cleared', repair: 'repaired', recruit: 'staffed' };
// what the player can do next: a construction step, an upgrade, or nothing (fully built). `blocked` = unmet non-material conditions.
export function next(id) {
  const d = SITES[id], r = rec(id);
  if (!d || d.planned || r.st === 'hidden') return null;
  const k = STEP_OF[r.st];
  if (k) { const s = d.steps[k], ek = `site:${id}:${k}`; return { kind: k, ...s, ek, lack: lackE(ek, s.cost), blocked: (s.req || []).filter(q => !q.ok()).map(q => q.text) }; }
  const u = d.upgrades?.[r.lv]; // r.lv 0 → first upgrade (to Lv2)
  const ek = `site:${id}:up${r.lv}`;
  return u ? { kind: 'upgrade', ...u, ek, text: u.fx, lack: lackE(ek, u.cost), blocked: [] } : null;
}

export function discover(id) {
  const r = rec(id); if (!SITES[id] || SITES[id].planned || r.st !== 'hidden') return false;
  r.st = 'discovered'; save(); emit('site', { id, st: r.st }); return true;
}
// pay for the next step; one payment per step, never repeated
export function advance(id) {
  const n = next(id); if (!n) return { ok: false, why: '沒有下一步了。' };
  if (n.blocked.length) return { ok: false, why: n.blocked[0] };
  if (n.lack.length) return { ok: false, why: `材料不夠：${n.lack.join('、')}` };
  const r = rec(id); if (!escrow.pay(n.ek, n.cost)) return { ok: false, why: '材料不夠。' }; // V2 Sprint 6: held materials first
  if (n.kind === 'upgrade') r.lv++; else r.st = AFTER[n.kind];
  save(); emit('site', { id, st: r.st, lv: r.lv, step: n.kind });
  return { ok: true, step: n.kind, text: n.kind === 'upgrade' ? n.label : SITES[id].story?.[r.st] };
}

// once a game day (the day rolls at 07:00, core/clock.js); a reload keeps the mark
export const usedToday = (id, svc) => rec(id).used[svc] === clock.day;
export function markUsed(id, svc) { rec(id).used[svc] = clock.day; save(); }

// ---- production queues ---------------------------------------------------------------------------------------------------
const readyAt = b => (Number.isFinite(b.at) ? b.at : (b.ready || 0) * 1440); // Sprint 3 batches: ready at 07:00 of `ready`
export const isReady = b => readyAt(b) <= now();
export const minutesLeft = b => Math.max(0, readyAt(b) - now());
export const queue = (id, line) => rec(id).queue.filter(b => !line || (b.line || 'smelt') === line);
// days = 1: ready at the next 07:00 (Sprint 3 behaviour); { mins }: ready that many game minutes from now
export function enqueue(id, out, n, days = 1, line) {
  const at = typeof days === 'object' ? now() + days.mins : (clock.day + days) * 1440;
  rec(id).queue.push({ line: line || 'smelt', out, n, at }); save(); emit('site', { id });
}
export function collect(id, line) {
  const r = rec(id), done = r.queue.filter(b => (!line || (b.line || 'smelt') === line) && isReady(b));
  if (!done.length) return [];
  // V2 Sprint 6: a batch is handed out only if it fits (backpack + warehouse); the rest waits here, ready, never lost
  const given = done.filter(b => inv.giveAll({ [b.out]: b.n }));
  r.queue = r.queue.filter(b => !given.includes(b));
  if (given.length < done.length) emit('toast', { text: '背包和倉庫放不下了：剩下的成品先留在這裡，騰出空間再來拿。' });
  save(); emit('site', { id }); return given;
}

// ---- daily rules: every game day that passes runs once per site, even across a multi-day jump ---------------------------
const daily = [];
export const onDaily = fn => { daily.push(fn); };
if (!Number.isFinite(S._day)) { S._day = clock.day; save(); } // older saves: start counting today (no back-pay)
export function runDays() {
  if (!(clock.day > S._day)) return 0;
  let n = 0;
  for (let d = S._day + 1; d <= clock.day; d++) { for (const fn of daily) fn(d, d === clock.day); n++; }
  S._day = clock.day; save(); emit('site', {});
  return n;
}
on('newday', () => { runDays(); });
export const _reset = () => { S = { _day: clock.day }; }; // tests only
