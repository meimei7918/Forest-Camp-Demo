// Which parts of the world have been opened. Gates are opened by challenges (see ui/gates.js) and stay open.
import { emit } from './events.js';

const KEY = 'forest-camp.world';
export const state = { bridge: false, pass: false, pier: false, bridgeStage: 0 }; // pier: FC-FINAL-016, the East Valley Lake crossing (core/lake.js)
try { Object.assign(state, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* first run */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode */ } };
export const isOpen = id => !!state[id];
export function set(id, v = true) { state[id] = v; save(); }
export function open(id) { state[id] = true; save(); emit('gate', { id }); }
