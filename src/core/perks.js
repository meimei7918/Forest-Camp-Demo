// Lasting bonuses from handing in the real 作業 Bosses (the 開拓徽章). They only ever add things.
import { st } from './story.js';
import { levelFree } from './progress.js';
import { extraFreeFish } from './projects.js';
import { flag as siteFlag } from './sites.js'; // V2 Sprint 8B: X01 一支新的釣竿 (+2 free catches a day)

export const badges = () => ['A1', 'A2', 'A3', 'A4'].filter(b => st.reports[b]).length;
export const extraFree = () => (st.reports.A1 ? 2 : 0) + (st.reports.A4 ? 2 : 0) + levelFree() + extraFreeFish() + (siteFlag('coop.X01') ? 2 : 0);
export const torchBatch = () => (st.reports.A2 ? 3 : 2);
export const extraCommission = () => (st.reports.A3 ? 1 : 0);
export const lampBonus = () => (st.reports.A4 ? 14 : 0);
