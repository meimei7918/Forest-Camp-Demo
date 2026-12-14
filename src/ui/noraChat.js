// FC-FINAL-008: 向諾拉請教 — free-text questions to Nora, inside her existing window (ui/people.js → tab 'chat').
// The UI only shows text. It collects a fresh, read-only context on every message (core/noraContext.js), asks the current
// provider (core/noraProvider.js; the offline mock by default), validates the answer and renders it as plain text.
// Nothing here gives items, changes affinity, settings, decisions or saves; the conversation is kept for this session only.
import { clock, hhmm } from '../core/clock.js';
import { weather, WEATHER_LABEL } from '../core/weather.js';
import { season } from '../core/calendar.js';
import { need as regionNeed, met as regionMet } from '../core/regions.js';
import * as sv from '../core/survey.js';
import * as pj from '../core/projects.js';
import { level as buildLevel } from './build.js';
import { geoContext } from './wellsite.js';
import { surveyNow, needText, soonest } from './surveynav.js';
import { buildNoraContext } from '../core/noraContext.js';
import { createMockProvider, validateResponse, LIMITS } from '../core/noraProvider.js';

let provider = createMockProvider();
export const setProvider = p => { if (p && typeof p.respond === 'function') provider = p; }; // the swap point for a real model later
export const getProviderInfo = () => ({ ...(provider.info || { id: 'unknown', label: '未知的回答來源', offline: false }) });
const timeoutMs = () => Math.min(52000, (Number(provider.info?.timeoutMs) || 7000) + 1000); // a little above the provider's own limit

// world facts that exist in the game, copied as plain values (regionMet() is a pure check; allowed() would write the save)
function collectWorld() {
  const sc = window.game?.scene.getScene('camp');
  const reg = sc?.hero ? sc.regionAtXY(sc.hero.x, sc.hero.y) : null;
  // FC-FINAL-011: "open" now means a walking route exists through regions you may enter (ui/surveynav.js), not just the region rule
  let rep = null; try { rep = surveyNow(); } catch (e) { rep = null; }
  const openUnsurveyed = rep ? rep.list.filter(c => c.status === 'open').map(c => c.name) : [0, 1, 2, 3, 5, 6, 7, 8].filter(r => (!regionNeed(r) || regionMet(r)) && !sv.has(r)).map(r => sv.NAMES[r]);
  const nextSurvey = rep?.next ? { name: rep.next.name, dir: rep.next.dir, straight: rep.next.straight, walk: rep.next.walk } : null;
  const soon = rep ? soonest(rep.list) : null; // the closest-to-opening point goes first, so Nora names it
  const surveyPoints = (rep?.list || []).map(c => ({ name: c.name, status: c.status, need: needText(c), soon: c === soon }));
  return {
    day: clock.day, time: hhmm(), weather: WEATHER_LABEL[weather.local?.kind] || WEATHER_LABEL[weather.type] || null, /* REV3: what the player sees where they stand (陰 / 雪 included) */ season: season()?.name || null,
    region: reg === null ? null : ['花野', '岩地礦場', '雪山', '暗影森林', '營地', '東谷湖', '沼澤', '南野', '果樹林', '星砂島'][reg] ?? null,
    surveyed: Object.keys(sv.NAMES).filter(r => sv.has(+r)).map(r => sv.NAMES[r]), surveyedCount: sv.count(), openUnsurveyed, nextSurvey, surveyPoints,
    camp: { wellBuilt: pj.has('well'), projectsBuilt: Object.keys(pj.PROJECTS).filter(pj.has).map(k => pj.PROJECTS[k].name),
      buildings: Object.fromEntries(['home', 'workshop', 'guild', 'farm', 'institute', 'orchard'].map(k => [k, buildLevel(k)])) },
  };
}
export const noraContext = () => buildNoraContext(geoContext(), collectWorld());

// ---- session conversation ------------------------------------------------------------------------------------------------
const H = []; // { role: 'player' | 'nora' | 'note', text, category }
let topic = null; // DEMO 2026-12-14: which question the conversation in H is about
const push = e => { H.push(e); if (H.length > LIMITS.history) H.splice(0, H.length - LIMITS.history); };
let token = 0, pending = false;

const SUGGEST = ctx => (ctx.geo.analysed
  ? ['現在有多少格適合建水井？', 'A 跟 B 有什麼不同？', '如果縮短最大步行距離會怎樣？', '下一步應該做什麼？']
  : ['什麼是環域分析？', '我要怎麼使用地圖桌？', '這裡有地下水資料嗎？', '下一步應該做什麼？']);

export const chatHtml = (backLabel = '回到諾拉的「對話」') => `<div class="nchat">
  <p class="sub nprov"></p>
  <div class="nlog" role="log" aria-live="polite"></div>
  <div class="nsug"></div>
  <div class="nin"><input class="nq" type="text" autocomplete="off" placeholder="用自己的話問諾拉…（Enter 送出）" aria-label="問諾拉的問題"><button class="nsend">送出</button></div>
  <p class="sub ncount"></p>
  <div class="row"><button class="nback">${backLabel}</button></div>
  <style>.nchat .nlog{max-height:min(42vh,340px);overflow-y:auto;display:flex;flex-direction:column;gap:6px;margin:6px 0;padding:4px}
  .nchat .msg{border-radius:8px;padding:6px 10px;white-space:pre-wrap;word-break:break-word;font-size:14px;line-height:1.55}
  .nchat .msg.player{align-self:flex-end;background:#33402f;max-width:85%}.nchat .msg.nora{align-self:flex-start;background:#243024;max-width:95%}
  .nchat .msg.note{align-self:center;opacity:.7;font-size:12px}.nchat .msg.error{background:#3a2626}.nchat .msg b{display:block;font-size:12px;opacity:.75}.nchat .nsrc{font-size:11px;margin-top:4px;opacity:.85}.nchat .nsrc.ai{color:#9fd8ff}.nchat .nsrc.builtin{color:#d9c27a}.nchat .nsrc.offline,.nchat .nsrc.fallback{color:#f2b38a}
  .nchat .nin{display:flex;gap:6px}.nchat .nq{flex:1;font:inherit;color:inherit;background:#121712;border:1px solid #ffffff2a;border-radius:6px;padding:6px 8px}
  .nchat .nsug{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0}.nchat .nsug button{font-size:13px;padding:2px 8px;opacity:.9}.nchat .ncount.over{color:#f29a8a}.nchat .ncite{font-size:12px;opacity:.85;margin-top:4px}.nchat .ncite a{color:#9fd3a8}</style></div>`;

// DEMO 2026-12-14: one honest tag under every Nora bubble
const SOURCE_TAG = e => ({ ai: `✦ Gemini 生成（${e.model || 'AI'}，路線 ${e.route || '?'}）`, builtin: `題目內建提示（不是 AI）${e.note ? `・${e.note}` : ''}`, offline: '離線規則引擎（不是 AI）', fallback: 'AI 失敗，改用離線備援（不是 AI）', mock: '測試用假模型（不是 AI，只測試流程）' })[e.source] || '來源不明（不是 AI）';
let abortCur = null; // V2: closing the window cancels the request instead of just ignoring the answer
export const cancelPending = () => { token++; abortCur?.abort(); abortCur = null; };
// activity: { id, title, hintLevel(), lastResult() } when the chat is about the player's current formal activity
// onAssist(): called once a real hint about that activity has been shown (the activity then counts as guided)
// practice: { title, reply(text), onReply() } — a bank practice question. With the real model server connected the question goes to
// the model with the question title attached; otherwise (offline / mock / failure) Nora answers from that question's own hints
// (local, not AI). onReply() runs once a reply about this question is shown: the question then counts as guided (+1).
export function wireChat(root, { back, activity = null, onAssist = null, practice = null } = {}) {
  const my = ++token; pending = false; // a new window: answers that belong to an older one are dropped
  // DEMO 2026-12-14: the conversation belongs to one question; opening Nora on another question starts a fresh one
  const key = activity ? `a:${activity.id}` : practice ? `p:${practice.id || practice.title}` : 'general';
  if (key !== topic) { H.length = 0; topic = key; }
  const $ = s => root.querySelector(s), log = $('.nlog'), q = $('.nq'), send = $('.nsend'), count = $('.ncount');
  if (!log || !q) return;
  const pi = getProviderInfo();
  const realLLM = !!(pi.server && !pi.mock && pi.model); // a real language model behind the local server (not the mock)
  $('.nprov').textContent = realLLM ? `已連上 AI 伺服器（模型 ${pi.model}）。每一則回答下面都會標出真正的來源：Gemini 生成、題目內建提示、離線規則引擎，或 AI 失敗後的備援。` + (activity ? `　正在問：「${activity.title}」。` : practice ? `　正在問：「${practice.title}」。` : '') : practice ? (realLLM ? `回答來源：${pi.label}（模型 ${pi.model}）；伺服器失敗時改用題目內建提示。` : '目前沒有連上 AI 伺服器：諾拉用這題內建的提示回答（不是 AI、不連網），不會直接給答案。') + '問過以後，這題記為「提示協助」。' : `回答來源：${pi.label}。諾拉只給建議，不會改動你的遊戲、物品或存檔；這段對話只留在這次遊戲中。`
    + (activity ? `　正在問：「${activity.title}」——諾拉對這題的引導會記為「提示協助」（第一次完成 +1 碎片，不是 +2）。一般聊天不算。` : '');
  const live = () => my === token && log.isConnected && !root.hidden;
  const bubble = e => {
    const d = document.createElement('div'); d.className = `msg ${e.role}${e.category === 'error' ? ' error' : ''}`;
    if (e.role !== 'note') { const b = document.createElement('b'); b.textContent = e.role === 'player' ? '你' : '諾拉'; d.appendChild(b); }
    d.appendChild(document.createTextNode(e.text));
    if (e.citations?.length) { // server-resolved course pages; plain text + safe links only
      const c = document.createElement('div'); c.className = 'ncite'; c.appendChild(document.createTextNode('來源：'));
      e.citations.forEach((x, i) => { const a = document.createElement('a'); a.href = x.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = `${x.week ? `W${String(x.week).padStart(2, '0')} ` : ''}${x.title}`; if (i) c.appendChild(document.createTextNode('、')); c.appendChild(a); });
      d.appendChild(c);
    }
    if (e.role === 'nora' && e.source) { const t = document.createElement('div'); t.className = `nsrc ${e.source}`; t.textContent = SOURCE_TAG(e); d.appendChild(t); } // DEMO 2026-12-14: honest source
    return d;
  };
  const render = () => {
    log.replaceChildren(...(H.length ? H : [{ role: 'note', text: '想知道什麼就直接問，用自己的話就行。例如地圖分析的結果、A／B／C 的差別、GIS 的觀念。' }]).map(bubble));
    if (pending) log.appendChild(bubble({ role: 'note', text: '諾拉正在看地圖……' }));
    log.scrollTop = log.scrollHeight;
    send.disabled = pending; q.disabled = false;
  };
  const counter = () => { const k = q.value.trim().length; count.textContent = `${k}／${LIMITS.input} 字`; count.classList.toggle('over', k > LIMITS.input); };
  const sug = () => {
    let ctx; try { ctx = noraContext(); } catch (e) { ctx = buildNoraContext({}, {}); }
    const list = practice ? ['給我一個小提示', '這題在考什麼觀念？', '還有別的提示嗎？'] : activity ? ['我該從哪裡開始看？', '這題跟哪個課程概念有關？', '我上一次的想法哪裡可能錯了？', '有沒有類似的小例子？'] : SUGGEST(ctx);
    $('.nsug').replaceChildren(...list.map(t => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = () => ask(t); return b; }));
  };

  async function ask(raw) {
    const text = String(raw ?? '').trim();
    if (pending) return;
    if (!text) { push({ role: 'note', text: '先打幾個字再送出。' }); return render(); }
    if (text.length > LIMITS.input) { push({ role: 'note', text: `太長了（${text.length} 字），一次最多 ${LIMITS.input} 字。分成幾個小問題問我吧。` }); return render(); }
    push({ role: 'player', text }); q.value = ''; counter();
    const ticket = token; pending = true; render();
    let ctx; try { ctx = noraContext(); } catch (e) { ctx = buildNoraContext({}, {}); } // refreshed for every message
    if (activity) { const mis = activity.misconception?.(); ctx = { ...ctx, activity: { id: activity.id, hintLevel: Math.max(0, Math.min(5, activity.hintLevel?.() | 0)), lastResult: activity.lastResult?.() === 'wrong' ? 'wrong' : 'none', ...(mis ? { misconception: mis, misStep: Math.max(0, Math.min(5, activity.misStep?.() | 0)) } : {}) } }; }
    if (practice && realLLM && practice.id) ctx = { ...ctx, practice: { id: practice.id, hintLevel: Math.max(0, Math.min(5, practice.hintLevel?.() | 0)), lastResult: practice.lastResult?.() === 'wrong' ? 'wrong' : 'none', wrong: (practice.wrong?.() || []).filter(Number.isInteger).slice(0, 8) } }; // DEMO 2026-12-14
    const ctl = typeof AbortController === 'function' ? new AbortController() : null; abortCur = ctl;
    const history = H.filter(e => e.role !== 'note').slice(-LIMITS.sendHistory - 1, -1).map(({ role, text: t }) => ({ role, text: t }));
    let reply;
    try {
      const r = practice && !realLLM ? { text: practice.reply(text), category: 'guidance', source: 'builtin' } : activity?.reply && !realLLM ? { text: activity.reply(text), category: 'guidance', source: 'builtin' } : await Promise.race([Promise.resolve().then(() => provider.respond({ message: practice && !practice.id ? `【練習題：${practice.title}】${text}`.slice(0, LIMITS.input) : text, context: ctx, history, signal: ctl?.signal })), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), timeoutMs()))]);
      reply = validateResponse(r);
      // DEMO 2026-12-14: inside a question, an answer that is NOT from the model (offline engine, limit, failure) is replaced by
      // that question's own built-in hint and labelled as such — never the generic offline topic list under an AI label.
      if ((practice || activity?.reply) && reply.source !== 'ai' && reply.source !== 'builtin') {
        const why = reply.source === 'fallback' ? 'AI 這次沒有回答成功' : '這一則沒有送到 AI';
        reply = { text: practice ? practice.reply(text) : activity.reply(text), category: 'guidance', source: 'builtin', note: why };
      }
    } catch (e) {
      reply = practice ? { text: practice.reply(text), category: 'guidance', source: 'builtin', note: '回答的程式出了問題' } : { text: '諾拉一時答不上來（回答的程式出了問題）。你的遊戲沒有任何改變；可以再問一次，或換個問法。', category: 'error' };
    }
    if (ticket !== token) return; // this window was closed or replaced: the answer is not shown anywhere
    pending = false;
    if (!live()) { push({ role: 'note', text: '（你離開的時候，這個問題還沒回答完。）' }); return; }
    push({ role: 'nora', text: reply.text, category: reply.category, citations: reply.citations, source: reply.source || 'offline', model: reply.model, route: reply.route, note: reply.note }); render(); sug();
    if (activity && reply.assisted && reply.source === 'ai') onAssist?.();
    if (practice && (reply.source === 'ai' || reply.source === 'builtin')) practice.onReply?.(); // only a delivered, activity-specific hint counts; failures and fallbacks never do
  }

  // typing must not walk the hero or trigger game keys: keep keys in the box (Esc still closes the window)
  const keep = e => { if (e.key !== 'Escape') e.stopPropagation(); };
  q.addEventListener('keydown', e => {
    keep(e);
    if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); ask(q.value); }
  });
  q.addEventListener('keyup', keep); q.addEventListener('keypress', keep);
  q.addEventListener('input', counter);
  send.onclick = () => ask(q.value);
  $('.nback').onclick = () => { cancelPending(); back?.(); };
  render(); counter(); sug(); q.focus();
}
// when the window closes, a pending answer must not land in it
window.addEventListener('keydown', e => { if (e.key === 'Escape') setTimeout(() => { const r = document.getElementById('people'); if (r?.hidden) cancelPending(); }, 0); });
export const _session = () => ({ history: H.map(e => ({ ...e })), pending, token }); // read-only view for tests
