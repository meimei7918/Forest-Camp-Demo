// FC-FINAL-016: East Valley Lake windows: the abandoned shack, 阿川 (story + fish trade), the broken crossing, 諾拉's crossing
// check (a small network analysis on the live map grid, not a quiz) and the 繪石族 carved landmarks.
import { on, emit } from '../core/events.js';
import { deedOf, deedRegistered } from '../core/opening.js'; // V2 Phase 1: old land deeds (D3)
import * as inv from '../core/inventory.js';
import { ITEMS } from '../core/inventory.js';
import { isOpen } from '../core/world.js';
import { clock } from '../core/clock.js';
import * as lake from '../core/lake.js';
import * as COOP from '../core/coop.js'; // V2 Sprint 8B: X01
import { now as gameNow } from '../core/sites.js';
import * as lore from '../core/lore.js';
import { SELL } from './npc.js';
import { esc, modal, sceneSteps } from './common.js';

const row = (ok, text) => `<li class="${ok ? 'ok' : 'no'}">${ok ? '✔' : '✘'} ${esc(text)}</li>`;
const costRows = c => Object.entries(c).map(([k, n]) => row(inv.count(k) >= n, `${ITEMS[k]} ${inv.count(k)}／${n}`)).join('');
const scene = () => window.game?.scene?.getScene?.('camp');

// ---- 諾拉's crossing check: three candidate lines, measured on the real grid --------------------------------------------
export const BUDGET = 16; // 阿川's salvaged timber covers at most 16 new tiles of deck
export function candidates(sc = scene()) {
  const map = sc?.map, pg = map?.gates?.pier; if (!pg) return [];
  const g = map.grid, T = map.tile, W = g[0].length, H = g.length, wet = (r, c) => g[r]?.[c] === 'w';
  const pierSet = new Set(pg.sites[0].cells.map(([r, c]) => r * W + c));
  const isl = pg.island, ix0 = Math.floor(isl.x0 / T), ix1 = Math.floor(isl.x1 / T), iy0 = Math.floor(isl.y0 / T), iy1 = Math.floor(isl.y1 / T);
  const onIsland = (r, c) => r >= iy0 && r <= iy1 && c >= ix0 && c <= ix1 && g[r][c] === '0';
  // B: a straight line from the west shore north of the dock; C: from the island's south point to the south shore
  const lineRow = r => { let c = Math.floor(2500 / T); while (c < W && !wet(r, c)) c++; const out = []; while (c < W && wet(r, c)) out.push([r, c++]); return { cells: out, lands: onIsland(r, c) }; };
  const lineCol = c => { let r = iy1; while (r > iy0 && !onIsland(r, c)) r--; const top = r; r++; const out = []; while (r < H && wet(r, c)) out.push([r++, c]); return { cells: out, lands: onIsland(top, c) && g[r]?.[c] === '0' }; };
  const B = lineRow(Math.floor(1170 / T)), C = lineCol(Math.floor(2820 / T));
  const list = [
    { id: 'A', name: 'A：接著舊碼頭往東', cells: pg.sites[0].cells, lands: true, note: '從湖邊路盡頭的舊碼頭繼續蓋，前半段已經有木板。' },
    { id: 'B', name: 'B：從北邊湖岸直直往東', cells: B.cells, lands: B.lands, note: '從碼頭北邊的岸邊另起一座新橋。' },
    { id: 'C', name: 'C：從島的南端往南岸', cells: C.cells, lands: C.lands, note: '湖南邊離島最近的岸。' },
  ];
  // network distance (tiles) from the end of the lake road to the cave mouth, with only this candidate's deck walkable
  const start = [Math.floor(1180 / T), Math.floor(2508 / T)], goal = [Math.floor(1214 / T), Math.floor(2880 / T)];
  const walk = cand => { const extra = new Set(cand.cells.map(([r, c]) => r * W + c)), D = new Int32Array(W * H).fill(-1), q = [start[0] * W + start[1]]; D[q[0]] = 0;
    for (let h = 0; h < q.length; h++) { const i = q[h], r = (i / W) | 0, c = i % W; if (r === goal[0] && c === goal[1]) return D[i];
      for (const j of [i - 1, i + 1, i - W, i + W]) { if (j < 0 || j >= W * H || D[j] >= 0) continue; const rr = (j / W) | 0, cc = j % W;
        const ok = extra.has(j) || ((g[rr][cc] === '0' || g[rr][cc] === 'b') && !pierSet.has(j)); if (ok) { D[j] = D[i] + 1; q.push(j); } } }
    return Infinity; };
  for (const c of list) { c.span = Math.max(new Set(c.cells.map(([r]) => r)).size, new Set(c.cells.map(([, k]) => k)).size); // length in tiles (the old dock strip is 3 tiles wide)
     c.route = walk(c); c.fits = c.span <= BUDGET && c.lands; }
  const ok = list.filter(c => c.fits && Number.isFinite(c.route)).sort((a, b) => a.route - b.route);
  for (const c of list) { c.best = c === ok[0];
    c.why = !c.lands ? '這條線的另一端不是島上的陸地。' : c.span > BUDGET ? `要新蓋 ${c.span} 格，超過木料能蓋的 ${BUDGET} 格。` : !c.best ? `蓋得出來，但從湖邊路走到洞口要 ${c.route} 格，比最好的那條遠。` : ''; }
  return list;
}

export function initLake(root) {
  const m = modal(root);
  const card = (title, body, buttons = '') => { m.open(`<div class="card"><h2>${esc(title)}</h2>${body}<div class="row">${buttons}<button class="close">關閉（Esc）</button></div></div>`); root.querySelector('.close').onclick = m.close; };

  function hut() {
    if (lake.st.hut) return fisher();
    const ok = inv.has(lake.HUT_COST);
    card('廢棄的漁寮', `<p class="sub">屋頂塌了一角，門口還掛著一張破漁網。牆上釘著一張字條：「島上的事，問阿川。他搬去河的下游了，房子修好就回來。」</p>
      <p>整修漁寮（材料，加上請阿川搬回來的搬家費）：</p><ul class="req">${costRows(lake.HUT_COST)}</ul>
      <p class="sub">修好以後，阿川會住在這裡：收購新鮮的魚，也知道湖心島和那座斷掉的棧橋的事。</p>`,
      `<button class="go" ${ok ? '' : 'disabled'}>整修漁寮</button>`);
    root.querySelector('.go').onclick = () => { const r = lake.restoreHut(); if (!r.ok) return emit('toast', { text: r.reasons.join(' ') });
      m.close(); emit('toast', { text: '漁寮修好了！過了一會兒，一個戴著黃帽子的老人提著漁網走了過來：「我是阿川。房子修得不錯。」' }); };
  }

  const LINES = [
    ['我是阿川，在這湖邊釣了一輩子的魚。', '島上那個洞？小時候我划船過去過。洞口旁邊有一根刻滿字的石柱，跟野外那些石碑一樣，是繪石族留下的。'],
    ['那座棧橋是我爺爺那一代蓋的，後來被冬天的冰撐斷了。', '要再蓋一次，不能隨便從哪裡下手。去問營地的諾拉，她最會看地圖。'],
    ['棧橋蓋好了，島上的路也就通了。', '洞裡的東西我不懂，聽說要會寫程式才進得去。'],
  ];
  function fisher(tab = 'talk') {
    const s = lake.stage(), line = LINES[s >= 5 ? 2 : s >= 3 && !lake.st.plan ? 1 : 0];
    const tabs = `<div class="tabs">${[['talk', '對話'], ['fish', '賣魚'], ...(s >= 3 ? [['proc', '漁寮加工'], ['coop', '合作']] : []), ['pier', '棧橋']].map(([k, l]) => `<button class="tab${tab === k ? ' on' : ''}" data-t="${k}">${l}</button>`).join('')}</div>`;
    let body = '';
    if (tab === 'talk') body = `<p class="say">${esc(line[0])}</p><p class="say">${esc(line[1])}</p>`;
    if (tab === 'fish') { const o = lake.fishOffer(SELL);
      body = o.lines.length ? `<p class="sub">阿川收新鮮的魚，價錢比營地商人高兩成，每次交易收 ${lake.FEE} 銅幣手續費。</p><ul class="req">${o.lines.map(l => `<li>${esc(ITEMS[l.id])} ×${l.n}　每條 ${l.each}</li>`).join('')}</ul><p>合計 ${o.gross} − 手續費 ${lake.FEE} = <b>${o.net}</b> 銅幣</p><div class="row"><button class="sell">全部賣給阿川</button></div>`
        : `<p class="sub">背包裡沒有魚。釣到魚再來，阿川的收購價比營地商人高兩成（每次交易收 ${lake.FEE} 銅幣手續費）。</p>`; }
    if (tab === 'pier') body = pierHtml();
    // V2 Sprint 8B: 阿川's processing (core/lake.js PROC) and the X01 cooperation (core/coop.js), both once he lives in the hut
    if (tab === 'proc') { const q = lake.procQueue(), ready = q.filter(b => b.at <= gameNow()).length;
      body = `<p class="sub">阿川代工：材料一次扣完，收一點工錢。只用普通魚（孔雀魚、藍鰓太陽魚、橘紋魚、鱸魚），稀有的魚不會被拿去。同時最多 ${lake.PROC_CAP} 批。</p>
        <ul class="req">${Object.entries(lake.PROC).map(([k, R]) => `<li>${esc(R.name)}：${Object.entries(R.need).map(([i, n]) => `${i === 'fish' ? '普通魚' : ITEMS[i]} ×${n}`).join('＋')}＋工錢 ${R.fee} 幣　<button data-proc="${k}" ${q.length >= lake.PROC_CAP ? 'disabled' : ''}>請他做</button></li>`).join('')}</ul>
        <p>正在做：${q.length ? q.map(b => `${esc(ITEMS[b.out])}${b.at <= gameNow() ? '（好了）' : `（約 ${Math.ceil((b.at - gameNow()) / 60)} 小時）`}`).join('、') : '沒有'}</p>
        ${ready ? '<div class="row"><button class="take">拿成品</button></div>' : ''}`; }
    if (tab === 'coop') { const c = COOP.byId.X01, cs = COOP.status(c), need = Object.entries(c.need).map(([k, n]) => `${ITEMS[k] || k} ${Math.min(inv.count(k), n)}/${n}`).join('、');
      body = cs.st === 'done' ? `<p class="ok">《${esc(c.title)}》完成了。從今以後：${esc(c.outcome)}。</p>${sceneSteps(c.scene, { close: false })}`
        : `<p class="sub">《${esc(c.title)}》（${esc(c.cast)}）：阿川想讓祖父的舊竿子再下一次水。${cs.why ? esc(cs.why) + '。' : ''}</p><p>需要：${esc(need)}　→ ${esc(c.result)}（${esc(c.outcome)}）</p><div class="row"><button class="coop" ${cs.st === 'ready' ? '' : 'disabled'}>交付</button></div>`; }
    m.open(`<div class="card wide"><h2>阿川（漁夫）</h2>${tabs}${body}<button class="close">離開（Esc）</button></div>`);
    root.querySelector('.close').onclick = m.close;
    root.querySelectorAll('[data-t]').forEach(b => { b.onclick = () => fisher(b.dataset.t); });
    root.querySelectorAll('[data-proc]').forEach(b => { b.onclick = () => { const r = lake.procStart(b.dataset.proc); emit('toast', { text: r.ok ? r.text : r.why }); fisher('proc'); }; });
    root.querySelector('.take')?.addEventListener('click', () => { const r = lake.procCollect(); emit('toast', { text: r.got.length ? `拿到：${r.got.map(b => `${ITEMS[b.out]} ×${b.n}`).join('、')}${r.left ? '（放不下的先留在漁寮）' : ''}` : '背包和倉庫都放不下了，成品先留在漁寮。' }); fisher('proc'); });
    root.querySelector('.coop')?.addEventListener('click', () => { const r = COOP.complete(COOP.byId.X01); emit('toast', { text: r.ok ? r.text : r.why }); fisher('coop'); });
    root.querySelector('.sell')?.addEventListener('click', () => { const r = lake.sellFish(SELL); if (r.ok) emit('toast', { text: `賣給阿川：得到 ${r.offer.net} 銅幣（已扣手續費 ${lake.FEE}）。` }); fisher('fish'); });
    root.querySelector('.build')?.addEventListener('click', buildPier);
  }

  function pierHtml() {
    if (isOpen('pier')) return '<p class="ok">棧橋已經蓋好了，可以一路走到島上。</p>';
    return `<ul class="req">${row(lake.st.fisher, '修好漁寮，阿川搬回來')}${row(lake.st.plan, '和諾拉在地圖上確認棧橋的路線（找諾拉，選「湖心棧橋」）')}${costRows(lake.PIER_COST)}</ul>
      <p class="sub">材料只在動工時扣一次。棧橋蓋好以後，從碼頭就能走到島上的洞口。</p>
      <div class="row"><button class="build" ${lake.st.fisher && lake.st.plan && inv.has(lake.PIER_COST) ? '' : 'disabled'}>動工</button></div>`;
  }
  function buildPier() {
    const r = lake.buildPier(); if (!r.ok) return emit('toast', { text: r.reasons.join(' ') });
    m.close(); emit('toast', { text: '湖心棧橋蓋好了！木板一路鋪到島上。' });
  }
  function pier() {
    if (isOpen('pier')) return emit('toast', { text: '湖心棧橋：往東走就到島上了。' });
    const intro = lake.st.fisher ? '' : '<p class="sub">棧橋斷在湖中間，只剩幾根木樁。岸邊的漁寮也許有人知道怎麼回事。</p>';
    card('斷掉的棧橋', intro + pierHtml());
    root.querySelector('.build')?.addEventListener('click', buildPier);
  }

  // 諾拉's crossing check
  function plan(picked) {
    if (!lake.st.fisher) return card('湖心棧橋的路線', '<p class="sub">諾拉：「先去東谷湖看看吧。岸邊有間廢棄的漁寮，修好了，住在那裡的人最知道湖的事。」</p>');
    const list = candidates(); if (!list.length) return emit('toast', { text: '讀不到湖的地圖資料。' });
    const done = lake.st.plan;
    const rows = list.map(c => `<li class="rec${picked === c.id ? ' now' : ''}"><div><b>${esc(c.name)}</b><br><small>${esc(c.note)}</small><br>
      <small>新蓋 ${c.span} 格　${c.lands ? '另一端是島上的陸地' : '另一端不是島'}　從湖邊路走到洞口：${Number.isFinite(c.route) ? c.route + ' 格' : '走不到'}</small></div>
      ${done ? (c.best ? '<span class="ok">✔ 選定</span>' : '') : `<button data-pick="${c.id}">選這條</button>`}</li>`).join('');
    const fb = picked ? list.find(c => c.id === picked) : null;
    card('湖心棧橋的路線（和諾拉一起看地圖）', `<p class="sub">諾拉：「蓋橋有兩個條件：阿川的木料最多只夠新蓋 ${BUDGET} 格；蓋好以後，從湖邊路走到洞口要越近越好。這三條線的數字，是我用地圖的格子算出來的（水面一格一格數，路線用最短路徑走一遍）。你來選。」</p>
      <ul class="qs">${rows}</ul>${fb && !fb.best ? `<p class="no">諾拉：「${esc(fb.why)}再看看。」</p>` : ''}${done ? `<p class="ok">路線確定了：${esc(list.find(c => c.best)?.name || '')}。木料夠蓋，走到洞口也最近。去湖邊的斷棧橋動工吧。</p>` : ''}`);
    root.querySelectorAll('[data-pick]').forEach(b => { b.onclick = () => { const r = lake.choosePlan(b.dataset.pick, list);
      if (r.ok) emit('toast', { text: '諾拉：「對，就是這條。前半段的碼頭還能用，省木料，也是去洞口最近的路。」' }); plan(b.dataset.pick); }; });
  }

  function readLore(id) {
    const r = lore.read(id, clock.day); if (!r) return;
    const l = r.lore, rw = Object.entries(l.reward).map(([k, n]) => `${ITEMS[k]} ×${n}`).join('、');
    card(l.name, `<p>${esc(l.text)}</p><p class="sub">線索：${esc(lore.clueFor(l))}</p>${r.first ? `<p class="ok">記進日誌。附近撿到：${esc(rw)}</p>` : '<p class="sub">（已經記在日誌裡了。）</p>'}${(() => { const d = deedOf(l.id); return !d ? '' : r.first ? `<p class="ok">石碑底下壓著一張舊地契殘頁：「${esc(d.name)}」，上面寫著用途「${esc(d.use)}」。帶回營地給莉亞登記。</p>` : deedRegistered(l.id) ? '' : `<p class="sub">這裡的舊地契還沒給莉亞登記。</p>`; })()}<p class="sub">繪石族刻字：${lore.count()}／${lore.LORE.length}</p>`);
  }

  on('interact', ({ id }) => {
    if (id === 'lake:hut') hut(); else if (id === 'lake:pier') pier(); else if (id?.startsWith('lore:')) readLore(id.slice(5));
  });
  on('npc', ({ id }) => { if (id === 'fisher') fisher(); });
  on('lakeplan', () => plan());
}

// the journal's exploration section (ui/hud.js): read landmarks and where the lake story stands; vague clue, no coordinates
export function exploreHtml() {
  const got = lore.LORE.filter(l => lore.has(l.id));
  const s = lake.stage(), LAKE = ['還沒到過東谷湖的碼頭', '看見了湖心島和斷掉的棧橋', '漁寮修好了', '阿川搬來了：去問諾拉棧橋的路線', '路線確定：到斷棧橋動工', '湖心棧橋蓋好了：島上的洞口與石柱'];
  return `<h3>探索紀錄</h3><p class="sub">東谷湖：${esc(LAKE[Math.min(s, 5)])}</p>
    <ul class="steps">${got.map(l => `<li class="ok">✔ ${esc(l.name)}<br><small>${esc(l.where)}</small></li>`).join('') || '<li>還沒有讀過繪石族的刻字。</li>'}</ul>
    <p class="sub">線索：${esc(lore.nextClue())}（${got.length}／${lore.LORE.length}）</p>`;
}
