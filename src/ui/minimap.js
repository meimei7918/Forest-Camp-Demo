// Corner minimap: the ground texture, scaled down, plus a few markers. Toggle with M.
import { met } from '../core/regions.js';
import { towerOn } from '../core/projects.js';
import { unlocked as studyUnlocked } from '../core/studystore.js';
const W = 200;

export class Minimap {
  constructor(scene, el) {
    this.scene = scene; this.el = el;
    const { width, height } = scene.map;
    this.k = W / width;
    el.width = W; el.height = Math.round(height * this.k);
    this.ctx = el.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.ground = scene.textures.get('ground').getSourceImage();
    this.marks = scene.targets.filter(t => t.kind === 'tag');
    el.hidden = false;
    this.on = true;
    scene.input.keyboard.on('keydown-M', () => { this.on = !this.on; el.hidden = !this.on; });
  }
  update() {
    const sc = this.scene; if (!this.on) return;
    this.el.style.opacity = sc.pano ? 0 : 1;
    const c = this.ctx, k = this.k;
    c.drawImage(this.ground, 0, 0, this.el.width, this.el.height);
    const dot = (x, y, col, r = 2) => { c.fillStyle = '#10150f'; c.fillRect(x * k - r - 1, y * k - r - 1, 2 * r + 2, 2 * r + 2); c.fillStyle = col; c.fillRect(x * k - r, y * k - r, 2 * r, 2 * r); };
    const colors = { workbench: '#d9a35a', chest: '#f0d24a', campfire: '#ff8a30', house: '#c9b8a0', institute: '#6ad0d0', board: '#f2d98a', bridge: '#d9a35a', rockfall: '#b0b0b8' };
    for (const m of this.marks) dot(m.x, m.y, m.id.startsWith('cave:') ? '#c06af0' : colors[m.id] || '#fff', 2);
    for (const ch of sc.chests?.list || []) { if (towerOn() || met(sc.regionAtXY(ch.x, ch.y))) dot(ch.x, ch.y, ['', '#d9a35a', '#cfd6e0', '#ffd24a'][ch.tier], 1.5); }
    if (studyUnlocked('mineralMap')) for (const r of sc.rocks || []) if (r.vein && !r.gone) dot(r.x, r.y, '#7fd8ff', 1.5); // V2 Sprint 3: the mineral map (Chain A) marks ore deposits
    for (const a of sc.animals.list) dot(a.spr.x, a.spr.y, a.kind === 'pig' ? '#f2a0b8' : '#ffffff', 1);
    const v = sc.cameras.main.worldView;
    c.strokeStyle = '#ffffffcc'; c.lineWidth = 1; c.strokeRect(v.x * k + 0.5, v.y * k + 0.5, v.width * k, v.height * k);
    const q = window.__questSpot; if (q) { dot(q.x, q.y, (Math.floor(sc.time.now / 400) % 2) ? '#ffd24a' : '#fff6c8', 3); }
    dot(sc.hero.x, sc.hero.y, '#7dff9a', 2);
  }
}
