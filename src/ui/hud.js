// On-screen extras: the current stage, region banner, the "hold R" bar, and the journal (J).
import { count as achCount, LIST as achList } from '../core/achievements.js';
import { exploreHtml } from './lake.js';
const achTotal = () => achList.length;
import { on } from '../core/events.js';
import { STAGES, current, st, doneIn, PACK, doneAll } from '../core/story.js';
import { esc, num, pct, modal } from './common.js';
import { xpInfo, streak, best } from '../core/progress.js';
import { killsTotal } from '../core/monsterlog.js';
import { badges } from '../core/perks.js';
import { opts, setOpt } from '../core/opts.js';
import { wellNext } from './wellsite.js';
import { targetHint } from './surveynav.js';
import { clock } from '../core/clock.js';

const MODE = { independent: '獨立', guided: '提示', reference: '參考' };

export function initHud() {
  const quest = document.getElementById('quest'), banner = document.getElementById('region'), bar = document.getElementById('unstick');
  const paint = () => {
    const s = current();
    quest.innerHTML = (s ? `<small>目前目標</small><b>${esc(s.title)}</b><span>${esc(s.hint())}</span>` : '<small>主線</small><b>目前的故事都完成了</b><span>之後會有更多區域與 Boss。</span>') + surveyLine() + sideLine();
  };
  // FC-FINAL-011: only after the player picks a survey target on the 地圖桌 (optional). Straight-line distance only: the walking
  // route is shown on the 地圖桌, where it is computed; this line never claims a route.
  const surveyLine = () => {
    let t; try { t = targetHint(); } catch (e) { return ''; }
    if (!t) return '';
    return `<span class="side">📍 測量目標・${esc(t.name)}：${t.close ? '就在這附近，找漂浮的黑色石碑按 E' : `在你的${esc(t.dir)}方，直線約 ${t.straight} 格`}</span>`;
  };
  // FC-FINAL-010: an optional side line for the well (map analysis → plan → build). It appears once the backpack step is
  // done (or after meeting Nora), never blocks the main line, and after the build it shows where the well is for that day.
  const sideLine = () => {
    let w; try { w = wellNext(); } catch (e) { return ''; }
    if (!w.hud) return '';
    if (w.state === 'none' && !(st.met.nora || STAGES.indexOf(current()) > 1 || !current())) return '';
    if (w.state === 'built' && w.day !== clock.day) return '';
    return `<span class="side">🪣 支線・水井：${esc(w.hud)}</span>`;
  };
  const lvl = document.getElementById('lvl');
  const paintLvl = () => { const x = xpInfo(), sk = num(streak()); lvl.innerHTML = `開拓 Lv${num(x.lvl, 1)}<span class="bar"><i style="width:${pct(x.pct)}%"></i></span>${sk > 1 ? `<small>🔥${sk}</small>` : ''}`; };
  on('progress', paintLvl); on('newday', paintLvl); paintLvl();
  on('story', paint); on('sitebuilt', paint); on('surveytarget', paint); on('survey', paint); on('inventory', paint); on('challenge', paint); on('gate', paint); on('tools', paint);
  setInterval(paint, 2000); paint();
  let t;
  on('region', ({ name }) => {
    banner.textContent = name; banner.classList.add('show');
    clearTimeout(t); t = setTimeout(() => banner.classList.remove('show'), 2600);
    document.getElementById('where').textContent = name;
  });
  let outdoors = ''; on('indoors', ({ on: v, name }) => { const w = document.getElementById('where'); quest.style.display = v ? 'none' : ''; if (v) { outdoors = w.textContent; w.textContent = name || '小屋'; } else w.textContent = outdoors || w.textContent; });
  on('unstick', ({ p }) => { bar.hidden = p <= 0; bar.firstElementChild.style.width = `${Math.round(p * 100)}%`; });

  // journal: where the main line stands and how practice is going
  const root = document.getElementById('journal'), m = modal(root);
  const open = () => {
    if (document.querySelector('.modal:not([hidden])') && !m.isOpen) return;
    if (m.isOpen) return m.close();
    const L = window.__learn, packs = L?.packs || [], done = L?.ready ? L.state().done : {};
    const rows = STAGES.map(s => `<li class="${s.done() ? 'ok' : s === current() ? 'now' : ''}">${s.done() ? '✔' : s === current() ? '▶' : '○'} ${esc(s.title)}${s === current() ? `<br><small>${esc(s.hint())}</small>` : ''}</li>`).join('');
    const prog = packs.map(p => {
      const ids = p.questions.map(q => q.id), n = ids.filter(id => done[id]).length, ind = ids.filter(id => done[id]?.mode === 'independent').length;
      return `<div class="rec"><div><b>${esc(p.title)}</b><br><small>完成 ${num(n)}／${num(ids.length)} 題，其中獨立完成 ${num(ind)} 題</small></div><div class="bar"><i style="width:${pct(100 * n / ids.length)}%"></i></div></div>`;
    }).join('');
    const x = xpInfo();
    m.open(`<div class="card wide"><h2>日誌</h2><div class="cols"><div><h3>主線</h3><ul class="steps">${rows}</ul></div><div><h3>練習進度</h3>${prog || '<p class="sub">題庫載入中。</p>'}<h3>開拓紀錄</h3><p class="sub">開拓等級 Lv${num(x.lvl, 1)}（${x.hi ? `${num(x.xp)}／${num(x.hi)}` : '已滿級'}）　連續學習 ${num(streak())} 天（最長 ${num(best())} 天）　打倒怪物 ${num(killsTotal())} 隻　開拓徽章 ${num(badges())}／4</p><p class="sub"><button class="calb">📅 日曆</button>　<button class="workb">📁 我的作品</button>　<button class="achb">🏆 成就 ${num(achCount())}／${num(achTotal())}</button>　<button class="mon">知識怪物：${opts.monsters ? '開（點一下關閉）' : '關（點一下開啟）'}</button>　小型怪物出 1 題、中型 2 題、大型 3 題（獎勵也較多）；夜晚怪物較多，每晚黃昏重新出現。答錯、逃跑都不扣任何東西。</p><p class="sub">錯題本和練習紀錄在小屋的書架與研究所。提示和答錯都不扣任何東西。</p></div></div><button class="close">關閉（J／Esc）</button></div>`);
    root.querySelector('.close').onclick = m.close;
    root.querySelector('.card').insertAdjacentHTML('beforeend', exploreHtml()); // FC-FINAL-016: 繪石族 discoveries and the lake story
    root.querySelector('.card').insertAdjacentHTML('beforeend', '<div class="row"><button class="tutb">重看新手教學（H）</button></div>');
    root.querySelector('.tutb').onclick = () => { m.close(); window.dispatchEvent(new CustomEvent('camp:opentutorial')); };
    root.querySelector('.calb').onclick = () => { m.close(); window.dispatchEvent(new CustomEvent('camp:opencal')); };
    root.querySelector('.workb').onclick = () => { m.close(); window.dispatchEvent(new CustomEvent('camp:openworks')); };
    root.querySelector('.achb').onclick = () => { m.close(); window.dispatchEvent(new CustomEvent('camp:openach')); };
    root.querySelector('.mon').onclick = () => { setOpt('monsters', !opts.monsters); m.close(); };
  };
  window.addEventListener('keydown', e => { if ((e.key === 'j' || e.key === 'J') && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) open(); });
  document.getElementById('questBtn').onclick = open;
}
