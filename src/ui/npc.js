// Talking, gifts and the shop for 阿禾. Affinity only goes up; nothing you do here costs you anything you did not choose to give.
import { emit, on } from '../core/events.js';
import * as inv from '../core/inventory.js';
import { ITEMS } from '../core/inventory.js';
import { clock } from '../core/clock.js';
import { sellBonus } from './build.js';
import { inDemand, festivalToday, isBirthday } from '../core/season.js';
import { sellPrice } from '../core/price.js';
import { unlocked as studyUnlocked } from '../core/studystore.js';

// FC-FINAL-017 Prototype B (阿禾的庫存查詢網頁): once the player has worked through the AJAX → PHP → SQL → JSON chain in the
// 課程學習站, her stall gets a 收購查詢 page built the same way. It is an EDUCATIONAL SIMULATION: the "request" and the "JSON
// response" are made in the browser from the game's own price table; there is no PHP or database server.
export const QUERY_CATS = { mineral: ['礦物', ['ore', 'crystal', 'stone', 'starsand']], fish: ['魚類與水產', ['bass', 'bluegill', 'guppy', 'tench', 'axolotl', 'clown', 'flounder', 'octo', 'eel', 'snail', 'shell', 'dollar', 'star', 'moss']],
  fruit: ['水果', ['apple', 'orange', 'pear', 'peach', 'fruit', 'berry']], made: ['加工品', ['jam', 'juice', 'pie', 'dried', 'grilled']],
  forage: ['採集物', ['herb', 'flower', 'mushroom', 'foxglove', 'reed', 'peat', 'wheat', 'wool', 'egg', 'branch', 'leaf', 'wood', 'darkwood', 'seashell', 'coral']] };
// the simulated stock.php: same filter + sort the learning activity traces (WHERE category = ? … ORDER BY price DESC)
export function stockQuery(cat, priceOf, have) {
  const c = QUERY_CATS[cat]; if (!c) return [];
  return c[1].filter(id => SELL[id]).map(id => ({ id, name: ITEMS[id] || id, price: priceOf(id), have: have(id) })).sort((a, b) => b.price - a.price || a.id.localeCompare(b.id));
}

const KEY = 'forest-camp.npc';
// V2 Sprint 3: ore 15 → 10 (GDD R04 confirmed: lower high-volume mineral prices; ECONOMY-BALANCE test value) so smelting pays:
// 3 ore (30) + 5 fee → ingot 45; ingot + wood + 5 → part 65.
export const SELL = { dried_fish: 26, fish_oil: 30, fish_supply: 78, /* V2 Sprint 8B: GDD 漁寮 goods, prices TBD in the GDD → TEST (inputs + fee, rounded up) */ metal_ingot: 45, metal_part: 65, cut_stone: 18, grain: 4, flour: 22, bread: 40, honey: 12, wild_honey: 18, forest_honey: 24, beeswax: 8, honey_bread: 75, honey_jam: 68, flower_oil: 20, seed_fine: 10, miner_supply: 30, /* V2 Sprint 4: GDD ECONOMY test values; grain = wheat; seed_fine, miner_supply TEST */ salt: 4, sugar: 5, glass: 12, dye: 10, darkwood_plank: 46, plank: 9, remedy: 90, forest_supply: 26, travel_supply: 32, night_supply: 34, artisan_supply: 40, /* V2 Sprint 5 TEST: plank 46 = GDD; imports sell at half the caravan price */ crystal: 20, darkwood: 10, reed: 5, peat: 7, wheat: 4, seashell: 10, coral: 18, starsand: 24, apple: 9, orange: 11, pear: 10, peach: 14, jam: 34, juice: 22, pie: 46, dried: 16, branch: 1, leaf: 1, fruit: 4, berry: 3, flower: 2, herb: 5, foxglove: 6, mushroom: 8, wool: 8, wood: 3, stone: 2, ore: 10, egg: 6, bass: 12, bluegill: 6, guppy: 5, snail: 4, moss: 3, bag: 1, tench: 40, axolotl: 60, grilled: 22, clown: 8, shell: 7, dollar: 14, flounder: 16, star: 45, eel: 38, octo: 52 };
export const LOVES = ['herb', 'mushroom', 'tench', 'axolotl', 'eel', 'octo', 'star'];
export const LIKES = ['flower', 'berry', 'fruit', 'foxglove', 'egg', 'guppy', 'bluegill', 'bass'];
const BUY = [{ id: 'lantern', price: 40, note: '按 L 擺在地上，天黑後會亮。可以收回。' },
  { id: 'wool', price: 12, note: '羊毛（火把、釣竿要用）。牧場動物暫時不在營地，先跟我買。' }, // REV2 2026-12-14: stopgap wool source while sheep are gated off (licence); price = BALANCE-TEST value
  { id: 'sapling_apple', price: 40, note: '到果樹林的果園種下，約 10 天結果，之後每 3 天一次。' }, { id: 'sapling_orange', price: 50, note: '橘子賣得比蘋果好一點。' },
  { id: 'sapling_pear', price: 50, note: '梨子，清脆。' }, { id: 'sapling_peach', price: 65, note: '水蜜桃，最值錢。' }];
const TIERS = [[0, '陌生'], [10, '熟識'], [30, '朋友'], [60, '摯友']];
const BONUS = [1, 1.05, 1.1, 1.2];

let st = { aff: 0, talkDay: 0, giftDay: 0, met: false };
try { st = { ...st, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* first run */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode */ } };
const tier = () => TIERS.reduce((t, [n], i) => (st.aff >= n ? i : t), 0);
// V2 Sprint 8D: one capped formula (core/price.js, GDD ECONOMY 交易); BONUS above is kept only for reference/rollback
const price = id => sellPrice(SELL[id], { tier: tier(), bonus: sellBonus(), demand: inDemand(id), festival: festivalToday()?.idx === 2 });
import { esc, num, ico } from './common.js'; // shared escaper (SEC-08)
import { giftCheck, giftNext, GIFT_WEEK, BDAY_MULT, BDAY_TALK } from '../core/relations.js'; // V2 Sprint 8A: same gift limits as everyone

const LINES = [
  ['路過的商人，阿禾。這片林子很安靜，我打算多待一陣子。', '你就是住在這裡的人吧？有多的東西可以拿來換錢。', '聽說在工作台前坐一下，腦袋會比較清楚。'],
  ['今天的香草看起來不錯。你認得出毒的和能吃的嗎？', '河邊的魚有些很難釣，有人說要先動腦才拉得起來。', '寫程式像編籃子，一條一條接起來就牢了。'],
  ['我常想，把這裡當作固定的據點也不錯。', '你變熟練了。之前那個挑戰怎麼樣？', '快下雨的時候，松鼠會比平常更吵。'],
  ['老朋友了。有什麼好東西，先給我看。', '你知道嗎？有你在，我才敢把攤子留在這裡過夜。'],
];

export function initNpc(root) {
  const close = () => { root.hidden = true; emit('lock', { on: false }); };
  // V2 Sprint 3: trading first. 賣出／購買 are the two main views; 聊天、送禮、收購查詢 are footer links (same functions as before).
  let view = 'sell';
  const head = () => { const talked = st.talkDay === clock.day;
    return `<h2 style="margin:0">阿禾的攤子</h2><div class="qhead"><span>好感：${TIERS[tier()][1]}（${num(st.aff)}）・銅幣 ${num(inv.count('coin'))}</span>${talked ? '' : '<button class="ghost talk" title="每天第一次聊天，好感 +2">聊聊天 +2</button>'}</div>
    <div class="tabs">${[['sell', '賣出'], ['buy', '購買']].map(([k, l]) => `<button class="tab${view === k ? ' on' : ''}" data-go="${k}">${l}</button>`).join('')}</div>`; };
  const wire = () => {
    root.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => { if (b.dataset.go === 'sell' || b.dataset.go === 'buy') view = b.dataset.go; screens[b.dataset.go](); }; });
    const c = root.querySelector('.close'); if (c) c.onclick = close;
  };
  const frame = (body, say) => {
    root.innerHTML = `<div class="card wide v2">${head()}${say ? `<p class="say">${esc(say)}</p>` : ''}${body}<div class="foot"><span class="grow">${[['main', '對話'], ['gift', '送禮'], ...(studyUnlocked('stockQuery') ? [['query', '收購查詢']] : [])].map(([k, l]) => `<button class="linkbtn" data-go="${k}">${l}</button>`).join('　')}</span><button class="ghost close">離開（Esc）</button></div></div>`; wire();
    const t = root.querySelector('.qhead .talk'); if (t) t.onclick = () => { const g = isBirthday('hao') ? BDAY_TALK : 2; st.talkDay = clock.day; st.aff += g; save(); screens.main(`謝謝你陪我說話。（好感 +${g}）`); };
  };
  const owned = filter => Object.keys(ITEMS).filter(k => filter(k) && inv.count(k) > 0);

  const screens = {
    main(say) {
      const first = !st.met; st.met = true; save();
      const talked = st.talkDay === clock.day;
      frame(`<div class="opts"><button class="talk" ${talked ? 'disabled' : ''}>${talked ? '今天已經聊過了' : '聊聊天（今天第一次有好感）'}</button>${studyUnlocked('stockQuery') ? '' : '<button class="study">🧭 幫阿禾做庫存查詢網頁（課程學習站）</button>'}</div>`,
        say || (first ? '喔，有人。我是阿禾，四處跑的商人。你這邊如果有多的東西，我可以收。' : LINES[tier()][Math.floor(Math.random() * LINES[tier()].length)]));
      const sb = root.querySelector('.study'); if (sb) sb.onclick = () => emit('study', { chain: 'B' });
      const t = root.querySelector('.talk'); if (t) t.onclick = () => { const g = isBirthday('hao') ? BDAY_TALK : 2; st.talkDay = clock.day; st.aff += g; save(); screens.main(`謝謝你陪我說話。（好感 +${g}）`); };
    },
    sell() {
      const rows = owned(k => SELL[k]).map(k => `<li class="rec"><div>${ico(k, 24)} <b>${ITEMS[k]}</b> ×${num(inv.count(k))}<br><small>每個 ${price(k)} 銅幣${inDemand(k) ? '　<span class="ok">本季熱賣</span>' : ''}</small></div><div><button data-s="${k}" data-n="1">賣 1</button> <button data-s="${k}" data-n="all">全賣</button></div></li>`).join('');
      frame(`<ul class="qs">${rows || '<li class="rec">背包裡沒有可以賣的東西。</li>'}</ul>`, '想換錢的話，這些我都收。靈感碎片是你自己的，我不收。');
      root.querySelectorAll('[data-s]').forEach(b => { b.onclick = () => { const k = b.dataset.s, n = b.dataset.n === 'all' ? inv.count(k) : 1; inv.remove({ [k]: n }); inv.add('coin', n * price(k)); screens.sell(); }; });
    },
    gift() {
      const bd = isBirthday('hao'), gc = giftCheck(st.giftRec || { d: st.giftDay, w: -1, n: 0 }, clock.day, bd), given = !gc.ok;
      const rows = owned(k => k !== 'coin' && k !== 'fragment' && k !== 'lantern').map(k => `<li class="rec"><div><b>${ITEMS[k]}</b> ×${num(inv.count(k))}</div><button data-g="${k}" ${given ? 'disabled' : ''}>送出</button></li>`).join('');
      frame(`<ul class="qs">${rows || '<li class="rec">背包是空的。</li>'}</ul>`, given ? gc.why : `送東西給我的話，我會記得。一天一次、一週 ${GIFT_WEEK} 次（這週還可以 ${gc.left} 次）。`);
      root.querySelectorAll('[data-g]').forEach(b => {
        b.onclick = () => {
          const k = b.dataset.g, loved = LOVES.includes(k), liked = LIKES.includes(k), gain = (loved ? 8 : liked ? 4 : 1) * (isBirthday('hao') ? BDAY_MULT : 1);
          inv.remove({ [k]: 1 }); st.aff += gain; st.giftDay = clock.day; st.giftRec = giftNext(st.giftRec || { d: 0, w: -1, n: 0 }, clock.day, isBirthday('hao')); save();
          screens.main(loved ? `這個！我最喜歡了。（好感 +${gain}）` : liked ? `謝謝，我很喜歡。（好感 +${gain}）` : `嗯，謝謝你。（好感 +${gain}）`);
        };
      });
    },
    query(cat = 'fish') {
      const rows = stockQuery(cat, price, k => inv.count(k));
      const json = JSON.stringify(rows.map(r => ({ name: r.name, price: r.price, have: r.have })));
      frame(`<p class="sub">教學模擬：下面的「請求」與「JSON 回應」是遊戲在瀏覽器裡用阿禾的價目表產生的，沒有真的 PHP 或資料庫伺服器。價格已含好感、季節與果園加成。</p>
        <label>類別 <select class="qcat">${Object.entries(QUERY_CATS).map(([k, [n]]) => `<option value="${k}"${k === cat ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
        <table class="sub" style="width:100%;margin-top:6px"><thead><tr><th align="left">品項</th><th align="right">收購價</th><th align="right">你有</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r.name)}${inDemand(r.id) ? ' <span class="ok">熱賣</span>' : ''}</td><td align="right">${num(r.price)}</td><td align="right">${num(r.have)}</td></tr>`).join('')}</tbody></table>
        <details><summary>這次的請求與回應</summary><pre class="code">GET stock.php?cat=${esc(cat)}\n\n${esc(json.length > 900 ? json.slice(0, 900) + '…' : json)}</pre></details>`, '你做的查詢頁真方便，我自己也常看。');
      root.querySelector('.qcat').onchange = e => screens.query(e.target.value);
    },
    buy() {
      const rows = BUY.map(b => `<li class="rec"><div><b>${ITEMS[b.id]}</b> ${b.price} 銅幣<br><small>${b.note}</small></div><button data-b="${b.id}" ${inv.count('coin') < b.price ? 'disabled' : ''}>購買</button></li>`).join('');
      frame(`<ul class="qs">${rows}</ul>`, '想蓋東西的話，光線很重要。以後我會帶更多東西來。');
      root.querySelectorAll('[data-b]').forEach(b => { b.onclick = () => { const it = BUY.find(x => x.id === b.dataset.b); inv.produce({ coin: it.price }, { [it.id]: 1 }); screens.buy(); }; });
    },
  };

  on('npc', ({ id }) => { if (id !== 'hao') return; view = 'sell'; if (!st.met) screens.main(); else screens.sell(); root.hidden = false; emit('lock', { on: true }); }); // first meeting still opens on his greeting
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && !root.hidden) close(); });
}
