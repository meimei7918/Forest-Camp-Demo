// The backpack (B): icons for everything you carry, what each is for, and what it is worth.
import { on, emit } from '../core/events.js';
import * as EQ from '../core/equip.js'; // V2 Sprint 8B
import { ITEMS, TOOLS, all, count, hasBag, ownedTools, kinds, MAX_KINDS, MAX_EACH } from '../core/inventory.js';
import { SELL, LOVES, LIKES } from './npc.js';
import { esc, ico, num, modal } from './common.js';

const GROUPS = [
  ['素材', ['wood', 'branch', 'stone', 'ore', 'wool', 'egg', 'leaf', 'crystal', 'darkwood', 'reed', 'peat', 'wheat', 'seashell', 'coral', 'starsand']],
  ['採集', ['berry', 'fruit', 'flower', 'herb', 'foxglove', 'mushroom']],
  ['魚', ['bass', 'bluegill', 'guppy', 'snail', 'moss', 'bag', 'clown', 'shell', 'dollar', 'flounder', 'star', 'tench', 'eel', 'octo', 'axolotl']],
  ['其他', ['grilled', 'lantern', 'torch', 'streetlamp']],
];
const INFO = {
  wood: '砍樹得到。蓋木橋、之後的建築與家具都會用到。',
  branch: '撿地上的樹枝或搖樹。做工具的基本材料，也能賣給阿禾。',
  stone: '撿小石頭，或用鎬子敲大石頭。做工具、蓋橋、清理落石。',
  ore: '敲大石頭時偶爾掉出來。價值高，賣給阿禾很划算。',
  wool: '摸摸羊就有。做釣竿要用一點。',
  egg: '爬樹時偶爾在樹洞發現。',
  leaf: '搖樹得到。很便宜，但阿禾說有人收。',
  crystal: '雪山的岩石裡會敲出冰晶。高階建築與營地計畫的材料。', darkwood: '暗影森林的樹砍下來有黑木。結實，高階建築的材料。', reed: '東谷湖邊的灌木裡找得到蘆葦；東谷湖和沼澤的香蒲叢也採得到。碼頭與公會的材料。', peat: '沼澤的灌木裡挖得到泥炭。農地與溫室的材料。', wheat: '南野的灌木裡找得到麥稈。農地與果園的材料。',
  seashell: '星砂島的沙灘每天會沖上來。賣給阿禾，之後也是上色的材料。', coral: '星砂島的沙灘上的紅珊瑚。賣給阿禾，之後也是上色的材料。', starsand: '星砂島的沙灘上閃閃發亮的沙。賣給阿禾，之後也是上色的材料。',
  berry: '翻找灌木。可以送禮（阿禾喜歡）。',
  fruit: '爬樹摘或搖樹。阿禾喜歡。',
  flower: '花野很多。送禮、賣錢，也會吸引蝴蝶。',
  herb: '香草。阿禾最愛的禮物之一。',
  foxglove: '毛地黃，高高的紫色花。',
  mushroom: '森林與沼澤的地面上長。阿禾最愛的禮物之一。',
  bass: '河裡常釣到（要答對一題）。', bluegill: '容易釣到。', guppy: '容易釣到。', snail: '淡水螺。', moss: '綠藻球，水草打結而成。', bag: '釣到塑膠袋……下次會更好。',
  tench: '稀有的金鯉，要答對一題較難的題目才拉得上來。', axolotl: '稀有的六角恐龍，要答對難題才釣得到。',
  grilled: '在小屋廚房烤的魚。比生魚值錢，阿禾喜歡。',
  lantern: '掛燈。按 L 擺在地上，天黑後會亮，可以收回。',
  torch: '火把。按 T 插在地上，會一直亮；站在旁邊按 E 可以收回，或用綜合試煉升級成路燈。',
  streetlamp: '路燈。由火把升級而來，照得又亮又遠。',
  clown: '花野小池的橘色小魚。', shell: '河蚌，淺水的底泥裡找得到。', dollar: '圓圓的沙錢貝，像一枚小餅乾。', flounder: '趴在泥底的泥鯰，要答對一題才拉得上來。', star: '東谷湖深處的紅海星，要答對難題。',
  eel: '暗影森林與沼澤的黑鰻，很滑，要答對難題。', octo: '雪山冰湖的橘章魚，要答對難題。',
};
const TOOL_INFO = { axe: '砍樹。數字鍵 2。', pick: '敲大石頭、清理落石。數字鍵 3。', rod: '去水邊釣魚。數字鍵 4。', lamp: '隨身的提燈，按 F 開關，天黑時會照亮身邊。可在營地建設裡用試煉升級。' };

export function initBag(root, btn) {
  const m = modal(root);
  let sel = null;
  const draw = () => {
    const have = all();
    const tile = k => `<button class="slot${sel === k ? ' on' : ''}" data-k="${k}" title="${esc(ITEMS[k])}">${ico(k)}<b>${num(have[k])}</b></button>`;
    // V2 Sprint 8B: anything not in a group above (processed goods, kits, imports) was never shown; list it under 加工品與其他
    const grouped = new Set(GROUPS.flatMap(([, ids]) => ids)), rest = Object.keys(have).filter(k => ITEMS[k] && !grouped.has(k) && !['coin', 'fragment'].includes(k));
    const sections = [...GROUPS, ['加工品與其他', rest]].map(([name, ids]) => {
      const mine = ids.filter(k => have[k] > 0);
      return `<h3>${name}</h3><div class="slots">${mine.length ? mine.map(tile).join('') : '<small>還沒有</small>'}</div>`;
    }).join('');
    const tools = Object.keys(TOOLS).filter(k => ownedTools()[k]);
    const toolRow = tools.map(k => `<button class="slot${sel === k ? ' on' : ''}" data-k="${k}" title="${TOOLS[k]}">${ico(k)}<b>${{ axe: 2, pick: 3, rod: 4, lamp: 'F' }[k]}</b></button>`).join('') || '<small>到工作台製作</small>';
    const k = sel;
    let detail = '<p class="sub">點一個物品看看它的用途。</p>';
    if (k && (TOOLS[k] || ITEMS[k])) {
      const name = TOOLS[k] || ITEMS[k], n = TOOLS[k] ? '' : `×${num(count(k))}`;
      const sell = SELL[k] ? `<p>賣給阿禾：約 ${SELL[k]} 銅幣／個</p>` : '';
      const fav = LOVES.includes(k) ? '<p>阿禾：最愛！</p>' : LIKES.includes(k) ? '<p>阿禾：喜歡。</p>' : '';
      const kit = Object.entries(EQ.KINDS).find(([, K]) => K.item === k); // V2 Sprint 8B: equipment kits are placed from here
      detail = `<div class="big">${ico(k, 64)}</div><h3>${esc(name)} <small>${n}</small></h3><p>${esc(TOOL_INFO[k] || INFO[k] || (kit ? `把${kit[1].name}擺在營地的空地上（面向你前方）。之後走近按 E 使用。` : ''))}</p>${sell}${fav}${kit ? `<button class="primary" data-place="${kit[0]}">擺放</button>` : ''}`;
    }
    m.open(`<div class="card bagcard"><div class="bagtop"><h2>背包</h2><div class="money"><span>${ico('coin', 24)} ${num(count('coin'))}</span><span>${ico('fragment', 24)} ${num(count('fragment'))}</span></div></div>
      <div class="bagbody"><div class="bagleft"><h3>工具</h3><div class="slots">${toolRow}</div>${sections}</div><div class="bagright">${detail}</div></div>
      <p class="sub">背包 ${num(kinds())}／${MAX_KINDS} 種，每種最多 ${MAX_EACH} 個（銅幣、碎片不算）。放不下的東西可以用 5 個寶箱做大箱子存起來。銅幣可以在阿禾那裡賺；靈感碎片來自完成挑戰，可以做工具、買書架。</p><button class="close">關閉（B／Esc）</button></div>`);
    root.querySelectorAll('.slot').forEach(b => { b.onclick = () => { sel = b.dataset.k; draw(); }; });
    root.querySelector('[data-place]')?.addEventListener('click', e => { m.close(); emit('equip:place', { kind: e.target.dataset.place }); });
    root.querySelector('.close').onclick = m.close;
  };
  const toggle = () => {
    if (!hasBag()) return;
    if (m.isOpen) return m.close();
    if (document.querySelector('.modal:not([hidden])')) return; // another panel is already open
    if (!sel) sel = Object.keys(all()).find(k => ITEMS[k] && all()[k] > 0 && k !== 'coin' && k !== 'fragment') || null;
    draw();
  };
  btn.onclick = toggle;
  window.addEventListener('keydown', e => { if ((e.key === 'b' || e.key === 'B') && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) toggle(); });
  on('bag', ({ fresh }) => { btn.hidden = false; if (fresh) setTimeout(toggle, 400); });
  on('inventory', () => { if (m.isOpen) draw(); });
  if (hasBag()) btn.hidden = false;
  return { toggle };
}
