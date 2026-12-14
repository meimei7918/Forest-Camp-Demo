// On-screen controls for phones and tablets: a thumb pad that slides in any direction, and buttons that send the same keys the
// keyboard would (so the game code needs no changes). Shown on touch screens; `?touch` forces it on, `?notouch` off.
import { on } from '../core/events.js';
import { ownedTools } from '../core/inventory.js';

const q = new URLSearchParams(location.search);
export const isTouch = () => !q.has('notouch') && (q.has('touch') || matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);

const KEYS = { w: 87, a: 65, s: 83, d: 68, e: 69, f: 70, t: 84, l: 76, c: 67, q: 81, r: 82, v: 86, m: 77, b: 66, j: 74, k: 75 };
const fire = (type, k) => {
  const ev = new KeyboardEvent(type, { key: k, code: `Key${k.toUpperCase()}`, bubbles: true, cancelable: true });
  Object.defineProperty(ev, 'keyCode', { get: () => KEYS[k] }); Object.defineProperty(ev, 'which', { get: () => KEYS[k] });
  window.dispatchEvent(ev);
};
const tap = k => { fire('keydown', k); setTimeout(() => fire('keyup', k), 90); };

export function initTouch(root) {
  if (!isTouch()) return;
  document.body.classList.add('touch');
  root.hidden = false;
  root.innerHTML = `
    <div class="pad" id="tpad"><div class="knob"></div><span class="a u">▲</span><span class="a d">▼</span><span class="a l">◀</span><span class="a r">▶</span></div>
    <div class="acts">
      <div class="row small"><button data-hold="v">全景</button><button data-hold="r">脫困</button><button data-tap="m">地圖</button><button data-tap="j">日誌</button><button data-tap="k">週</button><button data-tap="y">題組</button></div>
      <div class="row small"><button data-tap="f">燈 F</button><button data-tap="t">火把 T</button><button data-tap="l">掛燈 L</button><button data-tap="q">家具 Q</button></div>
      <div class="row"><button data-tap="c" class="mid">爬樹 C</button><button data-tap="e" class="big">E<small>長按選工具</small></button></div>
    </div>
    <div class="ttools" id="ttools"></div><div class="tmenu" id="tmenu" hidden></div>`;
  // tool row above the pad: hand / axe / pick / rod (the lamp has its own F button)
  const tb = root.querySelector('#ttools'); let owned = ownedTools(), curTool = null;
  const NAMES = [['', '手'], ['axe', '斧'], ['pick', '鎬'], ['rod', '竿']];
  const paintTools = () => {
    const have = NAMES.filter(([k]) => !k || owned[k]); tb.hidden = have.length < 2;
    tb.innerHTML = have.map(([k, n]) => `<button data-tool="${k}" class="${(curTool || '') === k ? 'on' : ''}">${n}</button>`).join('');
    tb.querySelectorAll('button').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); window.dispatchEvent(new CustomEvent('camp:settool', { detail: { tool: b.dataset.tool || null } })); }));
  };
  on('tools', ({ tools }) => { owned = tools; paintTools(); }); on('tool', ({ tool }) => { curTool = tool; paintTools(); }); paintTools();
  // thumb pad: direction from the touch point to the centre; sliding changes direction
  const pad = root.querySelector('#tpad'), knob = pad.querySelector('.knob'), held = new Set();
  const setDirs = want => {
    for (const k of ['w', 'a', 's', 'd']) {
      if (want.has(k) && !held.has(k)) { held.add(k); fire('keydown', k); }
      else if (!want.has(k) && held.has(k)) { held.delete(k); fire('keyup', k); }
    }
  };
  const move = e => {
    const r = pad.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), len = Math.hypot(dx, dy), dead = r.width * 0.12;
    const lim = r.width * 0.32, k = len > lim ? lim / len : 1;
    knob.style.transform = `translate(${dx * k}px,${dy * k}px)`;
    const want = new Set();
    if (len > dead) { if (Math.abs(dx) > len * 0.38) want.add(dx > 0 ? 'd' : 'a'); if (Math.abs(dy) > len * 0.38) want.add(dy > 0 ? 's' : 'w'); }
    setDirs(want);
  };
  let pid = null;
  pad.addEventListener('pointerdown', e => { e.preventDefault(); pid = e.pointerId; pad.setPointerCapture(pid); move(e); });
  pad.addEventListener('pointermove', e => { if (e.pointerId === pid) move(e); });
  const end = e => { if (e.pointerId !== pid) return; pid = null; knob.style.transform = ''; setDirs(new Set()); };
  pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
  // buttons
  root.querySelectorAll('[data-tap]:not([data-tap=e])').forEach(b => { b.addEventListener('pointerdown', e => { e.preventDefault(); tap(b.dataset.tap); b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 120); }); });
  // E: a tap acts; holding it opens the tool menu
  const menu = root.querySelector('#tmenu'), eb = root.querySelector('[data-tap=e]');
  const closeMenu = () => { menu.hidden = true; };
  const openMenu = () => {
    const TOOLS = [['', '手'], ['axe', '斧頭'], ['pick', '鎬子'], ['rod', '釣竿']], KEYS2 = [['f', '手提燈'], ['t', '火把'], ['l', '掛燈'], ['q', '家具']];
    menu.innerHTML = `<div class="mt">選工具</div><div class="mr">${TOOLS.filter(([k]) => !k || owned[k]).map(([k, n]) => `<button data-mt="${k}" class="${(curTool || '') === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="mt">其他</div><div class="mr">${KEYS2.map(([k, n]) => `<button data-mk="${k}">${n}</button>`).join('')}</div><button class="mx">關閉</button>`;
    menu.hidden = false;
    menu.querySelectorAll('[data-mt]').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); window.dispatchEvent(new CustomEvent('camp:settool', { detail: { tool: b.dataset.mt || null } })); closeMenu(); }));
    menu.querySelectorAll('[data-mk]').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); tap(b.dataset.mk); closeMenu(); }));
    menu.querySelector('.mx').addEventListener('pointerdown', e => { e.preventDefault(); closeMenu(); });
  };
  let eTimer = null, eLong = false;
  eb.addEventListener('pointerdown', e => { e.preventDefault(); eb.setPointerCapture(e.pointerId); eLong = false; eb.classList.add('on'); eTimer = setTimeout(() => { eLong = true; eb.classList.remove('on'); openMenu(); }, 450); });
  const eUp = () => { clearTimeout(eTimer); eb.classList.remove('on'); if (!eLong && eTimer) tap('e'); eTimer = null; };
  eb.addEventListener('pointerup', eUp); eb.addEventListener('pointercancel', () => { clearTimeout(eTimer); eTimer = null; eb.classList.remove('on'); });
  root.querySelectorAll('[data-hold]').forEach(b => {
    const k = b.dataset.hold;
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('on'); fire('keydown', k); });
    const up = () => { b.classList.remove('on'); fire('keyup', k); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
  });
  // never leave a direction stuck when a panel opens or the page loses focus
  window.addEventListener('camp:lock', () => { setDirs(new Set()); knob.style.transform = ''; });
  window.addEventListener('blur', () => setDirs(new Set()));
  root.addEventListener('contextmenu', e => e.preventDefault());
}
