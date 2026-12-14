// The first time the player meets a report panel they decide what they report and when. The rows start as examples (a weekly upload,
// a homework-style report modelled on the AI-use report, a progress-style report modelled on a thesis report) and can be edited, removed
// or added to. Choosing nothing is fine: no reminders and no rewards come with it.
import * as sch from '../core/schedule.js';
import { esc, num } from './common.js';

const pad = n => String(n).padStart(2, '0');
const KINDS = Object.entries(sch.TEMPLATES);

export function reportSetup(el, done) {
  let rows = (sch.isSetup() ? sch.slots() : sch.EXAMPLES).map(s => ({ ...s, on: true }));
  const draw = () => {
    el.innerHTML = `<h2>你要回報什麼？</h2>
      <p class="sub">${sch.isSetup() ? '修改你的回報項目。' : '第一次來這裡，先決定自己需要回報哪些事。下面是範例，可以直接用、改掉、刪掉，或自己新增。'}不設定也可以：就不會有提醒，也沒有回報獎勵（每完成一次回報銅幣 +30）。</p>
      ${rows.map((r, i) => `<div class="rec" style="display:grid;gap:4px"><div><label><input type="checkbox" data-on="${i}" ${r.on ? 'checked' : ''}> 啟用</label>
        <input class="ans" data-name="${i}" value="${esc(r.name)}" placeholder="名稱" style="width:60%"> <button data-del="${i}">刪除</button></div>
        <div><select data-kind="${i}">${KINDS.map(([k, t]) => `<option value="${k}" ${r.kind === k ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}</select>
        <select data-dow="${i}">${[1, 2, 3, 4, 5, 6, 7].map(d => `<option value="${d}" ${r.dow === d ? 'selected' : ''}>${sch.DOW[d]}</option>`).join('')}</select>
        <input type="time" data-time="${i}" value="${pad(num(r.h))}:${pad(num(r.m))}"></div>
        ${r.kind === 'handout' ? '' : `<details><summary>要填的欄位（一行一個，空白就用範例的欄位）</summary><textarea class="note" rows="4" data-fields="${i}">${esc((r.fields || []).map(f => f[1]).join('\n'))}</textarea></details>`}</div>`).join('')}
      <div class="row"><button class="add">＋ 新增一項</button></div>
      <div class="row"><button class="ok">${sch.isSetup() ? '儲存' : '用這些設定'}</button><button class="none">先不設定（沒有提醒與獎勵）</button></div>`;
    const g = (sel, f) => el.querySelectorAll(sel).forEach(f);
    g('[data-on]', e => { e.onchange = () => { rows[+e.dataset.on].on = e.checked; }; });
    g('[data-name]', e => { e.oninput = () => { rows[+e.dataset.name].name = e.value; }; e.onkeydown = ev => ev.stopPropagation(); });
    g('[data-kind]', e => { e.onchange = () => { rows[+e.dataset.kind].kind = e.value; draw(); }; });
    g('[data-dow]', e => { e.onchange = () => { rows[+e.dataset.dow].dow = +e.value; }; });
    g('[data-time]', e => { e.onchange = () => { const [h, m] = e.value.split(':').map(Number); if (!Number.isNaN(h)) Object.assign(rows[+e.dataset.time], { h, m }); }; });
    g('[data-fields]', e => { e.onkeydown = ev => ev.stopPropagation(); e.oninput = () => { rows[+e.dataset.fields].fields = e.value.split('\n').map(x => x.trim()).filter(Boolean).map((l, k) => [`f${k}`, l, 'area']); }; });
    g('[data-del]', e => { e.onclick = () => { rows.splice(+e.dataset.del, 1); draw(); }; });
    el.querySelector('.add').onclick = () => { rows.push({ id: `c${Date.now()}`, name: '新的回報', dow: 5, h: 18, m: 0, kind: 'thesis', note: '', on: true }); draw(); };
    el.querySelector('.ok').onclick = () => { sch.saveDefs(rows.filter(r => r.on && r.name.trim()).map(({ on, ...r }) => ({ ...r, name: r.name.trim() }))); done(); };
    el.querySelector('.none').onclick = () => { sch.saveDefs([]); done(); };
  };
  draw();
}
