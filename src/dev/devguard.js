// FC-FINAL-015B developer exploration mode: storage isolation. Classic script, loaded before the game modules.
// Active only with ?dev=1 on a local host (localhost, 127.0.0.1, [::1]); otherwise it does nothing at all.
// In dev mode the page gets an IN-MEMORY localStorage: a copy of this origin's storage at load time (or empty with
// &fresh=1). Every write (saves, clock, regions, learning records, achievements) stays in memory and is gone on reload,
// so the real save in this browser is never written or overwritten.
(function () {
  var q = new URLSearchParams(location.search);
  var local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if (q.get('dev') !== '1' || !local) return;
  var data = new Map();
  if (q.get('fresh') !== '1') {
    try { var real = window.localStorage; for (var i = 0; i < real.length; i++) { var k = real.key(i); data.set(k, real.getItem(k)); } } catch (e) { /* storage blocked: start empty */ }
  }
  var api = {
    getItem: function (k) { k = String(k); return data.has(k) ? data.get(k) : null; },
    setItem: function (k, v) { data.set(String(k), String(v)); },
    removeItem: function (k) { data.delete(String(k)); },
    clear: function () { data.clear(); },
    key: function (i) { return Array.from(data.keys())[i] ?? null; },
  };
  var shim = new Proxy(api, {
    get: function (t, p) { if (p === 'length') return data.size; if (p in t) return t[p]; return typeof p === 'string' && data.has(p) ? data.get(p) : undefined; },
    set: function (t, p, v) { data.set(String(p), String(v)); return true; },
    has: function (t, p) { return p in t || data.has(p); },
    deleteProperty: function (t, p) { data.delete(String(p)); return true; },
    ownKeys: function () { return Array.from(data.keys()); },
    getOwnPropertyDescriptor: function (t, p) { return data.has(p) ? { value: data.get(p), enumerable: true, configurable: true, writable: true } : undefined; },
  });
  Object.defineProperty(window, 'localStorage', { value: shim, configurable: true });
  window.__FC_DEV = { storage: 'memory', fresh: q.get('fresh') === '1', keys: data.size };
})();
