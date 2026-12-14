// FC-V0-C-SEC-004 P2-W1 — the JavaScript runner's contract. Pure functions only (no DOM, no network), shared by the game
// page (jsrun.js, runner.js), the local QA servers and the Node tests.
//
// Trust model (see docs/studio/security-risk-register.md):
//   game page (host, 127.0.0.1:8123)  --postMessage-->  broker iframe (runner origin, localhost:8124, trusted code, no eval)
//   broker  --new Worker-->  worker.js (runner origin, own strict response CSP)  -- the ONLY place learner code runs.
// The worker never receives the expected answer: it returns what the learner code produced; this file judges it.
// Results are still local practice feedback, never a trusted grade (learner code can shape its own output).
// Ported from the P1-A PoC protocol (tests/qa/sandbox-poc/root/protocol.js): limits, ids, reply gate order.

export const LIMITS = Object.freeze({
  code: 65536, tests: 100, expr: 2000, name: 200, pattern: 2000, flags: 16, str: 2000, runs: 1000,
  json: 32768, item: 1000, msg: 200, reply: 131072, count: 10000000, timeoutMs: 3000,
});
// kinds that run learner code: only ever inside the worker
export const WORKER_KINDS = Object.freeze(['fn', 'var', 'fn_range', 'regex']);
// kinds that only compare strings on the game page (no code is run)
export const STRING_KINDS = Object.freeze(['source', 'answer']);
// RELEASE: page kinds are judged without running learner code (htmlcheck.js: the inert DOMParser document for 'dom', a
// script-less sandboxed layout frame for 'style' / 'zorder'). Only 'run' (learner JS acting on a page) stays paused.
export const PAGE_KINDS = Object.freeze(['dom', 'style', 'zorder']);
// every other kind (run, ...) is paused: 'unsupported'
// outcomes that are NOT graded: no reward, no wrong-book entry, no streak change, nothing saved
export const UNGRADED = Object.freeze(['unsupported', 'timeout', 'cancelled', 'invalid-spec', 'disabled', 'too-large']);
export const ERROR_NAMES = Object.freeze(['Error', 'TypeError', 'ReferenceError', 'SyntaxError', 'RangeError', 'URIError', 'EvalError',
  'SecurityError', 'DOMException', 'AbortError', 'NotAllowedError', 'InvalidStateError', 'NotSupportedError', 'InternalError', 'AggregateError']);
export const STATUS_TEXT = Object.freeze({
  unsupported: '這一題要讓 JavaScript 在網頁上執行才能檢查，安全版本不支援自動檢查，這次不計對錯。題目和你的進度都保留；這類題不會出現在必過的試煉裡。',
  timeout: '程式執行太久被停止了（可能有無限迴圈）。這次不計對錯，修改後再試一次。',
  cancelled: '這次檢查已取消，不計對錯。',
  'invalid-spec': '這一題的檢查設定有問題，暫時無法自動檢查。這次不計對錯。',
  disabled: '程式檢查的安全執行環境目前無法使用，這次不計對錯。',
  'too-large': '程式碼太長，無法檢查。這次不計對錯。',
});

// ---- runner service paths and its response policies ------------------------------------------------------------------
export const BROKER_PATH = '/broker.html';
export const BROKER_JS = '/broker.js';
export const WORKER_PATH = '/worker.js';
export const CONFIG_PATH = '/config.js';
export const RUNNER_FILES = Object.freeze([BROKER_PATH, BROKER_JS, WORKER_PATH]); // config.js comes from the server configuration
const origins = o => { if (!o || typeof o.host !== 'string' || typeof o.runner !== 'string') throw new Error('origins'); return o; };
// the broker: trusted code only, no unsafe-*, may start exactly one worker script, embeddable only by the game page
export function brokerCsp(o) {
  const { host, runner } = origins(o);
  return ["default-src 'none'", `script-src ${runner}${CONFIG_PATH} ${runner}${BROKER_JS}`, `worker-src ${runner}${WORKER_PATH}`,
    "connect-src 'none'", "img-src 'none'", "style-src 'none'", "frame-src 'none'", "object-src 'none'", "base-uri 'none'",
    "form-action 'none'", `frame-ancestors ${host}`, `report-uri ${runner}/__csp-report`].join('; ');
}
// the worker: may evaluate (that is its job) and nothing else: no script URLs (importScripts), no requests, no nested workers
export function workerCsp(o) {
  const { runner } = origins(o);
  return ["default-src 'none'", "script-src 'unsafe-eval'", "connect-src 'none'", "worker-src 'none'", "child-src 'none'",
    `report-uri ${runner}/__csp-report`].join('; ');
}
// CORS for the game page's HEAD pre-check only: exactly the host origin, exactly the CSP header, never credentials
export const corsHeaders = host => ({ 'access-control-allow-origin': host, 'access-control-expose-headers': 'content-security-policy', vary: 'Origin' });
export const configJs = host => `self.FC_RUNNER_CONFIG = Object.freeze({ host: ${JSON.stringify(host)} });\n`;
// headers the runner service sends for one of its paths (null: not served)
export function runnerHeaders(p, o) {
  const { host } = origins(o);
  const base = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cache-control': 'no-store' };
  if (p === BROKER_PATH) return { ...base, 'content-type': 'text/html; charset=utf-8', 'content-security-policy': brokerCsp(o), ...corsHeaders(host) };
  if (p === WORKER_PATH) return { ...base, 'content-type': 'text/javascript; charset=utf-8', 'content-security-policy': workerCsp(o), ...corsHeaders(host) };
  if (p === BROKER_JS || p === CONFIG_PATH) return { ...base, 'content-type': 'text/javascript; charset=utf-8' };
  return null;
}
// the runner must be on ANOTHER site than the game page: http://localhost:<port> while the game is on 127.0.0.1
export function runnerOriginOk(runner, host) {
  return typeof runner === 'string' && /^http:\/\/localhost:\d{1,5}$/.test(runner) && typeof host === 'string' && runner !== host && !/\/\/localhost[:/]/.test(host);
}
// the game page's own CSP must allow the broker frame and the two pre-check URLs; otherwise the runner stays off (no attempt,
// so no CSP violation in the page)
export function pageCspAllows(csp, runner) {
  if (typeof csp !== 'string') return false;
  const d = name => (csp.split(';').map(s => s.trim()).find(s => s.startsWith(`${name} `)) || '').split(/\s+/).slice(1);
  const host = runner.replace(/^http:\/\//, '');
  const has = (list, p) => list.includes(`${runner}${p}`) || list.includes(`${host}${p}`);
  return has(d('frame-src'), BROKER_PATH) && has(d('connect-src'), BROKER_PATH) && has(d('connect-src'), WORKER_PATH);
}

// ---- helpers --------------------------------------------------------------------------------------------------------
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
const str = (v, max) => typeof v === 'string' && v.length <= max;
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const fin = v => typeof v === 'number' && Number.isFinite(v);
const onlyKeys = (o, allowed) => Object.keys(o).every(k => allowed.includes(k));
const optBool = v => v === undefined || typeof v === 'boolean';
function jsonSize(v) { try { const s = JSON.stringify(v); return s === undefined ? Infinity : s.length; } catch (e) { return Infinity; } }
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function newId() {
  const b = new Uint8Array(16); globalThis.crypto.getRandomValues(b);
  return [...b].map(x => x.toString(16).padStart(2, '0')).join('');
}

// ---- question specs --------------------------------------------------------------------------------------------------
// null when valid for its kind, otherwise a short fixed reason. Only the kinds W1 supports are checked here.
export function validateTest(t) {
  if (!isObj(t)) return 'test';
  const E = LIMITS.expr;
  switch (t.kind) {
    case 'fn': return str(t.call, E) && t.call.trim() ? null : 'fn';
    case 'var': return str(t.name, LIMITS.name) && /^[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)*$/.test(t.name) ? null : 'var';
    case 'fn_range': return str(t.call, E) && t.call.trim() && typeof t.min === 'number' && typeof t.max === 'number'
      && (t.runs === undefined || int(t.runs, 1, LIMITS.runs)) && optBool(t.integer) ? null : 'fn_range';
    case 'regex': return str(t.pattern, LIMITS.pattern) && (t.flags === undefined || str(t.flags, LIMITS.flags))
      && (t.min === undefined || int(t.min, 0, LIMITS.count)) && optBool(t.not) ? null : 'regex';
    case 'source': return (typeof t.contains === 'string' || typeof t.notContains === 'string')
      && (t.contains === undefined || str(t.contains, LIMITS.str)) && (t.notContains === undefined || t.notContains === true || str(t.notContains, LIMITS.str))
      && optBool(t.ignoreSpace) && optBool(t.ignoreCase) ? null : 'source';
    case 'answer': return jsonSize(t.expect) <= LIMITS.json || t.expect === undefined ? null : 'answer';
    case 'dom': return str(t.selector, LIMITS.str) && t.selector.trim() && (t.count == null || int(t.count, 0, 10000))
      && (t.text == null || str(t.text, LIMITS.str)) && (t.attr === undefined || isObj(t.attr)) && (t.style === undefined || isObj(t.style)) ? null : 'dom';
    case 'style': return str(t.selector, LIMITS.str) && t.selector.trim() && str(t.prop, LIMITS.name) && str(t.expect, LIMITS.str) ? null : 'style';
    case 'zorder': return str(t.above, LIMITS.str) && t.above.trim() && str(t.below, LIMITS.str) && t.below.trim() ? null : 'zorder';
    default: return 'kind';
  }
}
// decides, before anything runs, what can happen to this set of tests
//   { status: 'ok', worker: bool } | { status: 'unsupported', kinds } | { status: 'invalid-spec', reason } | { status: 'too-large' }
export function planTests(tests, code) {
  if (!Array.isArray(tests) || tests.length > LIMITS.tests) return { status: 'invalid-spec', reason: 'tests' };
  if (tests.some(t => !isObj(t) || typeof t.kind !== 'string')) return { status: 'invalid-spec', reason: 'test' };
  const paused = [...new Set(tests.map(t => t.kind).filter(k => !WORKER_KINDS.includes(k) && !STRING_KINDS.includes(k) && !PAGE_KINDS.includes(k)))];
  if (paused.length) return { status: 'unsupported', kinds: paused }; // a mixed question is not graded at all
  for (const t of tests) { const r = validateTest(t); if (r) return { status: 'invalid-spec', reason: r }; }
  if (typeof code !== 'string' || code.length > LIMITS.code) return { status: 'too-large' };
  return { status: 'ok', worker: tests.some(t => WORKER_KINDS.includes(t.kind)), page: tests.some(t => PAGE_KINDS.includes(t.kind)) };
}

// regex flags exactly as the old checker built them (keeps every question's answer the same)
export const regexFlags = t => `${t.flags || ''}g`.replace(/g+/, 'g');
// what the worker gets: the learner code and the expression to call. Never expect / min / max / integer / not.
export function workerJob(t, code) {
  if (t.kind === 'fn') return { kind: 'fn', code, call: t.call };
  if (t.kind === 'var') return { kind: 'var', code, name: t.name };
  if (t.kind === 'fn_range') return { kind: 'fn_range', code, call: t.call, runs: t.runs || 50 };
  if (t.kind === 'regex') return { kind: 'regex', input: code, pattern: t.pattern, flags: regexFlags(t) };
  throw new Error('not a worker kind');
}
export function validateJob(j) {
  if (!isObj(j) || !WORKER_KINDS.includes(j.kind)) return 'kind';
  if (j.kind === 'regex') return onlyKeys(j, ['kind', 'input', 'pattern', 'flags']) && str(j.input, LIMITS.code) && str(j.pattern, LIMITS.pattern) && str(j.flags, LIMITS.flags + 1) ? null : 'regex';
  if (!str(j.code, LIMITS.code)) return 'code';
  if (j.kind === 'fn') return onlyKeys(j, ['kind', 'code', 'call']) && str(j.call, LIMITS.expr) ? null : 'fn';
  if (j.kind === 'var') return onlyKeys(j, ['kind', 'code', 'name']) && str(j.name, LIMITS.name) ? null : 'var';
  return onlyKeys(j, ['kind', 'code', 'call', 'runs']) && str(j.call, LIMITS.expr) && int(j.runs, 1, LIMITS.runs) ? null : 'fn_range';
}

// ---- what the worker answered (untrusted: shape, size, count and type are checked against the job) --------------------
const VAL_KEYS = ['n', 'nf', 's', 'b', 'z', 'u', 'o'];
function validItem(x) {
  if (!isObj(x) || Object.keys(x).length !== 1 || !VAL_KEYS.includes(Object.keys(x)[0])) return false;
  if ('n' in x) return fin(x.n);
  if ('nf' in x) return ['NaN', 'Infinity', '-Infinity'].includes(x.nf);
  if ('s' in x) return str(x.s, LIMITS.item);
  if ('b' in x) return typeof x.b === 'boolean';
  return x.z === 1 || x.u === 1 || x.o === 1;
}
export function validateOut(o, job) {
  if (!isObj(o) || typeof o.type !== 'string') return 'shape';
  if (o.type === 'error') return onlyKeys(o, ['type', 'name', 'msg']) && ERROR_NAMES.includes(o.name) && str(o.msg, LIMITS.msg) ? null : 'shape';
  const want = { fn: 'value', var: 'value', fn_range: 'values', regex: 'count' }[job.kind];
  if (o.type !== want) return 'type';
  if (o.type === 'value') return onlyKeys(o, ['type', 'json', 'undef']) && ((o.undef === true && o.json === undefined) || (o.undef === undefined && str(o.json, LIMITS.json))) ? null : 'shape';
  if (o.type === 'values') return onlyKeys(o, ['type', 'vals']) && Array.isArray(o.vals) && o.vals.length === job.runs && o.vals.every(validItem) ? null : 'count';
  return onlyKeys(o, ['type', 'n']) && int(o.n, 0, LIMITS.count) ? null : 'shape';
}

// ---- judging (on the game page; the expected answer never leaves it) ---------------------------------------------------
const shortJ = j => { const t = j === undefined ? 'undefined' : j; return t.length > 60 ? `${t.slice(0, 57)}…` : t; };
const dec = x => ('n' in x ? x.n : 'nf' in x ? Number(x.nf) : 's' in x ? x.s : 'b' in x ? x.b : 'z' in x ? null : 'u' in x ? undefined : NaN);
// same comparison as the old checker: v<min || v>max || (integer && v!==Math.floor(v)) fails. An object result is judged
// as NaN (the old code compared the object itself; only an object with its own valueOf could differ).
export const inRange = (v, t) => !(v < t.min || v > t.max || (t.integer && v !== Math.floor(v)));
export function judge(t, out) {
  if (out.type === 'error') return { ok: false, note: `程式出錯：${String(out.msg).slice(0, 80)}` };
  if (t.kind === 'fn' || t.kind === 'var') {
    const vj = out.undef ? undefined : out.json, ok = vj === JSON.stringify(t.expect);
    return { ok, note: ok ? '' : t.kind === 'fn' ? `你的結果是 ${shortJ(vj)}` : `你的 ${t.name} 是 ${shortJ(vj)}` };
  }
  if (t.kind === 'fn_range') return { ok: out.vals.every(x => inRange(dec(x), t)), note: '' };
  if (t.kind === 'regex') return { ok: t.not ? out.n === 0 : out.n >= (t.min || 1), note: '' };
  return { ok: false, note: '' };
}
// the two string-only kinds, exactly as before (no code runs)
export function judgeString(t, code) {
  if (t.kind === 'answer') return { ok: eq(code.trim(), t.expect), note: '' };
  const sp = x => (t.ignoreSpace ? x.replace(/\s+/g, '') : x);
  const c = sp(t.ignoreCase ? code.toLowerCase() : code);
  if (typeof t.notContains === 'string') return { ok: !c.includes(sp(t.notContains)), note: '' };
  const needle = sp(t.ignoreCase ? t.contains.toLowerCase() : t.contains);
  return { ok: t.notContains === true ? !c.includes(needle) : c.includes(needle), note: '' };
}

// ---- messages between the game page and the broker ---------------------------------------------------------------------
export const FC = 'fcjs';
export const runMsg = ({ sid, rid, job, timeout }) => ({ fc: FC, v: 1, sid, rid, type: 'run', job, timeout });
export const cancelMsg = ({ sid, rid }) => ({ fc: FC, v: 1, sid, rid, type: 'cancel' });
export const statsMsg = ({ sid, rid }) => ({ fc: FC, v: 1, sid, rid, type: 'stats' });
export const RESULT_STATUS = Object.freeze(['done', 'timeout', 'cancelled', 'crash']);
const STATS_KEYS = ['created', 'terminated', 'alive', 'strays', 'lateStrays', 'rejected'];
const ID = /^[0-9a-f]{32}$/;
// order: shape/size -> session -> type -> request -> fields. `job` is the pending job (for the result's expected shape).
export function validateReply(d, { sid, rid, expect, job }) {
  if (!isObj(d)) return { ok: false, why: 'shape' };
  if (jsonSize(d) > LIMITS.reply) return { ok: false, why: 'size' };
  if (d.fc !== FC || d.v !== 1) return { ok: false, why: 'shape' };
  if (typeof d.sid !== 'string' || !ID.test(d.sid) || d.sid !== sid) return { ok: false, why: 'sid' };
  if (!expect.includes(d.type)) return { ok: false, why: 'type' };
  if (d.type === 'ready') return onlyKeys(d, ['fc', 'v', 'sid', 'type']) ? { ok: true, msg: d } : { ok: false, why: 'shape' };
  if (typeof d.rid !== 'string' || !ID.test(d.rid) || d.rid !== rid) return { ok: false, why: 'rid' };
  if (d.type === 'stats') return onlyKeys(d, ['fc', 'v', 'sid', 'rid', 'type', ...STATS_KEYS]) && STATS_KEYS.every(k => int(d[k], 0, 1e9)) ? { ok: true, msg: d } : { ok: false, why: 'shape' };
  if (!onlyKeys(d, ['fc', 'v', 'sid', 'rid', 'type', 'status', 'out']) || !RESULT_STATUS.includes(d.status)) return { ok: false, why: 'shape' };
  if (d.status === 'done') { const r = job ? validateOut(d.out, job) : 'shape'; if (r) return { ok: false, why: r === 'count' ? 'count' : 'shape' }; }
  else if (d.out !== undefined) return { ok: false, why: 'shape' };
  return { ok: true, msg: d };
}
// the game page's gate for every message: exact broker window -> exact runner origin -> validateReply
export function gateMessage(e, { frame, origin, sid, rid, expect, job }) {
  if (!e || !frame || e.source !== frame) return { ok: false, why: 'source' };
  if (e.origin !== origin) return { ok: false, why: 'origin' };
  return validateReply(e.data, { sid, rid, expect, job });
}
