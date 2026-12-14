// FC-V0-C-SEC-004 P2-W1 — where the JavaScript runner service lives (broker + worker). Local / QA value: the game is on
// http://127.0.0.1:8123 and the runner on http://localhost:8124 (another site). The public runner domain is not decided
// yet and must be another registrable domain than the game. A wrong or unusable value only switches code checking off
// (status 'disabled'); it never falls back to running code on the game page.
export const RUNNER_ORIGIN = 'http://localhost:8124';
