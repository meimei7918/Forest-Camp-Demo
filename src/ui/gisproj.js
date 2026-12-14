// V2 Sprint 4: the two regional WebGIS projects. They work on the LIVE game world (the meadow's real flowers and trees, the
// farm's real plots) and their result stays in the game (core/siteprod.js), so they are game projects with persistent benefits,
// not graded curriculum activities: they give no 靈感碎片 and need no curriculum review.
//   P03 花野・蜂箱配置 — buffer (環域) + attribute count: place hives where enough flowers fall inside their buffer and buffers do
//       not overlap. Done → +1 jar per hive per day and the forage ranges are drawn in the world. Hives can be re-placed any time.
//   P09 果樹林・農地紀錄與自動灌溉 — the plots as a data table; build the query "which plots need water"; it is checked on a fixed
//       test table (all cases) and shown on the real plots. Done → the query becomes an event rule that waters at 07:00 every day.
import { emit } from '../core/events.js';
import * as sites from '../core/sites.js';
import * as P from '../core/siteprod.js';
import { esc, modal } from './common.js';

let m = null, root = null;
const mount = () => { if (!m) { root = document.getElementById('gisproj'); m = modal(root); } return m; };
const camp = () => window.game?.scene?.getScene?.('camp');
const MEADOW = { x0: 0, y0: 0, x1: 1008, y1: 688 }; // region 0 bounds (world px)

// ---- P03 ---------------------------------------------------------------------------------------------------------------
export function meadowPoints(s) {
  const inMeadow = (x, y) => s.regionAtXY(x, y) === 0;
  return { flowers: (s.flowers || []).filter(f => inMeadow(f.cx, f.cy)).map(f => [f.cx, f.cy]), trees: (s.trees || []).filter(t => inMeadow(t.x, t.o.yb)).map(t => [t.x, t.o.yb]) };
}
export function openHivePlan() {
  const s = camp(); if (!s) return;
  const { flowers, trees } = meadowPoints(s), cap = P.hiveCap();
  let list = P.hives().map(h => ({ x: h.x, y: h.y })), sel = 0, note = '';
  const W = 504, K = W / (MEADOW.x1 - MEADOW.x0), H = Math.round((MEADOW.y1 - MEADOW.y0) * K);
  const okSpot = (x, y) => s.regionAtXY(x, y) === 0 && !s.blocked(x, y, 3) && !s.waterAt(x, y);
  // a click snaps to the nearest standable ground within 30 px (flower clusters sit between bushes)
  const snap = (x, y) => { for (let r = 0; r <= 30; r += 3) for (let a = 0; a < 6.28; a += 0.4) { const px = Math.round(x + Math.cos(a) * r), py = Math.round(y + Math.sin(a) * r); if (okSpot(px, py)) return [px, py]; } return null; };
  function render() {
    const meas = P.assign(list, flowers, trees), chk = P.planCheck(meas), done = P.planDone();
    const rows = meas.map((h, i) => { const r = P.hiveDaily(h); return `<tr class="${i === sel ? 'sel' : ''}" data-h="${i}"><td>#${i + 1}</td><td>${h.x}, ${h.y}</td><td>${h.f}</td><td>${h.t}</td><td>${r.n ? `${esc({ honey: '普通蜂蜜', wild_honey: '野花蜂蜜', forest_honey: '森林蜂蜜' }[r.kind])} ${r.n}` : '—'}</td></tr>`; }).join('');
    const ck = (b, t) => `<li>${b ? '✔' : '✗'} ${t}</li>`;
    mount().open(`<div class="card wide v2 gisp"><style>.gisp canvas{width:100%;max-width:${W}px;image-rendering:pixelated;border-radius:6px;cursor:crosshair;display:block;margin:4px 0}
      .gisp table{width:100%;font-size:12px;border-collapse:collapse}.gisp td,.gisp th{padding:2px 4px;text-align:left}.gisp tr.sel{background:#d9c27a22}.gisp tr[data-h]{cursor:pointer}
      .gisp ul.ck{list-style:none;padding:0;margin:4px 0;font-size:13px}.gisp pre{font-size:11px;background:#0003;padding:6px;border-radius:6px;white-space:pre-wrap}</style>
      <h2>蜂箱配置圖 <small class="muted">WebGIS 專案 P03・花野</small></h2>
      <p class="lead">米菈：「蜂大約只飛到半徑 9 格（72 px）的花。」點地圖把選取的蜂箱搬過去，表格會用<b>環域（buffer）</b>算每個蜂箱範圍內的花和樹。同一朵花只算給最近的蜂箱。</p>
      <canvas width="${W}" height="${H}"></canvas>
      <table><thead><tr><th>蜂箱</th><th>位置</th><th>花</th><th>樹</th><th>每天產蜜</th></tr></thead><tbody>${rows}</tbody></table>
      <ul class="ck">${ck(chk.placed, `放好 ${cap} 個蜂箱`)}${ck(chk.rich, '每個蜂箱至少 25 朵花（每天 2 罐）')}${ck(chk.apart, `環域不重疊（蜂箱相距至少 ${2 * P.HIVE_R} px）`)}</ul>
      ${note ? `<p class="ok">${esc(note)}</p>` : ''}
      <details class="adv"><summary>這在網頁地圖裡怎麼做</summary><pre>// 和 Turf.js 的做法相同：先做環域，再數落在裡面的點
const zone = turf.buffer(hive, 72, { units: 'px' });     // 遊戲裡用像素
const inside = turf.pointsWithinPolygon(flowers, zone);
hive.properties.flowers = inside.features.length;          // 寫回屬性表</pre><p class="muted">森林蜂蜜：範圍內有 5 棵以上的樹、20 朵以上的花。野花蜂蜜：60 朵以上的花。</p></details>
      <div class="foot"><span class="grow muted">${done ? '已完成：每個蜂箱每天多 1 罐' : '完成後：每個蜂箱每天多 1 罐，世界裡看得到採蜜範圍'}</span>
        <button class="ghost close">關閉</button><button class="ghost" data-save>儲存位置</button><button class="primary" data-done ${chk.ok && !done ? '' : 'disabled'}>${done ? '已完成' : '完成配置'}</button></div></div>`);
    const cv = root.querySelector('canvas'), g = cv.getContext('2d');
    g.fillStyle = '#3c5a32'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#2a3f24'; for (const [x, y] of trees) g.fillRect((x - MEADOW.x0) * K - 2, (y - MEADOW.y0) * K - 2, 4, 4);
    g.fillStyle = '#f0d060'; for (const [x, y] of flowers) g.fillRect((x - MEADOW.x0) * K, (y - MEADOW.y0) * K, 1, 1);
    meas.forEach((h, i) => { const cx = (h.x - MEADOW.x0) * K, cy = (h.y - MEADOW.y0) * K;
      g.strokeStyle = i === sel ? '#ffe08a' : '#ffffffaa'; g.lineWidth = i === sel ? 2 : 1; g.beginPath(); g.arc(cx, cy, P.HIVE_R * K, 0, 6.3); g.stroke();
      g.fillStyle = '#c98a2b'; g.fillRect(cx - 3, cy - 3, 7, 7); g.fillStyle = '#fff'; g.font = '10px sans-serif'; g.fillText(`#${i + 1}`, cx + 5, cy - 4); });
    const ap = s.regional?.placeOf?.('apiary'); if (ap) { g.fillStyle = '#e8e0d0'; g.fillRect((ap.x - MEADOW.x0) * K - 4, (ap.yb - MEADOW.y0) * K - 6, 8, 6); }
    cv.onclick = e => { const b = cv.getBoundingClientRect(), x = Math.round(MEADOW.x0 + (e.clientX - b.left) * (W / b.width) / K), y = Math.round(MEADOW.y0 + (e.clientY - b.top) * (H / b.height) / K);
      const q = snap(x, y); if (!q) { note = '那裡不能放蜂箱（水、岩壁或樹幹）。'; return render(); }
      if (sel >= list.length) list.push({ x: q[0], y: q[1] }); else list[sel] = { x: q[0], y: q[1] };
      note = ''; if (list.length < cap && sel === list.length - 1) sel = list.length; render(); };
    root.querySelectorAll('tr[data-h]').forEach(tr => { tr.onclick = () => { sel = +tr.dataset.h; render(); }; });
    root.querySelector('.close').onclick = () => m.close();
    root.querySelector('[data-save]').onclick = () => { P.setHives(P.assign(list, flowers, trees)); note = '蜂箱搬好了。'; render(); };
    root.querySelector('[data-done]').onclick = () => { P.setHives(P.assign(list, flowers, trees)); if (P.completePlan()) emit('toast', { text: '蜂箱配置完成！每個蜂箱每天多 1 罐蜜，世界裡也看得到蜂的採蜜範圍。' }); render(); };
  }
  if (list.length < cap) sel = list.length;
  render();
}

// ---- P09 ---------------------------------------------------------------------------------------------------------------
const FIELDS = [['planted', '有種東西'], ['watered', '已澆水'], ['ready', '已成熟'], ['crop', '作物']];
export function openFarmQuery() {
  let conds = sites.data('farm').irrigation?.rule || [{ field: 'planted', op: '==', value: 'true' }], note = '', tried = false;
  function render() {
    const live = P.plotRows(), hit = P.runQuery(conds, live), test = P.runQuery(conds, P.TEST_ROWS), done = P.irrigation();
    const pass = tried && test.length === P.TEST_ANSWER.length && P.TEST_ANSWER.every(id => test.includes(id));
    const valueOpts = c => (c.field === 'crop' ? ['小麥', '漿果', '（空）'] : ['true', 'false']).map(v => `<option${v === c.value ? ' selected' : ''}>${v}</option>`).join('');
    const condRow = (c, i) => `<div class="qrow">${i ? '<b>AND</b> ' : ''}<select data-f="${i}">${FIELDS.map(([k, l]) => `<option value="${k}"${k === c.field ? ' selected' : ''}>${l}（${k}）</option>`).join('')}</select>
      <select data-o="${i}"><option${c.op === '==' ? ' selected' : ''}>==</option><option${c.op === '!=' ? ' selected' : ''}>!=</option></select><select data-v="${i}">${valueOpts(c)}</select>${conds.length > 1 ? `<button class="linkbtn" data-x="${i}">移除</button>` : ''}</div>`;
    const table = (rows, mark) => `<table><thead><tr><th>id</th><th>crop</th><th>planted</th><th>watered</th><th>ready</th></tr></thead><tbody>${rows.map(r => `<tr class="${mark.includes(r.id) ? 'hit' : ''}"><td>${r.id}</td><td>${esc(r.crop)}</td><td>${r.planted}</td><td>${r.watered}</td><td>${r.ready}</td></tr>`).join('')}</tbody></table>`;
    const sql = `plots.filter(p => ${conds.map(c => `p.${c.field} ${c.op === '==' ? '===' : '!=='} ${c.field === 'crop' ? `'${c.value}'` : c.value}`).join(' && ')})`;
    mount().open(`<div class="card wide v2 gisp"><style>.gisp table{width:100%;font-size:12px;border-collapse:collapse}.gisp td,.gisp th{padding:2px 4px;text-align:left}.gisp tr.hit{background:#4aa3df33}
      .gisp .qrow{display:flex;gap:6px;align-items:center;margin:3px 0;flex-wrap:wrap}.gisp .qrow select{width:auto;max-width:42%;flex:0 1 auto}.gisp .two{overflow-x:auto}.gisp pre{font-size:11px;background:#0003;padding:6px;border-radius:6px;white-space:pre-wrap}.gisp .two{display:grid;grid-template-columns:1fr 1fr;gap:10px}</style>
      <h2>農地紀錄與自動灌溉 <small class="muted">WebGIS 專案 P09・果樹林</small></h2>
      <p class="lead">禾生：「我想知道每天早上哪幾塊田要澆水。」每塊田是一筆資料（像 GeoJSON 的 properties）。組一個查詢，選出<b>種了東西、還沒澆水、還沒熟</b>的田。</p>
      ${conds.map(condRow).join('')}<div class="row"><button class="ghost" data-add ${conds.length >= 3 ? 'disabled' : ''}>＋ AND 條件</button><button class="primary" data-run>執行查詢</button></div>
      <pre>${esc(sql)}</pre>
      <div class="two"><div><small>測試資料（每種情況各一筆）${tried ? `：選到 ${test.join('、') || '（沒有）'}` : ''}</small>${table(P.TEST_ROWS, tried ? test : [])}</div>
        <div><small>你的田（現在）：選到 ${hit.join('、') || '（沒有）'}</small>${table(live, hit)}</div></div>
      ${tried ? `<p class="${pass ? 'ok' : 'warn'}">${pass ? '✔ 測試資料全部選對：T1、T2 要澆水，其他都不用。' : '✗ 測試資料的結果不對：應該剛好選出 T1、T2（種了、沒澆水、還沒熟）。'}</p>` : ''}
      ${note ? `<p class="ok">${esc(note)}</p>` : ''}
      ${done ? `<details class="adv" open><summary>現在的自動規則</summary><pre>on('07:00', () => {\n  ${esc(sql)}\n    .forEach(p => water(p));\n});</pre></details>` : ''}
      <div class="foot"><span class="grow muted">${done ? '自動灌溉已啟用' : '完成後：每天 07:00 自動澆水（不用再請禾生）'}</span><button class="ghost close">關閉</button>
        <button class="primary" data-done ${pass && !done ? '' : 'disabled'}>${done ? '已啟用' : '變成每天的規則'}</button></div></div>`);
    root.querySelectorAll('[data-f]').forEach(el => { el.onchange = () => { const c = conds[+el.dataset.f]; c.field = el.value; c.value = c.field === 'crop' ? '小麥' : 'true'; tried = false; render(); }; });
    root.querySelectorAll('[data-o]').forEach(el => { el.onchange = () => { conds[+el.dataset.o].op = el.value; tried = false; render(); }; });
    root.querySelectorAll('[data-v]').forEach(el => { el.onchange = () => { conds[+el.dataset.v].value = el.value; tried = false; render(); }; });
    root.querySelectorAll('[data-x]').forEach(el => { el.onclick = () => { conds.splice(+el.dataset.x, 1); tried = false; render(); }; });
    root.querySelector('[data-add]').onclick = () => { conds.push({ field: 'watered', op: '==', value: 'false' }); tried = false; render(); };
    root.querySelector('[data-run]').onclick = () => { tried = true; note = ''; render(); };
    root.querySelector('.close').onclick = () => m.close();
    root.querySelector('[data-done]').onclick = () => { if (P.completeIrrigation(conds.map(c => ({ ...c })))) { note = '規則啟用了！今天乾的田已經澆好，之後每天 07:00 自動澆。'; emit('toast', { text: '自動灌溉啟用：每天 07:00 自動澆水。' }); } render(); };
  }
  render();
}

// ---- V2 Sprint 7.4: 道路選線 (road route selection) — cost surface + least-cost path (core/routeplan.js) -------------------
// At Nora's mapmaker house. Pick a destination, compare the weightings, answer which one keeps the road driest / fells the
// fewest trees (checked against the computed table), then stake the chosen line as dirt road through the normal road layer
// (paid tile by tile; tiles with a tree, rock or building in the way, water and the painted main road are skipped). Like the
// other regional projects it gives no 靈感碎片; the activity text is PROPOSED test content awaiting human review.
import * as RP from '../core/routeplan.js';
import * as ROADS from '../core/roads.js';
let rpSurf = null;
export function openRoutePlan() {
  const s = camp(); if (!s) return;
  rpSurf ||= RP.surface(s.map);
  const S = rpSurf, from = s.map.spawn;
  let dest = RP.DESTS[0].id, pick = 'short', cmp = null, note = '', answered = sites.flag('routeplan');
  const Q = [['driest', '哪一種權重讓路經過的濕地格最少？'], ['greenest', '哪一種權重要砍的樹最少？']];
  let qi = 0, mine = null, mineW = { wWet: 1, wSlope: 0, wTree: 0 }, coded = sites.flag('routecode'); // V2 S8 prep: the programming task
  const COL = { short: '#ff8a5c', dry: '#5cc8ff', flat: '#d0d060', green: '#70e070', mine: '#ffffff' };
  function render() {
    const d = RP.DESTS.find(x => x.id === dest); cmp = RP.compare(S, from, d); if (mine && mine.dest !== dest) mine = null;
    const key = cmp ? RP.answerKey(cmp) : null;
    const xs = [from[0], d.at[0]], ys = [from[1], d.at[1]];
    const x0 = Math.max(0, Math.min(...xs) - 200), x1 = Math.min(S.W * RP.T, Math.max(...xs) + 200), y0 = Math.max(0, Math.min(...ys) - 160), y1 = Math.min(S.H * RP.T, Math.max(...ys) + 160);
    const W = 504, K = W / (x1 - x0), H = Math.round((y1 - y0) * K);
    const rows = Object.entries(RP.PRESETS).map(([k, p]) => { const st = cmp?.[k]?.stats; return `<tr class="${k === pick ? 'sel' : ''}" data-p="${k}"><td><span style="color:${COL[k]}">■</span> ${esc(p.name)}</td><td>${st ? st.lengthPx : '—'}</td><td>${st ? st.wet : '—'}</td><td>${st ? st.trees : '—'}</td><td>${st ? st.climbs : '—'}</td></tr>`; }).join('');
    const [qk, qtext] = Q[qi];
    mount().open(`<div class="card wide v2 gisp"><style>.gisp canvas{width:100%;max-width:${W}px;image-rendering:pixelated;border-radius:6px;display:block;margin:4px 0}
      .gisp table{width:100%;font-size:12px;border-collapse:collapse}.gisp td,.gisp th{padding:2px 4px;text-align:left}.gisp tr.sel{background:#d9c27a22}.gisp tr[data-p]{cursor:pointer}.gisp pre{font-size:11px;background:#0003;padding:6px;border-radius:6px;white-space:pre-wrap}</style>
      <h2>道路選線 <small class="muted">WebGIS 專案・成本面與最小成本路徑</small></h2>
      <p class="lead">諾拉：「路不是畫直線。把每一格『走起來多貴』做成<b>成本面</b>，再找總成本最小的路。權重不同，路就不同。」</p>
      <p>目的地：<select data-d>${RP.DESTS.map(x => `<option value="${x.id}" ${x.id === dest ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>　<span class="muted">起點：營火</span></p>
      <canvas width="${W}" height="${H}"></canvas>
      <table><thead><tr><th>權重</th><th>長度 px</th><th>濕地格</th><th>要砍的樹</th><th>換層</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="muted">${esc(RP.PRESETS[pick].text)}</p>
      <div class="q"><b>比較題：</b>${esc(qtext)} ${Object.entries(RP.PRESETS).map(([k, p]) => `<button class="ghost" data-a="${k}">${esc(p.name)}</button>`).join(' ')}</div>
      ${note ? `<p class="ok">${esc(note)}</p>` : ''}
      <div class="q code"><b>程式任務（一次）：</b>${esc(RP.TASK.text)}${coded ? ' <span class="ok">已完成</span>' : ''}<pre>const w = { wWet: <input data-w="wWet" size="3" value="${mineW.wWet}">, wSlope: <input data-w="wSlope" size="3" value="${mineW.wSlope}">, wTree: <input data-w="wTree" size="3" value="${mineW.wTree}"> };  // 0–10
// 每一步的成本 = 長度 × (1 + w.wWet×濕地 + w.wSlope×換層 + w.wTree×樹)
const path = leastCostPath(costSurface, 營火, 目的地, w);</pre><button class="ghost" data-run>執行</button>${mine ? ` <span class="muted">你的路（白線）：長 ${mine.stats.lengthPx} px、濕地 ${mine.stats.wet}、樹 ${mine.stats.trees}、換層 ${mine.stats.climbs}</span>` : ''}</div>
      <details class="adv"><summary>這在網頁地圖裡怎麼做</summary><pre>// 成本面：每一格的成本 = 1 + 濕地權重×濕 + 爬坡權重×換層 + 砍樹權重×樹
// 最小成本路徑：Dijkstra（8 方向），和 QGIS「最小成本路徑」、pgRouting 的想法相同
const path = leastCostPath(costSurface, camp, lake);   // 回傳格子序列
path.length;  path.filter(c => c.wet).length;          // 寫進屬性表比較</pre></details>
      <div class="foot"><span class="grow muted">${answered ? '比較題已完成。' : '先比較，再回答比較題。'}${coded ? `鋪路：泥土路每格 ${esc(ROADS.costText('dirt'))}，有樹或石頭擋住的格子會跳過。` : '完成程式任務後，才能把整條路線一次鋪成泥土路（一格一格鋪請用「規劃道路」）。'}</span>
        <button class="ghost close">關閉</button><button class="primary" data-lay ${coded && (mine?.route || cmp?.[pick]?.route) ? '' : 'disabled'}>把「${mine ? '你的路' : esc(RP.PRESETS[pick].name)}」鋪成泥土路</button></div></div>`);
    const cv = root.querySelector('canvas'), g = cv.getContext('2d');
    for (let y = Math.floor(y0 / RP.T); y < Math.ceil(y1 / RP.T); y++) for (let x = Math.floor(x0 / RP.T); x < Math.ceil(x1 / RP.T); x++) {
      const i = y * S.W + x; g.fillStyle = !S.pass[i] ? '#22303a' : S.wet[i] ? '#3d5a5a' : S.tree[i] ? '#2d4a26' : ['#4c6a3c', '#5a6a44', '#6a6650', '#7a7462', '#9aa0a8'][Math.max(0, Math.min(4, S.lvl[i]))];
      g.fillRect((x * RP.T - x0) * K, (y * RP.T - y0) * K, RP.T * K + 0.5, RP.T * K + 0.5);
    }
    for (const k of [...Object.keys(RP.PRESETS), 'mine']) { const r = k === 'mine' ? mine?.route : cmp?.[k]?.route; if (!r) continue; g.strokeStyle = COL[k]; g.lineWidth = k === pick ? 3 : 1.5; g.beginPath(); r.cells.forEach(([x, y], n) => { const px = (x * RP.T + 8 - x0) * K, py = (y * RP.T + 8 - y0) * K; n ? g.lineTo(px, py) : g.moveTo(px, py); }); g.stroke(); }
    g.fillStyle = '#fff'; for (const [x, y] of [from, d.at]) g.fillRect((x - x0) * K - 3, (y - y0) * K - 3, 6, 6);
    root.querySelector('[data-d]').onchange = e => { dest = e.target.value; note = ''; render(); };
    root.querySelectorAll('tr[data-p]').forEach(tr => { tr.onclick = () => { pick = tr.dataset.p; render(); }; });
    root.querySelectorAll('[data-a]').forEach(b => { b.onclick = () => {
      if (!key) return; const right = key[qk];
      // ties: any preset with the same value as the best counts as right
      const val = k => cmp[k].stats[{ driest: 'wet', greenest: 'trees' }[qk]], ok = val(b.dataset.a) === val(right);
      if (ok) { note = `答對：「${RP.PRESETS[b.dataset.a].name}」${qk === 'driest' ? `只經過 ${val(b.dataset.a)} 格濕地` : `只要砍 ${val(b.dataset.a)} 棵樹`}，代價是路長 ${cmp[b.dataset.a].stats.lengthPx} px。`; if (qi < Q.length - 1) qi++; else if (sites.setFlag('routeplan')) { answered = true; emit('toast', { text: '道路選線完成：你用成本面比較了不同的路線。' }); } }
      else note = `再看看表格：「${RP.PRESETS[b.dataset.a].name}」是 ${val(b.dataset.a)}，有更少的。`;
      render(); }; });
    root.querySelector('.close').onclick = () => m.close();
    root.querySelectorAll('[data-w]').forEach(i => { i.onchange = () => { mineW[i.dataset.w] = RP.clampW(i.value); }; });
    root.querySelector('[data-run]').onclick = () => {
      root.querySelectorAll('[data-w]').forEach(i => { mineW[i.dataset.w] = RP.clampW(i.value); });
      const res = RP.runWeights(S, from, d, mineW); mine = res ? { ...res, dest } : null;
      if (dest !== RP.TASK.dest) note = mine ? '你的路畫好了（白線）。程式任務要算到果樹林。' : '這組權重找不到路。';
      else { const c = RP.checkTask(mine?.stats, cmp?.short?.stats); note = c.why; if (c.ok && sites.setFlag('routecode')) { coded = true; emit('toast', { text: '程式任務完成：現在可以在選線圖上把整條路線鋪成泥土路。' }); } }
      render(); };
    root.querySelector('[data-lay]').onclick = () => { if (!coded) return; const r = mine?.route || cmp?.[pick]?.route; if (!r) return; const res = layRoute(s, r.cells); note = res; render(); };
  }
  render();
}
// stake a route as dirt road: tile by tile through the road layer (which pays and checks the ground); stops when the money runs out
export function layRoute(s, cells) {
  let laid = 0, main = 0, skip = 0, have = 0, broke = false;
  for (const [tx, ty] of cells) {
    const cx = tx * RP.T + 8, cy = ty * RP.T + 8;
    if (s.mainRoadAt?.(cx, cy) || s.pavedAt?.(cx, cy)) { main++; continue; }
    if (ROADS.kindAtTile(tx, ty)) { have++; continue; }
    if (!ROADS.canPay('dirt')) { broke = true; break; }
    const why = ROADS.lay(tx, ty, 'dirt', s.roadWorld?.why?.(tx, ty, 'dirt') ?? '');
    if (why) skip++; else laid++;
  }
  return `鋪好 ${laid} 格泥土路${main ? `，${main} 格本來就是主幹道` : ''}${have ? `，${have} 格已經有路` : ''}${skip ? `，${skip} 格有東西擋著或是濕地（跳過）` : ''}${broke ? '。錢不夠了，剩下的下次再鋪' : ''}。`;
}
