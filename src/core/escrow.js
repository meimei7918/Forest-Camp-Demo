// V2 Sprint 6: construction escrow (Master GDD 倉庫「建材預存可分批提交，不強制先連通倉庫才能升級」). Materials for one
// project (a regional site step, a camp building level, the storage house) can be handed in over several trips; they are held
// for that project and count towards its cost. The backpack holds 20 of a kind, so a cost of wood 36 is no longer impossible
// without the linked warehouse. Handing in takes only what the project still needs. Held materials are never lost: a refund
// puts them back (what does not fit goes to the warehouse by the normal overflow, the rest stays held).
// Save: forest-camp.escrow = { [projectKey]: { [item]: n } }
import { emit } from './events.js';
import * as inv from './inventory.js';

const KEY = 'forest-camp.escrow';
let E = {};
try { E = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { E = {}; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(E)); } catch (e) { /* private mode */ } emit('escrow', {}); };

export const held = key => ({ ...(E[key] || {}) });
export const heldOf = (key, item) => E[key]?.[item] || 0;
export const any = key => Object.values(E[key] || {}).some(n => n > 0);
// what the project still lacks after the held materials AND what you carry
export const still = (key, cost) => Object.fromEntries(Object.entries(cost).map(([k, n]) => [k, Math.max(0, n - heldOf(key, k) - inv.count(k))]).filter(([, n]) => n > 0));
export const covered = (key, cost) => !Object.keys(still(key, cost)).length;
// effective count for display: held + carried
export const countFor = (key, item) => heldOf(key, item) + inv.count(item);
// hand in what you carry, up to what the project still needs; returns { item: n } moved
export function contribute(key, cost) {
  const moved = {};
  for (const [k, n] of Object.entries(cost)) {
    const want = Math.max(0, n - heldOf(key, k)), k2 = Math.min(want, inv.count(k));
    if (k2 > 0) { inv.remove({ [k]: k2 }); (E[key] ||= {})[k] = heldOf(key, k) + k2; moved[k] = k2; }
  }
  if (Object.keys(moved).length) save();
  return moved;
}
// pay the full cost: held materials first, the rest from the inventory. False (and nothing taken) when it falls short.
export function pay(key, cost) {
  if (!covered(key, cost)) return false;
  const rest = Object.fromEntries(Object.entries(cost).map(([k, n]) => [k, Math.max(0, n - heldOf(key, k))]).filter(([, n]) => n > 0));
  inv.remove(rest);
  const h = E[key] || {}; for (const [k, n] of Object.entries(cost)) { h[k] = Math.max(0, (h[k] || 0) - n); if (!h[k]) delete h[k]; }
  if (!Object.keys(h).length) delete E[key];
  save(); return true;
}
// give the held materials back (what fits); returns { item: n } returned
export function refund(key) {
  const h = E[key]; if (!h) return {};
  const back = {};
  // V2 Sprint 7.4: backpack + warehouse room (add() overflows into the warehouse), as documented above
  for (const [k, n] of Object.entries(h)) { const fit = Math.min(n, inv.roomFor(k)); if (fit > 0) { inv.add(k, fit); h[k] -= fit; back[k] = fit; } if (!h[k]) delete h[k]; }
  if (!Object.keys(h).length) delete E[key];
  save(); return back;
}
// V2 Sprint 6.1: give back what is held beyond `cost` (e.g. wood handed in before a cost changed to planks); what does not fit
// stays held. Returns { item: n } returned.
export function release(key, cost) {
  const h = E[key]; if (!h) return {};
  const back = {};
  for (const [k, n] of Object.entries(h)) { const extra = n - (cost[k] || 0); const fit = Math.min(Math.max(0, extra), inv.roomFor(k)); if (fit > 0) { inv.add(k, fit); h[k] -= fit; back[k] = fit; } if (!h[k]) delete h[k]; }
  if (!Object.keys(h).length) delete E[key];
  if (Object.keys(back).length) save();
  return back;
}
export const all = () => JSON.parse(JSON.stringify(E));
