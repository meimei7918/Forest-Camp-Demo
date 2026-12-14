// FC-FINAL-011: the survey report for the live world (Nora's 地圖碎片 tab, the 地圖桌, the HUD and Nora's chat all read it).
// Read-only: it never writes the save. The selected target lives in memory only (a reload clears it), so no save format changes.
import { surveyReport, LABEL, why, compass, soonest } from '../core/surveyguide.js';
export { soonest };
import * as sv from '../core/survey.js';
import { need, met, missing } from '../core/regions.js';
import { PERMITS } from '../core/permit.js';
import { emit, on } from '../core/events.js';
import { rasterFromScene } from './wellsite.js';

const allowed = r => !need(r) || met(r); // the same rule as regions.allowed(), without granting anything
let cache = null, target = null;
const HERO_HALF = 5;

export function surveyNow() {
  const sc = window.game?.scene.getScene('camp');
  if (!sc?.hero || !sc.survey?.list) return null;
  const T = sc.map.tile, key = [Object.entries(sc.sites || {}).map(([k, l]) => k + (l?.opened ? 1 : 0)).join(''), Math.floor(sc.hero.x / T), Math.floor(sc.hero.y / T), sv.count(), Object.keys(sv.NAMES).filter(r => sv.has(+r)).join(''), [0, 1, 2, 3, 5, 6, 7, 8].map(allowed).join(''), sc.coll.size].join('|');
  if (cache?.key === key) return cache.r;
  const points = sc.survey.list.map(c => ({ reg: c.reg, name: sv.NAMES[c.reg], x: c.x, y: c.y + 6 }));
  // obstacles grown by the hero's half-width (10 px collision box): a gap the hero cannot fit through is not a route
  // for a missing route: would it exist if one closed gate were open? (only to name the gate; never counted as a route)
  const closed = Object.entries(sc.sites || {}).filter(([, l]) => l && !l.opened && l.length).map(([id]) => id);
  const gates = closed.map(id => ({ id, R: rasterFromScene(sc, { pad: HERO_HALF, gates: true, openGate: id }) }));
  const r = surveyReport({ R: rasterFromScene(sc, { pad: HERO_HALF, gates: true }), points, start: [sc.hero.x, sc.hero.y], has: sv.has, allowed, missing, gates });
  cache = { key, r }; return r;
}

// "開拓等級 2"、"採礦許可" … from the region rules (never guessed)
export function needText(c) {
  if (c.status === 'island') return '星砂島要先喚醒營地的石環';
  if (c.status === 'no-route') return c.via?.includes('bridge') ? '要先蓋好木橋（主線），路才通' : c.via?.includes('pass') ? '要先清開北邊的落石（主線），路才通' : '區域本身開放，但從你現在的位置過去，要經過還不能進的區域';
  if (c.status !== 'locked') return '';
  const r = need(c.reg) || {}, bits = [];
  if (c.need?.lv) bits.push(`開拓等級 ${r.lv}`);
  for (const p of c.need?.permits || []) bits.push(PERMITS[p]?.name || p);
  const gate = c.via?.includes('bridge') ? '，路上還要先蓋好木橋（主線）' : c.via?.includes('pass') ? '，路上還要先清開北邊的落石（主線）' : '';
  return (bits.length ? `需要${bits.join('、')}` : '還不能進去') + gate;
}
export const statusText = c => `${LABEL[c.status] || ''}${c.status === 'open' ? `：在你的${c.dir}方，直線 ${c.straight} 格，步行約 ${c.walk} 格` : c.status === 'surveyed' ? '' : `（${needText(c)}）`}`;
export { why };

export const getTarget = () => target;
export function setTarget(reg) {
  target = Number.isInteger(reg) && sv.NAMES[reg] && !sv.has(reg) ? reg : null;
  emit('surveytarget', { reg: target });
  return target;
}
on('survey', () => { if (target !== null && sv.has(target)) { target = null; emit('surveytarget', { reg: null }); } });

// live straight-line hint from the hero to the selected target (walking distance is computed on the 地圖桌, not every frame)
export function targetHint() {
  const sc = window.game?.scene.getScene('camp'); if (target === null || !sc?.hero) return null;
  const c = sc.survey?.list.find(p => p.reg === target); if (!c) return null;
  const T = sc.map.tile, dx = c.x - sc.hero.x, dy = c.y + 6 - sc.hero.y, d = Math.round(Math.hypot(dx, dy) / T);
  return { name: sv.NAMES[target], straight: d, dir: compass(dx, dy), close: d <= 3 };
}
