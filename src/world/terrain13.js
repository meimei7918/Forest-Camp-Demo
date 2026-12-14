// FC-FINAL-013: merges the generated landscape (assets/maps/world/fc013-terrain.json, made by tools/terrain/gen-fc013.mjs) into
// map.objects BEFORE CampScene builds its objects. The new trees, boulders, thickets and reed beds are therefore ordinary map
// objects: same collision boxes (walls + the coll buckets used by blocked() and by the GIS / well / survey rasters), same
// felling / mining / gathering, same position-keyed saving (forest-camp.resources, forest-camp.cleared).
// A new SOLID object is skipped when a place already saved in this player's game lies under or right next to it (a survey flag,
// a boundary stone, an outpost), so no saved thing is ever covered.
import { posOf as surveyPos } from '../core/survey.js';
import { STONES, posOf as stonePos } from '../core/stones.js';
import { outposts } from '../core/projects.js';

const MARGIN = 24;
export function savedPoints() {
  const pts = [];
  for (let r = 0; r <= 9; r++) { const p = surveyPos(r); if (Array.isArray(p)) pts.push(p); }
  for (let i = 0; i < STONES.length; i++) { const p = stonePos(i); if (Array.isArray(p)) pts.push(p); }
  for (const p of Object.values(outposts() || {})) if (Array.isArray(p)) pts.push(p); else if (p && Number.isFinite(p.x)) pts.push([p.x, p.y]);
  return pts;
}
export function mergeTerrain(map, data, pts = savedPoints()) {
  if (map.fc013) return map.fc013;
  if (!data || !Array.isArray(data.objects)) return (map.fc013 = { added: 0, skipped: 0, trails: [] });
  const covers = o => o.collide && pts.some(p => p[0] > o.collide[0] - MARGIN && p[0] < o.collide[2] + MARGIN && p[1] > o.collide[1] - MARGIN && p[1] < o.collide[3] + MARGIN);
  const keep = data.objects.filter(o => !covers(o));
  map.objects.push(...keep.map(o => ({ ...o, collide: o.collide ? [...o.collide] : null })));
  return (map.fc013 = { added: keep.length, skipped: data.objects.length - keep.length, trails: data.trails || [] });
}
