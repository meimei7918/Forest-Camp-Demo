// Boss caves. The game does not do the homework: it shows what the assignment asks for, gives layered hints (up to H4,
// never a whole project), runs a structure check on code you paste, and takes your progress report with an AI-use note.
import { on, emit } from '../core/events.js';
import * as inv from '../core/inventory.js';
import { isOpen } from '../core/world.js';
import { st, save, PACK, doneIn } from '../core/story.js';
import { clock } from '../core/clock.js';
import { esc, num, modal } from './common.js';
import { level } from './build.js';

const FILES = { A1: 'content/bosses/a1-personal-homepage.json', A2: 'content/bosses/a2-quiz-game.json' };
// first report pays out; `mats` are extra materials, `perk` is a lasting bonus (see core/perks.js)
const VREW = {
  A1: { coin: 70, fragment: 6, ore: 3, mats: { wood: 4, flower: 3 }, text: '洞穴寶箱：礦石 ×3、木材 ×4、野花 ×3。' },
  A2: { coin: 85, fragment: 6, ore: 3, mats: { wood: 4, stone: 4 }, text: '洞穴寶箱：礦石 ×3、木材 ×4、石頭 ×4。' },
  A3: { coin: 100, fragment: 8, ore: 4, mats: { wood: 5, herb: 3 }, text: '洞穴寶箱：礦石 ×4、木材 ×5、香草 ×3。' },
  A4: { coin: 110, fragment: 8, ore: 4, mats: { stone: 6, mushroom: 3 }, text: '洞穴寶箱：礦石 ×4、石頭 ×6、蘑菇 ×3。' },
};
const REWARD = {
  A1: { coin: 220, fragment: 14, ore: 5, mats: { wood: 12, stone: 6, flower: 6 }, text: '小屋取得改建資格；公告牌多了新委託。獎勵：木材 ×12、石頭 ×6、野花 ×6、礦石 ×5。', perk: '開拓徽章 I：每天免挑戰釣魚 +2 條。' },
  A2: { coin: 300, fragment: 18, ore: 7, mats: { wood: 16, stone: 10 }, text: '工坊啟用；雷恩的工作台多了練習題。獎勵：木材 ×16、石頭 ×10、礦石 ×7。', perk: '開拓徽章 II：火把一次做 3 支。' },
  A3: { coin: 380, fragment: 22, ore: 8, mats: { wood: 20, stone: 12, herb: 6 }, text: '公會公告板擴充。獎勵：木材 ×20、石頭 ×12、香草 ×6、礦石 ×8。', perk: '開拓徽章 III：每日委託多一張。' },
  A4: { coin: 480, fragment: 28, ore: 10, mats: { stone: 20, mushroom: 6, wool: 6 }, text: '製圖研究設施與地圖資訊。獎勵：石頭 ×20、蘑菇 ×6、羊毛 ×6、礦石 ×10。', perk: '開拓徽章 IV：每天免挑戰釣魚再 +2 條，手提燈照得更亮。' },
};
// where each cave stands: what must be true before the entrance is open
const GATE = {
  A1: { label: '花野洞穴', ok: () => !!st.met.ellis, why: '先到研究所認識艾莉絲。' },
  A2: { label: '東谷湖島洞穴', ok: () => isOpen('bridge'), why: '需要蓋好木橋。' },
  A3: { label: '暗影森林洞穴', ok: () => isOpen('bridge'), why: '需要蓋好木橋。' },
  A4: { label: '雪山冰洞', ok: () => isOpen('pass') && surveyCount() >= NEED_A4, get why() { return `需要清開北邊被落石堵住的橋，並替諾拉收集 ${NEED_A4} 塊地圖碎片（現在 ${surveyCount()} 塊）。`; } },
};
import { count as surveyCount, NEED_A4 } from '../core/survey.js';
const SKILLS = { A1: PACK.webpage, A2: PACK.js, A3: PACK.jq, A4: [] };

// hints per stage, H1–H4 (H4 is only a small partial sketch)
const HINTS = {
  A1: [
    { name: 'Stage 1：HTML 結構', h: ['先想頁面有哪幾個區塊（About、Experience、Projects、Contact），每區一個 section 加標題。', '用 nav 放頁內連結，href 寫 #id，對到各 section 的 id。', '圖片要有 alt；表格用 table、tr、th、td；清單用 ul 與 li。', '結構示意：<section id="about"><h2>About</h2>…</section>，導覽連結 <a href="#about">。內容要自己寫。'] },
    { name: 'Stage 2：CSS 與 RWD', h: ['三種 CSS：inline（style 屬性）、internal（style 標籤）、external（link 引入 .css 檔）。各用一處就算。', 'RWD 先在 head 加 meta viewport（width=device-width, initial-scale=1）。', '用 @media (max-width: 600px) 調整導覽與欄位排列；圖片設 max-width:100%。', '示意：@media (max-width:600px){ nav a{ display:block; } }。要依你的版面自己改。'] },
  ],
  A2: [
    { name: 'Stage 1：題庫資料', h: ['一題需要哪些欄位？題目、選項、答案。', '用一個陣列裝十個物件。', '每個物件的欄位名稱整份程式要一致。', '示意：const quiz = [ { q: "…", options: ["…","…"], answer: 0 }, … ]; 其餘題目自己出。'] },
    { name: 'Stage 2：判分與計分函式', h: ['把「這題答對了嗎」寫成一個函式。', '函式吃使用者選的選項，回傳 true 或 false。', '分數用一個變數；答對才加，且只在一個地方加。', '示意：function check(i){ if (i === quiz[cur].answer) score++; }'] },
    { name: 'Stage 3：拆出 js 檔', h: ['script 標籤用 src 指向 .js 檔。', '檔名與路徑大小寫要完全一致。', '開發者工具的 Console／Network 看有沒有 404。', '示意：<script src="quiz.js"></script> 放在 body 底部。'] },
    { name: 'Stage 4：CSS 與 RWD', h: ['外部 CSS 檔先把版面做好。', 'viewport meta 與 @media 一起用。', '用 375、768、1200 寬各看一次，確認沒有橫向捲動。', '示意：.card{ max-width:100%; } @media (max-width:600px){ … }'] },
    { name: 'Stage 5：報告', h: ['截圖要看得到網址。', '照順序說明：資料→函式→事件→畫面。', 'AI 使用要具體揭露：用在哪一段、你怎麼改、怎麼驗證。', '揭露示意：「AI 協助我理解 forEach；我自己改寫了第 12–20 行並用 3 組輸入測試。」'] },
  ],
  A3: [
    { name: 'Stage 1：選取與事件（候選）', h: ['先用 $(selector) 選到公告清單。', '事件用 .on("click", fn)。', 'this 在處理函式裡是被點到的那個元素。', '示意：$("#board").on("click", "li", function(){ $(this).toggleClass("done"); });'] },
    { name: 'Stage 2：新增、刪除與動畫（候選）', h: ['新增元素：.append() 或 .prepend()。', '刪除用 .remove()，淡出可用 .fadeOut()。', '動畫結束後再移除，要用 callback。', '示意：$(this).fadeOut(200, function(){ $(this).remove(); });'] },
  ],
  A4: [{ name: '（候選草案）Point／LineString／Polygon', h: ['先認識三種幾何：點、線、面。', 'GeoJSON 的座標順序是 [經度, 緯度]。', '先讓一個點顯示出來，再加其他。', '（地圖題組與老師的實際作業出現後再補。）'] }],
};
const VHINTS = {
  A1: [{ name: '名片的結構與樣式', h: ['先用紙畫出名片：標題、照片、興趣清單、連結各放哪裡。', 'h1 放姓名；p 寫一句介紹；ul 裡每個興趣一個 li。', 'img 一定要寫 alt；外部 CSS 用 link rel="stylesheet" href="檔名.css"。', '示意：@media (max-width:600px){ .card{ width:100%; } }。內容和配色自己決定。'] }],
  A2: [{ name: '三題小測驗', h: ['三題的資料放哪？想一下每題需要的欄位。', '一個陣列、每題一個物件；再寫一個函式判斷選項對不對。', '按下按鈕時：呼叫函式、更新分數、換下一題。', '示意：btn.addEventListener("click", () => { if (i === quiz[cur].answer) score++; });'] }],
  A3: [{ name: '螢光留言板', h: ['先決定留言放在哪個容器，給它一個 id。', '$("#add").on("click", …) 新增；用 .append() 放進容器。', '刪除時先 .fadeOut()，結束後在 callback 裡 .remove()。', '示意：$(this).fadeOut(200, function(){ $(this).remove(); });'] }],
  A4: [{ name: '三個地標', h: ['GeoJSON 的最外層是 FeatureCollection，裡面有 features 陣列。', '每個 feature 有 geometry（type 與 coordinates）和 properties。', 'Point 是 [經度, 緯度]；Polygon 的座標多包一層陣列，而且頭尾點相同。', '示意：{ "type":"Point", "coordinates":[121.5, 25.0] }。把數字換成你自己的地點。'] }],
};
const CAND = {
  A3: { id: 'boss-a3', family: 'A3', title: '公會公告', source: '候選草案（非老師作業原文）', status: 'candidate', summary: '用 jQuery 做公告板：選取、事件、新增與刪除、動畫。', requirements: [
    { id: 'r1', text: '至少一個 jQuery 選取', check: 'static', re: /\$\(|jQuery\(/ }, { id: 'r2', text: '至少一個事件（click 等）', check: 'static', re: /\.(on|click)\(/ }, { id: 'r3', text: '動態新增或刪除元素', check: 'static', re: /\.(append|prepend|remove|after|before)\(/ }, { id: 'r4', text: '一個動畫或效果', check: 'static', re: /\.(fadeIn|fadeOut|slide\w+|animate|toggle)\(/ }] },
  A4: { id: 'boss-a4', family: 'A4', title: '森林製圖', source: '候選草案（非老師作業原文）', status: 'candidate', summary: '用 Point、LineString、Polygon 做一張森林地圖：載入資料、符號、Popup、圖層切換。', requirements: [
    { id: 'r1', text: '載入 GeoJSON 資料', check: 'manual' }, { id: 'r2', text: '顯示點、線、面三種', check: 'manual' }, { id: 'r3', text: 'Popup', check: 'manual' }, { id: 'r4', text: '圖層切換', check: 'manual' }] },
};
// structure checks on pasted code. They only look at the shape of the code; passing them does not mean it is right.
const HTML_CHECKS = {
  A1: {
    r2: d => !!d.querySelector('h1,h2,h3') && d.body.textContent.trim().length > 40,
    r3: d => !!d.querySelector('ul li,ol li'), r4: d => !!d.querySelector('img[alt]:not([alt=""])'), r5: d => !!d.querySelector('a[href]'), r6: d => !!d.querySelector('ul,ol'), r7: d => !!d.querySelector('table'),
    r8: (d, src) => !!d.querySelector('[style]') && !!d.querySelector('style') && !!d.querySelector('link[rel~=stylesheet]'),
    r9: (d, src) => !!d.querySelector('meta[name=viewport]') && /@media/.test(src),
  },
};
const A2_STATIC = { r2: s => /\[\s*[\{"'\d]/.test(s), r3: s => /function\s+\w+|=>/.test(s), r4: s => /<script[^>]+src=/.test(s), r5: s => /<style|<link[^>]+stylesheet/.test(s), r6: s => /viewport/.test(s) && /@media/.test(s), r7: s => /score|分數/.test(s) && /\+\+|\+=/.test(s) };
const auto = (b, r) => !!((b === 'A1' && HTML_CHECKS.A1[r.id]) || (b === 'A2' && A2_STATIC[r.id]) || r.re);
const guildBonus = () => 1 + 0.25 * level('guild'), guildFrag = () => level('guild');
const isV = b => b.endsWith('v'), baseOf = b => b.slice(0, 2), hintsOf = b => (isV(b) ? VHINTS[baseOf(b)] : HINTS[b]) || [], rewardOf = b => (isV(b) ? VREW[baseOf(b)] : REWARD[b]);
const AI_OPTS = [['none', '沒有使用 AI'], ['explain', '用 AI 解釋概念'], ['debug', '用 AI 協助除錯'], ['draft', '用 AI 產生了部分程式碼（我已改寫並看懂）'], ['other', '其他（請在說明寫清楚）']];

export function initBoss(root) {
  const m = modal(root); const cache = {};
  const load = async id => {
    if (cache[id]) return cache[id];
    if (isV(id)) {
      try {
        cache.variants ||= await (await fetch('content/bosses/variants.json')).json();
        const v = JSON.parse(JSON.stringify(cache.variants[baseOf(id)]));
        for (const r of v.requirements) if (r.re) r.re = new RegExp(r.re, 'i');
        return (cache[id] = v);
      } catch (e) { return null; }
    }
    if (CAND[id]) return (cache[id] = CAND[id]);
    try { return (cache[id] = await (await fetch(FILES[id])).json()); } catch (e) { return null; }
  };
  const checks = id => (st.checks[id] ||= {});

  on('interact', async ({ id }) => {
    if (!id.startsWith('cave:')) return;
    const b = id.slice(5), g = GATE[b];
    if (!g) return;
    if (!g.ok()) return emit('toast', { text: `${g.label}：洞口還進不去。${g.why}` });
    const boss = await load(b + 'v'); if (!boss) return emit('toast', { text: '讀不到洞穴資料。' });
    cave(b + 'v', boss);
  });
  // the real assignment lives on the bulletin board; the caves hold smaller variants of the same skills
  on('boss-open', async ({ id }) => {
    const g = GATE[id]; if (!g) return;
    if (!g.ok()) return emit('toast', { text: `${id}：還不能開始。${g.why}` });
    const boss = await load(id); if (!boss) return emit('toast', { text: '讀不到 Boss 資料。' });
    cave(id, boss);
  });
  on('boss-report', ({ id }) => reportForm(id));

  function cave(b, boss, note) {
    const reps = st.reports[b], cand = boss.status === 'candidate', c = checks(b), G0 = GATE[baseOf(b)];
    const reqs = boss.requirements.map(r => `<li><label><input type="checkbox" data-r="${esc(r.id)}" ${c[r.id] ? 'checked' : ''}> ${esc(r.text)}</label> <small>${auto(b, r) || r.dom ? '可貼程式碼輔助檢查' : '自己確認'}</small></li>`).join('');
    const done = boss.requirements.filter(r => c[r.id]).length;
    const sk = !isV(b) && SKILLS[b].length ? `<p class="sub">對應練習：已完成 ${num(doneIn(SKILLS[b]))} 題相關基礎題（不是門檻，只是建議先熟悉）。</p>` : '';
    m.open(`<div class="card wide"><h2>${esc(isV(b) ? G0.label : '公告欄')}・${esc(boss.family)} ${esc(boss.title)}</h2>
      <p class="sub">${esc(boss.source)}${boss.deadline ? `　截止：${esc(boss.deadline.slice(0, 10))}` : ''}${cand ? '　<b class="warn">候選草案</b>' : ''}</p>
      ${boss.summary ? `<p>${esc(boss.summary)}</p>` : ''}
      <p class="say">這裡不會幫你寫作業。你在自己的編輯器完成它，這裡幫你拆需求、給分層提示、檢查結構，最後在研究所用「進度回報」記錄（含 AI 使用說明）。</p>
      <h3>需求（${done}／${boss.requirements.length}）</h3><ul class="req">${reqs}</ul>${sk}
      <div class="row"><button data-a="hint">分層提示（到 H4）</button><button data-a="paste">貼程式碼檢查結構</button><button data-a="report">${reps ? '修改進度回報' : '進度回報'}</button><button class="close">離開（Esc）</button></div>
      ${note ? `<p class="fb">${esc(note)}</p>` : ''}${boss.report ? `<details><summary>報告要求</summary><ul>${boss.report.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
      ${reps ? `<p class="ok">已回報（第 ${num(reps.day)} 天）。${isV(b) ? '' : '世界效果：'}${esc(rewardOf(b).text)}</p>` : ''}</div>`);
    root.querySelectorAll('[data-r]').forEach(i => { i.onchange = () => { c[i.dataset.r] = i.checked; save(); cave(b, boss); }; });
    root.querySelector('.close').onclick = m.close;
    root.querySelector('[data-a=hint]').onclick = () => hints(b, boss);
    root.querySelector('[data-a=paste]').onclick = () => paste(b, boss);
    root.querySelector('[data-a=report]').onclick = () => reportForm(b, boss);
  }

  function hints(b, boss) {
    const stages = hintsOf(b), lv = (st.hintLvl[b] ||= stages.map(() => 0));
    const body = stages.map((s, i) => `<div class="rec stage"><div><b>${esc(s.name)}</b>${s.h.slice(0, lv[i]).map((t, j) => `<p><b>H${j + 1}</b>　${esc(t)}</p>`).join('')}</div>
      <button data-i="${i}" ${lv[i] >= 4 ? 'disabled' : ''}>${lv[i] >= 4 ? '已到 H4' : `看 H${num(lv[i]) + 1}`}</button></div>`).join('');
    m.open(`<div class="card wide"><h2>${esc(boss.title)}・分層提示</h2><p class="sub">Boss 提示最多到 H4，只給局部示意，不給完整專案碼。提示不花錢也不扣分；先自己試，卡住再開下一層。</p>${body}<div class="row"><button class="back">返回</button></div></div>`);
    root.querySelectorAll('[data-i]').forEach(btn => { btn.onclick = () => { lv[+btn.dataset.i]++; save(); hints(b, boss); }; });
    root.querySelector('.back').onclick = () => cave(b, boss);
  }

  function paste(b, boss) {
    const hasCheck = b === 'A1' || b === 'A2' || boss.requirements.some(r => r.re || r.dom);
    m.open(`<div class="card wide"><h2>貼上程式碼，檢查結構</h2><p class="sub">${hasCheck ? '只看結構（有沒有 img alt、表格、三種 CSS、viewport⋯⋯），不代表答案正確，也不會上傳到任何地方。若有多個檔案，全部貼在一起。' : '這個 Boss 還沒有可以自動檢查的項目，請用需求清單自己確認。'}</p>
      <textarea class="code" rows="12" spellcheck="false" placeholder="貼上 HTML／CSS／JS"></textarea><div class="row"><button class="run" ${hasCheck ? '' : 'disabled'}>檢查</button><button class="back">返回</button></div><ul class="results"></ul></div>`);
    const ta = root.querySelector('.code'); ta.onkeydown = e => e.stopPropagation();
    root.querySelector('.back').onclick = () => cave(b, boss);
    root.querySelector('.run').onclick = () => {
      const src = ta.value, d = new DOMParser().parseFromString(src, 'text/html'), out = [];
      for (const r of boss.requirements) {
        let ok = null;
        try {
          if (b === 'A1' && HTML_CHECKS.A1[r.id]) ok = HTML_CHECKS.A1[r.id](d, src);
          else if (b === 'A2' && A2_STATIC[r.id]) ok = A2_STATIC[r.id](src);
          else if (r.dom) ok = !!d.querySelector(r.dom);
          else if (r.re) ok = r.re.test(src);
        } catch (e) { ok = false; }
        out.push([r, ok]);
      }
      root.querySelector('.results').innerHTML = out.map(([r, ok]) => `<li class="${ok === true ? 'ok' : ok === null ? 'man' : 'no'}">${ok === true ? '✔' : ok === null ? '？ 要自己確認' : '✘'} ${esc(r.text)}</li>`).join('');
    };
  }

  function reportForm(b, boss) {
    (async () => {
      boss ||= await load(b); if (!boss) return;
      const prev = st.reports[b] || {};
      m.open(`<div class="card wide"><h2>進度回報・${esc(boss.family)} ${esc(boss.title)}</h2>
        <p class="sub">回報是給自己的紀錄，也是開啟世界效果的方式。不會有人評分；遊戲不替你寫報告。</p>
        <div class="grp"><b>完成到</b>${hintsOf(b).map((s, i) => `<label class="chip"><input type="checkbox" data-s="${i}" ${(prev.stages || []).includes(i) ? 'checked' : ''}> ${esc(s.name)}</label>`).join('')}</div>
        <div class="grp"><b>AI 使用</b><select class="ai">${AI_OPTS.map(([k, l]) => `<option value="${k}" ${prev.ai === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
        <textarea class="code note" rows="5" placeholder="說明：用在哪一段、你怎麼修改、怎麼驗證（課程要求清楚揭露與引用）。">${esc(prev.note || '')}</textarea>
        <div class="row"><button class="save">儲存回報</button><button class="copy">複製成報告用文字</button><button class="back">返回</button></div><p class="fb"></p></div>`);
      const q = s => root.querySelector(s); q('.note').onkeydown = e => e.stopPropagation();
      const data = () => ({ stages: [...root.querySelectorAll('[data-s]')].filter(i => i.checked).map(i => +i.dataset.s), ai: q('.ai').value, note: q('.note').value, day: clock.day });
      q('.back').onclick = () => (prevView ? prevView() : m.close());
      q('.copy').onclick = async () => {
        const d = data(), txt = `【${boss.family} ${boss.title}】進度回報\n完成階段：${d.stages.map(i => hintsOf(b)[i].name).join('、') || '（尚未）'}\nAI 使用：${AI_OPTS.find(o => o[0] === d.ai)[1]}\n說明：${d.note || '（無）'}`;
        try { await navigator.clipboard.writeText(txt); q('.fb').textContent = '已複製。'; } catch (e) { q('.fb').textContent = txt; }
      };
      q('.save').onclick = () => {
        const d = data(), first = !st.reports[b]; st.reports[b] = d; save();
        const R = rewardOf(b), mul = isV(b) ? 1 : guildBonus();
        if (first) {
          const coin = Math.round(R.coin * mul);
          inv.add('coin', coin); inv.add('fragment', R.fragment + (isV(b) ? 0 : guildFrag())); if (R.ore) inv.add('ore', R.ore);
          for (const [k, n] of Object.entries(R.mats || {})) inv.add(k, n);
          emit('toast', { text: `${boss.family}${isV(b) ? '（洞穴）' : ''} 回報完成！銅幣 +${coin}、靈感碎片 +${R.fragment + (isV(b) ? 0 : guildFrag())}。${R.text}${R.perk ? ' ' + R.perk : ''}`.slice(0, 220) });
          emit('perk', {});
        }
        q('.fb').textContent = first ? `已記錄。${R.text}${R.perk ? ' ' + R.perk : ''}` : '已更新。';
      };
    })();
  }
  let prevView = null;
}
export const BOSS_IDS = Object.keys(GATE);
export const bossLabel = b => GATE[b].label;
export const bossOpen = b => GATE[b].ok();
export const bossTitle = b => ({ A1: '開拓者個人首頁', A2: '工坊互動（問答遊戲）', A3: '公會公告', A4: '森林製圖（候選）' })[b];
export const bossWhy = b => GATE[b].why;
