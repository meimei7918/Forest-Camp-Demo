// REV3: what a mined rock gives. Pure (no Phaser): world/CampScene.js mine() uses it and tests/rev3_resources.test.mjs checks it.
// Rule (user, 2026-12-14): rock SIZE sets the effort (pick swings, CampScene: 2 / 4 / 7) and the QUANTITY of stone; the rock's
// GEOLOGY sets the minerals.
//   ordinary rock     stone by size + one ore roll at the odds of where it lies (the same for every size)
//   deposit (礦脈)    stone by size + always 1 ore                                   (unchanged)
//   crystal formation stone by size + always 1 crystal                               (before: always 1 ore)
// plus the region's own rock mineral (雪山 crystal) at one fixed chance (before: 0.35 + 0.15 × size).
export const STONE_BY_SIZE = [0, 1, 2, 3];
export const SPECIAL_CHANCE = 0.5;                       // BALANCE-TEST
export const geologyOf = rock => (rock.vein ? 'deposit' : rock.o?.kind === 'crystal' ? 'crystal' : 'rock');

export function rockDrops({ size, geology, oreChance = 0, special = null, boost = 1, rnd = Math.random }) {
  const out = { stone: STONE_BY_SIZE[size] || 1 };
  if (geology === 'deposit') out.ore = 1;
  else if (geology === 'crystal') out.crystal = 1;
  else if (rnd() < oreChance * boost) out.ore = 1;
  if (special && rnd() < SPECIAL_CHANCE) out[special] = (out[special] || 0) + 1;
  return out;
}

// one flat ore chance for the rocky region's ordinary rocks: the mean of the mineral layer's per-rock odds, so the region's
// expected ore stays what FC-FINAL-016 set; outside it, ORE_BASE × the average old size factor over the rocks really on the map
export const flatLayerOre = layerRocks => { const r = (layerRocks || []).filter(e => e.role !== 'deposit' && Number.isFinite(e.oreP)); return r.length ? r.reduce((s, e) => s + e.oreP, 0) / r.length : null; };
export const meanSizeFactor = (sizes, bySize) => (sizes.length ? sizes.reduce((s, z) => s + (bySize[z] ?? 1), 0) / sizes.length : 1);
