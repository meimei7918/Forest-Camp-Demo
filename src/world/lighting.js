// A dark overlay (time of day + weather) that lights punch holes in. It lives in world space and follows the camera,
// so it is the same size as the visible world at the camera's zoom. Lights can be added at any time.
import { overlay } from '../core/weather.js';

const SIZE_W = 512, SIZE_H = 352;

function lightTexture(scene) {
  if (scene.textures.exists('light')) return;
  const t = scene.textures.createCanvas('light', 128, 128), c = t.getContext();
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.7)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 128, 128); t.refresh();
}

// FC-FINAL-015C: a forward beam for the hand lamp. Apex at the texture centre, pointing right (angle 0); a soft ~70 degree wedge
// that fades with distance, plus a small pool of light at the lamp itself so the carrier's feet stay visible.
function coneTexture(scene) {
  if (scene.textures.exists('lightcone')) return;
  const S = 256, t = scene.textures.createCanvas('lightcone', S, S), c = t.getContext(), img = c.createImageData(S, S);
  const ss = (a, b, v) => { const u = Math.max(0, Math.min(1, (v - a) / (b - a))); return u * u * (3 - 2 * u); };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = x + 0.5 - S / 2, dy = y + 0.5 - S / 2, d = Math.hypot(dx, dy) / (S / 2), ang = Math.abs(Math.atan2(dy, dx));
    const radial = d >= 1 ? 0 : d < 0.45 ? 1 - 0.3 * d / 0.45 : 0.7 * (1 - (d - 0.45) / 0.55);
    const beam = radial * (1 - ss(0.38, 0.66, ang)) * ss(0, 0.08, d + 0.04), pool = d < 0.2 ? 0.85 * (1 - d / 0.2) : 0;
    const o = (y * S + x) * 4; img.data[o] = img.data[o + 1] = img.data[o + 2] = 255; img.data[o + 3] = Math.round(255 * Math.min(1, Math.max(beam, pool)));
  }
  c.putImageData(img, 0, 0); t.refresh();
}

export class Lighting {
  constructor(scene, { depth = 9990, strength = 1 } = {}) {
    this.scene = scene; this.lights = []; this.strength = strength;
    lightTexture(scene); coneTexture(scene);
    this.rt = scene.add.renderTexture(0, 0, SIZE_W, SIZE_H).setOrigin(0).setDepth(depth);
    this.eraser = scene.make.image({ key: 'light', add: false });
    this.coneEraser = scene.make.image({ key: 'lightcone', add: false }); // FC-FINAL-015C
    this.glowDepth = depth + 1;
  }

  // warm = additive glow colour on top of the cleared hole
  add({ x, y, r, warm = 0xffb060, flicker = 0, sway = 0, onlyDark = true, on = () => true, k = 1, glowK = 1 }) { // FC-FINAL-015: k = how much darkness it removes, glowK = warm glow
    const glow = this.scene.add.image(x, y, 'light').setBlendMode(Phaser.BlendModes.ADD).setTint(warm).setDepth(this.glowDepth).setAlpha(0);
    const l = { x, y, r, flicker, sway, glow, onlyDark, on, k, glowK, seed: Math.random() * 10, cone: false, angle: 0 }; // cone/angle: FC-FINAL-015C
    this.lights.push(l);
    return l;
  }

  remove(l) { l.glow.destroy(); this.lights.splice(this.lights.indexOf(l), 1); }

  update(t, over = overlay()) {
    const cam = this.scene.cameras.main, w = cam.worldView, a = over.a * this.strength;
    // the overlay must cover the view; it only grows past its normal size while zoomed out (the V panorama)
    const tw = w.width > SIZE_W + 16 ? Math.ceil(w.width / 64) * 64 + 64 : SIZE_W, th = w.height > SIZE_H + 16 ? Math.ceil(w.height / 64) * 64 + 64 : SIZE_H;
    if (tw !== this.rt.width || th !== this.rt.height) this.rt.resize(tw, th);
    const cx = Math.round(w.centerX - this.rt.width / 2), cy = Math.round(w.centerY - this.rt.height / 2);
    this.rt.setPosition(cx, cy);
    const visible = a > 0.005;
    this.rt.setVisible(visible);
    if (visible) { this.rt.clear(); this.rt.fill((over.r << 16) | (over.g << 8) | over.b, a); }
    for (const l of this.lights) {
      const lit = visible && l.on();
      const f = l.flicker ? 1 + Math.sin(t / 90 + l.seed) * l.flicker * 0.5 + Math.sin(t / 37 + l.seed * 3) * l.flicker * 0.5 : 1;
      const lx = l.sway ? l.x + Math.sin(t / 640 + l.seed) * l.sway : l.x;
      if (lit) {
        const er = l.cone ? this.coneEraser.setRotation(l.angle).setScale(l.r * 2.8 * f / 256) /* a beam reaches ~1.4x the radius of an all-round light */ : this.eraser.setScale(l.r * 2 * f / 128);
        er.setAlpha(Math.min(1, 0.5 + a) * l.k);
        this.rt.erase(er, lx - cx, l.y - cy);
      }
      l.glow.setVisible(lit); if (lit) { const key = l.cone ? 'lightcone' : 'light'; if (l.glow.texture.key !== key) l.glow.setTexture(key); l.glow.setPosition(lx, l.y).setRotation(l.cone ? l.angle : 0).setScale(l.r * (l.cone ? 2.8 : 2) * f / (l.cone ? 256 : 128)).setAlpha(Math.min(0.4, a * 0.6) * l.glowK); }
    }
  }
}
