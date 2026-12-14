// FC-FINAL-008: the read-only context Nora's dialogue sees. buildNoraContext() is PURE: it takes plain values (the well-site
// geoContext() of FC-FINAL-007 and a few world facts collected by ui/noraChat.js) and returns a whitelisted, size-limited
// JSON copy. Nothing in it is a reference to live game state; no save data, question answers or map/asset data go in.
// Units: tiles (1 tile = 8 world px). The game has no verified real-world scale, elevation, groundwater or soil data.

export const CONTEXT_V = 1;
export const SURVEY_TOTAL = 8;
// facts the game simply does not have: Nora must say so instead of inventing values
export const UNKNOWN = ['地下水深度與水量', '土壤性質', '高程（地勢高低）', '降雨與氣候紀錄', '水質', '真實比例尺（公尺）'];
export const ASSUMED = ['井要離岸至少幾格、取水不超過幾格（玩家設定）', '井台需要 3×3 格空地', '營火旁 4 格保留給活動空間'];
export const REAL = ['地形格網（水面、懸崖、空地，每格 8×8 像素）', '區域圖（區域 C 是營地）', '碰撞框（樹、石頭、建築）', '設施與營火的位置'];

const num = v => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
const str = (v, n = 60) => (typeof v === 'string' ? v.slice(0, n) : null);
const bool = v => v === true;
const SURVEY_STATUS = ['surveyed', 'open', 'no-route', 'locked', 'island'];
const strs = (a, n = 12, len = 40) => (Array.isArray(a) ? a.filter(s => typeof s === 'string').slice(0, n).map(s => s.slice(0, len)) : []);
const tile = t => (Array.isArray(t) && t.length === 2 && t.every(Number.isInteger) ? [t[0], t[1]] : null);
const PASS_KEYS = ['area', 'footprint', 'minWater', 'maxWater', 'walk'];
const STATUS = ['not-started', 'exploring', 'decided'];

function candidate(c) {
  if (!c || typeof c !== 'object' || !tile(c.tile)) return null;
  const passes = {}; for (const k of PASS_KEYS) passes[k] = bool(c.passes?.[k]);
  return {
    id: str(c.id, 4), label: str(c.label, 20), tile: tile(c.tile),
    water: num(c.water), walk: num(c.walk), straight: num(c.straight), detour: num(c.detour), open: num(c.open),
    footprint: bool(c.footprint), inCamp: c.inCamp === undefined ? passes.area : bool(c.inCamp),
    terrain: str(c.terrain, 12), blockedBy: str(c.blockedBy, 30),
    nearest: c.nearest && typeof c.nearest === 'object' ? { name: str(c.nearest.name, 20), dist: num(c.nearest.dist) } : null,
    passes, fitsAll: PASS_KEYS.every(k => passes[k]), buildable: passes.area && passes.footprint,
  };
}

export function buildNoraContext(geo = {}, world = {}) {
  geo = geo && typeof geo === 'object' ? geo : {}; world = world && typeof world === 'object' ? world : {};
  const status = STATUS.includes(geo.task?.status) ? geo.task.status : 'not-started';
  const cands = (Array.isArray(geo.candidates) ? geo.candidates : []).slice(0, 6).map(candidate).filter(Boolean);
  const at = geo.analysedAt && Number.isInteger(geo.analysedAt.day) ? { day: geo.analysedAt.day, minutes: num(geo.analysedAt.minutes) } : null;
  const analysed = status !== 'not-started' && !!at && cands.length > 0;
  const day = Number.isInteger(world.day) ? world.day : null;
  const p = geo.params || {};
  const dec = geo.decision && tile(geo.decision.tile) ? { id: str(geo.decision.id, 4), label: str(geo.decision.label, 20), tile: tile(geo.decision.tile), fits: bool(geo.decision.fits), summary: strs(geo.decision.summary, 8, 160),
    params: { minWater: num(geo.decision.params?.minWater), maxWater: num(geo.decision.params?.maxWater), maxWalk: num(geo.decision.params?.maxWalk) } } : null;
  const ref = geo.refused && tile(geo.refused.tile) ? { id: str(geo.refused.id, 4), label: str(geo.refused.label, 20), tile: tile(geo.refused.tile), reasons: strs(geo.refused.reasons, 4, 160) } : null;
  // FC-FINAL-009: the real project state (saved plan / live check / built well), separate from this session's analysis
  const WS = ['none', 'planned', 'invalid', 'built', 'built-legacy'], gw = geo.well && typeof geo.well === 'object' ? geo.well : {};
  const well = { status: WS.includes(gw.status) ? gw.status : 'none', tile: tile(gw.tile), label: str(gw.label, 20) || null, fits: typeof gw.fits === 'boolean' ? gw.fits : null,
    params: gw.params ? { minWater: num(gw.params.minWater), maxWater: num(gw.params.maxWater), maxWalk: num(gw.params.maxWalk) } : null,
    builtDay: Number.isInteger(gw.builtDay) ? gw.builtDay : null, reasons: strs(gw.reasons, 4, 160) };
  const changed = geo.worldChanged && typeof geo.worldChanged === 'object' ? { day: Number.isInteger(geo.worldChanged.day) ? geo.worldChanged.day : null, what: str(geo.worldChanged.what, 40) } : null;
  const steps = {}; for (const k of ['layers', 'params', 'inspect', 'compare', 'decide']) steps[k] = bool(geo.task?.steps?.[k]);
  return {
    v: CONTEXT_V,
    units: { distance: 'tile', tilePx: 8, note: '1 格 = 8 個世界像素；遊戲沒有經過驗證的真實比例尺，所以不換算成公尺' },
    data: { real: [...REAL], assumed: [...ASSUMED], unknown: [...UNKNOWN] },
    world: {
      day, time: str(world.time, 5), weather: str(world.weather, 4), season: str(world.season, 4),
      region: str(world.region ?? geo.region, 8),
      surveyed: strs(world.surveyed ?? geo.surveyed, 10, 8), surveyedCount: Number.isInteger(world.surveyedCount) ? world.surveyedCount : null, surveyTotal: SURVEY_TOTAL,
      openUnsurveyed: strs(world.openUnsurveyed, 10, 8),
      // FC-FINAL-011: the nearest survey point with a real walking route now, and every point's status (tiles; no invented data)
      nextSurvey: world.nextSurvey && typeof world.nextSurvey === 'object' && typeof world.nextSurvey.name === 'string' ? { name: str(world.nextSurvey.name, 8), dir: str(world.nextSurvey.dir, 4), straight: Number.isFinite(world.nextSurvey.straight) ? Math.round(world.nextSurvey.straight) : null, walk: Number.isFinite(world.nextSurvey.walk) ? Math.round(world.nextSurvey.walk) : null } : null,
      surveyPoints: (Array.isArray(world.surveyPoints) ? world.surveyPoints : []).filter(p => p && typeof p.name === 'string' && SURVEY_STATUS.includes(p.status)).slice(0, 10).map(p => ({ name: str(p.name, 8), status: p.status, need: str(p.need, 80), soon: p.soon === true })),
      camp: { wellBuilt: bool(world.camp?.wellBuilt), projectsBuilt: strs(world.camp?.projectsBuilt, 6, 8), buildings: Object.fromEntries(Object.entries(world.camp?.buildings || {}).filter(([k, v]) => /^[a-z]{2,12}$/.test(k) && Number.isInteger(v)).slice(0, 8)) },
    },
    geo: {
      scenario: 'well-site', title: '水井選址', status, steps, analysed,
      analysedAt: at, stale: analysed && ((day !== null && at.day !== day) || !!changed), // earlier day, or the world changed since (e.g. the well was built)
      staleReason: !analysed ? null : changed ? changed.what : day !== null && at.day !== day ? 'day' : null,
      params: { minWater: num(p.minWater), maxWater: num(p.maxWater), maxWalk: num(p.maxWalk) },
      activeLayers: strs(geo.activeLayers, 10, 12),
      suitableTiles: analysed ? num(geo.suitableTiles) : null,
      candidates: analysed ? cands : [],
      decision: dec, refused: ref, well,
    },
  };
}
