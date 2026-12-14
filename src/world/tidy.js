// FC-FINAL-015: scenery left standing in painted water or on a bridge deck (grass tufts, dead stalks, small props from the
// map's decor layer and the FC-012 cover) is hidden. Never something you can gather, nothing with collision, no sign, lamp or
// landmark, and never water plants (cattails, reeds, lilies), which belong in the shallows. Deterministic; changes no data.
const AQUATIC = /cat|reed|lily|lotus|duckweed/i;
export function tidyShore(scene) {
  const owned = new Set(scene.targets.map(t => t.img).filter(Boolean));
  const solid = new Set((scene.map.objects || []).filter(o => o.collide || o.tag || o.gate).map(o => `${Math.round(o.x)},${Math.round(o.yb)}`));
  const g = scene.map.gates?.bridge, f = g && scene.map.frames?.[g.sprite]; // the deck is drawn at each site, open or not yet
  const decks = f ? g.sites.map(s => ({ x: s.x, y: s.y, right: s.x + f[2], bottom: s.y + f[3] })) : [];
  let wet = 0, deck = 0;
  for (const o of scene.children.list) {
    if (o.type !== 'Image' || !o.visible || o.texture?.key !== 'atlas' || o.depth >= 9000 || o.scrollFactorX !== 1) continue;
    if (owned.has(o) || o.body || o.displayHeight > 64 || AQUATIC.test(o.frame?.name || '') || solid.has(`${Math.round(o.x)},${Math.round(o.y)}`)) continue;
    const bx = o.x + (0.5 - o.originX) * o.displayWidth, by = o.y + (1 - o.originY) * o.displayHeight - 1;
    if (decks.some(b => bx > b.x + 2 && bx < b.right - 2 && by > b.y + 2 && by < b.bottom + 4)) { o.setVisible(false); deck++; continue; }
    if (scene.wetAt && scene.wetAt(bx, by) && scene.wetAt(bx, by - 2)) { o.setVisible(false); wet++; }
  }
  return { wet, deck };
}
