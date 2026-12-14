// FC-FINAL-017: grading and learner-profile logic for curriculum activities (課程學習站). Pure functions: no DOM, no storage,
// no network, no eval. The game (ui/study.js), the validator (tools/curriculum/validate.mjs) and the tests all use this
// same file, so the deterministic assessment cases in an activity are checked by exactly the code the player meets.
//
// Activity formats (all answers are data; nothing a learner types is ever run):
//   choice  { options[], answer: i }                                   one right option
//   order   { steps[{id,text}], answer[ids], before?[[a,b,misc?]] }     with `before`, ANY order that keeps every pair a→b
//                                                                       passes (steps that may happen in either order are left
//                                                                       unconstrained); without it the answer order is required
//   match   { items[{id,text}], targets[{id,text}], answer{item:target}, accept?{item:[targets]}, wrongMisc?{"item>target":misc} }
//   multi   { parts[{id, prompt, options[], answer, optionMisc?}] }     structured sub-questions (trace / debug); all must be right
//   design  { parts[{id, prompt, options[], required[i], forbidden?[i], optionMisc?}], rubric[{part, text}] }
//                                                                       multi-select per part: every required option, no
//                                                                       forbidden one; other options are acceptable extras
// Choice / multi / design options may name a misconception (optionMisc: { "<option index>": "<misconception id>" }).

export const FORMATS = ['choice', 'order', 'match', 'multi', 'design'];
export const FAMILIES = { sequence: '執行流程與順序', architecture: '架構與檔案分工', concept: '概念理解與比較', trace: '程式追蹤', debug: '系統除錯', design: '完整應用設計', syntax: '語法與寫法' };
export const ORIGINS = { 'ai-generated': 'AI 生成', adapted: '改編自課程', imported: '課程原題', 'human-authored': '人工撰寫', template: '模板變體' };
export const STATUS = ['draft', 'validated', 'human-reviewed', 'approved', 'published', 'rejected'];
export const STATUS_LABEL = { draft: '草稿', validated: '已通過自動檢查', 'human-reviewed': '已人工審閱', approved: '已核准', published: '已發布', rejected: '已退回', imported: '課程原題（未審）' };

// ---- grading ---------------------------------------------------------------------------------------------------------------
// returns { ok, parts: [{ id, ok, detail }], misconceptions: [ids], feedback: [text] }
export function grade(a, response) {
  const g = GRADERS[a.format];
  if (!g) return { ok: false, parts: [], misconceptions: [], feedback: ['不支援的題型'] };
  try { return g(a, response ?? {}); } catch (e) { return { ok: false, parts: [], misconceptions: [], feedback: ['作答格式不正確'] }; }
}
const uniq = a => [...new Set(a.filter(Boolean))];
const GRADERS = {
  choice(a, r) {
    const pick = Number(r.pick), ok = pick === a.answer;
    const mis = ok ? [] : [a.optionMisc?.[pick]];
    return { ok, parts: [{ id: 'q', ok }], misconceptions: uniq(mis), feedback: ok ? [] : [a.optionFeedback?.[pick] || '這個選項不對。'] };
  },
  order(a, r) {
    const seq = Array.isArray(r.order) ? r.order.map(String) : [], ids = a.steps.map(s => s.id);
    if (seq.length !== ids.length || new Set(seq).size !== ids.length || !seq.every(id => ids.includes(id))) return { ok: false, parts: [], misconceptions: [], feedback: ['每個步驟都要排進去，而且只能用一次。'] };
    const pos = Object.fromEntries(seq.map((id, i) => [id, i])), name = id => a.steps.find(s => s.id === id)?.text || id;
    const rules = a.before?.length ? a.before : a.answer.slice(1).map((id, i) => [a.answer[i], id]);
    const broken = rules.filter(([x, y]) => pos[x] > pos[y]);
    const parts = rules.map(([x, y]) => ({ id: `${x}<${y}`, ok: pos[x] < pos[y] }));
    return { ok: !broken.length, parts, misconceptions: uniq(broken.map(b => b[2])), feedback: broken.slice(0, 2).map(([x, y]) => `「${name(x)}」必須發生在「${name(y)}」之前。`) };
  },
  match(a, r) {
    const pairs = r.pairs || {}, parts = [], mis = [], fb = [];
    for (const it of a.items) {
      const got = pairs[it.id], okSet = a.accept?.[it.id] || [a.answer[it.id]], ok = okSet.includes(got);
      parts.push({ id: it.id, ok });
      if (!ok) { mis.push(a.wrongMisc?.[`${it.id}>${got}`]); if (fb.length < 2) fb.push(got ? `「${it.text}」配到「${a.targets.find(t => t.id === got)?.text || got}」不對。` : `「${it.text}」還沒有配對。`); }
    }
    return { ok: parts.every(p => p.ok), parts, misconceptions: uniq(mis), feedback: fb };
  },
  multi(a, r) {
    const picks = r.picks || {}, parts = [], mis = [], fb = [];
    for (const p of a.parts) {
      const pick = Number(picks[p.id]), ok = pick === p.answer;
      parts.push({ id: p.id, ok });
      if (!ok) { mis.push(p.optionMisc?.[pick]); fb.push(`${p.label || p.id}：${Number.isInteger(pick) && pick >= 0 ? (p.optionFeedback?.[pick] || '再想想。') : '還沒作答。'}`); }
    }
    return { ok: parts.every(p => p.ok), parts, misconceptions: uniq(mis), feedback: fb.slice(0, 3) };
  },
  design(a, r) {
    const sel = r.sel || {}, parts = [], mis = [], fb = [];
    for (const p of a.parts) {
      const chosen = new Set((sel[p.id] || []).map(Number));
      const missing = p.required.filter(i => !chosen.has(i)), bad = (p.forbidden || []).filter(i => chosen.has(i));
      const ok = !missing.length && !bad.length;
      parts.push({ id: p.id, ok, detail: { missing, bad } });
      for (const i of bad) mis.push(p.optionMisc?.[i]);
      if (!ok) fb.push(`${p.label || p.id}：${bad.length ? `「${p.options[bad[0]]}」放在這裡不合適` : `還少了 ${missing.length} 個必要的部分`}。`);
    }
    return { ok: parts.every(p => p.ok), parts, misconceptions: uniq(mis), feedback: fb.slice(0, 3) };
  },
};

// the reference answer as a response (used by "看解答", by the validator and by the tests)
export function referenceResponse(a) {
  switch (a.format) {
    case 'choice': return { pick: a.answer };
    case 'order': return { order: [...a.answer] };
    case 'match': return { pairs: { ...a.answer } };
    case 'multi': return { picks: Object.fromEntries(a.parts.map(p => [p.id, p.answer])) };
    case 'design': return { sel: Object.fromEntries(a.parts.map(p => [p.id, [...p.required]])) };
    default: return {};
  }
}

// ---- completion mode (same three modes as the existing challenge engine, learn/ui.js) ------------------------------------------
export const RANK = { reference: 1, guided: 2, independent: 3 };
export const MODE_LABEL = { independent: '獨立完成', guided: '提示協助', reference: '參考答案' };
export const modeOf = (hintsUsed, sawAnswer) => (sawAnswer ? 'reference' : hintsUsed > 0 ? 'guided' : 'independent');

// ---- learner profile ---------------------------------------------------------------------------------------------------------------
// rec = { attempts: { [activityId]: { tries, wrong, best: mode|null, hints, sawAnswer, last, mis: { [miscId]: n } } } }
// A question that was only opened, or only solved after seeing the answer, never counts as mastered.
export function profile(rec, activities, now = Date.now()) {
  const byConcept = {}, misc = {};
  for (const a of activities) {
    const r = rec.attempts?.[a.id]; if (!r) continue;
    for (const c of a.concepts || []) {
      const e = byConcept[c] ||= { concept: c, tries: 0, wrong: 0, independent: 0, guided: 0, reference: 0, last: 0 };
      e.tries += r.tries || 0; e.wrong += r.wrong || 0; e.last = Math.max(e.last, r.last || 0);
      if (r.best) e[r.best]++;
    }
    for (const [m, n] of Object.entries(r.mis || {})) misc[m] = (misc[m] || 0) + n;
  }
  const concepts = Object.values(byConcept).map(e => ({ ...e, mastered: e.independent > 0 && e.wrong <= e.tries / 2, weak: e.wrong > 0 && (e.independent === 0 || e.wrong / Math.max(1, e.tries) > 0.5) }));
  const weak = concepts.filter(c => c.weak).sort((x, y) => y.wrong - x.wrong || y.last - x.last);
  const repeated = Object.entries(misc).filter(([, n]) => n >= 2).sort((x, y) => y[1] - x[1]).map(([id, n]) => ({ id, n }));
  const recent = concepts.filter(c => now - c.last < 3 * 864e5).sort((x, y) => y.last - x.last).map(c => c.concept);
  const status = id => { const r = rec.attempts?.[id]; return !r ? 'new' : r.best === 'independent' ? 'independent' : r.best === 'guided' ? 'guided' : r.best === 'reference' ? 'reference' : 'tried'; };
  return { concepts, weak, repeated, recent, status };
}
// follow-ups: activities that share a weak concept or target a repeated misconception, not yet done independently, weakest first
export function recommend(rec, activities, n = 4) {
  const p = profile(rec, activities), weakSet = new Set(p.weak.map(c => c.concept)), misSet = new Set(p.repeated.map(m => m.id));
  return activities
    .filter(a => p.status(a.id) !== 'independent')
    .map(a => ({ a, score: (a.concepts || []).filter(c => weakSet.has(c)).length * 2 + (a.misTargets || []).filter(m => misSet.has(m)).length * 3 + (p.status(a.id) === 'new' ? 0.5 : 0) }))
    .filter(x => x.score > 0.5).sort((x, y) => y.score - x.score).slice(0, n).map(x => x.a);
}
