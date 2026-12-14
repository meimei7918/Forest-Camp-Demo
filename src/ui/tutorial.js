// 新手教學: one short page the first time the game opens (and again from the journal or H). It teaches only what you need to start.
import { on } from '../core/events.js';
import { esc, modal } from './common.js';

const KEY = 'forest-camp.tutorial';
const PAGES = () => {
  const touch = document.body.classList.contains('touch');
  return [
    { t: '第一章・留給下一個人的地圖', body: ['你來到森林深處的開拓營地：一堆營火、一塊公告牌、幾間木屋，還有一張大半空白的地圖。', '森林裡散落著刻了字的石碑。很久以前，有人把這片土地量過、種過，然後離開了。沒有人知道他們為什麼走。'] }, // DEMO 2026-12-14: neutral opening (expedition framing removed)
    { t: touch ? '怎麼動' : '怎麼動', body: touch ? ['左下角的搖桿移動，右下角大的「E」鍵跟東西互動（長按可以換工具）。', '上面一排小按鈕：地圖、日誌、週計畫、題組。'] : ['<b>W A S D</b>（或方向鍵）移動，<b>E</b> 跟旁邊的東西互動：撿東西、開寶箱、說話。', '做出工具後按數字鍵拿起來：<b>2</b> 斧頭、<b>3</b> 鎬子、<b>4</b> 釣竿，<b>1</b> 空手；手提燈按 <b>F</b> 開關。']}, // FC-FINAL-014: was 「1–4 換工具（斧頭、鎬子、釣竿、手提燈）」, which read as 1 = axe
    { t: '探索與地圖', body: ['走在野外時，地上偶爾會有一點<b>閃光</b>，靠近還會跳出提示（蘑菇味、花香、岩壁反光）：走過去按 E，就是一個新的發現，記在日誌裡。', '各區有<b>測量點</b>：到那裡做測量，諾拉的<b>地圖桌</b>就會補上那一區，可以開圖層、點一格檢查地形與植被。', '有些區域要開拓等級或許可證才能進去；橋還沒蓋好的對岸也走不到。'] }, // FC-FINAL-014: discoveries, surveying and the map table were never introduced
    { t: '挑戰與提示', body: ['工作台的圖紙、寶箱、測量點、石碑和橋，常常要先看懂一段紀錄或程式才能用：這裡叫它「挑戰」。<b>答錯、看提示、跳過都不會扣任何東西</b>；不想做題的日子，採集、釣魚和蓋東西一樣能把營地養起來。', '卡住就按提示（H1 到 H5），越後面越接近答案；用越多提示，只是完成方式不同。', touch ? '「題組」鈕可以選今天想練哪一類題。' : '按 <b>Y</b> 選今天想練哪一類題；錯題會排進「今日複習」。'] },
    { t: '今天先做這三件事', body: ['① 到營火北邊的公告欄，找管營地的莉亞報到（按 E）。', '② 在工作台照雷恩留下的圖紙做一個背包。', '③ 照螢幕上的「目前目標」走。艾莉絲兩天沒回營地了，莉亞會告訴你她去了哪裡。', '有空的話：營火西邊畫地圖的諾拉，會跟你一起用地圖替營地挑井位（「水井選址」）。不急，什麼時候去都可以。', touch ? '要看全部目標與進度，點日誌。' : '<b>J</b> 日誌看主線與進度、<b>B</b> 背包、<b>K</b> 週計畫、<b>G</b> 營地改造。其他鍵之後再學。'] },
  ];
};

export function initTutorial(root) {
  const m = modal(root); let i = 0;
  const draw = () => {
    const pages = PAGES(), p = pages[i];
    root.innerHTML = `<div class="card"><h2>${esc(p.t)}</h2>${p.body.map(b => `<p>${b}</p>`).join('')}<p class="sub">${i + 1} / ${pages.length}</p>
      <div class="row">${i ? '<button class="prev">上一頁</button>' : ''}<button class="next">${i + 1 >= pages.length ? '開始' : '下一頁'}</button><button class="skip">${i + 1 >= pages.length ? '' : '略過'}</button></div></div>`;
    root.querySelector('.next').onclick = () => { if (i + 1 >= pages.length) { done(); } else { i++; draw(); } };
    const pv = root.querySelector('.prev'); if (pv) pv.onclick = () => { i--; draw(); };
    const sk = root.querySelector('.skip'); if (sk.textContent) sk.onclick = done; else sk.remove();
  };
  const done = () => { try { localStorage.setItem(KEY, '1'); } catch (e) { /* private mode */ } m.close(); };
  const open = () => { if (document.querySelector('.modal:not([hidden])')) return; i = 0; m.open(''); draw(); };
  on('opentutorial', open);
  window.addEventListener('keydown', e => { if ((e.key === 'h' || e.key === 'H') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) { if (m.isOpen) m.close(); else open(); } });
  let seen = false; try { seen = !!localStorage.getItem(KEY); } catch (e) { seen = false; }
  if (!seen) setTimeout(open, 1500);
}
