// Checks a question's tests. Same test kinds as content/tools/validate.js.
// FC-V0-C-SEC-004 P2-W1: learner code no longer runs on the game's origin (the old same-origin srcdoc iframe and its eval
// are gone). fn / var / fn_range / regex run in a terminable worker on the separate runner origin (jsrun.js); source /
// answer are plain string comparisons here. RELEASE: dom / style / zorder are judged again WITHOUT running learner code
// (htmlcheck.js: inert parse + script-less layout frame); run (learner JS acting on a page, jQuery) stays PAUSED.
// Anything that is not a real answer (paused kind, time limit, cancel, bad spec, no safe runner) is NOT graded: no
// reward, no wrong-book entry, no streak change. There is no fallback to a weaker way of running code.
import { planTests, workerJob, judge, judgeString, STRING_KINDS, PAGE_KINDS, STATUS_TEXT, LIMITS } from './jsproto.js';
import { jsRunner } from './jsrun.js';
import { judgePage } from './htmlcheck.js';

// human-readable name for a test. It says what is being looked at, never the answer itself: a source token is only named when the
// prompt already names it.
export function describe(t, q) {
  const inPrompt = x => typeof x === 'string' && q && q.prompt && q.prompt.replace(/\s+/g, '').includes(x.replace(/\s+/g, ''));
  switch (t.kind) {
    case 'dom': return `頁面要有${t.count != null ? ` ${t.count} 個` : ''}「${t.selector}」${t.text != null ? '，文字內容要對' : ''}${t.attr ? '，屬性要對' : ''}${t.style ? '，樣式要對' : ''}`;
    case 'style': return `「${t.selector}」的 ${t.prop} 要正確`;
    case 'source':
      if (t.label) return t.label;
      if (typeof t.notContains === 'string') return inPrompt(t.notContains) ? `不能用「${t.notContains}」` : '寫法不能用被禁止的方式';
      if (t.notContains) return inPrompt(t.contains) ? `不能用「${t.contains}」` : '寫法不能用被禁止的方式';
      return inPrompt(t.contains) ? `程式裡要用到「${t.contains}」` : '寫法需要符合題目要求（看看題目指定了什麼語法）';
    case 'fn': return `呼叫 ${t.call} 要得到正確結果`;
    case 'fn_range': return `${t.call} 的結果要在 ${t.min}～${t.max} 之間${t.integer ? '，而且是整數' : ''}（試 ${t.runs || 50} 次）`;
    case 'var': return `變數 ${t.name} 的值要正確`;
    case 'run': return `${t.action ? `執行 ${t.action} 之後` : '程式執行後'}，這個條件要成立：${t.assert}`;
    case 'answer': return '答案要正確';
    case 'regex': return t.label || '寫法需要符合要求';
    case 'zorder': return `${t.above} 要疊在 ${t.below} 上方`;
    default: return '自己檢查看看';
  }
}

// shown before any check when a question contains a paused kind ('' when nothing is paused)
export function pausedNotice(tests) {
  const p = planTests(Array.isArray(tests) ? tests : [], '');
  return p.status === 'unsupported' ? STATUS_TEXT.unsupported : '';
}
export const PREVIEW_PAUSED = '即時預覽暫停中（安全更新）：頁面不會在這裡執行。純 JavaScript 題仍可按「檢查」。';
// RELEASE: HTML questions get a live preview again: the cleaned page in a frame that cannot run any script
export const PREVIEW_SAFE = '預覽只顯示 HTML／CSS，不會執行任何 <script> 或事件程式。';
export const PREVIEW_JS = 'JavaScript 題沒有頁面預覽：按「執行檢查」會在獨立的安全執行環境（另一個網站來源的 worker）執行。';
export const isHtmlQuestion = (q, code = '') => q.lang === 'html' || (q.lang !== 'js' && /^\s*</.test(code || q.starter || ''));

// -> [{ ok: true|false, kind, label, note }] with two extra properties on the array:
//    .ungraded  null when graded, otherwise one of jsproto UNGRADED ('unsupported', 'timeout', 'cancelled', ...)
//    .notice    text to show when ungraded
// When ungraded, every item has ok: undefined and callers must not grade, reward or record anything.
export async function runTests(q, code, { run = (job, o) => jsRunner().run(job, o), page = judgePage } = {}) {
  const tests = (q && q.tests) || [];
  const label = t => describe(t, q);
  const ungraded = status => {
    const out = tests.map(t => ({ ok: undefined, kind: t && t.kind, label: t && typeof t === 'object' ? label(t) : '', note: '' }));
    out.ungraded = status; out.notice = STATUS_TEXT[status] || STATUS_TEXT.disabled;
    return out;
  };
  const src = typeof code === 'string' ? code : '';
  const plan = planTests(tests, src);
  if (plan.status !== 'ok') return ungraded(plan.status);
  const out = []; out.ungraded = null; out.notice = '';
  // page tests are judged together (one inert parse, at most one script-less layout frame); null = no safe way to judge
  const pageTests = tests.filter(t => PAGE_KINDS.includes(t.kind));
  const pageRes = pageTests.length ? await page(pageTests, src) : [];
  if (!pageRes || pageRes.length !== pageTests.length) return ungraded('disabled');
  let pi = 0;
  for (const t of tests) {
    if (STRING_KINDS.includes(t.kind)) { const r = judgeString(t, src); out.push({ ok: r.ok, kind: t.kind, label: label(t), note: r.note }); continue; }
    if (PAGE_KINDS.includes(t.kind)) { const r = pageRes[pi++]; out.push({ ok: r.ok === true, kind: t.kind, label: label(t), note: r.ok ? '' : r.note || '' }); continue; }
    const r = await run(workerJob(t, src), { timeout: LIMITS.timeoutMs });
    if (!r || r.status !== 'done') {
      const s = r && ['timeout', 'cancelled', 'invalid-spec'].includes(r.status) ? r.status : 'disabled';
      return ungraded(s); // one test that could not really run: the whole question is not graded
    }
    const j = judge(t, r.out);
    out.push({ ok: j.ok, kind: t.kind, label: label(t), note: j.ok ? '' : j.note });
  }
  return out;
}
