// V2 Sprint 8 (user decisions 2026-12-13, docs/DECISIONS.md): when a formal learning chain unlocks a lasting game function.
// One principle for every chain that unlocks a professional function (Chain A mineral map, Chain B stock query):
//   1. progression: every step of the chain (c.need) has been passed — any mode; nothing can be skipped by a transfer task;
//   2. verification without the shown answer: the chain's verifying step (c.verify) passed GUIDED or INDEPENDENT, or any of its
//      unseen equivalent variants (c.transfers) passed guided or independent. A reference-answer submission never verifies.
//   3. the variants open only after step 1, so they are a second chance (and a third), not a shortcut; each is new data.
//   Variants share the verifying step's reward group (activity field rewardGroup → learn/ledger.js), so A4 + A5 + A6 together
//   pay at most the lifetime independent amount once. Unlocks already in a save are never taken back.
// Chains without minMode keep the earlier rule (every step passed, any mode). Pure: rec = the study store record.
const RANK = { reference: 1, guided: 2, independent: 3 };
export const bestOf = (rec, id) => rec?.attempts?.[id]?.best || rec?.rewarded?.[id]?.mode || rec?.rewarded?.[id] || null;
export const atLeast = (rec, id, mode) => (RANK[bestOf(rec, id)] || 0) >= RANK[mode];
export const passed = (rec, id) => !!rec?.rewarded?.[id] || !!rec?.attempts?.[id]?.best;
export const stepsPassed = (c, rec) => c.need.every(id => passed(rec, id));
export const verified = (c, rec) => atLeast(rec, c.verify, c.minMode) || (c.transfers || []).some(id => atLeast(rec, id, c.minMode));
export function chainDone(c, rec) {
  if (!c.minMode) return c.need.every(id => !!rec?.rewarded?.[id]);
  return stepsPassed(c, rec) && verified(c, rec);
}
// a transfer variant can be played (for real) once every step is passed
export const transferOpen = (c, rec) => stepsPassed(c, rec);
export const isTransfer = (chains, id) => Object.values(chains).find(c => (c.transfers || []).includes(id)) || null;
// what the player still needs, for the chain page
export function chainNeedText(c, rec, title = id => id) {
  if (!c.minMode) return null;
  const steps = c.need.map(id => `${title(id)} ${passed(rec, id) ? '✔' : '○'}`).join('、');
  const v = `${title(c.verify)}（不看參考答案）${atLeast(rec, c.verify, c.minMode) ? '✔' : '○'}`;
  const t = (c.transfers || []).map(id => `「${title(id)}」${atLeast(rec, id, c.minMode) ? '✔' : '○'}`).join(' 或 ');
  return `① 每一步都做過：${steps}　② 驗證：${v}${t ? `，或沒看過的遷移題 ${t}（不看參考答案）` : ''}`;
}
