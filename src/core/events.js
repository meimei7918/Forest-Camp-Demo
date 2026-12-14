// Tiny bridge between the world layer (Phaser) and the learning layer (plain DOM).
// FC-FINAL-010: windows (.modal) can stack (Nora's map over her dialogue, a trial over a build screen). Each one sends
// lock:false when it closes, which used to free the player while another window was still open. Every window hides its root
// before sending lock:false, so an unlock is only passed on when no window is visible any more.
const openWindow = () => typeof document !== 'undefined' && !!document.querySelector('.modal:not([hidden])');
export const emit = (name, detail = {}) => {
  if (name === 'lock' && detail && !detail.on && openWindow()) detail = { ...detail, on: true };
  window.dispatchEvent(new CustomEvent(`camp:${name}`, { detail }));
};
// V2 Sprint 6.1: listener lifecycle. Listeners added while a scene scope is open (CampScene.create) are recorded and removed
// when that scene shuts down, so a scene restart never doubles callbacks, rewards, production or placement events.
// on() / listen() return an unsubscribe function (callers that ignored the old undefined return value are unaffected).
let scope = null, live = 0;
export const beginScope = list => { scope = list; };
export const endScope = () => { scope = null; };
export const liveListeners = () => live; // dev / tests: camp:* listeners currently registered through listen()
export function listen(type, fn, target = window) {
  target.addEventListener(type, fn); live++;
  let done = false; const off = () => { if (done) return; done = true; target.removeEventListener(type, fn); live--; };
  scope?.push(off); return off;
}
export const on = (name, fn) => listen(`camp:${name}`, e => fn(e.detail));
