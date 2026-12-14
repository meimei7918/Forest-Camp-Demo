// Small helpers shared by the DOM panels.
import { emit } from '../core/events.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// FC-V0-C-SEC-003 (SEC-08): values read back from localStorage / an imported save are untrusted even when the game
// itself only ever stores numbers there. num() puts a finite number (or the default) into HTML, never a string.
export const num = (v, d = 0) => { const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN; return Number.isFinite(n) ? n : d; };
// percentage for style="width:..%": always a number 0..100
export const pct = v => Math.min(100, Math.max(0, Math.round(num(v))));
// URLs put into href/src: same-site relative paths, blob:, PNG data URLs and https: links only; anything else -> ''
export const safeUrl = u => {
  const s = String(u ?? '').trim();
  if (!s || /[\u0000-\u001f\s"'<>\\`]/.test(s)) return '';
  if (/^(blob:|https:\/\/)/i.test(s)) return s;
  if (/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(s)) return s;
  if (/^[a-z][a-z0-9+.-]*:/i.test(s) || s.startsWith('//')) return ''; // javascript:, data:text/html, other schemes, protocol-relative
  return s;
};
// icon sheet: 7 columns of 32px cells, in this order (see tools/gen_icons.py)
const ORDER = ['branch', 'leaf', 'fruit', 'berry', 'flower', 'herb', 'foxglove', 'wool', 'fragment', 'mushroom', 'wood', 'stone', 'ore', 'egg', 'coin', 'lantern',
  'bass', 'bluegill', 'guppy', 'snail', 'axolotl', 'tench', 'moss', 'bag', 'axe', 'pick', 'rod', 'grilled',
  'clown', 'flounder', 'octo', 'eel', 'shell', 'dollar', 'star', 'lamp', 'torch', 'streetlamp'];
const EMOJI = { furnace_kit: '🧱', rack_kit: '🪵', dried_fish: '🐟', fish_oil: '🫙', fish_supply: '🧺', metal_ingot: '🪙', grain: '🌾', flour: '🥡', bread: '🍞', honey: '🍯', wild_honey: '🍯', forest_honey: '🍯', beeswax: '🕯️', honey_bread: '🥐', honey_jam: '🫙', flower_oil: '🧴', seed_fine: '🌱', miner_supply: '🎒', salt: '🧂', sugar: '🍬', glass: '🪟', dye: '🎨', darkwood_plank: '🪵', plank: '🪵', remedy: '⚗️', forest_supply: '🎒', travel_supply: '🎒', night_supply: '🎒', artisan_supply: '🎒', metal_part: '🔩', cut_stone: '🧱', crystal: '🧊', darkwood: '🪵', reed: '🎋', peat: '🟤', wheat: '🌾', seashell: '🐚', coral: '🪸', starsand: '✨' };
export const ico = (id, size = 32) => {
  const i = ORDER.indexOf(id); if (i < 0) return EMOJI[id] ? `<i class="ico" style="width:${size}px;height:${size}px;display:inline-block;text-align:center;font-style:normal;font-size:${Math.round(size * 0.78)}px;line-height:${size}px">${EMOJI[id]}</i>` : '';
  const k = size / 32;
  return `<i class="ico" style="width:${size}px;height:${size}px;background-size:${224 * k}px ${192 * k}px;background-position:-${(i % 7) * size}px -${Math.floor(i / 7) * size}px"></i>`;
};

// a full-screen modal that freezes the world while it is open
export function modal(root) {
  const api = {
    open(html) { root.innerHTML = html; if (root.hidden) { root.hidden = false; emit('lock', { on: true }); } return root; },
    close() { if (root.hidden) return; root.hidden = true; emit('lock', { on: false }); },
    get isOpen() { return !root.hidden; },
  };
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && !root.hidden) api.close(); });
  return api;
}

// DEMO 2026-12-14: dialogue scenes show ONE sentence at a time; the player advances with the button, Enter or Space.
// lines: strings or [speaker, text]. Each line is split into sentences at 。！？ so nothing shows as a block.
// close=true: the last step closes the window (stand-alone conversations); false: the last sentence stays (embedded scenes).
const splitS = t => String(t).split(/(?<=[。！？])(?=[^」』）)])/).map(x => x.trim()).filter(Boolean);
export const sentences = lines => lines.flatMap(l => Array.isArray(l) ? splitS(l[1]).map(t => [l[0], t]) : splitS(l).map(t => ['', t]));
export const sceneSteps = (lines, { close = true, title = '' } = {}) => {
  const ss = sentences(lines), one = ss.length < 2;
  const btn = one ? (close ? '結束對話' : '') : '下一句 ▸';
  return `<div class="scene" data-close="${close ? 1 : 0}">${title ? `<p><b>${esc(title)}</b></p>` : ''}${ss.map(([w, t], k) => `<p class="say line"${k ? ' hidden' : ''}>${w ? `<b>${esc(w)}</b>：` : ''}${esc(t)}</p>`).join('')}<div class="row"><span class="sub pg">1 / ${ss.length}</span>${btn ? `<button class="next-line">${btn}</button>` : ''}</div></div>`;
};
const stepScene = b => {
  const sc = b.closest('.scene'), ls = [...sc.querySelectorAll('.line')], i = ls.findIndex(l => !l.hidden), close = sc.dataset.close === '1';
  if (i < ls.length - 1) {
    ls[i].hidden = true; ls[i + 1].hidden = false; sc.querySelector('.pg').textContent = `${i + 2} / ${ls.length}`;
    if (i + 1 === ls.length - 1) { if (close) b.textContent = '結束對話'; else b.remove(); }
  } else if (close) b.closest('.card')?.querySelector('.close')?.click();
};
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function' && typeof window !== 'undefined' && typeof window.addEventListener === 'function' && !window.__sceneStep) {
  window.__sceneStep = true;
  document.addEventListener('click', e => { const b = e.target.closest?.('.scene .next-line'); if (b) { e.preventDefault(); stepScene(b); } });
  window.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const ae = document.activeElement; if (/INPUT|TEXTAREA|SELECT/.test(ae?.tagName)) return;
    if (ae?.tagName === 'BUTTON' && !ae.classList.contains('next-line')) return;
    const b = document.querySelector('.modal:not([hidden]) .scene .next-line'); if (!b) return;
    e.preventDefault(); e.stopPropagation(); stepScene(b);
  }, true);
}
