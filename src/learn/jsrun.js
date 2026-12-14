// FC-V0-C-SEC-004 P2-W1 — the game page's side of the JavaScript runner. It never runs learner code itself.
// It keeps one broker iframe on the runner origin (another site; sandbox allow-scripts allow-same-origin gives the broker
// ITS OWN origin only, never the game's), sends one job at a time and settles every run exactly once with:
//   { status: 'done', out }        the worker answered (out is checked: shape, size, count, type)
//   { status: 'timeout' }          no answer in time: the broker terminated the worker (or, if the broker itself did not
//                                  answer, the broker iframe was removed and is rebuilt next time)
//   { status: 'cancelled' }        cancel() or a newer run
//   { status: 'disabled', why }    no safe environment (config, page CSP, runner headers, broker not ready, worker crash)
//   { status: 'invalid-spec' }     the job itself is not acceptable
// It never falls back to the old iframe or to eval on the game page.
// Gate for every message: exact broker window -> exact runner origin -> session -> request -> schema/size (jsproto.js).
import { RUNNER_ORIGIN } from './sandbox-config.js';
import { BROKER_PATH, WORKER_PATH, LIMITS, brokerCsp, workerCsp, runnerOriginOk, pageCspAllows, runMsg, cancelMsg, statsMsg, gateMessage, validateJob, newId } from './jsproto.js';

export function createJsRunner({ win, doc, fetchFn, runner, host, pageCsp, timers = globalThis, idFn = newId, readyMs = 5000, graceMs = 1500 }) {
  const O = { host, runner };
  const stats = { rejected: 0, rejectedBy: {}, accepted: 0, orphan: 0, resets: 0, brokers: 0, prechecks: 0 };
  const live = { listeners: 0, timers: 0 };
  const reject = why => { stats.rejected++; stats.rejectedBy[why] = (stats.rejectedBy[why] || 0) + 1; };
  const later = (fn, ms) => { live.timers++; const t = timers.setTimeout(() => { live.timers--; fn(); }, ms); return () => { timers.clearTimeout(t); live.timers--; }; };
  let headerOk = null, broker = null, pending = null, statsReq = null;

  async function precheck() {
    if (!runnerOriginOk(runner, host) || !pageCspAllows(pageCsp(), runner)) return false;
    if (headerOk !== null) return headerOk;
    stats.prechecks++;
    const one = async (p, want) => {
      try {
        const r = await fetchFn(runner + p, { method: 'HEAD', mode: 'cors', credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer' });
        return r.status === 200 && !r.redirected && r.headers.get('content-security-policy') === want;
      } catch (e) { return false; }
    };
    headerOk = (await one(BROKER_PATH, brokerCsp(O))) && (await one(WORKER_PATH, workerCsp(O)));
    return headerOk;
  }

  function onMessage(e) {
    const d = e && e.data;
    if (!broker) { if (d && d.fc === 'fcjs') stats.orphan++; return; }
    const expect = broker.state === 'init' ? ['ready'] : pending || statsReq ? ['result', 'stats', 'ready'] : ['ready'];
    const rid = d && d.type === 'stats' ? statsReq?.rid : pending?.rid;
    const g = gateMessage(e, { frame: broker.frame.contentWindow, origin: runner, sid: broker.sid, rid, expect, job: pending?.job });
    if (!g.ok) {
      // a well-formed answer for a request that is over (cancelled / timed out) is counted, never applied
      if (g.why === 'rid' || (g.why === 'type' && d && d.type === 'result')) stats.orphan++;
      reject(g.why); return;
    }
    const m = g.msg;
    if (m.type === 'ready') {
      if (broker.state === 'init') { broker.state = 'ready'; broker.onReady(true); return; }
      // a second 'ready' means the broker document was reloaded: nothing it had is trusted any more
      stats.resets++; resetBroker(); return;
    }
    if (m.type === 'stats') { const s = statsReq; statsReq = null; s.done({ created: m.created, terminated: m.terminated, alive: m.alive, strays: m.strays, lateStrays: m.lateStrays, rejected: m.rejected }); return; }
    stats.accepted++;
    const p = pending;
    if (m.status === 'done') p.settle({ status: 'done', out: m.out });
    else if (m.status === 'timeout') p.settle({ status: 'timeout' });
    else if (m.status === 'cancelled') p.settle({ status: 'cancelled' });
    else p.settle({ status: 'disabled', why: 'worker-crash' });
  }
  win.addEventListener('message', onMessage); live.listeners++;

  function resetBroker() {
    if (!broker) return;
    const b = broker; broker = null; headerOk = null;
    if (b.stopReady) b.stopReady();
    try { b.frame.remove(); } catch (e) { /* gone */ }
    if (pending) pending.settle({ status: 'disabled', why: 'broker-reset' });
    if (statsReq) { const s = statsReq; statsReq = null; s.done(null); }
  }
  function ensureBroker() {
    if (broker && broker.state === 'ready') return Promise.resolve(true);
    if (broker) return broker.ready;
    if (!runnerOriginOk(runner, host)) return Promise.resolve(false); // never a same-origin frame with allow-same-origin
    const sid = idFn(), f = doc.createElement('iframe');
    f.className = 'fc-broker'; f.title = 'runner'; f.setAttribute('aria-hidden', 'true');
    f.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;border:0';
    // the broker is on ANOTHER site (checked above): allow-same-origin gives it its own origin (needed to start its
    // worker script with that script's own response CSP), never the game's. No top navigation, popups, forms or modals.
    f.sandbox = 'allow-scripts allow-same-origin';
    f.src = `${runner}${BROKER_PATH}#sid=${sid}`;
    const b = { frame: f, sid, state: 'init', onReady: null, stopReady: null, ready: null };
    b.ready = new Promise(resolve => {
      b.onReady = ok => { if (b.stopReady) { b.stopReady(); b.stopReady = null; } resolve(ok); };
      b.stopReady = later(() => { b.stopReady = null; if (broker === b) { stats.resets++; resetBroker(); } resolve(false); }, readyMs);
    });
    broker = b; stats.brokers++;
    doc.body.appendChild(f);
    return b.ready;
  }

  let gen = 0, starting = 0;
  // true when something was running or starting (it settles as 'cancelled'); false when there was nothing to cancel
  function cancel() {
    if (pending) { pending.settle({ status: 'cancelled' }); return true; }
    if (starting) { gen++; return true; }
    return false;
  }

  async function run(job, { timeout = LIMITS.timeoutMs } = {}) {
    if (pending) cancel();
    const my = ++gen; // the newest run wins; an older one that is still starting settles as cancelled
    if (validateJob(job)) return { status: 'invalid-spec' };
    const t = Math.max(50, Math.min(20000, Math.round(Number(timeout) || LIMITS.timeoutMs)));
    starting++;
    let ok = false;
    try {
      ok = await precheck();
      if (ok && my === gen) ok = await ensureBroker();
    } finally { starting--; }
    if (my !== gen) return { status: 'cancelled' };
    if (!ok) return { status: 'disabled', why: 'environment' };
    if (!broker || broker.state !== 'ready') return { status: 'disabled', why: 'broker' };
    return new Promise(resolve => {
      const rid = idFn(), b = broker;
      const p = { rid, job, done: false, stop: null, settle: null };
      p.settle = r => {
        if (p.done) return; p.done = true;
        if (p.stop) { p.stop(); p.stop = null; }
        if (pending === p) pending = null;
        // tell the broker to terminate the worker; harmless if it already did
        if (r.status === 'cancelled' && broker === b) { try { b.frame.contentWindow.postMessage(cancelMsg({ sid: b.sid, rid }), runner); } catch (e) { /* gone */ } }
        resolve(r);
      };
      // the broker enforces `t` itself; if even the broker does not answer, remove it (the iframe is rebuilt next run)
      p.stop = later(() => { p.stop = null; stats.resets++; p.settle({ status: 'timeout', brokerReset: true }); resetBroker(); }, t + graceMs);
      pending = p;
      b.frame.contentWindow.postMessage(runMsg({ sid: b.sid, rid, job, timeout: t }), runner);
    });
  }

  // the broker's own counters (QA evidence): workers created / terminated / alive, stray and late messages
  function brokerStats(ms = 2000) {
    if (!broker || broker.state !== 'ready' || statsReq) return Promise.resolve(null);
    return new Promise(resolve => {
      const rid = idFn(), b = broker;
      const s = { rid, done: null };
      const stop = later(() => { if (statsReq === s) statsReq = null; resolve(null); }, ms);
      s.done = v => { stop(); resolve(v); };
      statsReq = s;
      b.frame.contentWindow.postMessage(statsMsg({ sid: b.sid, rid }), runner);
    });
  }

  return {
    run, cancel, precheck, brokerStats, resetBroker, stats,
    active: () => ({ pending: pending ? 1 : 0, timers: live.timers, listeners: live.listeners, brokers: broker ? 1 : 0, frames: doc.querySelectorAll('iframe.fc-broker').length }),
    current: () => (broker && pending ? { sid: broker.sid, rid: pending.rid } : null),
  };
}

// the game page's runner, created on first use (nothing touches the page when this module is only imported)
let inst = null;
export function jsRunner() {
  if (!inst) {
    const meta = () => document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content') || '';
    inst = createJsRunner({ win: window, doc: document, fetchFn: (u, o) => fetch(u, o), runner: RUNNER_ORIGIN, host: location.origin, pageCsp: meta });
  }
  return inst;
}
