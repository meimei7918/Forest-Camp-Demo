// The wrong-answer book. Nothing here costs anything; it only remembers what to look at again.
const KEY = 'forest-camp.wrong';
let book = {};
try { book = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { book = {}; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(book)); } catch (e) { /* private mode */ } };

// rough error type from the question: what kind of check the learner failed
export function categorize(q, failedKinds = []) {
  const k = failedKinds[0];
  if (q.format === 'choice') return '概念理解';
  if (q.format === 'short') return '名詞與拼寫';
  if (k === 'dom') return 'HTML 結構';
  if (k === 'style') return 'CSS 樣式';
  if (k === 'source') return '語法寫法';
  if (['fn', 'fn_range', 'var', 'answer'].includes(k)) return '邏輯與結果';
  if (['run', 'zorder'].includes(k)) return '行為與 DOM';
  return '其他';
}
// 今日複習: a wrong answer comes back after 1, 3, 7, 14 and 30 days; a miss starts the ladder over. Reviews never cost anything.
const DAY = 864e5, LADDER = [1, 3, 7, 14, 30];
export function wrong(q, kinds) {
  const e = book[q.id] || { n: 0, resolved: false };
  e.n++; e.last = Date.now(); e.cat = categorize(q, kinds); e.resolved = false; e.box = 0; e.due = e.last + DAY; book[q.id] = e; save();
}
export function solved(q) {
  const e = book[q.id]; if (!e) return;
  const now = Date.now();
  if (!e.resolved || now >= dueOf(e)) { e.box = Math.min((e.box || 0) + 1, LADDER.length); e.due = now + (LADDER[e.box] || 0) * DAY; }
  e.resolved = true; save();
}
const dueOf = e => e.due ?? (e.last || 0) + DAY;
// questions to look at today: every still-open mistake, plus fixed ones whose next interval has come round (the ladder ends after the 30-day step)
export const due = (now = Date.now()) => entries().filter(e => !e.resolved || ((e.box || 0) < LADDER.length && now >= dueOf(e)));
export const REASONS = [['concept', '概念不懂'], ['careless', '粗心／看錯'], ['syntax', '不會寫／語法'], ['spell', '拼字／名稱'], ['guess', '猜的']];
export function setWhy(id, why) { if (book[id]) { book[id].why = book[id].why === why ? '' : why; save(); } }
export const entries = () => Object.entries(book).map(([id, e]) => ({ id, ...e }));
export const open = () => entries().filter(e => !e.resolved);
