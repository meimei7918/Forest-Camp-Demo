// In-game time. V2 Sprint 3 (GDD R06): one full 24-hour day is 20 real minutes (1.2 game minutes per second), and the game
// day rolls over at 07:00 for everything (chests, resources, services, production) — not at midnight. Menus, dialogue, learning
// and the AI panel pause it (callers just stop ticking). The save format ({ day, minutes }) is unchanged; clock.day now counts
// 07:00-to-07:00 days, so a save stored between 00:00 and 07:00 gets one extra rollover at its next 07:00 (harmless, one time).
import { emit } from './events.js';

export const MIN_PER_SEC = 1.2;
export const ROLL = 7 * 60; // 07:00
const KEY = 'forest-camp.clock';
export const clock = { day: 1, minutes: 7 * 60 };
try { Object.assign(clock, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* first run */ }

let acc = 0, lastShown = -1;
export const hhmm = () => `${String(Math.floor(clock.minutes / 60)).padStart(2, '0')}:${String(Math.floor(clock.minutes % 60 / 10) * 10).padStart(2, '0')}`;
export const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(clock)); } catch (e) { /* private mode */ } };

function announce() {
  const key = clock.day * 10000 + Math.floor(clock.minutes / 10);
  if (key !== lastShown) { lastShown = key; persist(); emit('clock', { day: clock.day, time: hhmm(), minutes: clock.minutes, tint: tint(clock.minutes) }); }
}

export const freeze = { on: false }; // FC-FINAL-015B developer mode: hold the clock still
// V2 Sprint 5: the clock stops while the page is hidden (another tab, minimised window, phone locked, page frozen), and the
// first frame after it comes back is thrown away, so nothing catches up. Offline time never counts: the save holds only
// { day, minutes } and nothing compares wall-clock dates. The 250 ms per-frame cap below stays as a second guard.
export const away = { hidden: false, skip: false };
export function setHidden(h) { away.hidden = !!h; if (h) persist(); else { away.skip = true; acc = 0; } }
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('visibilitychange', () => setHidden(document.visibilityState === 'hidden'));
  if (typeof window !== 'undefined') { window.addEventListener('pagehide', () => setHidden(true)); window.addEventListener('pageshow', () => setHidden(document.visibilityState === 'hidden')); }
}
export function tick(dtMs) {
  if (freeze.on) { announce(); return; }
  if (away.hidden) return;
  if (away.skip) { away.skip = false; return; }
  // V2 Sprint 4: one frame never counts for more than 250 ms, so a stalled or backgrounded tab cannot catch up time
  acc += Math.min(Math.max(dtMs, 0), 250) / 1000 * MIN_PER_SEC;
  const m = Math.floor(acc);
  if (m > 0) { acc -= m; advance(m); } else announce();
}

// returns true when the day rolled over
// V2 Sprint 4: one 'newday' per 07:00 crossed (a multi-day jump used to send one event, so daily payouts, the orchard and the
// regional sites counted it as a single day). Each event carries { day, skipped } so listeners that only show a toast can skip
// the in-between days (skipped > 0 = more days follow in this same jump).
export function advance(mins) {
  let rolled = 0;
  for (let left = mins; left > 0;) { // step so that every 07:00 crossed is one new day
    const toRoll = clock.minutes < ROLL ? ROLL - clock.minutes : 1440 - clock.minutes + ROLL, step = Math.min(left, toRoll);
    clock.minutes += step; left -= step;
    if (clock.minutes >= 1440) clock.minutes -= 1440;
    if (step === toRoll) { clock.day++; rolled++; }
  }
  announce();
  for (let i = rolled - 1; i >= 0; i--) emit('newday', { day: clock.day - i, skipped: i });
  return rolled > 0;
}

export function sleepUntilMorning() {
  const before = clock.day;
  clock.day++; // the next 07:00 is always a new game day
  clock.minutes = ROLL;
  announce();
  persist();
  if (clock.day !== before) emit('newday', { day: clock.day });
}

// rgb multiplier for the screen overlay
const KEYS = [[0, [62, 72, 124]], [300, [70, 80, 130]], [390, [214, 196, 214]], [480, [255, 255, 255]], [1020, [255, 255, 255]], [1110, [255, 214, 170]], [1200, [150, 130, 170]], [1290, [62, 72, 124]], [1440, [62, 72, 124]]];
export function tint(m) {
  for (let i = 1; i < KEYS.length; i++) {
    if (m <= KEYS[i][0]) {
      const [t0, c0] = KEYS[i - 1], [t1, c1] = KEYS[i], k = (m - t0) / (t1 - t0);
      return c0.map((v, j) => Math.round(v + (c1[j] - v) * k));
    }
  }
  return [255, 255, 255];
}
