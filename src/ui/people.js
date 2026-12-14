// The people of the camp: 莉亞 (bulletin board, commissions, bosses), 艾莉絲 (研究所), 雷恩 (workshop), 諾拉 (cartographer).
import { subsidy } from '../learn/ledger.js';
import { isBirthday } from '../core/season.js';
import { on, emit } from '../core/events.js';
import * as inv from '../core/inventory.js';
import { ITEMS } from '../core/inventory.js';
import { clock } from '../core/clock.js';
import { st, save, STAGES, current, doneIn, doneAll, PACK } from '../core/story.js';
import { BOSS_IDS, bossLabel, bossOpen, bossTitle, bossWhy } from './boss.js';
import { notebook } from './notebook.js';
import { sceneSteps, esc, num, pct, modal, ico } from './common.js';
import { buildPanel, wireBuild, guildCommission } from './build.js';
import { extraCommission } from '../core/perks.js';
import { killsToday } from '../core/monsterlog.js';
import { permitPanel, wirePermit } from './permits.js';
import { worldEditor } from './worldedit.js';
import { WATERS, dexOf, freeMax, freeLeft } from '../core/fish.js';
import { weekSummary, leftText } from './week.js';
import * as sch from '../core/schedule.js';
import { reportSetup } from './reportsetup.js';
import { projectsHtml, wireProjects } from './projects.js';
import { chatHtml, wireChat } from './noraChat.js';
import { wellNext } from './wellsite.js';
import { surveyNow, statusText, needText, soonest } from './surveynav.js';
const pad2 = n => String(n).padStart(2, '0');
import * as sv from '../core/survey.js';
import * as sl from '../core/settle.js';
import * as CH from '../core/chapter.js'; // V2 Sprint 9: Chapter One ending X08
import * as sg from '../core/stones.js';
import { weather } from '../core/weather.js';
import * as OP from '../core/opening.js'; // V2 Phase 1: the expedition opening, 艾莉絲 at the 花圃石碑, land deeds (DECISIONS D1–D3, D7)
import { notesHtml } from './stones.js';
import * as REL from '../core/relations.js'; // V2 Sprint 8A: gifts (daily + weekly limit, birthday ×3)

const TIERS = [[0, '陌生'], [10, '熟識'], [30, '朋友'], [60, '摯友']];
const tier = id => TIERS.reduce((t, [n], i) => ((st.aff[id] || 0) >= n ? i : t), 0);
const WHO = { lia: '莉亞', ellis: '艾莉絲', ren: '雷恩', nora: '諾拉', wan1: '米娜', wan2: '老周', yan: '小岩', qi: '琪琪' };

const LINES = {
  yan: [
    ['我是小岩，拓印員。前哨站一建好，我就被派來了。野外有些刻著字的石碑，我一直想知道上面寫什麼。', '那是繪石族留下的界碑。上面是程式，不是普通的字。'],
    ['你看得懂 console.log 那一行嗎？我每次看到都覺得，那是他們在說「結果在這裡」。', '解讀不用急。答錯也沒關係，石碑不會跑掉。'],
    ['你讀過幾塊以後，我開始懂他們為什麼這樣刻了。', '他們不是在炫耀，是怕被忘記。'],
    ['如果有一天，換你刻一塊給後來的人，你會寫什麼？', '我會寫：照順序讀，一步一步來。'],
  ],
  qi: [
    ['我是琪琪，木匠。小村的房子，一半是我蓋的，一半是我想蓋的。', '木料我會備一點在這裡，需要就拿。'],
    ['蓋房子和寫程式很像：先量好，再動手，錯了就拆掉重來。', '拆掉重來不丟臉，硬撐才丟臉。'],
    ['你的營地越來越像樣了。人一多，就熱鬧了。', '要是哪天有新建築的點子，來跟我說。'],
    ['這個村子是你一塊一塊蓋起來的。', '我會一直留在這裡，幫你看著。'],
  ],
  lia: [
    ['歡迎來到開拓營地。我是莉亞，管公告牌的。這裡的事，大多從這塊板子開始。', '主線、委託和正式的作業 Boss 都在這裡看。想怎麼排順序都可以。'],
    ['今天的委託我先貼出來了，有空就看看。', '不想做題的日子也沒關係，採集和釣魚一樣能把營地養起來。'],
    ['你開始像個真正的開拓者了。', '營地變熱鬧了。多半是因為你。'],
    ['有你在，我才放心把公告牌貼滿。', '說到底，開拓權是大家一點一點掙來的。'],
  ],
  ellis: [
    ['啊，你來了。我是艾莉絲，這裡是我的研究所……雖然現在只有兩個書架。', '概念搞不清楚的時候，來這裡看看筆記。不是為了考試，是為了看懂。'],
    ['錯題不是失敗，是地圖上做記號的地方。', '想問什麼都可以。我喜歡循序漸進：先懂一點，再多懂一點。'],
    ['你比上次又清楚了。這種感覺很棒對吧？', '要不要把這週學到的整理成一段話？寫給自己看就好。'],
    ['如果有一天研究所變成圖書館，第一本書的作者會是你。', '你教別人的時候，自己會學到最多。'],
  ],
  ren: [
    ['我是雷恩，管這間臨時工坊。東西壞了、工具缺了、程式跑不動，都歸我。', '先說一句：卡住很正常。程式員一半的工作就是卡住。'],
    ['拿起工具再動手。你的斧頭、鎬子、釣竿，缺哪個告訴我。', '除錯的訣竅？一次只改一個地方。'],
    ['你的手法越來越像樣了。', '來，錯題特訓。不是罰你，是把鬆掉的螺絲一個一個鎖緊。'],
    ['以後這裡會是間真正的工坊。到那時，別忘了老朋友。', '我想了想，你寫的東西，我願意放在櫃台給客人看。'],
  ],
  nora: [
    ['我是諾拉，畫地圖的。你看這條河、這片森林，它們都能變成資料。', '地圖不是風景的複製，是被整理過的故事。'],
    ['地圖上最小的單位是點，連起來是線，圍起來是面。這就是 Point、LineString、Polygon。', '經緯度的順序，記住：GeoJSON 是 [經度, 緯度]，先 x 後 y。'],
    ['比例尺、圖例、座標系統，缺一個，地圖就會說謊。', '我在研究「森林製圖」。等你學到 Map API，一起做一張。'],
    ['你已經是營地的製圖助手了。', '每個地方都有名字，名字背後都有故事。'],
  ],
};

// V2 Phase 1 (DECISIONS D1, D2, D7): first-meeting scenes and the camp's expedition members. Draft dialogue, for human review.
const SCENE = {
  lia: [
    '你就是新來的人？歡迎來到開拓營地。我是莉亞，管公告牌和開拓許可。',
    '公告牌上這張地圖，就是我們目前知道的全部。河的那一邊，還是一片空白。',
    '森林裡有些刻了字的石碑，比這座營地老得多。誰刻的、為什麼留下，到現在還沒人說得清楚。',
    '對了，艾莉絲兩天前說要去西北邊的花野，看一塊刻字的石碑，到現在還沒回來。她一看到舊東西就忘了時間……你安頓好之後，順路去找她。',
    '先在工作台做個背包吧，雷恩把圖紙留在那裡了。在這裡，什麼都得自己動手。',
  ],
  ellisStone: [
    '……啊！嚇我一跳。你是新來的吧？莉亞叫你來找我的？',
    '你看這塊石碑：上面是一張花圃的格子圖，有幾格只剩下問號。刻它的人很仔細，連向陽的方向都標了。',
    '營地的地圖到河邊就斷了，可是這些石碑……很久以前，就有人把這片地量過了。我想知道他們量到哪裡，又為什麼停下來。',
    '石碑底下常壓著舊地契的殘頁。找到了就拿給莉亞登記，她會查是不是真的。',
    '我平常在營地西北邊的研究所整理紀錄。之後要看筆記、問問題，都到那裡找我。',
  ],
  ellisLate: [
    '你就是新來的人吧？抱歉，我在花野抄石碑，抄到忘了回營地。',
    '這裡是我的研究所……雖然現在只有兩個書架。花野那塊石碑上畫著一張花圃的格子圖，你有空也去看看。',
    '石碑底下常壓著舊地契的殘頁。找到了就拿給莉亞登記。',
  ],
};
// one line about today's weather now and then (GDD/SRS v1.0 §7.2: dialogue reacts to the weather)
const WEATHER_LINES = {
  lia: { rain: '下雨天公告牌的紙會濕，我都先收進來。委託不急，雨停再說。', fog: '起霧了。今天別走太遠，霧裡的路看起來都一樣。' },
  ellis: { rain: '雨天最適合整理紀錄。花野的石碑，下過雨字會比較清楚。', fog: '霧裡的森林很安靜。可惜看不清楚石碑上的字。' },
  ren: { rain: '雨天木料會吸水，鋸起來特別費力。先修工具吧。', fog: '霧這麼大，我連對岸都看不到。' },
  nora: { rain: '下雨的時候，河水會漲到哪裡，地圖上要記下來。', fog: '霧天畫不了遠景。我先把昨天量的數字整理好。' },
};

// travellers: someone new in a different place each day, with one small quiz a day for a gift
const TRAVEL = {
  wan1: { title: '旅行學徒', packs: ['html-css-1', 'css-1'], lines: ['我在學當旅行家，順便學網頁。每個地方的樣子都不一樣，就像每個 class 的樣式不一樣。', '你有沒有發現，同一朵花在不同地方顏色會不同？這就是選擇器的優先權。', '路上撿到的好東西，我都會留一份給願意回答問題的人。'],
    gifts: [['berry', 3], ['herb', 2], ['flower', 3], ['mushroom', 2], ['fruit', 2]] },
  wan2: { title: '巡山人', packs: ['javascript-1', 'jquery-1'], lines: ['山上的路要一步一步走，程式也是。先把變數看懂，剩下的就不難。', '我巡過很多地方。今天輪到這一帶。', '想拿點山貨？答對一題我就給你。'],
    gifts: [['ore', 2], ['stone', 4], ['wood', 3], ['branch', 5], ['egg', 1]] },
};
const COMM = [
  { id: 'wood', text: '木柴補給', need: { wood: 5 }, coin: 20 }, { id: 'flower', text: '野花裝飾', need: { flower: 3 }, coin: 15, frag: 1 },
  { id: 'stone', text: '石材補貨', need: { stone: 4 }, coin: 16 }, { id: 'berry', text: '漿果點心', need: { berry: 3 }, coin: 18 },
  { id: 'fish', text: '今日鮮魚（任何一條魚）', need: { _fish: 1 }, coin: 25 }, { id: 'herb', text: '香草藥包', need: { herb: 2 }, coin: 20, frag: 1 },
  { id: 'mush', text: '蘑菇湯', need: { mushroom: 2 }, coin: 24 }, { id: 'wool', text: '紡線羊毛', need: { wool: 2 }, coin: 20 },
  { id: 'kill', text: '討伐委託（打倒 2 隻知識怪物）', need: { _kill: 2 }, coin: 45, frag: 2 },
];
const FISH = ['bass', 'bluegill', 'guppy', 'snail', 'moss', 'tench', 'axolotl', 'clown', 'flounder', 'octo', 'eel', 'shell', 'dollar', 'star'];
const todays = () => { const d = clock.day, r = i => (d * 7 + i * 13) % COMM.length; const s = new Set(); for (let i = 0; s.size < 3 + extraCommission(); i++) s.add(r(i + (i > 8 ? i : 0))); return [...s].map(i => COMM[i]); };
const have = (k) => (k === '_kill' ? killsToday() : k === '_fish' ? FISH.reduce((n, f) => n + inv.count(f), 0) : inv.count(k));
const take = need => { for (const [k, n] of Object.entries(need)) { if (k === '_kill') continue; if (k === '_fish') { let left = n; for (const f of FISH) { const t = Math.min(left, inv.count(f)); if (t) { inv.remove({ [f]: t }); left -= t; } } } else inv.remove({ [k]: n }); } };

const NOTES = [
  ['HTML 文件骨架', 'DOCTYPE 宣告類型；html 包住全部；head 放網頁資訊（title、meta）；body 放看得到的內容。'],
  ['標題與段落', 'h1–h6 表示層級，p 是段落。標題用來表示結構，不是用來調字大小。'],
  ['圖片與連結', 'img 需要 src 與 alt（替代文字）。a 的 href 可以是網址，也可以是 #id（跳到頁面內某處）。'],
  ['清單與表格', 'ul／ol 裡放 li；table 用 tr 一列、th 表頭、td 儲存格。'],
  ['CSS 三種寫法', 'inline（style 屬性）、internal（style 標籤）、external（link 引入 .css）。優先權大致是 inline > #id > .class > 標籤。'],
  ['選擇器', '標籤、.class、#id；空白是後代，> 是子代；逗號是「或」。'],
  ['盒模型', '內容 + padding + border + margin。box-sizing: border-box 讓寬度包含 padding 與 border。'],
  ['RWD', 'viewport meta、圖片 max-width:100%、用 @media 在不同寬度改版面。'],
  ['變數與型別', 'let 可變、const 不可重新指定。字串、數字、布林、陣列、物件是最常見的值。'],
  ['函式', '參數進去、return 出來。函式也是值，可以放進變數、傳給別的函式。'],
  ['事件與 DOM', '選到元素 → addEventListener → 在處理函式裡改 textContent 或 classList。'],
  ['jQuery', '$(選擇器) 選取，.on() 綁事件，.css()、.addClass() 改樣式，可以串接。'],
];
const LIB = [['圖磚服務網址（課堂 url.txt）', '內政部國土測繪中心 WMTS：http://maps.nlsc.gov.tw/S_Maps/wmts（QGIS 的「加入 WMS/WMTS 圖層」用）。', 'http://maps.nlsc.gov.tw/S_Maps/wmts'], ['臺北市歷史圖資 WMTS', '都發局歷史圖資展示系統，課堂 url.txt 的第二個 WMTS 來源。', 'https://www.historygis.udd.gov.taipei/WMTS/'], ['openrouteservice', '等時圈（isochrones）分析，課堂 url.txt 第 3 項。', 'https://maps.openrouteservice.org/'], ['geojson.io', '在網頁上畫點線面、直接看 GeoJSON。', 'https://geojson.io/'], ['Overpass turbo', '查詢 OpenStreetMap 資料的網頁工具。', 'https://overpass-turbo.eu/'], ['MDN Web Docs', 'HTML、CSS、JavaScript 的查詢首選。', 'https://developer.mozilla.org/'], ['jQuery API', '每個方法都有範例。', 'https://api.jquery.com/'], ['GIS: A Computing Perspective (3e)', 'Duckham、Sun、Worboys。GIS 資料模型、資料庫、拓樸與空間演算法。', 'https://github.com/mduckham/gisacp3e']];

export function initPeople(root) {
  const m = modal(root);
  const met = id => { if (!st.met[id]) { st.met[id] = true; save(); return true; } return false; };
  const talkOnce = id => { if (st.talk[id] === clock.day) return false; st.talk[id] = clock.day; st.aff[id] = (st.aff[id] || 0) + (isBirthday(id) ? REL.BDAY_TALK : 2); save(); if (isBirthday(id)) emit('toast', { text: `今天是${WHO[id]}的生日，好感加倍！` }); return true; };
  const line = id => { const w = WEATHER_LINES[id]?.[weather.type]; if (w && Math.random() < 0.4) return w; const l = LINES[id][tier(id)]; return l[Math.floor(Math.random() * l.length)]; }; // V2 Phase 1: weather lines
  // V2 Sprint 3: at most four main tabs per person; the rest sit in a 「更多」 menu (every view still reachable, same functions)
  const MAIN = { lia: ['main', 'quest', 'build', 'comm'], ellis: ['main', 'journal', 'notes', 'wrong'] };
  const head = (id, tabs, cur) => {
    const keep = MAIN[id] || tabs.slice(0, 4).map(t => t[0]), main = tabs.filter(t => keep.includes(t[0]) || t[0] === cur), more = tabs.filter(t => !main.includes(t));
    return `<div class="tabs">${main.map(([k, l]) => `<button class="tab${cur === k ? ' on' : ''}" data-go="${k}">${l}</button>`).join('')}${more.length ? `<details class="moretabs"><summary class="tab">更多 ▾</summary><div class="morelist">${more.map(([k, l]) => `<button class="ghost" data-go="${k}">${l}</button>`).join('')}</div></details>` : ''}</div><p class="sub">${WHO[id]}　好感：${TIERS[tier(id)][1]}（${num(st.aff[id])}）</p>`;
  };
  const wire = scr => { root.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => scr[b.dataset.go](); }); const c = root.querySelector('.close'); if (c) c.onclick = m.close; };
  const frame = (id, tabs, cur, body, say, scr) => { m.open(`<div class="card wide">${head(id, tabs, cur)}${say ? `<p class="say">${esc(say)}</p>` : ''}${body}<button class="close">離開（Esc）</button></div>`); wire(scr); };

  const sceneHtml = lines => sceneSteps(lines); // DEMO 2026-12-14: one sentence at a time (was every line in one block)
  const deedTip = () => (OP.deedsWaiting().length ? `　你帶了舊地契回來？「地契」那頁給我看看。` : '');
  // ---- 莉亞 -------------------------------------------------------------------------
  // FC-FINAL-010: one optional sentence about the well, so the map analysis → plan → build path can be found in-game
  const wellTip = who => { let w; try { w = wellNext().state; } catch (e) { return ''; }
    if (who === 'nora' && sv.count() === 0) { let r = null; try { r = surveyNow(); } catch (e) { r = null; }
      if (r?.next) return `　還有，${r.next.name}的測量點現在走得到（在你的${r.next.dir}方，步行約 ${r.next.walk} 格）。還沒畫進地圖的地方，要有人實地去看過才算數——「地圖碎片」或「地圖桌」可以看在哪裡。`;
      if (r && !wellNext().state.startsWith('built')) { const soon = soonest(r.list); if (soon) return `　野外的測量點現在都還走不到。最快能去的是${soon.name}：${needText(soon)}。「地圖碎片」那頁寫了每一區的狀態。`; } }
    if (who === 'nora') return w === 'none' ? '　對了，營地想挖一口井。挖在哪裡不能用猜的：要靠水、又不能貼著岸、離營火要近——地圖桌旁的「水井選址」，我們一起用地圖算。' : w === 'planned' ? '　井位已經記在計畫裡了，但還沒蓋。要蓋，去找莉亞的「營地計畫」。' : w === 'built' ? '　井蓋好了。想知道當初為什麼選那裡，點「向諾拉請教」問我。' : '';
    return w === 'planned' ? '　諾拉說井位選好了？材料備齊的話，到「營地計畫」就能在那裡開工。' : ''; };
  const LT_ALL = [['main', '對話'], ['week', '本週公告'], ['quest', '主線'], ['comm', '今日委託'], ['boss', '正式作業'], ['build', '建設'], ['permit', '許可證'], ['camp', '營地發展'], ['projects', '營地計畫'], ['remodel', '營地改造'], ['world', '改變世界'], ['deed', '地契']];
  // V2 Phase 1: the formal assignments appear once 艾莉絲 (whose research records they are) has been met, or for any save that has
  // already done some learning; the deed register appears with the first deed found (D3)
  const LT = () => LT_ALL.filter(([k]) => (k !== 'boss' || st.met.ellis || doneAll() > 0) && (k !== 'deed' || OP.deedsFound().length > 0));
  const lia = {
    main(say) {
      const first = met('lia'); const got = talkOnce('lia');
      const sm = weekSummary(), dl = sm?.hw?.deadline && !sm.r.claimed.hw ? new Date(sm.hw.deadline).getTime() - Date.now() : 0;
      const due = dl > 0 && dl < 7 * 864e5 ? `　對了，「${sm.hw.title}」${leftText(sm.hw.deadline)}，「本週公告」有整理好。` : '';
      if (first && !say) return frame('lia', LT(), 'main', sceneHtml(SCENE.lia), '', lia); // V2 Phase 1: arrival scene (D1)
      frame('lia', LT(), 'main', '', say || (first ? LINES.lia[0][0] : line('lia')) + (got ? '（好感 +2）' : '') + due + wellTip('lia') + deedTip(), lia);
    },
    week() {
      const sm = weekSummary(), li = a => (a || []).map(x => `<li>${esc(x)}</li>`).join('');
      if (!sm) return frame('lia', LT(), 'week', '<p>公告板上還沒有新的一週。把講義交給 Claude 就會貼上來。</p>', '', lia);
      const { w, hw } = sm, b = w.board || {}, d = hw?.deadline ? new Date(hw.deadline) : null, pad = n => String(n).padStart(2, '0');
      const when = d ? `${d.getMonth() + 1}/${d.getDate()}（${sch.DOW[d.getDay() || 7]}）${pad(d.getHours())}:${pad(d.getMinutes())}` : '';
      const due = sch.slots().filter(x => sch.status(x) === 'due');
      frame('lia', LT(), 'week', `<h3>${esc(b.headline || w.title)}</h3>
        ${hw ? `<div class="say"><b>${esc(hw.title)}</b>　<span class="warn">${esc(leftText(hw.deadline))}</span><br><small>截止 ${esc(when)}　步驟 ${num(sm.hdone)}／${num(hw.steps.length)}</small>
          ${b.needs ? `<p><b>作業要求</b></p><ul>${li(b.needs)}</ul>` : ''}${b.deliver ? `<p><b>要繳交</b></p><ul>${li(b.deliver)}</ul>` : ''}
          <div class="row"><button data-wk="hw">到作業步驟</button></div></div>` : ''}
        ${b.order ? `<p><b>建議順序</b></p><ol>${li(b.order)}</ol>` : ''}
        <ul class="qs"><li class="rec"><div><b>本週練習</b><br><small>${num(sm.practice.n)}／${num(sm.practice.total)} 題</small></div><button data-wk="practice"${sm.practice.total ? '' : ' disabled'}>開始</button></li>
          <li class="rec"><div><b>課堂小考</b><br><small>${sm.r.quiz ? `第一次成績：獨立 ${num(sm.r.quiz.first?.indep)}／${num(sm.r.quiz.first?.total)}` : `${num(sm.quizN)} 題概念釐清`}</small></div><button data-wk="quiz"${sm.quizN ? '' : ' disabled'}>${sm.r.quiz ? '再練一次' : '開始'}</button></li></ul>
        ${due.length ? `<p class="warn">要回報：${due.map(x => esc(x.name)).join('、')}（K 打開週計畫的「回報」）</p>` : ''}`,
        '本週的事都貼在這裡了。照自己的節奏來，沒做完也不會有任何損失。', lia);
      root.querySelectorAll('[data-wk]').forEach(b => {
        b.onclick = () => {
          const k = b.dataset.wk; m.close();
          if (k === 'hw') window.dispatchEvent(new CustomEvent('camp:openweek', { detail: { tab: 'hw' } }));
          else emit(k === 'practice' ? 'weekpractice' : 'weekquiz', { week: w.week });
        };
      });
    },
    quest() {
      const cur = current();
      frame('lia', LT(), 'quest', `<ul class="steps">${STAGES.map(s => `<li class="${s.done() ? 'ok' : s === cur ? 'now' : ''}">${s.done() ? '✔' : s === cur ? '▶' : '○'} ${esc(s.title)}${s === cur ? `<br><small>${esc(s.hint())}</small>` : ''}</li>`).join('')}</ul>`, '主線只是建議的順序。想先去釣魚、種花、把營地弄漂亮，都可以。', lia);
    },
    comm() {
      const list = todays(), doneToday = st.comm[clock.day] || {};
      const rows = list.map(c => {
        const ok = Object.entries(c.need).every(([k, n]) => have(k) >= n), d = doneToday[c.id];
        const cost = Object.entries(c.need).map(([k, n]) => `${k === '_fish' ? '魚' : k === '_kill' ? '怪物' : ITEMS[k]} ${Math.min(have(k), n)}/${n}`).join('、');
        return `<li class="rec"><div><b>${esc(c.text)}</b><br><small>${cost}　→　${Math.round(c.coin * guildCommission())} 銅幣${c.frag ? `、靈感碎片 ${c.frag}` : ''}</small></div><button data-c="${c.id}" ${d || !ok ? 'disabled' : ''}>${d ? '已完成' : '交付'}</button></li>`;
      }).join('');
      frame('lia', LT(), 'comm', `<ul class="qs">${rows}</ul>`, '每天三張委託，隔天換新的。沒做完不會有任何影響。', lia);
      root.querySelectorAll('[data-c]').forEach(b => {
        b.onclick = () => {
          const c = COMM.find(x => x.id === b.dataset.c); take(c.need); inv.add('coin', Math.round(c.coin * guildCommission())); if (c.frag) inv.add('fragment', c.frag);
          (st.comm[clock.day] ||= {})[c.id] = true; st.aff.lia = (st.aff.lia || 0) + 1; save(); lia.comm();
        };
      });
    },
    boss() {
      const rows = BOSS_IDS.map(b => `<li class="rec"><div><b>${b}　${esc(bossTitle(b))}</b><br><small>${st.reports[b] ? '已回報' : bossOpen(b) ? '可以開始' : bossWhy(b)}　迷你版：${esc(bossLabel(b))}${st.reports[b + 'v'] ? '（已完成）' : ''}</small></div><button data-bo="${b}" ${bossOpen(b) ? '' : 'disabled'}>查看</button></li>`).join('');
      frame('lia', LT(), 'boss', `<ul class="qs">${rows}</ul>`, '正式作業貼在這塊板子上。各地的洞穴有同一種技能的迷你版，先去練手也可以。進度回報在艾莉絲的研究所。', lia);
      root.querySelectorAll('[data-bo]').forEach(b => { b.onclick = () => { m.close(); emit('boss-open', { id: b.dataset.bo }); }; });
    },
    build(focus) {
      frame('lia', LT(), 'build', buildPanel(focus), '想把營地蓋起來，從這裡開始。沒有時間限制。', lia);
      wireBuild(root, id => lia.build(id));
    },
    permit() {
      frame('lia', LT(), 'permit', permitPanel(), '有些好資源要先證明你懂得夠多。通過綜合試煉就能拿到許可。', lia);
      wirePermit(root, () => lia.permit());
    },
    camp() {
      const k = num(sl.stage(), 1), nx = sl.nextNeeds(), mem = sl.members();
      const need = nx ? `<p><b>升級為「${sl.NAMES[k + 1]}」需要：</b></p><ul class="steps">${nx.map(([t, ok]) => `<li class="${ok ? 'ok' : ''}">${ok ? '✔' : '○'} ${esc(t)}</li>`).join('')}</ul><p class="sub">獎勵：${Object.entries(sl.REWARD[k + 1]).map(([a, n]) => `${ITEMS[a]} ×${n}`).join('、')}，還有一位新隊員搬來。</p>` : '<p class="ok">已經是小村了。</p>';
      frame('lia', LT(), 'camp', `<p>現在是：<b>${sl.NAMES[k]}</b>　隊員：莉亞、艾莉絲、雷恩、諾拉${mem.map(x => '、' + x.name).join('')}（共 ${4 + mem.length} 人）</p>${need}<p class="sub">人口是蓋房子和探索換來的，不用靠聊天刷好感。每升一階，營地外觀會明顯改變。</p>${chapterHtml()}`, '營地要一階一階長大。', lia);
      root.querySelector('.ch-go')?.addEventListener('click', () => { const r = CH.finish(); if (!r.ok) { emit('toast', { text: r.why }); return; } emit('toast', { text: `第一章完成！${Object.entries(CH.REWARD).map(([a, n]) => `${ITEMS[a]} ×${n}`).join('、')}` }); lia.camp(); chapterScene(r.lines); });
      root.querySelector('.ch-re')?.addEventListener('click', () => chapterScene(CH.scene()));
    },
    remodel() { m.close(); emit('openremodel', {}); },
    deed() { // V2 Phase 1 (D3): old land deeds found at the 繪石族 landmarks are verified and registered here
      const rows = OP.deedsFound().map(d => `<li class="rec"><div><b>${esc(d.name)}</b><br><small>地契上寫的用途：${esc(d.use)}</small></div>${OP.deedRegistered(d.id) ? '<span class="ok">✔ 已登記</span>' : `<button data-deed="${d.id}">請莉亞登記</button>`}</li>`).join('');
      frame('lia', LT(), 'deed', `<ul class="qs">${rows}</ul><p class="sub">各區繪石族的石碑底下，都可能壓著一張舊地契。</p>`, OP.deedsWaiting().length ? '舊地契？給我看看……我得先跟營地的紀錄對一對。' : '登記好的地契我都收在這裡。等營地發展起來，這些地就能照地契上寫的用途開發。', lia);
      root.querySelectorAll('[data-deed]').forEach(b => { b.onclick = () => { if (OP.registerDeed(b.dataset.deed)) { emit('toast', { text: `莉亞登記了「${OP.deedOf(b.dataset.deed).name}」。` }); lia.deed(); } }; });
    },
    projects() { frame('lia', LT(), 'projects', projectsHtml(), '營地一起蓋的大工程。素材太多的時候，就是它們派上用場的時候。' + (wellNext().state === 'none' ? '水井要先到諾拉那裡用地圖選好位置，再回來開工。' : ''), lia); wireProjects(root, () => lia.projects()); },
    world() {
      frame('lia', LT(), 'world', '<div class="we"></div>', '用程式改變這個世界。放上你自己的圖，也可以做載具。', lia);
      worldEditor(root.querySelector('.we'));
    },
  };

  // ---- 艾莉絲：研究所 ---------------------------------------------------------------
  const ET = [['main', '對話'], ['notes', '概念筆記'], ['journal', '學習日誌'], ['wrong', '錯題本'], ['fish', '魚圖鑑'], ['report', '進度回報'], ['lib', '藏書'], ['works', '我的作品']];
  const ellis = {
    main(say) {
      const away = OP.ellisAway(); const first = met('ellis'); const got = talkOnce('ellis');
      if (first && !say) { const sc = away ? SCENE.ellisStone : SCENE.ellisLate; return frame('ellis', ET, 'main', sceneHtml(sc), '', ellis); } // V2 Phase 1 (D2)
      frame('ellis', ET, 'main', '', say || line('ellis') + (got ? '（好感 +2）' : ''), ellis);
    },
    works() { m.close(); window.dispatchEvent(new CustomEvent('camp:openworks')); },
    notes(i = 0) {
      const body = `<div class="chips">${NOTES.map(([t], k) => `<button class="chip${k === i ? ' on' : ''}" data-n="${k}">${esc(t)}</button>`).join('')}</div><div class="say"><b>${esc(NOTES[i][0])}</b><br>${esc(NOTES[i][1])}</div>`;
      frame('ellis', ET, 'notes', body, '慢慢看，看不懂的地方跳過也沒關係。', ellis);
      root.querySelectorAll('[data-n]').forEach(b => { b.onclick = () => ellis.notes(+b.dataset.n); });
    },
    journal() {
      const L = window.__learn, done = L?.ready ? L.state().done : {};
      const bar = (title, n, tot, extra = '') => `<div class="rec"><div><b>${esc(title)}</b><br><small>${num(n)}／${num(tot)} 題${extra}</small></div><div class="bar"><i style="width:${num(tot) ? pct(100 * num(n) / num(tot)) : 0}%"></i></div></div>`;
      const P = L?.ready ? L.progress() : { weeks: [], units: [], wrong: 0, due: 0 };
      const sec = (h, rows) => rows ? `<h4 style="margin:10px 0 4px">${h}</h4>${rows}` : '';
      const packs = (L?.packs || []).filter(p => !p.week).map(p => { const ids = p.questions.map(q => q.id); return bar(p.title, ids.filter(id => done[id]).length, ids.length); }).join('');
      const body = `<p class="sub">待複習：錯題 ${num(P.wrong)} 題，今日複習 ${num(P.due)} 題。想練哪一類，可以到「📚 題組」選。</p>`
        + sec('每週練習', P.weeks.map(x => bar(x.title, x.done, x.total, `　獨立完成 ${num(x.indep)}`)).join(''))
        + sec('每個單元', P.units.map(x => bar(x.title, x.done, x.total, `　獨立完成 ${num(x.indep)}`)).join(''))
        + sec('題庫', packs);
      frame('ellis', ET, 'journal', body + `<p class="sub">這份日誌只存在你的瀏覽器裡。</p>`, '看看你走過的路。', ellis);
    },
    wrong() { frame('ellis', ET, 'wrong', '<div class="nb"></div>', '把錯的地方標起來，之後就是路標了。', ellis); notebook(root.querySelector('.nb'), 'wrong'); },
    fish() {
      const dex = dexOf();
      const body = Object.entries(WATERS).map(([r, w]) => `<div class="rec"><div><b>${esc(w.name)}</b><br>${w.fish.map(([f]) => { const n = num(dex[`${r}:${f}`]); return n ? `<span title="${esc(ITEMS[f])}　釣到 ${n} 次">${ico(f, 28)}</span>` : '<span title="還沒釣到" style="display:inline-block;width:28px;text-align:center;opacity:.5">？</span>'; }).join(' ')}</div></div>`).join('');
      frame('ellis', ET, 'fish', `<ul class="qs">${body}</ul><p class="sub">今天免挑戰的魚還剩 ${num(freeLeft())}／${num(freeMax())} 條。用完之後每一條都要答對一題才拉得上來；難釣的魚（金鯉、黑鰻、章魚、紅海星、六角恐龍）一開始就要答題。</p>`, '每個水域住的魚都不一樣。把格子填滿看看。', ellis);
    },
    report() {
      const rows = BOSS_IDS.map(b => `<li class="rec"><div><b>${b}　${esc(bossLabel(b))}</b><br><small>${st.reports[b] ? `已回報（第 ${num(st.reports[b].day)} 天）` : bossOpen(b) ? '可以回報' : '洞口還沒開放'}</small></div><button data-b="${b}" ${bossOpen(b) ? '' : 'disabled'}>${st.reports[b] ? '修改' : '回報'}</button></li>`).join('');
      if (!sch.isSetup()) { frame('ellis', ET, 'report', '<div class="setup"></div>', '第一次來這裡，先告訴我你需要回報什麼。不想設定也行。', ellis); return reportSetup(root.querySelector('.setup'), () => ellis.report()); }
      const mine = sch.slots().map(s => `<li class="rec"><div><b>${esc(s.name)}</b> ${sch.status(s) === 'done' ? '<span class="ok">本週已填</span>' : sch.status(s) === 'due' ? '<span class="warn">時間到了</span>' : ''}<br><small>${esc(sch.DOW[num(s.dow)] || '')} ${pad2(num(sch.slotTime(s).h))}:${pad2(num(sch.slotTime(s).m))}</small></div></li>`).join('') || '<li class="sub">你選擇不設定回報項目，所以沒有提醒。</li>';
      frame('ellis', ET, 'report', `<h4>我的回報項目</h4><ul class="qs">${mine}</ul><div class="row"><button class="goweek">到週計畫填寫</button><button class="redo">編輯回報項目</button></div><h4>作業 Boss 回報</h4><ul class="qs">${rows}</ul>`, '把你在外面完成的作業記在這裡，順便寫下 AI 用在哪裡。這是給你自己的紀錄。', ellis);
      root.querySelector('.goweek').onclick = () => { m.close(); emit('openweek', { tab: 'rep' }); };
      root.querySelector('.redo').onclick = () => { frame('ellis', ET, 'report', '<div class="setup"></div>', '想改什麼都可以。', ellis); reportSetup(root.querySelector('.setup'), () => ellis.report()); };
      root.querySelectorAll('[data-b]').forEach(b => { b.onclick = () => { m.close(); emit('boss-report', { id: b.dataset.b }); }; });
    },
    lib() { frame('ellis', ET, 'lib', `<ul class="qs">${LIB.map(([t, d, u]) => `<li class="rec"><div><b>${esc(t)}</b><br><small>${esc(d)}</small></div><a href="${esc(u)}" target="_blank" rel="noopener noreferrer">開啟</a></li>`).join('')}</ul>`, '外面的世界有很多好書。我只整理了幾本，之後再補。', ellis); },
  };

  // ---- 雷恩 ---------------------------------------------------------------------------
  const RT = [['main', '對話'], ['shop', '工坊']];
  const ren = {
    main(say) { const first = met('ren'); const got = talkOnce('ren'); frame('ren', RT, 'main', '', say || (first ? LINES.ren[0][0] : line('ren')) + (got ? '（好感 +2）' : ''), ren); },
    shop() {
      frame('ren', RT, 'shop', `<div class="opts"><button data-a="bench">打開工作台（挑戰、製作工具）</button><button data-a="drill">錯題特訓（只做你之前錯的題）</button></div>`, '工具壞了就來。想把鬆掉的觀念鎖緊，就做特訓。', ren);
      root.querySelector('[data-a=bench]').onclick = () => { m.close(); emit('interact', { id: 'workbench' }); };
      root.querySelector('[data-a=drill]').onclick = () => { m.close(); emit('wrongdrill', {}); };
    },
  };
  // ---- 諾拉 ---------------------------------------------------------------------------
  const NT = [['main', '對話'], ['map', '地圖碎片'], ['table', '地圖桌'], ['well', '水井選址'], ['pier', '湖心棧橋'], ['chat', '向諾拉請教']];
  const dirOf = (x, y) => { const sp = window.game?.scene.getScene('camp')?.map.spawn || [0, 0], a = Math.atan2(y - sp[1], x - sp[0]) * 180 / Math.PI; return ['東', '東南', '南', '西南', '西', '西北', '北', '東北'][Math.round(((a + 360) % 360) / 45) % 8] + '方'; };
  const nora = {
    table() { m.close(); window.dispatchEvent(new CustomEvent('camp:openmaptable')); },
    well() { m.close(); window.dispatchEvent(new CustomEvent('camp:openwellsite')); }, // FC-FINAL-007 (ui/wellsite.js)
    pier() { m.close(); emit('lakeplan'); }, // FC-FINAL-016: the East Valley Lake crossing check (ui/lake.js)
    // FC-FINAL-008: free-text questions (ui/noraChat.js). No talkOnce here: asking questions gives no affinity or anything else.
    chat() { frame('nora', NT, 'chat', chatHtml(), '', nora); wireChat(root, { back: () => nora.main() }); },
    main(say) { const first = met('nora'); const got = talkOnce('nora'); frame('nora', NT, 'main', '', say || (first ? LINES.nora[0][0] : line('nora')) + wellTip('nora') + (got ? '（好感 +2）' : ''), nora); },
    map() {
      const rep = surveyNow(), byReg = Object.fromEntries((rep?.list || []).map(c => [c.reg, c])); // FC-FINAL-011: real status (route / region lock)
      const rows = Object.entries(sv.NAMES).map(([r, n]) => { const p = sv.posOf(r), ok = sv.has(r), c = byReg[r]; return `<li class="rec"><div><b>${ok ? '✔' : '○'} ${esc(n)}</b><br><small>${ok ? '已畫進地圖' : c ? esc(statusText(c)) : p ? `測量點在營地的${dirOf(p[0], p[1])}` : '測量點還沒標出來'}</small></div>${c?.status === 'open' ? `<button data-svt="${c.reg}">在地圖桌上看</button>` : ''}</li>`; }).join('');
      const got = num(sv.count());
      const ms = sv.MILESTONES.map(([n, , t]) => `<li>${got >= n ? '✔' : '○'} ${n} 塊：${esc(t.replace(/^諾拉：「|」$/g, ''))}</li>`).join('');
      frame('nora', NT, 'map', `<p>已收集 <b>${got}</b>／8 塊。到各區的測量點（漂浮的黑色石碑）按 E，答完 3 題就把那一區畫進地圖。進不去的區域要先拿到許可證。</p><ul class="qs">${rows}</ul><ul class="steps">${ms}</ul><p class="sub">收集 ${sv.NEED_A4} 塊以上，雪山冰洞（A4 森林製圖）才會開。</p>`, '地圖不是複製風景，是把你走過的地方整理成資料。', nora);
      root.querySelectorAll('[data-svt]').forEach(b => { b.onclick = () => { m.close(); window.dispatchEvent(new CustomEvent('camp:openmaptable', { detail: { target: +b.dataset.svt } })); }; });
    },
  };

  // ---- 隊員：小岩（前哨站）與琪琪（小村） ------------------------------------------------
  const YT = [['main', '對話'], ['stones', '界碑筆記']];
  const yan = {
    main(say) {
      const first = met('yan'), got = talkOnce('yan'), n = sg.count();
      const tip = n === 0 ? '　野外的石碑還一塊都沒讀，試試走到旁邊按 E。' : sg.all() ? '' : `　已讀 ${sg.baseCount()}／${sg.BASE_COUNT} 塊。`;
      frame('yan', YT, 'main', '', say || (first ? LINES.yan[0][0] : line('yan')) + (got ? '（好感 +2）' : '') + tip, yan);
    },
    stones() {
      frame('yan', YT, 'stones', notesHtml(), '讀過的我都幫你抄下來了。', yan);
      root.querySelectorAll('[data-st]').forEach(b => { b.onclick = () => { m.close(); emit('stonelore', { i: +b.dataset.st }); }; });
    },
  };
  const QT = [['main', '對話'], ['supply', '今日備料']];
  const qi = {
    main(say) { const first = met('qi'), got = talkOnce('qi'); frame('qi', QT, 'main', '', say || (first ? LINES.qi[0][0] : line('qi')) + (got ? '（好感 +2）' : ''), qi); },
    supply() {
      const done = st.talk.qiS === clock.day;
      frame('qi', QT, 'supply', `<div class="opts"><button data-a="get" ${done ? 'disabled' : ''}>${done ? '今天拿過了' : '拿今天的木料（木材 ×3、樹枝 ×3）'}</button></div>`, done ? '明天再來，我會再備。' : '每天備一點，不收錢。', qi);
      const b = root.querySelector('[data-a=get]'); if (b && !b.disabled) b.onclick = () => { inv.add('wood', 3); inv.add('branch', 3); st.talk.qiS = clock.day; save(); emit('toast', { text: '琪琪：木材 ×3、樹枝 ×3。' }); qi.supply(); };
    },
  };

  // ---- 旅人 -------------------------------------------------------------------------
  const trav = id => {
    const T = TRAVEL[id], tabs = [['main', '對話'], ['quiz', '小考一題']];
    const o = {
      tabs,
      main(say, where) {
        const first = met(id); const got = talkOnce(id); o.where = where || o.where;
        frame(id, tabs, 'main', '', say || `${T.title}。今天我在${o.where || '這附近'}一帶走動。${T.lines[Math.floor(Math.random() * T.lines.length)]}${got ? '（好感 +2）' : ''}`, o);
      },
      quiz() {
        const done = st.talk[id + 'q'] === clock.day, L = window.__learn;
        const pool = L?.ready ? L.packs.filter(p => T.packs.includes(p.id)).flatMap(p => p.questions).filter(q => q.format === 'choice' || q.format === 'short') : [];
        frame(id, tabs, 'quiz', `<div class="opts"><button data-a="go" ${done || !pool.length ? 'disabled' : ''}>${done ? '今天已經考過了' : '出一題給我'}</button></div>`, done ? '明天換個地方再來找我。' : '答對一題，我就送你一點今天路上的收穫。答錯、看提示都沒關係，可以一直試。', o);
        const go = root.querySelector('[data-a=go]');
        if (go && !go.disabled) go.onclick = () => {
          const undone = pool.filter(q => !L.state().done[q.id]), src = undone.length ? undone : pool;
          const q = src[Math.floor(Math.random() * src.length)];
          m.close(); emit('askq', { id: q.id, tag: `wan:${id}` });
        };
      },
    };
    on('askqwin', ({ tag }) => {
      if (tag !== `wan:${id}` || st.talk[id + 'q'] === clock.day) return;
      st.talk[id + 'q'] = clock.day; st.aff[id] = (st.aff[id] || 0) + (isBirthday(id) ? 9 : 3); save();
      const [k, n] = T.gifts[Math.floor(Math.random() * T.gifts.length)];
      inv.add(k, n); inv.add('coin', 20); const f = subsidy('traveller', 1); // V2 Sprint 6: ledger subsidy rule
      emit('toast', { text: `${WHO[id]}：答得好！${ITEMS[k]} ×${n}、銅幣 +20${f ? '、靈感碎片 +1' : ''}。` });
    });
    return o;
  };
  const wan1 = trav('wan1'), wan2 = trav('wan2');
  // V2 Sprint 8A: 送禮 for every camp resident and both travellers (阿禾 keeps her own tab in ui/npc.js, same limits)
  const NOGIFT = new Set(['coin', 'fragment', 'bag']);
  const giftTab = (id, tabs, scr) => {
    if (!tabs.some(t => t[0] === 'gift')) tabs.push(['gift', '送禮']);
    scr.gift = () => {
      const bd = isBirthday(id), c = REL.canGift(id, bd), P = REL.PREFS[id];
      const items = Object.keys(ITEMS).filter(k => !NOGIFT.has(k) && !k.startsWith('sapling') && inv.count(k) > 0);
      const rows = items.map(k => `<li class="rec"><div>${ico(k, 24)} <b>${esc(ITEMS[k])}</b> ×${num(inv.count(k))}</div><button data-g="${k}" ${c.ok ? '' : 'disabled'}>送出</button></li>`).join('');
      const hint = `${WHO[id]}最喜歡：${P.love.map(k => ITEMS[k]).join('、')}。也喜歡：${P.like.map(k => ITEMS[k]).join('、')}。`;
      frame(id, id === 'lia' ? LT() : tabs, 'gift', `<p class="sub">${esc(hint)}　一天 ${REL.GIFT_DAY} 次、一週 ${REL.GIFT_WEEK} 次（這週還可以送 ${c.left} 次）。${bd ? '今天是生日：禮物的心意 ×${REL.BDAY_MULT}，而且不算進這週的次數。' : ''}</p><ul class="qs">${rows || '<li class="rec">背包裡沒有可以送的東西。</li>'}</ul>`, c.ok ? '送我東西的話，我會記得的。' : c.why, scr);
      root.querySelectorAll('[data-g]').forEach(b => { b.onclick = () => {
        const k = b.dataset.g; if (!inv.count(k)) return; const r = REL.giveGift(id, k, isBirthday(id)); if (!r.ok) return scr.gift();
        inv.remove({ [k]: 1 }); scr.main(r.kind === 'love' ? `這個！我最喜歡了。（好感 +${r.gain}）` : r.kind === 'like' ? `謝謝，我很喜歡。（好感 +${r.gain}）` : `嗯，謝謝你。（好感 +${r.gain}）`);
      }; });
    };
  };
  giftTab('lia', LT_ALL, lia); giftTab('ellis', ET, ellis); giftTab('ren', RT, ren); giftTab('nora', NT, nora); giftTab('wan1', wan1.tabs, wan1); giftTab('wan2', wan2.tabs, wan2); giftTab('yan', YT, yan); giftTab('qi', QT, qi);
  on('norachat', () => nora.chat()); // FC-FINAL-010: 「問諾拉這個結果」 on the well map
  on('npc', ({ id, where }) => { ({ lia, ellis, ren, nora, wan1, wan2, yan, qi })[id]?.main(undefined, where); });
  on('buildpanel', ({ focus }) => lia.build(focus));
  on('interact', ({ id }) => { if (id === 'board') lia.main(); else if (id === 'institute') ellis.main(); else if (id.startsWith('plot:')) lia.build(id.slice(5)); });
  return { lia, ellis, ren, nora, wan1, wan2, yan, qi };
}

// ---- V2 Sprint 9: X08「一張新的地圖」— Chapter One ending (core/chapter.js) ------------------------------------------------
function chapterHtml() {
  const c = CH.conditions(), done = CH.isDone(), ok = c.every(([, v]) => v);
  const proj = CH.PROJ.map(p => `<li class="${p.done() ? 'ok' : ''}">${p.done() ? '✔' : p.status === 'planned' ? '·' : '○'} ${p.id} ${esc(p.region)}・${esc(p.name)} <span class="sub">${esc(CH.TYPES[p.type])}${p.status === 'planned' ? '（這一版還沒有）' : p.status === 'course' ? '（課程審核後開放）' : p.where && !p.done() ? `：${esc(p.where)}` : ''}</span></li>`).join('');
  return `<hr><p><b>第一章「留給下一個人的地圖」</b>${done ? '　<span class="ok">已完成</span>' : ''}</p>` +
    (done ? '<p><button class="ch-re">再看一次那張地圖</button></p>' : `<ul class="steps">${c.map(([t, v, n]) => `<li class="${v ? 'ok' : ''}">${v ? '✔' : '○'} ${esc(t)} <span class="sub">${esc(n)}</span></li>`).join('')}</ul>${ok ? '<p><button class="ch-go">請諾拉把地圖攤開</button></p>' : '<p class="sub">條件都達成後，諾拉、艾莉絲和小岩會在這裡把地圖攤開。不用全部居民、不用全部滿級。</p>'}`) +
    `<details><summary>區域專案 P01–P10（${CH.projDone().length}/10）</summary><ul class="steps">${proj}</ul></details>`;
}
function chapterScene(lines) {
  const box = document.querySelector('#people .card'); if (!box) return;
  const el = document.createElement('div'); el.className = 'ch-scene';
  el.innerHTML = `<hr>${sceneSteps(lines, { close: false, title: '一張新的地圖' })}`; // DEMO 2026-12-14: one sentence at a time
  box.querySelector('.ch-scene')?.remove(); box.appendChild(el); el.scrollIntoView({ block: 'nearest' });
}
