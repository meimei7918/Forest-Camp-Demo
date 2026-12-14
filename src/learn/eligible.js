// FC-FINAL-003 / FC-FINAL-004: which questions a 綜合試煉 (core/trial.js) may draw right now.
// A trial must be fully solved and has no skip, so it may only hold questions that can really be won in this runtime.
// Pure (no DOM, no network): learn/ui.js uses it in the page and tests/trial_eligibility.test.mjs uses it in Node.
// The rules follow ask() in learn/ui.js and runner.js exactly:
//   choice     – the picked option is compared with q.answer on the page
//   short      – the typed text is compared with q.answer / q.alts on the page
//   selfcheck  – the player compares their answer with the key points and confirms it
//   code       – runner.js: 'source' / 'answer' tests are string checks on the page; 'fn' / 'var' / 'fn_range' / 'regex' need
//                the separate JavaScript runner; RELEASE: 'dom' / 'style' / 'zorder' are judged without running code (htmlcheck.js), 'run' stays paused.
// Nothing here re-enables a paused check or marks anything correct; it only decides what a trial may ask.
import { planTests } from './jsproto.js';

const SIMPLE = ['choice', 'short', 'selfcheck'];
const isCode = q => !SIMPLE.includes(q.format);

// true when the question is a code question whose tests need the JavaScript runner (and nothing paused)
export function needsRunner(q) {
  if (!q || !isCode(q)) return false;
  const p = planTests(q.tests || [], '');
  return p.status === 'ok' && p.worker === true;
}

// why a question can or cannot be finished right now: 'ok' | 'paused' | 'needs-runner' | 'no-tests' | 'bad-data'
export function eligibility(q, runnerOk = false) {
  if (!q) return 'bad-data';
  if (q.format === 'choice') return Array.isArray(q.options) && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length ? 'ok' : 'bad-data';
  if (q.format === 'short') return q.answer != null && String(q.answer).trim() !== '' ? 'ok' : 'bad-data';
  if (q.format === 'selfcheck') return 'ok';
  const tests = q.tests || [];
  if (!tests.length) return 'no-tests'; // ask() can never call win() for a code question with nothing to check
  const p = planTests(tests, '');
  if (p.status === 'unsupported') return 'paused';
  if (p.status !== 'ok') return 'bad-data';
  return p.worker && !runnerOk ? 'needs-runner' : 'ok';
}

export const completableNow = (q, runnerOk = false) => eligibility(q, runnerOk) === 'ok';
