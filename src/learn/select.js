// REV3 question selection. Pure (no DOM, no storage, no network): learn/ui.js calls these in the game, and
// tools/qbank/played_dist.mjs and tests/rev3_select.test.mjs call the very same functions in Node.
//
// Two generations live here:
//   legacy*  – the selection code that shipped in the frozen v2 build, moved here unchanged (only `all`, `done`, `tagsOf` and
//              the random source are passed in). Kept so the before/after simulation compares real code with real code.
//   compose / encounter / practice – REV3: cumulative quota selection towards the approved general distribution
//              flow 25 / arch 25 / concept 20 / debug 20 / syntax 10, on top of context pools built from existing questions.
//
// What REV3 keeps from legacy: the difficulty rule (hard ⇒ ★★+ when the pool is big enough, otherwise ★–★★), the
// non-choice minimum in trials (one "write it yourself" question per 3), tag variety, every requested course pack shown at
// least once, solved-question history (unsolved first), and the final easy-to-hard order. Nothing is deleted from the bank.
// What REV3 adds:
//   • context pools: building / monster / permit trials also draw the flow-1 and arch-1 questions whose topic tags belong to
//     the trial's course packs (an HTML/CSS house trial can ask about page load order or front-end structure);
//   • HW9 and week packs are specialised: general contexts no longer draw them (they keep their own objectives in the study
//     station); a survey trial keeps one GIS slot because surveying is GIS work;
//   • a cumulative ledger (counts of served categories) that persists with the learning save, so each draw leans towards
//     whatever the player has seen too little of; buildings lean to architecture and flow, encounters to short questions;
//   • no repeats for the sake of a quota: a question served in the last RECENT draws is only used when nothing else fits;
//   • a pending lock: a challenge that was opened and left keeps its questions until it is passed, so leaving and reopening
//     (or reloading) cannot re-roll for easier questions. Counts are taken when questions are shown, so leaving never
//     "refunds" a quota either.

export const CATS = ['flow', 'arch', 'concept', 'debug', 'syntax'];
export const TARGET = { flow: 0.25, arch: 0.25, concept: 0.20, debug: 0.20, syntax: 0.10 };
export const typeOf = q => (q.format === 'choice' ? 'choice' : q.format === 'short' ? 'short' : 'code');
export const RECENT = 40;      // a question shown in the last 40 served questions is not reused while anything else fits
const PEND_MAX = 60;           // pending locks kept (oldest dropped)

// ---- shared helpers -----------------------------------------------------------------------------------------------
export const shuffleWith = (a, rnd = Math.random) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const doneRank = (done, q) => (done[q.id] ? (done[q.id].mode === 'independent' ? 2 : 1) : 0);

// ---- legacy (v2 build) – unchanged logic ------------------------------------------------------------------------------
export const legacyPrioritise = (qs, done, rnd = Math.random) => shuffleWith(qs, rnd).map(q => [doneRank(done, q), q]).sort((a, b) => a[0] - b[0]).map(x => x[1]);

export function legacyComposeTrial({ all, pk, n, hard, base = null, keep = null, done = {}, tagsOf, rnd = Math.random }) {
  let pool = base || all.filter(q => pk.includes(q.pack));
  if (keep) pool = pool.filter(keep);
  const fit = pool.filter(q => (hard ? q.difficulty >= 2 : q.difficulty <= 2));
  if (fit.length >= n * 3) pool = fit;
  const ord = legacyPrioritise(pool, done, rnd), chosen = [], seen = new Set();
  const take = (pred, k) => {
    for (const q of ord) {
      if (k <= 0) break;
      if (chosen.includes(q) || !pred(q)) continue;
      const t = tagsOf(q); if (t.length && t.every(x => seen.has(x))) continue;
      chosen.push(q); t.forEach(x => seen.add(x)); k--;
    }
  };
  take(q => typeOf(q) !== 'choice', Math.max(1, Math.floor(n / 3)));
  take(() => true, n - chosen.length);
  for (const q of ord) if (chosen.length < n && !chosen.includes(q)) chosen.push(q);
  for (const id of base ? [] : pk) {
    if (chosen.some(q => q.pack === id)) continue;
    const add = ord.find(q => q.pack === id && !chosen.includes(q)); if (!add) continue;
    const cnt = {}; chosen.forEach(q => { cnt[q.pack] = (cnt[q.pack] || 0) + 1; });
    const out = [...chosen].reverse().find(q => cnt[q.pack] > 1 && typeOf(q) === 'choice'); if (out) chosen[chosen.indexOf(out)] = add;
  }
  return chosen.sort((a, b) => (typeOf(a) === 'choice' ? 0 : 1) - (typeOf(b) === 'choice' ? 0 : 1) || a.difficulty - b.difficulty).slice(0, n);
}

export function legacyMonster({ all, pk, base = null, hard0, size = 1, count, done = {}, rnd = Math.random }) {
  const hard = hard0 || size >= 2, n = Math.max(1, Math.min(3, count || 1));
  const inPack = base || all.filter(q => pk.includes(q.pack));
  const easy = inPack.filter(q => typeOf(q) !== 'code' && (size >= 3 ? q.difficulty >= 3 : hard ? q.difficulty >= 2 : q.difficulty <= 2));
  const pool = legacyPrioritise(easy.length ? easy : inPack, done, rnd);
  const qs = pool.slice(0, n);
  if (qs.length < n) for (const q of legacyPrioritise(inPack.filter(x => typeOf(x) !== 'code'), done, rnd)) { if (qs.length >= n) break; if (!qs.includes(q)) qs.push(q); }
  return qs;
}

export function legacyFish({ all, base = null, d, rnd = Math.random }) {
  const b = (base || all).filter(x => typeOf(x) !== 'code'), pool = b.filter(q => (d >= 3 ? q.difficulty >= 3 : q.difficulty <= 2));
  return shuffleWith(pool.length ? pool : b.length ? b : all.filter(x => typeOf(x) !== 'code'), rnd)[0] || null;
}

// ---- REV3 context pools ------------------------------------------------------------------------------------------
// topic tags (lower case) that tie a flow-1 / arch-1 question to a course pack
export const TOPICS = {
  'html-css-1': ['dom', 'form', 'ui', 'ux', 'style', 'css', 'cdn', 'library', 'design', '前後端', 'http', 'popup', 'ready', 'event', 'xss'],
  'css-1': ['css', 'style', 'ui', 'ux', 'design', 'cdn', 'library', 'dom', 'popup'],
  'javascript-1': ['javascript', 'loop', 'function', 'array', 'object', 'variable', 'string', 'switch', 'condition', 'operator', 'event', 'timers', 'promise', 'async/await', '非同步', '例外處理', '除錯', 'fetch', 'json', 'module', 'dom', 'api'],
  'jquery-1': ['jquery', 'ajax', 'effects', 'ready', 'event', 'dom', 'form', 'http', 'api', 'cors', 'proxy', 'json', 'fetch'],
};
export const BRIDGE = ['flow-1', 'arch-1'];
// server / database topics stay in the general pool (chests, surveys, the institute); they do not belong in an HTML house trial
const BACKEND = new Set(['php', 'database', 'sql', 'postgis', 'docker', '部署', 'er', 'wms', 'wfs', 'wmts']);
const lowTags = q => (q.tags || []).map(t => String(t).toLowerCase());
// map-library topics belong to the JavaScript / jQuery contexts and the general pool, not to an HTML / CSS trial or monster
const GISLIB = new Set(['openlayers', 'geojson', 'proj4', 'webgis', '座標', 'polygon', 'geolocation', 'xyz', 'tile', 'draw', 'leaflet']);
const MARKUP = new Set(['html-css-1', 'css-1']);

// specialised packs: HW9 (gis-1, gis-w4) and week packs. They keep their own objectives and are not part of the quota.
export const isSpecialPack = id => /^gis-/.test(id) || /^wk\d/.test(id) || /^week/.test(id);

// the questions a context may draw (before difficulty / eligibility filters)
export function contextPool(all, { pk = [], base = null } = {}) {
  if (base) return base;                                                     // the player's own 題組 wins, as before
  const general = all.filter(q => !isSpecialPack(q.pack));
  const course = pk.filter(p => TOPICS[p]);
  if (!pk.length || course.length >= 4) return general;                      // "everything" contexts and the 4-pack institute
  const own = all.filter(q => pk.includes(q.pack));
  const topics = new Set(course.flatMap(p => TOPICS[p]));
  const markupOnly = course.every(p => MARKUP.has(p));
  const bridge = all.filter(q => BRIDGE.includes(q.pack) && !pk.includes(q.pack) && lowTags(q).some(t => topics.has(t)) && !lowTags(q).some(t => BACKEND.has(t) || (markupOnly && GISLIB.has(t))));
  return [...own, ...bridge];
}

// how each kind of context leans (additive, in "questions"): buildings favour architecture and flow; encounters want short
// questions. Keys come from the trial key prefix (build:, gear:, permit:, …) or the event (monster, fish, practice).
export const PROFILE = {
  build: { bias: { arch: 0.8, flow: 0.8, syntax: -0.8 } },
  gear: { bias: { arch: 0.6, flow: 0.6, syntax: -0.6 } },
  permit: { bias: { flow: 0.4, arch: 0.4 } },
  storage: { bias: { arch: 0.6, flow: 0.4 } },
  chest: { bias: {} },
  survey: { bias: { concept: 0.3 }, gis: 1 },
  fest: { bias: {} },
  monster: { bias: { concept: 0.2, debug: 0.2, arch: -0.3 }, encounter: true },
  fish: { bias: { concept: 0.2, arch: -0.3 }, encounter: true },
  practice: { bias: {} },
};
export const SHORT_PROMPT = 60;   // encounters prefer prompts of at most 60 characters (median of the course packs is ~28)
// contexts that stay on the legacy path (their own objectives): course lessons, the wizard's paid lessons, week quizzes
export const quotaKind = key => { const k = String(key || '').split(':')[0]; return PROFILE[k] && k !== 'practice' ? k : null; };

// ---- the ledger (persists inside the learning save) --------------------------------------------------------------------
export function ledger(state) {
  state.quota ||= { n: { flow: 0, arch: 0, concept: 0, debug: 0, syntax: 0 }, t: 0 };
  state.seen ||= {}; state.serial ||= 0; state.pend ||= {};
  return state;
}
// count questions when they are shown (never refunded by leaving)
export function commit(state, qs) {
  const L = ledger(state);
  for (const q of qs) { L.serial++; L.seen[q.id] = L.serial; if (q.cat && L.quota.n[q.cat] != null) { L.quota.n[q.cat]++; L.quota.t++; } }
}
export function pendGet(state, lock, byId, keep = () => true) {
  const ids = lock && ledger(state).pend[lock]?.ids; if (!ids) return null;
  const qs = ids.map(id => byId[id]); return qs.every(q => q && keep(q)) ? qs : null; // anything stale or not finishable: draw anew
}
export function pendSet(state, lock, qs) {
  if (!lock) return; const P = ledger(state).pend; P[lock] = { ids: qs.map(q => q.id), at: state.serial };
  const ks = Object.keys(P); if (ks.length > PEND_MAX) ks.sort((a, b) => P[a].at - P[b].at).slice(0, ks.length - PEND_MAX).forEach(k => delete P[k]);
}
export const pendClear = (state, lock) => { if (lock && state.pend) delete state.pend[lock]; };

// ---- the quota engine ----------------------------------------------------------------------------------------------
// pick k questions from `cands` (already filtered), slot by slot: each slot takes the category with the largest (biased)
// deficit that still has a fresh question; within a category: unsolved first, then least recently shown, then random.
function fill({ cands, k, state, bias = {}, chosen, tagSeen, tagsOf, rnd }) {
  const L = ledger(state), fresh = q => !(L.seen[q.id] > L.serial - RECENT);
  const rank = new Map(cands.map(q => [q, [fresh(q) ? 0 : 1, doneRank(state.done || {}, q), L.seen[q.id] || 0, rnd()]]));
  const cmp = (a, b) => { const x = rank.get(a), y = rank.get(b); for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
  const local = {}; chosen.forEach(q => { if (q.cat) local[q.cat] = (local[q.cat] || 0) + 1; });
  for (let s = 0; s < k; s++) {
    const left = cands.filter(q => !chosen.includes(q)); if (!left.length) break;
    const anyFresh = left.some(fresh);
    const byCat = {}; for (const q of left) if (!anyFresh || fresh(q)) (byCat[q.cat || '-'] ||= []).push(q);
    const T = L.quota.t + chosen.length + 1;
    const score = c => (c === '-' ? -1e9 : TARGET[c] * T - (L.quota.n[c] + (local[c] || 0)) + (bias[c] || 0));
    const cats = Object.keys(byCat).sort((a, b) => score(b) - score(a) || rnd() - 0.5);
    let pickQ = null;
    for (const c of cats) {
      const list = byCat[c].sort(cmp);
      pickQ = list.find(q => { const t = tagsOf(q); return !(t.length && t.every(x => tagSeen.has(x))); }) || null; // tag variety
      if (pickQ) break;
    }
    pickQ ||= byCat[cats[0]].sort(cmp)[0];
    chosen.push(pickQ); tagsOf(pickQ).forEach(x => tagSeen.add(x)); if (pickQ.cat) local[pickQ.cat] = (local[pickQ.cat] || 0) + 1;
  }
  return chosen;
}

// a 綜合試煉 (buildings, gear, permits, storage, chests, surveys, festivals). Same contract as legacyComposeTrial.
export function compose({ all, pk = [], n, hard, base = null, keep = null, state, kind = 'chest', tagsOf = q => q.tags || [], rnd = Math.random }) {
  const P = PROFILE[kind] || PROFILE.chest;
  let pool = contextPool(all, { pk, base });
  if (keep) pool = pool.filter(keep);
  const fit = pool.filter(q => (hard ? q.difficulty >= 2 : q.difficulty <= 2));
  if (fit.length >= n * 3) pool = fit;
  const chosen = [], tagSeen = new Set();
  // surveys are GIS work: one slot comes from the GIS packs (HW9 material) when it can be finished now
  if (P.gis && !base) {
    let gis = all.filter(q => /^gis-/.test(q.pack) && typeOf(q) !== 'code'); if (keep) gis = gis.filter(keep);
    const g = fill({ cands: gis, k: 1, state: { ...state, quota: { n: { flow: 0, arch: 0, concept: 0, debug: 0, syntax: 0 }, t: 0 } }, chosen: [], tagSeen, tagsOf, rnd })[0];
    if (g) chosen.push(g);
  }
  fill({ cands: pool.filter(q => typeOf(q) !== 'choice'), k: Math.max(1, Math.floor(n / 3)), state, bias: P.bias, chosen, tagSeen, tagsOf, rnd });
  fill({ cands: pool, k: n - chosen.length, state, bias: P.bias, chosen, tagSeen, tagsOf, rnd });
  // every requested course pack at least once (as legacy); the question given up is the one whose category is most over quota
  const L = ledger(state);
  for (const id of base ? [] : pk) {
    if (chosen.some(q => q.pack === id)) continue;
    const add = fill({ cands: pool.filter(q => q.pack === id && !chosen.includes(q)), k: 1, state, chosen: [], tagSeen: new Set(), tagsOf, rnd })[0]; if (!add) continue;
    const cnt = {}; chosen.forEach(q => { cnt[q.pack] = (cnt[q.pack] || 0) + 1; });
    const over = q => (L.quota.n[q.cat] || 0) - TARGET[q.cat] * (L.quota.t || 1);
    const outs = chosen.filter(q => typeOf(q) === 'choice' && (!pk.includes(q.pack) || cnt[q.pack] > 1)).sort((a, b) => over(b) - over(a));
    if (outs[0]) chosen[chosen.indexOf(outs[0])] = add;
  }
  return chosen.sort((a, b) => (typeOf(a) === 'choice' ? 0 : 1) - (typeOf(b) === 'choice' ? 0 : 1) || a.difficulty - b.difficulty).slice(0, n);
}

// a monster (1–3 questions by size) or a heavy fish (1 question): short, non-code questions; same difficulty rule as legacy
export function encounter({ all, pk = [], base = null, n = 1, hard = false, size = 1, d = null, state, kind = 'monster', rnd = Math.random, tagsOf = q => q.tags || [] }) {
  const P = PROFILE[kind] || PROFILE.monster; hard = hard || size >= 2; // same rule as legacy (bigger monsters are harder)
  const inPack = (kind === 'fish' ? (base || all.filter(q => !isSpecialPack(q.pack))) : contextPool(all, { pk, base })).filter(q => typeOf(q) !== 'code');
  const want = d != null ? (q => (d >= 3 ? q.difficulty >= 3 : q.difficulty <= 2)) : (q => (size >= 3 ? q.difficulty >= 3 : hard ? q.difficulty >= 2 : q.difficulty <= 2));
  let pool = inPack.filter(want); if (!pool.length) pool = inPack;
  const short = pool.filter(q => String(q.prompt || '').length <= SHORT_PROMPT);
  if (short.length >= n * 4) pool = short;
  const chosen = fill({ cands: pool, k: n, state, bias: P.bias, chosen: [], tagSeen: new Set(), tagsOf, rnd });
  if (chosen.length < n) fill({ cands: inPack, k: n - chosen.length, state, bias: P.bias, chosen, tagSeen: new Set(), tagsOf, rnd });
  return chosen;
}

// free practice: the player's own filter decides the pool; the quota only decides the order (n questions)
export function practice({ hit, n, state, rnd = Math.random }) {
  return fill({ cands: hit, k: Math.min(n, hit.length), state, bias: PROFILE.practice.bias, chosen: [], tagSeen: new Set(), tagsOf: () => [], rnd });
}
