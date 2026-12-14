// Light you make yourself: the hand lamp (carried, F), torches (planted, T) and street lamps (a torch upgraded after a trial).
// The placed ones are saved with the browser like the hanging lanterns.
import { emit, on, listen } from '../core/events.js';
import * as inv from '../core/inventory.js';
import { isNight, weather, regionWeather, putsOutTorch, WEATHER_LABEL } from '../core/weather.js';
import { clock } from '../core/clock.js';
import { lampLevel } from '../ui/build.js';
import { lampBonus } from '../core/perks.js';
import { lampFactor, SHADOW_REGION } from '../core/siteprod5.js';

const KEY = 'forest-camp.torches';
const MAX = 30;
const LAMP_R = [0, 58, 86];
const KINDS = {
  torch: { tex: 'torch', r: 46, flicker: 0.14, warm: 0xff9a40, dy: 12, label: '火把（E：收回或升級路燈）', label0: '熄掉的火把（E：重新點燃、收回）' },
  street: { tex: 'streetlamp', r: 88, flicker: 0.015, warm: 0xffe2a0, dy: 20, label: '路燈（E：收回）' },
};
// V2 Sprint 7.4 (GDD 照明 LIGHT-042): a planted torch takes the look of its region. Only the picture, colour and name change; it is
// still a torch (same light radius, rain puts it out, E relights / takes it back / upgrades it), and nothing new is saved: the
// look follows from where it stands. Regions: 0 花野 and 8 果樹林 → pumpkin light; 5 東谷湖 and 6 沼澤 → branch light.
export const LOOKS = {
  pumpkin: { tex: 'torch-pumpkin', warm: 0xffa040, dy: 6, name: '南瓜燈' },
  branch: { tex: 'torch-branch', warm: 0xffd27a, dy: 8, name: '枝燈' },
};
export const LOOK_BY_REGION = { 0: 'pumpkin', 8: 'pumpkin', 5: 'branch', 6: 'branch' };
const lookAt = (s, x, y) => LOOKS[LOOK_BY_REGION[s.regionAtXY?.(x, y)]] || null;

export class LightGear {
  constructor(scene) {
    this.scene = scene; this.list = []; this.on = false; this.hinted = false;
    this.heroLight = scene.lighting.add({ x: 0, y: 0, r: LAMP_R[lampLevel()] + lampBonus(), flicker: 0.035, warm: 0xffc878, on: () => this.on });
    // FC-FINAL-015C: the faint glow that always followed the player (FC-015) is gone: without a light the night is dark;
    // the hand lamp is a beam in the facing direction, a torch lights all around
    this.heroLight.cone = true; this.beam = Math.PI / 2;
    this.carry = null; // 'lamp' | 'torch' while a light is carried
    let saved = [];
    try { saved = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { saved = []; }
    for (const [x, y, k, out] of saved) { const it = this.add(x, y, k); if (out && it.style === 'torch') this.douse(it, false); }
    // V2 Sprint 7 (GDD 照明): rain or a strong wind puts the planted torches out; street lamps are weatherproof
    on('weather', () => this.storm());
    this.storm();
    listen('camp:togglelamp', () => this.toggle());
    on('lampup', () => { if (this.carry !== 'torch') this.heroLight.r = LAMP_R[lampLevel()] + lampBonus(); });
    on('perk', () => { if (this.carry !== 'torch') this.heroLight.r = LAMP_R[lampLevel()] + lampBonus(); });
    on('torchact', ({ act, x, y }) => this.act(act, x, y));
  }

  // F: carry a light. The hand lamp if you made one; otherwise one of your torches (held, not used up — no fuel).
  toggle() {
    if (this.on) { this.setCarry(null); return emit('toast', { text: this.carryWas === 'torch' ? '火把收起來了。' : '手提燈收起來了。' }); }
    if (inv.ownedTools().lamp) { this.setCarry('lamp'); return emit('toast', { text: '手提燈亮了。' }); }
    if (inv.count('torch') > 0) { this.setCarry('torch'); return emit('toast', { text: '你舉起一支火把。它會跟著你走，不會燒完；按 F 收起，按 T 插在地上。' }); }
    emit('toast', { text: '還沒有可以拿的燈。到工作台做火把（樹枝 3、羊毛 1，一次 2 支），或手提燈（樹枝、礦石、石頭、靈感碎片）。' });
  }
  setCarry(kind) {
    const s = this.scene; this.carryWas = this.carry; this.carry = kind; this.on = !!kind;
    this.heroLight.cone = kind !== 'torch';
    if (kind === 'torch') { this.heroLight.r = 64; this.heroLight.flicker = 0.12; this.heroLight.warm = 0xff9a40; this.heroLight.glow.setTint(0xff9a40); }
    else { this.heroLight.r = LAMP_R[lampLevel()] + lampBonus(); this.heroLight.flicker = 0.035; this.heroLight.glow.setTint(0xffc878); }
    if (kind === 'torch' && !this.held && s.textures.exists('torch')) this.held = s.add.image(0, 0, 'torch').setOrigin(0.5, 1).setScale(0.6);
    this.held?.setVisible(kind === 'torch');
    emit('lamp', { on: this.on });
  }

  add(x, y, kind = 'torch') {
    const k = KINDS[kind], s = this.scene, look = kind === 'torch' ? lookAt(s, x, y) : null;
    const tex = look && s.textures.exists(look.tex) ? look.tex : k.tex, dy = look ? look.dy : k.dy;
    const img = s.add.image(x, y, tex).setOrigin(0.5, 1).setDepth(y);
    const it0 = { out: false };
    const light = s.lighting.add({ x, y: y - dy, r: k.r, flicker: k.flicker, warm: look ? look.warm : k.warm, sway: kind === 'street' ? 0 : 0.6, on: () => !it0.out });
    const it = Object.assign(it0, { kind: 'torch', style: kind, look: look ? look.name : null, img, light, x, y: y - 4, range: 16, label: look ? k.label.replace('火把', look.name) : k.label, o: { h: dy + 6 } });
    this.list.push(it); s.targets.push(it);
    return it;
  }
  remove(it) {
    const s = this.scene;
    s.lighting.remove(it.light); it.img.destroy();
    s.targets.splice(s.targets.indexOf(it), 1); this.list.splice(this.list.indexOf(it), 1);
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.list.map(l => (l.out ? [l.img.x, l.img.y, l.style, 1] : [l.img.x, l.img.y, l.style])))); } catch (e) { /* private mode */ } }
  // V2 Sprint 7: rain puts out every planted torch. REV2 2026-12-14: the weather is now regional (core/weather.js), so each torch
  // looks at the weather where it stands: rain, snow or a strong wind there puts it out (weather.type === 'rain' is the old
  // camp-wide test, still true on every camp rain day). Street lamps and hanging lanterns are weatherproof.
  wxAt(x, y) { return regionWeather(clock.day, this.scene.regionAtXY ? this.scene.regionAtXY(x, y) : 4); }
  windy(it) { return it ? putsOutTorch(this.wxAt(it.img.x, it.img.y)) : weather.type === 'rain' || putsOutTorch(weather.local); }
  storm() {
    const lit = this.list.filter(l => l.style === 'torch' && !l.out).filter(l => this.windy(l)); if (!lit.length) return;
    for (const l of lit) this.douse(l, false);
    const w = this.wxAt(lit[0].img.x, lit[0].img.y), why = w.kind === 'rain' || w.kind === 'snow' ? `${WEATHER_LABEL[w.kind]}${w.wind ? '又颳強風' : ''}` : '風太大';
    this.save(); emit('toast', { text: `${why}，插在地上的 ${lit.length} 支火把熄了。天氣好轉後站在旁邊按 E 可以重新點燃（用 1 根樹枝引火）。路燈和掛燈不怕風雨。` });
  }
  douse(it, save = true) { it.out = true; it.label = it.look ? KINDS.torch.label0.replace('火把', it.look) : KINDS.torch.label0; it.img.setTint(0x8a8a8a); if (save) this.save(); }
  relight(it) {
    if (this.windy(it)) return emit('toast', { text: '雨雪還在下（或風太大），點不著。等天氣好一點。' });
    if (!inv.has({ branch: 1 })) return emit('toast', { text: '要 1 根樹枝引火。' });
    inv.remove({ branch: 1 }); it.out = false; it.label = it.look ? KINDS.torch.label.replace('火把', it.look) : KINDS.torch.label; it.img.clearTint(); this.save();
    emit('toast', { text: `${it.look || '火把'}重新點燃了。` });
  }

  // T: plant a torch (or, with none left, a street lamp you took back)
  place() {
    const s = this.scene;
    if (s.locked || s.climbing || s.fishing) return;
    const id = inv.count('torch') > 0 ? 'torch' : inv.count('streetlamp') > 0 ? 'streetlamp' : null;
    if (!id) return emit('toast', { text: '沒有火把。到工作台做（樹枝＋羊毛），按 T 插在地上。' });
    if (this.list.length >= MAX) return emit('toast', { text: '燈已經夠多了。' });
    const p = s.frontPoint(14);
    if (s.blocked(p.x, p.y, 2)) return emit('toast', { text: '這裡插不下。換個空地。' });
    inv.remove({ [id]: 1 });
    this.add(Math.round(p.x), Math.round(p.y), id === 'torch' ? 'torch' : 'street'); this.save();
  }

  // pressing E beside one opens a small menu (ui/lights.js), which answers with `torchact`
  use(it) { emit('torchmenu', { x: it.img.x, y: it.img.y, style: it.style, out: !!it.out }); }
  act(act, x, y) {
    const it = this.list.find(l => l.img.x === x && l.img.y === y); if (!it) return;
    if (act === 'take') { inv.add(it.style === 'street' ? 'streetlamp' : 'torch', 1); this.remove(it); }
    else if (act === 'light' && it.out) return this.relight(it);
    else if (act === 'upgrade' && it.style === 'torch' && !it.out) { this.remove(it); this.add(x, y, 'street'); emit('toast', { text: '火把升級成路燈了！' }); }
    this.save();
  }

  update() {
    const h = this.scene.hero;
    // V2 Sprint 5: in the shadow forest the fog eats half the hand lamp's reach (the fog lantern from 莫里斯 stops that)
    const k = lampFactor(this.scene.regionAtXY?.(h.x, h.y) === SHADOW_REGION);
    if (this.carry === 'lamp') { const r = Math.round((LAMP_R[lampLevel()] + lampBonus()) * k); if (this.heroLight.r !== r) this.heroLight.r = r; }
    const goal = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[this.scene.facing] ?? Math.PI / 2;
    let d = goal - this.beam; d = Math.atan2(Math.sin(d), Math.cos(d)); this.beam += d * 0.25; // the beam swings round, it does not snap
    this.heroLight.angle = this.beam; this.heroLight.x = h.x + Math.cos(this.beam) * 4; this.heroLight.y = h.y - 10 + Math.sin(this.beam) * 3;
    if (this.carry === 'torch') {
      if (inv.count('torch') <= 0) this.setCarry(null); // the last one was planted
      else if (this.held) { const left = h.flipX; this.held.setPosition(h.x + (left ? -6 : 6), h.y - 2).setDepth(h.y + 0.5).setFlipX(left); this.heroLight.x = h.x + (left ? -6 : 6); this.heroLight.y = h.y - 16; }
    }
    if (!this.hinted && isNight() && !this.on && this.scene.hero) {
      this.hinted = true;
      emit('toast', { text: inv.ownedTools().lamp ? '天黑了。按 F 打開手提燈。' : inv.count('torch') > 0 ? '天黑了。按 F 舉起火把，或按 T 把火把插在地上。' : '天黑了，看不太清楚。到工作台做火把（樹枝 3、羊毛 1）或手提燈；營火旁邊一直有光。' });
    }
    if (!isNight() && weather.type === 'clear') this.hinted = false;
  }
}
