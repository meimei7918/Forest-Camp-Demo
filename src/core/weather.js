// One weather type per in-game day, derived from the day number so a reload keeps it. Day 1 is always clear.
// REV2 2026-12-14 (V1 §5.3, GDD 照明「全域日照加區域修正，新增風/雪」, DEC D8): on top of the old roll
//   - `weather.type` is still the camp-wide day type 'clear' | 'rain' | 'fog' from the SAME roll as before (every day keeps
//     the type it always had; every older reader of weather.type is unchanged);
//   - `weather.kind` refines it for display: a clear day is 'clear' (晴) or 'cloudy' (陰); a rain day in winter is 'snow';
//   - `weather.wind` is a strong-wind flag (some cloudy / rainy days, rarely a clear one, never fog);
//   - `weather.local` is the weather where the hero stands (regional rules below). Visuals, the HUD and torches use it.
// Nothing here is saved: every value is a pure function of (day, region), so a reload and every forecast agree.
import { emit } from './events.js';
import { clock } from './clock.js';
import { season } from './calendar.js';

export const SNOW_REGION = 2, SHADOW_FOREST = 3, SWAMP_REGION = 6;
// a second, independent seeded number for the same day (salt picks which)
export const unit = (day, salt) => { const x = Math.sin(day * 12.9898 + salt * 78.233) * 43758.5453; return x - Math.floor(x); };
const roll = day => {
  if (day <= 1) return 'clear';
  const r = Math.abs(Math.sin(day * 12.9898) * 43758.5453) % 1;
  const S = season(day); // the odds follow the season
  return r < 1 - S.rain - S.fog ? 'clear' : r < 1 - S.fog ? 'rain' : 'fog';
};
// share of the clear days that are overcast, by season; and the chance of a strong wind, by kind
export const CLOUDY = { spring: 0.35, summer: 0.22, autumn: 0.35, winter: 0.45 };
export const WIND = { clear: 0.06, cloudy: 0.35, rain: 0.4, snow: 0.3, fog: 0 };
// D8 (playtest parameter): about 65 % of swamp days are rain or drizzle; the rest overcast or misty. Mist hangs there every day.
export const SWAMP_RAIN = 0.6; // + the camp's own rain days ≈ 65 %
export const SNOW_DAYS = 0.45; // snow mountain: share of camp-clear days that still snow up there (camp rain / fog → snow)

let force = null; // dev / test fixture only, never saved: { kind, wind }
export const setForce = f => { force = f ? { kind: f.kind || 'clear', wind: !!f.wind } : null; refresh(); };
export const forced = () => force;

// the camp-wide day: { type, kind, wind }
export function dayWeather(day = clock.day) {
  if (force) return { type: legacy(force.kind), kind: force.kind, wind: force.wind };
  const type = roll(day);
  if (day <= 1) return { type, kind: 'clear', wind: false };
  let kind = type;
  if (type === 'clear' && unit(day, 1) < (CLOUDY[season(day).id] ?? 0.3)) kind = 'cloudy';
  if (type === 'rain' && season(day).id === 'winter') kind = 'snow'; // winter rain falls as snow (type stays 'rain')
  return { type, kind, wind: unit(day, 2) < (WIND[kind] ?? 0) };
}
// the weather in one region on one day: { kind, type, wind, mist }
export function regionWeather(day = clock.day, region = 4) {
  const d = dayWeather(day); let { kind, wind } = d, mist = false;
  if (region === SHADOW_FOREST) { kind = 'fog'; wind = false; mist = true; } // persistent fog under the dark canopy
  else if (region === SWAMP_REGION) {
    mist = true;
    if (!force) { const u = unit(day, 6); kind = d.type === 'rain' || u < SWAMP_RAIN ? 'rain' : u < 0.88 ? 'cloudy' : 'fog'; }
    if (kind === 'fog') wind = false;
  } else if (region === SNOW_REGION) {
    if (!force || kind === 'rain') kind = d.type !== 'clear' || unit(day, 7) < SNOW_DAYS ? 'snow' : kind; // alpine: no rain, snow
    if (!force) wind = wind || unit(day, 8) < 0.3;
  }
  return { kind, type: legacy(kind), wind, mist };
}
// cloudy days count as clear for the older readers; snow counts as rain
export const legacy = kind => (kind === 'cloudy' ? 'clear' : kind === 'snow' ? 'rain' : kind);
// rain, snow or a strong wind puts out a plain torch (branch / pumpkin looks included); lanterns and street lamps are weatherproof
export const putsOutTorch = w => !!w && (w.kind === 'rain' || w.kind === 'snow' || !!w.wind);

export const WEATHER_LABEL = { clear: '晴', cloudy: '陰', rain: '雨', fog: '霧', snow: '雪' };
export const WEATHER_ICON = { clear: '☀️', cloudy: '☁️', rain: '🌧️', fog: '🌫️', snow: '🌨️' };
export const WIND_LABEL = '強風', WIND_ICON = '🌬️';
export const label = w => `${WEATHER_ICON[w.kind] || ''}${WEATHER_LABEL[w.kind] || ''}${w.wind ? `${WIND_ICON}${WIND_LABEL}` : ''}`;
// the forecast is exact: the weather of any day is a function of its number
export const forecast = day => roll(day); // the camp-wide type (older readers)
export const forecastKind = (day, region = 4) => regionWeather(day, region);
export const weather = { type: roll(clock.day), kind: 'clear', wind: false, region: 4, local: { kind: 'clear', type: 'clear', wind: false, mist: false } };
function refresh(quiet) {
  const d = dayWeather(clock.day); weather.type = d.type; weather.kind = d.kind; weather.wind = d.wind;
  weather.local = regionWeather(clock.day, weather.region);
  if (!quiet) announce();
}
// the scene tells us where the hero is; a change of the local weather is announced (HUD, torches)
export function setRegion(region) {
  if (region === weather.region) return;
  const before = weather.local; weather.region = region; weather.local = regionWeather(clock.day, region);
  if (before.kind !== weather.local.kind || before.wind !== weather.local.wind || before.mist !== weather.local.mist) announce();
}
refresh(true);
export const isNight = (m = clock.minutes) => m < 330 || m >= 1170;
// butterflies and day birds only come out on clear days
export const daylife = () => weather.type === 'clear' && !isNight();
export const announce = () => emit('weather', { type: weather.type, kind: weather.local.kind, wind: weather.local.wind });
window.addEventListener('camp:newday', () => refresh());

// screen overlay colour + strength for a time of day; weather pushes it grey/blue
// FC-FINAL-015: late night is much darker (0.84 instead of 0.66); evening and dawn ramp through more steps so the change is smooth.
// Lights (campfire, carried lamp or torch, planted torches, lanterns) punch warm holes in it; the hero always keeps a faint glow.
const KEYS = [[0, [8, 12, 40, 0.84]], [270, [8, 12, 40, 0.84]], [330, [40, 40, 84, 0.62]], [390, [90, 70, 100, 0.3]], [480, [255, 200, 150, 0]], [1020, [255, 180, 120, 0]],
  [1110, [200, 100, 60, 0.18]], [1170, [80, 50, 90, 0.4]], [1230, [30, 26, 72, 0.62]], [1320, [8, 12, 40, 0.84]], [1440, [8, 12, 40, 0.84]]];
// the local weather tints the screen; in the shadow forest the camp-wide type is kept (its own dusk tint, shadowOverlay, sits on top)
export function overlay(m = clock.minutes, type = weather.region === SHADOW_FOREST ? weather.type : weather.local?.kind || weather.type) {
  let c = KEYS[KEYS.length - 1][1];
  for (let i = 1; i < KEYS.length; i++) {
    if (m <= KEYS[i][0]) {
      const [t0, a] = KEYS[i - 1], [t1, b] = KEYS[i], k = (m - t0) / (t1 - t0);
      c = a.map((v, j) => v + (b[j] - v) * k);
      break;
    }
  }
  let [r, g, b, a] = c;
  const mix = (to, w) => { r += (to[0] - r) * w; g += (to[1] - g) * w; b += (to[2] - b) * w; };
  if (type === 'rain') { mix([40, 52, 78], 0.55); a = Math.min(Math.max(0.8, a), a + 0.18); }
  if (type === 'fog') { mix([196, 204, 210], 0.6); a = Math.min(Math.max(0.8, a), a * 0.85 + 0.2); }
  if (type === 'cloudy') { mix([96, 104, 118], 0.45); a = Math.min(Math.max(0.8, a), a + 0.15); }
  if (type === 'snow') { mix([200, 212, 232], 0.5); a = Math.min(Math.max(0.8, a), a + 0.14); }
  // the season's light sits on top (alpha-over), strongest by day
  const S = season(), sa = S.alpha * (a < 0.3 ? 1 : 0.5), a2 = a + sa * (1 - a);
  if (a2 > 0) { r = (r * a + S.tint[0] * sa * (1 - a)) / a2; g = (g * a + S.tint[1] * sa * (1 - a)) / a2; b = (b * a + S.tint[2] * sa * (1 - a)) / a2; a = a2; }
  return { r: Math.round(r), g: Math.round(g), b: Math.round(b), a };
}
