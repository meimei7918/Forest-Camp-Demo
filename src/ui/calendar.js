// 日曆 (from the journal): the season, festivals and their tasks, birthdays, and how each villager feels about you.
import { on, emit } from '../core/events.js';
import { trial } from '../core/trial.js';
import { calendar, SEASONS, SEASON_DAYS } from '../core/calendar.js';
import * as ACH from '../core/achievements.js';
// V2 Sprint 8C: the festival's first-time achievement (core/season.js fest_*) pays on top of the festival reward (150 + 60 = 210 seen
// in play). It is a separate reward; the panel and the claim message now say so. Returns the achievement only if not yet unlocked.
const festAch = f => ACH.LIST.find(a => a.id.startsWith('fest_') && a.id !== 'fest_all' && a.name === f.name && !ACH.unlocked(a.id)) || null;
import { FESTIVALS, FEST_DAY, festivalToday, festTasks, festTrialKey, festTrialDone, festClaimed, claimFestival, festReward, nextFestival, BIRTHDAYS, birthdayToday, WEATHER_TIP } from '../core/season.js';
import { TIERS, NAME, affOf, tierOf, seen } from '../core/hearts.js';
import { ITEMS } from '../core/inventory.js';
import { WEATHER_LABEL, WEATHER_ICON, weather, forecast, forecastKind, label as wxLabel, SNOW_REGION, SHADOW_FOREST, SWAMP_REGION } from '../core/weather.js';
import { clock } from '../core/clock.js';
import { esc, num, modal } from './common.js';

export function initCalendar(root) {
  const m = modal(root); let tab = 'cal'; const queue = [];
  const shell = body => `<div class="card wide cal"><div class="tabs">${[['cal', '日曆'], ['fest', '節日'], ['heart', '好感']].map(([k, l]) => `<button class="tab${tab === k ? ' on' : ''}" data-t="${k}">${l}</button>`).join('')}<button class="close" style="margin-left:auto">關閉</button></div>${body}</div>`;
  const wire = () => { root.querySelectorAll('[data-t]').forEach(b => { b.onclick = () => { tab = b.dataset.t; render(); }; }); root.querySelector('.close').onclick = m.close; };
  const views = {
    cal() {
      const c = calendar(), S = c.season, b = {};
      for (const [id, [s, d, n]] of Object.entries(BIRTHDAYS)) if (s === c.idx) (b[d] ||= []).push(n);
      const cells = Array.from({ length: SEASON_DAYS }, (_, i) => { const d = i + 1; return `<div class="cd${d === num(c.dayIn) ? ' now' : ''}"><b>${d}</b>${d >= c.dayIn ? (f => `<span title="${WEATHER_LABEL[f.kind]}${f.wind ? '・強風' : ''}">${WEATHER_ICON[f.kind]}</span>`)(forecastKind(clock.day + d - c.dayIn, 4)) : ''}${d === FEST_DAY ? '<span>🎉</span>' : ''}${b[d] ? `<span title="${b[d].join('、')}">🎂${esc(b[d][0].slice(0, 1))}</span>` : ''}</div>`; }).join('');
      const nf = nextFestival();
      return `<h2>${S.name}天・第 ${num(c.dayIn)} 日（第 ${num(c.year)} 年）</h2><p class="sub">${esc(S.note)}　今天營地：${wxLabel(forecastKind(clock.day, 4))}　明天：${wxLabel(forecastKind(clock.day + 1, 4))}<br>今天各地：沼澤 ${wxLabel(forecastKind(clock.day, SWAMP_REGION))}・雪山 ${wxLabel(forecastKind(clock.day, SNOW_REGION))}・暗影森林 ${wxLabel(forecastKind(clock.day, SHADOW_FOREST))}（終年起霧）${WEATHER_TIP[weather.type] ? `<br>${esc(WEATHER_TIP[weather.type])}` : ''}</p>
        <div class="cgrid">${cells}</div>
        <p class="sub">🎉 節日　🎂 生日　☀️☁️🌧️🌫️🌨️ 營地天氣預報（每天都準；🌬️ 強風會吹熄火把）（那天聊天、送禮好感加倍）。${nf.left === 0 ? `今天就是${esc(nf.name)}！` : `下一個節日：${esc(nf.name)}（還有 ${num(nf.left)} 天）。`}</p>
        <p class="sub">本季阿禾熱賣（價格 +10%，所有加成合計最多 +25%）：${S.demand.map(k => ITEMS[k]).join('、')}。</p>
        <p class="sub">季節的影響：天氣機率、光線顏色、魚種、採集多一點的東西；冬天果園不長大。</p>`;
    },
    fest() {
      const f = festivalToday();
      if (!f) { const n = nextFestival(); return `<h2>節日</h2><p>下一個節日是「${esc(n.name)}」，還有 ${num(n.left)} 天。</p><p class="sub">${esc(n.blurb)}</p><p class="sub">每個節日有三個小任務（其中一個是 5 題的節日試煉），完成領獎勵，錯過也不會損失任何東西，下一年還會再來。獎勵：${esc(festReward(n))}</p>`; }
      const ts = festTasks(), done = ts.every(t => t.ok || t.optional), claimed = festClaimed();
      return `<h2>今天是${esc(f.name)}</h2><p class="sub">${esc(f.blurb)}</p>
        <ul class="qs">${ts.map(t => `<li class="rec"><div>${t.ok ? '✔' : '○'} ${esc(t.text)}${t.trial ? '' : `　（${num(t.cur)}／${num(t.need)}）`}</div>${t.trial && !t.ok ? '<button class="ft">開始試煉</button>' : ''}</li>`).join('')}</ul>
        <p class="sub">獎勵：${esc(festReward(f))}</p>${festAch(f) ? `<p class="sub">另外：第一次完成「${esc(f.name)}」會解鎖成就「${esc(festAch(f).name)}」，成就獎勵 ${esc(ACH.rewardText(festAch(f).reward))} 分開發給你（不算在上面的節慶獎勵裡）。</p>` : ''}
        <div class="row"><button class="fc"${done && !claimed ? '' : ' disabled'}>${claimed ? '已領取' : '領取獎勵'}</button></div>`;
    },
    heart() {
      const c = calendar();
      return `<h2>好感</h2><ul class="qs">${Object.keys(NAME).map(id => {
        const t = tierOf(id), a = num(affOf(id)), next = TIERS[t + 1], bd = BIRTHDAYS[id];
        return `<li class="rec"><div><b>${esc(NAME[id])}</b>　${TIERS[t][1]}（${a}）${next ? `<small>　再 ${next[0] - a} 到${next[1]}</small>` : '<small>　已是摯友</small>'}<br><small>生日：${SEASONS[bd[0]].name} ${bd[1]} 日${seen(id) ? `　已看過 ${num(seen(id)) - 1} 個好感事件` : ''}</small></div></li>`;
      }).join('')}</ul><p class="sub">每天聊天、送喜歡的東西、答對旅人的小題目都會加好感。到「朋友」和「摯友」各有一段心裡話和小禮物。</p>`;
    },
  };
  function render() {
    m.open(shell(views[tab]())); wire();
    const ft = root.querySelector('.ft'); if (ft) ft.onclick = async () => { m.close(); await trial({ key: festTrialKey(), title: `${festivalToday().name}・節日試煉`, packs: [], n: 5, hard: false }); open('fest'); };
    const fc = root.querySelector('.fc'); if (fc) fc.onclick = () => { const f = festivalToday(), a = f && festAch(f); if (claimFestival()) { emit('toast', { text: `節慶獎勵：${festReward(f)}。${a ? `（成就「${a.name}」的 ${ACH.rewardText(a.reward)} 另外發）` : ''}` }); render(); } };
  }
  const open = t => { if (document.querySelector('.modal:not([hidden])') && !m.isOpen) return; if (t) tab = t; render(); };
  window.addEventListener('camp:opencal', () => open('cal'));
  // heart events show one at a time, when nothing else is open
  on('heartevent', e => queue.push(e));
  setInterval(() => {
    if (!queue.length || document.querySelector('.modal:not([hidden])')) return;
    const e = queue.shift();
    m.open(`<div class="card"><h2>${esc(e.name)}　${esc(e.tier)}</h2>${e.title ? `<p class="sub">「${esc(e.title)}」</p>` : ""}<p>${esc(e.text)}</p>${e.reward ? `<p class="sub">收到：${esc(e.reward)}</p>` : ""}<button class="close">好（Esc）</button></div>`);
    root.querySelector('.close').onclick = m.close;
  }, 1500);
  on('festivaldone', () => {});
}
