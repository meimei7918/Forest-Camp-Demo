// FC-FINAL-007 水井選址: Nora's spatial-decision scenario on the map table (諾拉 → 水井選址).
// The player looks at real layers of the camp (water, cliffs, obstacles, facilities), sets a water buffer and a walking
// limit, sees their intersection, inspects any tile by clicking, compares candidates and chooses one. Nora explains the
// trade-offs. All numbers come from src/core/siteplan.js run on the LIVE world (scene.map.grid / biome / scene.coll).
// Nothing is built and nothing is saved: the chosen site lives for this session only (no new save key, no reward).
import { esc, modal } from './common.js';
import { toLL } from '../core/geo.js';
import { NAMES as REGION } from '../core/regions.js';
import * as sv from '../core/survey.js';
import * as sp from '../core/siteplan.js';
import { clock } from '../core/clock.js';
import { on } from '../core/events.js';
import * as pj from '../core/projects.js';
import { checkSite, planState, wellGeom } from '../core/wellplan.js';
import { closeGates } from '../core/surveyguide.js'; // FC-FINAL-011
// FC-FINAL-009: the decision is now a saved PLAN (core/projects.js → sites.well), shown to Lia's well project, checked
// against the live world before construction (liveCheck) and drawn on this map as planned (white ring) or built (blue well).

let loading = null;
function loadLeaflet() { // the same local copy the map table uses (assets/vendor/leaflet), loaded once
  if (window.L) return Promise.resolve();
  if (loading) return loading;
  loading = new Promise((ok, no) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'assets/vendor/leaflet/leaflet.css'; document.head.appendChild(css);
    const s = document.createElement('script'); s.src = 'assets/vendor/leaflet/leaflet.js'; s.onload = ok; s.onerror = () => { loading = null; no(new Error('leaflet')); }; document.head.appendChild(s);
  });
  return loading;
}

const FAC = { board: '公告欄', workbench: '工作台', institute: '研究所', house: '小屋', campfire: '營火', chest: '營地寶箱', 'plot:workshop': '工坊預定地', 'plot:guild': '公會預定地', 'plot:farm': '農地預定地' };
const CRIT = [['area', '在營地範圍'], ['footprint', '3×3 空地'], ['minWater', '離岸夠遠'], ['maxWater', '取水夠近'], ['walk', '步行夠近']];
const LAYER_NAMES = ['地表水', '不能蓋的地方', '水邊緩衝帶', '步行範圍', '適合區（交集）', '營地範圍', '設施', '候選點'];

// session state: what the scenario has done so far (also what geoContext() reports)
const S = { status: 'not-started', steps: { layers: false, params: false, inspect: false, compare: false, decide: false }, params: { ...sp.DEFAULTS }, layers: [], candidates: [], suitable: null, decision: null, opened: 0,
  analysedAt: null, refused: null }; // FC-FINAL-008: game time of the last analysis; the last choice Nora refused (tile + reasons)
// a saved plan comes back as the decision after a reload (the analysis itself is not saved: it is recomputed from the world)
const fromSave = () => { const p = pj.site('well'); return p ? { id: p.id, label: p.label, tile: [...p.tile], fits: p.fits, params: { ...p.params }, summary: [], saved: true } : null; };
S.decision = fromSave(); if (S.decision) { S.status = 'decided'; S.steps.decide = true; }
S.worldChanged = null; // set when the world changes under an earlier analysis (the well was built)
on('sitebuilt', ({ id }) => { if (id === 'well') S.worldChanged = { day: clock.day, what: '水井蓋好了，營地的地形和碰撞變了' }; });
on('gate', ({ id }) => { if (id === 'bridge' || id === 'pass') S.worldChanged = { day: clock.day, what: `${gateName(id)}蓋好了，走得到的範圍變了` }; }); // FC-FINAL-013
export const plannedWell = () => (S.decision ? { label: S.decision.label, tile: [...S.decision.tile], fits: S.decision.fits } : null);

// The live check right before construction: the same analysis as the map, on the world as it is NOW.
export function liveCheck(tile) {
  const sc = window.game?.scene.getScene('camp');
  if (!sc?.map) return { ok: false, reasons: ['遊戲世界還沒準備好。'] };
  const T = sc.map.tile, start = [Math.floor(sc.map.spawn[0] / T), Math.floor(sc.map.spawn[1] / T)];
  const A = sp.analyse(wellRaster(sc), { start, facilities: facilities(sc) });
  const c = checkSite(A, tile);
  // FC-FINAL-013: say WHY a site cannot be reached when the only way there is over a bridge that is not built yet
  if (c.m && c.m.walk === null && closedGates(sc).length) {
    // which unbuilt gate, if it were built, would make the site reachable (one at a time; else all of them together)
    const walkIf = id => { const b = checkSite(sp.analyse(wellRaster(sc, id), { start, facilities: facilities(sc) }), tile); return b.m?.walk ?? null; };
    const ways = closedGates(sc).map(id => [id, walkIf(id)]).filter(([, wk]) => wk !== null).sort((p, q) => p[1] - q[1]);
    let need = ways.length ? [ways[0][0]] : []; // the gate that gives the shortest way there
    if (!need.length) { const b = checkSite(sp.analyse(rasterFromScene(sc), { start, facilities: facilities(sc) }), tile); if (b.m && b.m.walk !== null) need = closedGates(sc); }
    if (need.length) { const k = c.reasons.indexOf('從營火走不到這裡。'); if (k >= 0) c.reasons[k] = `從營火要經過還沒蓋好的${need.map(gateName).join('、')}才走得到；蓋好之後這個井位才能用，或改選一個現在走得到的地方。`; }
  }
  if (c.ok && sc.hero) { // never build on top of the player
    const g = wellGeom(tile, T);
    if (sc.hero.x > g.pad[0] - 6 && sc.hero.x < g.pad[2] + 6 && sc.hero.y > g.pad[1] - 4 && sc.hero.y < g.pad[3] + 8) { c.ok = false; c.reasons.push('你正站在預定地上，先走開一點。'); }
  }
  return { ok: c.ok, reasons: c.reasons, day: clock.day };
}
// none / planned / invalid / built / built-legacy, with the reasons when a planned site no longer works
export function wellStatus(check = true) {
  const plan = pj.site('well'), built = pj.has('well');
  const c = !built && plan && check ? liveCheck(plan.tile) : undefined;
  return { state: planState({ plan, built, check: c }), plan, reasons: c && !c.ok ? c.reasons : [] };
}

// FC-FINAL-010: one short "what next" line per well state, shared by the HUD and the NPC lines. Optional guidance only:
// nothing here is required to play, and it never changes the save.
const COMPASS = ['東', '東南', '南', '西南', '西', '西北', '北', '東北'];
export function wellWhere(tile) {
  const sc = window.game?.scene.getScene('camp'), b = sc?.map?.pois?.board; if (!b || !tile) return '';
  const g = wellGeom(tile), dx = g.x - b[0], dy = g.y - b[1], n = Math.round(Math.hypot(dx, dy) / 8);
  return n < 3 ? '就在公告欄旁邊' : `在公告欄的${COMPASS[((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8]}邊大約 ${n} 格`;
}
export function wellNext() {
  const w = wellStatus(false), t = w.plan?.tile;
  if (w.state === 'none') return { state: w.state, hud: '到諾拉（營火西邊畫地圖的人）那裡選「水井選址」，用地圖幫營地挑井位。' };
  if (w.state === 'planned') return { state: w.state, hud: `井位已記下：格（${t.join(', ')}）。下一步：找莉亞的「營地計畫」，材料夠了就開工。` };
  if (w.state === 'built') return { state: w.state, hud: `水井蓋好了：格（${t.join(', ')}），${wellWhere(t)}。諾拉地圖桌上是藍色「井」。`, day: w.plan.builtDay };
  return { state: w.state, hud: '' };
}

// Read-only summary for Nora's dialogue (FC-FINAL-008). Plain JSON copies only: no scene objects, no save data, no question
// answers. Units are tiles (1 tile = 8 world px); the game has no verified real-world scale.
export function geoContext() {
  const sc = window.game?.scene.getScene('camp');
  const reg = sc?.hero ? sc.regionAtXY(sc.hero.x, sc.hero.y) : null;
  const surveyed = Object.keys(sv.NAMES).filter(r => sv.has(+r)).map(r => sv.NAMES[r]);
  return JSON.parse(JSON.stringify({
    task: { id: 'well-site', title: '水井選址', status: S.status, steps: S.steps },
    region: reg === null ? null : REGION[reg] ?? null,
    surveyed, surveyedCount: sv.count(),
    units: { distance: 'tile', tilePx: 8, note: '1 格 = 8 個世界像素；遊戲沒有經過驗證的真實比例尺' },
    data: { real: ['地形格網（水面、懸崖）', '區域圖', '碰撞框（樹、石頭、建築）', '設施位置', '營火位置'], assumed: ['井要離岸至少幾格、取水不超過幾格', '井台 3×3 格', '營火旁 4 格保留給活動空間'] },
    activeLayers: S.layers, params: S.params,
    candidates: S.candidates.map(c => ({ id: c.id, label: c.label, tile: [c.x, c.y], water: c.m.water, walk: c.m.walk, straight: c.m.straight, open: c.m.open, footprint: c.m.footprint, passes: sp.passes(c.m, S.params),
      detour: c.m.detour ?? null, terrain: c.m.terrain ?? null, blockedBy: c.m.blockedBy ?? null, inCamp: c.m.region === S.params.region, nearest: c.m.nearest ?? null })),
    suitableTiles: S.suitable, decision: S.decision, analysedAt: S.analysedAt, refused: S.refused,
    // FC-FINAL-009: the project's real state (saved plan / built well), and whether the world changed after the analysis
    well: (() => { const w = wellStatus(true); return { status: w.state, tile: w.plan?.tile ?? null, label: w.plan?.label ?? null, fits: w.plan?.fits ?? null, params: w.plan?.params ?? null, builtDay: w.plan?.builtDay ?? null, reasons: w.reasons }; })(),
    worldChanged: S.worldChanged,
  }));
}
window.__geoContext = geoContext;

// FC-FINAL-013: the well planner uses the world as it is NOW — a bridge or pass that is not built yet is a wall, exactly as
// in CampScene and in the survey guide (FC-011). Built wells are never re-checked; unbuilt plans are re-checked live.
export const closedGates = sc => Object.entries(sc.sites || {}).filter(([, l]) => l && !l.opened).map(([id]) => id);
const gateName = id => ({ bridge: '木橋', pass: '山口落石' }[id] || id);
// for the well an unbuilt bridge (or the blocked bridge under the rockfall) is simply river: water, not walkable, and still
// counted as surface water for the water-distance rule (the survey guide's closeGates marks it as a wall instead)
export const wellRaster = (sc, openGate) => {
  const R = rasterFromScene(sc);
  for (const [id, l] of Object.entries(sc.sites || {})) if (l && !l.opened && id !== openGate) for (const e of l) for (const [r, c] of e.site.cells) if (sp.inside(R, c, r)) R.code[r * R.W + c] = sp.CODE.WATER;
  return R;
};

export function rasterFromScene(sc, opt = {}) { // FC-FINAL-011: also used by ui/surveynav.js
  const boxes = [...new Set([...sc.coll.values()].flat())];
  const reserved = (sc.map.objects || []).filter(o => /^plot:/.test(o.tag || '')).map(o => [o.x, o.yb - o.h, o.x + o.w, o.yb]);
  const R = sp.buildRaster({ grid: sc.map.grid, biome: sc.map.biome, tile: sc.map.tile, boxes, reserved, ...(opt.pad === undefined ? {} : { pad: opt.pad }) });
  // FC-FINAL-011 (opt-in, survey guide only; the well planner keeps its FC-008 behaviour): a gate that is still closed (unbuilt
  // bridge, rockfall) is a solid wall in CampScene, but its cells are 'b' and siteplan.walkable treats 'b' as always walkable.
  // Mark those cells as plain obstacles. opt.openGate leaves one gate open ("what if it were built", used only to name it).
  if (opt.gates) for (const [id, list] of Object.entries(sc.sites || {})) if (list && !list.opened && id !== opt.openGate) closeGates(R, list.map(e => e.site));
  return R;
}
function facilities(sc) {
  const T = sc.map.tile;
  const list = (sc.map.objects || []).filter(o => FAC[o.tag]).map(o => ({ name: FAC[o.tag], x: Math.floor((o.x + (o.w || 0) / 2) / T), y: Math.floor((o.yb - 1) / T) }));
  const w = pj.has('well') && pj.site('well'); // the built well is a facility too (legacy wells have no recorded place)
  if (w && w.status === 'built') list.push({ name: '水井', x: w.tile[0], y: w.tile[1] });
  return list;
}

export function initWellSite(root) {
  const m = modal(root); let map = null;
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && map && root.hidden) { map.remove(); map = null; } });
  // Phaser captures the arrow keys on window (and cancels them), so a focused slider would never move: keep those keys here
  root.addEventListener('keydown', e => { if (e.target.matches?.('input[type=range]') && /^(Arrow|Home$|End$|Page)/.test(e.key)) e.stopPropagation(); });

  async function show() {
    const sc = window.game?.scene.getScene('camp'); if (!sc?.hero) return;
    S.opened++; if (S.status === 'not-started') S.status = 'exploring';
    m.open(`<div class="card ws"><h2>水井選址・諾拉的地圖桌</h2>
      <p class="say">諾拉：「營地想挖一口井（就是莉亞營地計畫裡的那口）。井要靠近水，但不能貼著岸邊；離營火要近，大家才方便提水；還要有一塊 3×3 格的平地。哪裡最好？光用眼睛看會吵不完，我們用地圖來算。」</p>
      <p class="sub wsstate"></p><ol class="wsteps"></ol>
      <div class="wsgrid"><div id="wsmap">載入中…</div>
      <div class="wsside">
        <label class="sub">離岸至少 <b class="v1"></b> 格（太近容易淹水、岸邊鬆）<input type="range" class="p1" min="0" max="10" step="1"></label>
        <label class="sub">離水最多 <b class="v2"></b> 格（取水的距離）<input type="range" class="p2" min="4" max="40" step="1"></label>
        <label class="sub">從營火走過去最多 <b class="v3"></b> 格<input type="range" class="p3" min="5" max="120" step="5"></label>
        <p class="sub hit"></p>
        <p class="sub">在地圖上點任何一格，就能檢查那裡（會變成「你的點」）。</p>
        <p class="sub">記號：A／B／C 候選點、★ 你點的格、<b>白色虛線圈</b>＝預定井位（還沒蓋）、<b>藍色方塊「井」</b>＝已經蓋好的水井。</p>
        <div class="insp say" hidden></div>
      </div></div>
      <h3>比較候選地點</h3><div class="cmp"></div>
      <div class="row"><button class="go" disabled>就選這裡</button><button class="ask" title="關掉地圖，到「向諾拉請教」討論這次的分析">問諾拉這個結果</button><button class="close">關閉（Esc）</button></div>
      <div class="verdict"></div>
      <details><summary>資料從哪裡來？哪些是假設？</summary><ul class="sub">
        <li><b>遊戲真實資料</b>：地形格網（每格 8×8 像素：水面、懸崖、空地）、區域圖（區域 C 是營地）、所有碰撞框（樹、石頭、建築，砍掉的樹不算）、設施與營火的位置。</li>
        <li><b>教學假設</b>：「離岸至少幾格」「取水最多幾格」「井台 3×3 格」「營火旁 4 格留給大家活動」。遊戲裡沒有地下水、土壤、高程資料，所以不拿這些來算。</li>
        <li><b>單位</b>：距離都用「格」（1 格 = 8 個世界像素）。遊戲沒有經過驗證的真實比例尺，所以不換算成公尺。</li></ul></details>
      <details><summary>這裡用到的 GIS 觀念</summary><ul class="sub">
        <li><b>柵格（raster）</b>：地圖切成一格一格，每格記一個值（是不是水、離水多遠）。</li>
        <li><b>緩衝區（buffer）</b>：「離水 a～b 格之間」就是把水面往外擴出的一圈帶狀範圍。這裡用距離轉換（distance transform）一次算出每一格離最近水面的距離。</li>
        <li><b>網路距離 vs 直線距離</b>：直線是 <code>Math.hypot(dx, dy)</code>；步行距離要繞過水和障礙，用最短路徑（Dijkstra）一格一格擴出去。兩者的比值就是「繞路比」。</li>
        <li><b>疊圖分析（overlay / 交集）</b>：每個條件都是一張「是／否」圖，全部重疊後都是「是」的格子，就是適合區。改一個條件，答案就跟著變。</li></ul></details>
      <style>.modal .card.ws{width:min(980px,96vw)}.ws .wsgrid{display:grid;grid-template-columns:minmax(0,1fr) 240px;gap:10px}@media(max-width:720px){.ws .wsgrid{grid-template-columns:1fr}}
      .ws #wsmap{height:min(56vh,440px);border-radius:8px;overflow:hidden;background:#101810}.ws .wsside input{width:100%}.ws .wspx{image-rendering:pixelated}
      .ws table{width:100%;border-collapse:collapse;font-size:13px}.ws td,.ws th{border-bottom:1px solid #ffffff22;padding:3px 4px;text-align:center}.ws th{font-weight:600;opacity:.8}.ws td.l{text-align:left}
      .ws .y{color:#9fd9a6}.ws .n{color:#f29a8a}.ws .wsteps{display:flex;flex-wrap:wrap;gap:4px 22px;padding-left:18px;font-size:13px;margin:4px 0}.ws .wsteps li{margin-left:4px}.ws .wsteps li.ok{color:#9fd9a6}
      .ws .pin{background:#f2d98a;color:#1d241d;border:2px solid #1d241d;border-radius:50%;width:20px;height:20px;line-height:16px;text-align:center;font-weight:700;font-size:12px}.ws .pin.me{background:#ff8a6a}.ws .pin.pick{outline:3px solid #fff}.ws .pin.built{background:#5aa9e6;color:#fff;border-radius:4px;width:22px;height:22px;line-height:18px}</style></div>`);
    const $ = s => root.querySelector(s);
    const stateLine = () => { const w = wellStatus(false); $('.wsstate').textContent = w.state === 'built' ? `水井已經蓋在格（${w.plan.tile.join(', ')}）：地圖上藍色的「井」。` : w.state === 'built-legacy' ? '水井早就蓋好了（那時還沒有記錄位置）。' : w.plan ? `目前的預定井位：格（${w.plan.tile.join(', ')}）${w.plan.label}——只是規劃，還沒蓋。下一步：到營火北邊的公告欄找莉亞，在「營地計畫」開工（材料夠了才能蓋）。` : '還沒有預定井位。調條件、比較 A／B／C，選好後按「就選這裡」記下來（不會馬上蓋）。'; };
    stateLine();
    $('.close').onclick = () => { map?.remove(); map = null; m.close(); };
    // FC-FINAL-010: straight to Nora's free-text chat (ui/people.js listens); the chat has a 「水井選址」 tab to come back
    $('.ask').onclick = () => { map?.remove(); map = null; m.close(); window.dispatchEvent(new CustomEvent('camp:norachat')); };
    const steps = () => {
      const L = [['layers', '開關圖層看看'], ['params', '調整條件（緩衝區、步行範圍）'], ['inspect', '在地圖上點一格檢查'], ['compare', '在表格裡挑一個候選'], ['decide', '做決定']];
      $('.wsteps').innerHTML = L.map(([k, t]) => `<li class="${S.steps[k] ? 'ok' : ''}">${S.steps[k] ? '✔ ' : ''}${t}</li>`).join('');
    };
    steps();
    try { await loadLeaflet(); } catch (e) { $('#wsmap').textContent = '地圖元件載入失敗。'; return; }
    if (root.hidden) return;

    // ---- analysis on the live world ------------------------------------------------------------------------------------
    const T = sc.map.tile, Hpx = sc.map.height;
    const r = wellRaster(sc); // FC-FINAL-013: closed gates are walls
    const A = sp.analyse(r, { start: [Math.floor(sc.map.spawn[0] / T), Math.floor(sc.map.spawn[1] / T)], facilities: facilities(sc) });
    S.analysedAt = { day: clock.day, minutes: Math.floor(clock.minutes) }; S.worldChanged = null; // a fresh analysis of the current world // the world can change later (trees felled …)
    let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1; // the camp region's extent, plus a margin of context
    for (let i = 0; i < r.region.length; i++) if (r.region[i] === S.params.region) { const x = i % r.W, y = (i - x) / r.W; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const camp = [x0, y0, x1, y1]; const M = 6;
    x0 = Math.max(0, x0 - M); y0 = Math.max(0, y0 - M); x1 = Math.min(r.W - 1, x1 + M); y1 = Math.min(r.H - 1, y1 + M);
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    const ll = (tx, ty) => { const [lng, lat] = toLL(tx * T, ty * T, Hpx); return [lat, lng]; }; // tile corner -> Leaflet [lat, lng] (map-table CRS)
    const cellLL = (tx, ty) => ll(tx + 0.5, ty + 0.5);
    const bounds = [ll(x0, y1 + 1), ll(x1 + 1, y0)];

    const L = window.L, box = $('#wsmap'); box.textContent = '';
    map?.remove();
    map = L.map(box, { crs: L.CRS.Simple, minZoom: 3, maxZoom: 9, zoomSnap: 0.25, attributionControl: false });
    map.fitBounds(bounds);
    // base map: the game's own ground image, cropped to this area (drawn locally, nothing leaves the browser)
    try {
      const g = sc.textures.get('ground').getSourceImage(), c = document.createElement('canvas'), k = 0.5;
      c.width = Math.round(w * T * k); c.height = Math.round(h * T * k);
      c.getContext('2d').drawImage(g, x0 * T, y0 * T, w * T, h * T, 0, 0, c.width, c.height);
      L.imageOverlay(c.toDataURL(), bounds, { interactive: false }).addTo(map);
    } catch (e) { /* no base image: the layers still work */ }
    const paint = (fn) => { // one pixel per tile
      const c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d'), img = ctx.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const col = fn((y + y0) * r.W + x + x0); if (!col) continue; const o = (y * w + x) * 4; img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = col[3]; }
      ctx.putImageData(img, 0, 0); return c.toDataURL();
    };
    const ov = (url, on) => { const l = L.imageOverlay(url, bounds, { className: 'wspx', interactive: false }); if (on) l.addTo(map); return l; };
    const water = ov(paint(i => (sp.isWater(r, i) ? [70, 150, 230, 200] : null)), true);
    const nogo = ov(paint(i => (r.code[i] === 1 ? [40, 30, 30, 170] : r.resv[i] ? [200, 150, 90, 120] : r.obst[i] && r.code[i] === 0 ? [150, 60, 60, 120] : null)), false);
    const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
    const band = ov(BLANK, false), walkL = ov(BLANK, false), fit = ov(BLANK, true);
    const campBox = L.rectangle([ll(camp[0], camp[3] + 1), ll(camp[2] + 1, camp[1])], { color: '#f2d98a', weight: 2, fill: false, dashArray: '6 4', interactive: false }).addTo(map);
    const facL = L.layerGroup(A.facilities.map(f => L.circleMarker(cellLL(f.x, f.y), { radius: 5, color: '#101810', weight: 1, fillColor: '#d9b57a', fillOpacity: 1 }).bindTooltip(esc(f.name)))).addTo(map);
    const candL = L.layerGroup().addTo(map);
    const lay = { 地表水: water, 不能蓋的地方: nogo, 水邊緩衝帶: band, 步行範圍: walkL, '適合區（交集）': fit, 營地範圍: campBox, 設施: facL, 候選點: candL };
    L.control.layers(null, lay, { collapsed: false }).addTo(map);
    const syncLayers = () => { S.layers = LAYER_NAMES.filter(n => map.hasLayer(lay[n])); };
    map.on('overlayadd overlayremove', () => { S.steps.layers = true; syncLayers(); steps(); });
    syncLayers();

    // ---- parameters: buffer band, walking limit, and their intersection --------------------------------------------------
    const P = S.params, p1 = $('.p1'), p2 = $('.p2'), p3 = $('.p3');
    p1.value = P.minWater; p2.value = P.maxWater; p3.value = P.maxWalk;
    let pick = null;
    const recompute = () => {
      P.minWater = +p1.value; P.maxWater = Math.max(+p2.value, P.minWater + 1); p2.value = P.maxWater; P.maxWalk = +p3.value;
      $('.v1').textContent = P.minWater; $('.v2').textContent = P.maxWater; $('.v3').textContent = P.maxWalk;
      band.setUrl(paint(i => (A.wd[i] >= P.minWater && A.wd[i] <= P.maxWater && !sp.isWater(r, i) ? [60, 200, 200, 110] : null)));
      walkL.setUrl(paint(i => (A.walk[i] <= P.maxWalk ? [240, 210, 90, 90] : null)));
      const s = sp.suitable(A, P); S.suitable = s.count;
      fit.setUrl(paint(i => (s.mask[i] ? [90, 220, 110, 190] : null)));
      $('.hit').innerHTML = s.count ? `符合全部條件的井位：<b>${s.count}</b> 格（綠色）` : '<span class="n">沒有任何一格同時符合全部條件。</span>放寬一個條件試試。';
      base = suggestNow(); // A / B / C follow the current conditions
      if (pick && pick.id !== '你') pick = base.find(c => c.id === pick.id) || null;
      table();
    };

    // ---- candidates: Nora's three (from the data) + the player's own clicked tile ---------------------------------------
    const suggestNow = () => sp.suggest(A, P).map(c => ({ ...c, m: sp.measure(A, c.x, c.y) }));
    let base = suggestNow();
    let mine = S.candidates.find(c => c.id === '你');
    if (mine) mine = { ...mine, m: sp.measure(A, mine.x, mine.y) }; // re-measured: the world may have changed
    const all = () => [...base, ...(mine ? [mine] : [])];
    const pins = () => {
      candL.clearLayers();
      for (const c of all()) {
        const icon = L.divIcon({ className: '', html: `<div class="pin${c.id === '你' ? ' me' : ''}${pick === c ? ' pick' : ''}">${c.id === '你' ? '★' : c.id}</div>`, iconSize: [20, 20], iconAnchor: [10, 10] });
        L.marker(cellLL(c.x, c.y), { icon }).bindTooltip(`${esc(c.label)}（${c.x}, ${c.y}）`).on('click', () => choose(c)).addTo(candL);
      }
      const ws = pj.site('well'), built = pj.has('well') && ws?.status === 'built';
      if (built) L.marker(cellLL(...ws.tile), { icon: L.divIcon({ className: '', html: '<div class="pin built">井</div>', iconSize: [22, 22], iconAnchor: [11, 11] }), zIndexOffset: 1000 }).bindTooltip(`已建成的水井（${ws.tile[0]}, ${ws.tile[1]}）`).addTo(candL);
      else if (S.decision) L.circle(cellLL(...S.decision.tile), { radius: 0.12, color: '#fff', weight: 2, dashArray: '4 3', fill: false }).bindTooltip(`預定井位（還沒蓋）${S.decision.tile.join(', ')}`).addTo(candL);
    };
    function table() {
      const list = all(); S.candidates = list.map(c => ({ id: c.id, label: c.label, x: c.x, y: c.y, m: c.m }));
      const yn = b => (b ? '<span class="y">✔</span>' : '<span class="n">✘</span>');
      $('.cmp').innerHTML = `<table><tr><th></th><th class="l">候選</th><th>格座標</th><th>離水</th><th>步行</th><th>直線</th><th>繞路比</th><th>周圍空地</th><th>最近設施</th>${CRIT.map(([, t]) => `<th>${t}</th>`).join('')}</tr>
        ${list.map((c, k) => { const q = sp.passes(c.m, P); return `<tr><td><input type="radio" name="wsc" value="${k}" ${pick === c ? 'checked' : ''}></td><td class="l"><b>${c.id === '你' ? '★' : c.id}</b> ${esc(c.label)}</td><td>${c.x}, ${c.y}</td><td>${c.m.water ?? '—'}</td><td>${c.m.walk ?? '到不了'}</td><td>${c.m.straight ?? '—'}</td><td>${c.m.detour ?? '—'}</td><td>${c.m.open}%</td><td>${c.m.nearest ? `${esc(c.m.nearest.name)} ${c.m.nearest.dist}` : '—'}</td>${CRIT.map(([k2]) => `<td>${yn(q[k2])}</td>`).join('')}</tr>`; }).join('')}</table>
        <p class="sub">距離單位都是「格」。A、B、C 是依你現在的條件從資料裡算出來的；改了條件或砍了樹，它們可能會換位置。</p>`;
      root.querySelectorAll('input[name=wsc]').forEach(el => { el.onchange = () => choose(list[+el.value]); });
      $('.go').disabled = !pick; pins();
    }
    function choose(c) { pick = c; S.steps.compare = true; steps(); table(); }
    const inspect = (tx, ty) => {
      const mm = sp.measure(A, tx, ty), q = sp.passes(mm, P);
      $('.insp').hidden = false;
      $('.insp').innerHTML = mm.outside ? '地圖外面。' : `<b>（${tx}, ${ty}）${esc(mm.terrain)}・${esc(REGION[mm.region] ?? '—')}</b><br>離地表水 ${mm.water ?? '—'} 格・步行 ${mm.walk ?? '到不了'} 格・直線 ${mm.straight} 格<br>周圍空地 ${mm.open}%${mm.blockedBy ? `・<span class="n">${esc(mm.blockedBy)}</span>` : ''}<br>${CRIT.map(([k, t]) => `${q[k] ? '✔' : '✘'}${t}`).join('　')}`;
      mine = { id: '你', label: '你的點', why: '你在地圖上點的', x: tx, y: ty, m: mm };
      S.steps.inspect = true; steps(); choose(mine);
    };
    map.on('click', e => { const [lng, lat] = [e.latlng.lng, e.latlng.lat]; inspect(Math.floor(lng * 100 / T), Math.floor((Hpx - lat * 100) / T)); });
    [p1, p2, p3].forEach(el => { el.oninput = () => { S.steps.params = true; steps(); recompute(); }; });
    recompute();

    // ---- the decision ---------------------------------------------------------------------------------------------------
    $('.go').onclick = () => {
      if (!pick) return;
      if (pj.has('well')) { // no relocation in this version: the analysis can still be explored, but the built well stays
        const ws = pj.site('well');
        $('.verdict').innerHTML = `<div class="say"><b>諾拉：</b>「水井已經蓋好了${ws?.status === 'built' ? `，就在格（${ws.tile.join(', ')}）` : ''}。現在的分析可以當練習，看看別的位置有什麼取捨，但不會把井搬走。」</div>`;
        return;
      }
      const j = sp.judge(pick, all(), P);
      $('.verdict').innerHTML = `<div class="say"><b>諾拉：</b>${j.buildable ? `「好，${esc(pick.label)}（${pick.x}, ${pick.y}）。我們來看看它的根據——」` : '「等等，這一格不行——」'}<ul>${j.lines.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
        ${j.buildable ? `<p class="sub">我把它標成「預定井位」了（白色虛線圈），也記在營地的計畫裡，存檔後還在。這只是規劃，還沒有開工：要真的蓋，請到莉亞那裡的「營地計畫」，材料夠了就能在這裡開工。開工前會再檢查一次這塊地。換條件、換位置，都可以再決定一次。</p>` : ''}</div>`;
      if (!j.buildable) { S.refused = { id: pick.id, label: pick.label, tile: [pick.x, pick.y], reasons: j.lines }; return; }
      S.refused = null;
      S.decision = { id: pick.id, label: pick.label, tile: [pick.x, pick.y], fits: j.fits, params: { ...P }, summary: j.lines };
      pj.planSite('well', { id: pick.id, label: pick.label, tile: [pick.x, pick.y], fits: j.fits, params: { ...P }, day: clock.day }); // saved plan, not a build
      S.steps.decide = true; S.status = 'decided'; steps(); pins(); stateLine();
    };
    if (S.decision) pick = all().find(c => c.x === S.decision.tile[0] && c.y === S.decision.tile[1]) || null;
    table();
    setTimeout(() => map?.invalidateSize(), 50);
  }
  window.addEventListener('camp:openwellsite', show);
}
