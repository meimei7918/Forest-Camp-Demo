// The 成就 list (open it from the journal, J). Grouped, with progress bars; unlocked ones show what they paid.
import { on } from '../core/events.js';
import { GROUPS, status, count, titles, rewardText, check } from '../core/achievements.js';
import { esc, num, pct, modal } from './common.js';

export function initAch(root) {
  const m = modal(root); let group = GROUPS[0];
  const open = () => {
    if (document.querySelector('.modal:not([hidden])') && !m.isOpen) return;
    const all = status(), mine = all.filter(a => a.group === group), t = titles();
    m.open(`<div class="card wide ach"><h2>成就　${num(count())}／${all.length}</h2>
      ${t.length ? `<p class="sub">稱號：${[...new Set(t)].map(esc).join('、')}</p>` : ''}
      <p class="sub">學習類只算「獨立完成」。看提示不扣任何東西，只是那一題不算成就。</p>
      <div class="tabs">${GROUPS.map(g => { const a = all.filter(x => x.group === g); return `<button class="tab${g === group ? ' on' : ''}" data-g="${g}">${g} ${a.filter(x => x.got).length}／${a.length}</button>`; }).join('')}</div>
      <ul class="qs">${mine.map(a => `<li class="rec"><div><b>${a.got ? '🏆' : '🔒'} ${esc(a.name)}</b><br><small>${esc(a.desc)}　${a.p && !a.got ? `（${num(a.p[0])}／${num(a.p[1])}）` : ''}　獎勵：${esc(rewardText(a.reward))}</small></div>${a.got ? '<span class="ok">已達成</span>' : a.p ? `<div class="bar"><i style="width:${pct(100 * num(a.p[0]) / num(a.p[1], 1))}%"></i></div>` : ''}</li>`).join('')}</ul>
      <button class="close">關閉（Esc）</button></div>`);
    root.querySelector('.close').onclick = m.close;
    root.querySelectorAll('[data-g]').forEach(b => { b.onclick = () => { group = b.dataset.g; open(); }; });
  };
  window.addEventListener('camp:openach', () => { check(); open(); });
}
