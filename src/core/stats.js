// Small counters that nothing else keeps: things made, regions seen, whether the wrong-answer book ever had entries.
const KEY = 'forest-camp.stats';
let s = { make: {}, seen: {}, flags: {} };
try { s = { ...s, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* first run */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* private mode */ } };
export const made = id => s.make[id] || 0;
export function bump(id, n = 1) { s.make[id] = (s.make[id] || 0) + n; save(); }
export const seenCount = () => Object.keys(s.seen).length;
export const flag = k => !!s.flags[k];
export function setFlag(k) { if (!s.flags[k]) { s.flags[k] = 1; save(); } }
window.addEventListener('camp:region', e => { const id = e.detail?.id; if (id != null && !s.seen[id]) { s.seen[id] = 1; save(); } });
window.addEventListener('camp:torchact', e => { if (e.detail?.act === 'upgrade') bump('streetlamp'); });
