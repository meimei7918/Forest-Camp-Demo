// 許可證: a few kinds of work only open after you pass a 綜合試煉 (big trees, big rocks and the mine, deep-water fishing,
// foraging in the dark woods). Nothing on the main line needs one, and a failed trial never costs anything.
import { emit } from './events.js';

export const PERMITS = {
  timber: { name: '伐木許可', packs: ['html-css-1', 'css-1'], n: 3, what: '砍大樹（大型樹木木材最多）' },
  mining: { name: '採礦許可', packs: ['javascript-1'], n: 3, what: '敲大石頭與水晶，也能每天到礦坑採礦脈' },
  deep: { name: '深水漁權', packs: ['jquery-1', 'javascript-1'], n: 3, what: '到雪山冰湖、東谷湖、沼澤釣魚（稀有魚都在那裡）' },
  forage: { name: '森林採集許可', packs: ['html-css-1', 'javascript-1'], n: 3, what: '在暗影森林與沼澤採蘑菇' },
};
export const has = id => !!window.__learn?.state().trials[`permit:${id}`];
// true (and a prompt) when the permit is missing
export function need(id) {
  if (has(id)) return false;
  emit('permitask', { id });
  return true;
}
// which permit a water body asks for
export const waterPermit = region => ([2, 5, 6].includes(region) ? 'deep' : null);
