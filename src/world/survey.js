// The survey points of Nora's map: one flag in each wild region (placed once, then remembered).
import { trial } from '../core/trial.js';
import { emit, listen } from '../core/events.js';
import * as sv from '../core/survey.js';
import { buildRaster } from '../core/siteplan.js';
import { REQ } from '../core/regions.js';
import { closeGates, introRule, reachField, chooseFlag, INTRO_REG } from '../core/surveyguide.js';
const HERO_PAD = 5; // same conservative margin as the survey guide (ui/surveynav.js): the hero's collision box is 10×6 px

const SAFE = 320;
export class Survey {
  constructor(scene) {
    this.s = scene; this.list = []; this.busy = false;
    for (const k of ['survey-fly', 'survey-got-fly']) if (!scene.anims.exists(k)) scene.anims.create({ key: k, frames: scene.anims.generateFrameNumbers(k, { start: 0, end: 12 }), frameRate: 8, repeat: -1 });
    for (const reg of Object.keys(sv.NAMES)) {
      let p = sv.posOf(reg);
      if (!p) p = this.pick(+reg);
      if (p) this.add(+reg, p);
    }
    window.__surveyHas = sv.has;
    listen('camp:survey', () => this.list.forEach(c => c.img.play(sv.has(c.reg) ? 'survey-got-fly' : 'survey-fly')));
  }
  pick(reg) {
    const s = this.s, sp = s.map.spawn;
    if (reg === 9) { const p = s.island?.spots.survey; if (p) sv.setPos(reg, p); return p || null; }
    const fits = (x, y) => s.regionAtXY(x, y) === reg && Math.hypot(x - sp[0], y - sp[1]) >= SAFE && !s.blocked(x, y, 14) && !s.waterAt(x, y);
    // FC-FINAL-012: a NEW 南野 flag must be walkable from the spawn at the introductory stage (see core/surveyguide.js)
    const field = reg === INTRO_REG ? this.introField() : null;
    const r = chooseFlag({ reg, width: s.map.width, height: s.map.height, fits, field });
    this.lastPick = { reg, how: r.how, constrained: !!field };
    if (r.how === 'unconstrained') console.warn('[survey] no introductory-reachable spot for region', reg, '- used the unconstrained rule');
    if (r.p) sv.setPos(reg, r.p);
    return r.p;
  }
  // The walking field for the introductory rule, built from what exists when the flags are placed (CampScene.create order:
  // buildWalls → gate sites, buildObjects → collision buckets, both before new Survey()). Every gate is treated as CLOSED on
  // purpose — applyGates() has not run yet, and the rule is "reachable before any gate is built".
  introField() {
    try {
      const s = this.s, boxes = [...new Set([...s.coll.values()].flat())];
      const R = buildRaster({ grid: s.map.grid, biome: s.map.biome, tile: s.map.tile, boxes, pad: HERO_PAD });
      for (const list of Object.values(s.sites || {})) closeGates(R, (list || []).map(e => e.site));
      return reachField(R, s.map.spawn, introRule(REQ));
    } catch (e) { console.warn('[survey] introductory field unavailable', e); return null; }
  }
  add(reg, [x, y]) {
    const s = this.s, img = s.add.sprite(x, y + 2, 'survey-fly').setOrigin(0.5, 1).setScale(0.8).setDepth(y);
    img.play({ key: sv.has(reg) ? 'survey-got-fly' : 'survey-fly', startFrame: reg % 13 });
    s.add.image(x, y, 'shadow').setTint(0x1c2a1c).setAlpha(0.35).setScale(0.9, 0.5).setDepth(y - 1);
    const c = { kind: 'survey', reg, img, x, y: y - 6, range: 24, label: `測量點・${sv.NAMES[reg]}` };
    this.list.push(c); s.targets.push(c);
  }
  async open(c) {
    if (this.busy) return;
    if (sv.has(c.reg)) return emit('toast', { text: `${sv.NAMES[c.reg]}已經畫進諾拉的地圖了。` });
    this.busy = true;
    const r = await trial({ key: `survey:${c.reg}`, title: `測量・${sv.NAMES[c.reg]}`, packs: [], n: 3, hard: sv.HARD.includes(c.reg), note: '答對才能把這裡畫進地圖，沒有任何損失' });
    this.busy = false;
    if (r.ok) sv.record(c.reg, r.mode); else emit('toast', { text: '還沒測完。想再試的時候再來，不會有任何損失。' });
  }
}
