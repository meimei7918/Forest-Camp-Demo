// 地圖桌: a real Leaflet page that draws what you have surveyed. Everything on it uses the GeoJSON structure and can be copied out.
// FC-FINAL-011: it also shows every survey point's status (surveyed / reachable now / no route / locked), suggests the nearest
// one you can really walk to (walking distance from core/surveyguide.js, which reuses the well-site Dijkstra), lets you mark it
// as your target, and says plainly that the coordinates are local game coordinates, not longitude/latitude.
import { esc, num, modal } from './common.js';
import { HAB } from '../core/habitat.js';
import { levelAt, levelName } from '../core/elevation.js'; // FC-FINAL-015B
import { NAMES as REGION_NAMES, REQ, met } from '../core/regions.js';
import { reachField } from '../core/surveyguide.js';
import { rasterFromScene } from './wellsite.js';
import { layers, straightTiles, TILES_PER_UNIT, CONVENTION, surveyStatusLayer } from '../core/geo.js';
import * as sv from '../core/survey.js';
import { surveyNow, statusText, needText, why, getTarget, setTarget, soonest } from './surveynav.js';
import { unlocked as studyUnlocked } from '../core/studystore.js';
import { emit } from '../core/events.js';

// FC-FINAL-017 Prototype A (諾拉的礦物資訊圖): after the player has fixed the popup bug in the 課程學習站 activity, the map
// table shows both mineral survey datasets. The popup reads BOTH property spellings, which is exactly the fix the activity
// teaches (W06: the MRT layer's "中文站名" vs "name"). Data: content/curriculum/datasets/mineral-survey.json (the real FC-016
// deposits; tools/curriculum/mineral-datasets.mjs).
export const mineralPopup = p => { const name = p.name ?? p['礦點名稱'], size = p.size ?? p['規模']; return `<b>${esc(name ?? '（沒有名稱）')}</b><br>規模：${esc(size ?? '—')}<br><small>來源：${esc(p.source ?? '—')}</small>`; };
async function mineralLayer(L) {
  const d = await (await fetch('content/curriculum/datasets/mineral-survey.json')).json(), g = L.layerGroup();
  for (const [fc, c] of [[d.noraSurvey, '#c9a86a'], [d.oldMiner, '#e07a3a']]) L.geoJSON(fc, { pointToLayer: (f, ll) => L.circleMarker(ll, { radius: f.properties['規模'] === '大' ? 7 : 5, color: '#101810', weight: 1, fillColor: c, fillOpacity: 1 }), onEachFeature: (f, l) => l.bindPopup(mineralPopup(f.properties)) }).addTo(g);
  return g;
}

let loading = null;
function loadLeaflet() {
  if (window.L) return Promise.resolve();
  if (loading) return loading;
  loading = new Promise((ok, no) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'assets/vendor/leaflet/leaflet.css'; document.head.appendChild(css);
    const s = document.createElement('script'); s.src = 'assets/vendor/leaflet/leaflet.js'; s.onload = ok; s.onerror = () => { loading = null; no(new Error('leaflet')); }; document.head.appendChild(s);
  });
  return loading;
}

const COLOR = { open: '#ffd24a', 'no-route': '#e08a3c', locked: '#6b6b6b', island: '#9a7fd1' };

// the exported file: the same layers as before, plus the unsurveyed points with their status, plus how to read the coordinates
export function exportCollection(d, status) {
  return { type: 'FeatureCollection', name: 'forest-camp-map-table', coordinateConvention: { ...CONVENTION },
    features: [...d.survey.features, ...(status?.features || []), ...d.stones.features, ...d.places.features, ...(d.trails?.features || []), ...(d.gates?.features || []), ...(d.locked?.features || []), ...(d.links?.features || [])] };
}

// FC-FINAL-012: the natural-habitat raster (one pixel per map tile), shown only inside regions that are already mapped
function habitatOverlay(L, sc, W, H) {
  const h = sc.habitat, T = sc.map.tile, rows = Math.round(sc.map.height / T);
  if (!h) return L.layerGroup();
  const cv = document.createElement('canvas'); cv.width = h.W; cv.height = rows; const cx = cv.getContext('2d'), im = cx.createImageData(h.W, rows);
  const known = r => r === 4 || sv.has(r);
  for (let y = 0; y < rows; y++) for (let x = 0; x < h.W; x++) {
    const i = y * h.W + x, o = i * 4, c = HAB[h.code[i]].rgb;
    if (!known(sc.regionAtXY(x * T + 4, y * T + 4))) continue;
    im.data[o] = c[0]; im.data[o + 1] = c[1]; im.data[o + 2] = c[2]; im.data[o + 3] = 230;
  }
  cx.putImageData(im, 0, 0);
  return L.imageOverlay(cv.toDataURL('image/png'), [[0, 0], [H, W]], { pane: 'mthab', opacity: 0.85, interactive: false, className: 'mthab' });
}

// FC-FINAL-013: the real ground of the world (the same ground.png the game draws), 1 px per 4 world px, dark where not mapped
function terrainBase(L, sc, W, H) {
  const src = sc.textures.get('ground').getSourceImage(), k = 4, cw = Math.round(sc.map.width / k), ch = Math.round(sc.map.height / k);
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const cx = cv.getContext('2d');
  cx.imageSmoothingEnabled = true; cx.drawImage(src, 0, 0, sc.map.width, sc.map.height, 0, 0, cw, ch);
  // the generated trails, drawn like the game paints them
  cx.strokeStyle = 'rgba(158,128,92,0.95)'; cx.lineWidth = 2.5; cx.lineJoin = 'round';
  for (const t of sc.terrain13?.trails || []) { cx.beginPath(); t.pts.forEach(([x, y], i) => (i ? cx.lineTo(x / k, y / k) : cx.moveTo(x / k, y / k))); cx.stroke(); }
  cx.fillStyle = 'rgba(16,24,18,0.94)';
  const T = 32; for (let y = 0; y < sc.map.height; y += T) for (let x = 0; x < sc.map.width; x += T) { const r = sc.regionAtXY(x + T / 2, y + T / 2); if (!(r === 4 || sv.has(r))) cx.fillRect(x / k, y / k, T / k, T / k); }
  return L.imageOverlay(cv.toDataURL('image/png'), [[0, 0], [H, W]], { pane: 'mthab', interactive: false });
}
const TERRAIN = { 0: '平地', 1: '懸崖／岩壁', w: '水面', b: '橋位' };
// what the map knows about one point: only from the game's own data (no invented elevation or abundance)
function inspect(sc, x, y, fieldOf) {
  const r = sc.regionAtXY(x, y), known = r === 4 || sv.has(r), T = sc.map.tile, tx = Math.floor(x / T), ty = Math.floor(y / T);
  const head = `<b>${esc(REGION_NAMES[r] ?? '')}</b><br><small>座標 [${(x / 100).toFixed(2)}, ${((sc.map.height - y) / 100).toFixed(2)}]・第 ${tx}, ${ty} 格</small>`;
  if (!known) return `${head}<br>還沒測繪：先到這一區的測量點測繪，地圖才會有這裡的資料。`;
  const h = sc.habitat, i = ty * h.W + tx, ch = sc.map.grid[ty]?.[tx];
  const lock = REQ[r] && !met(r) ? '<br>⛔ 這一區你還不能進去（等級或許可不夠）' : '';
  let gate = ''; if (ch === 'b') { const id = Object.entries(sc.sites || {}).find(([, l]) => l.some(e => e.site.cells.some(c => c[0] === ty && c[1] === tx)))?.[0]; if (id) gate = sc.sites[id].opened ? '（已經通了）' : '（還沒蓋好，現在不能走）'; }
  const walk = fieldOf().walk(x, y);
  const lvl = levelAt(sc.map, x, y), lvTxt = `<br>高度：L${lvl} ${esc(levelName(lvl))}（相對高度，不是實測海拔）`; // FC-FINAL-015B
  return `${head}<br>地表：${esc(TERRAIN[ch] || '—')}${gate}${lvTxt}<br>棲地：${esc(h.name(h.code[i]) || '—')}<br>離最近的水：${ch === 'w' ? '就在水上' : `約 ${Math.round(h.wd[i])} 格（直線）`}<br>從營火走過去：${Number.isFinite(walk) ? `約 ${Math.round(walk)} 格` : '現在走不到'}${lock}`;
}

export function initMapTable(root) {
  const m = modal(root); let map = null;
  async function show(e) {
    const sc = window.game?.scene.getScene('camp'); if (!sc?.hero) return;
    if (Number.isInteger(e?.detail?.target)) setTarget(e.detail.target);
    const n = num(sv.count());
    m.open(`<div class="card wide mt"><h2>地圖桌</h2><p class="sub">這是一個真正的 Leaflet 網頁，畫的是你測繪過的地方。資料用 GeoJSON 的格式存，座標是<b>遊戲世界的本地座標</b>（不是真實的經緯度）。已測繪 ${n}／8 區。</p>
      <div class="mtnext say"></div>
      <div class="row"><button class="mtstudy">${studyUnlocked('mineralMap') ? '礦物調查圖層已開啟（右上角圖層選單）' : '🧭 諾拉的礦物資訊圖：幫她修好礦點 Popup（課程學習站）'}</button></div>
      <div id="mtmap" style="height:min(52vh,420px);border-radius:8px;overflow:hidden;background:#101810">載入中…</div>
      <p class="sub mtlegend">記號：<span style="color:#4aa86a">綠框區域</span>＝已畫進地圖（營地一開始就有，其他要測繪）、<span style="color:#e6be46">●</span> 已完成測繪的測量點、未測繪的測量點（空心圈）：<span style="color:${COLOR.open}">◎</span> 現在走得到、<span style="color:${COLOR['no-route']}">◎</span> 區域開放但現在沒有路、<span style="color:#9a9a9a">◎</span> 還不能進去、<span style="color:${COLOR.island}">◎</span> 要穿過石環；<span style="color:#d9b57a">■</span> 營地設施、<span style="color:#7fb3d9">●</span> 界碑、<span style="color:#ff6a6a">●</span> 你；白色實線圈＝你的目標；<span style="color:#8fd0ff">淡藍虛線圈</span>＝離營火的直線範圍（不是步行範圍）。</p>
      <p class="sub mtgislegend">底圖可在右上角切換：「地表」是遊戲實際畫出來的地面（路、水、岩地都看得到），「自然棲地」是 FC-012 的棲地分類；都只顯示已測繪的區域。<span style="color:#e8c48c">虛線</span>＝小徑、<span style="color:#ff7a5a">紅框</span>＝還沒蓋好的橋／落石、<span style="color:#ff7a5a">紅色虛線框</span>＝你還不能進的區域。<b>點地圖上任何一點</b>可以看那裡的地表、棲地、離水多遠、從營火走過去要幾格。野外的「發現」不會畫在地圖上，要自己去找。</p>
      <p class="sub mthablegend">自然棲地（只顯示已測繪的區域；棲地邊界跟玩法區域的方框無關）：${HAB.filter(h => h.key !== 'cliff').map(h => `<span style="display:inline-block;width:9px;height:9px;background:rgb(${h.rgb});margin:0 2px 0 6px;vertical-align:middle"></span>${h.name}`).join('')}</p>
      <label class="sub">離營火<b>直線</b> <b class="rv">150</b> 格內（緩衝圈，只看直線距離，不代表走得到）：<input type="range" class="rad" min="0" max="400" step="10" value="150"></label>
      <p class="sub within"></p>
      <details><summary>所有測量點的狀態</summary><ul class="sub mtall"></ul></details>
      <details><summary>看 GeoJSON（匯出檔預覽：全部測量點的位置與狀態、界碑、設施；已完成測繪 ${n} 個）</summary><pre class="code gj" style="max-height:200px;overflow:auto"></pre></details>
      <details><summary>座標怎麼讀？</summary><ul class="sub">
        <li>x 往東：世界像素 x ÷ 100；y 往北：（地圖高度 − 世界像素 y）÷ 100（螢幕的 y 往下，所以翻過來）。1 單位 = 100 像素 = 12.5 格。</li>
        <li>這是虛構的遊戲世界：檔案用 GeoJSON 的結構，但座標<b>不是</b> WGS84 經緯度，所以不是 RFC 7946 的地理資料，不要疊到真實的底圖上。匯出的檔案裡有一段 <code>coordinateConvention</code> 寫著這件事。</li>
        <li>「直線」是兩點的直線距離；「步行」是沿著你現在能進的區域、繞開水、懸崖、樹、石頭和建築的最短路（Dijkstra）。距離單位都是「格」（1 格 = 8 像素 = 0.08 座標單位）；遊戲沒有真實比例尺，所以不換算成公尺。</li>
        <li>淡藍虛線圈是「直線緩衝圈」：圈內的點離營火的直線距離夠近，但中間可能隔著河或懸崖；真正走得到的範圍要看步行距離。</li></ul></details>
      <div class="row"><button class="cp">複製全部 GeoJSON</button><button class="dl">下載 .geojson</button><button class="close">關閉（Esc）</button></div>
      ${n ? '' : '<p class="say">還沒有測繪紀錄。到野外的測量點（漂浮的黑色石碑）答題，那一區就會畫上來。</p>'}</div>`);
    root.querySelector('.close').onclick = () => { map?.remove(); map = null; m.close(); };
    root.querySelector('.mtstudy').onclick = () => emit('study', { chain: 'A' });
    const rep = surveyNow(); let st = null, tgRing = null; // set once Leaflet has loaded
    const drawNext = () => {
      const t = getTarget(), nx = rep?.next, box = root.querySelector('.mtnext');
      if (!rep) { box.hidden = true; return; }
      if (nx) {
        box.innerHTML = `<b>諾拉：</b>建議下一個測量點：<b>${esc(nx.name)}</b>。${esc(why(nx))}<br>在你的<b>${esc(nx.dir)}</b>方：直線 ${nx.straight} 格；沿著你現在能進的區域<b>步行約 ${nx.walk} 格</b>。
          <div class="row" style="margin-top:6px"><button class="tg">${t === nx.reg ? '已經是你的目標' : '設為目標'}</button>${t !== null ? '<button class="untg">取消目標</button>' : ''}</div>`;
      } else {
        const soon = soonest(rep.list);
        box.innerHTML = `<b>諾拉：</b>現在沒有「走得到、又還沒測繪」的測量點。${soon ? `最快能去的是${esc(soon.name)}：${esc(needText(soon))}。` : ''}${soon?.need?.lv ? '開拓等級在工作台答題、試煉都會累積。' : ''}`;
      }
      const tg = box.querySelector('.tg'); if (tg) tg.onclick = () => { setTarget(nx.reg); drawNext(); drawTarget(); };
      const ut = box.querySelector('.untg'); if (ut) ut.onclick = () => { setTarget(null); drawNext(); drawTarget(); };
    };
    drawNext();
    root.querySelector('.mtall').innerHTML = (rep?.list || []).map(c => `<li>${c.status === 'surveyed' ? '✔' : '○'} ${esc(c.name)}：${esc(statusText(c))}</li>`).join('');
    try { await loadLeaflet(); } catch (e) { root.querySelector('#mtmap').textContent = '地圖元件載入失敗。'; return; }
    const L = window.L, d = layers(sc), box = root.querySelector('#mtmap'); box.textContent = '';
    st = surveyStatusLayer(sc, rep);
    map?.remove();
    map = L.map(box, { crs: L.CRS.Simple, minZoom: 1, maxZoom: 8, zoomSnap: 0.25, attributionControl: false });
    const W = sc.map.width / 100, H = sc.map.height / 100;
    map.fitBounds([[0, 0], [H, W]]);
    map.createPane('mtbg').style.zIndex = 150; map.createPane('mthab').style.zIndex = 300; // background, then habitats, under the vector layers
    L.rectangle([[0, 0], [H, W]], { pane: 'mtbg', color: '#2b3a2b', weight: 1, fillColor: '#16201a', fillOpacity: 1, interactive: false }).addTo(map);
    const pop = (f, l) => l.bindPopup(`<b>${esc(f.properties.name)}</b>${f.properties.text ? `<br>${esc(f.properties.text)}` : ''}<br><small>[${esc(f.geometry.coordinates?.join?.(', ') ?? '')}]</small>`);
    const ptStyle = c => ({ pointToLayer: (f, ll) => L.circleMarker(ll, { radius: 6, color: '#101810', weight: 1, fillColor: c, fillOpacity: 1 }), onEachFeature: pop });
    const byReg = Object.fromEntries((rep?.list || []).map(c => [c.name, c]));
    const base = { '地表（實際地面）': terrainBase(L, sc, W, H).addTo(map), '自然棲地（已測繪區）': habitatOverlay(L, sc, W, H) };
    let field = null; const fieldOf = () => (field ||= reachField(rasterFromScene(sc, { pad: 5, gates: true }), sc.map.spawn, r => r !== 9 && (!REQ[r] || met(r))));
    map.on('click', e => { const x = e.latlng.lng * 100, y = sc.map.height - e.latlng.lat * 100; if (x < 0 || y < 0 || x >= sc.map.width || y >= sc.map.height) return; L.popup().setLatLng(e.latlng).setContent(inspect(sc, x, y, fieldOf)).openOn(map); });
    const lay = {
      '小徑': L.geoJSON(d.trails, { style: { color: '#e8c48c', weight: 2, dashArray: '4 3', opacity: 0.9 }, onEachFeature: (f, l) => l.bindTooltip(`${esc(f.properties.name)} → ${esc(f.properties.to)}`, { sticky: true }) }).addTo(map),
      '橋與落石（通行限制）': L.geoJSON(d.gates, { style: f => ({ color: f.properties.open ? '#8fd08f' : '#ff7a5a', weight: 2, fillOpacity: 0.35, fillColor: f.properties.open ? '#4a8a4a' : '#b33a2a' }), onEachFeature: (f, l) => l.bindTooltip(`${esc(f.properties.name)}：${esc(f.properties.text)}`, { sticky: true }) }).addTo(map),
      '石階與梯子（高度連接）': L.geoJSON(d.links, { pointToLayer: (f, ll) => L.circleMarker(ll, { radius: 4, color: '#f0e0a0', weight: 2, fillColor: '#6a5a3a', fillOpacity: 0.9 }), onEachFeature: (f, l) => l.bindTooltip(`${esc(f.properties.name)}<br><small>${esc(f.properties.from)} ↔ ${esc(f.properties.to)}</small>`) }).addTo(map), // FC-FINAL-015B
      '還不能進的區域': L.geoJSON(d.locked, { style: { color: '#ff7a5a', weight: 2, dashArray: '6 4', fill: false }, interactive: false }).addTo(map),
      '玩法區域（等級／許可範圍）': L.geoJSON(d.regions, { style: f => ({ color: f.properties.surveyed ? '#4aa86a' : '#555', weight: 1, fillColor: f.properties.surveyed ? '#2f6a44' : '#2a2a2a', fillOpacity: f.properties.surveyed ? 0.08 : 0.6 }),
        onEachFeature: (f, l) => l.bindTooltip(`${esc(f.properties.name)}${f.properties.surveyed ? (f.properties.habitats ? `<br><small>${esc(f.properties.habitats)}</small>` : '') : '（未測繪）'}`, { sticky: true }) }).addTo(map),
      '營地設施': L.geoJSON(d.places, { pointToLayer: (f, ll) => L.marker(ll, { icon: L.divIcon({ className: '', html: '<div style="width:9px;height:9px;background:#d9b57a;border:1px solid #101810"></div>', iconSize: [9, 9], iconAnchor: [5, 5] }) }), onEachFeature: pop }).addTo(map),
      '測量點': L.geoJSON(d.survey, ptStyle('#e6be46')).addTo(map),
      '未測繪的測量點': L.geoJSON(st, { pointToLayer: (f, ll) => L.circleMarker(ll, { radius: 6, color: COLOR[f.properties.status] || '#888', weight: 3, fillColor: '#101810', fillOpacity: 0.6 }),
        onEachFeature: (f, l) => { const c = byReg[f.properties.region]; l.bindPopup(`<b>${esc(f.properties.name)}</b><br>${esc(c ? statusText(c) : '')}`); } }).addTo(map),
      '界碑': L.geoJSON(d.stones, ptStyle('#7fb3d9')).addTo(map),
      '你在這裡': L.geoJSON(d.you, ptStyle('#ff6a6a')).addTo(map),
    };
    if (studyUnlocked('mineralMap')) { try { lay['礦物調查（諾拉＋老礦工手記）'] = (await mineralLayer(L)).addTo(map); } catch (e) { /* dataset missing: the rest of the map still works */ } }
    L.control.layers(base, lay, { collapsed: true }).addTo(map);
    function drawTarget() {
      tgRing?.remove(); tgRing = null; const t = getTarget(); if (t === null || !map || !st) return;
      const f = st.features.find(x => x.properties.region === sv.NAMES[t]); if (!f) return;
      tgRing = L.circleMarker([f.geometry.coordinates[1], f.geometry.coordinates[0]], { radius: 12, color: '#fff', weight: 3, fill: false }).bindTooltip(`你的目標：${esc(sv.NAMES[t])}`).addTo(map);
    }
    drawTarget();
    const ring = L.circle([d.camp.geometry.coordinates[1], d.camp.geometry.coordinates[0]], { radius: 150 / TILES_PER_UNIT, color: '#8fd0ff', weight: 1, opacity: 0.8, fill: false, dashArray: '2 5', interactive: false }).addTo(map); // straight-line buffer
    const update = () => {
      const r = +root.querySelector('.rad').value; root.querySelector('.rv').textContent = r;
      ring.setRadius(r / TILES_PER_UNIT); // tiles → local coordinate units (CRS.Simple radius uses the same units as the coordinates)
      const c = d.camp.geometry.coordinates, hit = [...d.survey.features, ...d.stones.features].map(f => ({ f, t: straightTiles(f.geometry.coordinates, c) })).filter(h => h.t <= r);
      root.querySelector('.within').textContent = hit.length ? `直線 ${r} 格內有 ${hit.length} 個（已測繪的測量點、界碑）：${hit.map(h => `${h.f.properties.name} ${Math.round(h.t)} 格`).join('、')}` : `直線 ${r} 格內沒有已測繪的測量點或界碑。`;
    };
    root.querySelector('.rad').oninput = update; update();
    const all = exportCollection(d, st);
    root.querySelector('.gj').textContent = JSON.stringify(all, null, 1).slice(0, 2500) + (JSON.stringify(all).length > 2500 ? '\n…（完整內容請用「複製」或「下載」）' : '');
    root.querySelector('.cp').onclick = () => { const t = JSON.stringify(all, null, 2); (navigator.clipboard?.writeText(t) || Promise.reject()).then(() => { root.querySelector('.cp').textContent = '已複製'; }, () => { root.querySelector('.gj').textContent = t; }); };
    root.querySelector('.dl').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(all, null, 2)], { type: 'application/json' })); a.download = 'forest-camp-local.geojson'; a.click(); };
    setTimeout(() => map?.invalidateSize(), 50);
  }
  window.addEventListener('camp:openmaptable', show);
}
