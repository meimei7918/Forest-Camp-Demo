// The two doors that open with a challenge: the bridge over the river and the rockfall in the north pass.
import { on, emit } from '../core/events.js';
import * as inv from '../core/inventory.js';
import { open as openGate, isOpen } from '../core/world.js';
import { BRIDGE, PASS, PACK, doneIn } from '../core/story.js';
import { esc, modal } from './common.js';

const row = (ok, text) => `<li class="${ok ? 'ok' : 'no'}">${ok ? '✔' : '✘'} ${esc(text)}</li>`;

export function initGates(root) {
  const m = modal(root);
  on('interact', ({ id }) => {
    if (id === 'bridge') bridge(); else if (id === 'rockfall') pass();
  });

  function bridge() {
    if (isOpen('bridge')) return emit('toast', { text: '橋已經蓋好了。' });
    const w = inv.count('wood'), s = inv.count('stone'), q = doneIn(PACK.webpage);
    const ok = w >= BRIDGE.wood && s >= BRIDGE.stone && q >= BRIDGE.q;
    m.open(`<div class="card"><h2>木橋工地</h2><p class="sub">河的對岸有工坊、東谷湖與果樹林。蓋橋像寫網頁：先有結構（HTML），再把它整理好看（CSS）。</p>
      <ul class="req">${row(w >= BRIDGE.wood, `木材 ${w}／${BRIDGE.wood}（用斧頭砍樹）`)}${row(s >= BRIDGE.stone, `石頭 ${s}／${BRIDGE.stone}（撿或用鎬子敲）`)}${row(q >= BRIDGE.q, `完成 HTML／CSS 題目 ${q}／${BRIDGE.q} 題（工作台。獨立、提示都算）`)}</ul>
      <p class="sub">沒有時間限制，也沒有任何東西會被扣掉。材料只在動工時用掉。</p>
      <div class="row"><button class="go" ${ok ? '' : 'disabled'}>動工</button><button class="close">關閉（Esc）</button></div></div>`);
    root.querySelector('.close').onclick = m.close;
    root.querySelector('.go').onclick = () => {
      inv.remove({ wood: BRIDGE.wood, stone: BRIDGE.stone }); m.close(); openGate('bridge');
      emit('toast', { text: '木橋蓋好了！東岸的工坊、東谷湖和果樹林開放。' });
    };
  }

  function pass() {
    if (isOpen('pass')) return emit('toast', { text: '北邊的橋已經清開了。' });
    const pick = !!inv.ownedTools().pick, s = inv.count('stone'), q = doneIn(PACK.js);
    const ok = pick && s >= PASS.stone && q >= PASS.q;
    m.open(`<div class="card"><h2>落石堵住的橋</h2><p class="sub">橋的另一頭是雪山與冰洞。落石很多，要一顆一顆敲開、排好。先做地籍調查般的準備：弄清楚要搬多少、放哪裡，就像先把資料整理成陣列。</p>
      <ul class="req">${row(pick, '帶著鎬子（工作台製作）')}${row(s >= PASS.stone, `石頭 ${s}／${PASS.stone}（用來墊路基）`)}${row(q >= PASS.q, `完成 JavaScript 題目 ${q}／${PASS.q} 題`)}</ul>
      <div class="row"><button class="go" ${ok ? '' : 'disabled'}>開始清理</button><button class="close">關閉（Esc）</button></div></div>`);
    root.querySelector('.close').onclick = m.close;
    root.querySelector('.go').onclick = () => { inv.remove({ stone: PASS.stone }); m.close(); openGate('pass'); emit('toast', { text: '落石清開了！北邊的橋通了，雪山開放。' }); };
  }
}
