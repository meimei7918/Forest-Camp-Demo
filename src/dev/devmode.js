// FC-FINAL-015B developer exploration mode, for manual world inspection only.
// Loaded by main.js only when src/dev/devguard.js activated it (?dev=1 on a local host); storage is then an in-memory
// copy, so nothing done here (or by the game while testing) reaches the real save. Every override below is temporary,
// lives in this page only and is off again after a reload. Nothing here grants regions, builds gates or writes records.
//
// Keys (ignored while typing in a text field):
//   Shift (hold)  move 3x faster          N  no-clip on/off            U  unrestricted region access on/off
//   O or F8       collision overlay       I or F9  day / night         P  freeze / unfreeze the clock
//   + / -         zoom in / out           0  default zoom              `  collapse / expand the panel
//   Ctrl + click  teleport to the clicked map point
// F6, F7 and F10 are not used: browsers take them (address bar, caret browsing, menu bar).
import { NAMES as REGION_NAMES, setDevOpen, allowed } from '../core/regions.js';
import { clock, freeze, hhmm } from '../core/clock.js';
import { isNight } from '../core/weather.js';
import { levelAt, levelName } from '../core/elevation.js';
import * as sp from '../core/siteplan.js';
import { rasterFromScene } from '../ui/wellsite.js';
import { lineup } from './lineup.js';

const FAST = 3, ZOOMS = [0.5, 1, 1.5, 2, 2.5, 3, 4], DEFAULT_ZOOM = 2.5;
const TERRAIN = { 0: '平地', 1: '懸崖／岩壁', w: '水面', b: '橋位' };
const st = { fast: false, noclip: false, open: false, overlay: false, zoom: DEFAULT_ZOOM, collapsed: false, msg: '' };
let game = null, panel = null, ui = {};
const camp = () => { const s = game?.scene.getScene('camp'); return s && s.map && s.hero ? s : null; };
const say = m => { st.msg = m; clearTimeout(say.t); say.t = setTimeout(() => { st.msg = ''; }, 3500); };

// ---- movement: fast and no-clip are applied after the scene's own update, every frame ---------------------------------------
function hook(S) {
  if (S.__devHooked) return; S.__devHooked = true;
  const onPost = () => {
    const b = S.hero?.body; if (!b) return;
    b.checkCollision.none = st.noclip;
    if (st.fast && !S.locked && !S.climbing) b.velocity.scale(FAST);
    S.devZoom = st.zoom;
  };
  S.events.on('postupdate', onPost);
  // V2 Sprint 7.4: also drop the handler (it stayed on the scene's emitter across restarts, so fast mode multiplied the speed)
  S.events.once('shutdown', () => { S.__devHooked = false; S.events.off('postupdate', onPost); });
  S.input.on('pointerdown', p => { if (p.event?.ctrlKey) teleport(Math.round(p.worldX), Math.round(p.worldY), '點選位置'); });
}

// nearest tile the hero can really stand on: walkable in the collision raster (cliffs, water, closed gates, colliders)
// and part of a sizeable open area, so a dropped no-clip never leaves the player in a pocket or inside a rock ring
function nearestValid(S, x, y) {
  const R = rasterFromScene(S, { pad: 5, gates: true }), T = S.map.tile, W = R.W, H = R.H, N = W * H;
  const big = i => { const seen = new Set([i]), q = [i]; while (q.length && seen.size < 300) { const c = q.pop(), cx = c % W; for (const d of [1, -1, W, -W]) { const j = c + d; if (j < 0 || j >= N || seen.has(j) || (d === 1 && cx === W - 1) || (d === -1 && cx === 0) || !sp.walkable(R, j)) continue; seen.add(j); q.push(j); } } return seen.size >= 300; };
  const sx = Math.max(0, Math.min(W - 1, Math.floor(x / T))), sy = Math.max(0, Math.min(H - 1, Math.floor(y / T)));
  for (let r = 0; r < 120; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const tx = sx + dx, ty = sy + dy; if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue;
    const i = ty * W + tx, px = tx * T + 4, py = ty * T + 4;
    if (sp.walkable(R, i) && !S.blocked(px, py, 5) && big(i)) return { x: px, y: py };
  }
  return { x: S.map.spawn[0], y: S.map.spawn[1] };
}
function settle(S, why) {
  const h = S.hero, p = nearestValid(S, h.x, h.y);
  if (Math.hypot(p.x - h.x, p.y - h.y) > 1) { h.body.reset(p.x, p.y); h.setVelocity(0, 0); S.safe = { x: p.x, y: p.y }; say(`${why}：移到最近可走的位置 (${p.x}, ${p.y})`); }
  else say(why);
}

// ---- toggles -----------------------------------------------------------------------------------------------------------------------
const T = {
  // DEMO 2026-12-14: recording helper. Only exists in dev mode, whose saves live in memory (devguard). Gives the materials a
  // fresh game would gather in its first in-game days so the 花野溫室 restoration can be shown in a short video.
  async demokit() {
    const inv = await import('../core/inventory.js');
    const kit = { coin: 450, wood: 16, stone: 10, branch: 10, flower: 8, herb: 4 };
    for (const [k, n] of Object.entries(kit)) inv.add(k, n);
    const m = document.querySelector('#devpanel .msg'); if (m) m.textContent = '示範包：' + Object.entries(kit).map(([k, n]) => `${inv.ITEMS[k] || k}×${n}`).join('、');
  },
  noclip() { const S = camp(); st.noclip = !st.noclip; if (S && !st.noclip) settle(S, '穿牆關閉'); else say(st.noclip ? '穿牆開啟：可穿過樹、岩石、建築、懸崖與水' : '穿牆關閉'); },
  open() {
    const S = camp(); st.open = !st.open; setDevOpen(st.open);
    if (st.open) return say('區域限制暫時解除（不存檔、不解鎖進度）');
    if (S && !allowed(S.region)) { const p = nearestValid(S, S.map.spawn[0], S.map.spawn[1]); S.hero.body.reset(p.x, p.y); S.safe = { x: p.x, y: p.y }; say('區域限制恢復：你在未開放的區域，已送回營火'); }
    else say('區域限制恢復');
  },
  async overlay() {
    const S = camp(); if (!S) return; st.overlay = !st.overlay;
    if (st.overlay && !S.collDebug) { const m = await import('../world/colldebug.js'); S.collDebug = m.drawCollision(S); }
    S.collDebug?.setVisible?.(st.overlay); say(st.overlay ? '碰撞圖層開啟' : '碰撞圖層關閉');
  },
  async refreshOverlay() { const S = camp(); if (!S) return; S.collDebug?.destroy?.(); S.collDebug = null; st.overlay = false; await T.overlay(); },
  daynight() { clock.minutes = isNight() ? 600 : 1380; say(isNight() ? '切到夜晚 23:00' : '切到白天 10:00'); },
  freeze() { freeze.on = !freeze.on; say(freeze.on ? '時間暫停' : '時間繼續'); },
  lineup() { const S = camp(); if (S) say(lineup(S)); }, // V2 Sprint 5: NPC look comparison (dev only)
  zoom(d) { const i = ZOOMS.indexOf(st.zoom); st.zoom = d === 0 ? DEFAULT_ZOOM : ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, (i < 0 ? ZOOMS.indexOf(DEFAULT_ZOOM) : i) + d))]; },
  collapse() { st.collapsed = !st.collapsed; panel.classList.toggle('min', st.collapsed); },
};
function teleport(x, y, label) {
  const S = camp(); if (!S || S.locked) return;
  if (st.noclip) { S.hero.body.reset(x, y); S.cameras.main.centerOn(x, y); say(`傳送到 ${label}（穿牆中，原地落下）`); return; }
  const p = nearestValid(S, x, y); S.teleportTo({ x: p.x, y: p.y - 14, label }); say(`傳送到 ${label}`);
}

// ---- teleport destinations: camp, every survey point (one per region), map landmarks and the mountain tiers ---------------------
function places(S) {
  const out = [['營火（出生點）', S.map.spawn[0], S.map.spawn[1]]];
  for (const c of S.survey?.list || []) out.push([c.label, c.x, c.y + 10]);
  for (const e of S.map.extra || []) if (e.label) out.push([e.label, e.x, e.y + 12]);
  out.push(['山麓 L1・礦坑上方台地', 1500, 420], ['岩山 L2・西側台地', 1500, 300], ['亞高山 L3・岩丘（梯子上）', 1420, 120], ['亞高山 L3・東段', 2300, 160],
    ['高山雪地 L4', 2986, 80], ['高山湖（瀑布 B 源頭）', 3152, 84], ['瀑布 A・L1', 1752, 440], ['岩雪交界 L2', 2250, 260]);
  return out.filter(p => p[1] >= 0 && p[2] >= 0 && p[1] < S.map.width && p[2] < (S.map.worldH || S.map.height));
}

// ---- panel --------------------------------------------------------------------------------------------------------------------------
const CSS = `#devpanel{z-index:30;position:fixed;left:8px;bottom:96px;width:184px;padding:4px 6px;font:11px/1.4 ui-monospace,Menlo,Consolas,monospace;background:#0b120ed9;border:1px solid #ffd36a88;border-radius:6px;color:#e8ecdf}
#devpanel .hd{display:flex;justify-content:space-between;cursor:pointer;color:#ffd36a;font-weight:600}#devpanel.min .bd{display:none}#devpanel.min{width:auto}
#devpanel .rows div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#devpanel .on{color:#8fe39a}#devpanel .off{color:#e8a08f}
#devpanel .btns{display:grid;grid-template-columns:repeat(4,1fr);gap:2px;margin-top:3px}
#devpanel button,#devpanel select{font:inherit;font-size:10.5px;color:inherit;background:#203024;border:1px solid #ffffff30;border-radius:3px;padding:1px 2px;cursor:pointer}
#devpanel select{width:100%;margin-top:3px}#devpanel .msg{color:#ffd36a;font-size:10.5px;min-height:0}#devpanel .note{opacity:.55;font-size:10px}`;
function buildPanel() {
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  panel = document.createElement('div'); panel.id = 'devpanel';
  panel.innerHTML = `<div class="hd" title="按 \` 收合／展開"><span>DEV 探索</span><span>[\`]</span></div><div class="bd">
    <div class="rows"></div>
    <div class="btns">
      <button data-a="noclip" title="穿牆 (N)">穿牆N</button><button data-a="open" title="區域全開 (U)">全開U</button><button data-a="overlay" title="碰撞圖 (O / F8)">碰撞O</button><button data-a="refreshOverlay" title="重畫碰撞圖（砍樹、蓋房後）">重畫</button>
      <button data-a="daynight" title="日／夜 (I / F9)">日夜I</button><button data-a="freeze" title="暫停時間 (P)">停時P</button><button data-a="lineup" title="NPC 外觀對照列（Pixel Crawler 候選）">NPC對照</button><button data-z="-1" title="縮小 (-)">－</button><button data-z="1" title="放大 (+)">＋</button><button data-a="demokit" title="示範錄影用：在記憶體存檔裡放一份起始材料（不寫入瀏覽器）">示範包</button>
    </div>
    <select class="tp"><option value="">傳送到…</option></select>
    <div class="msg"></div>
    <div class="note">Shift×${FAST}・Ctrl+點地圖傳送・存檔隔離（記憶體）</div></div>`;
  document.body.appendChild(panel);
  ui.rows = panel.querySelector('.rows'); ui.msg = panel.querySelector('.msg'); ui.tp = panel.querySelector('.tp');
  panel.querySelector('.hd').onclick = () => T.collapse();
  panel.querySelectorAll('button[data-a]').forEach(b => { b.onclick = () => { T[b.dataset.a](); b.blur(); }; });
  panel.querySelectorAll('button[data-z]').forEach(b => { b.onclick = () => { T.zoom(+b.dataset.z); b.blur(); }; });
  ui.tp.onchange = () => { const v = ui.tp.value; ui.tp.value = ''; ui.tp.blur(); if (!v) return; const [x, y, ...l] = v.split('|'); teleport(+x, +y, l.join('|')); };
}
function fillPlaces(S) {
  if (ui.tpFilled) return; ui.tpFilled = true;
  for (const [label, x, y] of places(S)) { const o = document.createElement('option'); o.value = `${Math.round(x)}|${Math.round(y)}|${label}`; o.textContent = label; ui.tp.appendChild(o); }
}
function render() {
  const S = camp(); ui.msg.textContent = st.msg;
  if (!S || !S.sys.isActive()) { ui.rows.innerHTML = '<div>室內／載入中</div>'; return; }
  hook(S); fillPlaces(S);
  const h = S.hero, Tt = S.map.tile, tx = Math.floor(h.x / Tt), ty = Math.floor(h.y / Tt), ch = S.map.grid[ty]?.[tx];
  const reg = +(S.map.biome[ty]?.[tx] ?? -1), lv = levelAt(S.map, h.x, h.y), hab = S.habitat, hn = hab ? hab.name(hab.code[ty * hab.W + tx]) : '—';
  const mul = (st.fast ? FAST : 1) * (S.speedMul || 1);
  const fl = (v, a) => `<span class="${v ? 'on' : 'off'}">${a}${v ? '✓' : '✗'}</span>`;
  ui.rows.innerHTML = [
    `${Math.round(h.x)},${Math.round(h.y)} 格(${tx},${ty})`, `${REGION_NAMES[reg] ?? '—'}・L${lv} ${levelName(lv)}`, `${TERRAIN[ch] || '—'}・${hn || '—'}`,
    `速×${mul} ${fl(st.noclip, '穿牆')} ${fl(st.open, '全開')} ${fl(st.overlay, '碰撞')}`,
    `第${clock.day}天 ${hhmm()}${freeze.on ? ' <span class="off">⏸</span>' : ''}・縮放×${st.zoom}`,
  ].map(t => `<div>${t}</div>`).join('');
}

// ---- keys ---------------------------------------------------------------------------------------------------------------------------
function onKey(e) {
  if (e.key === 'Shift') { st.fast = e.type === 'keydown'; return; }
  if (e.type !== 'keydown' || e.ctrlKey || e.altKey || e.metaKey || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  const act = { n: () => T.noclip(), u: () => T.open(), o: () => T.overlay(), F8: () => T.overlay(), i: () => T.daynight(), F9: () => T.daynight(), p: () => T.freeze(),
    '+': () => T.zoom(1), '=': () => T.zoom(1), '-': () => T.zoom(-1), '_': () => T.zoom(-1), '0': () => T.zoom(0), '`': () => T.collapse() }[k];
  if (act) { e.preventDefault(); act(); }
}

export function initDev(g) {
  game = g; buildPanel();
  window.addEventListener('keydown', onKey, true); window.addEventListener('keyup', onKey, true);
  window.addEventListener('blur', () => { st.fast = false; });
  setInterval(render, 200);
  if (new URLSearchParams(location.search).has('coll')) st.overlay = true; // ?coll drew it at start
  window.__dev = { st, T, teleport }; // console access for testing
  console.info('[dev] exploration mode on; storage is an in-memory copy (nothing is saved).');
}
