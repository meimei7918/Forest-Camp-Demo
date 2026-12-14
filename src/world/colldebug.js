// FC-FINAL-015B: developer-only collision overlay. Loaded only with `?coll` in the URL, or toggled in developer
// exploration mode (?dev=1); never in normal play.
// Draws, over the real sprites: terrain cliff tiles (red) and water tiles (blue) from map.grid, stair / ladder lanes of the
// mountain (yellow), every object collider (orange boxes), the visible sprite bounds of trees, rocks and crystals (thin
// white), interaction points (green) and the hero's physics body (cyan). The static part is drawn once into a canvas
// texture, so showing it costs about as much as one large sprite; call drawCollision again (after destroy) to refresh it
// when trees are felled or buildings placed. No gameplay effect.
let seq = 0;
export function drawCollision(scene) {
  const map = scene.map, T = map.tile, W = map.width, H = map.worldH || map.height;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
  const lanes = new Set(), mt = map.mountain, wl = [];
  for (const s of mt ? [...mt.stairs, mt.ladder] : []) for (let y = Math.floor((s.top - 8) / T); y <= Math.floor((s.bottom + 12) / T); y++) for (let x = Math.floor((s.x - 10) / T); x <= Math.floor((s.x + 9) / T); x++) lanes.add(y * 10000 + x);
  map.grid.forEach((row, ty) => { for (let tx = 0; tx < row.length; tx++) { const ch = row[tx];
    // FC-FINAL-015C: water tiles are hatched, not filled: the overlay is drawn above the night darkness, and a solid blue fill
    // read as lit water spilling over the (dark) shore at night (playtest spot 11, "pond overflow")
    if (ch === '1') c.fillStyle = 'rgba(255,48,48,0.28)'; else if (ch === 'w') { wl.push(tx * T, ty * T); c.fillStyle = 'rgba(48,112,255,0.07)'; } else if (lanes.has(ty * 10000 + tx)) c.fillStyle = 'rgba(255,224,64,0.25)'; else continue;
    c.fillRect(tx * T, ty * T, T, T); } });
  c.strokeStyle = 'rgba(80,150,255,0.5)'; c.lineWidth = 1; c.beginPath(); // 8 px diagonal hatch, continuous across tiles
  for (let k = 0; k < wl.length; k += 2) { const x = wl[k], y = wl[k + 1]; c.moveTo(x, y + T); c.lineTo(x + T, y); }
  c.stroke();
  const P = scene.protect; // FC-FINAL-015C: protected traversal footprints (nothing may spawn there), dotted cyan
  if (P) { c.fillStyle = 'rgba(64,224,255,0.5)'; for (let cy = 0; cy < P.H; cy++) for (let cx = 0; cx < P.W; cx++) if (P.mask[cy * P.W + cx] && (cx + cy) % 2 === 0) c.fillRect(cx * P.C + 1, cy * P.C + 1, 2, 2); }
  c.lineWidth = 1; c.strokeStyle = 'rgba(255,255,255,0.45)';
  for (const o of map.objects) if (o.kind === 'tree' || o.kind === 'rock' || o.kind === 'crystal') c.strokeRect(o.x + 0.5, o.yb - o.h + 0.5, o.w - 1, o.h - 1);
  c.strokeStyle = 'rgba(255,144,32,0.95)';
  for (const list of scene.coll.values()) for (const r of list) c.strokeRect(r[0] + 0.5, r[1] + 0.5, Math.max(1, r[2] - r[0] - 1), Math.max(1, r[3] - r[1] - 1));
  c.fillStyle = 'rgba(64,255,96,0.9)';
  for (const t of scene.targets || []) c.fillRect(Math.round(t.x) - 1, Math.round(t.y) - 1, 3, 3);
  const key = `__colldebug${++seq}`; scene.textures.addCanvas(key, cv);
  const img = scene.add.image(0, 0, key).setOrigin(0).setDepth(1e6 - 2);
  const hb = scene.add.graphics().setDepth(1e6 - 1);
  const onUpdate = () => { const b = scene.hero?.body; hb.clear(); if (!b || !img.visible) return; hb.lineStyle(1, 0x30ffff, 1); hb.strokeRect(b.x, b.y, b.width, b.height); };
  scene.events.on('update', onUpdate);
  return {
    visible: true,
    setVisible(v) { this.visible = !!v; img.setVisible(this.visible); hb.setVisible(this.visible); if (!this.visible) hb.clear(); return this; },
    destroy() { scene.events.off('update', onUpdate); img.destroy(); hb.destroy(); scene.textures.remove(key); },
  };
}
