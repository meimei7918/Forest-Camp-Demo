// 繪石族的界碑: six stone tablets in the wild, each carved with a few lines of code and one story line. Reading what the code
// prints (tracing) decodes the stone. All six together tell what happened to the people who left them. Wrong answers cost nothing.
import { emit } from './events.js';
import * as inv from './inventory.js';
import { registerMore } from './achievements.js';

const KEY = 'forest-camp.stones';
// the six first stones are typed-answer puzzles (no options): you say what the carved code prints
const BASE = [
  { reg: 0, name: '第一塊・點', story: '我們是繪石族。我們把世界拆成一個一個點，每個點有名字，排成一列。有時要倒著走，才找得到起點。', code: 'const 測站 = ["營", "花", "岩", "雪"];\nlet 路 = "";\nfor (let i = 測站.length - 1; i >= 0; i -= 2) {\n  路 += 測站[i];\n}\nconsole.log(路);', ask: '這段刻文會印出什麼？（直接輸入，不用加引號）', answer: '雪花', explain: '長度是 4，i 從 3 開始、每次減 2：i = 3 取「雪」，i = 1 取「花」，接起來是「雪花」。', hint: '先寫出 i 每一輪是多少，再去陣列找對應的字（位置從 0 開始）。', trace: 'i = 3 → 路 = "雪"；i = 1 → 路 = "雪花"；i = -1 停止。' },
  { reg: 1, name: '第二塊・線', story: '點連起來就是路。我們一步一步走，把每一段長度加起來，才知道路有多長。碰到每第三段的斷崖，就跳過。', code: 'let 路 = 0;\nfor (let i = 1; i <= 6; i++) {\n  if (i % 3 === 0) continue;\n  路 += i;\n}\nconsole.log(路);', ask: '這段刻文會印出什麼？（輸入數字）', answer: '12', explain: 'i = 3 和 6 被 continue 跳過，其餘 1 + 2 + 4 + 5 = 12。', hint: 'continue 會直接進入下一輪，不執行底下的加法。', trace: 'i=1 → 1；i=2 → 3；i=3 跳過；i=4 → 7；i=5 → 12；i=6 跳過。' },
  { reg: 3, name: '第三塊・判斷', story: '森林會說謊，霧一來路就變了。所以我們把每一刻的光亮記下來，亮就多走，暗就少走。', code: 'const 光 = [3, 6, 1];\nlet 走 = 0;\nfor (const x of 光) {\n  if (x > 5) 走 += 10;\n  else if (x > 2) 走 += 1;\n}\nconsole.log(走);', ask: '這段刻文會印出什麼？（輸入數字）', answer: '11', explain: '3 大於 2 不大於 5 → +1；6 大於 5 → +10；1 都不成立。合計 11。', hint: '每個 x 只會走進第一個成立的分支。', trace: 'x=3 → +1；x=6 → +10（共 11）；x=1 → 不加。' },
  { reg: 5, name: '第四塊・函式', story: '水往低處流。我們把量水深的方法刻成一句話，誰拿到都能照著做；忘了給第二個數，就用平常的水位 2。', code: 'function 深度(a, b = 2) {\n  return a - b;\n}\nconsole.log(深度(9, 4) + 深度(5));', ask: '這段刻文會印出什麼？（輸入數字）', answer: '8', explain: '深度(9, 4) = 5；深度(5) 沒給 b，用預設值 2，等於 3；5 + 3 = 8。', hint: '參數有預設值：沒傳的時候就用預設值。', trace: '深度(9, 4) → 5；深度(5) → 5 - 2 = 3；5 + 3。' },
  { reg: 6, name: '第五塊・物件', story: '每個地方都有名字、有高度。我們把它們綁在一起；有人拿了副本去改，原本的地方也跟著變了。', code: 'const 地點 = { 名: "沼", 高: 12 };\nconst 副本 = 地點;\n副本.高 += 8;\nconsole.log(地點.名 + 地點.高);', ask: '這段刻文會印出什麼？（直接輸入，不用加引號）', answer: '沼20', explain: '物件是用「參考」傳遞：副本和地點指向同一個物件，所以改副本，地點也變成 20。字串「沼」接上數字 20 是「沼20」。', hint: '副本是另一個名字，還是另一個物件？', trace: '副本 與 地點 是同一個物件 → 高 = 20 → "沼" + 20。' },
  { reg: 2, name: '第六塊・篩選', story: '山太高，不是每個記號都留得下來。我們只留下夠高的，換算成百公尺，其餘的讓風雪帶走。最後一塊，留給會讀懂的人。', code: 'const 高度 = [120, 80, 300, 250];\nconsole.log(高度.filter(h => h > 100).map(h => h / 10).join("-"));', ask: '這段刻文會印出什麼？（直接輸入，不用加引號）', answer: '12-30-25', explain: 'filter 留下 120、300、250；map 各除以 10 得到 12、30、25；join("-") 用連字號接起來。', hint: '一步一步看：先 filter，再 map，最後 join。', trace: 'filter → [120, 300, 250]；map → [12, 30, 25]；join("-")。' },
];
export const BASE_COUNT = BASE.length;
export const STONES = [...BASE];
// 週章節: one more stone per lecture week, from content/story/chapters.json (a stone shows up once its week has started)
export const visible = i => { const t = STONES[i]; return !t.start || new Date(t.start).getTime() <= Date.now(); };
try {
  const ch = (await (await fetch('content/story/chapters.json')).json()).chapters || [];
  for (const c of ch) STONES.push({ ...c, ch: true });
} catch (e) { /* chapters are optional */ }
export const NEED_VILLAGE = 3;
export const FINALE = { coin: 300, fragment: 15, title: '解碼者' };
export const ENDING = '六塊讀完了。繪石族不是消失了，他們把世界寫成了「可以執行的句子」，留給能讀懂的人。你現在做的事，和他們一樣：量、記、寫下來，讓下一個人也走得進來。';

let s = { done: {}, pos: {}, paid: false };
try { s = { ...s, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* first run */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* private mode */ } };
export const count = () => Object.keys(s.done).length;
export const has = i => !!s.done[i];
export const posOf = i => s.pos[i] || null;
export const setPos = (i, p) => { s.pos[i] = p; save(); };
export const baseCount = () => BASE.filter((_, i) => s.done[i]).length;
export const all = () => baseCount() >= BASE_COUNT;
export const PORTAL_NEED = 4;
export const portalReady = () => baseCount() >= PORTAL_NEED;

export function question(i) {
  const t = STONES[i];
  return { id: `stone-${i}`, custom: true, title: t.name, format: 'short', difficulty: 3, tags: ['js'], prompt: `石面上刻著這些字：\n\n${t.code}\n\n${t.ask}`, answer: t.answer, alts: t.alts || [], explain: t.explain,
    hints: { H1: '一行一行照順序讀，像電腦那樣。', H2: t.hint, H3: '把每個變數現在的值寫在紙上。', H4: t.trace || '照著算一次，每一輪都寫下來。', H5: `答案：${t.answer}。${t.explain}` } };
}
export function decode(i, mode) {
  if (s.done[i]) return false;
  s.done[i] = { mode, at: Date.now() }; save();
  inv.add('fragment', 2);
  const ch = STONES[i].ch; if (ch) { inv.add('fragment', 3); inv.add('coin', 60); }
  emit('toast', { text: ch ? `${STONES[i].name}解讀完成！靈感碎片 +5、銅幣 +60` : `${STONES[i].name}解讀完成！（${baseCount()}／${BASE_COUNT}）靈感碎片 +2` });
  if (all() && !s.paid) {
    s.paid = true; save();
    for (const [k, v] of Object.entries(FINALE)) if (k !== 'title') inv.add(k, v);
    setTimeout(() => emit('toast', { text: `全部界碑解讀完成！銅幣 +${FINALE.coin}、靈感碎片 +${FINALE.fragment}、稱號「${FINALE.title}」` }), 1500);
  }
  emit('stone', { i }); return true;
}

registerMore([
  { id: 'st_1', group: '探索', name: '第一行刻文', desc: '解讀一塊界碑', test: () => count() >= 1, reward: { coin: 30 } },
  { id: 'st_6', group: '探索', name: '解碼者', desc: '解讀最初的 6 塊界碑', test: () => baseCount() >= BASE_COUNT, reward: { coin: 100, title: '解碼者' }, prog: () => [baseCount(), BASE_COUNT] },
  { id: 'st_ch', group: '探索', name: '跟著課程走', desc: '解讀 3 塊每週章節界碑', test: () => STONES.filter((t, i) => t.ch && s.done[i]).length >= 3, reward: { coin: 120 }, prog: () => [STONES.filter((t, i) => t.ch && s.done[i]).length, 3] },
]);
