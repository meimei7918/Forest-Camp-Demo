// Turns your own uploaded files (html / css / js) into review questions about YOUR code: fill in a blank in one of your lines,
// say what one of your functions does, what value one of your CSS properties has, what tag an id belongs to.
// Everything is generated in the browser from the text you stored; nothing leaves this device.
const KEY = 'forest-camp.works';
export const LIMIT = 600 * 1024;
let works = {};
try { works = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { works = {}; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(works)); return true; } catch (e) { return false; } };
export const files = () => Object.entries(works).map(([name, w]) => ({ name, size: w.text.length, at: w.at }));
export const total = () => Object.values(works).reduce((n, w) => n + w.text.length, 0);
export const get = name => works[name]?.text || '';
export function put(name, text) {
  const prev = works[name]; works[name] = { text, at: Date.now() };
  if (total() > LIMIT) { if (prev) works[name] = prev; else delete works[name]; return false; }
  return save();
}
export function remove(name) { delete works[name]; save(); }

const rnd = n => Math.floor(Math.random() * n);
const pickN = (arr, n) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };
const ext = n => (n.split('.').pop() || '').toLowerCase();
const hints = (lines, answer) => ({ H1: lines[0], H2: lines[1], H3: `答案有 ${answer.length} 個字元。`, H4: `開頭是「${answer.slice(0, 1)}」。`, H5: `答案是：${answer}` });
const base = (id, title, over) => ({ id: `my-${id}`, custom: true, title, difficulty: 1, tags: [], ...over });

// ---- JavaScript -------------------------------------------------------------------------------------------------------
const CLOZE = [
  [/(===|!==|>=|<=|==|\+\+|\+=|-=)/, '比較或運算的符號', 1],
  [/addEventListener\(\s*['"](\w+)['"]/, '事件名稱', 1],
  [/\.on\(\s*['"](\w+)['"]/, 'jQuery 事件名稱', 1],
  [/getElementById\(\s*['"]([^'"]+)['"]/, '元素的 id', 1],
  [/querySelector(?:All)?\(\s*['"]([^'"]+)['"]/, '選取元素用的選擇器', 1],
  [/\$\(\s*['"]([^'"]+)['"]\s*\)/, 'jQuery 選擇器', 1],
  [/\.(addClass|removeClass|toggleClass|text|html|val|css|append|hide|show|fadeIn|fadeOut|slideToggle|textContent|innerHTML|push|forEach|map|filter)\b/, '用到的方法或屬性', 1],
  [/\b(const|let|var)\s+\w+/, '宣告變數的關鍵字', 1],
];
function jsQuestions(name, text) {
  const out = [], lines = text.split('\n');
  const cands = [];
  lines.forEach((l, i) => {
    const t = l.trim(); if (t.length < 12 || t.length > 100 || /^(\/\/|\/\*|\*)/.test(t)) return;
    for (const [re, what] of CLOZE) { const m = t.match(re); if (m) { cands.push({ i, t, tok: m[1] || m[0], what }); break; } }
  });
  for (const c of pickN(cands, 4)) {
    const shown = c.t.replace(c.tok, '＿＿＿');
    out.push(base(`${name}-${c.i}`, `補上空白（${name}）`, { format: 'short', prompt: `這是你的 ${name} 第 ${c.i + 1} 行附近的程式，補上空白（${c.what}）：\n${shown}`, answer: c.tok.trim(), hints: hints([`想想這一行想做什麼：${shown.slice(0, 60)}`, `${c.what}，在你的 ${name}。`], c.tok.trim()), explain: `原本的寫法：${c.t}` }));
  }
  const fns = [...text.matchAll(/(?:function\s+(\w+)\s*\(([^)]*)\)|(?:const|let|var)\s+(\w+)\s*=\s*\(([^)]*)\)\s*=>)/g)];
  for (const m of pickN(fns, 2)) {
    const fn = m[1] || m[3], params = (m[2] ?? m[4] ?? '').trim(), start = text.indexOf(m[0]), src = text.slice(start, start + 600).split('\n').slice(0, 12).join('\n');
    const calls = (text.match(new RegExp(`\\b${fn}\\s*\\(`, 'g')) || []).length - 1;
    out.push(base(`${name}-fn-${fn}`, `說明你的函式 ${fn}`, { format: 'selfcheck', prompt: `用自己的話說明你寫的函式 ${fn}(${params}) 做了什麼、什麼時候被呼叫、有沒有回傳值。`, starter: '',
      checklist: [`說得出它的用途（名稱 ${fn}）`, params ? `說得出參數 ${params} 各代表什麼` : '知道它不需要參數', /\breturn\b/.test(src) ? '知道它回傳什麼（看 return）' : '知道它沒有回傳值，主要是改畫面或變數', calls > 0 ? `知道它在哪裡被呼叫（檔案裡出現 ${calls} 次）` : '想一想：它是被事件呼叫，還是被別的函式呼叫？'],
      sample: src, hints: { H1: '先看函式名稱，它通常說明了用途。', H2: params ? `參數是 ${params}：函式進來的東西。` : '這個函式不吃參數。', H3: /\breturn\b/.test(src) ? '找找 return 後面接什麼。' : '沒有 return，看它改了哪些東西。', H4: '照著函式裡的每一行，用中文翻譯一遍。', H5: `參考：\n${src}` }, explain: `出處：${name}。` }));
  }
  return out;
}
// ---- CSS -------------------------------------------------------------------------------------------------------------
function cssQuestions(name, text) {
  const rules = [...text.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}@]+)\{([^{}]+)\}/g)], items = [];
  for (const r of rules) { const sel = r[1].trim().replace(/\s+/g, ' '); for (const d of r[2].split(';')) { const [p, ...v] = d.split(':'); const val = v.join(':').trim(); if (p && val && val.length < 30 && !/var\(|url\(/.test(val)) items.push({ sel, prop: p.trim(), val }); } }
  return pickN(items, 3).map((x, i) => base(`${name}-css-${i}-${x.sel}-${x.prop}`.replace(/\W+/g, '_'), `你的樣式（${name}）`, { format: 'short', prompt: `在你的 ${name} 裡，「${x.sel}」的 ${x.prop} 設成什麼值？`, answer: x.val, hints: hints([`找「${x.sel}」這一段規則。`, `要填的是 ${x.prop} 的值。`], x.val), explain: `${x.sel} { ${x.prop}: ${x.val}; }` }));
}
// ---- HTML ------------------------------------------------------------------------------------------------------------
function htmlQuestions(name, text) {
  const els = [...text.matchAll(/<(\w+)\b[^>]*\bid=["']([^"']+)["']/g)].filter(m => !/^(html|head|body|script|style)$/i.test(m[1]));
  const out = pickN(els, 3).map(m => base(`${name}-id-${m[2]}`.replace(/\W+/g, '_'), `你的頁面（${name}）`, { format: 'short', prompt: `在你的 ${name} 裡，id 為「${m[2]}」的元素是什麼標籤？（只寫標籤名，例如 div）`, answer: m[1].toLowerCase(), hints: hints([`找 id="${m[2]}"。`, '它通常是 div、button、p、ul 之類的標籤。'], m[1].toLowerCase()), explain: `<${m[1]} id="${m[2]}">` }));
  const scripts = [...text.matchAll(/<script[^>]*\bsrc=["']([^"']+)["']/g)];
  if (scripts.length) { const s = scripts[rnd(scripts.length)][1]; out.push(base(`${name}-script`.replace(/\W+/g, '_'), `你的頁面（${name}）`, { format: 'short', prompt: `你的 ${name} 用 script 標籤的哪個屬性引入「${s}」？（只寫屬性名）`, answer: 'src', hints: hints(['引入外部檔案要告訴瀏覽器檔案在哪。', '屬性名縮寫自 source。'], 'src'), explain: `<script src="${s}">` })); }
  return out;
}

// n questions mixed from every stored file
export function generate(n = 10) {
  const pool = [];
  for (const [name, w] of Object.entries(works)) {
    const e = ext(name);
    try { pool.push(...(e === 'js' ? jsQuestions(name, w.text) : e === 'css' ? cssQuestions(name, w.text) : /^(html?|php)$/.test(e) ? htmlQuestions(name, w.text) : [])); } catch (err) { /* skip a file that does not parse */ }
  }
  const sorted = pickN(pool, pool.length), picked = [];
  for (const q of sorted) { if (picked.length < n) picked.push(q); }
  return picked.sort((a, b) => (a.format === 'selfcheck') - (b.format === 'selfcheck'));
}
