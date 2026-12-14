// FC-FINAL-014: OPTIONAL server pathway for Nora (see server/nora-server.mjs). Off unless BOTH are true:
//   1. the page was opened with ?nora=server (or the Hosted AI Edition meta tag is present and ?nora=offline is not), and
//   2. the same-origin server reports GET /api/nora/status → { enabled: true }.
// Otherwise nothing changes: the in-browser offline prototype (core/noraProvider.js) stays the provider.
// The browser never holds an API key, never talks to any other host (CSP connect-src 'self'), and any failure — network,
// HTTP error, timeout, malformed answer — falls back to the offline prototype for that question. Answers are still validated
// and rendered as plain text by ui/noraChat.js. Nothing here can change the game or the save.
import { createMockProvider, validateResponse, LIMITS } from './noraProvider.js';

// RELEASE 2026-12-14: the Hosted AI Edition's index.html carries <meta name="forest-camp-nora" content="server"> (added by
// tools/release/build-editions.mjs), so players need no URL parameter there. ?nora=offline always forces the offline prototype.
export const wantsServer = (search = globalThis.location?.search || '', doc = globalThis.document) => {
  const q = new URLSearchParams(search).get('nora');
  if (q === 'server') return true;
  if (q === 'offline') return false;
  return doc?.querySelector?.('meta[name="forest-camp-nora"]')?.getAttribute?.('content') === 'server';
};

export function createServerProvider(info, { fetchFn = globalThis.fetch, timeout, fallback = createMockProvider({ delay: 0 }) } = {}) {
  // a real model needs longer than the rule-based mock: follow the server's own limit (+1 s), never unbounded
  timeout ??= Math.max(7000, Math.min(50000, (Number(info?.timeoutMs) || 0) + 3000 || 7000));
  const label = String(info?.label || '本機伺服器').slice(0, 80);
  return {
    info: Object.freeze({ id: 'server', label: `${label}；伺服器沒回應時改用離線原型`, offline: !!info?.offline, server: true, model: typeof info?.model === 'string' ? info.model.slice(0, 60) : null, mock: !!info?.mock, timeoutMs: timeout }),
    async respond({ message, context, history, signal }) {
      const ctl = typeof AbortController === 'function' ? new AbortController() : null;
      if (signal?.aborted) throw new Error('cancelled');
      signal?.addEventListener?.('abort', () => ctl?.abort(), { once: true }); // the chat window closed: stop the request
      const timer = setTimeout(() => ctl?.abort(), timeout);
      try {
        const res = await fetchFn('/api/nora', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl?.signal, credentials: 'same-origin',
          body: JSON.stringify({ message: String(message).slice(0, LIMITS.input), context: context || {}, history: (history || []).slice(-LIMITS.sendHistory) }),
        });
        if (!res.ok) throw new Error(`http ${res.status}`);
        return validateResponse(await res.json());
      } catch (e) {
        if (signal?.aborted) throw new Error('cancelled');
        const r = await fallback.respond({ message, context, history });
        return { text: `（伺服器這次沒有回答，改由離線原型回答。）\n${r.text}`, category: r.category, route: 'fallback', source: 'fallback', reason: String(e.message || 'server error').slice(0, 80) }; // DEMO 2026-12-14
      } finally { clearTimeout(timer); }
    },
  };
}

// called once at start-up (main.js); resolves to the provider that was installed, or null when staying offline
export async function maybeUseServer(setProvider, { search, fetchFn = globalThis.fetch } = {}) {
  if (!wantsServer(search) || typeof fetchFn !== 'function') return null;
  try {
    const res = await fetchFn('/api/nora/status', { credentials: 'same-origin' });
    if (!res.ok) return null;
    const st = await res.json();
    if (!st || st.enabled !== true || !st.provider) return null;
    const p = createServerProvider(st.provider, { fetchFn });
    setProvider(p);
    return p;
  } catch (e) { return null; }
}
