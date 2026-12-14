// FC-FINAL-017: 課程學習站. The Homework9 curriculum (an offline snapshot, content/curriculum/hw9-snapshot.json) by week:
// learning objectives, links back to the course site, and the activities built from it — execution-flow ordering,
// file/component matching, multi-file tracing and debugging, concept comparisons and structured application design.
//
// Two modes, never mixed:
//   正式（published）  activities whose review status is "published" (content/curriculum/review.json, set only by the
//                      human reviewer with tools/curriculum/review.mjs). Attempts are saved (forest-camp.study); the first
//                      pass pays like the existing challenge engine (fragment + XP), once; some unlock a game capability.
//   審核預覽（preview） every other activity (draft / validated / reviewed / approved / imported). Nothing is saved, nothing
//                      is paid, nothing is unlocked. Clearly labelled on every screen.
// Wrong answers never cost anything. Hints are reasoning prompts; the answer is only shown on request (mode "參考答案").
// All curriculum and activity text is data: it is escaped before display and nothing in it is executed.
import { emit, on } from '../core/events.js';
import * as inv from '../core/inventory.js';
import { clock } from '../core/clock.js';
import { esc, num, modal, safeUrl } from './common.js';
import { grade, referenceResponse, modeOf, profile, recommend, FAMILIES, ORIGINS, STATUS_LABEL, MODE_LABEL } from '../learn/studycore.js';
import { chainDone, chainNeedText, transferOpen, isTransfer } from '../learn/chainrule.js'; // V2 Sprint 8: Chain A unlock policy
import * as store from '../core/studystore.js';
import * as wrongLog from '../learn/log.js';
import { FIXES, fixById, simulate, summarize } from '../learn/popupdemo.js';
import { paidText } from '../learn/reward.js';
import { award, groupOf } from '../learn/ledger.js';
import { chatHtml, wireChat, cancelPending } from './noraChat.js';
// V2: activities where Nora gave a real hint count as guided (+1), like an in-game hint. Saved since Sprint 3 (learn/assist.js).
import { helped, markHelped } from '../learn/assist.js';
const noraHelped = { has: helped, add: id => markHelped(id, clock.day) };

const BASE = 'content/curriculum/';
const TYPE = { lecture: '講義筆記', practice: '課後練習', note: '我的筆記', code: '範例程式', homework: '作業' };
// a chain's game outcome: unlocked when every listed activity has been passed in 正式 mode
export const CHAINS = {
  A: { name: '諾拉的礦物資訊圖', unlock: 'mineralMap', need: ['fc17-trace-mineral-popup'], verify: 'fc17-trace-mineral-popup', minMode: 'guided', transfers: ['fc17-transfer-popup-schemas', 'fc17-transfer-popup-schemas-2'], outcome: '地圖桌多了「礦物調查」圖層：兩份礦點資料的 Popup 都看得到名稱與規模。' },
  B: { name: '阿禾的庫存查詢網頁', unlock: 'stockQuery', need: ['fc17-seq-stock-flow', 'fc17-arch-stock-files', 'fc17-trace-sql-result'], verify: 'fc17-trace-sql-result', minMode: 'guided', transfers: ['fc17-transfer-sql-result', 'fc17-transfer-sql-result-2'], outcome: '阿禾的攤子多了「收購查詢」：選類別就列出她收的東西、價格和你手上的數量。' },
};

let data = null, loading = null;
export function loadCurriculum(fetchFn = fetch) {
  if (data) return Promise.resolve(data);
  return loading ||= (async () => {
    const j = async p => (await fetchFn(BASE + p)).json();
    const [snap, idx, review, validation] = await Promise.all([j('hw9-snapshot.json'), j('activities/index.json'), j('review.json').catch(() => ({ activities: {} })), j('validation.json').catch(() => ({ packs: {} }))]);
    const packs = await Promise.all(idx.packs.map(f => j(`activities/${f}`)));
    const misc = Object.assign({}, ...packs.map(p => p.misconceptions || {}));
    const items = Object.fromEntries(snap.items.map(i => [i.id, i]));
    const val = Object.assign({}, ...Object.values(validation.packs || {}));
    const acts = packs.flatMap(p => p.activities.map(a => {
      const r = review.activities?.[a.id] || { status: 'draft' }, weeks = a.sources.map(s => items[s.split('#')[0]]?.week).filter(Boolean);
      return { ...a, pack: p.pack, week: weeks.length ? Math.max(...weeks) : 0, status: r.status, needsReview: !!r.needsReview, live: r.status === 'published' && !r.needsReview, validation: val[a.id] };
    }));
    data = { snap, items, acts, misc, byId: Object.fromEntries(acts.map(a => [a.id, a])) };
    return data;
  })();
}

// the local Leaflet copy the map table uses (assets/vendor/leaflet); loaded once, shared through window.L
let leafletLoading = null;
function loadLeaflet() {
  if (window.L) return Promise.resolve();
  return leafletLoading ||= new Promise((ok, no) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'assets/vendor/leaflet/leaflet.css'; document.head.appendChild(css);
    const sc = document.createElement('script'); sc.src = 'assets/vendor/leaflet/leaflet.js'; sc.onload = ok; sc.onerror = () => { leafletLoading = null; no(new Error('leaflet')); }; document.head.appendChild(sc);
  });
}
const DS_LABEL = { noraSurvey: '諾拉測量', oldMiner: '老礦工手記' }, DS_COLOR = { noraSurvey: '#c9a86a', oldMiner: '#e07a3a' };

const srcLink = (items, s) => { const it = items[s.split('#')[0]]; if (!it) return esc(s); const u = safeUrl(it.url); return `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(TYPE[it.type] || it.type)}：${esc(it.title)}</a>${s.includes('#') ? `<small>（${esc(s.split('#')[1])}）</small>` : ''}`; };
const seedShuffle = (arr, seed) => { const a = [...arr]; let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0; for (let i = a.length - 1; i > 0; i--) { h = (h * 1103515245 + 12345) >>> 0; const j = h % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export function initStudy(root) {
  const m = modal(root);
  let D = null, cur = null, preview = { attempts: {} }, demo = null;
  // ---- chain A observation map (fc17-trace-mineral-popup, "demo": "mineral-popup") ---------------------------------------
  // Observation only: switching fixes and clicking points never submits, saves, pays or unlocks anything.
  function killDemo() { if (!demo) return; demo.dead = true; demo.timers.forEach(clearTimeout); demo.ro?.disconnect(); demo.map?.remove(); demo = null; }
  new MutationObserver(() => { if (root.hidden) killDemo(); }).observe(root, { attributes: true, attributeFilter: ['hidden'] });
  const show = html => { killDemo(); m.open(html); };
  const demoHtml = () => `<div class="say demo"><h3>觀察區：在地圖上試試看（不計分）</h3>
      <p class="sub">這裡只是<b>觀察</b>，不是作答：切換修正、點礦點都不會送出答案，也不會給經驗、碎片或解鎖。每一種修正都是開發者事先寫好的固定程式，不會執行任何輸入或 AI 產生的程式碼。座標是遊戲本地座標（Leaflet 的 L.CRS.Simple），不是經緯度。</p>
      <div class="row dfixes">${FIXES.map(f => `<button class="dfix${(cur.demoFix || 'broken') === f.id ? ' on' : ''}" data-fix="${f.id}">${esc(f.title)}</button>`).join('')}</div>
      <pre class="code dcode"></pre><div class="dmap" style="height:260px;background:#1b241b"></div>
      <p class="sub dsum"></p><ul class="sub dlog"></ul></div>`;
  async function startDemo() {
    const me = demo = { dead: false, timers: [], map: null, ro: null, group: null };
    const box = root.querySelector('.dmap'); if (!box) return;
    try { await loadLeaflet(); D.minerals ||= await (await fetch(BASE + 'datasets/mineral-survey.json')).json(); } catch (e) { box.textContent = '地圖元件或礦點資料載入失敗；上面的題目仍然可以作答。'; return; }
    if (me.dead || !box.isConnected) return; // closed or re-rendered while loading
    const L = window.L, map = me.map = L.map(box, { crs: L.CRS.Simple, attributionControl: false, zoomSnap: 0.25 });
    const all = [...D.minerals.noraSurvey.features, ...D.minerals.oldMiner.features].map(f => [f.geometry.coordinates[1], f.geometry.coordinates[0]]);
    map.fitBounds(L.latLngBounds(all).pad(0.25));
    me.ro = new ResizeObserver(() => map.invalidateSize()); me.ro.observe(box);
    draw(cur.demoFix || 'broken');
  }
  function draw(fixId) {
    if (!demo?.map) return;
    const L = window.L, me = demo, fx = fixById(fixId), datasets = { noraSurvey: D.minerals.noraSurvey, oldMiner: D.minerals.oldMiner };
    cur.demoFix = fx.id; me.timers.forEach(clearTimeout); me.timers = []; me.group?.remove(); me.group = L.layerGroup().addTo(me.map);
    root.querySelectorAll('.dfix').forEach(b => b.classList.toggle('on', b.dataset.fix === fx.id));
    root.querySelector('.dcode').textContent = fx.code;
    const log = t => { (cur.demoLog ||= []).unshift(t); cur.demoLog.length = Math.min(cur.demoLog.length, 6); const ul = root.querySelector('.dlog'); if (ul) ul.innerHTML = cur.demoLog.map(x => `<li>${esc(x)}</li>`).join(''); };
    for (const pt of simulate(fx.id, datasets)) {
      const mk = L.circleMarker([pt.coordinates[1], pt.coordinates[0]], { radius: pt.dataset === 'oldMiner' ? 8 : 6, color: '#101810', weight: 1, fillColor: DS_COLOR[pt.dataset], fillOpacity: 1 }).addTo(me.group);
      mk.bindTooltip(`${DS_LABEL[pt.dataset]}・[${pt.coordinates.join(', ')}]`);
      let bound = false; const bind = () => { if (pt.popup !== null) { mk.bindPopup(esc(pt.popup)); bound = true; } };
      if (fx.delayMs) me.timers.push(setTimeout(bind, fx.delayMs)); else bind();
      mk.on('click', () => log(`${fx.title}｜點了${DS_LABEL[pt.dataset]}的點 → ${bound ? `Popup：${pt.popup}` : pt.popup === null ? '沒有反應（沒有綁 Popup）' : '沒有反應（還沒綁好）'}`));
    }
    const sm = summarize(fx.id, datasets), line = ds => { const x = sm[ds]; return `${DS_LABEL[ds]}：畫出 ${x.drawn}／${x.total} 個點，點了跳出名稱與規模 ${x.ok}、跳出 undefined ${x.broken}、點了沒反應 ${x.none}`; };
    root.querySelector('.dsum').textContent = `${line('noraSurvey')}；${line('oldMiner')}${fx.delayMs ? `（延遲 ${fx.delayMs} 毫秒後才綁定，內容一樣）` : ''}`;
    const ul = root.querySelector('.dlog'); if (ul) ul.innerHTML = (cur.demoLog || []).map(x => `<li>${esc(x)}</li>`).join('');
  }
  const liveActs = () => D.acts.filter(a => a.live);
  const recOf = a => (a.live ? store.record() : preview);

  async function open(opts = {}) {
    if (!D) { show('<div class="card wide"><h2>課程學習站</h2><p>載入課程資料中…</p></div>'); try { D = await loadCurriculum(); } catch (e) { show(`<div class="card wide"><h2>課程學習站</h2><p class="warn">課程資料載入失敗（${esc(e.message)}）。</p><button class="close">關閉</button></div>`); root.querySelector('.close').onclick = m.close; return; } }
    if (opts.activity && D.byId[opts.activity]) return play(D.byId[opts.activity]);
    if (opts.chain) return chain(opts.chain);
    if (opts.tab === 'review') return reviewList();
    home();
  }
  // V2 Sprint 3: one landing page; 我的學習 and 審核預覽 are secondary views with a back link (same functions as before)
  const tabs = curTab => (curTab === 'home' ? '' : `<button class="navback" data-tab="home">← 學習站</button>`);
  const CHAIN_WHERE = { A: '岩地礦坑・石恩', B: '營地・阿禾的攤子' };
  const wire = () => {
    root.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => ({ home, me, review: reviewList })[b.dataset.tab](); });
    root.querySelectorAll('[data-week]').forEach(b => { b.onclick = () => week(+b.dataset.week); });
    root.querySelectorAll('[data-act]').forEach(b => { b.onclick = () => play(D.byId[b.dataset.act]); });
    root.querySelectorAll('[data-chain]').forEach(b => { b.onclick = () => chain(b.dataset.chain); });
    root.querySelectorAll('.close').forEach(b => { b.onclick = m.close; });
  };
  const badge = a => a.live ? '' : `<span class="warn">［預覽・${esc(STATUS_LABEL[a.status] || a.status)}${a.needsReview ? '・來源已變更' : ''}］</span>`;
  const statusMark = a => { const s = profile(recOf(a), [a]).status(a.id); return { independent: '✔', guided: '✔', reference: '◐', tried: '✗', new: '○' }[s]; };
  const actRow = a => `<li class="rec"><div>${statusMark(a)} <b>${esc(a.title)}</b> ${badge(a)}<br><small>${esc(FAMILIES[a.family] || '')}・${esc(ORIGINS[a.origin] || a.origin)}・${'★'.repeat(num(a.difficulty, 1))}</small></div>${a.live && isTransfer(CHAINS, a.id) && !transferOpen(isTransfer(CHAINS, a.id), store.record()) ? '<button disabled title="先把情境任務的每一步做過一次">先做前面的步驟</button>' : `<button data-act="${esc(a.id)}">${a.live ? '開始' : '預覽'}</button>`}</li>`;

  function home() {
    const s = D.snap, live = liveActs();
    const weeks = s.weeks.map(w => { const n = D.acts.filter(a => a.week === w.week && a.origin !== 'imported').length, nl = live.filter(a => a.week === w.week).length;
      return `<li class="rec"><div><b>W${String(w.week).padStart(2, '0')}　${esc(w.topic)}</b><br><small>${esc(w.date)}・課程材料 ${D.snap.items.filter(i => i.week === w.week && !i.removed).length} 份・流程活動 ${n} 個${nl ? `（已發布 ${nl}）` : ''}</small></div><button data-week="${w.week}">打開</button></li>`; }).join('');
    const chains = Object.entries(CHAINS).map(([k, c]) => `<li class="rec"><div><b>${esc(c.name)}</b> ${store.unlocked(c.unlock) ? '<span class="ok">已完成</span>' : ''}<br><small>${esc(c.outcome)}</small></div><button data-chain="${k}">查看</button></li>`).join('');
    const open = Object.entries(CHAINS).find(([, c]) => !store.unlocked(c.unlock));
    const nextLive = live.find(a => profile(recOf(a), [a]).status(a.id) === 'new');
    const reco = open ? { t: open[1].name, why: `情境任務・${CHAIN_WHERE[open[0]] || ''}`, attr: `data-chain="${open[0]}"` } : nextLive ? { t: nextLive.title, why: '還沒做過的已發布活動', attr: `data-act="${esc(nextLive.id)}"` } : null;
    show(`<div class="card wide v2"><h2>課程學習站</h2><p class="lead">把 Homework9 的觀念用在營地的真實問題上。答錯、看提示都不扣東西。</p>
      ${reco ? `<div class="reco"><div class="grow"><small>下一步</small><b>${esc(reco.t)}</b><small>${esc(reco.why)}</small></div><button class="primary" ${reco.attr}>開始</button></div>` : ''}
      ${live.length ? '' : '<p class="muted">⚠ 目前沒有人工審核發布的活動：都只能預覽（不給獎勵、不存紀錄）。</p>'}
      <h3 style="margin:8px 0 4px">情境任務</h3><ul class="qs">${chains}</ul>
      <details class="adv"><summary>課程週次（${s.weeks.length} 週）</summary><ul class="qs">${weeks}</ul></details>
      <div class="foot"><span class="grow"><button class="linkbtn" data-tab="me">我的學習</button>　<button class="linkbtn" data-tab="review">審核預覽</button></span><span class="muted">快照 ${esc(s.source.commit.slice(0, 7))}・${num(s.items.length)} 份材料</span><button class="ghost close">離開（Esc）</button></div></div>`);
    wire();
  }

  function week(w) {
    const wk = D.snap.weeks.find(x => x.week === w), items = D.snap.items.filter(i => i.week === w && !i.removed).sort((a, b) => (a.order || 0) - (b.order || 0));
    const goals = items.flatMap(i => (i.goals || []).map(g => `<li>${esc(g)}</li>`)).join('');
    const mats = items.map(i => `<li>${srcLink(D.items, i.id)}<br><small>${esc(i.summary).slice(0, 120)}</small></li>`).join('');
    const acts = D.acts.filter(a => a.week === w && a.origin !== 'imported'), imp = D.acts.filter(a => a.week === w && a.origin === 'imported');
    show(`<div class="card wide">${tabs('home')}<h2>W${String(w).padStart(2, '0')}　${esc(wk?.topic)}</h2>
      ${goals ? `<h3>學習目標（課程網站）</h3><ul class="steps">${goals}</ul>` : ''}
      <details><summary>課程材料（${items.length} 份，連到 Homework9）</summary><ul class="sub">${mats}</ul></details>
      <h3>流程與架構活動</h3><ul class="qs">${acts.map(actRow).join('') || '<li class="rec">這週還沒有活動。</li>'}</ul>
      ${imp.length ? `<details><summary>課後練習原題（${imp.length} 題，匯入自課程網站）</summary><ul class="qs">${imp.map(actRow).join('')}</ul></details>` : ''}
      <div class="row"><button data-tab="home">← 週次</button><button class="close">離開（Esc）</button></div></div>`);
    wire();
  }

  function chain(k) {
    const c = CHAINS[k], acts = D.acts.filter(a => a.chain === k);
    show(`<div class="card wide">${tabs('home')}<h2>${esc(c.name)}</h2><p class="sub">${esc(c.outcome)}</p>
      <p class="sub">完成條件（正式模式通過）：${esc(chainNeedText(c, store.record(), id => D.byId[id]?.title || id) ?? '') || c.need.map(id => `${esc(D.byId[id]?.title || id)} ${store.record().rewarded[id] ? '✔' : '○'}`).join('、')}</p>
      ${c.minMode ? '<p class="sub">看過參考答案再送出，會留下學習紀錄，但不算驗證；每一步做過之後，可以改做沒看過的遷移題（看過其中一題的答案，還有另一題）。一般練習不受影響。</p>' : ''}
      ${store.unlocked(c.unlock) ? '<p class="ok">已完成，遊戲裡的功能已開啟。</p>' : ''}
      <ul class="qs">${acts.map(actRow).join('')}</ul><div class="row"><button data-tab="home">← 返回</button><button class="close">離開（Esc）</button></div></div>`);
    wire();
  }

  // ---- one activity ------------------------------------------------------------------------------------------------------
  function play(a) {
    const tc = a.live && isTransfer(CHAINS, a.id); if (tc && !transferOpen(tc, store.record())) return; // V2 Sprint 8: variants open after every step
    let order = null;
    if (a.format === 'order') { order = seedShuffle(a.steps.map(s => s.id), a.id); if (grade(a, { order }).ok) order.reverse(); } // never start on a correct order
    cur = { a, hints: 0, saw: false, result: null, misStep: 0, order, resp: {}, chat: false };
    render();
  }
  function body(a) {
    const r = cur.resp;
    if (a.format === 'choice') return `<ul class="qs">${a.options.map((o, i) => `<li><label class="chip"><input type="radio" name="c" value="${i}"${r.pick === i ? ' checked' : ''}>${esc(o)}</label></li>`).join('')}</ul>`;
    if (a.format === 'order') return `<ol class="steps ord">${cur.order.map((id, i) => `<li class="rec"><div>${esc(a.steps.find(s => s.id === id).text)}</div><div><button data-mv="${i}:-1"${i ? '' : ' disabled'} aria-label="上移">↑</button><button data-mv="${i}:1"${i < cur.order.length - 1 ? '' : ' disabled'} aria-label="下移">↓</button></div></li>`).join('')}</ol>`;
    if (a.format === 'match') return `<ul class="qs">${a.items.map(it => `<li class="rec"><div><b>${esc(it.text)}</b></div><select data-m="${esc(it.id)}"><option value="">（選擇）</option>${a.targets.map(t => `<option value="${esc(t.id)}"${r.pairs?.[it.id] === t.id ? ' selected' : ''}>${esc(t.text)}</option>`).join('')}</select></li>`).join('')}</ul>`;
    if (a.format === 'multi') return a.parts.map(p => `<h3>${esc(p.label || p.id)}　${esc(p.prompt)}</h3><ul class="qs">${p.options.map((o, i) => `<li><label class="chip"><input type="radio" name="p_${esc(p.id)}" data-p="${esc(p.id)}" value="${i}"${r.picks?.[p.id] === i ? ' checked' : ''}>${esc(o)}</label></li>`).join('')}</ul>`).join('');
    if (a.format === 'design') return a.parts.map(p => `<h3>${esc(p.label || p.id)}　${esc(p.prompt)}</h3><ul class="qs">${p.options.map((o, i) => `<li><label class="chip"><input type="checkbox" data-d="${esc(p.id)}" value="${i}"${(r.sel?.[p.id] || []).includes(i) ? ' checked' : ''}>${esc(o)}</label></li>`).join('')}</ul>`).join('')
      + (a.freeText ? `<label class="sub">${esc(a.freeText)}<textarea class="note" rows="4" maxlength="2000">${esc(a.live ? store.record().notes[a.id] || '' : '')}</textarea></label>` : '');
    return '';
  }
  function collect(a) {
    const q = s => [...root.querySelectorAll(s)];
    if (a.format === 'choice') { const c = q('input[name=c]:checked')[0]; cur.resp = { pick: c ? +c.value : -1 }; }
    if (a.format === 'order') cur.resp = { order: [...cur.order] };
    if (a.format === 'match') cur.resp = { pairs: Object.fromEntries(q('[data-m]').map(s => [s.dataset.m, s.value])) };
    if (a.format === 'multi') cur.resp = { picks: Object.fromEntries(a.parts.map(p => { const c = root.querySelector(`input[data-p="${CSS.escape(p.id)}"]:checked`); return [p.id, c ? +c.value : -1]; })) };
    if (a.format === 'design') { cur.resp = { sel: Object.fromEntries(a.parts.map(p => [p.id, q(`input[data-d="${CSS.escape(p.id)}"]:checked`).map(c => +c.value)])) }; const t = root.querySelector('textarea.note'); if (t && a.live) store.setNote(a.id, t.value); }
  }
  function render() {
    const a = cur.a, res = cur.result;
    const code = (a.code || []).map(c => `<p class="sub">${esc(c.file)}</p><pre class="code">${esc(c.text)}</pre>`).join('');
    // the comparison table is part of the explanation, so it appears only after a correct answer or the reference answer
    const cmp = (a.compare ? `<details><summary>${esc(a.compare.title)}</summary><table class="sub cmp"><thead><tr>${a.compare.cols.map(c => `<th align="left">${esc(c)}</th>`).join('')}</tr></thead><tbody>${a.compare.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></details>` : '');
    const explain = `<p>${esc(a.explain).replace(/\n/g, '<br>')}</p>${cmp}`;
    const hints = a.hints.slice(0, cur.hints).map((h, i) => `<p><b>提示 ${i + 1}</b>　${esc(h)}</p>`).join('');
    let fb = '';
    if (res) {
      const mis = res.misconceptions.map(id => D.misc[id]).filter(Boolean)[0], misId = res.misconceptions.find(id => D.misc[id]);
      fb = res.ok ? `<div class="say"><p class="ok"><b>答對了！</b>（${esc(MODE_LABEL[modeOf(cur.hints + (noraHelped.has(cur.a.id) ? 1 : 0), cur.saw)])}）</p>${explain}${cur.paid ? `<p class="ok">${esc(cur.paid)}</p>` : ''}</div>`
        : `<div class="say"><p class="warn"><b>還不對。</b>${res.feedback.map(esc).join(' ')}</p>${mis ? `<p>看起來可能是：<b>${esc(mis.label)}</b></p><p>想一想：${esc(mis.hints[Math.min(cur.misStep, mis.hints.length - 1)])}</p>
          <div class="row">${cur.misStep < mis.hints.length - 1 ? `<button class="more" data-mis="${esc(misId)}">再給一個引導問題</button>` : ''}${D.items[mis.review] ? `<span class="sub">複習：${srcLink(D.items, mis.review)}</span>` : ''}</div>` : ''}<p class="sub">答錯不扣任何東西，改一改再送出。</p></div>`;
    }
    show(`<div class="card wide">${tabs(a.live ? 'home' : 'review')}
      ${a.live ? '' : '<p class="warn"><b>審核預覽</b>：這個活動還沒有發布。可以完整試做，但不給獎勵、不存紀錄、不解鎖任何東西。</p>'}
      <h2>${esc(a.title)}</h2><p class="sub">${esc(FAMILIES[a.family])}・${esc(ORIGINS[a.origin] || a.origin)}・學習目標：${esc(a.objective)}</p>
      ${a.scopeNote ? `<p class="sub">說明：${esc(a.scopeNote)}</p>` : ''}
      <p>${esc(a.prompt).replace(/\n/g, '<br>')}</p>${code}${a.demo === 'mineral-popup' ? demoHtml() : ''}<div class="ans">${body(a)}</div>
      <div class="hintbox">${hints}</div>${cur.chat ? `<div class="nslot">${chatHtml('收起諾拉')}</div>` : ''}${fb}
      ${cur.saw ? `<div class="say"><b>參考答案</b>${refText(a)}${res?.ok ? '' : explain}</div>` : ''}
      <div class="row"><button class="go">送出</button>${a.hints.length && cur.hints < a.hints.length ? `<button class="hint">提示（${cur.hints + 1}／${a.hints.length}）</button>` : ''}<button class="ref"${cur.saw ? ' disabled' : ''}>看參考答案</button><button class="asknora">${cur.chat ? '收起諾拉' : '問諾拉'}</button>
        <button data-tab="${a.live ? 'home' : 'review'}">← 返回</button><button class="close">離開（Esc）</button></div>
      <details><summary>課程來源與出處</summary><ul class="sub">${a.sources.map(s => `<li>${srcLink(D.items, s)}</li>`).join('')}</ul>
        <p class="sub">${a.origin === 'imported' ? '題目照 Homework9 課程網站原文匯入。' : `由 AI（Claude）依課程材料生成${a.origin === 'adapted' ? '並改編' : ''}；狀態：${esc(STATUS_LABEL[a.status] || a.status)}。`}</p></details></div>`);
    wire();
    root.querySelectorAll('[data-mv]').forEach(b => { b.onclick = () => { const [i, d] = b.dataset.mv.split(':').map(Number), o = cur.order; [o[i], o[i + d]] = [o[i + d], o[i]]; cur.result = null; render(); }; });
    root.querySelector('.hint')?.addEventListener('click', () => { collect(a); cur.hints++; render(); });
    root.querySelector('.more')?.addEventListener('click', () => { collect(a); cur.misStep++; cur.hints = Math.max(cur.hints, 1); render(); });
    root.querySelector('.ref').onclick = () => { collect(a); cur.saw = true; render(); };
    root.querySelector('.go').onclick = () => { collect(a); submit(); };
    root.querySelector('.asknora').onclick = () => { collect(a); if (cur.chat) cancelPending(); cur.chat = !cur.chat; render(); };
    if (cur.chat) wireChat(root.querySelector('.nslot'), { back: () => { cur.chat = false; render(); },
      activity: { id: a.id, title: a.title, hintLevel: () => cur.hints, lastResult: () => (cur.result && !cur.result.ok ? 'wrong' : 'none'),
        // DEMO 2026-12-14: the misconception the last wrong answer showed (an id the server checks) and which guiding question is current
        misconception: () => (cur.result && !cur.result.ok ? (cur.result.misconceptions || []).find(id => D.misc[id]) || null : null), misStep: () => cur.misStep,
        // DEMO 2026-12-14: offline (no AI server) Nora answers from THIS activity's own learning objective and reasoning hints,
        // one more hint per question (counted like the hint button), instead of the well-siting rule engine
        reply: () => { const n = Math.min(cur.hints, a.hints.length - 1); if (cur.hints < a.hints.length) cur.hints++;
          return `（離線：不是 AI，以下是這題內建的引導）\n這題的學習目標：${a.objective}\n${a.hints.length ? `想一想：${a.hints[Math.max(0, n)]}` : '先把題目裡的每一個步驟用自己的話說一遍。'}`; } },
      onAssist: () => { if (a.live) noraHelped.add(a.id); } }); // DEMO 2026-12-14: preview activities leave no assist mark
    if (a.demo === 'mineral-popup') { root.querySelectorAll('.dfix').forEach(b => { b.onclick = () => draw(b.dataset.fix); }); startDemo(); }
  }
  function refText(a) {
    const r = referenceResponse(a);
    if (a.format === 'choice') return `<p>${esc(a.options[a.answer])}</p>`;
    if (a.format === 'order') return `<ol>${r.order.map(id => `<li>${esc(a.steps.find(s => s.id === id).text)}</li>`).join('')}</ol>`;
    if (a.format === 'match') return `<ul>${a.items.map(it => `<li>${esc(it.text)} → ${esc(a.targets.find(t => t.id === a.answer[it.id]).text)}</li>`).join('')}</ul>`;
    if (a.format === 'multi') return `<ul>${a.parts.map(p => `<li>${esc(p.label || p.id)}：${esc(p.options[p.answer])}</li>`).join('')}</ul>`;
    if (a.format === 'design') return `<ul>${a.parts.map(p => `<li>${esc(p.label || p.id)}（必要）：${p.required.map(i => esc(p.options[i])).join('；')}</li>`).join('')}</ul>${(a.rubric || []).map(x => `<p class="sub">評分規準・${esc(x.part)}：${esc(x.text)}</p>`).join('')}`;
    return '';
  }
  function submit() {
    const a = cur.a, res = grade(a, cur.resp), mode = modeOf(cur.hints + (noraHelped.has(cur.a.id) ? 1 : 0), cur.saw);
    cur.result = res; cur.paid = '';
    if (!res.ok) cur.misStep = 0;
    if (a.live) {
      const { first } = store.attempt(a.id, { ok: res.ok, mode, hints: cur.hints, sawAnswer: cur.saw, misconceptions: res.misconceptions });
      const paid = res.ok ? award(groupOf(a, 'c'), mode, { id: a.id, prev: first ? null : (store.record().rewarded[a.id]?.mode || store.record().rewarded[a.id] || null) }) : null; // V2 Sprint 6: shared ledger
      if (paid && (paid.first || paid.upgraded)) {
        emit('challenge', { id: a.id, mode, pack: 'curriculum', xp: paid.xp });
        cur.paid = paid.first ? `第一次完成：${paidText(mode)}，開拓經驗增加。` : `升級到${mode === 'independent' ? '獨立完成' : '有提示完成'}：補足差額 靈感碎片 +${paid.frag}。`;
      } else if (res.ok) cur.paid = '這題之前已經領過獎勵了（可以繼續練習）。';
      if (res.ok) for (const [, c] of Object.entries(CHAINS)) if (chainDone(c, store.record()) && store.unlock(c.unlock, clock.day)) { cur.paid += `　情境任務完成：${c.outcome}`; emit('toast', { text: `${c.name}完成！${c.outcome}` }); }
    } else {
      const r = preview.attempts[a.id] ||= { tries: 0, wrong: 0, best: null, mis: {}, last: 0 };
      r.tries++; r.last = Date.now(); if (!res.ok) { r.wrong++; for (const x of res.misconceptions) r.mis[x] = (r.mis[x] || 0) + 1; } else r.best ||= mode;
    }
    render();
  }

  // ---- learner profile -------------------------------------------------------------------------------------------------------
  function me() {
    const live = liveActs(), rec = store.record(), p = profile(rec, live), recs = recommend(rec, live);
    const pv = profile(preview, D.acts.filter(a => !a.live)), pvRec = recommend(preview, D.acts.filter(a => !a.live && a.origin !== 'imported'));
    const conceptRow = c => `<li>${esc(c.concept)}：嘗試 ${c.tries}、答錯 ${c.wrong}、獨立完成 ${c.independent}、提示協助 ${c.guided}、看答案 ${c.reference}${c.mastered ? ' <span class="ok">已掌握</span>' : c.weak ? ' <span class="warn">需要加強</span>' : ''}</li>`;
    const wb = wrongLog.open().reduce((o, e) => (o[e.cat || '其他'] = (o[e.cat || '其他'] || 0) + 1, o), {});
    show(`<div class="card wide">${tabs('me')}<h2>我的學習</h2>
      <p class="sub">只看「獨立完成」算掌握；打開題目或看了參考答案不算。</p>
      <h3>需要加強的概念</h3><ul class="sub">${p.weak.map(conceptRow).join('') || '<li>還沒有資料（正式活動完成後才會累積）。</li>'}</ul>
      <h3>重複出現的誤解</h3><ul class="sub">${p.repeated.map(x => `<li>${esc(D.misc[x.id]?.label || x.id)}（${x.n} 次）${D.items[D.misc[x.id]?.review] ? `　複習：${srcLink(D.items, D.misc[x.id].review)}` : ''}</li>`).join('') || '<li>沒有。</li>'}</ul>
      <h3>建議接著做</h3><ul class="qs">${recs.map(actRow).join('') || '<li class="rec">目前沒有建議。</li>'}</ul>
      <details><summary>所有概念</summary><ul class="sub">${p.concepts.map(conceptRow).join('') || '<li>還沒有。</li>'}</ul></details>
      <details><summary>既有題庫的錯題本（工作台挑戰）</summary><p class="sub">${Object.entries(wb).map(([k, n]) => `${esc(k)} ${n} 題`).join('、') || '沒有未訂正的錯題。'}</p></details>
      ${Object.keys(preview.attempts).length ? `<details open><summary>本次審核預覽的試做（不存檔）</summary><ul class="sub">${pv.weak.map(conceptRow).join('') || '<li>沒有需要加強的概念。</li>'}</ul>${pvRec.length ? `<ul class="qs">${pvRec.map(actRow).join('')}</ul>` : ''}</details>` : ''}
      <button class="close">離開（Esc）</button></div>`);
    wire();
  }

  function reviewList() {
    const groups = {}; for (const a of D.acts) (groups[a.origin === 'imported' ? 'imported' : a.status] ||= []).push(a);
    const order = ['published', 'approved', 'human-reviewed', 'validated', 'draft', 'rejected', 'imported'];
    show(`<div class="card wide">${tabs('review')}<h2>審核預覽</h2>
      <p class="warn">這裡可以試做所有還沒發布的活動，給審核者檢查用：不給獎勵、不存紀錄、不解鎖。核准與發布要由人用 <code>node tools/curriculum/review.mjs</code> 進行。</p>
      ${order.filter(k => groups[k]).map(k => `<details${k === 'validated' ? ' open' : ''}><summary>${esc(k === 'imported' ? '課程原題（匯入）' : STATUS_LABEL[k] || k)}（${groups[k].length}）</summary><ul class="qs">${groups[k].map(a => actRow(a).replace('</small>', `${a.validation?.flags?.length ? `・需人工確認 ${a.validation.flags.length} 項` : ''}</small>`)).join('')}</ul></details>`).join('')}
      <button class="close">離開（Esc）</button></div>`);
    wire();
  }

  on('study', d => open(d || {}));
  const btn = document.getElementById('studyBtn'); if (btn) btn.onclick = () => open();
  window.addEventListener('keydown', e => { if ((e.key === 'x' || e.key === 'X') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && !document.querySelector('.modal:not([hidden])')) open(); });
}
