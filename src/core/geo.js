// The 地圖桌's data: the world written as real GeoJSON. The camp's coordinate system is "1 degree = 100 world pixels",
// x → lon (east), y → lat (north, so it is flipped), because GeoJSON is always [lon, lat] = [x, y].
import { crossTab, HAB, H as HABI } from './habitat.js';
import { NAMES as REGION, REQ, missing } from './regions.js';
import * as sv from './survey.js';
import * as sg from './stones.js';
import { registerMore } from './achievements.js';

export const DEG = 100;
const regionOf = (sc, x, y) => (sc.regionAtXY ? sc.regionAtXY(x, y) : -1); // FC-FINAL-015B
export const toLL = (x, y, H) => [+(x / DEG).toFixed(3), +((H - y) / DEG).toFixed(3)];
const feat = (geometry, properties) => ({ type: 'Feature', properties, geometry });
const pt = (c, p) => feat({ type: 'Point', coordinates: c }, p);

let boxes = null;
function regionBoxes(sc) { // bounding box of each region, found by sampling the map
  if (boxes) return boxes;
  boxes = {};
  for (let y = 16; y < sc.map.height; y += 32) for (let x = 16; x < sc.map.width; x += 32) {
    const r = sc.regionAtXY(x, y), b = boxes[r] ||= [x, y, x, y];
    b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y);
  }
  return boxes;
}

// FC-FINAL-012: share of each natural habitat inside a rule region, e.g. '混合林 43%、林緣 23%、水域 15%'
export function habitatMix(sc, r, top = 4) {
  const h = sc.habitat; if (!h) return null;
  const tab = (h._mix ||= crossTab(h, sc.map))[r]; if (!tab) return null;
  const n = Object.values(tab).reduce((a, b) => a + b, 0);
  return Object.entries(tab).sort((a, b) => b[1] - a[1]).slice(0, top).map(([k, v]) => `${HAB[HABI[k]].name} ${Math.round(v * 100 / n)}%`).join('、');
}

export function layers(sc) {
  const H = sc.map.height, ll = (x, y) => toLL(x, y, H);
  const regions = Object.entries(regionBoxes(sc)).map(([r, [x0, y0, x1, y1]]) => {
    const ring = [ll(x0, y0), ll(x1, y0), ll(x1, y1), ll(x0, y1), ll(x0, y0)];
    const surveyed = r == 4 || sv.has(r), mix = surveyed ? habitatMix(sc, +r) : null;
    return feat({ type: 'Polygon', coordinates: [ring] }, { name: REGION[r], kind: 'gameplay-region', surveyed, ...(mix ? { habitats: mix } : {}) });
  });
  const survey = (sc.survey?.list || []).filter(c => sv.has(c.reg)).map(c => pt(ll(c.x, c.y + 6), { name: `測量點・${sv.NAMES[c.reg]}`, region: sv.NAMES[c.reg], mode: sv.has(c.reg) ? 'recorded' : '', surveyed: true, status: 'surveyed' }));
  const stones = (sc.stones?.list || []).filter(c => sg.has(c.i)).map(c => pt(ll(c.x, c.y + 8), { name: `界碑・${sg.STONES[c.i].name}`, text: sg.STONES[c.i].story }));
  const LABEL = { board: '公告欄', workbench: '工作台', institute: '研究所', house: '小屋', 'house:orchard': '果園小屋', bridge: '木橋' };
  const places = (sc.map.objects || []).filter(o => LABEL[o.tag]).map(o => pt(ll(o.x + (o.w || 0) / 2, o.yb), { name: LABEL[o.tag], kind: o.tag }));
  const you = pt(ll(sc.hero.x, sc.hero.y), { name: '你在這裡' });
  const camp = pt(ll(sc.map.spawn[0], sc.map.spawn[1]), { name: '營火' });
  const fc = features => ({ type: 'FeatureCollection', features });
  // FC-FINAL-013: trails (generated landscape) as LineStrings, only inside mapped regions; bridges / rockfall as polygons with
  // their state; regions you may not enter yet, with what they need (the same rules as the game's region locks)
  const known = r => r === 4 || sv.has(r);
  const trails = (sc.terrain13?.trails || []).filter(t => known(t.reg)).map(t => feat({ type: 'LineString', coordinates: t.pts.map(p => ll(p[0], p[1])) }, { name: `小徑・${REGION[t.reg]}`, kind: 'trail', region: REGION[t.reg], to: { pond: '池塘', clearing: '林間空地', cave: '洞口' }[t.to] || t.to }));
  const T = sc.map.tile, GN = { bridge: '木橋', pass: '山口落石', pier: '湖心棧橋' };
  const gates = Object.entries(sc.map.gates || {}).flatMap(([id, g]) => g.sites.map((site, k) => {
    const cs = site.cells, x0 = Math.min(...cs.map(c => c[1])) * T, x1 = (Math.max(...cs.map(c => c[1])) + 1) * T, y0 = Math.min(...cs.map(c => c[0])) * T, y1 = (Math.max(...cs.map(c => c[0])) + 1) * T;
    const open = !!sc.sites?.[id]?.opened;
    return feat({ type: 'Polygon', coordinates: [[ll(x0, y0), ll(x1, y0), ll(x1, y1), ll(x0, y1), ll(x0, y0)]] }, { name: `${GN[id] || id}${g.sites.length > 1 ? ' ' + (k + 1) : ''}`, kind: 'gate', gate: id, open, text: open ? '已經通了' : '還沒蓋好／還堵著：現在不能通過' });
  }));
  const locked = Object.entries(regionBoxes(sc)).filter(([r]) => REQ[r]).map(([r, [x0, y0, x1, y1]]) => {
    const m = missing(+r), need = [...(m.lv ? [`開拓 Lv${REQ[r].lv}`] : []), ...m.permits.map(p => ({ timber: '伐木許可', mining: '採礦許可', forage: '森林採集許可', deep: '深水漁權' }[p] || p)), ...(m.gate ? ['山口落石清開'] : [])];
    return need.length ? feat({ type: 'Polygon', coordinates: [[ll(x0, y0), ll(x1, y0), ll(x1, y1), ll(x0, y1), ll(x0, y0)]] }, { name: REGION[r], kind: 'locked-region', needs: need.join('、') }) : null;
  }).filter(Boolean);
  // FC-FINAL-015B: stairs and the ladder are the only links between terrace levels (cliff faces block); mapped regions only
  const LV = ['低地', '山麓', '岩山', '亞高山', '高山雪地'], mt = sc.map.mountain;
  const links = mt ? [...mt.stairs.map(s => ({ ...s, kind: 'stair' })), { ...mt.ladder, level: 3, kind: 'ladder' }].filter(s => known(regionOf(sc, s.x, s.bottom))).map(s => pt(ll(s.x, (s.top + s.bottom) / 2), { name: `${s.kind === 'ladder' ? '梯子' : '石階'}・L${s.level - 1}↔L${s.level}`, kind: 'level-link', link: s.kind, from: `L${s.level - 1} ${LV[s.level - 1]}`, to: `L${s.level} ${LV[s.level]}` })) : [];
  return { regions: fc(regions), survey: fc(survey), stones: fc(stones), places: fc(places), you: fc([you]), camp, H, trails: fc(trails), gates: fc(gates), locked: fc(locked), links: fc(links) };
}
// FC-FINAL-011: how to read these coordinates. The world is fictional: x/y are local planar game coordinates written in the
// GeoJSON structure (Leaflet's CRS.Simple), not WGS84 longitude/latitude, so the files are NOT RFC 7946 geographic data.
export const CONVENTION = Object.freeze({
  name: 'forest-camp-local',
  x: 'east: world pixel x / 100',
  y: 'north: (map height in px - world pixel y) / 100 (the screen y axis is flipped)',
  unit: '1 coordinate unit = 100 world px = 12.5 map tiles (1 tile = 8 px)',
  distance: 'straightTiles = straight-line distance in tiles; walkTiles = shortest walking route in tiles for the player at export time (null = no route now). No real-world scale.',
  regions: 'Region polygons are GAMEPLAY regions (level / permit rules), drawn as rectangles. Natural habitats are a separate layer and cross these borders; habitats = share of habitat tiles inside a mapped region.',
  elevation: 'level = relative terrace level 0-4 (L0 lowland, L1 foothill, L2 rocky mountain, L3 subalpine, L4 alpine snow): an ordinal class, not metres. Levels connect only at level-link points (stairs, ladder); cliff faces block. Walking distances count tiles only: climbing costs the same as flat ground (no elevation-dependent travel cost).',
  note: 'Fictional game world. Local game coordinates in the GeoJSON structure; NOT WGS84 longitude/latitude and NOT RFC 7946-compliant geographic data. Do not overlay on real-world basemaps.',
});
// survey points that are not surveyed yet, with the status from core/surveyguide.js (open / no-route / locked / island)
export function surveyStatusLayer(sc, report) {
  const H = sc.map.height;
  const features = (report?.list || []).filter(c => c.status !== 'surveyed').map(c => pt(toLL(c.x, c.y, H), {
    name: `測量點・${c.name}`, region: c.name, surveyed: false, status: c.status,
    straightTiles: c.straight, walkTiles: c.walk, // walkTiles: only for 'open' (a route that exists now); null otherwise
  }));
  return { type: 'FeatureCollection', features };
}
// FC-FINAL-012: straight-line distance in TILES between two points of this world's local coordinates (1 unit = 100 px = 12.5
// tiles). The old "metres" helper assumed 10 px = 1 m, a scale the game never defined; it is gone.
export const TILES_PER_UNIT = 12.5;
export const straightTiles = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) * TILES_PER_UNIT;

const gisDone = () => { const L = window.__learn; return L?.ready ? Object.entries(L.state().done).filter(([id, v]) => L.byId[id]?.pack?.startsWith('gis') && v.mode === 'independent').length : 0; };
registerMore([
  { id: 'gis_10', group: '學習', name: 'GIS 入門', desc: '獨立完成 10 題 GIS', test: () => gisDone() >= 10, reward: { coin: 60, fragment: 3 }, prog: () => [Math.min(gisDone(), 10), 10] },
  { id: 'gis_30', group: '學習', name: '座標讀得懂', desc: '獨立完成 30 題 GIS', test: () => gisDone() >= 30, reward: { coin: 150, fragment: 8, title: '座標讀者' }, prog: () => [Math.min(gisDone(), 30), 30] },
]);
