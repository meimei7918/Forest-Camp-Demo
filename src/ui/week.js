// 週計畫 (K): this week's practice, the 課堂小考, the stepwise homework guide, the report forms with reminders, and the backup.
// The game never writes the homework: it breaks the assignment into steps, shows what each step must satisfy, gives hints up to H4
// and checks what you paste. Wrong answers and hints cost nothing; hints only change the completion mode.
import { emit, on } from '../core/events.js';
import * as inv from '../core/inventory.js';
import { gain } from '../core/progress.js';
import { runTests, describe, pausedNotice, PREVIEW_SAFE } from '../learn/runner.js';
import { previewFrame, showPreview } from '../learn/htmlcheck.js';
import * as sch from '../core/schedule.js';
import { esc, num, modal } from './common.js';
import { reportSetup } from './reportsetup.js';
import { award } from '../learn/ledger.js';

const KEY = 'forest-camp.weeks';
const MODE = { independent: '獨立完成', guided: '提示協助', reference: '參考答案', self: '自行確認，未自動檢查' };
const RANK = { self: 0, reference: 1, guided: 2, independent: 3 };
let store = {};
try { store = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { store = {}; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* private mode */ } };
const rec = n => (store[n] ||= { steps: {}, claimed: {} });
const pad = n => String(n).padStart(2, '0');
const fmtDate = d => `${d.getMonth() + 1}/${d.getDate()}（${sch.DOW[d.getDay() || 7]}）${pad(d.getHours())}:${pad(d.getMinutes())}`;
const download = (name, text, type) => {
  const a = document.createElement('a'), u = URL.createObjectURL(new Blob([text], { type }));
  a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000);
};
const copy = async text => {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* fall through */ }
  const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; } t.remove(); return ok;
};

// how long until a deadline, in words
export function leftText(deadline, now = Date.now()) {
  const ms = new Date(deadline).getTime() - now; if (Number.isNaN(ms)) return '';
  if (ms <= 0) return '期限已過（還是可以補完，不扣任何東西）';
  const d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5);
  return d >= 1 ? `還有 ${d} 天 ${h} 小時` : h >= 1 ? `只剩 ${h} 小時` : '不到 1 小時';
}
// what the bulletin board shows: the live week, how far along it is, and its homework
export function weekSummary() {
  const Lr = window.__learn; if (!Lr?.ready) return null;
  const now = Date.now(), live = Lr.weeks.filter(w => !w.sample && new Date(w.start || 0).getTime() <= now), w = live[live.length - 1];
  if (!w) return null;
  const r = rec(w.week), done = Lr.state().done, qs = Lr.weekQs[w.week]?.practice || [], hw = w.homework;
  return { w, r, practice: { n: qs.filter(q => done[q.id]).length, total: qs.length }, quizN: Lr.weekQs[w.week]?.quiz.length || 0, hw, hdone: hw ? hw.steps.filter(x => r.steps[x.id]?.done).length : 0 };
}

export function initWeek(root, btn) {
  const m = modal(root);
  let tab = 'week', wk = null, stepI = 0, hintN = 0, notice = '';
  const L = () => window.__learn;
  const weeks = () => L()?.weeks || [];
  const cur = () => weeks().find(w => w.week === wk) || null;
  function pickCurrent() {
    const now = Date.now(), ws = weeks(); if (!ws.length) return;
    if (wk != null && ws.some(w => w.week === wk)) return;
    const live = ws.filter(w => !w.sample && new Date(w.start || 0).getTime() <= now);
    wk = (live.length ? live[live.length - 1] : ws[ws.length - 1]).week;
  }

  // ---- badge: how many reports are waiting --------------------------------------------------------------------------
  const waiting = () => sch.slots().filter(s => sch.status(s) === 'due');
  const paintBtn = () => { const n = waiting().length; btn.textContent = `📅 週計畫（K）${n ? ` ●${n}` : ''}`; };
  const told = new Set();
  function remind() {
    paintBtn();
    const now = new Date();
    for (const s of waiting()) {
      const k = sch.filedKey(s); if (told.has(k)) continue;
      if (now - sch.dueOf(s, now) > 24 * 3600e3) continue; // only nudge within a day of the time
      told.add(k); emit('toast', { text: `${s.name}的時間到了。填完隨時可以補，不扣任何東西（K 打開週計畫）。` });
    }
  }
  // once a day (real time), while a homework deadline is within a week and the homework is not finished
  function deadlineNudge() {
    const sm = weekSummary(); if (!sm?.hw?.deadline || sm.r.claimed.hw) return;
    const ms = new Date(sm.hw.deadline).getTime() - Date.now(); if (ms <= 0 || ms > 7 * 864e5) return;
    const today = new Date().toISOString().slice(0, 10); try { if (localStorage.getItem('forest-camp.weeknudge') === today) return; localStorage.setItem('forest-camp.weeknudge', today); } catch (e) { /* private mode: nudge every load */ }
    emit('toast', { text: `${sm.hw.title}：${leftText(sm.hw.deadline)}（${fmtDate(new Date(sm.hw.deadline))}）。已完成 ${sm.hdone}／${sm.hw.steps.length} 步，到公告牌「本週」或按 K 看步驟。` });
  }
  setInterval(remind, 60000); setTimeout(remind, 4000); setTimeout(deadlineNudge, 9000); paintBtn();

  // ---- rewards (each paid once) -------------------------------------------------------------------------------------
  function pay(w, key, coin, frag, xp, text) {
    const r = rec(w.week); if (r.claimed[key]) return;
    r.claimed[key] = 1; save();
    if (coin) inv.add('coin', coin); if (frag) inv.add('fragment', frag); if (xp) gain(xp);
    emit('toast', { text });
  }
  const practiceStat = w => {
    const done = L().state().done, qs = L().weekQs[w.week]?.practice || [];
    const n = qs.filter(q => done[q.id]).length, ind = qs.filter(q => done[q.id]?.mode === 'independent').length;
    return { n, ind, total: qs.length };
  };

  // ---- tabs ---------------------------------------------------------------------------------------------------------
  const TABS = [['week', '本週'], ['hw', '作業'], ['rep', '回報'], ['bak', '備份']];
  // V2: 本週 and 作業 are the two main views; 回報 and 備份 are secondary links in the footer
  const shell = body => `<div class="card wide wk v2"><div class="tabs">${TABS.slice(0, 2).map(([k, l]) => `<button class="tab${tab === k ? ' on' : ''}" data-tab="${k}">${l}</button>`).join('')}${tab === 'rep' || tab === 'bak' ? `<button class="tab on">${TABS.find(t => t[0] === tab)[1]}</button>` : ''}</div>${notice ? `<p class="ok">${esc(notice)}</p>` : ''}${body}
    <div class="foot"><span class="grow">${TABS.slice(2).map(([k, l]) => `<button class="linkbtn" data-tab="${k}">${l}</button>`).join('　')}</span><button class="ghost close">關閉（Esc）</button></div></div>`;
  function show(body) {
    const html = shell(body); notice = '';
    m.open(html);
    root.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => { tab = b.dataset.tab; render(); }; });
    root.querySelector('.close').onclick = m.close;
  }
  function render() {
    if (!L()?.ready) return show('<p>題庫還在載入，等一下再開。</p>');
    pickCurrent();
    ({ week: viewWeek, hw: viewHw, rep: viewRep, bak: viewBak })[tab]();
  }
  const weekSel = () => (weeks().length > 1 ? `<select class="wsel">${weeks().map(x => `<option value="${esc(x.week)}"${x.week === wk ? ' selected' : ''}>${x.sample ? '範例' : esc(x.label || `第 ${x.week} 週`)}</option>`).join('')}</select>` : '');
  const wireSel = () => { const s = root.querySelector('.wsel'); if (s) s.onchange = () => { wk = +s.value; stepI = 0; hintN = 0; render(); }; };

  // ---- 本週 ---------------------------------------------------------------------------------------------------------
  function viewWeek() {
    const w = cur(); if (!w) return show('<h2>本週</h2><p>還沒有週包。把講義給 Claude，會生成這週的練習、小考和作業步驟。</p>');
    const r = rec(w.week), ps = practiceStat(w), q = r.quiz, hw = w.homework, hdone = hw ? hw.steps.filter(s => r.steps[s.id]?.done).length : 0;
    const handout = sch.handoutSlot();
    const nq = L().weekQs[w.week]?.quiz.length || 0;
    const items = [
      { k: 'practice', name: '平常練習', ok: ps.total && ps.n >= ps.total, can: ps.total, prog: `${ps.n}／${ps.total} 題`, more: `獨立完成 ${ps.ind} 題`, btn: '練習' },
      { k: 'quiz', name: '課堂小考', ok: !!q, can: nq, prog: q ? `獨立 ${num(q.first?.indep)}／${num(q.first?.total)}` : `${nq} 題`, more: q ? '第一次成績已留下' : '第一次作答會留下成績', btn: q ? '再練' : '小考' },
      { k: 'hw', name: '本週作業', ok: !!(hw && r.claimed.hw), can: !!hw, prog: hw ? `${hdone}／${hw.steps.length} 步` : '沒有作業', more: hw ? esc(hw.title) : '', btn: '作業' },
    ];
    const next = items.find(x => x.can && !x.ok);
    const ttl = w.title.replace(/^範例週：/, '').split('：').pop(); // titles repeat the label ("本週：X：X、Y"); keep the last part
    show(`<div class="qhead"><span>${w.sample ? '範例週' : esc(w.label || `第 ${w.week} 週`)}</span>${weekSel()}</div><h2>${esc(ttl)}</h2>
      ${w.sample ? '<p class="warn">範例週，只是展示格式。</p>' : ''}
      <p class="lead">重點：${(w.concepts || []).slice(0, 4).map(esc).join('、') || '—'}</p>
      ${next ? `<div class="reco"><div class="grow"><small>下一步</small><b>${next.name}</b><small>${next.prog}・${next.more}</small></div><button class="primary" data-next="${next.k}">開始</button></div>` : '<div class="reco"><div class="grow"><b>這週都完成了 ✔</b><small>可以回去複習或換一週。</small></div></div>'}
      <ul class="wkchk">${items.map(x => `<li class="${x.ok ? 'done' : ''}"><span>${x.ok ? '✔' : '○'}</span><b>${x.name}</b><small>${x.prog}</small><button class="ghost" data-go="${x.k}"${x.can ? '' : ' disabled'}>${x.btn}</button></li>`).join('')}</ul>
      ${handout ? `<p class="muted">下一次上傳講義：${fmtDate(sch.nextDue(handout))}${sch.filed(handout) ? '（這週已標記）' : ''}</p>` : ''}`);
    root.querySelector('[data-next]')?.addEventListener('click', e => root.querySelector(`[data-go=${e.target.dataset.next}]`).click());
    wireSel();
    root.querySelector('[data-go=practice]').onclick = () => { m.close(); emit('weekpractice', { week: w.week }); };
    root.querySelector('[data-go=quiz]').onclick = () => { m.close(); emit('weekquiz', { week: w.week }); };
    root.querySelector('[data-go=hw]').onclick = () => { tab = 'hw'; render(); };
    if (ps.total && ps.n >= ps.total) pay(w, 'practice', 40, 3, 8, `${w.label ? '本週' : `第 ${w.week} 週`}的練習全部做完了！銅幣 +40、靈感碎片 +3。`);
  }

  // ---- 作業: stepwise guide ------------------------------------------------------------------------------------------
  function viewHw() {
    const w = cur(), hw = w?.homework; if (!hw) return show('<h2>作業</h2><p>這週沒有作業步驟。把作業說明給 Claude，會拆成一步一步的指引和檢查。</p>');
    const r = rec(w.week), done = hw.steps.filter(s => r.steps[s.id]?.done).length;
    stepI = Math.max(0, Math.min(stepI, hw.steps.length - 1));
    const s = hw.steps[stepI], sr = r.steps[s.id] || {}, hints = s.hints || {}, keys = ['H1', 'H2', 'H3', 'H4'].filter(k => hints[k]);
    const dl = hw.deadline ? new Date(hw.deadline) : null;
    show(`<h2>${esc(hw.title)} ${weekSel()}</h2>
      <p class="sub">${dl ? `繳交期限：${fmtDate(dl)}。` : ''}${esc(hw.note || '')} 遊戲只幫你拆步驟和檢查結構，實際作業請在自己的電腦完成並照老師規定繳交；AI 使用要照規定揭露。</p>
      <div class="chips">${hw.steps.map((x, i) => `<button class="chip${i === stepI ? ' on' : ''}" data-step="${i}">${r.steps[x.id]?.done ? '✔ ' : ''}${esc(x.name.split('：')[0])}</button>`).join('')}</div>
      <h3>${esc(s.name)} ${sr.done ? `<span class="ok">已完成（${MODE[sr.mode]}）</span>` : ''}</h3>
      <p>${esc(s.goal)}</p>
      <details open><summary>這一步會檢查</summary><ul class="steps">${(s.tests || []).map((t, i) => `<li data-t="${i}">○ ${esc(describeTest(t))}</li>`).join('')}</ul></details>
      ${pausedNotice(s.tests) ? `<p class="sub paused-note" role="note">⏸ ${esc(pausedNotice(s.tests))}</p>` : ''}
      <div class="hrow">${keys.map((k, i) => `<button class="hint${i < hintN ? ' used' : ''}" data-hint="${i}">${k}</button>`).join('')}<small> 提示不扣任何東西，只影響完成方式。</small></div>
      <div class="hints">${keys.slice(0, hintN).map(k => `<p><b>${k}</b>　${esc(hints[k])}</p>`).join('')}</div>
      <div class="codegrid"><textarea class="note code" rows="9" spellcheck="false" placeholder="把這一步寫好的程式碼貼在這裡（整頁 HTML 或要檢查的片段）">${esc(sr.code || '')}</textarea><div class="preview preview-safe" title="${esc(PREVIEW_SAFE)}"></div></div>
      <p class="sub" role="note">🛡 ${esc(PREVIEW_SAFE)}</p>
      ${(s.manual || []).map((t, i) => `<label class="chip"><input type="checkbox" data-man="${i}"${sr.man?.[i] ? ' checked' : ''}> ${esc(t)}</label>`).join('')}
      <div class="row"><button class="chk">檢查</button><button class="nxt"${stepI + 1 >= hw.steps.length ? ' hidden' : ''}>下一步</button></div>
      <p class="fb sub"></p>
      <p class="sub">進度 ${done}／${hw.steps.length} 步。${r.claimed.hw ? '作業獎勵已領取。' : '全部步驟完成後可領作業獎勵。'}</p>`);
    wireSel();
    root.querySelectorAll('[data-step]').forEach(b => { b.onclick = () => { stepI = +b.dataset.step; hintN = 0; render(); }; });
    root.querySelectorAll('[data-hint]').forEach(b => { b.onclick = () => { hintN = Math.max(hintN, +b.dataset.hint + 1); keepDraft(); render(); }; });
    // FC-V0-C-SEC-004 P2-W1 paused the old live preview. RELEASE: the cleaned page in a frame that cannot run scripts.
    { const pv = root.querySelector('.preview-safe'), ta = root.querySelector('textarea');
      if (pv && ta) { const f = previewFrame(); f.style.cssText = 'width:100%;height:100%;min-height:200px;border:0;border-radius:8px;background:#fff'; pv.appendChild(f);
        let tm = 0; const upd = () => showPreview(f, /^\s*</.test(ta.value) ? ta.value : ''); upd(); ta.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(upd, 300); }); } }
    const keepDraft = () => { const o = (r.steps[s.id] ||= {}); o.code = root.querySelector('textarea').value; o.man = [...root.querySelectorAll('[data-man]')].map(c => c.checked); save(); };
    const fb = root.querySelector('.fb');
    root.querySelector('.nxt').onclick = () => { keepDraft(); stepI++; hintN = 0; render(); };
    root.querySelector('.chk').onclick = async () => {
      keepDraft();
      const code = root.querySelector('textarea').value;
      if (!code.trim() && (s.tests || []).length) { fb.textContent = '先貼上程式碼再檢查。'; return; }
      fb.textContent = '檢查中…';
      const res = await runTests({ tests: s.tests || [], fixture: s.fixture }, code);
      // not a real answer (paused kind, time limit, cancelled, bad spec, no safe runner): show why, mark nothing done
      if (res.ungraded) {
        res.forEach((x, i) => { const li = root.querySelector(`[data-t="${i}"]`); if (li) { li.textContent = `⏸ ${x.label}`; li.className = 'paused'; } });
        fb.textContent = res.notice; fb.dataset.ungraded = res.ungraded;
        // RELEASE safe fallback: when a check cannot run in this build (no separate runner, or a check that would need page
        // scripts), the step may be finished as 「自行確認」: clearly labelled, never counted as an automatic pass, no fragments.
        if (['disabled', 'unsupported'].includes(res.ungraded)) {
          fb.insertAdjacentHTML('beforeend', '<br><button class="selfok">這一步改成「自行確認」完成（不算自動檢查，不給靈感碎片）</button>');
          fb.querySelector('.selfok').onclick = () => {
            if (![...root.querySelectorAll('[data-man]')].every(c => c.checked)) { fb.textContent = '先在自己的電腦確認這一步的程式能正常執行，並把下面自己確認的項目都勾起來。'; return; }
            complete('self');
          };
        }
        return;
      }
      fb.dataset.ungraded = '';
      res.forEach((x, i) => { const li = root.querySelector(`[data-t="${i}"]`); if (li) { li.textContent = `${x.ok ? '✔' : '✗'} ${x.label}${x.ok || !x.note ? '' : `（${x.note}）`}`; li.className = x.ok ? 'ok' : 'warn'; } });
      const manual = [...root.querySelectorAll('[data-man]')], allAuto = res.every(x => x.ok !== false), allMan = manual.every(c => c.checked);
      if (!allAuto) { fb.textContent = `還有 ${res.filter(x => x.ok === false).length} 項沒過。看看上面標 ✗ 的，需要的話點提示。沒有任何損失。`; return; }
      if (!allMan) { fb.textContent = '自動檢查都過了，把下面自己確認的項目勾起來就完成這一步。'; return; }
      complete(hintN >= 4 ? 'reference' : hintN >= 1 ? 'guided' : 'independent');
    };
    // mode 'self' = finished without an automatic check (labelled; no ledger award). An auto-checked mode always replaces it.
    function complete(mode) {
      const o = (r.steps[s.id] ||= {});
      const oldMode = o.mode || null, first = !o.done; o.done = true; if (!o.mode || RANK[mode] > RANK[o.mode]) o.mode = mode; save();
      if (mode !== 'self') { const paid = award(`w:${s.id}`, mode, { id: s.id, prev: first || oldMode === 'self' ? null : oldMode }); if (paid.xp) gain(paid.xp); } // V2 Sprint 6: shared ledger
      const left = hw.steps.filter(x => !r.steps[x.id]?.done).length;
      if (!left) {
        const ind = hw.steps.every(x => r.steps[x.id].mode === 'independent'), self = hw.steps.some(x => r.steps[x.id].mode === 'self');
        if (self) pay(w, 'hw', 120, 0, 30, `作業「${hw.title}」全部步驟完成！銅幣 +120。有步驟是「自行確認」（沒有自動檢查），所以不發靈感碎片。`);
        else pay(w, 'hw', 120, 8, 30, `作業「${hw.title}」全部步驟完成！銅幣 +120、靈感碎片 +8${ind ? '，全部獨立完成' : ''}。`);
        notice = '全部步驟完成，作業獎勵已領取。記得把成品照規定繳交。';
      } else notice = `這一步完成（${MODE[mode]}）。還剩 ${left} 步。`;
      hintN = 0; render();
    }
  }
  const describeTest = t => describe(t, { prompt: cur()?.homework?.steps?.[stepI]?.goal || '' });

  // ---- 回報 ---------------------------------------------------------------------------------------------------------
  function viewRep() {
    if (!sch.isSetup()) return show('<div class="setup"></div>') || reportSetup(root.querySelector('.setup'), () => { paintBtn(); render(); });
    const now = new Date();
    const rows = sch.slots().map(s => {
      const st = sch.status(s, now), t = sch.slotTime(s);
      return `<li class="rec"><div><b>${esc(s.name)}</b> ${st === 'done' ? '<span class="ok">本週已填</span>' : st === 'due' ? '<span class="warn">時間到了</span>' : st === 'late' ? '<span class="sub">本週還沒填</span>' : ''}<br><small>${esc(sch.DOW[num(s.dow)] || '')} <input type="time" class="tm" data-time="${esc(s.id)}" value="${pad(num(t.h))}:${pad(num(t.m))}"> ・下次 ${esc(fmtDate(sch.nextDue(s, now)))}</small></div>
        ${s.kind === 'handout' ? `<button data-mark="${esc(s.id)}"${st === 'done' ? ' disabled' : ''}>${st === 'done' ? '已標記' : '我已上傳'}</button>` : `<button data-form="${esc(s.id)}">${st === 'done' ? '再看／改' : '填寫'}</button>`}</li>`;
    }).join('');
    show(`<h2>回報與提醒</h2>
      <ul class="qs">${rows || '<li class="sub">你還沒有定義任何回報項目，所以沒有提醒，也沒有對應的獎勵。想用的時候按下面的「編輯回報項目」。</li>'}</ul>
      <p class="sub">提醒方式：遊戲開著時會跳通知，也可以下載行事曆檔，匯入手機行事曆後每週重複提醒（提前 10 分鐘）。回報內容只留在這個瀏覽器，不會傳到任何地方。</p>
      <div class="row">${sch.slots().length ? '<button class="ics">下載行事曆提醒檔（.ics）</button>' : ''}<button class="redo">編輯回報項目</button></div><div class="form"></div>`);
    root.querySelector('.redo').onclick = () => { show('<div class="setup"></div>'); reportSetup(root.querySelector('.setup'), () => { paintBtn(); render(); }); };
    root.querySelectorAll('[data-time]').forEach(i => { i.onchange = () => { const [h, mi] = i.value.split(':').map(Number); if (!Number.isNaN(h)) { sch.setTime(i.dataset.time, h, mi); paintBtn(); notice = '時間已更新。若已匯入行事曆，請重新下載並匯入。'; render(); } }; });
    root.querySelectorAll('[data-mark]').forEach(b => { b.onclick = () => { sch.file(sch.slots().find(s => s.id === b.dataset.mark), '已上傳'); paintBtn(); render(); }; });
    root.querySelectorAll('[data-form]').forEach(b => { b.onclick = () => form(sch.slots().find(s => s.id === b.dataset.form)); });
    const ic = root.querySelector('.ics'); if (ic) ic.onclick = () => { download('forest-camp-reminders.ics', sch.icsText(), 'text/calendar'); };
  }
  function form(slot) {
    const F = { title: slot.name, f: sch.fieldsOf(slot) }, d = sch.draft(slot.id), box = root.querySelector('.form'), old = sch.filed(slot);
    box.innerHTML = `<h3>${esc(slot.name)}</h3><p class="sub">草稿會自動留著，關掉也不會丟。${old ? '這週已經填過，可以修改後再存。' : ''}</p>
      ${F.f.map(([k, label, kind]) => `<label>${esc(label)}${kind === 'area' ? `<textarea class="note" rows="3" data-f="${esc(k)}">${esc(d[k] || '')}</textarea>` : `<input class="ans" data-f="${esc(k)}" value="${esc(d[k] || '')}">`}</label>`).join('')}
      <div class="row"><button class="mk">產生報告文字</button></div><textarea class="note out" rows="8" hidden></textarea><div class="row out2" hidden><button class="cp">複製</button><button class="dl">下載 .txt</button><button class="sv">標記已回報</button></div>`;
    const vals = () => Object.fromEntries([...box.querySelectorAll('[data-f]')].map(e => [e.dataset.f, e.value]));
    box.querySelectorAll('[data-f]').forEach(e => { e.oninput = () => sch.setDraft(slot.id, vals()); });
    const text = () => { const v = vals(), D = new Date(); return `${F.title}　${D.getFullYear()}/${D.getMonth() + 1}/${D.getDate()}\n\n${F.f.map(([k, l]) => `【${l}】\n${v[k] || '（無）'}`).join('\n\n')}\n`; };
    const out = box.querySelector('.out'), bar = box.querySelector('.out2');
    box.querySelector('.mk').onclick = () => { out.value = text(); out.hidden = false; bar.hidden = false; out.scrollIntoView({ block: 'nearest' }); };
    box.querySelector('.cp').onclick = async () => { emit('toast', { text: (await copy(out.value)) ? '已複製，貼到要回報的地方。' : '複製失敗，請長按文字自行複製。' }); };
    box.querySelector('.dl').onclick = () => download(`${slot.id}-${sch.weekKey()}.txt`, out.value, 'text/plain');
    box.querySelector('.sv').onclick = () => {
      const first = !sch.filed(slot); sch.file(slot, out.value); sch.setDraft(slot.id, {}); paintBtn();
      if (first) { inv.add('coin', 30); gain(6); emit('toast', { text: '回報完成！銅幣 +30。' }); }
      notice = '已標記本週回報。'; render();
    };
    box.scrollIntoView({ block: 'nearest' });
  }

  // ---- 備份 ---------------------------------------------------------------------------------------------------------
  function viewBak() {
    show(`<h2>備份存檔</h2>
      <p class="sub">進度存在這個瀏覽器裡。清除瀏覽器資料、換手機或換瀏覽器就會不見，所以偶爾匯出一份留著。檔案只有你自己拿著。</p>
      <div class="row"><button class="ex">匯出存檔檔案</button><button class="cx">複製存檔文字</button></div>
      <h3>匯入</h3><p class="sub">匯入會覆蓋同名的存檔項目，完成後頁面會重新載入。</p>
      <input type="file" class="file" accept=".json,application/json"><textarea class="note imp" rows="4" placeholder="或把存檔文字貼在這裡"></textarea>
      <div class="row"><button class="im">匯入</button></div><p class="fb sub"></p>`);
    const fb = root.querySelector('.fb');
    root.querySelector('.ex').onclick = () => download(`forest-camp-save-${new Date().toISOString().slice(0, 10)}.json`, sch.backupText(), 'application/json');
    root.querySelector('.cx').onclick = async () => { fb.textContent = (await copy(sch.backupText())) ? '已複製存檔文字。' : '複製失敗，請改用匯出檔案。'; };
    root.querySelector('.im').onclick = async () => {
      const f = root.querySelector('.file').files[0]; let txt = root.querySelector('.imp').value.trim();
      try { if (f) txt = await f.text(); if (!txt) { fb.textContent = '請選檔案或貼上存檔文字。'; return; } const n = sch.restoreText(txt); fb.textContent = `匯入了 ${n} 項，重新載入中…`; setTimeout(() => location.reload(), 900); }
      catch (e) { fb.textContent = `匯入失敗：${e.message}`; }
    };
  }

  // ---- hooks --------------------------------------------------------------------------------------------------------
  const open = t => { if (document.querySelector('.modal:not([hidden])') && !m.isOpen) return; if (t) tab = t; render(); };
  btn.onclick = () => (m.isOpen ? m.close() : open());
  on('openweek', ({ tab: t }) => open(t));
  on('slotdefs', () => paintBtn());
  window.addEventListener('camp:openweek', e => { m.close(); open(e.detail?.tab); });
  window.addEventListener('keydown', e => { if ((e.key === 'k' || e.key === 'K') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) { if (m.isOpen) m.close(); else open(); } });
  on('weekquizdone', ({ week, indep, total }) => {
    const w = weeks().find(x => x.week === week), r = rec(week);
    const first = !r.quiz; if (first) r.quiz = { first: { indep, total, at: Date.now() } }; r.quiz.last = { indep, total }; save();
    if (w && first) pay(w, 'quiz', 20 + (indep === total ? 20 : 0), 2, 6, `小考完成：獨立 ${indep}／${total}。${indep === total ? '全部獨立，額外獎勵！' : ''}`);
    else emit('toast', { text: `再練一次：獨立 ${indep}／${total}（第一次成績不變）。` });
    tab = 'week'; render();
  });
}
