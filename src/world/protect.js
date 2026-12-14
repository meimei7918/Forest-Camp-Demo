// FC-FINAL-015C: protected traversal footprints.
// Every stair/ramp, the knoll ladder, the footbridges, the reserved mountain-bridge sites and the gate sites (river bridge, rockfall pass) keep their surface,
// their corridor, both landings and room to approach clear. Nothing that spawns or wanders at run time (monsters, animals,
// regrown resources, boundary stones, daily discoveries, the portal) may stand there. Static map content was already kept
// clear by the terrain generator; this is the run-time half of the same rule.
const C = 4; // mask cell, px

export function buildProtect(map) {
  const W = Math.ceil(map.width / C), H = Math.ceil(map.height / C), a = new Uint8Array(W * H), T = map.tile || 8;
  const rect = (x0, y0, x1, y1) => {
    for (let cy = Math.max(0, Math.floor(y0 / C)); cy <= Math.min(H - 1, Math.floor(y1 / C)); cy++)
      for (let cx = Math.max(0, Math.floor(x0 / C)); cx <= Math.min(W - 1, Math.floor(x1 / C)); cx++) a[cy * W + cx] = 1;
  };
  const m = map.mountain || {};
  // ramp: 20 px lane + walls, a landing above, the fan and an approach below
  for (const s of m.stairs || []) rect(s.x - 20, s.top - 28, s.x + 20, s.bottom + 34);
  if (m.ladder) rect(m.ladder.x - 18, m.ladder.top - 26, m.ladder.x + 18, m.ladder.bottom + 30);
  for (const b of m.footbridges || []) rect(b.x - 24, b.y - 26, b.x + 24, b.y + 26);
  // reserved sites for future mountain bridges (FC-FINAL-015C): the crossing and a landing on each bank
  for (const b of m.bridgeSites || []) rect(b.x - b.span / 2 - 30, b.y - 14, b.x + b.span / 2 + 30, b.y + 14);
  // FC-FINAL-016: East Valley Lake sites (the fisherman's shack and its doorstep, where 阿川 stands, the island pillar's landing)
  const L = map.lake; if (L?.hut) { rect(L.hut.x - L.hut.w / 2 - 6, L.hut.yb - L.hut.h, L.hut.x + L.hut.w / 2 + 6, L.hut.yb + 22); if (L.fisher) rect(L.fisher[0] - 14, L.fisher[1] - 14, L.fisher[0] + 14, L.fisher[1] + 10); if (L.pillar) rect(L.pillar[0] - 14, L.pillar[1] - 8, L.pillar[0] + 14, L.pillar[1] + 22); }
  for (const g of Object.values(map.gates || {})) for (const site of g.sites || []) {
    for (const [r, c] of site.cells || []) rect(c * T - 16, r * T - 16, c * T + T + 16, r * T + T + 16);
    if (!site.cells) rect(site.x - 40, site.y - 40, site.x + 40, site.y + 40);
  }
  const at = (x, y, pad = 0) => {
    for (const [dx, dy] of pad ? [[0, 0], [-pad, 0], [pad, 0], [0, -pad], [0, pad]] : [[0, 0]]) {
      const cx = Math.floor((x + dx) / C), cy = Math.floor((y + dy) / C);
      if (cx >= 0 && cy >= 0 && cx < W && cy < H && a[cy * W + cx]) return true;
    }
    return false;
  };
  return { at, W, H, C, mask: a };
}
