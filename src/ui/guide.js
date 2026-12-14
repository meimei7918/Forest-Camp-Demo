// Main-line guidance: an arrow at the edge of the screen pointing to where the current stage happens, with a rough distance,
// and a gold marker on the minimap. Stages say where with `at` (see core/story.js).
import { current } from '../core/story.js';

export function initGuide(arrow) {
  const scene = () => window.game?.scene.getScene('camp');
  function spotOf(sc, a) {
    if (!a) return null;
    const h = sc.hero, near = list => list.sort((p, q) => Math.hypot(p.x - h.x, p.y - h.y) - Math.hypot(q.x - h.x, q.y - h.y))[0];
    if (a.xy) { const p = typeof a.xy === 'function' ? a.xy(sc) : { x: a.xy[0], y: a.xy[1] }; if (p) return p; } // V2 Phase 1
    if (a.tag) return near(sc.targets.filter(t => t.kind === 'tag' && t.id === a.tag && !t.gone));
    if (a.poi) { const p = sc.map.pois[a.poi]; return p ? { x: p[0], y: p[1] } : null; }
    if (a.survey) return near((sc.survey?.list || []).filter(c => c.reg !== 9 && !c.done && !window.__surveyHas?.(c.reg)));
    if (a.portal) return sc.island?.out ? { x: sc.island.out.x, y: sc.island.out.y } : null;
    if (a.stone) return near((sc.stones?.list || []).filter(c => !window.__stoneHas?.(c.i)));
    if (a.chest) return near([...(sc.chests?.list || [])].filter(c => c.tier === 1).concat(sc.chests?.list || []));
    return null;
  }
  window.__questSpot = null;
  setInterval(() => {
    const sc = scene(), st = current();
    if (!sc || !sc.hero || !sc.scene.isActive() || sc.locked || sc.pano || !st || document.querySelector('.modal:not([hidden])')) { arrow.hidden = true; window.__questSpot = null; return; }
    const t = spotOf(sc, st.at); window.__questSpot = t ? { x: t.x, y: t.y } : null;
    if (!t) { arrow.hidden = true; return; }
    const cam = sc.cameras.main, v = cam.worldView, r = document.querySelector('canvas').getBoundingClientRect(), z = cam.zoom * r.width / cam.width;
    const dx = t.x - sc.hero.x, dy = t.y - sc.hero.y, d = Math.hypot(dx, dy);
    const sx = r.left + (t.x - v.x) * z, sy = r.top + (t.y - v.y) * z, margin = 36;
    const inside = sx > r.left + margin && sx < r.right - margin && sy > r.top + margin && sy < r.bottom - margin;
    if (d < 70) { arrow.hidden = true; return; }
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2, ang = Math.atan2(dy, dx);
    // park the arrow on the screen edge in the direction of the target (or hover over it when it is on screen)
    let ax = sx, ay = sy - 26;
    if (!inside) {
      const kx = (r.width / 2 - margin) / Math.max(1e-3, Math.abs(Math.cos(ang))), ky = (r.height / 2 - margin - 40) / Math.max(1e-3, Math.abs(Math.sin(ang))), k = Math.min(kx, ky);
      ax = cx + Math.cos(ang) * k; ay = cy + Math.sin(ang) * k;
    }
    arrow.hidden = false; arrow.style.left = `${ax}px`; arrow.style.top = `${ay}px`;
    arrow.querySelector('i').style.transform = inside ? 'rotate(90deg)' : `rotate(${ang}rad)`;
    arrow.querySelector('b').textContent = `${st.title.length > 14 ? st.title.slice(0, 13) + '…' : st.title}　直線約 ${Math.round(d / 8)} 格`;
  }, 150);
}
