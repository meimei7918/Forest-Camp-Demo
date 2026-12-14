// Which parts of the map you may walk into: every region beyond the camp and the flower field asks for a 開拓等級 and, where it
// makes sense, a permit (許可證). The bridge and the rockfall still open the way physically; this is the second lock.
// Once a region is allowed it stays allowed.
import { level } from './progress.js';
import { has } from './permit.js';
import { isOpen } from './world.js';

const KEY = 'forest-camp.regions';
export const NAMES = ['花野', '岩地礦場', '雪山', '暗影森林', '營地', '東谷湖', '沼澤', '南野', '果樹林', '星砂島'];
export const REQ = {
  7: { lv: 2, permits: [] },
  8: { lv: 3, permits: ['timber'] },
  1: { lv: 3, permits: ['mining'] },
  3: { lv: 4, permits: ['forage'] },
  5: { lv: 4, permits: ['deep'] },
  6: { lv: 5, permits: ['forage'] },
  // RELEASE: GDD R02 「山路許可不強綁深水漁權」: no deep-water right for the mountain. The rockfall in the north pass is the
  // story door to 雪山 (ui/gates.js), but the S73 terrain lets you walk in from 岩地 and 東谷湖 without passing it, so the
  // cleared rockfall is checked here instead of changing the map.
  2: { lv: 6, permits: ['mining'], gate: 'pass' },
};
export const GATE_NAME = { pass: '清開岩地北邊山口的落石' };
let got = {};
try { got = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { got = {}; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(got)); } catch (e) { /* private mode */ } };
export const need = id => REQ[id] || null;
export const missing = id => { const r = REQ[id]; if (!r) return { lv: false, permits: [], gate: null }; return { lv: level() < r.lv, permits: r.permits.filter(p => !has(p)), gate: r.gate && !isOpen(r.gate) ? r.gate : null }; };
export const met = id => { const m = missing(id); return !m.lv && !m.permits.length && !m.gate; };
// FC-FINAL-017: may the player walk into this region now? Same answer as allowed(), but it never grants or fires events.
export const reachable = id => devOpen || !REQ[id] || !!got[id] || met(id);
export function grant(id) { if (!got[id]) { got[id] = 1; save(); } }
// FC-FINAL-015B developer exploration mode only (?dev=1): a temporary, unsaved override; never grants anything
let devOpen = false;
export const setDevOpen = v => { devOpen = !!v; };
export function allowed(id) {
  if (devOpen) return true;
  if (!REQ[id] || got[id]) return true;
  if (met(id)) { grant(id); window.dispatchEvent(new CustomEvent('camp:regionopen', { detail: { id } })); return true; }
  return false;
}
