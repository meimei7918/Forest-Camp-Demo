// What the hero's hands do with a tool. The held tool is drawn beside the hero; using it swings it and squashes the hero a little.
// Until real action sheets exist this is all drawn in code. When `assets/art/hero/actions.json` lists a sheet for a tool
// (see README), that sheet's animation plays instead of the swing.
const SIZE = 18;
function toolTex(scene, id) {
  const key = `held_${id}`; if (scene.textures.exists(key)) return key;
  const c = scene.textures.createCanvas(key, SIZE, SIZE), g = c.getContext('2d'), px = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  if (id === 'axe') { px(8, 3, 2, 14, '#7a5230'); px(3, 2, 8, 5, '#9aa3ab'); px(3, 2, 3, 5, '#c7ced4'); }
  else if (id === 'pick') { px(8, 3, 2, 14, '#7a5230'); px(2, 3, 14, 3, '#9aa3ab'); px(2, 3, 3, 5, '#9aa3ab'); px(13, 3, 3, 5, '#9aa3ab'); }
  else { px(8, 1, 1, 16, '#8a6a3a'); px(9, 1, 5, 1, '#8a6a3a'); px(13, 2, 1, 5, '#d8d8c8'); px(12, 7, 3, 2, '#cc4444'); }
  c.refresh(); return key;
}
const SIDE = { left: [-9, -11], right: [9, -11], down: [8, -8], up: [-8, -14] };

export class ToolSwing {
  constructor(scene) {
    this.s = scene; this.prop = scene.add.image(0, 0, toolTex(scene, 'axe')).setOrigin(0.5, 0.9).setVisible(false); this.swinging = false; this.acts = {};
    const d = scene.cache.json.get('heroacts') || {};
    for (const [tool, def] of Object.entries(d)) {
      if (!scene.textures.exists(`act_${tool}`)) continue;
      for (const [dir, row] of Object.entries({ down: 0, up: 1, right: 2 })) scene.anims.create({ key: `act-${tool}-${dir}`, frames: scene.anims.generateFrameNumbers(`act_${tool}`, { start: row * def.frames, end: row * def.frames + def.frames - 1 }), frameRate: def.fps || 12, repeat: 0 });
      this.acts[tool] = true;
    }
  }
  // follow the hero while a tool is out
  update() {
    const s = this.s, tool = s.tool;
    if (!tool || tool === 'lamp' || s.climbing || s.locked) { if (!this.swinging) this.prop.setVisible(false); return; }
    const [dx, dy] = SIDE[s.facing] || SIDE.down;
    this.prop.setTexture(toolTex(s, tool)).setVisible(true).setFlipX(s.facing === 'left')
      .setPosition(s.hero.x + dx, s.hero.y + dy + 8).setDepth(s.facing === 'up' ? s.hero.y - 1 : s.hero.y + 1);
    if (!this.swinging) this.prop.setAngle(s.facing === 'left' ? -20 : 20);
  }
  // one swing: called when a chop, mine, dig or cast happens
  use(tool) {
    const s = this.s; if (this.swinging || s.climbing) return;
    if (this.acts[tool]) { const key = `act-${tool}-${s.facing === 'left' ? 'right' : s.facing}`; s.hero.setFlipX(s.facing === 'left').play(key); s.hero.once('animationcomplete', () => s.play(`idle-${s.facing}`)); return; }
    this.swinging = true;
    const dir = s.facing === 'left' ? -1 : 1, up = s.facing === 'up';
    s.tweens.add({ targets: this.prop, angle: { from: dir * -50, to: dir * (up ? 30 : 75) }, duration: 120, ease: 'Quad.easeIn', yoyo: true, hold: 40, onComplete: () => { this.swinging = false; } });
    s.tweens.add({ targets: s.hero, scaleY: 0.92, duration: 90, yoyo: true });
  }
}
