// FC-FINAL-015B: ground footprints of the solid decor sprites (world.json `decor` entries [x, yBase, frame, solid]).
// Until FC-015 every solid decor piece got the same 10 x 4 px box at its base. That fits trunks and slim pillars, but large
// boulders, the monument and the sandstone spires could be walked through. Boxes are relative to the base point and cover
// the part of the sprite that rests on the ground, not the whole picture (tops may still overlap the player).
const FOOT = {
  d_mrock0: [-13, -11, 13, 0], d_rk: [-13, -11, 13, 0], d_mrock1: [-18, -11, 18, 0],
  d_mon: [-21, -18, 21, 0] /* FC-FINAL-015C: one boulder, 49x47 */, d_spire0: [-22, -16, 22, 0], d_spire1: [-22, -16, 22, 0],
  d_pil0: [-6, -6, 6, 0], d_pil2: [-6, -6, 6, 0], d_pil3: [-6, -6, 6, 0], d_pil4: [-6, -6, 6, 0], d_pil5: [-6, -6, 6, 0],
  d_mpil0: [-6, -6, 6, 0], d_mpil2: [-6, -6, 6, 0], d_mpil3: [-6, -6, 6, 0], d_mpil4: [-6, -6, 6, 0],
};
const DEFAULT = [-5, -4, 5, 0];
// Sprint 5 regression fix N1: V2 Sprint 7.3 (tools/terrain/integrate-s73.mjs relay/crevice) wrote low plants with the solid
// flag, so 484 tufts, grass blades, small flowers, ferns and cattails became invisible 10 x 4 walls. Before 7.3 none of these
// sprites was ever solid; they are ground cover you walk through. Obstacles (dead trees, pillars, boulders, spires, monument)
// keep their boxes. world.json is unchanged: the flag is ignored for these sprites only.
export const PASSABLE = new Set(['d_t0', 'd_t1', 'f_gr0', 'f_gr1', 'd_sb', 'd_p0', 'd_p1', 'd_h1', 'd_h2', 'd_o0', 'd_b0', 'd_b1', 'f_cat0', 'f_cat1']);
export const isObstacle = frame => !PASSABLE.has(frame);
export const decorBox = (x, y, frame) => { const f = FOOT[frame] || DEFAULT; return [x + f[0], y + f[1], x + f[2], y + f[3]]; };
