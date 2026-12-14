// V2 Phase 1 (DECISIONS D2; user decision 2026-12-13 "code-only trail", TEMPORARY): footprints on the forest-edge route from
// the camp's north-west corner to the 花圃石碑 — the clue the player follows to find 艾莉絲. Decoration only: no collider, no
// interaction, nothing saved. The route is the shortest walkable path that stays on camp / 花野 ground plus the small trail box
// of core/opening.js (where the region lock is lifted), so it never leads through locked 岩地 or 暗影森林 ground.
// Remove this file's use in CampScene together with TRAIL when the terrain phase rebuilds the corner.
import { TRAIL, inTrail, ELLIS_STONE } from '../core/opening.js';

const START = { x: 1176, y: 1104 }; // in front of 艾莉絲's institute: where her trail begins
const STEP = 18, SKIP_NEAR_START = 110; // one print every 18 px; none in the busy camp yard right at the institute

export function routeTiles(map, from = START, to = ELLIS_STONE) {
  const T = map.tile, W = map.grid[0].length, H = map.grid.length;
  const ok = (c, r) => { const g = map.grid[r]?.[c], b = map.biome[r]?.[c]; return (g === '0' || g === 'b') && (b === '0' || b === '4' || inTrail(c * T + T / 2, r * T + T / 2)); };
  const s = [Math.floor(from.x / T), Math.floor(from.y / T)], e = [Math.floor(to.x / T), Math.floor(to.y / T)];
  const prev = new Int32Array(W * H).fill(-2), q = [s[1] * W + s[0]]; prev[q[0]] = -1;
  for (let h = 0; h < q.length; h++) {
    const i = q[h], c = i % W, r = (i - c) / W;
    if (Math.abs(c - e[0]) <= 2 && Math.abs(r - e[1]) <= 2) { const out = []; for (let k = i; k >= 0; k = prev[k]) out.push([k % W, Math.floor(k / W)]); return out.reverse(); }
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nc = c + dc, nr = r + dr; if (nc < 0 || nr < 0 || nc >= W || nr >= H) continue; const j = nr * W + nc; if (prev[j] !== -2 || !ok(nc, nr)) continue; prev[j] = i; q.push(j); }
  }
  return null;
}

export class Trail {
  constructor(scene) {
    this.prints = [];
    if (!TRAIL) return;
    const path = routeTiles(scene.map); if (!path) { console.warn('[trail] no route to the 花圃石碑'); return; }
    if (!scene.textures.exists('fx-step')) { const t = scene.textures.createCanvas('fx-step', 8, 9), x = t.getContext(); x.fillStyle = '#2a1c10'; x.fillRect(0, 0, 3, 4); x.fillRect(1, 4, 2, 1); x.fillRect(5, 4, 3, 4); x.fillRect(6, 8, 2, 1); t.refresh(); }
    const T = scene.map.tile; let run = 0;
    for (let k = 1; k < path.length; k++) {
      const [c, r] = path[k], [pc, pr] = path[k - 1], x = c * T + T / 2, y = r * T + T / 2;
      run += T; if (run < STEP) continue; run = 0;
      if (Math.hypot(x - START.x, y - START.y) < SKIP_NEAR_START) continue;
      const ang = Math.atan2(r - pr, c - pc) + Math.PI / 2;
      this.prints.push(scene.add.image(x + Math.sin(k) * 2, y, 'fx-step').setRotation(ang).setAlpha(0.55).setDepth(0.3)); // above the full-map season overlay (depth 0.2), below everything standing (depth = y)
    }
  }
}
