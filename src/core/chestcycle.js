// V2 Sprint 6: the treasure-chest refresh schedule (Master GDD 寶箱 / CHEST-038). Pure functions of the game day, so a reload never
// refreshes anything and tests can run them in Node.
//   - every chest SLOT (a fixed list: regional slots, outpost slots, island slots) shows one chest at a time;
//   - day 1, 6, 11, … (every 5th day) all slots get a new chest (new place, new tier) — the full refresh;
//   - on the other days 5 slots, chosen by a seed of that day, get a new chest; the rest stay as they were (opened or not);
//   - a chest's id is `${slot}@${gen}` (gen = the day it appeared), so opened chests stay opened until their slot refreshes.
export const FULL_EVERY = 5, DAILY = 5;
export const cycleStart = d => Math.max(1, d - ((Math.max(1, d) - 1) % FULL_EVERY));
export const isFullDay = d => cycleStart(d) === d;
// small seeded PRNG (mulberry32)
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// the 5 slots (indexes) refreshed on day k (k not a full day)
// V2 Sprint 7.4: `pool` = the slot indexes that take part in the daily refresh (default: all, as before). The world passes the slots
// that always hold a chest, so the 5 daily picks never land on an outpost slot with no outpost built (fewer than 5 were visible).
export function picks(k, n, pool) { const R = rng(k * 2654435761 + 97), idx = pool ? [...pool] : [...Array(n).keys()]; n = idx.length; for (let i = n - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; } return idx.slice(0, Math.min(DAILY, n)); }
// gen (appearance day) of every slot on day d
export function gens(d, n, pool) {
  const c0 = cycleStart(d), g = Array(n).fill(c0);
  for (let k = c0 + 1; k <= d; k++) for (const i of picks(k, n, pool)) g[i] = k;
  return g;
}
// which slots changed between day d-1 and day d (all on a full day)
export const changed = (d, n, pool) => (isFullDay(d) ? [...Array(n).keys()] : picks(d, n, pool));
