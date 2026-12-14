// FC-FINAL-009: from a planned well site to a real well. Pure rules, no DOM, no Phaser, no storage:
//   - normalisePlan(): the saved planning record, cleaned (bad or out-of-range data becomes "no plan", never a crash)
//   - planState():     none / planned / invalid (needs a new site) / built / built-legacy (built before sites were recorded)
//   - checkSite():     the live check right before construction, on a raster built from the current world
//   - wellGeom():      where the sprite, its collision box and its E-spot go for a tile
// The 3×3 pad is the planning rule from the analysis; the sprite and collision box below sit inside that pad, so a site that
// passes checkSite() never puts the well on water, a cliff, a tree, a rock, a building or a reserved plot.
import * as sp from './siteplan.js';

export const PLAN_V = 1;
const MAXT = 4096; // no map is this large; anything outside is treated as corrupt
const int = v => (Number.isInteger(v) && v >= 0 && v < MAXT ? v : null);
const num = v => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 10) / 10 : null);
const str = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, '').slice(0, n) : '');

export function normalisePlan(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const t = Array.isArray(raw.tile) && raw.tile.length === 2 ? [int(raw.tile[0]), int(raw.tile[1])] : null;
  if (!t || t[0] === null || t[1] === null) return null;
  const p = raw.params && typeof raw.params === 'object' ? raw.params : {};
  return {
    v: PLAN_V, tile: t, id: str(raw.id, 4) || '你', label: str(raw.label, 20) || '預定井位',
    params: { minWater: num(p.minWater), maxWater: num(p.maxWater), maxWalk: num(p.maxWalk) },
    fits: raw.fits === true, status: raw.status === 'built' ? 'built' : 'planned',
    day: int(raw.day), builtDay: raw.status === 'built' ? int(raw.builtDay) : null,
  };
}

// built: the existing project flag (core/projects.js). check: checkSite() result for an unbuilt plan, or undefined if not checked
export function planState({ plan, built, check }) {
  if (built) return plan && plan.status === 'built' ? 'built' : 'built-legacy';
  if (!plan) return 'none';
  return check && !check.ok ? 'invalid' : 'planned';
}

// A = siteplan.analyse() of the CURRENT world. opts.start = campfire tile
export function checkSite(A, tile, { region = sp.DEFAULTS.region, start = A.start, clear = sp.CLEAR } = {}) {
  const reasons = [];
  if (!Array.isArray(tile) || int(tile[0]) === null || int(tile[1]) === null) return { ok: false, reasons: ['預定井位的資料壞掉了，請重新選一次。'], m: null };
  const [x, y] = tile, r = A.r;
  if (!sp.inside(r, x, y)) return { ok: false, reasons: [`格（${x}, ${y}）在地圖外面。`], m: null };
  const m = sp.measure(A, x, y);
  if (m.region !== region) reasons.push('不在營地範圍（區域 C）裡。');
  if (!m.footprint) {
    const bad = [];
    for (let j = -sp.FOOT; j <= sp.FOOT; j++) for (let i = -sp.FOOT; i <= sp.FOOT; i++) {
      const xx = x + i, yy = y + j;
      if (!sp.inside(r, xx, yy)) { bad.push('地圖邊緣'); continue; }
      const k = yy * r.W + xx;
      if (r.code[k] !== sp.CODE.OPEN) bad.push(sp.TERRAIN[r.code[k]]); else if (r.resv[k]) bad.push('預留的建地'); else if (r.obst[k]) bad.push('樹、石頭或建築');
    }
    reasons.push(`3×3 的井台放不下：${[...new Set(bad)].join('、')}。`);
  }
  if (m.walk === null) reasons.push('從營火走不到這裡。');
  // the same rule as the analysis' suggestions (siteplan CLEAR)
  if (start && Math.hypot(x - start[0], y - start[1]) < clear) reasons.push(`太靠近營火：營火旁 ${clear} 格保留給大家活動。`);
  // accessibility: of the 16 tiles in the ring around the pad, at least 6 must leave room to walk past and reach the well
  let open = 0;
  for (let j = -sp.FOOT - 1; j <= sp.FOOT + 1; j++) for (let i = -sp.FOOT - 1; i <= sp.FOOT + 1; i++) {
    if (Math.max(Math.abs(i), Math.abs(j)) !== sp.FOOT + 1) continue;
    const xx = x + i, yy = y + j; if (sp.inside(r, xx, yy) && sp.walkable(r, yy * r.W + xx)) open++;
  }
  if (open < 6) reasons.push('井台四周的路太窄：蓋下去會把通道堵住。');
  return { ok: reasons.length === 0, reasons, m };
}

// sprite (origin 0.5, 1), collision box and E-spot for a well centred on tile (tx, ty); all inside the 3×3 pad
export function wellGeom([tx, ty], T = 8) {
  const x = (tx + 0.5) * T, y = (ty + 2) * T - 1;
  return { x, y, box: [x - 9, y - 10, x + 9, y], spot: { x, y: y + 6 }, pad: [(tx - 1) * T, (ty - 1) * T, (tx + 2) * T, (ty + 2) * T] };
}
