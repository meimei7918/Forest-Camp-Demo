// The calendar only: 28 days a season, four seasons a year, day 1 is the first day of spring. (Festivals etc. live in season.js.)
import { clock } from './clock.js';

export const SEASON_DAYS = 28;
export const SEASONS = [
  { id: 'spring', name: '春', tint: [255, 170, 205], alpha: 0.05, rain: 0.34, fog: 0.14, demand: ['flower', 'herb', 'berry'], note: '花開了，雨多一點。' },
  { id: 'summer', name: '夏', tint: [255, 214, 120], alpha: 0.05, rain: 0.18, fog: 0.08, demand: ['bass', 'clown', 'shell', 'guppy'], note: '日照長，晴天多，河裡魚活躍。' },
  { id: 'autumn', name: '秋', tint: [235, 140, 60], alpha: 0.09, rain: 0.15, fog: 0.32, demand: ['fruit', 'mushroom', 'apple', 'pear'], note: '落葉、起霧，果子和蘑菇的季節。' },
  { id: 'winter', name: '冬', tint: [170, 205, 255], alpha: 0.1, rain: 0.05, fog: 0.36, demand: ['wool', 'ore', 'jam', 'pie'], note: '冷，霧多；樹木休息，果園不長大。' },
];
export const calendar = (day = clock.day) => {
  const d = day - 1, idx = Math.floor(d / SEASON_DAYS) % 4;
  return { idx, season: SEASONS[idx], dayIn: (d % SEASON_DAYS) + 1, year: Math.floor(d / (SEASON_DAYS * 4)) + 1 };
};
export const season = (day = clock.day) => calendar(day).season;
export const isWinter = () => calendar().idx === 3;

