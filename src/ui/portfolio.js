// 我的作品: put your finished assignments (html / css / js) in here and review questions are made from YOUR code.
// Files are stored only in this browser (localStorage, up to ~600 KB in total). Attach the same files in the chat with Claude
// and the questions can be hand-written for them too (they then go into content/mine/ in the repository).
import { subsidy } from '../learn/ledger.js';
import { emit, on } from '../core/events.js';
import * as inv from '../core/inventory.js';
import { clock } from '../core/clock.js';
import * as mw from '../core/mywork.js';
import { esc, modal } from './common.js';

export function initPortfolio(root) {
  const m = modal(root); let note = '';
  const kb = n => `${(n / 1024).toFixed(1)} KB`;
  function show() {
    const fs = mw.files();
    m.open(`<div class="card wide"><h2>我的作品</h2><p class="sub">把做完的作業（.html／.css／.js）放進來，我會用「你自己的程式」出題：補空白、說明你的函式、你的樣式值、你的 id 是什麼標籤。檔案只存在這個瀏覽器，不會上傳。</p>
      ${note ? `<p class="ok">${esc(note)}</p>` : ''}
      <div class="row"><input type="file" class="file" multiple accept=".html,.htm,.css,.js,.php,.txt"><small class="sub">可以一次選多個檔案</small></div>
      <details><summary>或貼上程式碼</summary><input class="pname" placeholder="檔名，例如 quiz.js" style="width:100%;margin:6px 0"><textarea class="ptext code" rows="6" spellcheck="false" placeholder="把程式貼在這裡"></textarea><div class="row"><button class="padd">加入</button></div></details>
      <h3>已放入（${kb(mw.total())}／${kb(mw.LIMIT)}）</h3>
      <ul class="qs">${fs.map(f => `<li class="rec"><div><b>${esc(f.name)}</b> <small>${kb(f.size)}</small></div><button data-del="${esc(f.name)}">移除</button></li>`).join('') || '<li class="rec">還沒有作品。</li>'}</ul>
      <div class="row"><button class="go"${fs.length ? '' : ' disabled'}>用我的作品出題（10 題）</button><button class="close">關閉（Esc）</button></div>
      <p class="sub">答錯、看提示都不扣任何東西，也不會進錯題本。整組做完有一點獎勵（每天一次）。想要更貼近作業的客製挑戰，把檔案直接傳給 Claude 就行。</p></div>`);
    note = '';
    root.querySelector('.file').onchange = async e => {
      let ok = 0, bad = [];
      for (const f of e.target.files) { if (mw.put(f.name, await f.text())) ok++; else bad.push(f.name); }
      note = `加入了 ${ok} 個檔案${bad.length ? `；${bad.join('、')} 放不下（總量超過上限）` : ''}。`; show();
    };
    root.querySelector('.padd').onclick = () => { const n = root.querySelector('.pname').value.trim(), t = root.querySelector('.ptext').value; if (!n || !t.trim()) { note = '請填檔名並貼上內容。'; return show(); } note = mw.put(n, t) ? `加入了 ${n}。` : '放不下（總量超過上限）。'; show(); };
    root.querySelectorAll('[data-del]').forEach(b => { b.onclick = () => { mw.remove(b.dataset.del); show(); }; });
    root.querySelector('.go').onclick = () => {
      const qs = mw.generate(10); if (!qs.length) { note = '這些檔案裡找不到可以出題的內容（需要 .js、.css 或有 id 的 .html）。'; return show(); }
      m.close(); emit('askcustom', { title: '我的作品複習', questions: qs, token: 'mywork' });
    };
    root.querySelector('.close').onclick = m.close;
  }
  on('customdone', ({ token, indep, total, quit }) => {
    if (token !== 'mywork' || quit) return;
    const key = 'forest-camp.workday', today = String(clock.day); let paid = false;
    try { paid = localStorage.getItem(key) === today; if (!paid) localStorage.setItem(key, today); } catch (e) { /* private mode */ }
    if (paid) return emit('toast', { text: `做完了：獨立 ${indep}／${total}。今天的獎勵已經領過。` });
    const coin = 20 + indep * 3, frag = subsidy('portfolio', indep >= total / 2 ? 2 : 1); inv.add('coin', coin); // V2 Sprint 6: ledger subsidy rule
    emit('toast', { text: `我的作品複習完成：獨立 ${indep}／${total}。銅幣 +${coin}${frag ? `、靈感碎片 +${frag}` : ''}。` });
  });
  window.addEventListener('camp:openworks', show);
}
