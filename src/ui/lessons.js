// 課堂書櫃 (in the 研究所): every uploaded lecture becomes a shelf. Opening it shows the lecture slide by slide as short review
// cards; a card can link to the bank questions that point at that slide ("教材：HTML.pdf 第 9 頁"). Wrong answers cost nothing;
// right ones pay a little, once per question. Each lecture with a question pack also has one daily 3-question mini challenge.
import { subsidy, subsidyText } from '../learn/ledger.js';
import { emit, on } from '../core/events.js';
import * as inv from '../core/inventory.js';
import { clock } from '../core/clock.js';
import { trial } from '../core/trial.js';
import { registerMore } from '../core/achievements.js';
import { gain } from '../core/progress.js';
import { esc, num, modal } from './common.js';

const KEY = 'forest-camp.lessons';
let st = { read: {}, paid: {}, daily: {}, lastOpen: null };
try { st = { ...st, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* first run */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode */ } };
const readN = id => Object.keys(st.read[id] || {}).length;
export let lessonCount = 0;

export function initLessons(root) {
  const m = modal(root); let lessons = [], cache = {}, cur = null, page = 0, note = '';
  const load = async id => cache[id] ||= await (await fetch(`content/lessons/${lessons.find(l => l.id === id).file}`)).json();
  (async () => {
    try { lessons = (await (await fetch('content/lessons/index.json')).json()).lessons || []; } catch (e) { lessons = []; }
    lessonCount = window.__lessonCount = lessons.length; emit('lessonsloaded', { n: lessons.length });
  })();

  function shelves() {
    const rows = lessons.map((l, i) => `<li class="rec"><div><b>書櫃 ${i + 1}　${esc(l.title)}</b><br><small>${esc(String(l.date ?? '').slice(5).replace('-', '/'))} 上課　${readN(l.id)}／${num(l.cards)} 張卡${num(l.questions) ? `　${num(l.questions)} 題相關練習` : ''}</small></div><button data-l="${esc(l.id)}">打開</button></li>`).join('');
    m.open(`<div class="card wide"><h2>課堂書櫃</h2><p class="sub">每份上傳的講義是一個書櫃。複習不是考試：答錯、看提示都不扣任何東西，答對有一點獎勵。</p>
      ${note ? `<p class="ok">${esc(note)}</p>` : ''}<ul class="qs">${rows || '<li class="rec">還沒有講義。把講義交給 Claude，就會多一個書櫃。</li>'}</ul><button class="close">離開（Esc）</button></div>`);
    note = '';
    root.querySelectorAll('[data-l]').forEach(b => { b.onclick = async () => { cur = await load(b.dataset.l); page = Math.min(readN(cur.id), cur.cards.length - 1); card(); }; });
    root.querySelector('.close').onclick = m.close;
  }

  function card() {
    const c = cur.cards[page]; (st.read[cur.id] ||= {})[c.page] = 1; save();
    const lecDone = readN(cur.id) >= cur.cards.length;
    const daily = cur.packs.length && st.daily[`${cur.id}:${clock.day}`];
    m.open(`<div class="card wide"><div class="tabs"><button class="tab" data-a="shelves">← 書櫃</button><span class="sub" style="margin-left:auto">${esc(cur.title)}　第 ${page + 1}／${cur.cards.length} 張（講義第 ${esc(c.page)} 頁）</span></div>
      <h3>${esc(c.title)}</h3><ul class="steps">${c.points.map(p => `<li>${esc(p)}</li>`).join('') || '<li>（這頁主要是圖，請看講義）</li>'}</ul>
      ${note ? `<p class="ok">${esc(note)}</p>` : ''}
      <div class="row">${c.qs.length ? `<button data-a="ask">這頁的小挑戰（${c.qs.filter(q => !st.paid[q]).length ? `${c.qs.filter(q => !st.paid[q]).length} 題有獎勵` : '已全部領過'}）</button>` : ''}
        ${cur.packs.length ? `<button data-a="daily"${daily ? ' disabled' : ''}>${daily ? '今天的總複習已完成' : (Object.keys(st.daily).filter(k => k.startsWith(`${cur.id}:`)).length < 3 ? '總複習（3 題，有獎勵）' : '總複習（3 題，練習用）')}</button>` : ''}</div>
      <div class="row"><button data-a="prev"${page ? '' : ' disabled'}>上一張</button><button data-a="next"${page + 1 < cur.cards.length ? '' : ' disabled'}>下一張</button>
        <select class="jump">${cur.cards.map((x, i) => `<option value="${i}"${i === page ? ' selected' : ''}>${esc(x.page)}. ${esc(String(x.title ?? '').slice(0, 28))}</option>`).join('')}</select><button class="close">離開（Esc）</button></div></div>`);
    note = '';
    const go = a => ({ shelves, prev: () => { page--; card(); }, next: () => { page++; card(); } })[a]?.();
    root.querySelectorAll('[data-a]').forEach(b => { b.onclick = () => {
      const a = b.dataset.a;
      if (a === 'ask') { const q = c.qs.find(x => !st.paid[x]) || c.qs[Math.floor(Math.random() * c.qs.length)]; m.close(); emit('askq', { id: q, tag: `lesson:${cur.id}:${c.page}` }); }
      else if (a === 'daily') dailyRun(); else go(a);
    }; });
    root.querySelector('.jump').onchange = e => { page = +e.target.value; card(); };
    root.querySelector('.close').onclick = m.close;
    if (lecDone && !st.paid[`done:${cur.id}`]) { st.paid[`done:${cur.id}`] = 1; save(); inv.add('coin', 30); inv.add('fragment', 2); gain(8); emit('toast', { text: `「${cur.title}」的複習卡全部看完了！銅幣 +30、靈感碎片 +2。` }); }
  }

  const REVIEW_PAID = 3;
  async function dailyRun() {
    m.close();
    const r = await trial({ key: `lesson:${cur.id}:${clock.day}`, title: `${cur.title}・總複習`, packs: cur.packs, n: 3, note: '答對才算完成，沒有任何損失' });
    if (!r.ok) return emit('toast', { text: '沒關係，想複習的時候再來。' });
    st.daily[`${cur.id}:${clock.day}`] = 1; save();
    // V2 Sprint 8D (GDD: 無限複習但學習獎勵有限; no reward for repeating the same quiz): the 25 coins are paid for the first
    // REVIEW_PAID reviews of each lecture (lifetime, counted from the saved days); after that the review stays open and free.
    const nDone = Object.keys(st.daily).filter(k => k.startsWith(`${cur.id}:`)).length, coin = nDone <= REVIEW_PAID ? 25 : 0;
    const frag = subsidy('lesson', r.mode === 'independent' ? 2 : 1); if (coin) inv.add('coin', coin); // V2 Sprint 6: review XP comes from the ledger; fragments only on a new-learning day
    emit('toast', { text: `${cur.title}總複習完成！${coin ? `銅幣 +${coin}（這一講還有 ${REVIEW_PAID - nDone} 次有獎勵）` : '（這一講的複習獎勵已經領完，可以繼續練習）'}${frag ? `、靈感碎片 +${frag}` : `。${subsidyText}`}。` });
  }

  on('askqwin', ({ id, tag, mode }) => {
    if (!tag?.startsWith('lesson:') || st.paid[id]) return;
    st.paid[id] = 1; save(); const coin = mode === 'independent' ? 10 : 6;
    inv.add('coin', coin); emit('toast', { text: `複習答對！銅幣 +${coin}（這題的獎勵只領一次）。` });
  });
  on('lessons', shelves);
  registerMore([
    { id: 'les_1', group: '學習', name: '翻開講義', desc: '看完一份講義的所有複習卡', test: () => lessons.some(l => readN(l.id) >= l.cards), reward: { coin: 60 } },
    { id: 'les_all', group: '學習', name: '書櫃都讀過', desc: '看完所有講義的複習卡', test: () => lessons.length > 0 && lessons.every(l => readN(l.id) >= l.cards), reward: { coin: 300, title: '書蟲' } },
    { id: 'les_q30', group: '學習', name: '溫故知新', desc: '在書櫃複習答對 30 題', test: () => Object.keys(st.paid).filter(k => !k.startsWith('done:')).length >= 30, reward: { coin: 150, fragment: 5 }, prog: () => [Math.min(30, Object.keys(st.paid).filter(k => !k.startsWith('done:')).length), 30] },
  ]);
}
