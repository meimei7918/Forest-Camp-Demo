// Weekly reminders and report records. Everything stays in this browser (localStorage); nothing is uploaded.
// Missing a slot costs nothing: a late report is just filed late.
const KEY = 'forest-camp.reports', SKEY = 'forest-camp.sched';
const pad = n => String(n).padStart(2, '0');

// Report items are defined by the player (ui/reportsetup.js). Nothing is defined until they choose to: no reminders, no rewards.
// dow: 1 = Monday … 7 = Sunday. h/m are the default time and can be changed in the panel.
// Kinds: handout (just tick "uploaded"), ai (a homework-style report, modelled on the AI-use report), thesis (a progress-style report).
export const TEMPLATES = {
  ai: { label: '作業型回報（參考：生成式 AI 使用回報）', f: [['tool', '用了哪些 AI 工具？', 'text'], ['use', '用在哪些事情上？（概念、除錯、改寫、翻譯…）', 'area'], ['check', '我怎麼檢查、修改它給的內容？', 'area'], ['learn', '這週學到什麼／還不懂什麼？', 'area']] },
  thesis: { label: '進度型回報（參考：碩論進度與成果回報）', f: [['done', '這段時間完成的進度', 'area'], ['result', '成果（圖表、數據、章節、程式…）', 'area'], ['issue', '遇到的問題或需要的協助', 'area'], ['next', '下一步與下次回報前要完成的事', 'area']] },
  handout: { label: '上傳型（只要標記「我已上傳」）', f: [] },
};
// the examples shown the first time (a reader's own set of weekly items)
export const EXAMPLES = [
  { id: 'handout', name: '上傳本週講義', dow: 4, h: 17, m: 0, kind: 'handout', note: '把這週的講義（和題庫）交給 Claude，才會有新的一週。' },
  { id: 'ai', name: '生成式 AI 使用回報', dow: 1, h: 23, m: 0, kind: 'ai', note: '單純回報這週怎麼用 AI。' },
  { id: 'thesisA', name: '碩論進度與成果回報（週二）', dow: 2, h: 15, m: 0, kind: 'thesis', note: '進度、成果、問題、下一步。' },
  { id: 'thesisB', name: '碩論進度與成果回報（週五）', dow: 5, h: 15, m: 0, kind: 'thesis', note: '進度、成果、問題、下一步。' },
];
const DEFKEY = 'forest-camp.slotdefs';
let defs = { setup: false, slots: [] };
try { defs = { ...defs, ...JSON.parse(localStorage.getItem(DEFKEY) || '{}') }; } catch (e) { /* first run */ }
export const isSetup = () => defs.setup;
export const slots = () => defs.slots;
export const handoutSlot = () => defs.slots.find(s => s.kind === 'handout') || null;
export function saveDefs(list) { defs = { setup: true, slots: list }; try { localStorage.setItem(DEFKEY, JSON.stringify(defs)); } catch (e) { /* private mode */ } window.dispatchEvent(new CustomEvent('camp:slotdefs')); }
export const fieldsOf = s => s.fields?.length ? s.fields : TEMPLATES[s.kind].f;
export const DOW = ['', '週一', '週二', '週三', '週四', '週五', '週六', '週日'];

let reports = {}, times = {};
try { reports = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { reports = {}; }
try { times = JSON.parse(localStorage.getItem(SKEY) || '{}'); } catch (e) { times = {}; }
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };

export const slotTime = s => ({ h: times[s.id]?.h ?? s.h, m: times[s.id]?.m ?? s.m });
export const setTime = (id, h, m) => { times[id] = { h, m }; put(SKEY, times); };
export const hhmm = s => { const t = slotTime(s); return `${pad(t.h)}:${pad(t.m)}`; };

// ISO week, Monday first
export function weekKey(d = new Date()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7) + 3);
  const y = t.getUTCFullYear(), f = new Date(Date.UTC(y, 0, 4));
  return `${y}-W${pad(1 + Math.round(((t - f) / 864e5 - 3 + ((f.getUTCDay() + 6) % 7)) / 7))}`;
}
const mondayOf = d => { const m = new Date(d.getFullYear(), d.getMonth(), d.getDate()); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return m; };
export function dueOf(slot, now = new Date()) {
  const t = slotTime(slot), m = mondayOf(now);
  m.setDate(m.getDate() + slot.dow - 1); m.setHours(t.h, t.m, 0, 0);
  return m;
}
export const filedKey = (slot, now = new Date()) => `${slot.id}:${weekKey(now)}`;
export const filed = (slot, now = new Date()) => reports[filedKey(slot, now)] || null;
// 'done' (filed this week) / 'due' (time came within the last 2 days, not filed) / 'late' (older than that) / 'soon'
export const status = (slot, now = new Date()) => (filed(slot, now) ? 'done' : now < dueOf(slot, now) ? 'soon' : now - dueOf(slot, now) <= 48 * 3600e3 ? 'due' : 'late');
export function file(slot, text, now = new Date()) { reports[filedKey(slot, now)] = { at: now.toISOString(), text }; put(KEY, reports); }
export const history = () => Object.entries(reports).sort((a, b) => (a[1].at < b[1].at ? 1 : -1));

// next time the slot rings (this week's if it is still ahead, otherwise next week's)
export function nextDue(slot, now = new Date()) {
  const d = dueOf(slot, now); if (d > now && !filed(slot, now)) return d;
  const n = new Date(d); n.setDate(n.getDate() + 7); return n;
}

// drafts survive closing the page on a phone
const DKEY = 'forest-camp.drafts';
export const draft = id => { try { return JSON.parse(localStorage.getItem(DKEY) || '{}')[id] || {}; } catch (e) { return {}; } };
export const setDraft = (id, v) => { try { const d = JSON.parse(localStorage.getItem(DKEY) || '{}'); d[id] = v; localStorage.setItem(DKEY, JSON.stringify(d)); } catch (e) { /* private mode */ } };

// a calendar file with weekly repeating events and a 10-minute alarm; times are "floating" so they follow the phone's time zone
export function icsText() {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const fmt = d => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
  const by = ['', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
  const ev = slots().map(s => {
    const start = nextDue(s), end = new Date(start.getTime() + 15 * 60000);
    return ['BEGIN:VEVENT', `UID:forest-camp-${s.id}@local`, `DTSTAMP:${stamp}`, `DTSTART:${fmt(start)}`, `DTEND:${fmt(end)}`, `RRULE:FREQ=WEEKLY;BYDAY=${by[s.dow]}`,
      `SUMMARY:${s.name}`, `DESCRIPTION:${s.note}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${s.name}`, 'TRIGGER:-PT10M', 'END:VALARM', 'END:VEVENT'].join('\r\n');
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Forest Camp//ZH', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].join('\r\n');
}

// whole-game backup: every forest-camp.* key in localStorage
export function backupText() {
  const o = {};
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('forest-camp.')) o[k] = localStorage.getItem(k); } } catch (e) { /* private mode */ }
  return JSON.stringify({ app: 'forest-camp', at: new Date().toISOString(), data: o });
}

// ---- import (FC-V0-C-SEC-001) ---------------------------------------------------------------------------------------
// A save file is untrusted input: it may come from someone else. The "forest-camp." prefix proves nothing, so only keys
// the game itself writes are accepted (list taken from every localStorage.setItem in src/ as of Round 34; none are built
// dynamically). Code from the World Editor is never put where it could run: it goes to a pending list for the player to
// read. Pictures are checked field by field. Nothing already stored (code, pending items, valid pictures) is overwritten
// or dropped silently. The whole import is written as one step and rolled back if any write fails.
export const CODE_KEY = 'forest-camp.worldcode', ASSET_KEY = 'forest-camp.assets';
export const PENDING_CODE_KEY = 'forest-camp.pending.worldcode', PENDING_ASSET_KEY = 'forest-camp.pending.assets';
export const ASSET_LIMIT = { count: 12, px: 96, dataChars: 65536 };
const LIMIT = { text: 5 * 1024 * 1024, keys: 200, value: 2 * 1024 * 1024, code: 64 * 1024, pendingCode: 20, pendingAssets: 24, importAssets: 50 };
// value shapes: 'obj' = JSON object or array, 'num' = JSON number, 'day' = YYYY-MM-DD text; special keys are handled below
const SHAPE = Object.create(null); // no prototype: "constructor", "toString", "__proto__" must not look like known keys
for (const k of ['ach', 'weeks', 'clock', 'fishday', 'fishdex', 'hearts', 'npc', 'inventory', 'tools', 'kills', 'works', 'opts', 'orchard', 'progress',
  'projects', 'regions', 'remodel', 'reports', 'sched', 'slotdefs', 'drafts', 'fest', 'gains', 'settle', 'stats', 'stones', 'storage', 'story', 'survey',
  'world', 'wrong', 'learn.v2', 'qset', 'build', 'lessons', 'cleared', 'save', 'lanterns', 'chests', 'island', 'torches',
  'resources']) SHAPE[`forest-camp.${k}`] = 'obj'; // FC-FINAL-006: resources = felled trees / broken rocks / taken piles (CampScene)
SHAPE['forest-camp.sites'] = 'obj'; // V2 Sprint 3: regional development sites (core/sites.js)
SHAPE['forest-camp.assist'] = 'obj'; // V2 Sprint 3: persistent Nora-assistance marks (learn/assist.js)
SHAPE['forest-camp.discover'] = 'obj'; // FC-FINAL-014: the FC-013 discovery log (world/discover.js) was exported but dropped on import
// FC-FINAL-017: lake (FC-016 lake quest, core/lake.js) and lore (carvings, core/lore.js) were exported but dropped on import;
// mobs = monsters beaten today (world/monsters.js); study = the FC-017 learning-activity records (learn/activities.js).
// tests/fc017.test.mjs checks that every forest-camp.* key written in src/ is listed here.
for (const k of ['lake', 'lore', 'mobs', 'study']) SHAPE[`forest-camp.${k}`] = 'obj';
SHAPE['forest-camp.equip'] = 'obj'; // V2 Sprint 8B: player equipment (core/equip.js)
for (const k of ['bag', 'tutorial', 'readingday', 'mineday', 'workday']) SHAPE[`forest-camp.${k}`] = 'num';
SHAPE['forest-camp.weeknudge'] = 'day';
SHAPE['forest-camp.ledger'] = 'obj';
SHAPE['forest-camp.roads'] = 'obj'; // V2 Sprint 7: player-laid secondary roads (core/roads.js)
SHAPE['forest-camp.escrow'] = 'obj'; // V2 Sprint 6: construction escrow (core/escrow.js) // V2 Sprint 6: shared learning-reward ledger (learn/ledger.js)
SHAPE['forest-camp.lightfog'] = 'num'; // V2 Sprint 5: the shadow-forest lighter-fog display setting (core/siteprod5.js), 0/1
for (const k of [CODE_KEY, ASSET_KEY, PENDING_CODE_KEY, PENDING_ASSET_KEY]) SHAPE[k] = 'special';
export const KNOWN_KEYS = Object.freeze(Object.keys(SHAPE));

const isObj = v => v !== null && typeof v === 'object';
const parse = s => { try { return { ok: true, v: JSON.parse(s) }; } catch (e) { return { ok: false }; } };
const shapeOk = (shape, s) => {
  if (shape === 'day') return /^\d{4}-\d{2}-\d{2}$/.test(s);
  const p = parse(s); if (!p.ok) return false;
  return shape === 'num' ? typeof p.v === 'number' && Number.isFinite(p.v) : isObj(p.v);
};

// A picture as made by the World Editor upload (canvas -> PNG data URL, at most 96 px a side). This checks the fields,
// the data size, the PNG signature and the IHDR header (size must match w/h). It does NOT decode the whole image: the
// browser decodes it later, and the value is only ever used as an <img>.src / texture, never pasted into HTML.
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
export function validAsset(a) {
  if (!isObj(a) || Array.isArray(a)) return false;
  if (typeof a.name !== 'string' || !/^\w{1,16}$/.test(a.name)) return false;
  for (const d of [a.w, a.h]) if (!Number.isInteger(d) || d < 1 || d > ASSET_LIMIT.px) return false;
  const pre = 'data:image/png;base64,';
  if (typeof a.data !== 'string' || a.data.length > ASSET_LIMIT.dataChars || !a.data.startsWith(pre)) return false;
  const b64 = a.data.slice(pre.length);
  if (b64.length < 44 || b64.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return false;
  let head;
  try { head = atob(b64.slice(0, 32)); } catch (e) { return false; }
  const byte = i => head.charCodeAt(i), u32 = i => ((byte(i) << 24) | (byte(i + 1) << 16) | (byte(i + 2) << 8) | byte(i + 3)) >>> 0;
  if (PNG_SIG.some((b, i) => byte(i) !== b)) return false;
  if (u32(8) !== 13 || head.slice(12, 16) !== 'IHDR') return false;
  return u32(16) === a.w && u32(20) === a.h;
}
const pickAsset = a => ({ name: a.name, data: a.data, w: a.w, h: a.h });
const validPendingCode = e => isObj(e) && typeof e.code === 'string' && e.code.length > 0 && e.code.length <= LIMIT.code;

// details of the last import, for the World Editor notice and for tests
export let lastRestore = null;

export function restoreText(txt) {
  if (typeof txt !== 'string' || txt.length > LIMIT.text) throw new Error('存檔太大或不是文字');
  const j = JSON.parse(txt);
  if (!isObj(j) || j.app !== 'forest-camp' || !isObj(j.data) || Array.isArray(j.data)) throw new Error('不是森林營地的存檔');
  const entries = Object.entries(j.data);
  if (entries.length > LIMIT.keys) throw new Error('存檔項目太多');

  const get = k => localStorage.getItem(k);
  const arr = (k) => { const p = parse(get(k) || '[]'); return Array.isArray(p.v) ? p.v : null; };
  const localCode = (() => { const p = parse(get(CODE_KEY) || 'null'); return typeof p.v === 'string' ? p.v : ''; })();
  const pendingCode = arr(PENDING_CODE_KEY), pendingAssets = arr(PENDING_ASSET_KEY), assets = arr(ASSET_KEY);
  if (!pendingCode || !pendingAssets || !assets) throw new Error('這台裝置上的自訂世界資料格式不正確，為了不覆蓋它，已停止匯入。');
  const nCode = pendingCode.length, nPend = pendingAssets.length, nAssets = assets.length;
  const at = new Date().toISOString();
  const report = { written: [], skipped: [], quarantinedCode: 0, quarantinedAssets: 0, rejectedAssets: 0 };
  const errors = [], writes = new Map();

  const addCode = code => {
    if (code === localCode || pendingCode.some(e => e && e.code === code)) return;
    if (pendingCode.length >= LIMIT.pendingCode) { errors.push('待審程式碼已滿，請先到「用程式改造世界」處理'); return; }
    pendingCode.push({ at, from: 'import', code }); report.quarantinedCode++;
  };
  const addPendingAsset = a => {
    if (pendingAssets.some(p => p && p.name === a.name && p.data === a.data)) return;
    if (pendingAssets.length >= LIMIT.pendingAssets) { errors.push('待審圖片已滿'); return; }
    pendingAssets.push({ ...pickAsset(a), at }); report.quarantinedAssets++;
  };

  for (const [k, v] of entries) {
    const shape = SHAPE[k];
    if (!shape) { report.skipped.push(k); continue; }
    if (typeof v !== 'string' || v.length > LIMIT.value) { errors.push(`${k} 型別或大小不正確`); continue; }
    if (shape !== 'special') { if (shapeOk(shape, v)) writes.set(k, v); else errors.push(`${k} 格式不正確`); continue; }
    const p = parse(v);
    if (!p.ok) { errors.push(`${k} 格式不正確`); continue; }
    if (k === CODE_KEY) {
      if (p.v === null || p.v === '') continue;
      if (typeof p.v !== 'string' || p.v.length > LIMIT.code) { errors.push(`${k} 型別或大小不正確`); continue; }
      addCode(p.v);
    } else if (k === PENDING_CODE_KEY) {
      if (!Array.isArray(p.v) || p.v.length > LIMIT.pendingCode) { errors.push(`${k} 格式不正確`); continue; }
      for (const e of p.v) if (validPendingCode(e)) addCode(e.code); else errors.push(`${k} 內容不正確`);
    } else {
      if (!Array.isArray(p.v) || p.v.length > LIMIT.importAssets) { errors.push(`${k} 格式不正確`); continue; }
      for (const a of p.v) {
        if (!validAsset(a)) { report.rejectedAssets++; continue; }
        const same = assets.find(x => x && x.name === a.name);
        if (k === ASSET_KEY && !same && assets.filter(validAsset).length < ASSET_LIMIT.count) { assets.push(pickAsset(a)); continue; }
        if (same && same.data === a.data) continue;
        addPendingAsset(a); // a different picture with the same name, no room, or already pending: keep it aside, never overwrite
      }
    }
  }
  if (errors.length) throw new Error(`存檔沒有匯入（未做任何變更）：${[...new Set(errors)].slice(0, 3).join('；')}`);
  if (pendingCode.length !== nCode) writes.set(PENDING_CODE_KEY, JSON.stringify(pendingCode));
  if (pendingAssets.length !== nPend) writes.set(PENDING_ASSET_KEY, JSON.stringify(pendingAssets));
  if (assets.length !== nAssets) writes.set(ASSET_KEY, JSON.stringify(assets));

  // all or nothing: remember what was there, put it back if any write fails (e.g. storage full)
  const before = [...writes.keys()].map(k => [k, get(k)]);
  try {
    for (const [k, v] of writes) { localStorage.setItem(k, v); report.written.push(k); }
  } catch (e) {
    for (const [k, v] of before) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e2) { /* best effort */ } }
    throw new Error('存檔空間不足，匯入已取消，原本的進度沒有改變。');
  }
  lastRestore = report;
  return report.written.length;
}
