// Small switches the player can flip (kept in the browser). `?nomon` in the address turns monsters off for that visit (used by the tests).
import { emit } from './events.js';
const KEY = 'forest-camp.opts';
export const opts = { monsters: true };
try { Object.assign(opts, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* first run */ }
const forced = new URLSearchParams(location.search).has('nomon');
export const monstersOn = () => opts.monsters && !forced;
export function setOpt(k, v) {
  opts[k] = v;
  try { localStorage.setItem(KEY, JSON.stringify(opts)); } catch (e) { /* private mode */ }
  emit('opts', { ...opts });
}
