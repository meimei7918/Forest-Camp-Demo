// The panel for one orchard plot (E next to it): plant, water, de-bug, prune, harvest. Pests and pruning ask one free-to-fail question.
import { on, emit } from '../core/events.js';
import * as orch from '../core/orchard.js';
import * as inv from '../core/inventory.js';
import { weather } from '../core/weather.js';
import { isWinter } from '../core/calendar.js';
import { esc, num, modal } from './common.js';

const STARS = q => '★'.repeat(q) + '☆'.repeat(3 - q);
const pickQ = hard => {
  const L = window.__learn; if (!L?.ready) return null;
  const pool = Object.values(L.byId).filter(q => q.pack && !q.pack.startsWith('wk') && ['choice', 'short'].includes(q.format) && (hard ? q.difficulty >= 2 : q.difficulty <= 2));
  return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
};

export function initOrchardUI(root) {
  const m = modal(root); let cur = null, pulling = -1;
  const msg = {};
  function show(i, note = '') {
    cur = i; const t = orch.slot(i), rain = weather.type === 'rain';
    if (!t) {
      const sap = orch.saplings();
      m.open(`<div class="card"><h2>果園空地</h2>${note ? `<p class="ok">${esc(note)}</p>` : ''}
        <p class="sub">種下樹苗後，每天澆水、有蟲就除蟲，約 10 天結果，之後每 3 天可以再收成。忘記照顧樹只是暫停長大，不會枯死。</p>
        ${sap.length ? `<div class="opts">${sap.map(s => `<button data-sp="${s.id}">種${esc(s.name)}樹（有 ${num(s.n)} 棵苗）</button>`).join('')}</div>` : `<p class="warn">身上沒有樹苗。阿禾那裡買得到（賣東西的商人，木橋蓋好後會住下來）。</p>`}
        <button class="close">關閉（Esc）</button></div>`);
      root.querySelectorAll('[data-sp]').forEach(b => { b.onclick = () => { if (orch.plant(i, b.dataset.sp)) show(i, '種下去了！明天記得澆水。'); }; });
    } else {
      const S = orch.SPECIES[t.sp], stg = orch.stageOf(t), q = orch.quality(t), left = stg >= 4 ? 0 : orch.STAGE_AT[stg + 1] - t.grow;
      m.open(`<div class="card"><h2>${esc(S.name)}樹・${orch.STAGE_NAME[stg]}</h2>${note ? `<p class="ok">${esc(note)}</p>` : ''}
        <p>${isWinter() ? '<span class="warn">冬天樹木休息，不會長大，也不會生蟲；熟了的水果還是可以收。</span><br>' : ''}${stg >= 4 ? '果子熟了，可以收成。' : `還要 ${left} 個「有澆水、沒有蟲」的日子才會長大一階。`}</p>
        <p class="sub">${t.wat ? (rain ? '今天下雨，已經澆過水。' : '今天已經澆過水。') : '<span class="warn">今天還沒澆水。</span>'}　${t.pest ? '<span class="warn">有蟲，需要除蟲才會長。</span>' : '沒有蟲。'}　${t.pruned ? '已修剪。' : stg >= 2 ? '還沒修剪。' : ''}</p>
        <p class="sub">目前品質 ${STARS(q)}（常澆水、修剪過品質越高；收成 ${2 + q} 個）</p>
        <div class="opts">
          ${!t.wat ? '<button data-a="water">澆水</button>' : ''}
          ${t.pest ? '<button data-a="pest">除蟲（答一題）</button>' : ''}
          ${stg >= 2 && !t.pruned ? '<button data-a="prune">修剪（答一題，品質 +1）</button>' : ''}
          ${stg >= 4 ? '<button data-a="harvest">收成</button>' : ''}
          <button data-a="pull">${pulling === i ? '確定拔掉' : '拔掉這棵樹'}</button></div>
        <button class="close">關閉（Esc）</button></div>`);
      root.querySelectorAll('[data-a]').forEach(b => {
        b.onclick = () => {
          const a = b.dataset.a;
          if (a === 'water') { orch.water(i); show(i, '澆好水了。'); }
          else if (a === 'harvest') { const r = orch.harvest(i); if (!r) { show(i, '背包和倉庫放不下：果子先留在樹上。'); return; } emit('toast', { text: `收成 ${orch.SPECIES[r.sp].name} ×${r.n}（${STARS(r.q)}）${r.q === 3 ? '　三星獎勵：銅幣 +10、靈感碎片 +1' : ''}` }); show(i); }
          else if (a === 'pull') { if (pulling === i) { pulling = -1; orch.remove(i); m.close(); } else { pulling = i; show(i, '再按一次「確定拔掉」就會拔掉這棵樹（樹苗不會退回）。'); } }
          else ask(a === 'pest' ? 'pest' : 'prune', i);
        };
      });
    }
    root.querySelector('.close').onclick = m.close;
  }
  function ask(kind, i) {
    const q = pickQ(kind === 'prune');
    if (!q) return emit('toast', { text: '題庫還在載入，等一下再試。' });
    msg.tag = `orch:${kind}:${i}`; m.close();
    emit('askq', { id: q.id, tag: msg.tag });
  }
  on('askqwin', ({ tag }) => {
    const mt = /^orch:(pest|prune):(\d+)$/.exec(tag || ''); if (!mt) return;
    const i = +mt[2], ok = mt[1] === 'pest' ? orch.clearPest(i) : orch.prune(i);
    if (ok) emit('toast', { text: mt[1] === 'pest' ? '蟲趕走了！' : '修剪好了，品質 +1。' });
  });
  on('interact', ({ id }) => { if (/^orch:\d+$/.test(id || '')) show(+id.slice(5)); });
}
