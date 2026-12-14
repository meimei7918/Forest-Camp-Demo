// V2 Sprint 7 (Master GDD 動物): which bird sheet (assets/art/birds/b0–b8) lives in which region, and the smaller bird scale.
// GDD: b4 in the rocky quarry, b1 in the dark forest, white pigeons (b2, the white sheet) at camp; the other regions keep a
// sheet that suits them. Regions: 0 花野 1 岩地 2 雪山 3 暗影森林 4 營地 5 東谷湖 6 沼澤 7 南野 8 果樹林.
export const BIRD_OF_REGION = [0, 4, 5, 1, 2, 3, 6, 7, 8];
export const birdSheet = region => BIRD_OF_REGION[region] ?? 2;
export const BIRD_SCALE = 0.56; // REV2 2026-12-14: 70% of the previous 0.8 (16 px frame -> ~9 px vs the 32 px hero); user asked for 65–75%
// REV2 2026-12-14 provenance gate (tools/reports/DEMO-2026-12-14/REV2/ASSET-LICENCE-AUDIT.md §2): an animal kind spawns only if
// its art's licence is verified for this use. Duck (Aichan licence: no modification/redistribution, credit missing) and
// sheep/pig (Clover Valley: no licence terms in the pack) are UNCLEAR, so they are off until approved art replaces them.
// The spawn data and behaviour code stay; set a kind to true to bring it back.
export const ANIMAL_OK = { bird: true, fish: true, frog: true, butterfly: true, firefly: true, duck: false, sheep: false, pig: false };
export const animalOk = kind => ANIMAL_OK[kind] !== false;
// V2 Sprint 7.4 (Master GDD 動物 / FAUNA-054: by habitat, time and season). WHERE stays as before (birds per region, butterflies on
// dry flower ground, ducks on water, frogs at the water's edge, fireflies along water edges). WHEN, added here:
//   butterflies  clear daytime; none in winter, half of them in autumn
//   fireflies    clear nights (18:00–05:30) from spring day 15 through summer only (the firefly season)
//   frogs        hibernate in winter (hidden); ducks and birds stay all year (resident species)
//   birds        clear daytime, all year (unchanged)
// Pure: (season id, day within the season, minutes, weather type) → shares in [0, 1].
export function faunaNow({ seasonId, dayIn = 1, minutes, weatherType }) {
  const clear = weatherType === 'clear', day = minutes >= 330 && minutes < 1080, night = !day;
  const fireflySeason = seasonId === 'summer' || (seasonId === 'spring' && dayIn >= 15);
  return {
    butterflies: clear && day ? (seasonId === 'winter' ? 0 : seasonId === 'autumn' ? 0.5 : 1) : 0,
    birds: clear && day ? 1 : 0,
    fireflies: clear && night && fireflySeason ? 1 : 0,
    frogs: seasonId === 'winter' ? 0 : 1,
  };
}
