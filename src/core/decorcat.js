// What can be put inside each building. Items open up as the building is upgraded (lv = the building level needed).
import { st } from './story.js';

export const ROOMS = { home: '小屋', institute: '研究所', workshop: '工坊', guild: '公會', farm: '農舍', orchard: '果園小屋', storage: '倉庫小屋' }; // storage: V2 Sprint 6.1
// which buildings can be entered at all before their first upgrade
export const OPEN_AT_LV0 = ['home', 'institute', 'orchard', 'storage']; // storage: open once the house stands (V2 Sprint 6.1)

export const CATALOG = {
  home: [
    { id: 'rug2', name: '藍色地毯', lv: 0, cost: { coin: 30 }, note: '鋪在右側，讓房間更柔和。' },
    { id: 'fireplace', name: '壁爐', lv: 0, cost: { coin: 80 }, note: '會搖曳的火光，靠近可以烤火休息一會兒。' },
    { id: 'bookshelf', name: '書架', lv: 0, cost: { fragment: 8 }, note: '收著你的錯題本與練習紀錄，隨時可以回頭看。' },
    { id: 'kitchen', name: '廚房', lv: 0, cost: { coin: 100 }, note: '把魚和樹枝烤成烤魚，比生魚值錢。' },
    { id: 'bath', name: '浴室', lv: 0, cost: { coin: 120 }, note: '泡個澡，小憩兩小時。' },
    { id: 'sofa', name: '綠沙發', lv: 1, cost: { coin: 70, wood: 4 }, note: '窩進去歇一下，坐下就很放鬆。' },
    { id: 'wardrobe', name: '衣櫃', lv: 0, cost: { coin: 60, wood: 3 }, note: '木質衣櫃，把外出的行頭收好。' },
    { id: 'drawers', name: '綠面矮櫃', lv: 1, cost: { coin: 70, wood: 4 }, note: '兩個抽屜，擺小東西剛剛好。' },
    { id: 'rack', name: '層架', lv: 1, cost: { coin: 80, wood: 5 }, note: '一格一格的架子，放滿收藏。' },
    { id: 'labdesk', name: '工作檯', lv: 2, cost: { coin: 140, stone: 4 }, note: '玻璃檯面的工作檯，坐下來整理錯題本。' },
    { id: 'globe', name: '地球儀', lv: 1, cost: { coin: 50 }, note: '轉一轉，想像山下的世界。' },
    { id: 'aquarium', name: '魚缸', lv: 2, cost: { coin: 110 }, note: '裡面養著你釣到的那種小魚。' },
    { id: 'piano', name: '直立式鋼琴', lv: 2, cost: { coin: 150, wood: 8 }, note: '琴蓋一掀開，營地就安靜了。' },
  ],
  institute: [
    { id: 'i_lamp', name: '閱讀檯燈', lv: 0, cost: { coin: 25 }, note: '天黑後亮著暖光。' },
    { id: 'i_plant', name: '盆栽', lv: 0, cost: { coin: 15 }, note: '窗邊的小綠意。' },
    { id: 'i_map', name: '牆上地圖', lv: 0, cost: { coin: 30 }, note: '諾拉畫的簡圖。' },
    { id: 'i_model', name: '地形模型', lv: 1, cost: { coin: 60, stone: 4 }, note: '用小石頭堆成的山與河。' },
    { id: 'i_board', name: '黑板', lv: 1, cost: { coin: 50, wood: 3 }, note: '寫滿箭頭的黑板。' },
    { id: 'i_library', name: '大書牆', lv: 2, cost: { fragment: 6 }, note: '一整面的書，其中幾本是你寫的。' },
    { id: 'i_scope', name: '望遠鏡', lv: 2, cost: { coin: 120 }, note: '看看遠方的雪山。' },
  ],
  workshop: [
    { id: 'w_drill', name: '特訓台', lv: 1, cost: { wood: 6, coin: 30 }, note: '錯題特訓從這裡開始。' },
    { id: 'w_barrels', name: '木桶', lv: 1, cost: { wood: 4 }, note: '裝釘子與螺絲。' },
    { id: 'w_crates', name: '木箱堆', lv: 1, cost: { wood: 6 }, note: '堆得整整齊齊。' },
    { id: 'w_forge', name: '小熔爐', lv: 2, cost: { stone: 10, coin: 80 }, note: '紅紅的爐火，整間工坊都暖了。' },
    { id: 'w_trophy', name: '工具展示牆', lv: 2, cost: { coin: 60 }, note: '把用壞的老工具掛起來紀念。' },
    { id: 'w_rug', name: '工坊地毯', lv: 2, cost: { coin: 40 }, note: '蓋住木屑。' },
  ],
  guild: [
    { id: 'g_trophy', name: '獎盃櫃', lv: 1, cost: { coin: 40, wood: 3 }, note: '放著通關的紀念品。' },
    { id: 'g_table', name: '地圖桌', lv: 1, cost: { coin: 50, wood: 4 }, note: '攤開的地圖，插著小旗。' },
    { id: 'g_banner', name: '公會旗幟', lv: 1, cost: { coin: 30 }, note: '掛在牆上。' },
    { id: 'g_long', name: '長桌與長椅', lv: 2, cost: { coin: 90, wood: 10 }, note: '大家圍坐的地方。' },
    { id: 'g_chandelier', name: '吊燈', lv: 2, cost: { coin: 100 }, note: '蠟燭的光灑滿大廳。' },
    { id: 'g_rug', name: '紅地毯', lv: 2, cost: { coin: 60 }, note: '從門口鋪到櫃台。' },
  ],
  farm: [
    { id: 'f_seeds', name: '種子箱', lv: 1, cost: { wood: 5 }, note: '看今天的收成。' },
    { id: 'f_scarecrow', name: '稻草人', lv: 1, cost: { wood: 6 }, note: '放在屋裡也有人守著。' },
    { id: 'f_barrel', name: '雨水桶', lv: 1, cost: { wood: 4 }, note: '裝滿的。' },
    { id: 'f_hive', name: '蜂箱', lv: 2, cost: { coin: 70, wood: 6 }, note: '嗡嗡聲很療癒。' },
    { id: 'f_wagon', name: '小板車', lv: 2, cost: { wood: 15 }, note: '滿載的蔬果。' },
    { id: 'f_rug', name: '草編地毯', lv: 2, cost: { coin: 30 }, note: '踩起來沙沙的。' },
  ],
  orchard: [
    { id: 'o_basket', name: '水果籃', lv: 0, cost: { coin: 20 }, note: '桌上放一籃今天的果子。' },
    { id: 'o_curtain', name: '窗簾', lv: 0, cost: { coin: 25 }, note: '碎花布。' },
    { id: 'o_cupboard', name: '碗櫃', lv: 1, cost: { coin: 50, wood: 4 }, note: '成排的果醬罐。' },
    { id: 'o_rocker', name: '搖椅', lv: 1, cost: { coin: 60, wood: 4 }, note: '輕輕晃。' },
    { id: 'o_hearth', name: '石砌壁爐', lv: 2, cost: { coin: 90, stone: 6 }, note: '烤蘋果的香味。' },
    { id: 'o_pantry', name: '儲藏櫃', lv: 2, cost: { coin: 70, wood: 6 }, note: '裡面是整年的存糧。' },
  ],
};

// small things that can be bought again and again and set down anywhere (Q in a room, from building Lv1 on)
export const FREE_DECOR = [
  { id: 'fd_plant', name: '盆栽', lv: 1, cost: { coin: 15 }, cap: 4, note: '放哪裡都好看。' },
  { id: 'fd_stool', name: '小凳子', lv: 1, cost: { wood: 2 }, cap: 4, note: '矮矮的，坐起來剛好。' },
  { id: 'fd_candle', name: '蠟燭', lv: 1, cost: { coin: 10 }, cap: 4, note: '天黑後有一小圈暖光。' },
  { id: 'fd_crate', name: '木箱', lv: 1, cost: { wood: 3 }, cap: 4, note: '可以堆在牆角。' },
  { id: 'fd_rug', name: '小地毯', lv: 2, cost: { coin: 30 }, cap: 3, note: '紅色的小地毯。' },
  { id: 'fd_lamp', name: '落地燈', lv: 2, cost: { coin: 45, wood: 2 }, cap: 3, note: '亮亮的，擺在角落很舒服。' },
  { id: 'fd_barrel', name: '小木桶', lv: 2, cost: { wood: 4 }, cap: 3, note: '裝東西，也能當桌子。' },
  { id: 'fd_chest', name: '寶箱（收藏）', lv: 1, cost: {}, cap: 8, chestOnly: true, note: '只會從野外寶箱得到。可以擺在房間裡。' },
  { id: 'fd_cabinet', name: '櫃子', lv: 1, cost: { wood: 12, coin: 40 }, cap: 4, note: '放素材用：一個櫃子最多 4 種素材，每種最多 100。走近按 E 打開。' },
  { id: 'fd_chair', name: '木椅', lv: 2, cost: { wood: 4, coin: 20 }, cap: 4, note: '圍著桌子擺幾張。' },
  // V2 Sprint 8C (GDD 56-DAY-PROGRESSION 家具: 琪琪做木製家具、雷恩做金屬家具): made by them from your materials — they need to be
  // here (琪琪 joins when the camp becomes a 小村; 雷恩's workshop built). Costs are TEST values in planks / metal parts.
  { id: 'fd_table', name: '木桌', lv: 1, cost: { plank: 4, coin: 10 }, cap: 2, maker: 'qi', note: '琪琪做的木桌，四個人吃飯剛好。' },
  { id: 'fd_shelf', name: '矮書架', lv: 1, cost: { plank: 3, wood: 2 }, cap: 3, maker: 'qi', note: '琪琪做的書架，放得下圖鑑和筆記。' },
  { id: 'fd_bench', name: '長椅', lv: 2, cost: { plank: 3, coin: 10 }, cap: 2, maker: 'qi', note: '可以並排坐兩個人。' },
  { id: 'fd_ironlamp', name: '鐵燈架', lv: 2, cost: { metal_part: 1, plank: 1, coin: 10 }, cap: 2, maker: 'ren', note: '雷恩打的燈架，比蠟燭亮多了。' },
  { id: 'fd_planter', name: '鐵花架', lv: 1, cost: { metal_part: 1, flower: 3 }, cap: 3, maker: 'ren', note: '雷恩做的鐵架，種了幾朵野花。' },
];
export const FREE_NAME = Object.fromEntries(FREE_DECOR.map(f => [f.id, f.name]));
const bag = b => (b === 'home' ? (st.cabin ||= {}) : ((st.decor ||= {})[b] ||= {}));
export const owned = (b, id) => !!bag(b)[id];
export const own = (b, id) => { bag(b)[id] = true; };
export const ownedList = b => Object.keys(bag(b)).filter(k => bag(b)[k]);
