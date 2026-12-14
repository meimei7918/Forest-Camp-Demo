// FC-FINAL-014: view culling for the camp scene.
// Phaser 3 submits every display-list object to the renderer each frame; only tilemap layers are culled by camera bounds.
// The world has ~10 000 static images (trees, flowers, decor, ground cover) while the camera shows ~200 × 140 world px,
// so rendering cost ~14 ms per frame. This pass hides off-screen Images from the main camera only, through Phaser's own
// per-camera `cameraFilter` bit, so `visible` (which game logic reads) is never touched and nothing changes for anything
// on screen. Sprites (hero, NPCs, animals) are never culled. Positions are read live, so moved or new images are handled.
const MARGIN = 64; // world px kept around the view (tall trees, rotation, tweens)
const EVERY = 8; // frames between passes while the camera stands still

export class ViewCull {
  constructor(scene) {
    this.s = scene; this.cam = scene.cameras.main; this.bit = this.cam.id;
    this.list = []; this.frame = 0; this.last = null; this.culled = 0;
    this.refresh();
  }
  refresh() { // the candidates: plain Images that scroll with the world
    this.list = this.s.children.list.filter(o => o.type === 'Image' && o.scrollFactorX === 1 && o.scrollFactorY === 1);
  }
  update() {
    const v = this.cam.worldView; if (!v.width) return;
    this.frame++;
    if (this.frame % 240 === 0) this.refresh(); // pick up images created since (drops, buildings, regrown trees)
    const moved = !this.last || Math.abs(v.x - this.last[0]) > 16 || Math.abs(v.y - this.last[1]) > 16 || v.width !== this.last[2];
    if (!moved && this.frame % EVERY) return;
    this.last = [v.x, v.y, v.width];
    const x0 = v.x - MARGIN, y0 = v.y - MARGIN, x1 = v.right + MARGIN, y1 = v.bottom + MARGIN, bit = this.bit;
    let n = 0;
    for (const o of this.list) {
      if (!o.active) continue;
      const w = o.displayWidth, h = o.displayHeight, l = o.x - o.originX * w, t = o.y - o.originY * h;
      const out = l > x1 || t > y1 || l + w < x0 || t + h < y0;
      if (out) { o.cameraFilter |= bit; n++; } else if (o.cameraFilter & bit) o.cameraFilter &= ~bit;
    }
    this.culled = n;
  }
  off() { for (const o of this.list) if (o.active) o.cameraFilter &= ~this.bit; this.list = []; } // e.g. before a full-map snapshot
}
