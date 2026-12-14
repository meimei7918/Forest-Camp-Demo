// V2 sprint (user decision 2026-12-12): one rule for first-completion learning fragments, used by every engine.
//   independent +2 · guided (hints / Nora help on this problem) +1 · reference answer viewed 0
// Each activity still pays only once (the engines keep their own "first" records), so looking at the answer and
// resubmitting the same question can no longer earn fragments. Practice stays unlimited; it just pays nothing again.
export const FRAGMENTS = Object.freeze({ independent: 2, guided: 1, reference: 0 });
export const fragmentsFor = mode => FRAGMENTS[mode] ?? 0;
export const paidText = mode => (fragmentsFor(mode) ? `靈感碎片 +${fragmentsFor(mode)}` : '看過參考答案，這題不給碎片（可以繼續練習）');
