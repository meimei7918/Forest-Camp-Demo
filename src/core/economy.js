// Where the materials come from. Wood and stone are everywhere; the rest belong to a region, so the wild regions each have something
// the others do not, and the big builds (core/projects.js, ui/build.js) ask for them.
import { oreBoost as ob } from './projects.js';

const CHEST = { 0: 'flower', 1: 'ore', 2: 'crystal', 3: 'darkwood', 5: 'reed', 6: 'peat', 7: 'wheat', 8: 'fruit', 9: 'coral' };
const BY_KIND = { tree: { 3: 'darkwood' }, rock: { 2: 'crystal' }, bush: { 5: 'reed', 6: 'peat', 7: 'wheat' } };
export const chestSpecialty = reg => CHEST[reg] || null;
export const specialty = (reg, kind) => BY_KIND[kind]?.[reg] || null;
export const oreBoost = ob;
export const REGION_MATERIAL = CHEST;
