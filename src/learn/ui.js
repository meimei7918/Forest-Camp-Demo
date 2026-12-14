// The challenge slot. You pick categories (or none), then a short set of questions pops up one after another.
// Wrong answers and hints cost nothing. Hint use only changes the completion mode:
// independent (no hints) / guided (H1-H3) / reference (H4-H5). Achievements count only independent.
import { emit, on } from '../core/events.js';
import * as inv from '../core/inventory.js';
import { ITEMS } from '../core/inventory.js';
import { runTests, pausedNotice, PREVIEW_SAFE, PREVIEW_JS, isHtmlQuestion } from './runner.js';
import { previewFrame, showPreview } from './htmlcheck.js';
import { completableNow, needsRunner } from './eligible.js';
import { jsRunner } from './jsrun.js';
import * as wrongLog from './log.js';
import { drillBonus, level as bldLevel } from '../ui/build.js';
const orchardLevel = () => bldLevel('orchard');
import { clock } from '../core/clock.js';
import { readingBonus } from '../core/projects.js';

const KEY = 'forest-camp.learn.v2';
const NEED_FOR_BAG = 2;
const MODE_LABEL = { independent: '獨立完成', guided: '提示協助', reference: '參考答案' };
const RANK = { reference: 1, guided: 2, independent: 3 };
const DIFF = ['', '★', '★★', '★★★', '★★★★'];
const CATS = { 'html-css-1': 'HTML', 'css-1': 'CSS', 'javascript-1': 'JavaScript', 'jquery-1': 'jQuery', 'gis-1': 'GIS', 'gis-w4': 'GIS 資料模型' };
const GENERIC_TAGS = new Set(['html', 'css', 'javascript', 'js', 'jquery']);
const NEED_TXT = { axe: '砍樹用', pick: '敲大石頭用，需要一點學到的東西（靈感碎片）', rod: '去河邊釣魚用', lamp: '隨身的燈，天黑時按 F 打開' };
const DEFAULT_PREFS = { cats: [], topics: [], level: 'all', type: 'all', n: 5 };

let state = { done: {}, trials: {}, prefs: { ...DEFAULT_PREFS } };
try { state = { ...state, ...JSON.parse(localStorage.getItem(KEY) || '') }; } catch (e) { /* first run */ }
state.prefs = { ...DEFAULT_PREFS, ...state.prefs }; state.trials ||= {};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode */ } };
const shuffle = a => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
import { esc, num } from '../ui/common.js'; // shared escaping (SEC-08)
import { award, groupOf, subsidy } from './ledger.js'; // V2 Sprint 6: one reward ledger for every learning system
import { openWorkbench } from '../ui/workbench.js';
import { topicsOf, hasTopic, canonTag } from './tags.js';
import { chatHtml, wireChat, cancelPending } from '../ui/noraChat.js';
import { helped, markHelped } from './assist.js';
import * as SEL from './select.js'; // REV3: cumulative quota selection (pure; the simulation and tests use the same file)
const norm = s => String(s).trim().replace(/\s+/g, '').toLowerCase();
const typeOf = q => (q.format === 'choice' ? 'choice' : q.format === 'short' ? 'short' : 'code');
const TYPE_LABEL = { all: '全部', choice: '選擇', short: '簡答', code: '寫程式' };

export async function initChallenges(root) {
  let packs = [];
  try { packs = (await (await fetch('content/bundle.json')).json()).packs; } catch (e) { packs = []; }
  for (const f of ['gis.json', 'gis_w4.json']) { try { packs.push(...(await (await fetch(`content/${f}`)).json()).packs); } catch (e) { /* the GIS packs are optional */ } }
  // 週包 (content/weeks): each week brings practice questions, a few concept questions for the 小考, and a stepwise homework guide.
  // Real weeks' practice joins the normal pool; the sample week and all quiz questions only run from the 週計畫 panel.
  let weeks = [];
  try {
    const idx = (await (await fetch('content/weeks/index.json')).json()).weeks || [];
    weeks = (await Promise.all(idx.map(async e => { try { return await (await fetch(`content/weeks/${e.file}`)).json(); } catch (_) { return null; } }))).filter(Boolean);
  } catch (e) { weeks = []; }
  for (const w of weeks) if (w.practice && !w.sample) packs.push({ id: w.practice.id, title: w.practice.title, week: w.week, questions: w.practice.questions });
  const norm1 = q => { q.format ||= q.type === 'code' ? 'code' : 'choice'; q.difficulty ||= 1; };
  for (const p of packs) for (const q of p.questions) norm1(q);
  const all = packs.flatMap(p => p.questions.map(q => ({ ...q, pack: p.id })));
  const byId = Object.fromEntries(all.map(q => [q.id, q]));
  // REV3: each question's category (flow / arch / concept / debug / syntax) for the quota; HW9 and week items carry none
  try { const C = (await (await fetch('content/qbank-categories.json')).json()).items || {}; for (const q of all) if (C[q.id]) q.cat = C[q.id].cat; } catch (e) { /* no categories: the quota simply has nothing to count */ }
  const weekQs = {};
  for (const w of weeks) {
    const mk = pk => (pk?.questions || []).map(q => { norm1(q); const x = { ...q, pack: pk.id }; byId[x.id] = x; return x; });
    const fromIds = ids => ids.map(id => byId[id]).filter(Boolean);
    weekQs[w.week] = { practice: w.practiceIds ? fromIds(w.practiceIds) : mk(w.practice), quiz: w.quizIds ? fromIds(w.quizIds) : mk(w.quiz) };
  }
  // 題組: which questions monsters, chests, fishing, surveys and festival trials draw from (nothing chosen = everything)
  const QK = 'forest-camp.qset';
  let qset = { cats: [], wrong: false, due: false, week: false };
  try { qset = { ...qset, ...JSON.parse(localStorage.getItem(QK) || '{}') }; } catch (e) { /* first run */ }
  const saveQ = () => { try { localStorage.setItem(QK, JSON.stringify(qset)); } catch (e) { /* private mode */ } };
  const liveWeek = () => { const now = Date.now(), live = weeks.filter(w => !w.sample && new Date(w.start || 0).getTime() <= now); return live[live.length - 1]; };
  const qsetOn = () => qset.cats.length > 0 || qset.wrong || qset.due || qset.week;
  function qsetPool() {
    if (!qsetOn()) return null;
    const out = [], seen = new Set(), add = q => { if (q && !seen.has(q.id)) { seen.add(q.id); out.push(q); } };
    all.filter(q => qset.cats.includes(q.pack)).forEach(add);
    if (qset.wrong) wrongLog.open().forEach(e => add(byId[e.id]));
    if (qset.due) wrongLog.due().forEach(e => add(byId[e.id]));
    if (qset.week) { const w = liveWeek(); if (w) (weekQs[w.week]?.practice || []).forEach(add); }
    return out.length ? out : null;
  }
  // lecture units for the journal: every question a lecture's cards point to
  let units = [];
  try {
    const idx = (await (await fetch('content/lessons/index.json')).json()).lessons || [];
    units = (await Promise.all(idx.map(async l => { try { const j = await (await fetch(`content/lessons/${l.file}`)).json(); return { id: l.id, title: l.title, ids: [...new Set(j.cards.flatMap(c => c.qs || []))].filter(id => byId[id]) }; } catch (_) { return null; } }))).filter(u => u && u.ids.length);
  } catch (e) { units = []; }
  const progress = () => {
    const d = state.done, ind = ids => ids.filter(id => d[id]?.mode === 'independent').length, got = ids => ids.filter(id => d[id]).length;
    const wk = weeks.filter(w => !w.sample).map(w => { const ids = (weekQs[w.week]?.practice || []).map(q => q.id); return { key: `w${w.week}`, title: w.title || `第 ${w.week} 週`, total: ids.length, done: got(ids), indep: ind(ids) }; }).filter(x => x.total);
    const un = units.map(u => ({ key: u.id, title: u.title, total: u.ids.length, done: got(u.ids), indep: ind(u.ids) }));
    return { weeks: wk, units: un, wrong: wrongLog.open().length, due: wrongLog.due().length };
  };
  let packIdx = 0, fishCtx = null;
  const doneCount = () => Object.keys(state.done).length;
  const close = () => { root.hidden = true; emit('lock', { on: false }); };

  function record(q, level) {
    const mode = level >= 4 ? 'reference' : level >= 1 ? 'guided' : 'independent';
    const prev = state.done[q.id];
    const first = !prev;
    if (first || RANK[mode] > RANK[prev.mode]) state.done[q.id] = { mode, hints: level };
    save();
    const paid = award(groupOf(q), mode, { id: q.id, prev: prev?.mode });
    if (paid.first || paid.upgraded) emit('challenge', { id: q.id, mode, pack: q.pack, xp: paid.xp });
    if (doneCount() >= NEED_FOR_BAG && !inv.hasBag()) inv.unlockBag();
    return { first, mode, frag: paid.frag, upgraded: paid.upgraded };
  }

  // V2: one landing page (pick); the full list and the question-set settings are secondary views with a back link
  const tabs = cur => (cur === 'pick' ? '' : `<button class="navback" data-go="pick">← 練習</button>`);
  const wireTabs = () => {
    root.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => screens[b.dataset.go](); });
    const c = root.querySelector('.close'); if (c) c.onclick = close;
  };

  // ---- pick categories, then run a short session --------------------------------------------------------------
  const matching = () => {
    const { cats, topics, level, type } = state.prefs;
    return all.filter(q => (!cats.length || cats.includes(q.pack)) && (!topics.length || topics.some(t => hasTopic(q, t)))
      && (level === 'all' || (level === 'easy' ? q.difficulty <= 2 : q.difficulty >= 3)) && (type === 'all' || typeOf(q) === type));
  };
  const topicList = () => {
    const pool = all.filter(q => !state.prefs.cats.length || state.prefs.cats.includes(q.pack));
    const n = {}; pool.forEach(q => topicsOf(q).forEach(t => { n[t] = (n[t] || 0) + 1; }));
    return Object.entries(n).filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]).slice(0, 18).map(([t]) => t);
  };

  // V2 practice landing: recommendation → one course-topic selector → one Start button; everything else under 進階篩選
  let advOpen = false, fromBench = false;
  const catName = id => CATS[id] || packs.find(x => x.id === id)?.title || id;
  const coursePacks = () => packs.filter(x => !x.week || x.week === liveWeek()?.week);
  function recommend() {
    const due = wrongLog.due().length;
    if (due) return { title: '今日複習', why: `${due} 題錯題到了複習時間`, go: () => emit('dailyreview', {}) };
    // continue the course you have progressed furthest in; with no progress yet, the first course in order (HTML)
    const r = coursePacks().map((x, i) => ({ x, i, n: x.questions.length, todo: x.questions.filter(q => !state.done[q.id]).length })).filter(r => r.todo > 0)
      .sort((a, b) => (b.n - b.todo) / b.n - (a.n - a.todo) / a.n || a.i - b.i)[0];
    if (!r) return null;
    const easy = doneCount() < NEED_FOR_BAG; // beginners get the easy ones of that course
    const pool = all.filter(q => q.pack === r.x.id && (!easy || q.difficulty <= 2));
    return { title: `${catName(r.x.id)}${easy ? '・入門' : ''}`, why: `還有 ${r.todo}／${r.n} 題沒做過`, go: () => startSession(pool.length ? pool : all.filter(q => q.pack === r.x.id), 3) };
  }
  function pick() {
    const p = state.prefs, hit = matching(), reco = recommend(), adv = (p.topics.length ? 1 : 0) + (p.level !== 'all') + (p.type !== 'all');
    const chip = (on_, label, attr) => `<button class="chip${on_ ? ' on' : ''}" ${attr}>${esc(label)}</button>`;
    const cat = p.cats.length === 1 ? p.cats[0] : '';
    const done = doneCount();
    root.innerHTML = `<div class="card wide v2">${fromBench ? '<button class="navback" data-bench>← 工作台</button>' : ''}<h2>練習</h2>
      <p class="lead">一次幾題，答錯、看提示都不扣東西。</p>
      ${inv.hasBag() ? '' : `<div class="goal">🎒 <b>新手目標</b> 完成 ${NEED_FOR_BAG} 題，做出背包<span class="bar"><i style="width:${Math.min(100, done / NEED_FOR_BAG * 100)}%"></i></span>${Math.min(done, NEED_FOR_BAG)}/${NEED_FOR_BAG}</div>`}
      ${reco ? `<div class="reco"><div class="grow"><small>推薦</small><b>${esc(reco.title)}</b><small>${esc(reco.why)}</small></div><button class="primary" data-reco>開始推薦練習</button></div>` : ''}
      <div class="pickrow"><label>或選課程主題 <select data-coursesel><option value="">全部（隨機）</option>${coursePacks().map(x => `<option value="${esc(x.id)}"${x.id === cat ? ' selected' : ''}>${esc(catName(x.id))}</option>`).join('')}</select></label>
        <button class="${reco ? '' : 'primary '}start" ${hit.length ? '' : 'disabled'}>開始（${Math.min(p.n, hit.length)} 題）</button><span class="muted">符合 ${hit.length} 題</span></div>
      <details class="adv"${advOpen ? ' open' : ''}><summary>進階篩選${adv ? `（已設定 ${adv} 項）` : ''}</summary>
        <div class="grp"><b>細項主題</b>${topicList().map(t => chip(p.topics.some(x => canonTag(x) === t), t, `data-topic="${esc(t)}"`)).join('') || '<small>先選課程主題</small>'}</div>
        <div class="grp"><b>難度</b>${[['all', '全部'], ['easy', '入門 ★–★★'], ['hard', '進階 ★★★–']].map(([k, l]) => chip(p.level === k, l, `data-level="${k}"`)).join('')}</div>
        <div class="grp"><b>題型</b>${Object.entries(TYPE_LABEL).map(([k, l]) => chip(p.type === k, l, `data-type="${k}"`)).join('')}</div>
        <div class="grp"><b>題數</b>${[3, 5, 8].map(n => chip(p.n === n, `${n} 題`, `data-n="${n}"`)).join('')}</div>
        <div class="grp"><button class="linkbtn" data-go="list">瀏覽全部題目</button>　<button class="linkbtn" data-go="qset">今日題組（怪物、寶箱出的題）</button>${adv ? '　<button class="linkbtn" data-reset>清除篩選</button>' : ''}</div>
      </details>
      <div class="foot"><span class="grow muted">已完成 ${done}／${all.length} 題</span><button class="ghost close">關閉（Esc）</button></div></div>`;
    wireTabs();
    const flip = (arr, v) => (arr.some(x => canonTag(x) === v) ? arr.filter(x => canonTag(x) !== v) : [...arr, v]);
    root.querySelector('details.adv').ontoggle = e => { advOpen = e.target.open; };
    root.querySelector('[data-coursesel]').onchange = e => { p.cats = e.target.value ? [e.target.value] : []; p.topics = []; save(); pick(); };
    root.querySelectorAll('[data-topic]').forEach(b => { b.onclick = () => { p.topics = flip(p.topics, b.dataset.topic); save(); pick(); }; });
    root.querySelectorAll('[data-level]').forEach(b => { b.onclick = () => { p.level = b.dataset.level; save(); pick(); }; });
    root.querySelectorAll('[data-type]').forEach(b => { b.onclick = () => { p.type = b.dataset.type; save(); pick(); }; });
    root.querySelectorAll('[data-n]').forEach(b => { b.onclick = () => { p.n = +b.dataset.n; save(); pick(); }; });
    root.querySelector('[data-reset]')?.addEventListener('click', () => { Object.assign(p, { topics: [], level: 'all', type: 'all' }); save(); pick(); });
    root.querySelector('[data-reco]')?.addEventListener('click', () => reco.go());
    root.querySelector('[data-bench]')?.addEventListener('click', () => screens.craft());
    root.querySelector('.start').onclick = () => startSession(hit, state.prefs.n, true);
  }

  function qsetScreen() {
    const w = liveWeek(), n = wrongLog.open().length, dn = wrongLog.due().length, pool = qsetPool();
    const chip = (on_, label, attr) => `<button class="chip${on_ ? ' on' : ''}" ${attr}>${esc(label)}</button>`;
    root.innerHTML = `<div class="card wide">${tabs('qset')}<h2>今日題組</h2>
      <p class="sub">想今天練哪幾類就點選。怪物、寶箱、釣魚、測量和節日試煉都會從這裡出題，什麼都不選就是全部隨機。錯題本也是其中一類。選的題組用完不會扣任何東西。</p>
      <div class="grp"><b>課程類別</b>${packs.filter(x => !x.week).map(x => chip(qset.cats.includes(x.id), CATS[x.id] || x.title, `data-qc="${esc(x.id)}"`)).join('')}</div>
      <div class="grp"><b>複習</b>${chip(qset.wrong, `錯題本（${n}）`, 'data-qf="wrong"')}${chip(qset.due, `今日複習（${dn}）`, 'data-qf="due"')}${w ? chip(qset.week, `本週練習（第 ${num(w.week)} 週）`, 'data-qf="week"') : ''}</div>
      <p class="sub">${qsetOn() ? (pool ? `目前題組共 ${pool.length} 題。` : '你選的題組現在沒有題目（例如錯題本是空的），暫時改用全部題目。') : '目前沒有指定題組：全部題目隨機出。'}</p>
      <div class="row">${dn ? `<button class="start" data-act="review">開始今日複習（${Math.min(dn, 8)} 題）</button>` : ''}<button data-act="clear">全部取消</button><button class="close">關閉（Esc）</button></div></div>`;
    wireTabs();
    const flip = (arr, v) => (arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v]);
    root.querySelectorAll('[data-qc]').forEach(b => { b.onclick = () => { qset.cats = flip(qset.cats, b.dataset.qc); saveQ(); qsetScreen(); }; });
    root.querySelectorAll('[data-qf]').forEach(b => { b.onclick = () => { qset[b.dataset.qf] = !qset[b.dataset.qf]; saveQ(); qsetScreen(); }; });
    root.querySelector('[data-act=clear]').onclick = () => { qset = { cats: [], wrong: false, due: false, week: false }; saveQ(); qsetScreen(); };
    const r = root.querySelector('[data-act=review]'); if (r) r.onclick = () => emit('dailyreview', {});
  }

  // unfinished first, then ones done with help, then ones done alone
  const prioritise = qs => shuffle(qs).map(q => [state.done[q.id] ? (state.done[q.id].mode === 'independent' ? 2 : 1) : 0, q]).sort((a, b) => a[0] - b[0]).map(x => x[1]);

  function startSession(hit, n = state.prefs.n, quota = false) {
    // REV3: the player's own free practice is ordered by the cumulative quota (pool = their filter); drills keep their order
    const qs = quota ? SEL.practice({ hit, n, state }) : prioritise(hit).slice(0, n);
    if (quota) { SEL.commit(state, qs); save(); }
    const run = { i: 0, got: 0, indep: 0, skipped: 0, frags: 0 };
    const step = () => {
      if (run.i >= qs.length) return summary(run, qs.length);
      ask(qs[run.i], {
        label: `第 ${run.i + 1}／${qs.length} 題`, pos: [run.i, qs.length], nextLabel: run.i + 1 >= qs.length ? '看結果' : '下一題', skipLabel: '跳過這題',
        onWin: r => { run.got++; if (r.mode === 'independent') run.indep++; run.frags += r.frag || 0; },
        next: () => { run.i++; step(); }, skip: () => { run.skipped++; run.i++; step(); }, quit: pick,
      });
    };
    step();
  }

  function summary(run, n) {
    const bonus = drilling && run.got ? drillBonus() : 0; drilling = false;
    if (reviewing && run.got && readingBonus()) { const d = String(clock.day); if (localStorage.getItem('forest-camp.readingday') !== d) { try { localStorage.setItem('forest-camp.readingday', d); } catch (e) { /* private mode */ } const f = subsidy('reading', 3); emit('toast', { text: f ? '讀書亭：今天第一次複習，靈感碎片 +3。' : '讀書亭：複習完成。今天還沒有學到新題目，所以不發碎片。' }); } }
    reviewing = false;
    root.innerHTML = `<div class="card wide"><h2>這一組完成了</h2>
      <p>答對 ${run.got}／${n} 題，其中獨立完成 ${run.indep} 題${run.skipped ? `，跳過 ${run.skipped} 題` : ''}。${run.frags ? `獲得靈感碎片 ×${run.frags}。` : ''}${bonus ? `工坊特訓額外 +${bonus} 碎片。` : ''}</p>
      <p class="sub">沒做完的題目不會扣任何東西，下次出題會優先出現。</p>
      <div class="row"><button class="again">再來一組</button><button class="close">關閉</button></div></div>`;
    root.querySelector('.again').onclick = pick; root.querySelector('.close').onclick = close;
  }

  // ---- browse every question ------------------------------------------------------------------------------------
  function list() {
    const p = packs[packIdx];
    root.innerHTML = `<div class="card wide">${tabs('list')}<h2>題目列表</h2>
      <div class="tabs">${packs.map((x, i) => `<button class="tab${i === packIdx ? ' on' : ''}" data-i="${i}">${esc(x.title)}</button>`).join('')}</div>
      <ul class="qs">${p.questions.map(q => {
        const d = state.done[q.id];
        return `<li><button data-id="${esc(q.id)}"><span>${esc(q.title)} <small>${DIFF[q.difficulty] || ''} ${TYPE_LABEL[typeOf(q)]}</small></span>${d ? `<i>✔ ${MODE_LABEL[d.mode]}</i>` : ''}</button></li>`;
      }).join('')}</ul><button class="close">關閉（Esc）</button></div>`;
    wireTabs();
    root.querySelectorAll('.tab[data-i]').forEach(b => { b.onclick = () => { packIdx = +b.dataset.i; list(); }; });
    root.querySelectorAll('.qs button').forEach(b => { b.onclick = () => ask(byId[b.dataset.id], { quit: list, next: list, nextLabel: '回題目列表' }); });
  }

  // ---- workbench crafting ---------------------------------------------------------------------------------------
  function craft() {
    const rows = Object.entries(inv.RECIPES).map(([id, need]) => {
      const have = inv.ownedTools()[id], ok = inv.has(need);
      const cost = Object.entries(need).map(([k, n]) => `<span class="${inv.count(k) >= n ? 'ok' : 'no'}">${ITEMS[k]} ${inv.count(k)}/${n}</span>`).join('　');
      return `<li class="rec"><div><b>${inv.TOOLS[id]}</b> <small>${NEED_TXT[id]}</small><br>${cost}</div>
        <button data-id="${id}" ${have || !ok ? 'disabled' : ''}>${have ? '已擁有' : '製作'}</button></li>`;
    }).join('');
    const mk = ([id, m]) => {
      const locked = m.lv && orchardLevel() < m.lv, can = !locked && inv.canMake(id);
      const cost = Object.entries(m.need).map(([k, n]) => (k === 'fruit' && m.anyFruit ? `<span class="${inv.fruitCount() >= n ? 'ok' : 'no'}">水果 ${inv.fruitCount()}/${n}</span>` : `<span class="${inv.count(k) >= n ? 'ok' : 'no'}">${ITEMS[k]} ${inv.count(k)}/${n}</span>`)).join('　');
      return `<li class="rec"><div><b>${ITEMS[id]} ×${m.n}</b> <small>${m.note}（身上有 ${inv.count(id)}）${locked ? `　<span class="warn">果園小屋 Lv${m.lv} 解鎖</span>` : ''}</small><br>${cost}</div><button data-mk="${id}" ${can ? '' : 'disabled'}>製作</button></li>`;
    };
    const makes = Object.entries(inv.MAKES).filter(([, m]) => !m.group && !m.ws).map(mk).join(''); // V2 Sprint 7: workshop-only lamps are made in ui/workbench.js, which checks the workshop level
    const cooks = Object.entries(inv.MAKES).filter(([, m]) => m.group === '加工').map(mk).join('');
    root.innerHTML = `<div class="card wide">${tabs('craft')}<h2>工作台・製作</h2>
      <p class="sub">材料不夠就去撿樹枝、石頭，採集羊毛。靈感碎片來自完成挑戰。提燈與火把可以一直做；火把插在地上後，可以用綜合試煉升級成路燈。</p><h3>工具</h3><ul class="qs">${rows}</ul><h3>燈具</h3><ul class="qs">${makes}</ul><h3>加工（果園的水果）</h3><ul class="qs">${cooks}</ul><button class="close">關閉（Esc）</button></div>`;
    wireTabs();
    root.querySelectorAll('.rec button[data-id]').forEach(b => { b.onclick = () => { inv.craft(b.dataset.id); craft(); }; });
    root.querySelectorAll('[data-mk]').forEach(b => { b.onclick = () => { inv.make(b.dataset.mk); craft(); }; });
  }
  const screens = { pick, list, craft: () => openWorkbench(root, { orchardLevel, onPractice: () => { fromBench = true; pick(); }, close }), qset: () => qsetScreen() };

  // ---- one question ---------------------------------------------------------------------------------------------
  function ask(q, ctx = {}) {
    let level = 0, armed = false, won = false, noraUsed = helped(q.id); // V2: Nora's help with this question counts like a hint (guided); saved
    const wl0 = q.custom ? { wrong() {}, solved() {} } : wrongLog;
    let lastWrong = false; const wrongPicks = []; // DEMO 2026-12-14: what Nora may know about this attempt (option indexes only)
    const wl = { wrong: (...x) => { lastWrong = true; return wl0.wrong(...x); }, solved: (...x) => wl0.solved(...x) }; // questions made from your own work never touch the wrong-book or the progress
    const isSelf = q.format === 'selfcheck', isCode = !isSelf && !['choice', 'short'].includes(q.format);
    const order = q.format === 'choice' ? shuffle(q.options.map((c, i) => ({ c, i }))) : [];
    const dots = ctx.pos ? `<span class="dots">${Array.from({ length: ctx.pos[1] }, (_, i) => `<i class="${i < ctx.pos[0] ? 'done' : i === ctx.pos[0] ? 'now' : ''}"></i>`).join('')}</span>` : '';
    root.innerHTML = `<div class="card wide v2">${ctx.label || dots ? `<div class="qhead"><span>${esc(ctx.label || '')}</span>${dots}</div>` : ''}<h2>${esc(q.title)} <small>${DIFF[q.difficulty] || ''}</small></h2>
      <p class="prompt">${esc(q.prompt)}</p>
      ${q.code && q.format !== 'code' ? `<pre class="code">${esc(q.code)}</pre>` : ''}
      ${q.format === 'choice' ? `<div class="opts">${order.map(o => `<button data-i="${o.i}">${esc(o.c)}</button>`).join('')}</div>` : ''}
      ${q.format === 'short' ? '<div class="row"><input class="ans" placeholder="輸入答案" autocomplete="off"><button class="check primary">送出</button></div>' : ''}
      ${isCode ? `<div class="codegrid"><textarea class="code" spellcheck="false" rows="9">${esc(q.starter || '')}</textarea>${isHtmlQuestion(q) ? `<div class="preview preview-safe" title="${esc(PREVIEW_SAFE)}"></div>` : `<div class="preview preview-off" role="note">${esc(PREVIEW_JS)}</div>`}</div>
        ${isHtmlQuestion(q) ? `<p class="sub" role="note">🛡 ${esc(PREVIEW_SAFE)}</p>` : ''}
        ${pausedNotice(q.tests) ? `<p class="sub paused-note" role="note">⏸ ${esc(pausedNotice(q.tests))}</p>` : ''}
        <div class="row"><button class="check primary">執行檢查</button></div><ul class="results"></ul>` : ''}
      ${isSelf ? `<textarea class="code" spellcheck="false" rows="9" placeholder="${q.starter ? '修改上面的程式碼' : '在這裡寫你的答案'}">${esc(q.starter || '')}</textarea>
        <div class="row"><button class="check primary">送出，對照重點</button></div><div class="selfbox"></div>` : ''}
      <p class="fb" aria-live="polite"></p><div class="hints"></div><div class="nslot"></div>
      <div class="foot"><span class="grow"><button class="ghost hint"></button>${ctx.fish ? '' : '<button class="ghost asknora" title="問了以後，這題記為「有提示」">問諾拉</button>'}</span>${ctx.skip ? `<button class="ghost skip">${ctx.skipLabel}</button>` : ''}<button class="ghost back">${ctx.fish ? '放棄（魚會跑掉）' : ctx.noQuitLabel || '結束'}</button></div></div>`;
    const $ = s => root.querySelector(s), fb = $('.fb'), hintBox = $('.hints'), hintBtn = $('.hint');
    const label = () => { hintBtn.textContent = level >= 5 ? '提示已全部顯示' : `提示 H${level + 1}（免費${level + 1 >= 4 ? '，會標記為參考答案' : ''}）`; hintBtn.disabled = level >= 5; };
    label();
    $('.back').onclick = () => { cancelPending(); (ctx.fish ? ctx.onDone(false) : ctx.quit ? ctx.quit() : pick()); };
    const nb = $('.asknora'), slot = $('.nslot');
    if (nb) nb.onclick = () => {
      if (slot.innerHTML) { cancelPending(); slot.innerHTML = ''; nb.textContent = '問諾拉'; return; }
      slot.innerHTML = chatHtml('收起諾拉'); nb.textContent = '收起諾拉';
      let n = 0; // Nora walks through H1–H3 only; H4/H5 (reference answer) stay behind the hint button's confirmation
      wireChat(slot, { back: () => { cancelPending(); slot.innerHTML = ''; nb.textContent = '問諾拉'; },
        practice: { title: q.title, id: q.custom ? null : q.id, hintLevel: () => Math.max(level, n), lastResult: () => (lastWrong ? 'wrong' : 'none'), wrong: () => wrongPicks.slice(), onReply: () => { if (won || q.custom) return; noraUsed = true; markHelped(q.id, clock.day); }, reply: () => { const h = q.hints?.[`H${++n}`]; return n <= 3 && h ? `提示 ${n}：${h}` : '我能給的小提示都給了。試試刪去法，或按下面的「提示」看更多（第 4 個以後會記為參考答案）。'; } } });
    };
    if ($('.skip')) $('.skip').onclick = ctx.skip;
    hintBtn.onclick = () => {
      if (level + 1 >= 4 && !armed) { armed = true; hintBtn.textContent = `再按一次顯示 H${level + 1}（此題會記為「參考答案」）`; return; }
      level++; armed = false;
      hintBox.insertAdjacentHTML('beforeend', `<p><b>H${level}</b>　${esc(q.hints['H' + level])}</p>`);
      label();
    };
    const win = () => {
      if (won) return; won = true;
      const lv = Math.max(level, noraUsed ? 1 : 0), r = q.custom ? { first: false, mode: lv >= 4 ? 'reference' : lv >= 1 ? 'guided' : 'independent' } : record(q, lv); wl.solved(q);
      ctx.onWin && ctx.onWin(r);
      fb.innerHTML = `答對了！（${MODE_LABEL[r.mode]}）${r.frag ? ` 獲得靈感碎片 ×${r.frag}${r.upgraded ? '（補足到獨立完成的差額）' : ''}。` : r.first && r.mode === 'reference' ? ' 看過參考答案，這題不給碎片（可以繼續練習）。' : ''}${q.explain ? `<br>${esc(q.explain)}` : ''}`;
      root.querySelectorAll('.opts button,.check,.ans,.skip').forEach(e => { e.disabled = true; });
      const next = document.createElement('button');
      next.className = 'primary'; next.textContent = ctx.fish ? '拉竿！' : ctx.nextLabel || '繼續';
      next.onclick = () => (ctx.fish ? ctx.onDone(true) : ctx.next ? ctx.next(r) : pick());
      fb.after(next);
    };
    if (q.format === 'choice') {
      root.querySelectorAll('.opts button').forEach(b => {
        b.onclick = () => { if (+b.dataset.i === q.answer) win(); else { b.disabled = true; wrongPicks.push(+b.dataset.i); wl.wrong(q); fb.textContent = '還不是這個，再想想。沒有任何損失。'; } };
      });
    } else if (q.format === 'short') {
      const go = () => { if ([q.answer, ...(q.alts || [])].some(a => norm($('.ans').value) === norm(a))) win(); else { wl.wrong(q); fb.textContent = '還不對，再想想。沒有任何損失。'; } };
      $('.check').onclick = go; $('.ans').onkeydown = e => { if (e.key === 'Enter') go(); e.stopPropagation(); };
    } else if (isSelf) {
      // these questions have no automatic checker: you compare your answer with the key points and say whether it matches
      const ta = $('.code'), box = $('.selfbox'), squash = t => t.replace(/\s+/g, '').replace(/'/g, '"').replace(/;$/, '');
      ta.onkeydown = e => { e.stopPropagation(); if (e.key === 'Tab') { e.preventDefault(); ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end'); } };
      $('.check').onclick = () => {
        const v = ta.value.trim();
        if (v.length < 3 || v === (q.starter || '').trim()) { fb.textContent = q.starter ? '先改一改上面的程式碼再送出。' : '先寫一點再對照。沒有任何損失。'; return; }
        if (squash(v) === squash(q.sample)) { box.innerHTML = ''; return win(); }
        box.innerHTML = `<div class="say"><b>對照這些重點</b><ul>${(q.checklist || []).map(c => `<li>${esc(c)}</li>`).join('')}</ul>
          <p class="sub">你的寫法不一定要跟參考答案一模一樣，重點對了就算。這是你自己確認的。</p>
          <div class="row"><button class="ok">我的答案符合這些重點</button><button class="again">還沒，我再改改</button><button class="ref">看參考答案（記為參考答案）</button></div><pre class="refans" hidden>${esc(q.sample)}</pre></div>`;
        box.querySelector('.ok').onclick = () => { box.innerHTML = ''; win(); };
        box.querySelector('.again').onclick = () => { box.innerHTML = ''; wl.wrong(q); fb.textContent = '好，再試一次。沒有任何損失。'; };
        box.querySelector('.ref').onclick = () => { level = 5; label(); box.querySelector('.refans').hidden = false; };
      };
    } else {
      const ta = $('.code');
      ta.onkeydown = e => {
        e.stopPropagation();
        if (e.key === 'Tab') { e.preventDefault(); ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end'); }
      };
      // FC-V0-C-SEC-004 P2-W1 paused the old live preview (it ran the learner page with scripts on the game's origin).
      // RELEASE: HTML questions show the cleaned page in a frame with no sandbox flags (no scripts, opaque origin).
      const pv = $('.preview-safe');
      if (pv) {
        const f = previewFrame(); f.style.cssText = 'width:100%;height:100%;min-height:200px;border:0;border-radius:8px;background:#fff';
        pv.appendChild(f); let tm = 0; const upd = () => showPreview(f, ta.value);
        upd(); ta.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(upd, 300); });
      }
      $('.check').onclick = async () => {
        $('.check').disabled = true; fb.textContent = '檢查中⋯';
        const res = await runTests(q, ta.value);
        $('.check').disabled = false;
        // not a real answer (paused kind, time limit, cancelled, bad spec, no safe runner): show why, record nothing
        if (res.ungraded) {
          $('.results').dataset.ungraded = res.ungraded;
          $('.results').innerHTML = res.map(r => `<li class="paused">⏸ ${esc(r.label)}</li>`).join('');
          fb.textContent = res.notice; return;
        }
        $('.results').dataset.ungraded = '';
        $('.results').innerHTML = res.map(r => `<li class="${r.ok === true ? 'ok' : r.ok === null ? 'man' : 'no'}">${r.ok === true ? '✔' : r.ok === null ? '？' : '✘'} ${esc(r.label)}${r.note ? `<br><small>${esc(r.note)}</small>` : ''}</li>`).join('');
        if (res.length && res.every(r => r.ok !== false)) {
          if (res.some(r => r.ok === null)) { fb.innerHTML = '自動檢查都通過了，另有一項要你自己確認。<button class="man">我自己確認過了</button>'; root.querySelector('.man').onclick = win; }
          else win();
        } else { wl.wrong(q, res.filter(r => r.ok === false).map(r => r.kind)); fb.textContent = `通過 ${res.filter(r => r.ok === true).length}／${res.length} 項。看看哪幾項還沒過，沒有任何損失。`; }
      };
    }
  }

  // ---- 綜合試煉: a mixed set that must be fully solved to open an upgrade or a permit ---------------------------------
  const tagsOf = q => (q.tags || []).filter(t => !GENERIC_TAGS.has(t));
  // FC-FINAL-003 / 004: a 綜合試煉 has no skip and ungraded code questions are never marked done, so a trial may only draw
  // questions that can be finished right now (learn/eligible.js). Practice, drills, monsters and fishing still use the whole bank.
  // whether the JavaScript runner is usable (the same header pre-check a code check would make; no learner code runs). Never waits long.
  const runnerReady = () => Promise.race([jsRunner().precheck().then(ok => ok === true, () => false), new Promise(r => setTimeout(() => r(false), 4000))]);

  function composeTrial(pk, n, hard, base = null, keep = null) {
    let pool = base || all.filter(q => pk.includes(q.pack));
    if (keep) pool = pool.filter(keep);
    const fit = pool.filter(q => (hard ? q.difficulty >= 2 : q.difficulty <= 2));
    if (fit.length >= n * 3) pool = fit;
    const ord = prioritise(pool), chosen = [], seen = new Set();
    const take = (pred, k) => {
      for (const q of ord) {
        if (k <= 0) break;
        if (chosen.includes(q) || !pred(q)) continue;
        const t = tagsOf(q); if (t.length && t.every(x => seen.has(x))) continue;
        chosen.push(q); t.forEach(x => seen.add(x)); k--;
      }
    };
    take(q => typeOf(q) !== 'choice', Math.max(1, Math.floor(n / 3)));
    take(() => true, n - chosen.length);
    for (const q of ord) if (chosen.length < n && !chosen.includes(q)) chosen.push(q);
    // with several packs every pack should show up at least once
    for (const id of base ? [] : pk) {
      if (chosen.some(q => q.pack === id)) continue;
      const add = ord.find(q => q.pack === id && !chosen.includes(q)); if (!add) continue;
      const cnt = {}; chosen.forEach(q => { cnt[q.pack] = (cnt[q.pack] || 0) + 1; });
      const out = [...chosen].reverse().find(q => cnt[q.pack] > 1 && typeOf(q) === 'choice'); if (out) chosen[chosen.indexOf(out)] = add;
    }
    return chosen.sort((a, b) => (typeOf(a) === 'choice' ? 0 : 1) - (typeOf(b) === 'choice' ? 0 : 1) || a.difficulty - b.difficulty).slice(0, n);
  }
  let trialCtx = null;
  on('trial', async ({ id, key, title, packs: pk, n = 3, hard = false, note = '', lock: lock0 = null }) => {
    // FC-FINAL-004: every trial (buildings, permits, lamps, storage, surveys, chests, lessons, festivals) draws only questions
    // that can be finished right now. Same packs, length, difficulty rule and non-choice minimum as before (composeTrial).
    const ids = pk && pk.length ? pk : packs.map(p => p.id), base = pk && pk.length ? null : qsetPool();
    const src = base || all.filter(q => ids.includes(q.pack));
    const want = Math.min(n, src.length); // the length the original selection gives; an empty pool was never a trial (unchanged)
    if (!want) return emit('trialresult', { id, ok: true, mode: 'independent' });
    let runnerOk = null; // asked only when a pool really holds runner questions
    const keepFor = async pool => { if (runnerOk === null && pool.some(needsRunner)) runnerOk = await runnerReady(); return q => completableNow(q, !!runnerOk); };
    // REV3: general trials use the quota (kind from the key prefix); lessons and the wizard keep the legacy draw.
    // A trial opened and left keeps its questions (lock) until it is passed, so leaving or reloading cannot re-roll it.
    const kind = SEL.quotaKind(key || title), lock = kind ? (lock0 || (kind === 'chest' ? null : (key || title))) : null;
    const keepNow = await keepFor(kind ? SEL.contextPool(all, { pk: pk && pk.length ? ids : [], base }) : src);
    let qs = kind ? SEL.pendGet(state, lock, byId, keepNow) : null; const reused = !!qs;
    if (qs && qs.length !== want) { qs = null; }
    if (!qs) qs = kind ? SEL.compose({ all, pk: pk && pk.length ? ids : [], n, hard, base, keep: keepNow, state, kind, tagsOf }) : composeTrial(ids, n, hard, base, await keepFor(src));
    // your 題組 has too few finishable questions for this trial: draw from the whole bank instead (same length)
    if (qs.length < want && base) qs = kind ? SEL.compose({ all, pk: [], n: want, hard, keep: await keepFor(all), state, kind, tagsOf }) : composeTrial(packs.map(p => p.id), want, hard, null, await keepFor(all));
    if (kind && !reused && qs.length >= want) { SEL.commit(state, qs); SEL.pendSet(state, lock, qs); save(); }
    // safe fallback: never open a trial that cannot be finished; it reports "not passed", so nothing is spent or unlocked
    if (qs.length < want) { emit('toast', { text: '這組試煉目前湊不齊可以完成的題目，先不開始。沒有扣任何東西，之後再來。' }); return emit('trialresult', { id, ok: false }); }
    let i = 0, worst = 3;
    const finish = ok => {
      trialCtx = null; close();
      if (ok) { const mode = ['', 'reference', 'guided', 'independent'][worst]; SEL.pendClear(state, lock); state.trials[key || title] = { mode, day: clock.day }; save(); emit('trialresult', { id, ok: true, mode, key: key || title }); }
      else emit('trialresult', { id, ok: false });
    };
    trialCtx = { abandon: () => finish(false) };
    const step = () => {
      if (i >= qs.length) {
        const m = ['', '參考答案', '提示協助', '獨立完成'][worst];
        root.innerHTML = `<div class="card wide"><h2>${esc(title)}　通過！</h2><p>${qs.length} 題都解開了（整體：${m}）。</p><p class="sub">${worst === 3 ? '全部獨立完成，這次會記進成就。' : '看過提示也算過關，只是不計入「獨立完成」成就。'}</p><div class="row"><button class="go">完成</button></div></div>`;
        root.querySelector('.go').onclick = () => finish(true); return;
      }
      ask(qs[i], {
        label: `${title}　第 ${i + 1}／${qs.length} 題${note ? `　${note}` : ''}`, nextLabel: i + 1 >= qs.length ? '看結果' : '下一題',
        onWin: r => { worst = Math.min(worst, RANK[r.mode]); },
        next: () => { i++; step(); }, quit: () => finish(false), noQuitLabel: '先離開（不扣任何東西）',
      });
    };
    root.hidden = false; emit('lock', { on: true }); step();
  });

  // ---- 知識怪物: a question stands in the way; wrong-book questions come first ------------------------------------------
  let monCtx = null;
  // DEMO REV2: the challenge length follows the monster's size (count = 1 / 2 / 3 questions, BALANCE-TEST, world/monsters.js
  // SIZE_QS). All must be answered to win; the result mode is the weakest one (like trials). Fleeing at any point costs nothing.
  on('monster', ({ uid, name, packs: pk, hard: hard0, size = 1, count, lock = null }) => {
    const hard = hard0 || size >= 2, n = Math.max(1, Math.min(3, count || 1));
    const mine = qsetPool();
    // REV3: quota draw from the monster's context pool (short, non-code questions); fleeing and coming back meets the same questions
    let qs = SEL.pendGet(state, lock, byId); if (qs && qs.length !== n) qs = null; const reused = !!qs;
    if (!qs) qs = SEL.encounter({ all, pk, base: mine, n, hard, size, state, kind: 'monster', tagsOf });
    if (qs.length < n) for (const q of SEL.legacyMonster({ all, pk, base: mine, hard0, size, count, done: state.done })) { if (qs.length >= n) break; if (!qs.includes(q)) qs.push(q); }
    if (!reused && qs.length) { SEL.commit(state, qs); SEL.pendSet(state, lock, qs); save(); }
    // RELEASE: no question = no fight. It used to count as a win (coin + loot for nothing); now the monster just backs off.
    if (!qs.length) { emit('toast', { text: `「${name}」這次沒有可以出的題目，牠先退開了。不算打倒，也沒有任何損失。` }); return emit('monsterresult', { uid, ok: false, mode: null, empty: true }); }
    const RANKS = { reference: 1, guided: 2, independent: 3 }, NAMES = ['', 'reference', 'guided', 'independent'];
    let worst = 3, i = 0;
    const done = ok => { monCtx = null; if (ok) { SEL.pendClear(state, lock); save(); } close(); emit('monsterresult', { uid, ok, mode: NAMES[worst] || 'guided' }); };
    monCtx = { abandon: () => done(false) };
    const step = () => ask(qs[i], {
      label: `遭遇「${name}」${qs.length > 1 ? `　第 ${i + 1}／${qs.length} 題` : ''}${mine ? '——來自你選的題組' : ''}`, pos: qs.length > 1 ? [i, qs.length] : null,
      nextLabel: i + 1 >= qs.length ? '打倒牠！' : '下一題', noQuitLabel: '逃跑（沒有任何損失）',
      onWin: r => { worst = Math.min(worst, RANKS[r.mode] || 2); }, next: () => { i++; if (i >= qs.length) done(true); else step(); }, quit: () => done(false),
    });
    step(); root.hidden = false; emit('lock', { on: true });
  });

  // ---- hooks -----------------------------------------------------------------------------------------------------
  // V2: the workbench opens on crafting; the question bank is one click away (「練習題目」 → the old 出題 screen)
  on('interact', ({ id }) => { if (id !== 'workbench') return; openWorkbench(root, { orchardLevel, onPractice: () => { fromBench = true; pick(); }, close }); root.hidden = false; emit('lock', { on: true }); });
  // a hard fish: answer one question (easy fish: ★–★★, rare fish: ★★★–) to land it
  on('fishquiz', ({ d, capped }) => {
    // REV3: one short question from the general pool by quota (HW9 / week items stay in their own activities)
    const q = SEL.encounter({ all, base: qsetPool(), n: 1, d, state, kind: 'fish', tagsOf })[0] || SEL.legacyFish({ all, base: qsetPool(), d });
    if (q) { SEL.commit(state, [q]); save(); }
    if (!q) return emit('fishresult', { ok: true });
    fishCtx = { fish: true, label: capped ? '今天免挑戰的魚釣完了：答對才拉得起來' : d >= 3 ? '稀有的魚：答對才拉得起來' : '有點重的魚：答對才拉得起來', onDone: ok => { fishCtx = null; close(); emit('fishresult', { ok }); } };
    ask(q, fishCtx); root.hidden = false; emit('lock', { on: true });
  });
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && !root.hidden) { if (fishCtx) fishCtx.onDone(false); else if (trialCtx) trialCtx.abandon(); else if (monCtx) monCtx.abandon(); else close(); } });
  // other panels (bookshelf, 研究所, 雷恩) can ask for one question or a drill of earlier mistakes
  on('askq', ({ id, tag }) => { const q = byId[id]; if (!q) return; ask(q, { quit: close, next: close, nextLabel: '關閉', onWin: r => { if (tag) emit('askqwin', { id, tag, mode: r.mode }); } }); root.hidden = false; emit('lock', { on: true }); });
  // questions generated from your own uploaded work (ui/portfolio.js): a short session, nothing is recorded in the question bank
  on('askcustom', ({ title, questions, token }) => {
    if (!questions?.length) return; let i = 0, indep = 0;
    const step = () => {
      if (i >= questions.length) { close(); return emit('customdone', { token, indep, total: questions.length }); }
      ask(questions[i], { label: `${title}　第 ${i + 1}／${questions.length} 題`, nextLabel: i + 1 >= questions.length ? '看結果' : '下一題', onWin: r => { if (r.mode === 'independent') indep++; }, next: () => { i++; step(); }, quit: () => { close(); emit('customdone', { token, indep, total: questions.length, quit: true }); }, noQuitLabel: '先離開（不扣任何東西）' });
    };
    root.hidden = false; emit('lock', { on: true }); step();
  });
  // 週計畫 hooks: this week's practice set, and the 小考 (concept check; the panel keeps the first score)
  on('weekpractice', ({ week }) => {
    const w = weekQs[week]; if (!w || !w.practice.length) return emit('toast', { text: '這週還沒有練習題。' });
    drilling = false; root.hidden = false; emit('lock', { on: true }); startSession(w.practice, w.practice.length);
  });
  on('weekquiz', ({ week }) => {
    const w = weekQs[week]; if (!w || !w.quiz.length) return emit('toast', { text: '這週還沒有小考題。' });
    const qs = w.quiz, run = { i: 0, indep: 0 };
    const step = () => {
      if (run.i >= qs.length) { close(); return emit('weekquizdone', { week, indep: run.indep, total: qs.length }); }
      ask(qs[run.i], {
        label: `課堂小考　第 ${run.i + 1}／${qs.length} 題`, nextLabel: run.i + 1 >= qs.length ? '交卷' : '下一題',
        onWin: r => { if (r.mode === 'independent') run.indep++; },
        next: () => { run.i++; step(); }, quit: close, noQuitLabel: '先離開（不扣任何東西）',
      });
    };
    root.hidden = false; emit('lock', { on: true }); step();
  });
  let drilling = false, reviewing = false;
  on('wrongdrill', () => {
    const qs = wrongLog.open().map(e => byId[e.id]).filter(Boolean).slice(0, 5);
    if (!qs.length) return emit('toast', { text: '沒有待複習的錯題。' });
    drilling = true;
    root.hidden = false; emit('lock', { on: true }); startSession(qs);
  });
  on('dailyreview', () => {
    const qs = wrongLog.due().map(e => byId[e.id]).filter(Boolean);
    if (!qs.length) return emit('toast', { text: '今天沒有要複習的題目，很好。' });
    drilling = true; reviewing = true; root.hidden = false; emit('lock', { on: true }); startSession(shuffle(qs), Math.min(qs.length, 8));
  });
  const qb = document.getElementById('qsetBtn'); if (qb) qb.onclick = () => emit('qset', {});
  window.addEventListener('keydown', e => { if ((e.key === 'y' || e.key === 'Y') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && root.hidden && !document.querySelector('.modal:not([hidden])')) emit('qset', {}); });
  on('tagdrill', ({ tag }) => {
    const qs = all.filter(q => (q.tags || []).includes(tag));
    if (!qs.length) return emit('toast', { text: '這個主題目前沒有題目。' });
    drilling = false; root.hidden = false; emit('lock', { on: true }); startSession(qs, 5);
  });
  on('qset', () => { fromBench = false; qsetScreen(); root.hidden = false; emit('lock', { on: true }); });
  window.__learn = { state: () => state, byId, packs, weeks, weekQs, ready: all.length > 0, progress, qset: () => qset, qsetPool };
}
