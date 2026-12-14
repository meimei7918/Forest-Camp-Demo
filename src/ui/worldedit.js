// "Change the world with code": upload your own pictures, then write a few lines of JavaScript that place them
// (or make them rideable) in a region at a time of day. The code runs only in your own browser.
//
// FC-V0-C-SEC-001 — TEMPORARY: running code is switched off (EXEC_SUSPENDED). The code used to run with new Function()
// in the game page itself, and a save file from someone else could bring code that ran on the next load. Until a real
// isolated runner exists (SEC-02), neither the automatic run on load nor the "run" button executes anything. The player's
// code, pictures, the API (place / vehicle / show / rand) and this panel are all kept so the feature can come back by
// setting EXEC_SUSPENDED to false once the runner is isolated. Asking the player to confirm is not enough to make it safe.
import { emit } from '../core/events.js';
import { esc } from './common.js';
import { CODE_KEY, ASSET_KEY, PENDING_CODE_KEY, PENDING_ASSET_KEY, ASSET_LIMIT, validAsset } from '../core/schedule.js';

export const EXEC_SUSPENDED = true;
const SUSPENDED_MSG = '為了安全，「執行程式」暫時停用中（等安全的隔離執行環境完成後恢復）。你的程式碼和圖片都有保存，不會遺失。';
const AKEY = ASSET_KEY, CKEY = CODE_KEY;
export const REGION = { 花野: 'NW', 岩地礦場: 'N', 雪山: 'NE', 暗影森林: 'W', 營地: 'C', 東谷湖: 'E', 沼澤: 'SW', 南野: 'S', 果樹林: 'SE' };
export const TIMES = ['all', 'day', 'night', 'dawn', 'dusk', 'rain'];
const MAX_ASSETS = ASSET_LIMIT.count, MAX_ITEMS = 150, MAX_PX = ASSET_LIMIT.px;
const SAMPLE = `// 在花野放三棵你的樹（用迴圈）。先在上面上傳一張圖，取名叫 tree。
for (let i = 0; i < 3; i++) {
  place('tree', { region: '花野', x: 300 + i * 60, y: 400, time: 'all' });
}

// 做一台載具：到它旁邊按 E 騎上去，再按一次 E 下車。
// vehicle('cart', { region: '營地', x: 520, y: 330, speed: 1.8 });

// 只在晚上出現的路燈：
// place('lamp', { region: '營地', x: 480, y: 300, time: 'night' });
`;
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch (e) { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
// stored pictures that fail the checks are not shown or used, but are written back untouched (never deleted silently)
const storedAssets = () => { const a = read(AKEY, []); return Array.isArray(a) ? a : []; };
const U = window.__userworld = { assets: [], bad: [], items: [], error: '', code: read(CKEY, null) };
const loadAssets = () => { const all = storedAssets(); U.assets = all.filter(validAsset); U.bad = all.filter(a => !validAsset(a)); };
const saveAssets = () => write(AKEY, [...U.assets, ...U.bad]);
loadAssets();
if (typeof U.code !== 'string') U.code = null;

// run the code against the small API below; returns '' or an error message
export function run(code) {
  if (EXEC_SUSPENDED) return SUSPENDED_MSG;
  const items = [];
  const need = (o, name) => { if (!U.assets.some(a => a.name === name)) throw new Error(`沒有叫「${name}」的圖片，先在上面上傳並取名。`); return o; };
  const add = (kind, name, o = {}) => {
    need(o, name);
    if (items.length >= MAX_ITEMS) throw new Error(`一次最多放 ${MAX_ITEMS} 個東西。`);
    const region = REGION[o.region] ? o.region : (Object.keys(REGION).find(k => REGION[k] === o.region) || '營地');
    const time = TIMES.includes(o.time) ? o.time : 'all';
    items.push({ kind, name, region: REGION[region], x: Number(o.x ?? 200), y: Number(o.y ?? 200), time, scale: Math.min(4, Math.max(0.25, Number(o.scale) || 1)), solid: o.solid !== false, speed: Math.min(3, Math.max(1.1, Number(o.speed) || 1.6)) });
  };
  const api = {
    place: (name, o) => add('place', name, o),
    vehicle: (name, o) => add('vehicle', name, o),
    show: text => emit('toast', { text: String(text).slice(0, 80) }),
    rand: (a, b) => a + Math.random() * (b - a),
    REGION,
  };
  if (/while\s*\(\s*(true|1)\s*\)|for\s*\(\s*;\s*;\s*\)/.test(code)) return '看起來有永遠不會停的迴圈（while(true)），先改掉它。';
  try { new Function(...Object.keys(api), `"use strict";\n${code}`)(...Object.values(api)); } catch (e) { return `${e.name}：${e.message}`; }
  U.items = items; U.error = '';
  emit('userworld', {});
  return '';
}
// on load: stored code is NOT run while execution is suspended; it stays in U.code / localStorage unchanged
export function initWorldCode() { if (EXEC_SUSPENDED) return; if (U.code) run(U.code); }

function shrink(file) {
  return new Promise((resolve, reject) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, MAX_PX / Math.max(img.width, img.height)), w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url); resolve({ data: c.toDataURL('image/png'), w, h });
    };
    img.onerror = () => reject(new Error('讀不到這張圖'));
    img.src = url;
  });
}

// the picture list is built with DOM nodes: names go in as text, data only as img.src after validAsset()
function assetList(ul, onDelete) {
  ul.textContent = '';
  if (!U.assets.length) { const li = document.createElement('li'); li.className = 'sub'; li.textContent = '還沒有上傳圖片。'; ul.append(li); return; }
  for (const a of U.assets) {
    const li = document.createElement('li'); li.className = 'rec';
    const div = document.createElement('div');
    const img = document.createElement('img'); img.alt = a.name; img.style.cssText = 'height:34px;image-rendering:pixelated;vertical-align:middle'; img.src = a.data;
    const b = document.createElement('b'); b.textContent = a.name;
    const sm = document.createElement('small'); sm.textContent = `${a.w}×${a.h}`;
    div.append(img, ' ', b, ' ', sm);
    const del = document.createElement('button'); del.textContent = '刪除'; del.onclick = () => onDelete(a.name);
    li.append(div, del); ul.append(li);
  }
}

// code and pictures that came in with an imported save: shown read-only, never run, never moved automatically
function pendingBox(box) {
  const code = read(PENDING_CODE_KEY, []), pics = read(PENDING_ASSET_KEY, []);
  const nc = Array.isArray(code) ? code.length : 0, np = Array.isArray(pics) ? pics.length : 0;
  box.textContent = ''; if (!nc && !np) return;
  const h = document.createElement('h3'); h.textContent = '匯入存檔帶來、待你檢查的內容（不會執行）';
  const p = document.createElement('p'); p.className = 'sub';
  p.textContent = `程式碼 ${nc} 份、圖片 ${np} 張。它們只被保存起來，不會自動執行，也不會取代你自己的程式和圖片。需要的話可以自己複製到上面的編輯區。`;
  box.append(h, p);
  if (Array.isArray(code)) for (const e of code) {
    if (!e || typeof e.code !== 'string') continue;
    const t = document.createElement('textarea'); t.className = 'code'; t.rows = 5; t.readOnly = true; t.spellcheck = false; t.value = e.code;
    t.onkeydown = ev => ev.stopPropagation();
    box.append(t);
  }
}

export function worldEditor(el) {
  const draw = (msg = '') => {
    const off = EXEC_SUSPENDED ? `<p class="fb">${esc(SUSPENDED_MSG)}</p>` : '';
    el.innerHTML = `${off}<h3>1. 你的圖片（最多 ${MAX_ASSETS} 張，會縮到 ${MAX_PX}px 內）</h3><ul class="qs alist"></ul>
      ${U.bad.length ? `<p class="sub">有 ${U.bad.length} 筆圖片資料格式不符，已停用（沒有刪除）。</p>` : ''}
      <div class="row"><input type="text" class="aname" placeholder="圖片名字（英文或數字）" size="16"><input type="file" class="afile" accept="image/*"><button class="aadd">上傳</button></div>
      <h3>2. 寫程式</h3>
      <p class="sub">可用函式：<code>place(名字, {region, x, y, time, scale, solid})</code>、<code>vehicle(名字, {region, x, y, speed, time})</code>、<code>show(文字)</code>、<code>rand(a, b)</code>。<br>
      region：${Object.keys(REGION).join('、')}（x、y 是從該地區左上角算起的像素，會自動挪到最近的空地）。time：${TIMES.join('、')}。</p>
      <textarea class="code wcode" rows="11" spellcheck="false"></textarea>
      <div class="row"><button class="wrun">${EXEC_SUSPENDED ? '儲存（執行暫停中）' : '執行並儲存'}</button><button class="wclear">清除我放的東西</button></div>
      <p class="fb wmsg"></p><div class="wpending"></div>`;
    const q = s => el.querySelector(s);
    q('.wcode').value = U.code ?? SAMPLE;
    q('.wmsg').textContent = msg;
    q('.wcode').onkeydown = e => e.stopPropagation(); q('.aname').onkeydown = e => e.stopPropagation();
    assetList(q('.alist'), name => { U.assets = U.assets.filter(a => a.name !== name); saveAssets(); draw('已刪除。'); });
    pendingBox(q('.wpending'));
    q('.aadd').onclick = async () => {
      const f = q('.afile').files[0]; if (!f) return draw('先選一張圖片。');
      const name = (q('.aname').value.trim() || f.name.replace(/\.[^.]+$/, '')).replace(/[^\w]/g, '').slice(0, 16);
      if (!name) return draw('名字只能用英文或數字。');
      if (U.assets.length >= MAX_ASSETS && !U.assets.some(a => a.name === name)) return draw(`最多 ${MAX_ASSETS} 張，先刪一張。`);
      try {
        const r = await shrink(f), a = { name, ...r };
        if (!validAsset(a)) return draw('這張圖轉換後格式不符，沒有加入。');
        U.assets = U.assets.filter(x => x.name !== name).concat(a);
        draw(saveAssets() ? `上傳了「${name}」。` : '圖片太大，存不下，請換小一點的圖。');
      } catch (e) { draw(e.message); }
    };
    q('.wrun').onclick = () => {
      U.code = q('.wcode').value; const saved = write(CKEY, U.code);
      if (EXEC_SUSPENDED) return draw(saved ? `程式碼已儲存。${SUSPENDED_MSG}` : '存不下，請把程式縮短一點。');
      const err = run(U.code); draw(err ? `有地方出錯了：${err}` : `完成！放了 ${U.items.length} 個東西。關掉這個視窗就看得到。`);
    };
    q('.wclear').onclick = () => {
      U.items = []; emit('userworld', {});
      if (EXEC_SUSPENDED) { const typed = q('.wcode').value; draw('已清除放在世界上的東西。執行暫停中，已儲存的程式碼不會被刪掉。'); q('.wcode').value = typed; return; }
      U.code = ''; write(CKEY, ''); draw('已清除。程式碼保留在上面，改完可以再執行。'); el.querySelector('.wcode').value = q('.wcode').value;
    };
  };
  draw();
}
