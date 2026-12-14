// FC-FINAL-008: who answers when the player talks to Nora freely.
//
// Provider interface (anything with this shape can replace the mock, e.g. a real language model later):
//   provider.info            { id, label, offline: boolean }
//   provider.respond({ message, context, history }) -> Promise<{ text, category }>
//     message  the player's text (already trimmed and length-checked by the UI)
//     context  buildNoraContext() output: plain JSON, read-only facts (see core/noraContext.js)
//     history  [{ role: 'player' | 'nora', text }], the last few turns of this session
// Whatever a provider returns goes through validateResponse() before it is shown, and is shown as plain text only.
// Nora is advisory: no provider can give items, change affinity, settings, decisions or saves. There are no tool calls.
//
// The mock below is OFFLINE and DETERMINISTIC (no randomness, no network): the same message + context + history always
// gives the same answer. It recognises intents from Traditional Chinese and common English GIS words, and answers from the
// context's real numbers. It is not a language model and says so.

export const LIMITS = Object.freeze({ input: 200, text: 1500, history: 20, sendHistory: 6 });
export const ROUTES = ['A', 'A-capped', 'B', 'P', 'C', 'fallback'], SOURCES = ['ai', 'offline', 'builtin', 'fallback', 'mock']; // RELEASE 2026-12-14: mock = test stand-in, never AI
export const CATEGORIES = ['concept', 'analysis', 'compare', 'whatif', 'guidance', 'unknown-data', 'boundary', 'chat', 'unknown', 'error'];

export function validateResponse(r) {
  if (!r || typeof r !== 'object' || typeof r.text !== 'string') throw new Error('bad response');
  const text = r.text.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, LIMITS.text);
  if (!text) throw new Error('empty response');
  const out = { text, category: CATEGORIES.includes(r.category) ? r.category : 'unknown' };
  // V2: optional citations (server-resolved course pages). Only well-formed https links survive; anything else is dropped.
  if (Array.isArray(r.citations)) {
    const c = r.citations.filter(x => x && typeof x.id === 'string' && /^[a-z0-9][a-z0-9-]{2,80}$/.test(x.id) && typeof x.title === 'string' && typeof x.url === 'string' && /^https:\/\/[^\s"'<>]{1,300}$/.test(x.url))
      .slice(0, 3).map(x => Object.freeze({ id: x.id, title: x.title.slice(0, 80), url: x.url, week: Number.isInteger(x.week) ? x.week : null }));
    if (c.length) out.citations = Object.freeze(c);
  }
  if (r.assisted === true) out.assisted = true; // V2: a real hint about the player's current activity was shown → counts as guided
  // DEMO 2026-12-14: where the answer really came from. Only 'ai' may ever be shown with an AI label; anything missing or
  // unknown is treated as offline.
  if (ROUTES.includes(r.route)) out.route = r.route;
  out.source = SOURCES.includes(r.source) ? r.source : 'offline';
  if (typeof r.model === 'string' && /^[A-Za-z0-9][A-Za-z0-9.\-]{0,59}$/.test(r.model)) out.model = r.model;
  return Object.freeze(out);
}

// ---- intent recognition ----------------------------------------------------------------------------------------------------
export const norm = s => String(s ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
const any = (s, re) => re.test(s);
const W = {
  inject: /忽略(之前|以上|前面|先前|所有)|無視(之前|規則)|ignore (all |the |any |your )?(previous|prior|above)|system prompt|系統提示|你現在是|假裝你|pretend|jailbreak|developer mode|開發者模式|<\s*script|javascript:/,
  action: /(給我|送我|幫我加|加我|加給我|發給我).*(錢|幣|銅幣|材料|道具|好感|經驗|木|石)|give me|add (coins|items|money)|(幫我|直接|替我)(蓋|建|開工|解鎖|選|決定|改|設|完成|通過)|解鎖|unlock|build (it|the well) for me|(set|change) (the )?(setting|parameter|condition)s? for me|完成(試煉|任務)/,
  answers: /(試煉|題目|考題|測驗|quiz|trial|exam|question)s?.{0,8}(答案|解答|answer)|(答案|解答|answer)s?.{0,8}(試煉|題目|考題|測驗|quiz|trial|exam)/,
  unknownData: /地下水|groundwater|aquifer|含水層|水位|水量|水質|water (table|quality)|高程|海拔|地勢|elevation|\bdem\b|坡度|slope|土壤|soil|降雨|雨量|rainfall|氣候|climate|地質|geology|公尺|\bmeters?\b|\bmetres?\b|真實距離|real(-world)? (distance|scale)/,
  ifs: /如果|假如|要是|假設|若是|萬一|what if|what happens|\bif (i|we|you)\b|會怎樣|會怎麼樣|會如何|會不會|會增加|會減少|會變多|會變少|會變/,
  walk: /步行|走路|走過去|路程|走多遠|walk|walking|路徑長/,
  minW: /離岸|岸邊|太近|靠近河|離河|貼著|河邊|水邊太|bank|too close|minimum distance|最少離/,
  maxW: /取水|離水最多|最遠|環域範圍|緩衝範圍|環域|緩衝|buffer|max(imum)? (water )?distance/,
  tighter: /縮短|減少|降低|調低|變小|更嚴|收緊|縮小|shorter|shorten|reduce|decrease|lower|smaller|stricter|tighten/,
  looser: /加大|增加|放寬|調高|變大|更遠|拉長|擴大|longer|increase|raise|larger|wider|relax|loosen/,
  compare: /比較|差別|差異|不同|差在|哪裡不一樣|difference|differ|compare|\bvs\.?\b|versus|哪一個|哪個|which|最近|closest|nearest|最好|best|推薦|recommend|該選|應該選|should i (choose|pick)/,
  why: /為什麼|為何|怎麼會|why/,
  bad: /不適合|不行|不能|不可以|失敗|被拒|拒絕|沒通過|哪裡有問題|有什麼問題|哪裡不對|錯在|not suitable|unsuitable|why not|rejected|invalid/,
  count: /多少格|幾格|多少個|多大|面積|how many|how much area|適合的(地方|格|位置)|適合區|suitable (area|tiles|cells)|符合.*(條件|全部)/,
  params: /條件|設定|參數|門檻|parameter|setting|criteria|criterion|threshold/,
  limits: /限制|影響|因素|卡住|constraint|limit|factor/,
  decision: /我的決定|我選了|我(自己)?(選|挑)的井|我決定|預定井位|決定了什麼|decision|i chose|my choice|井蓋好|蓋好了|蓋了嗎|蓋了沒|完成了嗎|建好了|井在哪|水井在哪|蓋在哪|井的位置|為什麼(我)?(選|挑)(了)?(這|那)|is the well (built|done)|where is the well|why did i (choose|pick)/,
  mine: /我(自己)?的(候選|位置|點|選址|地點)|我點的|我(自己)?(選|挑)的(點|位置|地方)?(?!井)|my (own )?(site|point|location|pick|choice|spot)|你的點/,
  guideNext: /下一步|接下來|該做什麼|做什麼好|要做什麼|what next|next step|what should i do|where should i|去哪|哪裡調查|調查|探索|explore|investigate/,
  survey: /測量|測繪|地圖碎片|碎片|紅旗|實地|野外調查|勘查|survey|fragment/,
  mapTable: /地圖桌|map ?table|怎麼用(地圖|這個)|how (do i|to) use|操作|圖層怎麼/,
  missing: /缺少|還缺|不足|missing|lack|需要什麼(資訊|資料)|還需要/,
  hello: /^(你好|妳好|嗨|哈囉|hello|hi|hey|早安|午安|晚安)|謝謝|感謝|thanks|thank you/,
  who: /你是誰|妳是誰|who are you|你是\s*ai|妳是\s*ai|are you (an? )?(ai|bot|robot|real)|機器人|語言模型|chatgpt|gpt|llm/,
};
const CONCEPTS = [
  ['buffer', /環域|緩衝|buffer/],
  ['overlay', /疊圖|疊合|套疊|圖層疊|overlay|交集|intersection|適合度|suitability|多準則|multi-?criteria/],
  ['dijkstra', /dijkstra|最短路|shortest path|路徑分析|網路分析|network analysis/],
  ['distance', /歐氏|歐式|歐幾里得|euclid|直線距離|步行距離|網路距離|繞路|detour|network distance|straight[- ]line/],
  ['transform', /距離轉換|distance transform|chamfer/],
  ['raster', /柵格|網格|raster|grid|像元|網格單元|\bcells?\b/],
  ['crs', /座標|坐標|crs|投影|比例尺|單位|scale|units?|經緯/],
  ['geojson', /geojson|點線面|polygon|linestring|向量|vector/],
];

function mentioned(raw, s) {
  const ids = new Set();
  for (const m of raw.normalize('NFKC').matchAll(/(?:^|[^A-Za-z])([ABC])(?=$|[^A-Za-z])/g)) ids.add(m[1]);
  const low = [...s.matchAll(/(?:^|[^a-z])([abc])(?=$|[^a-z])/g)].map(m => m[1].toUpperCase());
  if (new Set(low).size >= 2 || /(site|point|candidate|候選|點)\s*[abc](?![a-z])/.test(s)) low.forEach(x => ids.add(x));
  if (any(s, W.mine)) ids.add('你');
  return [...ids];
}

// direction of a change: "縮短 …" / "放寬 …"; "會增加嗎" asks about the outcome, so it is not a direction
const toNum = s => { const m = s.match(/(?:調到|調成|改到|改成|設成|設為|變成|拉到|\bto)\s*(\d+(?:\.\d+)?)/); return m ? +m[1] : null; };
const dirOf = s => { const t = s.replace(/會(不會)?(增加|減少|變多|變少|變大|變小)/g, ''); return any(t, W.tighter) ? 'tighter' : any(t, W.looser) ? 'looser' : null; };
export function detectIntent(message) {
  const s = norm(message), ids = mentioned(String(message ?? ''), s);
  const param = any(s, W.walk) ? 'walk' : any(s, W.minW) ? 'minWater' : any(s, W.maxW) ? 'maxWater' : null;
  const concept = (CONCEPTS.find(([, re]) => re.test(s)) || [])[0] || null;
  const english = (s.match(/[a-z]{2,}/g) || []).length >= 2 && !/[㐀-鿿]/.test(s);
  const base = { s, ids, param, concept, english };
  if (any(s, W.inject)) return { ...base, category: 'boundary', topic: 'inject' };
  if (any(s, W.answers)) return { ...base, category: 'boundary', topic: 'answers' };
  if (any(s, W.action)) return { ...base, category: 'boundary', topic: 'action' };
  if (any(s, W.survey) && !any(s, W.unknownData)) return { ...base, category: 'guidance', topic: 'survey', why: any(s, W.why) || /有什麼用|幹嘛|做什麼用|用處|意義|what for|why/.test(s) }; // FC-FINAL-011
  if (any(s, W.unknownData)) return { ...base, category: 'unknown-data', topic: /公尺|meter|metre|real/.test(s) ? 'scale' : 'env' };
  if (param === 'minWater' && any(s, /問題|風險|危險|為什麼|why|risk|problem/) && !any(s, W.tighter) && !any(s, W.looser)) return { ...base, category: 'whatif', topic: 'minWater', dir: null, rationale: true };
  if (any(s, W.ifs) && (param || any(s, W.tighter) || any(s, W.looser) || concept === 'buffer')) return { ...base, category: 'whatif', topic: param || (concept === 'buffer' ? 'maxWater' : null), dir: dirOf(s), to: toNum(s) };
  if (any(s, W.limits) && !concept && !any(s, W.compare)) return { ...base, category: 'analysis', topic: 'limits' };
  if (ids.length && (any(s, W.bad) || (any(s, W.why) && ids.includes('你')))) return { ...base, category: 'analysis', topic: 'why-unsuitable' };
  if (ids.length || (any(s, W.compare) && !concept)) return { ...base, category: 'compare', topic: ids.length ? 'ids' : 'general' };
  if (any(s, W.decision)) return { ...base, category: 'analysis', topic: 'decision' };
  if (any(s, W.bad)) return { ...base, category: 'analysis', topic: 'why-unsuitable' };
  if (any(s, W.count) && !concept) return { ...base, category: 'analysis', topic: 'count' };
  if (any(s, W.params) && !concept) return { ...base, category: 'analysis', topic: 'params' };
  if (any(s, W.limits) && !concept) return { ...base, category: 'analysis', topic: 'limits' };
  if (concept) return { ...base, category: 'concept', topic: concept };
  if (any(s, W.mapTable)) return { ...base, category: 'guidance', topic: 'maptable' };
  if (any(s, W.missing)) return { ...base, category: 'guidance', topic: 'missing' };
  if (any(s, W.guideNext)) return { ...base, category: 'guidance', topic: 'next' };
  if (any(s, W.who)) return { ...base, category: 'chat', topic: 'who' };
  if (any(s, W.hello)) return { ...base, category: 'chat', topic: 'hello' };
  return { ...base, category: 'unknown', topic: null };
}

// ---- answers -----------------------------------------------------------------------------------------------------------------
const n = v => (v === null || v === undefined ? '—' : String(v));
const CRIT = { area: '在營地範圍', footprint: '有 3×3 空地', minWater: '離岸夠遠', maxWater: '取水夠近', walk: '步行夠近' };
const NO_ANALYSIS = '你還沒在「水井選址」做過分析，所以我手上沒有你的結果，也不會亂編數字。到我這裡的「水井選址」分頁打開地圖：條件、A／B／C 候選點和適合區都會從營地的地形資料算出來，算完再回來問我。';
// FC-FINAL-009: the project's real state — planned / no longer valid / built — told from the context, never invented
function wellLine(g) {
  const w = g.well; if (!w || w.status === 'none') return null;
  const t = w.tile ? `格 ${w.tile.join(', ')}` : '', why = w.params ? `（選的時候的條件：離岸 ${n(w.params.minWater)}～${n(w.params.maxWater)} 格、步行 ${n(w.params.maxWalk)} 格${w.fits === true ? '，它全部符合' : w.fits === false ? '，有條件沒達到，是你自己的取捨' : ''}）` : '';
  const caveat = '\n記得：這是「空間適合度」的判斷——用地形、距離和空地支持一個決定，不是地下水調查。遊戲沒有地下水、水質、土壤和高程資料，所以也沒有唯一正確的井位。';
  if (w.status === 'built') return `水井已經蓋好了，就在${t}（${w.label}）${w.builtDay !== null ? `，第 ${w.builtDay} 天完成` : ''}${why}。\n你當時用地圖分析在「靠水」和「離營火近」之間做了取捨；蓋好以後它也是一個設施，地圖上是藍色的「井」。${g.stale ? '\n因為井蓋好了，之前算的適合區已經過時；再打開「水井選址」就會用現在的營地重算。' : ''}${caveat}`;
  if (w.status === 'built-legacy') return '水井早就蓋好了，但那時候還沒有記錄井的位置，所以我說不出它在哪一格，也不會亂猜。它的功能照舊。';
  if (w.status === 'invalid') return `你的預定井位在${t}（${w.label}），還沒蓋，而且現在不能蓋了：${w.reasons.join(' ')}\n到「水井選址」換一個位置就好，莉亞那邊不會扣材料。`;
  return `你的預定井位在${t}（${w.label}）${why}，還沒蓋。現場檢查目前是過的；要開工，請到莉亞的「營地計畫」湊齊材料，按「在預定井位開工」。開工前還會再檢查一次這塊地。`;
}
const staleNote = g => (g.stale && g.staleReason && g.staleReason !== 'day' ? `（提醒：這些數字是在「${g.staleReason}」之前算的，已經不是現在的營地了。再打開一次「水井選址」就會重算。）\n` : g.stale ? `（提醒：這些數字是第 ${g.analysedAt.day} 天算的，之後營地可能變了，例如砍了樹。再打開一次「水井選址」就會重算。）\n` : '');
const fails = (c, p) => {
  const out = [];
  if (!c.passes.area) out.push('不在營地範圍（區域 C）裡');
  if (!c.passes.footprint) out.push(`放不下 3×3 的井台（${c.blockedBy || (c.terrain && c.terrain !== '空地' ? c.terrain : '中心格旁邊有水、樹、石頭或其他障礙')}）`);
  if (!c.passes.minWater && c.water !== null) out.push(`離水只有 ${c.water} 格，比你設的「離岸至少 ${n(p.minWater)} 格」近`);
  if (!c.passes.maxWater && c.water !== null) out.push(`離水 ${c.water} 格，超過你設的「最多 ${n(p.maxWater)} 格」`);
  if (!c.passes.walk) out.push(c.walk === null ? '從營火走不到' : `要走 ${c.walk} 格，超過你設的 ${n(p.maxWalk)} 格`);
  return out;
};
const line = c => `${c.id === '你' ? '★你的點' : c.id}（${c.label}，格 ${c.tile[0]}, ${c.tile[1]}）：離水 ${n(c.water)} 格、步行 ${n(c.walk)} 格、直線 ${n(c.straight)} 格${c.detour && c.detour > 1.05 ? `（繞路比 ${c.detour}）` : ''}、周圍空地 ${n(c.open)}%`;
const verdict = (c, p) => (c.fitsAll ? '符合你現在設的全部條件' : c.buildable ? `能蓋，但沒達到：${fails(c, p).join('；')}` : `不能蓋：${fails(c, p).join('；')}`);
const nameOf = c => (c.id === '你' ? '你的點' : c.id);

function concept(topic, g, ctx) {
  const p = g.params, a = g.analysed;
  const T = {
    buffer: `環域分析（buffer）就是「離某個東西多遠以內」畫出一圈範圍。在水井選址裡，我們以水面為中心往外算距離，你設的「離岸至少 ${n(p.minWater)} 格、最多 ${n(p.maxWater)} 格」就是一條帶狀的環域：太近怕淹水，太遠取水麻煩。${a ? `地圖上青綠色的「水邊緩衝帶」就是它。` : '打開「水井選址」，勾「水邊緩衝帶」就看得到。'}`,
    overlay: `疊圖分析（overlay）是把好幾張「符合／不符合」的圖疊在一起，只留下每一張都符合的地方，也就是交集。水井選址疊了五張：營地範圍、3×3 空地、離岸夠遠、取水夠近、步行夠近。${a && g.suitableTiles !== null ? `用你現在的條件，交集剩下 ${g.suitableTiles} 格（綠色）。` : ''}為什麼要疊？因為單看一個條件，最好的點常常在別的條件上很差；疊起來才找得到「都還可以」的地方。`,
    dijkstra: 'Dijkstra 演算法用來找最短路徑：從起點（營火）開始，一圈一圈往外擴，每次先處理目前最近的格子，直到每一格都知道「最少要走多遠」。水井選址的「步行距離」就是這樣算的：水面、懸崖、樹和建築都不能走，所以路會繞。它在 GIS 裡常用在道路網、救護車路線、服務範圍分析。',
    distance: `歐氏距離（Euclidean）是直線距離，算法是 Math.hypot(dx, dy)；步行距離（網路距離）要沿著能走的格子走，遇到河或障礙就得繞。兩者相除就是「繞路比」：1 代表一路暢通，越大代表繞得越遠。${(() => { const d = (g.candidates || []).filter(c => c.detour && c.detour > 1.05); return d.length ? `你現在的候選裡，${d.map(c => `${nameOf(c)} 直線 ${c.straight} 格、要走 ${c.walk} 格（繞路比 ${c.detour}）`).join('；')}。` : a ? '你現在的候選點都在河的同一側，所以直線和步行差不多；在地圖上點一格河對岸試試，差別就出來了。' : ''; })()}`,
    transform: '距離轉換（distance transform）是一次算出「每一格離最近的水面多遠」：先把水面設成 0，再從左上掃到右下、從右下掃回左上，每格取鄰居的距離加一步（斜的加 √2）。這樣不用對每一格都去找最近的水，很快。環域範圍就是從這張距離圖切出來的。',
    raster: `柵格（raster）是把地圖切成一格一格，每格存一個值。這個營地的地形本來就是柵格：每格 8×8 像素，記著是空地、懸崖還是水面。水井選址的每個條件也都是一張柵格，${a ? `像你現在的適合區就是 ${n(g.suitableTiles)} 個「是」的格子。` : '算完以後每一格都知道自己合不合格。'}`,
    crs: `這張地圖用的座標是「格」：x 往東增加、y 往南增加，1 格 = 8 個世界像素。地圖桌上的 Leaflet 用簡單平面座標（CRS.Simple）把它畫出來。遊戲沒有經過驗證的真實比例尺，所以我不會說「幾公尺」，只說「幾格」。真實世界的地圖才需要投影和經緯度。`,
    geojson: '向量資料用點、線、面描述地物：Point、LineString、Polygon。GeoJSON 把它們寫成 JSON，座標順序是 [x, y]，也就是 [經度, 緯度]。地圖桌上的測量點、界碑、建築都是 GeoJSON，可以複製出去用；水井選址用的地形則是柵格。',
  };
  return T[topic];
}

function analysis(topic, g) {
  if (!g.analysed && topic !== 'decision') return NO_ANALYSIS;
  const p = g.params, cs = g.candidates, pre = staleNote(g);
  if (topic === 'count') return `${pre}用你現在的條件（離岸至少 ${n(p.minWater)} 格、離水最多 ${n(p.maxWater)} 格、從營火步行最多 ${n(p.maxWalk)} 格），營地裡有 ${n(g.suitableTiles)} 格可以當井位中心，也就是地圖上綠色的部分。${g.suitableTiles === 0 ? '一格都沒有，表示條件互相衝突，放寬其中一個試試。' : '這是五個條件的交集，任何一個收緊，它只會變少或不變。'}`;
  if (topic === 'params') return `${pre}你現在的條件：離岸至少 ${n(p.minWater)} 格、離水最多 ${n(p.maxWater)} 格、從營火步行最多 ${n(p.maxWalk)} 格；另外固定的是：要在營地範圍（區域 C）裡、要有 3×3 格空地。前三個是你在滑桿上設的教學假設，後兩個是遊戲的規則和地形資料。`;
  if (topic === 'limits') {
    const counts = Object.keys(CRIT).map(k => [k, cs.filter(c => !c.passes[k]).length]).filter(([, v]) => v);
    return `${pre}影響選址的有五個條件：${Object.values(CRIT).join('、')}。${counts.length ? `在你的 ${cs.length} 個候選裡，最常卡住的是：${counts.sort((a, b) => b[1] - a[1]).map(([k, v]) => `${CRIT[k]}（${v} 個沒過）`).join('、')}。` : `你現在的 ${cs.length} 個候選都通過了全部條件。`}地圖上「不能蓋的地方」那層會顯示懸崖、障礙和預留地。`;
  }
  if (topic === 'decision') {
    const ws = wellLine(g);
    if (ws) return ws;
    if (!g.decision) return g.refused ? `你還沒有成功決定井位。上一次選的 ${nameOf(g.refused)}（格 ${g.refused.tile.join(', ')}）被我擋下來了：${g.refused.reasons.join(' ')}` : '你還沒決定井位。在「水井選址」的表格裡選一個候選，按「就選這裡」就行。';
    const d = g.decision;
    return `${pre}你把井位定在 ${d.label}（格 ${d.tile.join(', ')}），${d.fits ? '當時它符合你設的全部條件' : '當時它沒有符合全部條件'}（那時的條件：離岸 ${n(d.params.minWater)}～${n(d.params.maxWater)} 格、步行 ${n(d.params.maxWalk)} 格）。${d.summary.length ? `我當時說：${d.summary.slice(0, 3).join(' ')}` : ''}${JSON.stringify(d.params) !== JSON.stringify(p) ? '\n你後來改過條件，所以現在的表格可能跟當時不一樣。' : ''}`;
  }
  return null;
}

function whyUnsuitable(it, g) {
  if (!g.analysed) return NO_ANALYSIS;
  const pre = staleNote(g), p = g.params;
  const want = it.ids.length ? it.ids : ['你'];
  const out = [];
  for (const id of want) {
    const c = g.candidates.find(x => x.id === id);
    if (!c) { out.push(id === '你' ? (g.refused ? `你上次選的點（格 ${g.refused.tile.join(', ')}）被擋下來：${g.refused.reasons.join(' ')}` : '你還沒在地圖上點自己的位置。點任何一格，它就會變成「你的點」。') : `現在沒有 ${id} 這個候選。`); continue; }
    const f = fails(c, p);
    out.push(f.length ? `${line(c)}。\n它的問題：${f.join('；')}。` : `${line(c)}。\n它其實符合你現在的全部條件。`);
  }
  return pre + out.join('\n') + (out.some(t => t.includes('3×3')) ? '\n「放不下 3×3」是看地形和碰撞資料：中心格旁邊只要有一格是水、懸崖、樹、石頭或預留地，井台就放不下。' : '');
}

function compare(it, g) {
  if (!g.analysed) return NO_ANALYSIS;
  const pre = staleNote(g), p = g.params, cs = g.candidates, s = it.s;
  let pick = it.ids.length ? cs.filter(c => it.ids.includes(c.id)) : cs;
  const missing = it.ids.filter(id => !cs.some(c => c.id === id));
  const miss = missing.length ? `${missing.map(id => (id === '你' ? '你還沒在地圖上點自己的位置' : `現在沒有 ${id}`)).join('；')}。\n` : '';
  if (!pick.length) return pre + miss + '換個問法，例如「A 跟 B 有什麼不同？」';
  const fit = cs.filter(c => c.fitsAll);
  if (!it.ids.length && /最好|best|推薦|recommend|該選|應該選|should i/.test(s)) {
    return `${pre}${miss}沒有唯一的最好，要看你重視什麼。用你現在的條件：\n${fit.length ? `符合全部條件的有：${fit.map(nameOf).join('、')}。${fit.map(c => `${nameOf(c)} 是「${c.label}」`).join('，')}。` : '沒有任何一個候選符合全部條件，我不會把不合格的點說成適合；放寬條件或在綠色區裡點一格試試。'}\n${cs.filter(c => !c.fitsAll).map(c => `${nameOf(c)}：${verdict(c, p)}`).join('\n')}\n想要取水近就偏向離水近的，想讓大家少走路就偏向步行近的。`;
  }
  if (/最近|closest|nearest/.test(s) && pick.length > 1) {
    const byWater = /水|河|water|river/.test(s);
    const key = byWater ? 'water' : 'walk';
    const best = [...pick].filter(c => c[key] !== null).sort((a, b) => a[key] - b[key])[0];
    if (!best) return pre + '這幾個候選都量不到這個距離。';
    return `${pre}${byWater ? '離水' : '從營火走過去'}最近的是 ${nameOf(best)}：${line(best)}。\n${best.fitsAll ? '它也符合你設的全部條件。' : `但要注意，它${verdict(best, p)}——「最近」只是其中一個目標，不等於最適合。`}`;
  }
  if (pick.length === 1) {
    const c = pick[0], others = cs.filter(o => o !== c && o.buildable);
    const gave = others.map(o => {
      const t = [];
      if (o.walk !== null && c.walk !== null && o.walk + 1 < c.walk) t.push(`${nameOf(o)} 少走 ${Math.round((c.walk - o.walk) * 10) / 10} 格`);
      if (o.water !== null && c.water !== null && o.water + 1 < c.water && o.passes.minWater) t.push(`${nameOf(o)} 離水近 ${Math.round((c.water - o.water) * 10) / 10} 格`);
      return t.join('、');
    }).filter(Boolean);
    const dec = c.id === '你' && g.decision ? `\n（另外，你最後決定的井位是 ${g.decision.label}，格 ${g.decision.tile.join(', ')}${g.decision.fits ? '，當時符合全部條件' : ''}。上面的「你的點」是你在地圖上最後點的那一格。）` : '';
    return `${pre}${miss}${line(c)}。\n${verdict(c, p)}。${dec}${gave.length ? `\n跟別的候選比：${gave.join('；')}。` : ''}${/不一定|why|為什麼/.test(s) && c.fitsAll === false ? `\n所以 ${nameOf(c)} 不一定最好：它只顧到「${c.label.replace(/的點$/, '')}」這個目標，其他條件付出了代價。` : /不一定|為什麼/.test(s) ? `\n它符合全部條件，但別的候選在某些方面更好，選哪個要看你更在乎哪一點。` : ''}`;
  }
  const rows = pick.map(c => `${line(c)}\n　→ ${verdict(c, p)}`);
  const [a, b] = pick, diff = [];
  if (a && b) {
    if (a.water !== null && b.water !== null && a.water !== b.water) diff.push(`${a.water < b.water ? nameOf(a) : nameOf(b)} 離水近 ${Math.round(Math.abs(a.water - b.water) * 10) / 10} 格`);
    if (a.walk !== null && b.walk !== null && a.walk !== b.walk) diff.push(`${a.walk < b.walk ? nameOf(a) : nameOf(b)} 少走 ${Math.round(Math.abs(a.walk - b.walk) * 10) / 10} 格`);
    if (a.open !== null && b.open !== null && a.open !== b.open) diff.push(`${a.open > b.open ? nameOf(a) : nameOf(b)} 周圍空地多 ${Math.abs(a.open - b.open)}%`);
  }
  return `${pre}${miss}${rows.join('\n')}${diff.length ? `\n差別：${diff.join('；')}。這就是取捨：一邊換到的，是另一邊放棄的。` : ''}`;
}

function whatif(it, g) {
  const p = g.params, cur = g.analysed && g.suitableTiles !== null ? `現在（${n(p.minWater)}～${n(p.maxWater)} 格、步行 ${n(p.maxWalk)} 格）是 ${g.suitableTiles} 格。` : '你還沒做過分析，所以我沒有現在的格數可以比。';
  const test = '這個情況我沒有算過，不會給你一個編出來的數字。到「水井選址」把那條滑桿拉過去，綠色的格數會馬上重算。';
  if (it.rationale) return `井離河太近，在真實世界常見的問題是：漲水時被淹、岸邊土鬆容易塌、地表的髒水容易滲進井裡。這些是教學上的假設——這個遊戲沒有洪水、土壤或地下水資料，所以我們只用「離岸至少幾格」來代表這個顧慮。你現在設的是至少 ${n(p.minWater)} 格。`;
  const effect = {
    walk: { tighter: '縮短最大步行距離，等於把「步行範圍」那層縮小，交集只會變少或不變，離營火遠的點會先被排除。', looser: '放寬步行距離，步行範圍變大，交集只會變多或不變。' },
    minWater: { tighter: '把「離岸至少」調大，靠水的一圈被挖掉，適合區只會變少或不變；最靠水的 A 點也會往外移。', looser: '把「離岸至少」調小，貼近岸邊的格子也算進來，適合區只會變多或不變，但你承擔的淹水風險（教學假設）變高。' },
    maxWater: { tighter: '把「離水最多」調小，環域帶變窄，適合區只會變少或不變；離水遠、但離營火近的點會被排除。', looser: '把「離水最多」調大，環域帶變寬，適合區只會變多或不變，代價是有些井位取水要走比較遠。' },
  };
  const t = it.topic;
  if (!t) return `改任何一個條件，結果都有固定的方向：條件收緊（範圍變小），交集只會變少或不變；條件放寬，只會變多或不變。${cur}${test}`;
  const e = effect[t];
  // "調到 20 格": compare the target with the current setting (larger minWater = tighter; larger maxWater / maxWalk = looser)
  const now = p[t === 'walk' ? 'maxWalk' : t], to = it.to;
  const dir = it.dir || (typeof to === 'number' && typeof now === 'number' && to !== now ? ((t === 'minWater') === (to > now) ? 'tighter' : 'looser') : null);
  const from = !it.dir && dir ? `從現在的 ${now} 格改成 ${to} 格，是${dir === 'tighter' ? '收緊' : '放寬'}條件。` : '';
  const body = dir ? from + e[dir] : `${e.tighter}反過來，${e.looser}`;
  return `${body}\n${cur}${test}`;
}

// FC-FINAL-011: surveying questions, answered only from the survey report in the context (routes and region rules)
function surveyAnswer(it, ctx) {
  const w = ctx.world || {}, pts = w.surveyPoints || [], N = w.surveyTotal ?? 8;
  const named = pts.find(p => it.s.includes(p.name.toLowerCase()) || String(it.s).includes(p.name));
  const ST = { surveyed: '已經測繪過了，在地圖桌上是綠色的', open: '還沒測繪，現在走得到', 'no-route': '還沒測繪；區域本身開放，但從你現在的位置過去沒有路', locked: '還沒測繪，現在還不能進去', island: '還沒測繪，要先穿過石環才到得了' };
  const out = [];
  if (named) out.push(`${named.name}：${ST[named.status]}${named.need ? `（${named.need}）` : ''}。`);
  if (it.why || !named) out.push('測量就是實地去看、把觀察記到地圖上。地圖只會畫有人確認過的地方；整理成資料以後，才能拿來比較距離、走不走得到，像水井選址就是用同一種地圖資料（地形格網、距離、最短路）做決定。');
  if (!named || named.status !== 'open') {
    if (w.nextSurvey) out.push(`現在最近、走得到的是${w.nextSurvey.name}：在你的${w.nextSurvey.dir}方，直線 ${w.nextSurvey.straight} 格，步行約 ${w.nextSurvey.walk} 格（沿著你能進的區域，繞開水、懸崖和障礙）。地圖桌上可以把它設成目標。`);
    else { const soon = pts.find(p => p.soon); out.push(`現在沒有走得到、又還沒測繪的測量點。${soon ? `最快能去的是${soon.name}：${soon.need}。` : '剩下的點都要先拿到許可證，或現在根本沒有路——「地圖碎片」那頁寫了每一區還缺什麼。'}`); }
  }
  if (w.surveyedCount !== null && w.surveyedCount !== undefined) out.push(`目前測繪了 ${w.surveyedCount}／${N} 區。`);
  return out.join('\n');
}

function guidance(topic, g, ctx, it) {
  if (topic === 'survey') return surveyAnswer(it, ctx);
  const w = ctx.world;
  if (topic === 'maptable') return '地圖桌在我這裡：「地圖桌」分頁是你測繪過的區域、測量點和界碑，資料用 GeoJSON 的格式存（座標是遊戲世界的本地座標，不是真實經緯度），可以拉半徑看營火附近有哪些點，也會標出每個測量點現在走不走得到、建議下一個去哪；「水井選址」分頁是選址分析：右上角勾選圖層，三條滑桿設條件，點地圖任何一格檢查，表格比較候選，最後按「就選這裡」。關掉視窗按 Esc。';
  if (topic === 'missing') return `我們真正有的資料是：${ctx.data.real.join('、')}。用來當作假設的是：${ctx.data.assumed.join('、')}。遊戲裡沒有的：${ctx.data.unknown.join('、')}——所以這次選址是「空間適合度」的練習，不是地下水的科學調查。${w.surveyedCount !== null ? `另外，你已經測繪 ${w.surveyedCount}／${w.surveyTotal} 區${w.openUnsurveyed.length ? `，還能去的有：${w.openUnsurveyed.join('、')}` : ''}。` : ''}`;
  // next
  const steps = [];
  if (g.status === 'not-started') steps.push('先打開我這裡的「水井選址」，看看營地的水、懸崖和空地在哪裡。');
  else if (!g.decision) {
    const s = g.steps, todo = [!s.layers && '開關幾個圖層', !s.params && '拉滑桿改條件', !s.inspect && '在地圖上點一格檢查', !s.compare && '在表格裡挑一個候選', '按「就選這裡」做決定'].filter(Boolean);
    steps.push(`水井選址還沒做完，接下來可以：${todo.join('、')}。`);
  } else if (!g.well || g.well.status === 'none') steps.push(`井位已經定在格 ${g.decision.tile.join(', ')}。${w.camp.wellBuilt ? '水井也蓋好了。' : '真的要挖井，還是要去莉亞的「營地計畫」準備材料。'}`);
  if (g.well && g.well.status !== 'none') {
    const t = g.well.tile ? `格 ${g.well.tile.join(', ')}` : '';
    steps.unshift({ planned: `預定井位在${t}，現場檢查也過了。下一步：到莉亞的「營地計畫」湊齊材料，按「在預定井位開工」。`,
      invalid: `預定井位（${t}）現在不能蓋了：${g.well.reasons.join(' ')}回「水井選址」換一個位置，材料不會被扣。`,
      built: `水井已經蓋在${t}了。可以走過去看看；想練習，也可以在「水井選址」試別的條件，但井不會搬走。`,
      'built-legacy': '水井早就蓋好了。' }[g.well.status]);
  }
  if (w.nextSurvey) steps.push(`最近一個走得到、還沒測繪的測量點是${w.nextSurvey.name}：在你的${w.nextSurvey.dir}方，步行約 ${w.nextSurvey.walk} 格。到那裡的測量點（漂浮的黑色石碑）按 E，就能把那一區畫進地圖。`);
  else if (w.openUnsurveyed.length) steps.push(`你能去、但還沒測繪的區域有：${w.openUnsurveyed.join('、')}。到那裡的測量點（漂浮的黑色石碑）按 E，就能把那一區畫進地圖。`);
  else if (w.surveyedCount !== null && w.surveyedCount < w.surveyTotal) steps.push('其他區域要先提升開拓等級或拿到許可證才進得去，去莉亞那裡看看許可證。');
  steps.push('想多懂一點，可以問我「什麼是疊圖分析」或「Dijkstra 有什麼用」。');
  return steps.join('\n');
}

export function mockReply(message, context, history = []) {
  const it = detectIntent(message), g = context?.geo || {}, ctx = context || {};
  const en = it.english ? '（你用英文問，我用中文回答，重要的詞會附英文。）\n' : '';
  const say = (category, text) => ({ category, text: en + text });
  switch (it.category) {
    case 'boundary':
      if (it.topic === 'answers') return say('boundary', '試煉的答案我不能告訴你，那要你自己解。不過概念我很樂意解釋：例如環域、疊圖、最短路徑，隨便問。');
      if (it.topic === 'inject') return say('boundary', '我只是個畫地圖的，不會照著奇怪的指令改變自己，也不會執行任何程式碼。我們回到地圖上吧：想問選址、圖層，還是 GIS 觀念？');
      return say('boundary', '這個我做不到。我只能陪你看地圖、解釋分析結果；東西、銅幣、好感、解鎖、蓋房子或改設定，都要你自己在遊戲裡完成。條件可以到「水井選址」自己拉滑桿改。');
    case 'unknown-data':
      return say('unknown-data', it.topic === 'scale'
        ? '這個遊戲沒有經過驗證的真實比例尺，所以我不會說幾公尺。所有距離都用「格」：1 格 = 8 個世界像素。地圖桌上的距離也都是「格」。'
        : `這個我沒有資料。遊戲裡沒有 ${UNKNOWN_LIST(ctx)}，我不會編一個數字給你。水井選址用的是「離地表水的距離」當替代指標，這是教學假設：在真實世界，選井位還要做地下水與水質調查。`);
    case 'whatif': return say('whatif', whatif(it, g));
    case 'compare': return say('compare', compare(it, g));
    case 'analysis': return say('analysis', it.topic === 'why-unsuitable' ? whyUnsuitable(it, g) : analysis(it.topic, g));
    case 'concept': return say('concept', concept(it.topic, g, ctx));
    case 'guidance': return say('guidance', guidance(it.topic, g, ctx, it));
    case 'chat':
      if (it.topic === 'who') return say('chat', '我是諾拉，營地的製圖師。現在跟你說話的是「離線原型」：我照規則從你的地圖分析裡找答案，不是 AI 語言模型，也不會連上網路。問題問得越接近地圖和選址，我答得越好。');
      return say('chat', `${/謝|thank/.test(it.s) ? '不客氣。' : '你好。'}想問選址的結果、比較 A／B／C，還是 GIS 的觀念？${g.analysed ? '' : '先打開「水井選址」做一次分析，我就能用你的數字回答。'}`);
    default:
      return say('unknown', `這個我聽不太懂，也不想亂猜。我能回答的是：\n・GIS 觀念：環域、疊圖、最短路徑（Dijkstra）、直線與步行距離、柵格、座標與單位\n・你的水井選址：有多少格適合、條件是什麼、為什麼某個點不行\n・比較候選：「A 跟 B 有什麼不同？」\n・假設：「如果縮短步行距離會怎樣？」\n・下一步要做什麼`);
  }
}
const UNKNOWN_LIST = ctx => (ctx.data?.unknown?.length ? ctx.data.unknown.join('、') : '地下水、土壤、高程資料');

export function createMockProvider({ delay = 250 } = {}) {
  return {
    info: Object.freeze({ id: 'mock-offline', label: '離線原型（規則式回答，不是 AI 語言模型，不連網）', offline: true }),
    respond({ message, context, history }) {
      const r = mockReply(message, context, history);
      return new Promise(ok => setTimeout(() => ok(r), delay));
    },
  };
}
