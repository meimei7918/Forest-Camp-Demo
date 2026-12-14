// 櫃子: a piece of furniture (bought in 改建目錄, set down with Q) that keeps materials. One cabinet holds at most 4 kinds, up to 100 of each.
// Its contents live with the story save (st.free[room].fd_cabinet.units[n]) and stay with the cabinet when it is moved or picked up.
import { st, save } from './story.js';
import * as inv from './inventory.js';

export const KINDS = 4, MAX = 100;
const entry = b => ((st.free ||= {})[b] ||= {}).fd_cabinet;
export const unit = (b, uid) => { const e = entry(b); if (!e) return null; e.units ||= []; return (e.units[uid] ||= { items: {} }); };
export const kinds = u => Object.keys(u.items).filter(k => u.items[k] > 0).length;
export const roomFor = (u, id) => ((u.items[id] || 0) > 0 ? MAX - u.items[id] : kinds(u) < KINDS ? MAX : 0);
export function deposit(b, uid, id, n) {
  const u = unit(b, uid); if (!u || inv.EXEMPT.includes(id)) return 0;
  const put = Math.min(n, roomFor(u, id), inv.bagCount(id)); if (put <= 0) return 0;
  inv.removeBag(id, put); u.items[id] = (u.items[id] || 0) + put; save(); return put;
}
export function withdraw(b, uid, id, n) {
  const u = unit(b, uid); if (!u) return 0;
  const k = Math.min(n, u.items[id] || 0, inv.room(id)); if (k <= 0) return 0;
  u.items[id] -= k; if (!u.items[id]) delete u.items[id]; save(); inv.add(id, k); return k;
}
