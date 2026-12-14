// How many 知識怪物 were beaten today and in total (for the daily 討伐委託 and 開拓等級).
import { clock } from './clock.js';
const KEY = 'forest-camp.kills';
let k = { total: 0, day: 0, today: 0 };
try { k = { ...k, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* first run */ }
export const killsToday = () => (k.day === clock.day ? k.today : 0);
export const killsTotal = () => k.total;
export function addKill() {
  if (k.day !== clock.day) { k.day = clock.day; k.today = 0; }
  k.today++; k.total++;
  try { localStorage.setItem(KEY, JSON.stringify(k)); } catch (e) { /* private mode */ }
}
window.addEventListener('camp:monsterkill', addKill);
