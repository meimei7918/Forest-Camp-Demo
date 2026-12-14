// Resting at the campfire or in the bed: fade out, move the clock, fade in. Works from any scene.
import { emit } from '../core/events.js';
import { advance, sleepUntilMorning, clock, hhmm } from '../core/clock.js';

export function rest(scene, mode, after) {
  const cam = scene.cameras.main;
  emit('lock', { on: true });
  cam.fadeOut(700, 0, 0, 0);
  cam.once('camerafadeoutcomplete', () => {
    if (mode === 'nap') advance(120); else sleepUntilMorning();
    after && after();
    cam.fadeIn(700, 0, 0, 0);
    cam.once('camerafadeincomplete', () => {
      emit('lock', { on: false });
      emit('toast', { text: mode === 'nap' ? `小憩了一會兒。現在 ${hhmm()}。` : `睡了一覺。第 ${clock.day} 天早上，${hhmm()}。` });
    });
  });
}
