// FC-FINAL-017: the learner's record for 課程學習站 activities (forest-camp.study). Only PUBLISHED activities write here; the
// review preview never does. Kept separate from forest-camp.learn.v2 so the existing challenge engine and its saves are
// untouched; the reward path is the same (fragment + the 'challenge' event that pays XP), once per activity.
import { emit } from './events.js';

const KEY = 'forest-camp.study';
let st = { attempts: {}, rewarded: {}, unlocks: {}, notes: {} };
try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); if (v && typeof v === 'object') st = { ...st, ...v }; } catch (e) { /* first run */ }
for (const k of ['attempts', 'rewarded', 'unlocks', 'notes']) if (!st[k] || typeof st[k] !== 'object' || Array.isArray(st[k])) st[k] = {};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode */ } };

export const record = () => st;
export const unlocked = k => !!st.unlocks[k];
export function unlock(k, day) { if (st.unlocks[k]) return false; st.unlocks[k] = { day }; save(); emit('studyunlock', { key: k }); return true; }
export function setNote(id, text) { st.notes[id] = String(text).slice(0, 2000); save(); }
const RANK = { reference: 1, guided: 2, independent: 3 };
// one graded attempt; returns { first } where first = this is the first ever pass (the only one that pays)
export function attempt(id, { ok, mode, hints, sawAnswer, misconceptions }) {
  const r = st.attempts[id] ||= { tries: 0, wrong: 0, best: null, hints: 0, sawAnswer: false, last: 0, mis: {} };
  r.tries++; r.last = Date.now(); r.hints = Math.max(r.hints, hints || 0); r.sawAnswer = r.sawAnswer || !!sawAnswer;
  if (!ok) { r.wrong++; for (const m of misconceptions || []) r.mis[m] = (r.mis[m] || 0) + 1; }
  let first = false;
  if (ok) { if (!r.best || RANK[mode] > RANK[r.best]) r.best = mode; if (!st.rewarded[id]) { st.rewarded[id] = mode; first = true; } }
  save();
  return { first };
}
