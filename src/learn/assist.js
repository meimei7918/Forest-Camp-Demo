// V2 Sprint 3: "Nora helped with this one" marks, saved. Before, the mark lived in memory, so asking Nora, reloading and then
// answering paid the independent +2. Marks are per question/activity id and never expire; they only lower a FIRST completion
// from independent to guided (+1). Already-completed records are not touched. Shared by the practice bank (learn/ui.js) and
// the study station (ui/study.js); the ids of the two systems do not overlap.
const KEY = 'forest-camp.assist';
let A = {};
try { A = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { A = {}; }
export const helped = id => !!A[id];
export function markHelped(id, day = 0) { if (A[id]) return; A[id] = { day }; try { localStorage.setItem(KEY, JSON.stringify(A)); } catch (e) { /* private mode */ } }
