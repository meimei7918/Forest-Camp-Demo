// FC-FINAL-015B: relative elevation of the northern mountain system. One continuous massif rises from the lowlands (L0)
// through the foothills (L1) and the rocky mountain (L2) to the subalpine (L3) and alpine (L4) snow ground. Levels are
// relative tiers, not altitudes. They come from world.json `elev` (one digit per 8 px tile, written by
// tools/terrain/mountain-fc015b.mjs); a map without `elev` is all L0. Elevation, ground material and habitat stay separate:
// snow cover depends on the level AND on how far east (towards the high snow mountain) a place lies.
export const LEVELS = [
  { key: 'L0', name: '低地' },
  { key: 'L1', name: '山麓' },
  { key: 'L2', name: '岩山' },
  { key: 'L3', name: '亞高山' },
  { key: 'L4', name: '高山雪地' },
];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// share of ground under snow (0..1) for a level at map x (px). Higher levels carry snow further west, so the snow line
// descends towards the east: rocky summits keep snow patches, the eastern foothills are mostly white.
export function snowCover(level, x) {
  switch (level) {
    // FC-FINAL-015C: snow belongs to the high tiers. Foothills stay green (a few drifts in the far east), the rocky tier is
    // mostly bare rock with patches, the subalpine tier is half snow, the alpine tier is continuous snow.
    case 1: return clamp((x - 2700) / 900, 0, 0.22);
    case 2: return clamp((x - 2150) / 900, 0, 0.42);
    case 3: return clamp(0.25 + (x - 1900) / 1400, 0.25, 0.75);
    case 4: return 1;
    default: return 0;
  }
}
export const levelAt = (map, x, y) => {
  const r = map?.elev?.[Math.floor(y / map.tile)]; const c = r ? r.charCodeAt(Math.floor(x / map.tile)) - 48 : 0;
  return c >= 0 && c <= 4 ? c : 0;
};
export const levelName = l => LEVELS[l]?.name || LEVELS[0].name;
