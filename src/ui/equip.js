// V2 Sprint 8B: the panel of one placed machine (core/equip.js): load a recipe, see the queue, collect, upgrade, automation,
// pick up. Opened with E at the machine (world/equipworld.js emits 'equip:open').
import { emit, on } from '../core/events.js';
import * as inv from '../core/inventory.js';
import { ITEMS } from '../core/inventory.js';
import * as EQ from '../core/equip.js';
import * as storage from '../core/storage.js';
import * as sites from '../core/sites.js';
import { esc, ico, modal } from './common.js';

const store = { linked: () => storage.built() && storage.level() >= 2, free: storage.free, deposit: storage.deposit, stored: storage.stored, take: storage.takeStored };
export const automationStore = store;
const left = b => { const m = Math.max(0, b.at - sites.now()); return m <= 0 ? '好了' : m >= 60 ? `約 ${Math.ceil(m / 60)} 小時` : `${m} 分鐘`; };
const needText = need => Object.entries(need).map(([k, n]) => (k === 'fish' ? `普通魚 ×${n}（${EQ.ORDINARY_FISH.map(f => ITEMS[f]).join('／')}）` : `${ITEMS[k] || k} ×${n}`)).join('＋');

export function initEquip(root) {
  const m = modal(root); let uid = null, msg = '';
  function render() {
    const M = EQ.byUid(uid); if (!M) return m.close(); const K = EQ.KINDS[M.kind];
    const q = M.q.map(b => `<li>${ico(b.out, 20)} ${esc(ITEMS[b.out])} ×${b.n}　<small>${left(b)}</small></li>`).join('') || '<li><small>空著</small></li>';
    const recs = Object.entries(K.recipes).map(([r, R]) => `<li class="rec"><div>${ico(R.out, 24)} <b>${esc(R.name)}</b><br><small>${esc(needText(R.need))} → ${esc(ITEMS[R.out])} ×${R.n}，${Math.round(EQ.minsOf(M, r) / 60)} 小時</small></div><button data-load="${r}" ${M.q.length >= EQ.slots(M) ? 'disabled' : ''}>放進去</button></li>`).join('');
    const ready = M.q.some(EQ.ready);
    m.open(`<div class="card wide v2"><h2>${esc(K.name)}　Lv${M.lv}</h2>
      <p class="sub">${M.lv >= 2 ? `可以同時做 ${EQ.slots(M)} 批、時間減半。` : '一次做一批。'}自己的設備不收工錢，但要燃料或副料，也要等時間。材料一次扣完；成品放不下就先留在設備裡，不會不見。</p>
      ${msg ? `<p class="ok">${esc(msg)}</p>` : ''}
      <h3>正在做</h3><ul>${q}</ul>${ready ? '<button class="primary" data-collect>拿成品</button>' : ''}
      <h3>做法</h3><ul class="qs">${recs}</ul>
      <h3>改良與自動化</h3>
      ${M.lv < 2 ? `<p class="sub">Lv2：${esc(Object.entries(K.lv2.cost).map(([k, n]) => `${ITEMS[k] || '銅幣'} ×${n}`).join('、'))}。要${esc(K.teacherName)}的專業信任到「實作合作」（他的據點升級過一次）。</p><button data-up>升級到 Lv2</button>` : ''}
      ${M.lv >= 2 ? `<p class="sub">自動化：每天早上把做好的成品送進倉庫，再用倉庫裡的材料補上（只用倉庫的，不動背包）。要倉庫 Lv2。</p><button data-auto>${M.auto ? '關閉自動化' : '開啟自動化'}</button>${M.auto ? ' <small class="ok">自動化中：每天補做「' + esc(K.recipes[M.last]?.name || Object.values(K.recipes)[0].name) + '」</small>' : ''}` : ''}
      <div class="foot"><button class="ghost" data-pick>收起來（要先清空）</button><span class="grow"></span><button class="ghost close">關閉（Esc）</button></div></div>`);
    root.querySelector('.close').onclick = m.close;
    root.querySelectorAll('[data-load]').forEach(b => { b.onclick = () => { const r = EQ.load(uid, b.dataset.load); msg = r.ok ? r.text : r.why; render(); }; });
    root.querySelector('[data-collect]')?.addEventListener('click', () => { const r = EQ.collect(uid); msg = r.got.length ? `拿到：${r.got.map(b => `${ITEMS[b.out]} ×${b.n}`).join('、')}。${r.why || ''}` : r.why; render(); });
    root.querySelector('[data-up]')?.addEventListener('click', () => { const r = EQ.upgrade(uid); msg = r.ok ? r.text : r.why; render(); });
    root.querySelector('[data-auto]')?.addEventListener('click', () => { const M2 = EQ.byUid(uid); const r = EQ.setAuto(uid, !M2.auto, store.linked()); msg = r.ok ? '' : r.why; render(); });
    root.querySelector('[data-pick]')?.addEventListener('click', () => { const r = EQ.pickUp(uid); if (r.ok) { m.close(); emit('toast', { text: `${K.name}收回背包了${r.lv >= 2 ? '（之後擺回去還是 Lv2）' : ''}。` }); } else { msg = r.why; render(); } });
  }
  on('equip:open', ({ uid: u }) => { uid = u; msg = ''; render(); });
  // automation: once per game day that passes (core/sites.js runDays also covers skipped days)
  sites.onDaily(() => { const log = EQ.runAuto(store); if (log.some(l => l.out)) emit('toast', { text: `設備自動化：成品已送進倉庫（${log.filter(l => l.out).map(l => `${ITEMS[l.out]} ×${l.n}`).join('、')}）。` }); });
}
