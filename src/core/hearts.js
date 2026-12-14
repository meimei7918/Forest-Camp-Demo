// 好感事件: the first time a villager reaches 朋友 and again at 摯友 they say something and give you a small gift.
import { emit } from './events.js';
import * as inv from './inventory.js';
import { st, save } from './story.js';

export const TIERS = [[0, '陌生'], [10, '熟識'], [30, '朋友'], [60, '摯友']];
export const NAME = { lia: '莉亞', ellis: '艾莉絲', ren: '雷恩', nora: '諾拉', hao: '阿禾', yan: '小岩', qi: '琪琪', wan1: '米娜', wan2: '老周' };
// V2 Sprint 8A (GDD NPC-DESIGN: "10/30/60 各一個事件", existing lines are never overwritten): the 熟識 (10) events, and the
// missing tiers of 小岩 / 琪琪 / 米娜 / 老周. Titles are the GDD's event_10/30/60 (data/NPC-DESIGN.csv); the lines are AI-written
// DRAFTS for human review. Reward: a personal event gives affinity +3 / +4 / +5 (GDD "個人事件+3–5"), no coins or fragments.
// 阿禾's affinity lives in forest-camp.npc, so her 10 event gives no extra affinity.
const EV_NEW = {
  lia: { 1: ['營火旁的初日', '莉亞把第一天的公告紙摺好收進口袋：「這張我一直沒丟。那天你是第一個停下來看的人。」'] },
  ellis: { 1: ['書架上的空位', '艾莉絲指著書架最下層的一格空位：「這裡留給還沒寫出來的紀錄。說不定其中一本是你的。」'] },
  ren: { 1: ['一件老工具', '雷恩把一把磨得發亮的舊刨刀放在桌上：「我第一件工具。壞過三次，每次都自己修好。」'] },
  nora: { 1: ['地圖以外的地方', '諾拉把地圖翻到背面，那裡畫著一些沒有名字的小路：「這些還不能畫進正式的地圖，但我記得。」'] },
  hao: { 1: ['沒有出售的商品', '阿禾從攤子底下拿出一個舊木盒：「這個不賣。是我第一次做生意時，別人送我的。」'] },
  yan: { 1: ['一塊拓印石', '小岩把一塊邊角磨圓的小石頭遞給你看：「上面的字快看不見了，所以我先拓下來。」'],
    2: ['被磨掉的字', '小岩小聲說：「有些字不是被風磨掉的，是被人刻意磨掉的。我想知道為什麼。」'],
    3: ['自己的石碑拓印', '小岩把一張新的拓印攤開：「這張是我自己的字。以後有人來找，就知道我們來過。」'] },
  qi: { 1: ['第一張椅子', '琪琪拍拍一張有點歪的小椅子：「我做的第一張！坐上去會晃，但我捨不得拆。」'],
    2: ['修好的房間', '琪琪看著剛修好的屋角：「以前這裡漏雨，現在下雨也可以在裡面聽雨聲了。」'],
    3: ['大家的家', '琪琪笑著說：「我想做的不是房子，是讓大家都想回來的地方。你也算一份。」'] },
  wan1: { 1: ['今天去了哪裡', '米娜翻開旅行日誌：「今天走到了一條我沒走過的路。你呢？」'],
    2: ['一本還沒寫完的旅行日誌', '米娜把日誌最後幾頁給你看，全是空白：「這些頁我想自己一個人去寫。」'],
    3: ['自己的第一段旅程', '米娜背起背包：「下次回來，我會帶著自己畫的地圖。第一個給你看。」'] },
  wan2: { 1: ['一雙走了很遠的鞋', '老周把鞋底翻給你看，磨得很平：「這雙鞋陪我走過雪線三次。」'],
    2: ['以前的雪線', '老周指著山腰：「我年輕時，雪線在那塊石頭下面。現在高了好多。」'],
    3: ['把山交給下一個人', '老周把一本舊觀測簿交給你：「山路不能只記在我腦子裡。這本，你先幫我收著。」'] },
};
const EV_AFF = { 1: 3, 2: 4, 3: 5 };
const EV = {
  lia: [['莉亞把一張手寫的委託單遞給你：「這張只給你。公告板上的工作，有一半是你教會我怎麼寫的。」', { coin: 80 }], ['「營地能撐到現在，不是因為牆，是因為有人願意一題一題把路走完。謝謝你。」', { fragment: 10, flower: 5 }]],
  ellis: [['艾莉絲翻開筆記：「我把你錯過兩次的題整理成一頁。下次看這頁就夠了，不用全部重來。」', { fragment: 5 }], ['「研究所的第一本書，我希望作者是你。不急，你慢慢寫。」', { fragment: 12, coin: 100 }]],
  ren: [['雷恩把一支磨亮的小鑿子放在你手上：「別問，先收著。」', { ore: 3 }], ['「我造過很多東西，最喜歡的是看你把它用壞，再自己修好。」', { ore: 5, coin: 100 }]],
  nora: [['諾拉給你看一張小圖，上面只有營火，和一個正在走近的人。', { coin: 60 }], ['「地圖不是畫完的，是和一個人一起慢慢走出來的。」', { fragment: 10, stone: 6 }]],
  hao: [['阿禾壓低聲音：「其實這片林子裡，我最喜歡你這個位置的攤子。」', { coin: 80 }], ['「下次路過，我會先來你這裡，再去別的地方。」', { coin: 150, sapling_peach: 1 }]],
};
const KEY = 'forest-camp.hearts';
let got = {};
try { got = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { got = {}; }
export const affOf = id => {
  if (id === 'hao') { try { return JSON.parse(localStorage.getItem('forest-camp.npc') || '{}').aff || 0; } catch (e) { return 0; } }
  return st.aff?.[id] || 0;
};
export const tierOf = id => TIERS.reduce((t, [n], i) => (affOf(id) >= n ? i : t), 0);
export const seen = id => got[id] || 0;
export const lines = id => EV[id] || [];
export function check() {
  for (const id of Object.keys(NAME)) {
    const t = tierOf(id), have = got[id] || 0;
    for (const level of [1, 2, 3]) {
      if (t < level || have >= level) continue;
      const old = level >= 2 ? EV[id]?.[level - 2] : null, neu = EV_NEW[id]?.[level];
      got[id] = level; try { localStorage.setItem(KEY, JSON.stringify(got)); } catch (e) { /* private mode */ }
      if (old) { // the original FC events (30 / 60): unchanged text and rewards
        const [text, reward] = old;
        for (const [k, n] of Object.entries(reward)) inv.add(k, n);
        emit('heartevent', { id, name: NAME[id], tier: TIERS[level][1], text, reward: Object.entries(reward).map(([k, n]) => `${inv.ITEMS[k]} ×${n}`).join('、') });
      } else if (neu) {
        const gain = id === 'hao' ? 0 : EV_AFF[level]; if (gain) { st.aff[id] = (st.aff[id] || 0) + gain; save(); }
        emit('heartevent', { id, name: NAME[id], tier: TIERS[level][1], title: neu[0], text: neu[1], reward: gain ? `好感 +${gain}` : '' });
      }
    }
  }
}
setInterval(check, 3000);
