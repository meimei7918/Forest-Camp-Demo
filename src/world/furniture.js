// Furniture for the cabin and the other buildings' interiors (see core/decorcat.js for what is on sale).
// DEMO 2026-12-14 REV2: interior standard = EPIC RPG World - Village (interiors) V1.3. Art comes from the exact 1:1 crops in
// assets/art/interior/vi/x1 (tools/demo/crop-vi.mjs), all shown at VI_SCALE 0.5. Items marked "REV2 gap" have no Village piece
// and keep their previous art. Item ids, prices and save data are unchanged.
import { VI, VI_SCALE } from './viart.js';
const R = (c, col, x, y, w, h) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
const WOOD = '#8a5a36', WOODD = '#5a3d27', WOODL = '#c9a36a', STONE = '#6b645c', STONED = '#4a4440', METAL = '#8a96a0', RED = '#b3452f';

// V(name, o): a Village crop. w/h are the displayed size; foot = height of the collision box along the base (full width minus 1 px each side).
// over: [[name, dx, dyb]] more Village crops drawn on top (bottom-centre at x + dx, yb + dyb), e.g. papers on a board.
export const V = (name, o = {}) => {
  const [sw, sh] = VI[name], w = sw * VI_SCALE, h = sh * VI_SCALE, r = { img: `vi-${name}`, w, h, scale: VI_SCALE, ...o };
  if (o.foot) r.solid = [1, h - o.foot, w - 2, o.foot];
  delete r.foot; return r;
};

// at: [x, yb] (bottom-centre). wall: [x, y] hangs on the wall (y = top). solid: [dx, dy, w, h] from the top-left of the sprite. rug: lies on the floor.
export const ITEMS = {
  // ---- cabin additions (bought from the cabin catalogue)
  wardrobe: V('wardrobe', { at: [38, 156], depth: 156, foot: 11 }),
  drawers: V('drawers', { at: [70, 76], foot: 10 }), // REV2: moved off the door lane (was [150, 164])
  rack: V('cupboard_wide', { at: [232, 128], foot: 12 }),
  labdesk: V('desk_book', { at: [190, 106], foot: 10, target: { id: 'labdesk', label: '書桌（整理筆記）', range: 24 } }),
  sofa: { w: 44, h: 24, at: [86, 158], solid: [2, 14, 40, 10], target: { id: 'sofa', label: '坐一下', range: 22 }, draw: c => { R(c, '#3f6e48', 0, 2, 44, 14); R(c, '#4f8a5a', 3, 5, 38, 11); R(c, '#3f6e48', 0, 8, 6, 14); R(c, '#3f6e48', 38, 8, 6, 14); R(c, '#6fa87a', 7, 12, 14, 8); R(c, '#6fa87a', 23, 12, 14, 8); R(c, WOODD, 2, 22, 3, 2); R(c, WOODD, 39, 22, 3, 2); } }, // REV2 gap: no Village piece
  globe: V('low_shelf', { at: [52, 130], foot: 8, over: [['globe', 0, -6]], target: { id: 'globe', label: '轉地球儀', range: 18 } }),
  aquarium: { w: 40, h: 30, at: [172, 166], solid: [2, 22, 36, 8], light: { dy: -14, r: 32, warm: 0x9fd8ff }, target: { id: 'aquarium', label: '看魚', range: 22 }, draw: c => { R(c, WOODD, 0, 8, 40, 22); R(c, '#9ec8e0', 2, 10, 36, 14); R(c, '#bfe0f0', 3, 11, 12, 3); R(c, '#e0a24a', 8, 16, 4, 2); R(c, '#e0a24a', 24, 14, 4, 2); R(c, '#e0603a', 28, 19, 3, 2); R(c, '#5aa24a', 33, 18, 2, 6); R(c, '#d9d2c0', 2, 22, 36, 2); R(c, WOOD, 0, 6, 40, 3); R(c, WOODD, 3, 26, 4, 4); R(c, WOODD, 33, 26, 4, 4); } }, // REV2 gap: no Village piece
  piano: V('piano', { at: [236, 84], foot: 10, target: { id: 'piano', label: '彈琴', range: 22 } }),
  // ---- 研究所
  i_lamp: V('candles_gold', { at: [106, 70], depth: 84, light: { dy: -12, r: 44, warm: 0xffd090 } }),
  i_plant: V('plant_tall', { at: [232, 152], foot: 5 }),
  i_map: V('map', { wall: [186, 4] }),
  i_model: { w: 40, h: 26, at: [60, 152], solid: [2, 16, 36, 10], target: { id: 'i_model', label: '地形模型', range: 22 }, draw: c => { R(c, WOODD, 0, 12, 40, 14); R(c, WOODL, 1, 13, 38, 9); R(c, '#7fb36a', 3, 8, 34, 8); R(c, '#8a8478', 12, 2, 12, 10); R(c, '#aaa498', 15, 0, 6, 6); R(c, '#9ec8e0', 26, 10, 10, 4); R(c, WOODD, 3, 24, 3, 2); R(c, WOODD, 34, 24, 3, 2); } }, // REV2 gap: no Village piece
  i_board: V('board', { wall: [72, 4], over: [['paper', -6, 9], ['paper2', 6, 9]] }),
  i_library: V('library', { at: [128, 50], depth: 49, foot: 12 }),
  i_scope: { w: 22, h: 34, at: [226, 118], solid: [5, 28, 12, 6], target: { id: 'i_scope', label: '看遠方', range: 20 }, draw: c => { R(c, '#7a5a2a', 10, 14, 2, 20); R(c, '#7a5a2a', 3, 32, 8, 2); R(c, '#7a5a2a', 11, 32, 8, 2); R(c, '#b08a3a', 3, 4, 16, 6); R(c, '#e0c070', 4, 5, 14, 2); R(c, '#2a2a30', 1, 5, 3, 4); } }, // REV2 gap: no Village piece
  // ---- 工坊
  w_drill: V('desk', { at: [80, 152], foot: 9, target: { id: 'drill', label: '錯題特訓台', range: 22 } }),
  w_barrels: V('barrel_tall', { at: [226, 152], foot: 9 }),
  w_crates: V('crates', { at: [30, 106], foot: 10 }),
  w_forge: V('grill', { at: [226, 100], depth: 100, foot: 22, light: { dy: -16, r: 56, flicker: 0.16, warm: 0xff8a30 }, target: { id: 'w_forge', label: '熔爐', range: 26 } }),
  w_trophy: V('tool_rack2', { wall: [190, 6] }),
  w_rug: V('rug_brown', { at: [128, 140], rug: true }),
  // ---- 公會
  g_trophy: V('trophy_shelf', { at: [218, 56], depth: 55, foot: 12 }),
  g_table: V('table_round_cloth', { at: [42, 112], foot: 10, over: [['paper', 0, -9]], target: { id: 'g_table', label: '看地圖', range: 22 } }),
  g_banner: V('banner_purple', { wall: [154, 1] }),
  g_long: V('tavern_table', { at: [76, 152], foot: 12 }),
  g_chandelier: V('chandelier', { wall: [128, 18], depth: 9000, light: { dy: 30, r: 70, flicker: 0.1, warm: 0xffc070 } }),
  g_rug: V('rug_runner', { at: [128, 160], rug: true }),
  // ---- 農舍
  f_seeds: V('grain_crate', { at: [112, 52], depth: 52, foot: 7, target: { id: 'f_seeds', label: '種子箱', range: 20 } }),
  f_scarecrow: { img: 'pcf-scarecrow', w: 34, h: 54, at: [30, 110], solid: [10, 42, 14, 12] }, // REV2 gap: no Village piece
  f_barrel: V('barrel_grain', { at: [96, 158], foot: 8 }),
  f_hive: { w: 24, h: 30, at: [228, 106], solid: [3, 20, 18, 10], target: { id: 'f_hive', label: '蜂箱（嗡嗡）', range: 20 }, draw: c => { R(c, WOODD, 3, 24, 3, 6); R(c, WOODD, 18, 24, 3, 6); for (let i = 0; i < 4; i++) { R(c, i % 2 ? '#e0b04a' : '#c9923a', 2, 4 + i * 5, 20, 5); R(c, WOODD, 2, 8 + i * 5, 20, 1); } R(c, WOODD, 0, 1, 24, 4); R(c, '#2a2a30', 9, 22, 6, 2); } }, // REV2 gap: no Village piece
  f_wagon: { w: 46, h: 28, at: [172, 134], solid: [2, 16, 42, 12], draw: c => { R(c, WOODD, 0, 8, 46, 14); R(c, WOODL, 1, 9, 44, 11); R(c, '#c0524a', 5, 3, 7, 7); R(c, '#e0b04a', 14, 2, 8, 8); R(c, '#7fb36a', 24, 4, 7, 6); R(c, '#e08a3a', 33, 3, 8, 7); R(c, '#2a2a30', 6, 19, 10, 9); R(c, '#8a8478', 8, 21, 6, 5); R(c, '#2a2a30', 30, 19, 10, 9); R(c, '#8a8478', 32, 21, 6, 5); } }, // REV2 gap: no Village piece
  f_rug: V('rug_straw', { at: [128, 140], rug: true }),
  // ---- 果園小屋
  o_basket: V('basket_fruit', { at: [128, 76], depth: 87 }),
  o_curtain: V('win_curtain', { wall: [140, 2] }),
  o_cupboard: V('jar_shelf', { at: [228, 56], depth: 55, foot: 12 }),
  o_rocker: V('armchair', { at: [42, 154], foot: 7 }),
  o_hearth: V('fireplace', { at: [226, 100], depth: 100, foot: 12, light: { dy: -8, r: 58, flicker: 0.16, warm: 0xff8a30 }, target: { id: 'o_hearth', label: '石砌壁爐（烤火）', range: 26 } }),
  o_pantry: V('pantry', { at: [30, 112], foot: 12 }),
  // ---- the furniture every room starts with (not for sale)
  // REV2 (furnish): default working furniture so the workshop and guild are usable rooms before anything is bought.
  // Art and spots avoid the rooms' catalogue items (w_* / g_*), so a purchase always adds something new.
  bw_crates: V('crates_pile', { at: [26, 152], depth: 152, foot: 10 }),
  bw_sacks: V('sacks', { at: [60, 156], depth: 156, foot: 8 }),
  bw_stool: V('stool', { at: [62, 78], depth: 78, foot: 4 }),
  bw_shelf: V('low_shelf', { at: [214, 62], depth: 62, foot: 8 }),
  bw_jars: V('jar_shelf', { at: [238, 62], depth: 62, foot: 8 }),
  bg_rug: V('rug_red', { at: [128, 126], rug: true }),
  bg_table: V('table_big', { at: [194, 132], depth: 132, foot: 12 }),
  bg_bench: V('bench_long', { at: [194, 148], depth: 148, foot: 6 }),
  bg_candle1: V('candelabra_iron', { at: [92, 86], depth: 86, foot: 4 }),
  bg_candle2: V('candelabra_iron', { at: [164, 86], depth: 86, foot: 4 }),
  bg_chest: V('chest_small', { at: [236, 100], depth: 100, foot: 8 }),
  bg_casks: V('barrel_rack', { at: [36, 66], depth: 66, foot: 12 }),
  b_plan: V('desk_papers', { at: [198, 166], foot: 10, target: { id: 'plan', label: '設計桌（新增家具）', range: 22 } }),
  b_desk: V('table_big', { at: [128, 84], depth: 84, foot: 14, target: { id: 'desk', label: '研究所（艾莉絲的資料）', range: 26 } }),
  b_shelf: V('bookcase_arch', { at: [40, 50], depth: 49, foot: 12 }),
  b_shelf2: V('bookcase_double', { at: [216, 50], depth: 49, foot: 12 }),
  b_bench: V('table_long', { at: [62, 60], depth: 60, foot: 10, target: { id: 'bench', label: '工作台（挑戰・製作）', range: 26 } }),
  b_anvil: { w: 30, h: 24, at: [168, 80], solid: [4, 14, 22, 10], draw: c => { R(c, WOODD, 9, 12, 12, 12); R(c, '#4a5058', 2, 4, 26, 8); R(c, '#6a747c', 3, 4, 22, 3); R(c, '#4a5058', 24, 6, 6, 4); R(c, '#4a5058', 6, 12, 18, 3); } }, // REV2 gap: no Village piece
  b_toolwall: V('tool_rack', { wall: [108, 6] }),
  b_counter: V('counter', { at: [128, 90], depth: 90, foot: 14 }),
  b_board: V('board', { at: [62, 26], depth: 26, over: [['paper', -6, -2], ['paper2', 5, -2]], target: { id: 'quests', label: '公會委託板', range: 26 } }),
  b_banner: V('banner_green', { wall: [204, 1] }),
  b_seedtable: V('table_long', { at: [62, 62], depth: 62, foot: 10, over: [['basket_veg', -10, -5], ['sack', 12, -5]] }),
  b_hay: V('sacks', { at: [204, 76], foot: 8 }),
  b_crates: V('produce', { at: [30, 152], foot: 10 }),
  b_cabin_table: V('table_round_cloth', { at: [128, 86], depth: 86, foot: 10 }),
  b_stove: V('stove_small', { at: [46, 56], depth: 56, foot: 10, target: { id: 'kitchen', label: '小廚房（烤魚）', range: 24 } }),
  b_chair: V('chair_side', { at: [108, 86], foot: 6 }),
  b_chair2: V('chair_side', { at: [148, 86], flip: true, foot: 6 }),
  b_bear: V('plaque_bear', { wall: [30, 6] }),
  b_wolf: V('plaque_wolf', { wall: [226, 6] }),
  // storage house (REV2: was an empty room around the five chests)
  st_rack: V('barrel_rack', { at: [64, 62], depth: 62, foot: 12 }),
  st_rack2: V('barrel_rack2', { at: [192, 62], depth: 62, foot: 12 }),
  st_barrels: V('barrels', { at: [30, 152], foot: 12 }),
  st_crates: V('crates_pile', { at: [226, 152], foot: 12 }),
  // ---- small things you can buy again and again and put anywhere (see world/freeplace.js)
  fd_plant: V('plant_orange', { at: [128, 150], foot: 5, free: true }),
  fd_stool: V('stool', { at: [128, 150], foot: 4, free: true }),
  fd_crate: V('crate', { at: [128, 150], foot: 7, free: true }),
  fd_chest: V('chest_small', { at: [128, 150], foot: 7, free: true }),
  fd_cabinet: V('nightstand', { at: [128, 150], foot: 9, free: true, target: { id: 'cabinet', label: '櫃子（放素材）', range: 22 } }),
  fd_barrel: V('barrel', { at: [128, 150], foot: 8, free: true }),
  fd_lamp: V('candelabra', { at: [128, 150], foot: 4, free: true, light: { r: 46, warm: 0xffd090, dy: -24 } }),
  fd_candle: V('candles_iron', { at: [128, 150], free: true, light: { r: 28, flicker: 0.14, warm: 0xff9a40, dy: -11 } }),
  fd_rug: V('rug_red', { at: [128, 150], rug: true, free: true }),
  // V2 Sprint 8C: crafted furniture (琪琪 wood / 雷恩 metal)
  fd_table: V('table_round', { at: [128, 150], foot: 10, free: true }),
  fd_shelf: V('low_shelf', { at: [128, 150], foot: 8, free: true }),
  fd_bench: V('bench', { at: [128, 150], foot: 7, free: true }),
  fd_ironlamp: V('candelabra_iron', { at: [128, 150], foot: 4, free: true, light: { r: 40, warm: 0xffd090, dy: -22 } }),
  fd_planter: { w: 18, h: 20, at: [128, 150], solid: [1, 13, 16, 7], free: true, draw: c => { R(c, '#4a5058', 1, 12, 16, 2); R(c, '#4a5058', 2, 14, 2, 6); R(c, '#4a5058', 14, 14, 2, 6); R(c, METAL, 2, 8, 14, 4); R(c, '#3f6b3a', 3, 3, 12, 6); R(c, '#e8c040', 4, 2, 3, 3); R(c, '#d86a8a', 9, 1, 3, 3); R(c, '#e6e6f0', 13, 3, 2, 2); } }, // REV2 gap: no Village piece
  fd_chair: V('chair_side', { at: [128, 150], foot: 6, free: true }),
};

export const BASE = {
  institute: ['b_shelf', 'b_shelf2', 'b_desk', 'b_plan'],
  workshop: ['b_bench', 'b_anvil', 'b_toolwall', 'b_plan', 'bw_crates', 'bw_sacks', 'bw_stool', 'bw_shelf', 'bw_jars'],
  guild: ['b_board', 'b_counter', 'b_banner', 'b_bear', 'b_wolf', 'b_plan', 'bg_rug', 'bg_table', 'bg_bench', 'bg_candle1', 'bg_candle2', 'bg_chest', 'bg_casks'],
  farm: ['b_seedtable', 'b_hay', 'b_crates', 'b_plan'],
  orchard: ['b_stove', 'b_cabin_table', 'b_chair', 'b_chair2', 'b_plan'],
  storage: ['st_rack', 'st_rack2', 'st_barrels', 'st_crates'], // V2 Sprint 6.1: the five large chests are drawn by InteriorScene.storeChests()
};
// how each room looks (REV2): Village wall strip, floor tile, timber posts (x list) and windows ([crop, x centre])
export const LOOK = {
  institute: { wall: 'wall_beige', floor: 'floor_stone', posts: [], win: [['win_grid', 128]] },
  workshop: { wall: 'wall_greybrick', floor: 'floor_flag', posts: [], win: [['win_grid', 48], ['win_grid', 150]] },
  guild: { wall: 'wall_redbrick', floor: 'floor_herring', posts: [], win: [['win_grid', 104], ['win_grid', 180]] },
  farm: { wall: 'wall_olive', floor: 'floor_brown', posts: [4, 128, 252], win: [['win_cabin', 72], ['win_cabin', 184]] },
  orchard: { wall: 'wall_pink', floor: 'floor_plank', posts: [4, 100, 180, 252], win: [['win_cabin', 60], ['win_cabin', 216]] },
  storage: { wall: 'wall_cobble', floor: 'floor_flag', posts: [], win: [['win_cabin', 128]] },
  home: { wall: 'wall_olive', floor: 'floor_plank', posts: [4, 64, 128, 192, 252], win: [['win_cabin', 96], ['win_cabin', 160]] },
};
// draws the Village wall strip, floor and posts of a 256-wide room (wall from FLOOR_Y - 48, floor down to EDGE). The camera shows
// the wall from y 0, so windows and wall decor hang at y >= 1. Returns the images (for a tint).
export function drawShell(scene, look, FLOOR_Y, EDGE, W = 256) {
  const walls = [], floors = [];
  for (let x = 0; x < W; x += 32) {
    walls.push(scene.add.image(x, FLOOR_Y - 48, `vi-${look.wall}`).setOrigin(0).setScale(VI_SCALE).setDepth(-2));
    for (let y = FLOOR_Y; y < EDGE; y += 32) floors.push(scene.add.image(x, y, `vi-${look.floor}`).setOrigin(0).setScale(VI_SCALE).setDepth(-2));
  }
  for (const x of look.posts || []) walls.push(scene.add.image(x, FLOOR_Y, 'vi-post').setOrigin(0.5, 1).setScale(VI_SCALE).setDepth(-1.5));
  for (const [k, x] of look.win || []) scene.add.image(x, FLOOR_Y - 30, `vi-${k}`).setOrigin(0.5, 0).setScale(VI_SCALE).setDepth(-1);
  return { walls, floors };
}

// draws one item into the scene: sprite, collision, light and the thing you can press E on
export function makeTex(scene, id) {
  const it = ITEMS[id], key = it?.img || `fz-${id}`;
  if (it && !it.img && !scene.textures.exists(key)) { const t = scene.textures.createCanvas(key, it.w, it.h); it.draw(t.getContext()); t.refresh(); }
  return key;
}
// pos = [x, yb] overrides where it stands. Returns a handle with destroy(), or false for an unknown id.
export function addItem(scene, id, pos) {
  const it = ITEMS[id]; if (!it) return false;
  const key = it.img || `fz-${id}`;
  if (!it.img && !scene.textures.exists(key)) { const t = scene.textures.createCanvas(key, it.w, it.h); it.draw(t.getContext()); t.refresh(); }
  let x, yb, img;
  const objs = [], undo = [];
  if (it.wall) { [x, yb] = it.wall; img = scene.add.image(x, yb, key).setOrigin(0.5, 0).setDepth(it.depth ?? -1); }
  else {
    [x, yb] = pos || it.at;
    img = scene.add.image(x, yb, key).setOrigin(0.5, 1).setDepth(it.rug ? -0.9 : (it.depth ?? yb));
    if (it.flip) img.setFlipX(true); // DEMO 2026-12-14
  }
  if (it.scale) img.setScale(it.scale); // REV2: Village crops are 1:1 copies shown at VI_SCALE
  objs.push(img);
  for (const [n, dx, dy] of it.over || []) objs.push(scene.add.image(x + dx, yb + dy, `vi-${n}`).setOrigin(0.5, 1).setScale(VI_SCALE).setDepth(img.depth + 0.05));
  if (it.solid) { const r = scene.solid(x - it.w / 2 + it.solid[0], yb - it.h + it.solid[1], it.solid[2], it.solid[3]); if (r) undo.push(() => scene.walls.remove(r, true, true)); }
  if (it.light) { const l = scene.lighting.add({ x, y: yb + (it.light.dy ?? -10), r: it.light.r, flicker: it.light.flicker, warm: it.light.warm }); undo.push(() => scene.lighting.remove(l)); }
  if (it.flame) {
    const fx = x - it.w / 2 + it.flame[0], fy = yb - it.h + it.flame[1];
    const a = scene.add.ellipse(fx, fy, 7, 10, 0xff9a30).setDepth(yb + 0.1), b = scene.add.ellipse(fx, fy + 1, 3, 6, 0xffe070).setDepth(yb + 0.2);
    const tw = scene.tweens.add({ targets: [a, b], scaleY: { from: 0.8, to: 1.2 }, scaleX: { from: 1.1, to: 0.85 }, duration: 160, yoyo: true, repeat: -1 });
    objs.push(a, b); undo.push(() => tw.stop());
  }
  if (it.target) { const t = { id: it.target.id, label: it.target.label, x, y: yb + 6, range: it.target.range, uid: pos && pos.length > 2 ? pos[2] : undefined }; scene.targets.push(t); undo.push(() => { const i = scene.targets.indexOf(t); if (i >= 0) scene.targets.splice(i, 1); }); }
  return { id, x, yb, destroy() { undo.forEach(f => f()); objs.forEach(o => o.destroy()); } };
}
