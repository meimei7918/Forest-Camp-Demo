// V2 sprint: display-only consolidation of question tags (e.g. "gis"/"GIS", "array"/"陣列", "loop"/"for 迴圈").
// Question ids, the tags stored in the question files and every saved record stay exactly as they are; only the topic
// chips shown to the player and the topic filter use the canonical name.
const ALIAS = {
  array: '陣列', selector: '選擇器', traversing: 'Traversing', dom: 'DOM', 'html / dom': 'DOM', 'dom get/set': 'DOM 讀寫', 'dom 插入移除': 'DOM 插入移除',
  event: '事件', events: '事件', 'event 委派': '事件', click: '事件', effects: '動畫效果', animate: '動畫效果', hide: '動畫效果', timing: '動畫效果',
  json: 'JSON', function: '函式', variable: '變數與作用域', condition: '條件判斷', switch: '條件判斷',
  loop: '迴圈', 'for 迴圈': '迴圈', 'while / do while': '迴圈', operator: '運算子', math: 'Math', type: '資料型態', typeof: '資料型態',
  string: '資料型態', object: '物件', ready: 'document ready', link: '連結與錨點', image: '圖片與路徑', path: '圖片與路徑',
  text: '文字標籤', heading: '文字標籤', form: '表單', table: '表格', list: '清單', box: 'Box Model', 'box sizing': 'Box Model',
  position: '定位', specificity: 'Specificity', flex: 'Flexbox', grid: 'Flexbox／Grid', flexbox: 'Flexbox', rwd: 'RWD', '媒體查詢': 'RWD', 'bootstrap 5.3 斷點': 'Bootstrap',
  syntax: '語法與註解', structure: '基本結構', semantic: '語意與無障礙', inline: '行內與區塊', div: '行內與區塊', 'style-tag': '三種 CSS 寫法', class: 'CSS 類別',
  id: 'CSS 類別', pseudo: '偽類別', integration: '範例整合', timers: 'Timers',
  gis: 'GIS', geojson: 'GeoJSON', featurecollection: 'GeoJSON', feature: 'GeoJSON', properties: 'GeoJSON', geometry: 'GeoJSON 幾何', polygon: 'GeoJSON 幾何', bbox: 'GeoJSON 幾何',
  coordinates: '座標與投影', '座標參考系統與投影': '座標與投影', leaflet: 'Leaflet', map: 'Leaflet', filter: '篩選 filter',
};
// tags that only repeat the course category (every GIS question carries "gis", every jQuery one "jquery", …)
export const GENERIC = new Set(['html', 'css', 'javascript', 'js', 'jquery', 'gis']);
export const canonTag = t => { const k = String(t).trim(); return ALIAS[k.toLowerCase()] || ALIAS[k] || k; };
export const topicsOf = q => [...new Set((q.tags || []).filter(t => !GENERIC.has(String(t).toLowerCase())).map(canonTag))];
// a saved filter may hold an old raw tag ("array"); comparing canonical names keeps it working
export const hasTopic = (q, topic) => topicsOf(q).includes(canonTag(topic));
