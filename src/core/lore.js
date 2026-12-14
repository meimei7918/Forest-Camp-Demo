// FC-FINAL-016: 繪石族 discoveries. One carved landmark per region (the ruins that already stand there), read once with E:
// a short note in the journal, a small regional reward, and a clue that points (vaguely) at the next one. One-time and
// persistent: never reset by the day, never paid twice. No quiz: the boundary stones (core/stones.js) remain the
// code-reading challenges; these are the story between them. No precise map markers for unread places.
import { emit } from './events.js';
import * as inv from './inventory.js';

const KEY = 'forest-camp.lore';
export const st = { got: {} }; // id -> day read
try { Object.assign(st, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* first run */ }
if (!st.got || typeof st.got !== 'object' || Array.isArray(st.got)) st.got = {};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode */ } emit('lore', {}); };

// x / y: the landmark's foot (its map decor); the player reads it standing in front of it
export const LORE = [
  { id: 'meadow', reg: 0, x: 668, y: 646, name: '花圃石碑', where: '花野的黑色石碑',
    text: '石碑上刻著一張花圃的格子圖，每一格標著花名，有幾格只剩下「？」。最下面一行：「種子收在玻璃屋，玻璃屋要向陽。」',
    clue: '「向陽的玻璃屋」：花野以前有一座溫室。北邊的岩地上，好像還有一塊一樣的石碑。', reward: { flower: 3, fragment: 1 } },
  { id: 'rocky', reg: 1, x: 2267, y: 627, name: '測量里程碑', where: '岩地東邊的大石碑',
    text: '碑上刻著一條往北的直線，每隔一段畫一個叉，叉旁寫著數字。礦坑那一段的數字特別密：「這裡的岩層裡有礦脈，順著暗色的石頭找。」',
    clue: '礦脈藏在顏色比較深的岩石裡。雪線上有一座尖塔，繪石族在那裡看天氣。', reward: { ore: 2, fragment: 1 } },
  { id: 'snow', reg: 2, x: 2342, y: 582, name: '雪線觀測塔', where: '雪山邊上的尖塔',
    text: '塔基刻著一排日期和雪線的高度，最後幾格是空的，像是記錄的人突然離開了。「冰晶只在最冷的岩縫裡長。」',
    clue: '測量紀錄斷在這裡。西邊的暗影森林裡，有一根長滿青苔的柱子。', reward: { crystal: 1, fragment: 1 } },
  { id: 'forest', reg: 3, x: 382, y: 1365, name: '長苔的刻字柱', where: '暗影森林裡長苔的柱子',
    text: '青苔底下的字很難讀：「林子太密的地方，光進不來，路也記不住。所以我們在柱子上刻方向。」旁邊刻著一個指向南方的箭頭。',
    clue: '箭頭指向南方的沼澤。那裡的殘柱上，據說刻著一張沒寫完的藥方。', reward: { darkwood: 2, fragment: 1 } },
  { id: 'marsh', reg: 6, x: 915, y: 1984, name: '藥方殘柱', where: '沼澤裡的殘柱',
    text: '柱上是一張藥方：香草三份、泥炭一份、蘆葦……後面斷掉了。最後一行還看得清楚：「藥方要靠採過的人一起補完。」',
    clue: '藥方缺的那一半，也許在南邊舊路的路標上。', reward: { herb: 3, fragment: 1 } },
  { id: 'south', reg: 7, x: 1752, y: 1739, name: '南方舊路的路標', where: '南野的舊路標',
    text: '路標的一面指著營地，另一面指著山下：「往南走三天，就是有布和鹽的城鎮。」石頭被磨得很平，以前一定有很多人經過。',
    clue: '舊路連著外面的世界。東南的果樹林裡，有一口舊鐘還掛在樹下。', reward: { wheat: 3, fragment: 1 } },
  { id: 'orchard', reg: 8, x: 2641, y: 1797, name: '果園的舊鐘', where: '果樹林裡的舊鐘',
    text: '鐘的底座刻著：「收成的時候敲三下。」旁邊是一排果樹的位置圖，和現在的果樹林幾乎一模一樣。',
    clue: '繪石族把每一塊地都記下來了。東谷湖的島上，聽說有一根最大的石柱。', reward: { fruit: 3, fragment: 1 } },
  { id: 'lake', reg: 5, x: 2792, y: 1212, name: '湖心石柱', where: '東谷湖島上的石柱',
    text: '石柱上刻著整座湖的輪廓，島在中間，棧橋的位置畫得清清楚楚，和你剛蓋好的那座幾乎一樣。最下面一行：「每一條路都是先畫在地圖上，才走得出來。我們走了，地圖留給下一個人。」',
    clue: '你讀完了繪石族留在各區的刻字。剩下的，要靠你自己畫上地圖。', reward: { coin: 120, fragment: 4, ore: 2 } },
];
export const byId = Object.fromEntries(LORE.map(l => [l.id, l]));
export const has = id => !!st.got[id];
export const count = () => LORE.filter(l => st.got[l.id]).length;

// read a landmark: the first time pays its reward and returns { first: true }; later reads only show the text again
export function read(id, day) {
  const l = byId[id]; if (!l) return null;
  if (st.got[id]) return { lore: l, first: false };
  st.got[id] = Number.isFinite(day) ? day : 1; save();
  for (const [k, n] of Object.entries(l.reward)) inv.add(k, n);
  emit('lore', { id }); // V2 Sprint 6: one-time landmark XP (core/progress.js)
  return { lore: l, first: true };
}
// a landmark's clue; the last one in the chain (the lake pillar) only closes the story once every carving has been read,
// otherwise it names one unread place in words (never a coordinate)
export function clueFor(l) {
  if (l.id !== 'lake') return l.clue;
  const left = LORE.filter(k => !st.got[k.id]);
  return left.length ? `石柱背面還刻著別的地方：「${left[0].where}」。繪石族在 ${LORE.length} 個地方留了字，你讀過 ${LORE.length - left.length} 個。` : l.clue;
}
// the vague pointer to an unread landmark: the latest read one's clue
export function nextClue() {
  const read = LORE.filter(l => st.got[l.id]).sort((a, b) => st.got[a.id] - st.got[b.id]);
  if (!read.length) return '野外有些古老的石碑和石柱，是繪石族留下的。走近按 E 看看上面刻了什麼。';
  return clueFor(read[read.length - 1]);
}
