// Ambient effects: drifting leaves and petals, wind streaks, and periodic gusts.
export class Wind {
  constructor(scene, mapW, mapH) {
    this.scene = scene; this.gust = 0; this.strong = false; // REV2 2026-12-14: `strong` = a strong-wind day where the hero stands (set by CampScene from core/weather.js)
    const zone = { type: 'random', source: new Phaser.Geom.Rectangle(-20, -10, mapW + 40, mapH) };
    this.leaves = scene.add.particles(0, 0, 'leaf', {
      emitZone: zone, lifespan: 7000, frequency: 160, quantity: 1,
      speedX: { onEmit: () => Phaser.Math.Between(6, 16) + this.gust * 55 }, speedY: { min: 4, max: 10 }, gravityY: 3,
      rotate: { min: 0, max: 360 }, angle: 0, alpha: { start: 0.95, end: 0 },
      tint: [0x7fb36a, 0x9bc16a, 0xd9a03a, 0xc06a2d], scale: 1,
    }).setDepth(9800);
    this.petals = scene.add.particles(0, 0, 'petal', {
      emitZone: zone, lifespan: 8000, frequency: 520, quantity: 1,
      speedX: { min: 5, max: 12 }, speedY: { min: 2, max: 7 }, gravityY: 2,
      alpha: { start: 0.9, end: 0 }, tint: [0xf2b6c8, 0xffffff, 0xf6e27a], scale: 1,
    }).setDepth(9800);
    this.streaks = scene.add.particles(0, 0, 'streak', {
      emitZone: zone, lifespan: 1400, frequency: 70, emitting: false, speedX: { min: 90, max: 130 }, speedY: 0,
      alpha: { start: 0.35, end: 0 }, scaleX: { start: 1, end: 2 }, scaleY: 0.5,
    }).setDepth(9700);
    scene.time.addEvent({ delay: 9000, loop: true, callback: () => this.startGust() });
    scene.time.addEvent({ delay: 3200, loop: true, callback: () => { if (this.strong && this.gust === 0) this.startGust(); } }); // strong wind: gusts come much more often
  }
  startGust() {
    this.gust = this.strong ? 1.8 : 1;
    this.streaks.frequency = this.strong ? 25 : 70;
    this.streaks.start();
    this.scene.time.delayedCall(this.strong ? 2400 : 2800, () => {
      this.gust = 0;
      this.streaks.stop();
    });
  }
  // gentle sway used by trees and grass: base + extra during gusts
  sway(t, phase, amp) { return Math.sin(t / 900 + phase) * amp * (1 + this.gust * 2.2); }
}
