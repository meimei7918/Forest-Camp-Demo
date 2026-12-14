import { emit, listen, beginScope, endScope } from '../core/events.js';
import * as inv from '../core/inventory.js';
import { ITEMS } from '../core/inventory.js';
import { canKeep } from '../core/storage.js';
import { makeTextures } from './textures.js';
import { Butterflies, Birds, Animals, Fireflies, Pond } from './creatures.js';
import { Lighting } from './lighting.js';
import { weather, daylife, isNight, overlay, announce as announceWeather, setRegion as setWeatherRegion, regionWeather } from '../core/weather.js';
import { SnowFx } from './weatherfx.js'; // REV2 2026-12-14: regional / winter snowfall
import { Merchant } from './npc.js';
import { People } from './people.js';
import { LakeWorld } from './lakeworld.js';
import { SiteWorld } from './sites.js';
import { StorageHouse } from './storagehouse.js';
import { shadowOverlay, lightFog, SHADOW_REGION } from '../core/siteprod5.js';
import { Wind } from './fx.js';
import { clock, tick, persist } from '../core/clock.js';
import { rest } from './rest.js';
import * as worldState from '../core/world.js';
import { UserWorld } from './userworld.js';
import { OPEN_AT_LV0 } from '../core/decorcat.js';
import { respawnBonus, level as buildLevel } from '../ui/build.js';
import { LightGear } from './lightgear.js';
import { Monsters } from './monsters.js';
import { need as needPermit, waterPermit } from '../core/permit.js';
import { FRAME, DEF as FISH_D, waterOf, freeLeft, useFree, caught as dexAdd, freeMax } from '../core/fish.js';

// V2 Sprint 7.1: terrain prototypes are a separate map variant, loaded only in developer mode with ?dev=1&proto=s71 (Sprint 7.2: or s72)
// (tools/terrain/proto-s71.mjs). Without both flags the live map loads, unchanged.
const PROTO = (() => { try { const q = new URLSearchParams(location.search); return q.get('dev') === '1' && /^s7[123]$/.test(q.get('proto') || '') ? q.get('proto') : null; } catch { return null; } })();
const MAP = PROTO ? `assets/maps/proto-${PROTO}` : 'assets/maps/world';
const SPEED = 70;
const ZOOM = 2.5;
const REACH = 22; // interaction distance in world pixels
const SIZE_NAME = ['', '小', '中', '大'];
const TREE_NEED = [0, 2, 3, 5], ROCK_NEED = [0, 2, 3, 4], ROOT_HP = [0, 2, 3, 5];
import { plantDays, veinDays, SHAKES, unit, stream } from '../core/regrow.js'; // V2 Sprint 7: GDD regrowth timings; 7.4: seeded rolls
import { birdSheet, faunaNow, animalOk } from '../core/fauna.js';
import { calendar } from '../core/calendar.js'; // V2 Sprint 7.4: fauna by season
import { RoadWorld } from './roadplan.js';
import { BridgeLamps } from './bridgelamps.js';
const WOOD_BY_SIZE = [0, 1, 2, 3], STONE_BY_SIZE = [0, 1, 2, 3], ORE_BY_SIZE = [0, 0.6, 1, 1.5];
// what else a tree gives depends on where it grows; rocks carry more ore in the mountains
const TREE_BONUS = { SE: ['fruit', 0.6], NW: ['leaf', 0.8], SW: ['herb', 0.5], W: ['mushroom', 0.5], N: ['branch', 1], NE: ['branch', 1], E: ['berry', 0.5], S: ['fruit', 0.35], C: ['branch', 0.6] };
const ORE_BASE = { N: 0.45, NE: 0.35, W: 0.25, C: 0.2, E: 0.18, SW: 0.12, S: 0.12, SE: 0.12, NW: 0.12 };
// finishing a question from this pack speeds up what grows back
const BOOST_PACK = { 'html-css-1': 'tree', 'css-1': 'plant', 'javascript-1': 'rock', 'jquery-1': 'all' };
const HUT = { workshop: ['#a07c52', '#5f4636', '#7a8088'], guild: ['#b9ab8c', '#3f5f8a', '#8a8478'], farm: ['#a8664a', '#7a3a2a', '#c9a24a'] };
// which doors lead into which interior
const WORKSHOP_AT = [1972, 1170]; // V2 Sprint 6: workshop lot beside 雷恩 (his spot: 2040, 1230), north of the road; its front gap opens onto the road
const INTERIOR = { institute: 'institute', 'house:orchard': 'orchard', 'plot:workshop': 'workshop', 'plot:guild': 'guild', 'plot:farm': 'farm', storagehouse: 'storage' }; // storagehouse: V2 Sprint 6.1
const CLEAR_KEY = 'forest-camp.cleared';
// FC-FINAL-006: felled trees, broken rocks and taken stone piles, so a reload does not bring them back early (see saveResources)
const RES_KEY = 'forest-camp.resources', RES_V = 1, RES_MAX = 5000;
const LABELS = { workbench: '工作台（製作・練習）', chest: '寶箱', campfire: '營火（休息・存檔）', house: '小屋（進入）', institute: '研究所（進入）', board: '公告牌', bridge: '木橋工地', rockfall: '落石堵住的橋', mine: '礦坑', 'plot:workshop': '工坊', 'plot:guild': '公會', 'plot:farm': '農地', 'house:orchard': '果園小屋' };
import { Orchard } from './orchard.js';
import { CLIMB_PICKS } from './resources2.js'; // REV3
import { geologyOf, rockDrops, flatLayerOre, meanSizeFactor } from './geology.js'; // REV3: size = effort + quantity, geology = minerals
import { Resources2, bushSize } from './resources2.js'; // DEMO REV2 resources: fruit-tree species, bush sizes, decorative / thinned rocks
import { Chests } from './chests.js';
import { Survey } from './survey.js';
import { Stones } from './stones.js';
import { Island, extendMap } from './island.js';
import { VI } from './viart.js';
import { Remodel } from './remodel.js';
import { Outposts } from './outposts.js';
// DEMO 2026-12-14: the Phase 1 expedition camp (camp0.js) is no longer loaded; the expedition storyline was dropped
import { Trail } from './trail.js'; // V2 Phase 1 (D2): footprints on the TEMPORARY forest-edge trail to 花野
import { inTrail } from '../core/opening.js';
import { Well } from './well.js'; // FC-FINAL-009
import { specialty, oreBoost } from '../core/economy.js';
import { hutColors, state as rmState } from '../core/remodel.js';
import { Settle } from './settle.js';
import { ToolSwing } from './toolswing.js';
import { SeasonFx } from './seasonfx.js';
import { EquipWorld } from './equipworld.js'; // V2 Sprint 8B
import { weightedRoll, gatherBonus, weatherBonus } from '../core/season.js';
import { allowed as regionAllowed, grant as regionGrant } from '../core/regions.js';
import { planZones, suppress, summary as zoneSummary, buildZoneItems, REGION as ZONE_REGION } from './zones.js';
import { outposts as outpostSpots } from '../core/projects.js';
import { posOf as surveyPos } from '../core/survey.js';
import { STONES, posOf as stonePos } from '../core/stones.js';
import { buildHabitat, HAB, GROUND_W, GROUND_SUIT, PLANT_W, plantCat, fbm } from '../core/habitat.js'; // FC-FINAL-012
import { buildHabitatFx } from './habitatfx.js';
import { ViewCull } from './cull.js'; // FC-FINAL-014
import { tidyShore } from './tidy.js'; // FC-FINAL-015
import { decorBox, isObstacle } from './footprints.js'; // FC-FINAL-015B; isObstacle: Sprint 5 regression fix N1
import { mergeTerrain } from './terrain13.js'; // FC-FINAL-013
import { Discoveries } from './discover.js'; // FC-FINAL-013
import { buildProtect } from './protect.js'; // FC-FINAL-015C
import { preloadWater, buildAnimatedWater } from './water.js'; // DEMO REV2: animated, alpha-masked water pattern
const REGIONS = ['花野', '岩地礦場', '雪山', '暗影森林', '營地', '東谷湖', '沼澤', '南野', '果樹林', '星砂島'];
const SAVE_SPOTS = [{ id: 'campfire', label: '營火' }, { id: 'house', label: '小屋' }];
const UNSTICK_MS = 1300;
// FC-V1-001a-RB: the 花野 layer (zones.js) failed manual acceptance and is OFF. Internal switch only: no URL parameter, option or
// save turns it on. Setting it to true is NOT approval of the content: the candidate-terrain acceptance (the inactive
// move.zone-reach walk in tests/e2e/movement.e2e.cjs, strengthened) must come back in the same change.
const ZONE_LAYER = false;
const ORIGIN = { x: 0.5, y: 26 / 32 }; // feet position inside a 32x32 hero frame
const FADE_ALPHA = 0.35; // canopy transparency when the hero stands behind it
const CAMP = [1408, 960]; // where the original camp tile sits in the big world
const FISH = FRAME;
const TOOL_KEYS = { ONE: null, TWO: 'axe', THREE: 'pick', FOUR: 'rod' };
const SAVE_KEY = 'forest-camp.save';
const HOME_ANIMALS = [['sheep', 290, 290, 'sheep'], ['sheep', 300, 296, 'sheep_brown'], ['pig', 70, 212, 'pig']].map(([k, x, y, sk]) => [k, x + CAMP[0], y + CAMP[1], sk]);
const PLANT_TYPES_EXTRA = [{ kind: 'mushroom', label: '採蘑菇', tex: 'mushroom', h: 8 }, { kind: 'mushroom', label: '採一叢蘑菇', tex: 'mushroom-c', h: 10, n: 2, w: 0.2 }];
const GROUND_TYPES = [{ kind: 'stone', label: '撿石頭', tex: 'stone-s', h: 4, w: 0.6 }, { kind: 'stone', label: '撿大石頭', tex: 'stone-m', h: 6, w: 0.12, n: 2 }, { kind: 'mushroom', label: '採一叢蘑菇', tex: 'mushroom-c', h: 10, w: 0.04, n: 2 }, { kind: 'branch', label: '撿樹枝', tex: 'stick', h: 3, w: 0.25 }, { kind: 'mushroom', label: '採蘑菇', tex: 'mushroom', h: 8, w: 0.15 }];
const GRASS_ZONES = [[18, 168, 96, 232, 95], [262, 40, 392, 100, 95], [250, 262, 318, 318, 95]].map(([a, b, c, d, e]) => [a + CAMP[0], b + CAMP[1], c + CAMP[0], d + CAMP[1], e]); // tall-grass patches (x0, y0, x1, y1, px² per tuft)
// where the rotating ground pickups sit: [x0, y0, x1, y1, count, weights] — one block per region
const SPOT_ZONES = [[40, 40, 1000, 680, 14, { mushroom: 0.4, branch: 0.45, stone: 0.15 }], [1040, 60, 2280, 690, 18, { stone: 0.8, branch: 0.1, mushroom: 0.1 }], [2320, 40, 3300, 690, 14, { stone: 0.85, branch: 0.1, mushroom: 0.05 }],
  [40, 720, 1000, 1560, 22, { mushroom: 0.55, branch: 0.3, stone: 0.15 }], [CAMP[0] + 10, CAMP[1] + 10, CAMP[0] + 500, CAMP[1] + 340, 14, null], [2320, 720, 3300, 1560, 16, { stone: 0.5, branch: 0.3, mushroom: 0.2 }],
  [40, 1600, 1000, 2260, 16, { mushroom: 0.6, branch: 0.3, stone: 0.1 }], [1040, 1600, 2280, 2260, 16, null], [2320, 1600, 3300, 2260, 14, { branch: 0.45, mushroom: 0.35, stone: 0.2 }]];
const REED_REGIONS = [5, 6]; // FC-FINAL-012: 東谷湖 and 沼澤, where reeds were already the regional specialty
const rnd = (a, b) => a + Math.random() * (b - a);
const roll = table => { let r = Math.random(); for (const [k, p] of table) { if (r < p) return k; r -= p; } return table[0][0]; };

export class CampScene extends Phaser.Scene {
  constructor() { super('camp'); }

  preload() {
    this.load.json('camp', `${MAP}/world.json`);
    this.load.json('fc013', `${MAP}/fc013-terrain.json`); // FC-FINAL-013 generated landscape (optional)
    this.load.json('minerals', `${MAP}/minerals.json`); // FC-FINAL-016 rocky-region mineral layer (optional; tools/terrain/minerals-fc016.mjs)
    this.load.json('res2', `${MAP}/resources-rev2.json`); // DEMO REV2 resource layer (optional; tools/demo/resources-rev2.mjs)
    this.load.image('ground', `${MAP}/ground.png`);
    this.load.image('atlas', `${MAP}/atlas.png`);
    this.load.image('mist', `${MAP}/mist.png`);
    this.load.image('pier-deck', `${MAP}/pier-deck.png`); // FC-FINAL-016: the island crossing, drawn once it is built
    for (const k of ['fisher', 'abandoned', 'abandoned2', 'mine', 'florist', 'beekeeper', 'farmhouse', 'mill', 'wizard', 'herbalist', 'guard', 'storage', 'hunter', 'stable', 'mapmaker', 'fortune']) this.load.image(`bld-r-${k}`, `assets/art/village/regional/${k}.png`); // Sprint 6: hunter = ranger cabin, stable = caravan stop (Tiny Village, unmodified, trimmed)
    for (const k of ['wizard', 'knight', 'tavernA', 'peasant', 'rogue']) for (const a of ['idle', 'walk']) { const pc = { wizard: [32, 64], knight: [32, 64], rogue: [32, 64] }[k] || [64, 64], fs = a === 'idle' ? pc[0] : pc[1]; this.load.spritesheet(`pc-${k}-${a}`, `assets/art/npc/pc/${k}_${a}.png`, { frameWidth: fs, frameHeight: fs }); } // V2 Sprint 5 residents (Pixel Crawler)
    this.load.json('heroacts', 'assets/art/hero/actions.json');
    this.load.once('filecomplete-json-heroacts', (k, t, data) => { for (const [tool, def] of Object.entries(data || {})) this.load.spritesheet(`act_${tool}`, def.file, { frameWidth: 32, frameHeight: 32 }); });
    this.load.spritesheet('idle', 'assets/art/hero/idle.png', { frameWidth: 32, frameHeight: 32 });
    this.load.spritesheet('walk', 'assets/art/hero/walk.png', { frameWidth: 32, frameHeight: 32 });
    for (const skin of ['sheep', 'sheep_brown', 'sheep_black', 'sheep_cream', 'pig', 'pig_brown', 'pig_black', 'pig_tan']) {
      this.load.spritesheet(skin, `assets/art/animals/${skin}.png`, { frameWidth: 40, frameHeight: 32 });
    }
    this.load.spritesheet('npc-idle', 'assets/art/npc/hao_idle.png', { frameWidth: 32, frameHeight: 32 });
    for (const [k, f] of Object.entries({ slime: 'slime', mush: 'mush', rock: 'rock', ghost: 'ghost', snail: 'snail' })) this.load.spritesheet(`mon-${k}`, `assets/art/monster/${f}.png`, { frameWidth: { slime: 44, mush: 32, rock: 32, ghost: 44, snail: 38 }[k], frameHeight: { slime: 30, mush: 32, rock: 28, ghost: 30, snail: 24 }[k] });
    // V2 Sprint 3: 石恩 (miner) has no own sprite yet; he temporarily uses 老周's sheet (asset decision pending)
    // V2 Sprint 4 residents: PLACEHOLDER looks (existing NPC sheets) until the user picks from tools/reports/V2-SPRINT/NPC-ASSET-SHEET.png
    for (const [id, from] of [['botanist', 'wan1'], ['beekeeper', 'qi'], ['farmer', 'ren'], ['miller', 'yan']]) { this.load.spritesheet(`npc-${id}`, `assets/art/npc/${from}_idle.png`, { frameWidth: 32, frameHeight: 32 }); this.load.spritesheet(`npcw-${id}`, `assets/art/npc/${from}_walk.png`, { frameWidth: 32, frameHeight: 32 }); }
    // 石恩 (miner): Pixel Crawler Rogue since Sprint 5 (people.js PC_LOOK). Rollback: restore the wan2 sheet lines below and drop PC_LOOK.miner.
    // this.load.spritesheet('npc-miner', 'assets/art/npc/wan2_idle.png', { frameWidth: 32, frameHeight: 32 }); this.load.spritesheet('npcw-miner', 'assets/art/npc/wan2_walk.png', { frameWidth: 32, frameHeight: 32 });
    for (const id of ['lia', 'ellis', 'ren', 'nora', 'wan1', 'wan2', 'yan', 'qi', 'fisher']) {
      this.load.spritesheet(`npc-${id}`, `assets/art/npc/${id}_idle.png`, { frameWidth: 32, frameHeight: 32 });
      this.load.spritesheet(`npcw-${id}`, `assets/art/npc/${id}_walk.png`, { frameWidth: 32, frameHeight: 32 });
    }
    this.load.spritesheet('fish', 'assets/art/fish/fish.png', { frameWidth: 16, frameHeight: 16 });
    this.load.spritesheet('fire', 'assets/art/campfire.png', { frameWidth: 16, frameHeight: 16 });
    for (const [k, f] of [['stone-s', 'stone_s'], ['stone-m', 'stone_m'], ['mushroom', 'mushroom_s'], ['mushroom-c', 'mushroom_c']]) this.load.image(k, `assets/art/forest/${f}.png`);
    this.load.spritesheet('portal', 'assets/art/forest/portal.png', { frameWidth: 192, frameHeight: 112 });
    // V2 Sprint 5: the chest-*.png images (cut from Mana Seed 'treasure chests', whose NO-AI notice excludes this AI-assisted project)
    // are no longer loaded; world/chests.js draws its own procedural chests when the textures are missing. Files: private/quarantine/.
    for (const k of ['stone-new', 'stone-got', 'isle-pillar', 'angel-l', 'angel-r']) this.load.image(k, `assets/art/props/${k}.png`);
    for (const k of ['survey-fly', 'survey-got-fly']) this.load.spritesheet(k, `assets/art/props/${k}.png`, { frameWidth: 18, frameHeight: 74 });
    for (let i = 0; i < 9; i++) this.load.image(`bsh${i}`, `assets/art/birds/b${i}.png`);
    this.load.spritesheet('duck', 'assets/art/animals/duck.png', { frameWidth: 32, frameHeight: 32 });
    this.load.image('sign-post', 'assets/art/props/sign-post.png'); // REV2: Serene Village signpost (CC BY 4.0, credit in LICENSES.md)
    for (let i = 1; i <= 4; i++) this.load.spritesheet(`epic-chest${i}`, `assets/art/chest/epic-chest${i}-open.png`, { frameWidth: 32, frameHeight: 28 }); // REV2: EPIC Village chests
    this.load.image('water', 'assets/art/forest/water.png');
    preloadWater(this); // DEMO REV2
    this.load.spritesheet('wfcur', 'assets/art/forest/wf_cur.png', { frameWidth: 26, frameHeight: 44 });
    for (const k of ['home0', 'home1', 'home2', 'workshop1', 'workshop2', 'guild1', 'guild2', 'farm1', 'farm2']) for (const c of ['red', 'green', 'blue']) this.load.image(`bld-${k}-${c}`, `assets/art/village/${k}-${c}.png`);
    for (const k of ['institute', 'orchard']) this.load.image(`bld-${k}`, `assets/art/village/${k}.png`);
    for (const n of Object.keys(VI)) this.load.image(`vi-${n}`, `assets/art/interior/vi/x1/${n}.png`); // REV2: 1:1 Village crops (tools/demo/crop-vi.mjs), shown at VI_SCALE
    for (const n of ['bed', 'stove', 'table_round', 'chair_side', 'chair_back', 'window', 'door', 'rug', 'plant', 'plant2', 'chest', 'floor', 'wall', 'forge_brick', 'forge_stone', 'shelf_wide', 'wardrobe_tall', 'board_chalk', 'board_quest', 'head_bear', 'head_wolf', 'table_long', 'bench', 'barrel', 'cabinet_glass', 'rug_dark', 'rug_straw', 'flower_pot']) this.load.image(`pcx-${n}`, `assets/art/interior/pcx/${n}.png`); // DEMO 2026-12-14: Pixel Crawler cabin set
    for (const n of ['bed', 'bed_bunk', 'wardrobe', 'table_small', 'table_long', 'counter_glass', 'counter_lab', 'rack', 'cabinet_green', 'scarecrow', 'pillow', 'chandelier', 'banner_blue', 'banner_green', 'banner_red']) this.load.image(`pcf-${n}`, `assets/art/interior/pcf/${n}.png`);
    for (const n of ['wall', 'floor', 'rug', 'table', 'stove', 'chair_f', 'chair_l', 'chair_r', 'chair_b', 'plant', 'table_s', 'candles', 'pic1', 'pic2', 'pic3', 'rose', 'shelf']) {
      this.load.image(`in-${n}`, `assets/art/interior/${n}.png`);
    }
  }

  // V2 Sprint 6.1: every camp:* listener added while the world is built belongs to this scene run and is removed on shutdown
  create() {
    const offs = []; beginScope(offs);
    // V2 Sprint 6.1: drawn (canvas) textures are global; on a scene restart the world draws them again, so a key already in
    // use is replaced instead of failing (the old run's images are gone by then)
    const tx = this.textures; if (!tx.fcReplace) { const make = tx.createCanvas.bind(tx); tx.createCanvas = (key, w, h) => { if (key && tx.exists(key)) tx.remove(key); return make(key, w, h); }; tx.fcReplace = true; }
    this.events.once('shutdown', () => { offs.forEach(off => off()); offs.length = 0; });
    try { this.createWorld(); } finally { endScope(); }
  }

  createWorld() {
    const map = this.map = this.cache.json.get('camp');
    // V2 Sprint 6: the formal workshop lot moves next to 雷恩's forge (GDD: 正式工坊在雷恩的位置；工作台留在營地中央做基本製作).
    // Only this lot's position changes; its id, interior and saved level are unchanged. Old spot: (1462, 952).
    { const w = map.objects.find(o => o.tag === 'plot:workshop'); if (w && w.x === 1462 && w.yb === 952) { w.x = WORKSHOP_AT[0]; w.yb = WORKSHOP_AT[1]; } }
    extendMap(map);
    // FC-FINAL-012/013: habitats come from the ORIGINAL world, then the generated landscape joins the map objects
    this.habitat = map.__habitat ||= buildHabitat(map);
    this.protect = buildProtect(map); // FC-FINAL-015C: ramps, ladder, footbridges and gate sites stay clear of anything spawned
    this.terrain13 = mergeTerrain(map, this.cache.json.get('fc013'));
    makeTextures(this);
    this.makeFrames(map);
    this.add.image(0, 0, 'ground').setOrigin(0).setDepth(-1);
    this.textures.get('mist').setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.add.image(0, 0, 'mist').setOrigin(0).setScale(4).setDepth(9970);
    this.region = -1;
    this.physics.world.setBounds(0, 0, map.width, map.worldH);
    this.buildWalls(map);
    this.buildObjects(map);
    this.loadResources();
    this.buildZones(map);
    this.buildHero(map);
    this.buildGrass(map);
    this.buildSpots();
    this.cameras.main.setBounds(0, 0, map.width, map.worldH).setZoom(ZOOM).startFollow(this.hero, true, 0.12, 0.12);
    this.wind = new Wind(this, map.width, map.height);
    // V2 Sprint 7 (GDD 動物): butterflies only over dry flower / grass / forest-edge ground, never from a spot in the water
    const BF_HAB = ['meadow', 'flower', 'glade', 'edge', 'orchard', 'camp', 'forest'], habK = (x, y) => (this.habitat ? HAB[this.habitat.at(x, y)].key : null);
    const spots = this.flowers.filter(f => !this.waterAt(f.cx, f.cy) && !this.waterAt(f.cx, f.cy - 8) && (!this.habitat || BF_HAB.includes(habK(f.cx, f.cy)))).map(f => ({ x: f.cx, y: f.cy }));
    this.butterflies = new Butterflies(this, spots.length ? spots : [{ x: CAMP[0] + 240, y: CAMP[1] + 220 }], 16);
    const tall = this.trees.filter(t => t.o.h >= 61 && t.o.yb - t.o.h * 0.62 > 14);
    const tops = tall.filter((t, i) => i % Math.max(1, Math.floor(tall.length / 70)) === 0).map(t => ({ x: t.img.x + rnd(-8, 8), y: t.img.y - t.o.h * 0.62, base: t.o.yb, depth: t.o.yb, sp: birdSheet(Math.max(0, ['NW', 'N', 'NE', 'W', 'C', 'E', 'SW', 'S', 'SE'].indexOf(t.o.r))) }));
    this.birds = new Birds(this, tops, this.hero, GRASS_ZONES);
    const herd = (map.spawns.animals || []).map(([x, y, r, kind, skin]) => ({ kind, skin, ...this.drySpot(x, y) })); // FC-FINAL-015: dry footing
    this.animals = new Animals(this, [...HOME_ANIMALS.map(([kind, x, y, skin]) => ({ kind, skin, ...this.drySpot(x, y) })), ...herd].filter(a => animalOk(a.kind))); // REV2: provenance gate
    this.pond = new Pond(this, animalOk('duck') ? map.spawns.ducks || [] : [], map.spawns.frogs || []); // REV2: provenance gate
    this.buildLights();
    this.gear = new LightGear(this);
    this.bridgeLamps = new BridgeLamps(this, this.gear); // V2 Sprint 7: lamp mounts at the bridge heads
    this.fireflies = new Fireflies(this, this.waterEdges()); // after buildLights: it makes the 'light' texture
    this.buildWeather();
    this.merchant = new Merchant(this);
    this.people = new People(this);
    this.lake = new LakeWorld(this); // FC-FINAL-016: East Valley Lake story sites and the 繪石族 discoveries
    this.regional = new SiteWorld(this); // V2 regional development sites (was this.sites in Sprint 3, which clobbered the gate sites below)
    // FC-FINAL-016: ore deposits glint now and then (procedural spark, only for deposits on screen)
    this.time.addEvent({ delay: 1400, loop: true, callback: () => {
      const v = this.cameras.main.worldView, list = this.rocks.filter(r => r.vein && v.contains(r.x, r.y - 8)); if (!list.length) return;
      const r = list[Math.floor(Math.random() * list.length)], w = r.img.width;
      const g = this.add.image(r.img.x + 4 + Math.random() * Math.max(1, w - 8), r.y - 4 - Math.random() * Math.min(14, r.img.height - 4), 'spark').setDepth(r.o.yb + 1).setTint(0xfff2b0).setAlpha(0);
      this.tweens.add({ targets: g, alpha: { from: 0, to: 1 }, scale: { from: 0.6, to: 1.4 }, duration: 260, yoyo: true, onComplete: () => g.destroy() });
    } });
    // V2 Sprint 7.4 (WORLD-046): grass tufts and cattails appear both as gatherables and as decoration with the same picture. A
    // gatherable one close to the hero (64 px) glints faintly now and then, so the two can be told apart without recolouring art.
    this.time.addEvent({ delay: 1600, loop: true, callback: () => {
      const h = this.hero; if (!h || this.locked) return;
      const list = (this.plantSpots || []).filter(p => !p.decor && !p.gone && (p.cat === 'grass' || p.cat === 'cattail') && Math.abs(p.cx - h.x) < 64 && Math.abs(p.cy - h.y) < 64);
      if (!list.length) return; const p = list[Math.floor(Math.random() * list.length)];
      const g = this.add.image(p.cx + (Math.random() * 6 - 3), p.cy - 3 - Math.random() * Math.max(2, (p.o?.h || 8) - 4), 'spark').setDepth(p.cy + 1).setTint(0xe8ffd8).setAlpha(0).setScale(0.5);
      this.tweens.add({ targets: g, alpha: { from: 0, to: 0.85 }, scale: { from: 0.4, to: 0.9 }, duration: 240, yoyo: true, onComplete: () => g.destroy() });
    } });
    this.monsters = new Monsters(this);
    this.orchard = new Orchard(this);
    this.island = new Island(this);
    this.chests = new Chests(this);
    this.storeHouse = new StorageHouse(this); // V2 Sprint 6: player-placed storage house
    this.roadWorld = new RoadWorld(this); // V2 Sprint 7: secondary roads (core/roads.js) and road planning
    try { this.discover = new Discoveries(this); } catch (e) { console.warn('[discover] skipped', e); } // FC-FINAL-013 野外發現
    this.survey = new Survey(this);
    this.stones = new Stones(this);
    this.settle = new Settle(this);
    this.remodel = new Remodel(this);
    this.outposts = new Outposts(this);
    // DEMO 2026-12-14: no expedition camp (was: new Camp0(this))
    try { this.trail = new Trail(this); } catch (e) { console.warn('[trail] skipped', e); } // V2 Phase 1 (D2)
    this.well = new Well(this); // FC-FINAL-009: the well at its planned site, once built
    try { this.habitatFx = buildHabitatFx(this, this.habitat); } catch (e) { console.warn('[habitat] ground cover skipped', e); } // decorative only
    // V2 Sprint 6: the moved workshop lot starts clear (flowers, bushes and ground decoration inside its fence are not drawn)
    { const w = map.objects.find(o => o.tag === 'plot:workshop'); if (w) this.regional.clearRect([w.x - 14, w.yb - w.h + 18, w.x + w.w + 14, w.yb + 6], ['bush', 'flower', 'herb', 'mushroom', 'stones', 'stump']); }
    try { this.discover?.uncover(); } catch (e) { /* only cosmetic */ } // FC-FINAL-014: the ground cover above is laid out after the first roll
    try { this.shoreTidy = tidyShore(this); } catch (e) { /* only cosmetic */ } // FC-FINAL-015: nothing standing in the water or on a bridge deck
    if (/[?&]coll\b/.test(location.search)) import('./colldebug.js').then(m => { this.collDebug = m.drawCollision(this); }).catch(() => {}); // FC-FINAL-015B: developer-only collision overlay
    try { this.viewCull = new ViewCull(this); } catch (e) { this.viewCull = null; } // FC-FINAL-014: skip drawing off-screen images
    this.swing = new ToolSwing(this);
    this.seasonFx = new SeasonFx(this); this.snowFx = new SnowFx(this);
    this.speedMul = 1;
    this.userWorld = new UserWorld(this);
    this.hint = this.add.text(0, 0, 'E', { fontFamily: '"Noto Sans TC", sans-serif', fontSize: '6px', color: '#fff', backgroundColor: '#000b', padding: { x: 2, y: 1 } })
      .setOrigin(0.5, 1).setDepth(9999).setResolution(4).setVisible(false);
    this.signTip = this.add.text(0, 0, '', { fontFamily: '"Noto Sans TC", sans-serif', fontSize: '7px', color: '#3a2a14', backgroundColor: '#f4ecd6', padding: { x: 3, y: 2 } })
      .setOrigin(0.5, 1).setDepth(9999).setResolution(4).setVisible(false);
    this.keys = this.input.keyboard.addKeys({
      pano: 'V', up: 'W', down: 'S', left: 'A', right: 'D', up2: 'UP', down2: 'DOWN', left2: 'LEFT', right2: 'RIGHT', act: 'E', climb: 'C', lantern: 'L', unstick: 'R', lamp: 'F', torch: 'T',
    });
    for (const [k, tool] of Object.entries(TOOL_KEYS)) this.input.keyboard.on(`keydown-${k}`, () => this.setTool(tool));
    this.locked = false; this.pano = false; this.tool = null; this.climbing = null; this.fishing = null;
    this.felled ||= []; this.mined ||= []; // FC-FINAL-006: loadResources() fills these earlier in create(); do not wipe them
    listen('camp:lock', e => { this.locked = !!e.detail.on; });
    listen('camp:settool', e => this.setTool(e.detail.tool));
    listen('camp:fishresult', e => this.finishFish(!!e.detail.ok));
    listen('camp:rest', e => this.restAt(e.detail.mode));
    listen('camp:newday', () => this.onNewDay());
    listen('camp:challenge', e => this.learnBoost(e.detail));
    listen('camp:savegame', () => this.saveGame(false));
    // V2 Sprint 7.4: Phaser keeps this.events across scene.restart(), so a handler added here must go at shutdown (it piled up)
    const onResume = () => { this.input.keyboard.resetKeys(); this.locked = false; };
    this.events.on('resume', onResume); this.events.once('shutdown', () => this.events.off('resume', onResume));
    this.unstickT = 0; this.stuckT = 0; this.stuckHint = 0;
    this.applyGates(false);
    this.drawBuildings();
    listen('camp:build', () => this.drawBuildings());
    listen('camp:remodel', () => this.drawBuildings());
    listen('camp:gate', e => { this.openGate(e.detail.id, true); if (e.detail.id === 'bridge') { this.merchant.checkAt = 0; this.merchant.follow(0); } }); // FC-FINAL-017: moves only if 果樹林 is open to the player
    listen('camp:teleport', e => this.teleportTo(e.detail));
    this.loadGame();
    announceWeather();
    inv.add('_', 0); // announce stored inventory to the HUD
    emit('tools', { tools: inv.ownedTools() });
    tick(0);
  }

  // every sprite lives in one atlas; give each its own small texture so the rest of the code can use plain keys
  makeFrames(map) {
    const atlas = this.textures.get('atlas');
    for (const [name, [x, y, w, h]] of Object.entries(map.frames)) atlas.add(name, 0, x, y, w, h);
  }

  // every map sprite is a frame of the one atlas texture, so the whole forest draws in a handful of batches
  setTex(img, key) { return this.map.frames[key] ? img.setTexture('atlas', key) : img.setTexture(key); }

  buildWalls(map) {
    this.walls = this.physics.add.staticGroup();
    this.solid = (x0, y0, x1, y1) => {
      const r = this.add.rectangle((x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0).setVisible(false);
      this.physics.add.existing(r, true);
      this.walls.add(r);
      return r;
    };
    const T = map.tile; // terrain grid (water, cliffs): runs merged across rows into as few rectangles as possible
    let open = new Map();
    const flush = (keep) => { for (const [k, r] of open) if (!keep || !keep.has(k)) this.solid(r.x0 * T, r.y0 * T, r.x1 * T, (r.y1 + 1) * T); };
    map.grid.forEach((row, ty) => {
      const cur = new Map();
      for (let tx = 0; tx < row.length;) {
        if (row[tx] === '0' || row[tx] === 'b') { tx++; continue; }
        let e = tx; while (e < row.length && row[e] !== '0' && row[e] !== 'b') e++;
        const k = `${tx}-${e}`, prev = open.get(k);
        cur.set(k, prev ? { ...prev, y1: ty } : { x0: tx, x1: e, y0: ty, y1: ty });
        tx = e;
      }
      for (const [k, r] of open) if (!cur.has(k)) this.solid(r.x0 * T, r.y0 * T, r.x1 * T, (r.y1 + 1) * T);
      open = cur;
    });
    flush(null);
    // bridge sites stay solid until their gate opens
    this.sites = { bridge: [], pass: [], pier: [] };
    for (const [id, g] of Object.entries(map.gates)) {
      for (const site of g.sites) {
        if (!site.cells.length) continue;
        const rs = site.cells.map(c => c[0]), cs = site.cells.map(c => c[1]);
        const rect = this.solid(Math.min(...cs) * T, Math.min(...rs) * T, (Math.max(...cs) + 1) * T, (Math.max(...rs) + 1) * T);
        const img = g.visibleClosed && g.sprite ? this.add.image(site.x, site.y, 'atlas', g.sprite).setOrigin(0).setDepth(1) : null;
        (this.sites[id] ||= []).push({ site, rect, img });
      }
    }
  }

  buildObjects(map) {
    { const ml = this.cache.json.get('minerals'); this.minerals = new Map([...(ml?.rocks || []), ...(ml?.piles || [])].map(e => [`${e.x},${e.yb}`, e])); } // FC-FINAL-016
    this.targets = []; this.trees = []; this.rocks = []; this.flowers = []; this.plantSpots = []; this.stumps = []; this.signs = []; this.fireObj = null; this.lanterns = []; this.gateObjs = { pass: [] };
    this.coll = new Map(); // 32px buckets of collision boxes, for blocked()
    const bucket = (r) => { for (let i = Math.floor(r[0] / 32); i <= Math.floor(r[2] / 32); i++) for (let j = Math.floor(r[1] / 32); j <= Math.floor(r[3] / 32); j++) { const k = i + ',' + j; (this.coll.get(k) || this.coll.set(k, []).get(k)).push(r); } };
    this.bucketBox = bucket;
    this.unbucket = (r) => { for (let i = Math.floor(r[0] / 32); i <= Math.floor(r[2] / 32); i++) for (let j = Math.floor(r[1] / 32); j <= Math.floor(r[3] / 32); j++) { const l = this.coll.get(i + ',' + j); if (l && l.includes(r)) l.splice(l.indexOf(r), 1); } };
    this.clearedKeys = new Set(); this.cleared = [];
    try { for (const k of JSON.parse(localStorage.getItem(CLEAR_KEY) || '[]')) this.clearedKeys.add(k); } catch (e) { /* first run */ }
    if (!this.anims.exists('portal')) this.anims.create({ key: 'portal', frames: this.anims.generateFrameNumbers('portal', { start: 6, end: 16 }), frameRate: 7, repeat: -1, yoyo: true });
    this.res2 = new Resources2(this, this.cache.json.get('res2')); // DEMO REV2
    for (const o of map.objects) {
      if (this.res2.skip(o)) continue; // DEMO REV2: thinned rocky-region pebbles are not built at all
      const cx = o.x + o.w / 2, k = o.kind;
      if ((k === 'tree' || k === 'stump') && this.clearedKeys.has(this.rootKey(o))) { this.addSoil(cx, o.yb); continue; }
      if (k === 'tree') { this.addTree(o); if (o.collide) bucket(o.collide); continue; }
      const img = o.tag === 'sign' && this.textures.exists('sign-post') ? this.add.image(cx, o.yb, 'sign-post').setOrigin(0.5, 1).setDepth(o.yb) // REV2: Serene Village signpost (CC BY 4.0) instead of the PIL-drawn board
        : this.add.image(o.x, o.yb, 'atlas', o.sprite).setOrigin(0, 1).setDepth(o.yb);
      const rect = o.collide ? this.solid(...o.collide) : null;
      if (o.collide && !o.gate) bucket(o.collide);
      if (o.tag?.startsWith('plot:')) { // an empty lot is part of the ground (under people and trees); only its fence is solid, with a gap in the front
        img.setDepth(1);
        const top = o.yb - o.h;
        for (const [a, b, c, d] of [[4, 22, 101, 34], [4, 34, 9, 86], [96, 34, 101, 86], [4, 74, 25, 86], [64, 74, 101, 86]]) { const r = [o.x + a, top + b, o.x + c, top + d]; this.solid(...r); bucket(r); }
      }
      if (o.tag === 'house') this.houseObj = { img, o };
      if (o.tag === 'institute' || o.tag === 'house:orchard') img.setTexture(`bld-${o.tag === 'institute' ? 'institute' : 'orchard'}`).setOrigin(0.5, 1).setPosition(cx, o.yb);
      if (o.gate) { this.gateObjs[o.gate].push({ img, rect }); continue; }
      if (o.tag === 'campfire') { this.fireObj = o; img.destroy(); continue; }
      if (o.tag?.startsWith('cave:')) { // the cave mouths are animated portals set in a rock mound (Resurrected RPG)
        img.destroy();
        const pi = this.add.sprite(cx, o.yb + 2, 'portal').setOrigin(0.5, 1).setDepth(o.yb).play('portal');
        this.targets.push({ kind: 'tag', id: o.tag, label: '洞穴入口', x: cx, y: o.yb - 4, range: REACH }); continue;
      }
      if (o.tag === 'bench2') continue;
      if (o.tag === 'sign') { this.signs.push({ text: o.label, x: cx, y: o.yb - 4, range: 36, o }); continue; }
      if (o.tag && !o.label && !LABELS[o.tag]) continue; // FC-FINAL-014: lamp posts and carts are scenery; as targets they showed 「E undefined」 and did nothing
      if (o.tag) { this.targets.push({ kind: 'tag', id: o.tag, label: o.tag.startsWith('cave:') ? '洞穴入口' : (o.label || LABELS[o.tag]), x: cx, y: o.yb - 4, range: REACH }); continue; }
      if (k === 'rock' || k === 'crystal') { if (!this.res2.isDecor(o)) this.addRock(o, img, rect); continue; } // DEMO REV2: decorative boulders stay solid, no target
      if (k === 'stones') { this.mineralLook(o, img); this.targets.push({ kind: 'stones', img, rect, o, x: cx, y: o.yb - 4, range: 20, label: '撿石頭' }); continue; }
      if (k === 'stump') { const st = { kind: 'stump', img, rect, o, size: this.sizeOf({ h: o.h * 2.4 }), x: cx, y: o.yb - 3, range: 18, label: '樹墩' }; this.stumps.push(st); this.targets.push(st); continue; }
      if (k === 'bush') { this.targets.push({ kind: 'bush', img, rect, size: bushSize(o), o, x: cx, y: o.yb - 3, range: 20, cool: 0, label: '翻找灌木' }); continue; }
      if (k === 'flower' || k === 'herb' || k === 'reed' || k === 'mush') {
        const kind = k === 'flower' ? 'flower' : k === 'mush' ? 'mushroom' : 'herb';
        const f = { n: kind === 'mushroom' ? (o.tier || 1) : 1, kind, img, o, x: cx, y: o.yb - 2, cx, cy: o.yb, range: 14, label: kind === 'flower' ? '採花' : kind === 'mushroom' ? '採蘑菇' : '採香草', pool: 'plant', tex: o.sprite };
        if (kind === 'flower') this.flowers.push(f);
        this.plantSpots.push(f); this.targets.push(f);
      }
    }
    for (const e of map.extra || []) this.targets.push({ kind: 'tag', id: e.tag, label: e.label, x: e.x, y: e.y, range: 30 });
    this.makeFire();
    this.buildWater();
    for (const [dx, dy, fr, solid] of map.decor || []) { // regional flowers, ruins and dead trees (tools/swap_forest.py)
      this.add.image(dx, dy, 'atlas', fr).setOrigin(0.5, 1).setDepth(dy);
      if (solid && isObstacle(fr)) { const r = decorBox(dx, dy, fr); this.solid(...r); bucket(r); } // FC-FINAL-015B: per-sprite ground footprint; N1 fix: low plants are never walls
    }
    this.buildWaterfalls(map.cascades || []);
  }

  // FC-V1-001a: the 花野 exploration layer (groves, boulders, routes; see zones.js). Planned from world.json only, nothing
  // saved; if anything goes wrong the map stays exactly as before. While ZONE_LAYER is off nothing is planned, built, bucketed
  // or read from the save: `disabled: true` marks that state, so a planner failure (`disabled: false`) never looks like it.
  buildZones(map) {
    if (!ZONE_LAYER) { this.zones = { ok: false, disabled: true, reason: 'disabled', routes: [], slots: [], items: [] }; return; }
    try {
      const plan = planZones(map), kept = suppress(plan, this.zoneHolds());
      const items = plan.ok ? buildZoneItems(this, kept.keep) : [];
      this.zones = { ok: plan.ok, disabled: false, reason: plan.reason, routes: plan.routes, slots: plan.slots, items, dropped: kept.dropped, summary: zoneSummary(plan) };
    } catch (e) {
      this.zones = { ok: false, disabled: false, reason: 'error', routes: [], slots: [], items: [] };
    }
  }

  // places in 花野 the save already knows (hero, outpost, survey flag, tablets): obstacles there are left out; the save is not changed
  zoneHolds() {
    const pts = [];
    try { const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); if (s?.hero) pts.push({ x: +s.hero.x, y: +s.hero.y, r: 14 }); } catch (e) { /* no save */ }
    const op = outpostSpots()?.[ZONE_REGION]; if (Array.isArray(op)) pts.push({ x: +op[0], y: +op[1], r: 40 });
    const sv = surveyPos(ZONE_REGION); if (Array.isArray(sv)) pts.push({ x: +sv[0], y: +sv[1], r: 30 });
    STONES.forEach((st, i) => { const p = st.reg === ZONE_REGION ? stonePos(i) : null; if (Array.isArray(p)) pts.push({ x: +p[0], y: +p[1], r: 30 }); });
    return pts;
  }

  // trees and rocks come in three sizes: bigger ones take more swings and give more
  sizeOf(o) { return o.h > 120 ? 3 : o.h > 70 ? 2 : 1; }

  // the four waterfalls painted into the ground get ForgottenMemories falling water on top (see tools/restyle_ground.py for where they are)
  buildWaterfalls(list) {
    if (!this.anims.exists('wfall')) this.anims.create({ key: 'wfall', frames: this.anims.generateFrameNumbers('wfcur', { start: 0, end: 5 }), frameRate: 6, repeat: -1 });
    this.waterfalls = [];
    for (const [cx, y0, w, h] of list) {
      const sp = this.add.sprite(cx, y0, 'wfcur').setOrigin(0.5, 0).setDepth(2).play('wfall');
      sp.setDisplaySize(w, h);
      this.waterfalls.push({ x: cx, y: y0 + h });
    }
  }

  // the lakes flow: whole 32px blocks of open water are overlaid with a slowly drifting ForgottenMemories water texture (shorelines stay painted)
  buildWater() {
    // FC-FINAL-015: the 32px blocks below did not follow the painted shorelines: their straight edges showed as bright rectangles
    // and covered painted land (the lake island, docks, lily pads). Now ONE drifting water layer is clipped to the water actually
    // painted in ground.png (blue-ish pixels next to grid water), so the animation stops exactly at the shore.
    try { if (this.buildWaterMasked()) { buildAnimatedWater(this); return; } } catch (e) { /* fall back to the blocks */ } // DEMO REV2: water.js (never throws)
    const g = this.map.grid, rows = Math.min(g.length, 286), tiles = [];
    const full = (bx, by) => { for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (g[by * 4 + j]?.[bx * 4 + i] !== 'w') return false; return true; };
    for (let by = 0; by * 4 + 4 <= rows; by++) {
      let bx = 0;
      while (bx * 4 < g[0].length) {
        if (!full(bx, by)) { bx++; continue; }
        let n = 1; while (full(bx + n, by)) n++;
        tiles.push(this.add.tileSprite(bx * 32, by * 32, n * 32, 32, 'water').setOrigin(0).setDepth(0.2));
        bx += n;
      }
    }
    this.waterTiles = tiles;
  }

  buildWaterMasked() {
    const g = this.map.grid, T = this.map.tile, GW = g[0].length, GH = Math.min(g.length, 286), W = GW * T, H = GH * T;
    const near = new Uint8Array(GW * GH);
    for (let ty = 0; ty < GH; ty++) for (let tx = 0; tx < GW; tx++) if (g[ty][tx] === 'w' || g[ty][tx] === 'b') // FC-FINAL-016: 'b' too (the unbuilt lake crossing is open water; planks fail the colour test)
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const a = tx + i, b = ty + j; if (a >= 0 && b >= 0 && a < GW && b < GH) near[b * GW + a] = 1; }
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(this.textures.get('ground').getSourceImage(), 0, 0);
    const img = cx.getImageData(0, 0, W, H), d = img.data, wet = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) {
      const row = Math.floor(y / T) * GW;
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4, isWet = near[row + Math.floor(x / T)] && d[i + 2] > d[i] + 30 && d[i + 2] >= d[i + 1] - 4 && d[i] < 130; // (same test as tools/terrain/reconcile-water.mjs; r < 130 keeps snow out)
        d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = isWet ? 255 : 0; if (isWet) wet[y * W + x] = 1;
      }
    }
    this.wet = { a: wet, W, H }; // wetAt(): the painted water, pixel by pixel
    if (this.renderer.type !== Phaser.WEBGL) return false;
    cx.putImageData(img, 0, 0);
    if (this.textures.exists('watermask')) this.textures.remove('watermask');
    this.textures.addCanvas('watermask', cv);
    const mask = this.make.image({ x: 0, y: 0, key: 'watermask', add: false }).setOrigin(0);
    const layer = this.add.tileSprite(0, 0, W, H, 'water').setOrigin(0).setDepth(0.2);
    layer.setMask(mask.createBitmapMask());
    this.waterTiles = [layer];
    return true;
  }

  rootKey(o) { return `${o.x},${o.yb}`; }

  // the cabin grows with its level: the original house, then a chimney house, then a wider one with a side room. The roof colour is the player's pick.
  drawCabin() {
    const h = this.houseObj; if (!h) return;
    const L = buildLevel('home'), roof = rmState().cabin.roof || 'red', k = `${L}-${roof}`;
    if (this.cabinLook?.k === k) return;
    const prev = this.cabinLook; if (prev) prev.img?.destroy();
    this.cabinLook = { k };
    h.img.setVisible(false);
    const o = h.o, cx = o.x + o.w / 2;
    const img = this.add.image(cx, o.yb, `bld-home${Math.min(L, 2)}-${roof}`).setOrigin(0.5, 1).setDepth(o.yb); // V2 Sprint 6: Lv3 keeps the Lv2 art
    this.cabinLook.img = img;
    if (prev && prev.k.split('-')[0] !== String(L)) { img.setAlpha(0); this.tweens.add({ targets: img, alpha: 1, duration: 900 }); this.chips(cx, o.yb - 20, [0xf2d98a, 0xffffff], 14); }
  }

  drawBuildings() {
    this.drawCabin();
    this.huts ||= {};
    const fam = hex => { const n = parseInt((hex || '#d9503e').slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return g > r && g >= b ? 'green' : b > r ? 'blue' : 'red'; };
    for (const o of this.map.objects) {
      if (!o.tag?.startsWith('plot:')) continue;
      const id = o.tag.slice(5), L = buildLevel(id), cur = this.huts[id];
      const hc = hutColors(id), pk = `${hc.wall}-${hc.roof}`;
      if ((cur?.level === L && cur.pk === pk) || !HUT[id]) continue;
      if (cur) { cur.img.destroy(); if (cur.rect) this.walls.remove(cur.rect, true, true); }
      if (!L) { delete this.huts[id]; continue; }
      // Serene Village houses: a small house at Lv1, the bigger one with a side room at Lv2. Roof colour follows the remodel choice; the wall colour is a soft tint.
      const roof = hc.roof ? fam(hc.roof) : { workshop: 'green', guild: 'blue', farm: 'red' }[id];
      const cx = o.x + o.w / 2, yb = o.yb - 14, key = `bld-${id}${Math.min(L, 2)}-${roof}`; // V2 Sprint 6: Lv3 keeps the Lv2 art
      const img = this.add.image(cx, yb, key).setOrigin(0.5, 1).setDepth(o.yb + 0.1);
      if (hc.wall) { const n = parseInt(hc.wall.slice(1), 16); const mix = c => Math.round(255 - (255 - c) * 0.35); img.setTint((mix(n >> 16) << 16) | (mix((n >> 8) & 255) << 8) | mix(n & 255)); }
      if (cur && cur.level !== L) { img.setAlpha(0); this.tweens.add({ targets: img, alpha: 1, duration: 900 }); this.chips(cx, yb - 6, [0xb98a50, 0x8a5a2e], 14); } else if (cur) this.chips(cx, yb - 6, [0xf2d98a, 0xffffff], 10);
      const hw = Math.min(img.width, 80) / 2;
      this.huts[id] = { level: L, pk, img, rect: this.solid(cx - hw + 4, yb - 10, cx + hw - 4, yb) };
    }
  }

  // dug-out roots leave bare soil that stays buildable
  addSoil(x, y) {
    if (!this.textures.exists('soil')) {
      const t = this.textures.createCanvas('soil', 22, 12), c = t.getContext();
      c.fillStyle = '#6b4a2b'; c.beginPath(); c.ellipse(11, 6, 10.5, 5.5, 0, 0, 6.3); c.fill();
      c.fillStyle = '#82603a'; c.beginPath(); c.ellipse(11, 5, 8.5, 3.8, 0, 0, 6.3); c.fill();
      c.strokeStyle = '#5a3c20'; c.lineWidth = 0.7; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(4 + i * 6, 3.5); c.lineTo(5 + i * 6, 8); c.stroke(); }
      t.refresh();
    }
    this.add.image(x, y + 2, 'soil').setOrigin(0.5, 1).setDepth(2);
    this.cleared.push({ x, y });
  }

  markCleared(o) {
    this.clearedKeys.add(this.rootKey(o));
    try { localStorage.setItem(CLEAR_KEY, JSON.stringify([...this.clearedKeys])); } catch (e) { /* private mode */ }
  }

  // digging a stump out: needs the pick, the tree never grows back and the soil can be built on
  dig(st) {
    if (this.tool !== 'pick') return emit('toast', { text: '樹根要用鎬子才挖得動。按 3 拿起鎬子。' });
    this.swing.use('pick');
    st.hp = (st.hp ?? ROOT_HP[st.size]) - 1;
    this.tweens.add({ targets: st.img, x: st.img.x + 1, duration: 40, yoyo: true, repeat: 3 });
    this.chips(st.x, st.y - 2, [0x6b4a2b, 0x8a5a2e], 6);
    if (st.hp > 0) return;
    if (st.rect) { this.walls.remove(st.rect, true, true); st.rect = null; }
    if (st.o.collide) this.unbucket(st.o.collide);
    this.targets.splice(this.targets.indexOf(st), 1);
    if (st.f) { this.felled.splice(this.felled.indexOf(st.f), 1); this.saveResources(); }
    const o = st.o; st.img.destroy();
    this.addSoil(o.x + o.w / 2, o.yb);
    this.markCleared(o);
    this.gain('wood', st.x, st.y - 8); this.time.delayedCall(250, () => this.gain('branch', st.x + 6, st.y - 10));
    emit('toast', { text: `樹根挖出來了。這裡不會再長樹，已開墾 ${this.cleared.length} 塊地，可以拿來蓋東西。` });
    emit('cleared', { n: this.cleared.length });
  }

  addTree(o) {
    const cx = o.x + o.w / 2, sz = this.sizeOf(o);
    const img = this.add.image(cx, o.yb, 'atlas', o.sprite).setOrigin(0.5, 1).setDepth(o.yb);
    const rect = o.collide ? this.solid(...o.collide) : null;
    const t = { kind: 'tree', img, rect, o, size: sz, x: cx, y: o.yb - 2, range: 26, cool: 0, phase: rnd(0, 6.28), amp: sz === 3 ? 0.5 : 0.8, hp: [0, 3, 5, 8][sz] };
    this.res2?.tree(t); // DEMO REV2: wild fruit trees (species, fruit / bare frame)
    this.trees.push(t); this.targets.push(t);
    return t;
  }

  // FC-FINAL-016: the mineral layer only changes how a rock is drawn (same base centre) and, in the rocky region, its ore odds
  mineralLook(o, img) {
    const e = this.minerals?.get(`${o.x},${o.yb}`); if (!e) return null;
    if (e.show && this.map.frames[e.show]) { img.setFrame(e.show); img.x = o.x + o.w / 2 - this.map.frames[e.show][2] / 2; }
    return e;
  }

  addRock(o, img, rect) {
    const sz = o.tier || this.sizeOf({ h: o.h * 1.6 }); // rocks are short: scale up so big boulders read as size 3
    const e = this.mineralLook(o, img);
    const r = { kind: 'rock', img, rect, o, size: sz, x: o.x + o.w / 2, y: o.yb - 3, range: 24, hp: [0, 2, 4, 7][sz], vein: e?.role === 'deposit', oreP: e?.oreP };
    this.rocks.push(r); this.targets.push(r);
    return r;
  }

  makeFire() {
    const o = this.fireObj; if (!o) return;
    this.anims.create({ key: 'fire', frames: this.anims.generateFrameNumbers('fire', { start: 0, end: 3 }), frameRate: 7, repeat: -1 });
    this.fireSprite = this.add.sprite(o.x - 1, o.yb, 'fire').setOrigin(0, 1).setDepth(o.yb).play('fire');
    const gx = o.x + o.w / 2, gy = o.yb - 6;
    this.glow = this.add.circle(gx, gy, 34, 0xffa040, 0.10).setBlendMode(Phaser.BlendModes.ADD).setDepth(o.yb - 1);
    this.tweens.add({ targets: this.glow, alpha: { from: 0.07, to: 0.16 }, scale: { from: 0.92, to: 1.06 }, duration: 380, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.add.particles(gx, gy - 2, 'spark', {
      lifespan: 1300, frequency: 240, speedY: { min: -22, max: -12 }, speedX: { min: -5, max: 5 },
      alpha: { start: 1, end: 0 }, tint: [0xffc060, 0xff8a30], scale: 1,
    }).setDepth(9800);
    this.targets.push({ kind: 'tag', id: 'campfire', label: LABELS.campfire, x: gx, y: o.yb - 4, range: REACH });
  }

  buildHero(map) {
    const rows = { down: 0, up: 1, right: 2 }; // left reuses right with flipX
    for (const [dir, r] of Object.entries(rows)) {
      this.anims.create({ key: `walk-${dir}`, frames: this.anims.generateFrameNumbers('walk', { start: r * 6, end: r * 6 + 5 }), frameRate: 9, repeat: -1 });
      this.anims.create({ key: `idle-${dir}`, frames: this.anims.generateFrameNumbers('idle', { start: r * 4, end: r * 4 + 3 }), frameRate: 4, repeat: -1 });
    }
    const [sx, sy] = map.spawn;
    this.heroShadow = this.add.image(sx, sy, 'shadow').setTint(0x1c2a1c).setAlpha(0.35).setScale(1.2, 1);
    this.hero = this.physics.add.sprite(sx, sy, 'idle', 0).setOrigin(ORIGIN.x, ORIGIN.y);
    this.hero.body.setSize(10, 6).setOffset(11, 22); // feet box only, so trunks can overlap the head
    this.hero.setCollideWorldBounds(true);
    this.physics.add.collider(this.hero, this.walls);
    this.facing = 'down';
    this.play('idle-down');
  }

  // tall grass: tufts that sway in the wind, rustle when the hero passes, and hide the hero's feet
  // true when a point is water, plateau wall, off the map, or within `pad` px of a solid object
  // V2 Sprint 6: true on the painted flagstone roads (same colour test as habitatfx.js paved())
  pavedAt(x, y) {
    if (!this._gpx) { const g = this.textures.get('ground').getSourceImage(), c = document.createElement('canvas'); c.width = g.width; c.height = g.height; const cx = c.getContext('2d', { willReadFrequently: true }); cx.drawImage(g, 0, 0); this._gpx = { d: cx.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height }; }
    const G = this._gpx; x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= G.w || y >= G.h) return false;
    const o = (y * G.w + x) * 4, r = G.d[o], g = G.d[o + 1], b = G.d[o + 2]; return r >= g && r - g <= 16 && g > b + 22 && r > 128;
  }
  // V2 Sprint 7.4: the MAIN ROAD as one continuous band. The painted road is flagstones set in a dirt band (mine – camp) or
  // laid on grass (camp – Southern Meadow), so the colour test alone switched the road on and off between the stones (the speed
  // bonus flickered; the road looked broken to the code). The band = cells of 4 px with flagstone paint, widened by 8 px, keeping
  // only the connected piece that holds the route's anchors (mine yard, campfire, the road's south end). Computed once.
  //   tools/reports/V2-SPRINT/LOG.md (Sprint 7.4): mine → camp 1,172 px, mine → south end 2,428 px, regions 1 → 4 → 7 only.
  mainRoadAt(x, y) {
    const B = this._mainBand || (this._mainBand = this.buildMainBand());
    const cx = Math.floor(x / B.C), cy = Math.floor(y / B.C);
    return cx >= 0 && cy >= 0 && cx < B.W && cy < B.H && B.m[cy * B.W + cx] === 1;
  }
  buildMainBand(anchors = [[1314, 530], this.map.spawn, [1502, 2284]]) {
    this.pavedAt(0, 0); const G = this._gpx, C = 4, W = Math.ceil(G.w / C), H = Math.ceil(G.h / C), K = 2;
    const S = new Uint8Array(W * H), D = new Uint8Array(W * H), m = new Uint8Array(W * H);
    for (let cy = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++) {
      let n = 0; for (let y = cy * C; y < cy * C + C && y < G.h; y++) for (let x = cx * C; x < cx * C + C && x < G.w; x++) { const o = (y * G.w + x) * 4, r = G.d[o], g = G.d[o + 1], b = G.d[o + 2]; if (r >= g && r - g <= 16 && g > b + 22 && r > 128) n++; }
      S[cy * W + cx] = n >= 3 ? 1 : 0;
    }
    for (let cy = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++) if (S[cy * W + cx]) for (let dy = -K; dy <= K; dy++) for (let dx = -K; dx <= K; dx++) { const x = cx + dx, y = cy + dy; if (x >= 0 && y >= 0 && x < W && y < H && dx * dx + dy * dy <= K * K + 1) D[y * W + x] = 1; }
    for (const [ax, ay] of anchors) {
      let s = -1, bd = 1e9; for (let cy = Math.floor(ay / C) - 20; cy <= Math.floor(ay / C) + 20; cy++) for (let cx = Math.floor(ax / C) - 20; cx <= Math.floor(ax / C) + 20; cx++) { if (cx < 0 || cy < 0 || cx >= W || cy >= H || !D[cy * W + cx]) continue; const d = Math.hypot(cx * C - ax, cy * C - ay); if (d < bd) { bd = d; s = cy * W + cx; } }
      if (s < 0 || m[s]) continue; const q = [s]; m[s] = 1;
      for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx; if (D[j] && !m[j]) { m[j] = 1; q.push(j); } } }
    }
    return { m, W, H, C };
  }
  // V2 Sprint 7.4 (WORLD-047): where the hero can stand. One flood fill on a 4 px raster (hero clearance 5 px, map + object
  // colliders as they are at load) from an anchor in every region: the campfire, every sign, the NPC places and the pier landing /
  // lake island, so a gated region counts as reachable once it is opened. Built once (about 0.1 s); gatherables are placed, moved
  // and offered only where some reachable cell lies within their interaction range.
  reachableAt(x, y, r = 13) {
    const M = this._reach || (this._reach = this.buildReach()), k = Math.ceil((r + 2) / M.C), cx0 = Math.floor(x / M.C), cy0 = Math.floor(y / M.C);
    for (let dy = -k; dy <= k; dy++) for (let dx = -k; dx <= k; dx++) { const cx = cx0 + dx, cy = cy0 + dy; if (cx >= 0 && cy >= 0 && cx < M.W && cy < M.H && M.m[cy * M.W + cx] && dx * dx + dy * dy <= k * k) return true; }
    return false;
  }
  buildReach() {
    const map = this.map, C = 4, W = Math.ceil(map.grid[0].length * map.tile / C), H = Math.ceil(map.grid.length * map.tile / C), m = new Uint8Array(W * H), free = new Int8Array(W * H).fill(-1), q = [];
    const ok = i => { if (free[i] < 0) free[i] = this.blocked((i % W) * C + 2, ((i / W) | 0) * C + 2, 5) ? 0 : 1; return free[i] === 1; };
    const isl = map.gates?.pier?.island, land = map.gates?.pier?.landing;
    const anchors = [map.spawn, ...(map.signs || []).map(s => [s.x, s.y + 16]), ...Object.values(map.pois || {}), ...(isl ? [[(isl.x0 + isl.x1) / 2, (isl.y0 + isl.y1) / 2]] : []), ...(land && Number.isFinite(land.x) ? [[land.x, land.y]] : [])];
    for (const [ax, ay] of anchors) { const p = this.freeSpot(ax, ay, 6), i = Math.floor(p.y / C) * W + Math.floor(p.x / C); if (i >= 0 && i < W * H && !m[i] && ok(i)) { m[i] = 1; q.push(i); } }
    for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0; for (const j of [x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1, y > 0 ? c - W : -1, y < H - 1 ? c + W : -1]) if (j >= 0 && !m[j] && ok(j)) { m[j] = 1; q.push(j); } }
    return { m, W, H, C, cells: q.length };
  }
  // on (or within r px of) a paved road or the main-road band, or a road segment of the road layer (core/roads.js, Sprint 7)
  onRoad(x, y, r = 8) {
    if (this.mainRoadAt(x, y)) return true;
    let n = 0; for (const [dx, dy] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (this.pavedAt(x + dx, y + dy)) n++;
    return n >= 2 || !!this.roadLayer?.at?.(x, y, r);
  }
  blocked(x, y, pad = 6) {
    const map = this.map, T = map.tile, row = map.grid[Math.floor(y / T)];
    if (!row || row[Math.floor(x / T)] !== '0') return true;
    for (let i = Math.floor((x - pad) / 32); i <= Math.floor((x + pad) / 32); i++) for (let j = Math.floor((y - pad) / 32); j <= Math.floor((y + pad) / 32); j++) {
      const list = this.coll.get(i + ',' + j); if (!list) continue;
      for (const c of list) if (x > c[0] - pad && x < c[2] + pad && y > c[1] - pad && y < c[3] + pad) return true;
    }
    return false;
  }

  // nearest open spot to (x, y), searching outward in rings
  freeSpot(x, y, pad = 10) {
    for (let r = 0; r < 120; r += 6) {
      for (let a = 0; a < 6.28; a += 0.5) {
        const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
        if (!this.blocked(px, py, pad)) return { x: Math.round(px), y: Math.round(py) };
      }
    }
    return { x, y };
  }

  // FC-FINAL-015: painted water at pixel precision (falls back to the 8px grid). Land walkers need their whole footprint dry.
  wetAt(x, y) { const m = this.wet; if (!m) return this.waterAt(x, y); x = Math.floor(x); y = Math.floor(y); return x >= 0 && y >= 0 && x < m.W && y < m.H && m.a[y * m.W + x] === 1; }
  protectedAt(x, y, pad = 0) { return !!this.protect?.at(x, y, pad); }
  landOk(x, y, r = 7) {
    if (this.blocked(x, y, 5) || this.protectedAt(x, y, 4)) return false; // FC-FINAL-015C: creatures, regrowth and spawns keep off the traversal footprints
    for (const [dx, dy] of [[0, 0], [-r, 0], [r, 0], [0, -4], [0, 4], [-r, -4], [r, -4]]) if (this.wetAt(x + dx, y + dy) || this.waterAt(x + dx, y + dy)) return false;
    return true;
  }
  drySpot(x, y, r = 9) {
    for (let d = 0; d < 160; d += 6) for (let a = 0; a < 6.28; a += 0.4) { const px = Math.round(x + Math.cos(a) * d), py = Math.round(y + Math.sin(a) * d); if (this.landOk(px, py, r)) return { x: px, y: py }; }
    return this.freeSpot(x, y);
  }

  waterAt(x, y) {
    const T = this.map.tile, row = this.map.grid[Math.floor(y / T)], ch = row && row[Math.floor(x / T)];
    return ch === 'w' || ch === 'b';
  }

  buildGrass(map) {
    this.tufts = [];
    const blocked = (x, y) => this.blocked(x, y);
    for (const [x0, y0, x1, y1, per] of GRASS_ZONES) {
      const n = Math.round((x1 - x0) * (y1 - y0) / per);
      for (let i = 0; i < n; i++) {
        const x = rnd(x0, x1), y = rnd(y0, y1);
        if (blocked(x, y)) continue;
        const img = this.add.image(Math.round(x), Math.round(y), Math.random() < 0.5 ? 'tuft-a' : 'tuft-b').setOrigin(0.5, 1).setDepth(y + 1);
        this.tufts.push({ img, phase: rnd(0, 6.28), rustle: 0 });
      }
    }
  }

  // forage spots stay where they are, but what grows on them changes each time they regrow
  buildSpots() {
    const types = new Map();
    for (const f of this.plantSpots) { const cat = plantCat(f.kind, f.tex); types.set(f.tex, { kind: f.kind, label: f.label, tex: f.tex, h: f.o.h, cat }); }
    this.pools = { plant: [...types.values(), ...PLANT_TYPES_EXTRA.map(t => ({ ...t, cat: 'mushroom' }))], ground: GROUND_TYPES };
    // FC-FINAL-012: what regrows on a plant spot follows its habitat (no reeds on dry hills, no flowers in the marsh), and the
    // map's cattails give reeds (蘆葦, an existing item) instead of herbs — only in the lake and marsh regions, where reeds were
    // already a specialty, so the progression of reed supply does not change
    const hk = (x, y) => (this.habitat ? HAB[this.habitat.at(x, y)].key : null);
    for (const f of this.plantSpots) { f.cat = plantCat(f.kind, f.tex); f.hab = hk(f.cx, f.cy); f.weights = PLANT_W[f.hab] || null; if (this.reedAt(f)) f.label = '採蘆葦'; }
    // V2 Sprint 7.4 (WORLD-046 / WORLD-047): a map plant the hero can never stand next to (a pocket closed by water, rock or
    // trunks) is DECORATION — drawn, but no E prompt and never counted as a resource. Same rule for every gatherable below.
    for (const f of this.plantSpots) if (!this.reachableAt(f.x ?? f.cx, f.y ?? f.cy, f.range || 13)) {
      f.decor = true; const i = this.targets.indexOf(f); if (i >= 0) this.targets.splice(i, 1);
      if (f.gone) { f.gone = false; f.due = 0; f.img?.setVisible(true); } // an older save may have it picked: show it again
    }
    let seed = 20240601; // fixed seed so the spots are the same every run
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    // FC-FINAL-012: the same number of ground pickups per region as before, but WHERE they lie and WHAT they are follows the
    // habitat (stones on rocky ground and river banks, branches and mushrooms under trees), clustered by value noise
    for (const [x0, y0, x1, y1, count, zoneW] of SPOT_ZONES) {
      for (let i = 0, made = 0; i < count * 40 && made < count; i++) {
        const p = this.freeSpot(x0 + rand() * (x1 - x0), y0 + rand() * (y1 - y0), 10);
        if (p.x < x0 - 20 || p.x > x1 + 20 || p.y < y0 - 20 || p.y > y1 + 20 || this.targets.some(t => t.pool === 'ground' && Math.hypot(t.cx - p.x, t.cy - p.y) < 24)) continue;
        const k = hk(p.x, p.y), suit = k ? (GROUND_SUIT[k] ?? 0) : 1, cluster = fbm(p.x / 8, p.y / 8, 9, 4242) > 0.5 ? 1 : 0.3;
        if (k && rand() > (suit / 1.2) * cluster && i < count * 30) continue; // late tries accept any land habitat, so counts hold
        if (this.wet && !this.landOk(p.x, p.y, 5)) continue; // FC-FINAL-015: not on painted shoreline water (after the seeded draws, so other spots keep their places)
        if (!this.reachableAt(p.x, p.y, 13)) continue; // V2 Sprint 7.4: only where the hero can get to it
        const weights = (k && GROUND_W[k]) || zoneW;
        const it = { kind: 'stone', pool: 'ground', weights, hab: k, zone: [x0, y0, x1, y1, zoneW], cx: p.x, cy: p.y, range: 13, gone: false, img: this.add.image(p.x, p.y, 'stone-s').setOrigin(0.5, 1).setDepth(p.y) };
        this.applyType(it, this.roll(this.pools.ground, undefined, weights, rand())); // V2 Sprint 7.4: from the seeded stream
        this.targets.push(it); made++;
      }
    }
  }

  roll(pool, not, weights, u = Math.random()) { // V2 Sprint 7.4: callers pass a seeded u (core/regrow.js unit / stream)
    const list = pool.filter(t => t.tex !== not);
    // FC-FINAL-012: weights are per category (plant: flower/herb/grass/cattail/mushroom; ground: stone/branch/mushroom), shared
    // among that category's sprites in proportion to their own w, so a category with many sprites is not favoured
    const cat = t => t.cat ?? t.kind, sumW = {};
    if (weights) for (const t of list) sumW[cat(t)] = (sumW[cat(t)] || 0) + (t.w ?? 1);
    let wt = t => (weights ? (weights[cat(t)] ?? 0) * (t.w ?? 1) / sumW[cat(t)] : t.w ?? 1);
    let total = list.reduce((n, t) => n + wt(t), 0);
    if (!(total > 0)) { wt = t => t.w ?? 1; total = list.reduce((n, t) => n + wt(t), 0); } // nothing fits: the old unweighted roll
    let r = u * total;
    for (const t of list) { r -= wt(t); if (r < 0) return t; }
    return list[0];
  }

  applyType(it, t) {
    it.kind = t.kind; it.label = t.label; it.tex = t.tex; it.o = { h: t.h, w: 8 }; it.n = t.n || 1; it.cat = t.cat;
    if (this.reedAt(it)) it.label = '採蘆葦';
    this.setTex(it.img, t.tex).setOrigin(0.5, 1).setPosition(it.cx, it.cy).setDepth(it.cy);
    it.x = it.cx; it.y = it.cy - 2;
  }

  buildLights() {
    this.lighting = new Lighting(this);
    const fo = this.fireObj;
    if (fo) this.fireLight = this.lighting.add({ x: fo.x + fo.w / 2, y: fo.yb - 6, r: 118, flicker: 0.14, warm: 0xff9a40, glowK: 1.3 }); // FC-FINAL-015: the camp's main light at night
    const h = this.map.objects.find(o => o.tag === 'house');
    // steady lights: windows and lamps. Flickering ones: fire and candles. Hanging lanterns sway a little.
    const dark = () => isNight() || weather.kind !== 'clear'; // REV3: cloudy camp days light the windows too
    for (const b of [h, this.map.objects.find(o => o.tag === 'institute')]) {
      if (!b) continue;
      for (const [fx, up] of [[0.2, 40], [0.5, 56], [0.8, 40]]) this.lighting.add({ x: b.x + b.w * fx, y: b.yb - up, r: 22, warm: b === h ? 0xffd080 : 0xcfe8ff, on: dark });
      this.lighting.add({ x: b.x + b.w * 0.62, y: b.yb - 4, r: 34, warm: 0xffc070 });
    }
    for (const o of this.map.objects) if (o.tag?.startsWith('cave:')) this.lighting.add({ x: o.x + o.w / 2, y: o.yb - 14, r: 30, warm: 0x9fc0ff, on: dark });
    const bd = this.map.objects.find(o => o.tag === 'board');
    if (bd) this.lighting.add({ x: bd.x + bd.w / 2, y: bd.yb - 14, r: 26, warm: 0xffd890, sway: 1.2, flicker: 0.03 });
    // lanterns placed earlier come back with the saved game
    let saved = [];
    try { saved = JSON.parse(localStorage.getItem('forest-camp.lanterns') || '[]'); } catch (e) { saved = []; }
    for (const [x, y] of saved) this.addLantern(x, y);
    this.equipWorld?.destroy(); this.equipWorld = new EquipWorld(this); // V2 Sprint 8B: placed machines
  }

  addLantern(x, y) {
    const img = this.add.image(x, y, 'lantern').setOrigin(0.5, 1).setDepth(y);
    const light = this.lighting.add({ x, y: y - 8, r: 58, flicker: 0.03, sway: 1.5, warm: 0xffc070 });
    const it = { kind: 'lantern', img, light, x, y: y - 4, range: 16, label: '收起提燈' };
    this.lanterns.push(it); this.targets.push(it);
    return it;
  }

  placeLantern() {
    if (this.locked || this.climbing || this.fishing) return;
    if (inv.count('lantern') < 1) return emit('toast', { text: '沒有提燈。到商人那裡買，按 L 擺放。' });
    if (this.lanterns.length >= 10) return emit('toast', { text: '提燈已經夠多了。' });
    const p = this.frontPoint(14);
    if (this.blocked(p.x, p.y, 2)) return emit('toast', { text: '這裡放不下。換個空地。' });
    inv.remove({ lantern: 1 });
    this.addLantern(Math.round(p.x), Math.round(p.y));
    this.saveLanterns();
  }

  takeLantern(it) {
    this.lighting.remove(it.light); it.img.destroy();
    this.targets.splice(this.targets.indexOf(it), 1); this.lanterns.splice(this.lanterns.indexOf(it), 1);
    inv.add('lantern', 1); this.saveLanterns();
  }

  saveLanterns() {
    try { localStorage.setItem('forest-camp.lanterns', JSON.stringify(this.lanterns.map(l => [l.img.x, l.img.y]))); } catch (e) { /* private mode */ }
  }

  buildWeather() {
    this.rain = this.add.particles(0, 0, 'drop', {
      x: { min: -20, max: 560 }, y: 0, lifespan: 520, speedY: { min: 280, max: 340 }, speedX: -45,
      alpha: { start: 0.6, end: 0.2 }, frequency: 6, quantity: 2, emitting: false,
    }).setDepth(9985);
    this.fogs = Array.from({ length: 36 }, () => this.add.image(rnd(0, this.map.width), rnd(0, this.map.height), 'light').setScale(rnd(2.6, 4.4)).setTint(0xe4eaee).setAlpha(0).setDepth(9984));
  }

  updateWeather(t) {
    // REV2 2026-12-14: the weather where the hero stands (core/weather.js regional rules) drives rain, fog / mist, snow and wind
    if (this.hero) setWeatherRegion(this.regionAtXY(this.hero.x, this.hero.y));
    const L = weather.local, inShadowWx = this.hero && this.regionAtXY(this.hero.x, this.hero.y) === SHADOW_REGION;
    if (this.wind) this.wind.strong = !!L.wind;
    this.snowFx?.update(t);
    const w = this.cameras.main.worldView, raining = L.kind === 'rain';
    this.rain.setPosition(w.x, w.y - 6);
    if (raining && !this.rain.emitting) this.rain.start();
    if (!raining && this.rain.emitting) this.rain.stop();
    const goal = inShadowWx ? (weather.type === 'fog' ? 0.13 : lightFog() ? 0.05 : 0.1) : L.kind === 'fog' ? 0.13 : L.mist ? 0.06 : 0; // shadow forest unchanged; swamp mist
    for (const f of this.fogs) {
      f.setAlpha(f.alpha + (goal - f.alpha) * 0.02);
      f.x += 3 * (this.game.loop.delta / 1000); if (f.x > this.map.width + 120) f.x = -120;
    }
  }

  // ---- gates: the bridge and the rockfall open when their challenges are done ----------------------
  applyGates(animate) { for (const id of ['bridge', 'pass', 'pier']) if (worldState.isOpen(id)) this.openGate(id, animate); }

  openGate(id, animate) {
    if (id === 'bridge' || id === 'pass' || id === 'pier') {
      const T = this.map.tile, list = this.sites[id]; if (!list || list.opened) return; list.opened = true;
      const g = this.map.gates[id];
      for (const { site, rect } of list) {
        for (const [r, c] of site.cells) { const row = this.map.grid[r].split(''); row[c] = id === 'pier' ? 'b' : '0'; this.map.grid[r] = row.join(''); } // the pier stays a crossing cell (water for fishing)
        if (rect) this.walls.remove(rect, true, true);
      }
      for (const s of list) {
        const x = s.site.x, y = s.site.y;
        if (!s.img && g.deck) { // FC-FINAL-016: the pier deck sits over the water animation (0.2), under everything that stands on it
          s.img = this.add.image(g.deck.x, g.deck.y, g.deck.key).setOrigin(0).setDepth(0.5);
          const m = this.wet; if (m) for (let yy = g.deck.y; yy < g.deck.y + g.deck.h; yy++) for (let xx = g.deck.x; xx < g.deck.x + g.deck.w; xx++) m.a[yy * m.W + xx] = 0; // ducks keep off the planks
          if (animate) { s.img.setAlpha(0); this.tweens.add({ targets: s.img, alpha: 1, duration: 1400 }); this.chips(g.deck.x + g.deck.w / 2, g.deck.y + 14, [0xb98a50, 0x8a5a2e], 18); }
        } else if (!s.img && g.sprite) {
          s.img = this.add.image(x, y, 'atlas', g.sprite).setOrigin(0).setDepth(1);
          if (animate) { s.img.setAlpha(0); this.tweens.add({ targets: s.img, alpha: 1, duration: 1400 }); this.chips(x + 52, y + 24, [0xb98a50, 0x8a5a2e], 16); }
        }
      }
      if (id === 'pass') {
        for (const gg of this.gateObjs.pass.splice(0)) {
          if (gg.rect) this.walls.remove(gg.rect, true, true);
          if (animate) { this.chips(gg.img.x + gg.img.width / 2, gg.img.y + gg.img.height - 8, [0x8a8478, 0xaaa498, 0x5f5a52], 14); this.tweens.add({ targets: gg.img, alpha: 0, y: gg.img.y + 4, duration: 900, onComplete: () => gg.img.destroy() }); } else gg.img.destroy();
        }
      }
    }
  }

  // ---- being stuck: hold R to go back to the nearest campfire or cabin door -----------------------
  savePoints() {
    return this.targets.filter(t => t.kind === 'tag' && SAVE_SPOTS.some(s => s.id === t.id));
  }

  teleportTo({ x, y, label }) {
    if (this.climbing) this.descend();
    if (this.fishing) this.stopFishing();
    const cam = this.cameras.main; this.locked = true; this.hero.setVelocity(0, 0);
    cam.fadeOut(260, 0, 0, 0);
    cam.once('camerafadeoutcomplete', () => {
      const p = this.freeSpot(x, y + 14, 8);
      this.hero.body.reset(p.x, p.y); this.facing = 'down'; this.play('idle-down');
      cam.centerOn(p.x, p.y); cam.fadeIn(300, 0, 0, 0); this.locked = false;
      if (label) emit('toast', { text: `回到了${label}旁邊。` });
    });
  }

  updateUnstick(dt) {
    const k = this.keys, h = this.hero;
    if (!this.locked && k.unstick.isDown) {
      this.unstickT += dt;
      emit('unstick', { p: Math.min(1, this.unstickT / UNSTICK_MS) });
      if (this.unstickT >= UNSTICK_MS) {
        this.unstickT = 0; emit('unstick', { p: 0 });
        const pts = this.savePoints().sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y));
        const p = pts[0]; if (!p) return;
        this.teleportTo({ x: p.x, y: p.y, label: SAVE_SPOTS.find(s => s.id === p.id).label });
      }
      return;
    }
    if (this.unstickT) { this.unstickT = 0; emit('unstick', { p: 0 }); }
    // pushing against something for a while: offer the way out
    const pushing = !this.locked && !this.climbing && !this.fishing && (k.up.isDown || k.down.isDown || k.left.isDown || k.right.isDown || k.up2.isDown || k.down2.isDown || k.left2.isDown || k.right2.isDown);
    this.stuckT = pushing && h.body.speed < 4 ? this.stuckT + dt : 0;
    if (this.stuckT > 2400 && this.time.now > this.stuckHint) {
      this.stuckHint = this.time.now + 20000; this.stuckT = 0;
      emit('toast', { text: '卡住了嗎？按住 R 就能回到最近的營火或小屋，不會扣任何東西。' });
    }
  }

  updateRegion(t) {
    if (t < (this.regionAt || 0)) return;
    this.regionAt = t + 250;
    const T = this.map.tile, row = this.map.biome[Math.floor(this.hero.y / T)];
    const id = row ? +row[Math.floor(this.hero.x / T)] : 0;
    if (id !== this.region) { this.region = id; emit('region', { id, name: REGIONS[id] }); }
    // regions beyond the camp ask for a level and permits; a saved game that is already inside one keeps it
    if (!this.safe) { this.safe = { x: this.hero.x, y: this.hero.y }; if (!regionAllowed(id)) regionGrant(id); }
    else if (!regionAllowed(id) && !inTrail(this.hero.x, this.hero.y)) { this.hero.setPosition(this.safe.x, this.safe.y); this.hero.setVelocity(0, 0); emit('regionlock', { id }); } // V2 Phase 1: the TEMPORARY trail box (core/opening.js) is the only exception
    else this.safe = { x: this.hero.x, y: this.hero.y };
  }

  play(key) {
    const [kind, dir] = key.split('-');
    this.hero.setFlipX(dir === 'left');
    const real = dir === 'left' ? `${kind}-right` : key;
    if (this.hero.anims.currentAnim?.key !== real) this.hero.anims.play(real);
  }

  update(t, dt) {
    if (this.waterTiles) { const dx = Math.sin(t / 1400) * 7, dy = Math.cos(t / 1900) * 4, cam = this.cameras.main.worldView; for (const w of this.waterTiles) if (w.x + w.width > cam.x && w.x < cam.right && w.y + 32 > cam.y && w.y < cam.bottom) { w.tilePositionX = w.x + dx; w.tilePositionY = w.y + dy; } }
    if (!this.locked) tick(dt);
    this.moveHero();
    this.heroShadow.setPosition(this.hero.x, this.hero.y + 0.5).setDepth(this.hero.y - 0.5).setVisible(!this.climbing);
    this.updateCanopies(t);
    this.updateGrass(t);
    this.updatePanorama();
    this.viewCull?.update(); // FC-FINAL-014
    // REV2 2026-12-14: animals follow the weather where the hero is (cloudy counts as clear, snow as rain; the shadow forest's
    // permanent canopy fog keeps the camp-wide type, as before)
    const wxF = this.hero && this.regionAtXY(this.hero.x, this.hero.y) === SHADOW_REGION ? weather.type : weather.local.type;
    const life = wxF === 'clear' && !isNight(), cal = calendar(), fz = faunaNow({ seasonId: cal.season.id, dayIn: cal.dayIn, minutes: clock.minutes, weatherType: wxF }); // V2 Sprint 7.4: by season
    this.butterflies.update(t, dt, life, fz.butterflies);
    this.birds.update(t, dt, life);
    this.fireflies.update(t, dt, fz.fireflies > 0);
    this.pond.update(t, dt, isNight(), fz.frogs);
    this.animals.update(t, dt, isNight(), wxF === 'rain');
    this.merchant.update(t, dt); this.people.update(t, dt); this.lake.update(); this.regional.update(); this.storeHouse.update(); this.roadWorld.update(); this.monsters.update(t, dt); this.userWorld.update();
    this.gear.update();
    const inShadow = this.hero && this.regionAtXY(this.hero.x, this.hero.y) === SHADOW_REGION; // V2 Sprint 5: the shadow forest is dim all day
    this.lighting.update(t, inShadow ? shadowOverlay(overlay()) : overlay());
    this.updateWeather(t);
    this.updateFishing(t);
    this.updateHint();
    this.updateRegion(t); this.updateUnstick(dt); this.swing?.update(); this.seasonFx?.update(t);
    if (this.locked || this.pano) return;
    const J = Phaser.Input.Keyboard.JustDown;
    if (J(this.keys.act)) this.interact();
    if (J(this.keys.lantern)) this.placeLantern();
    if (J(this.keys.torch)) this.gear.place();
    if (J(this.keys.lamp)) this.gear.toggle();
    if (J(this.keys.climb)) this.climbing ? this.descend() : this.tryClimb();
  }

  // hold V for the whole map; letting go returns to the follow camera
  updatePanorama() {
    const on = this.keys.pano.isDown && !this.locked, cam = this.cameras.main, { width: mw, height: mh } = this.map;
    if (on !== this.pano) {
      this.pano = on;
      if (on) { cam.stopFollow(); cam.removeBounds(); } else { cam.setBounds(0, 0, mw, this.map.worldH); cam.startFollow(this.hero, true, 0.12, 0.12); }
      emit('pano', { on });
    }
    const goal = on ? Math.min(this.scale.width / mw, this.scale.height / mh) : (this.devZoom || ZOOM); // devZoom: ?dev=1 only
    cam.setZoom(Math.abs(cam.zoom - goal) < 0.01 ? goal : cam.zoom + (goal - cam.zoom) * 0.2);
    if (on) cam.centerOn(mw / 2, mh / 2);
  }

  moveHero() {
    const k = this.keys;
    let vx = 0, vy = 0;
    if (!this.locked && !this.climbing && !this.fishing) {
      vx = (k.right.isDown || k.right2.isDown) - (k.left.isDown || k.left2.isDown);
      vy = (k.down.isDown || k.down2.isDown) - (k.up.isDown || k.up2.isDown);
    }
    if (this.climbing) {
      this.hero.setVelocity(0, 0);
      if (!this.climbing.moving) this.play('idle-up');
      return;
    }
    if (vx || vy) {
      this.facing = Math.abs(vx) >= Math.abs(vy) && vx ? (vx > 0 ? 'right' : 'left') : (vy > 0 ? 'down' : 'up');
      const n = Math.hypot(vx, vy);
      const rd = 1 + (this.roadWorld?.speed(this.hero.x, this.hero.y + 6) || 0); // V2 Sprint 7: roads are quicker to walk on
      this.hero.setVelocity((vx / n) * SPEED * this.speedMul * rd, (vy / n) * SPEED * this.speedMul * rd);
      this.play(`walk-${this.facing}`);
    } else {
      this.hero.setVelocity(0, 0);
      this.play(`idle-${this.facing}`);
    }
    this.hero.setDepth(this.hero.y);
  }

  // trees sway; a canopy turns see-through when the hero is hidden behind it
  updateCanopies(t) {
    const h = this.hero;
    for (const tr of this.trees) {
      if (tr.falling || Math.abs(tr.x - h.x) > 300 || Math.abs(tr.y - h.y) > 220) continue;
      tr.img.setAngle(this.wind.sway(t, tr.phase, tr.amp));
      const { o } = tr;
      const behind = (h.y < o.yb - 2 && h.y > o.yb - o.h && h.x > o.x + 3 && h.x < o.x + o.w - 3);
      tr.img.alpha += ((behind ? FADE_ALPHA : 1) - tr.img.alpha) * 0.18;
    }
  }

  updateGrass(t) {
    const h = this.hero;
    for (const g of this.tufts) {
      if (Math.abs(g.img.x - h.x) > 190 || Math.abs(g.img.y - h.y) > 140) continue;
      const near = Math.abs(g.img.x - h.x) < 9 && Math.abs(g.img.y - h.y) < 7 && (h.body.speed > 5);
      if (near) g.rustle = 220;
      g.rustle = Math.max(0, g.rustle - 16);
      const base = this.wind.sway(t, g.phase, 3);
      g.img.setAngle(base + (g.rustle ? Math.sin(t / 25) * 9 : 0));
    }
  }

  frontPoint(dist = REACH * 0.6) {
    const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[this.facing];
    return { x: this.hero.x + d[0] * dist, y: this.hero.y + d[1] * dist };
  }

  nearest() {
    const p = this.frontPoint();
    let best = null, bd = Infinity;
    for (const it of this.targets) {
      if (it.gone || it.falling || it.kind === 'sign') continue;
      const dist = Math.hypot(it.x - p.x, it.y - p.y);
      if (dist < it.range && dist < bd) { best = it; bd = dist; }
    }
    return best;
  }

  // water the hero is facing, if any (only with the rod)
  // shore cells: water with land close by. The fireflies hover here
  regionAtXY(x, y) {
    const T = this.map.tile, row = this.map.biome[Math.floor(y / T)];
    return row ? +row[Math.floor(x / T)] : 4;
  }
  waterEdges() {
    const T = this.map.tile, g = this.map.grid, out = [];
    const w = (cx, cy) => { const r = g[cy], ch = r && r[cx]; return ch === 'w' || ch === 'b'; };
    for (let cy = 2; cy < g.length - 2; cy += 2) for (let cx = 2; cx < g[0].length - 2; cx += 2) {
      if (w(cx, cy) && !(w(cx + 2, cy) && w(cx - 2, cy) && w(cx, cy + 2) && w(cx, cy - 2))) out.push([cx * T + 4, cy * T + 4]);
    }
    return out;
  }
  waterAhead() {
    for (let d = 8; d <= 34; d += 4) {
      const p = this.frontPoint(d);
      if (this.waterAt(p.x, p.y)) return p;
    }
    return null;
  }

  // with the rod out and water in front, casting wins over picking small things off the bank
  fishable(it) {
    return this.tool === 'rod' && (!it || (it.pool || ['stones', 'bush'].includes(it.kind))) && !!this.waterAhead();
  }

  labelOf(it) {
    if (it.kind === 'tree' && it.fruit) return this.res2.label(it, this.tool, this.climbing); // DEMO REV2
    if (it.kind === 'bush' && this.res2) return this.res2.bushLabel(it, this.tool); // DEMO REV2
    if (it.kind === 'tree') return this.climbing ? '摘果（C 下樹）' : (this.tool === 'axe' ? `砍${SIZE_NAME[it.size]}樹` : '搖一搖樹') + '　C 爬樹';
    if (it.kind === 'rock') return it.vein ? (this.tool === 'pick' ? '開採礦脈（一定有礦石）' : '礦脈：需要鎬子') : this.tool === 'pick' ? `開採${SIZE_NAME[it.size]}石` : '需要鎬子';
    if (it.kind === 'stump') return this.tool === 'pick' ? '挖樹根（之後可以蓋東西）' : '樹墩（鎬子可以挖掉樹根）';
    return it.label;
  }

  // a notice board reads itself out when you stand next to it
  updateSign() {
    const h = this.hero;
    const sg = this.locked || this.pano || this.climbing ? null : this.signs.find(t => Math.abs(t.x - h.x) < t.range && Math.abs(t.y - h.y) < t.range);
    if (!sg) { this.signTip.setVisible(false); return; }
    this.signTip.setText(sg.text).setPosition(sg.x, sg.o.yb - sg.o.h - 2).setVisible(true);
  }

  updateHint() {
    this.updateSign();
    if (this.locked || this.pano) { this.hint.setVisible(false); return; }
    if (this.climbing) { this.hint.setText('E 摘果　C 下樹').setPosition(this.hero.x, this.hero.y - 36).setVisible(true); return; }
    if (this.fishing) { this.hint.setText(this.fishing.state === 'bite' ? 'E 拉竿！' : 'E 收竿').setPosition(this.hero.x, this.hero.y - 34).setVisible(true); return; }
    const it = this.nearest();
    if (this.fishable(it)) { this.hint.setText('E 拋竿').setPosition(this.hero.x, this.hero.y - 34).setVisible(true); return; }
    if (it) { this.hint.setText(`E ${this.labelOf(it)}`).setPosition(it.x, it.y - (it.o ? Math.min(it.o.h, 30) : 18)).setVisible(true); return; }
    this.hint.setVisible(false);
  }

  interact() {
    if (this.climbing) return this.pluck();
    if (this.fishing) return this.reel();
    if (this.userWorld.riding) return this.userWorld.dismount();
    const it = this.nearest();
    if (this.fishable(it)) return this.cast();
    if (!it) return;
    if (it.kind === 'tag') {
      if (it.id === 'house') return this.enterCabin();
      const room = INTERIOR[it.id];
      if (room && (buildLevel(room) > 0 || OPEN_AT_LV0.includes(room))) return this.enterInterior(room);
      return emit('interact', { id: it.id, label: it.label });
    }
    if (it.kind === 'equip') return emit('equip:open', { uid: it.uid }); // V2 Sprint 8B
    if (it.kind === 'chest') return this.chests.open(it);
    if (it.kind === 'discover') return this.discover?.open(it); // FC-FINAL-013
    if (it.kind === 'survey') return this.survey.open(it);
    // FC-FINAL-005: ground pickups (pool 'ground') also have kind 'stone' when they roll a stone; only the boundary tablets
    // (world/stones.js, no pool) open the tablet panel. A ground stone falls through to pick() below.
    if (it.kind === 'stone' && !it.pool) return this.stones.open(it);
    if (it.kind === 'outpost') return this.outposts.open();
    if (it.kind === 'well') return this.well.open();
    if (it.kind === 'portal' || it.kind === 'isle') return this.island.open(it);
    if (it.kind === 'npc') return emit('npc', { id: it.id, where: REGIONS[this.regionAtXY(it.x, it.y)] });
    if (it.kind === 'animal') {
      const got = this.animals.pet(it.animal, this);
      if (got === 'zzz') emit('toast', { text: '睡著了，別吵醒牠。' });
      else if (got) { emit('toast', { text: it.animal.cfg.msg }); this.gain(got, it.x, it.y - 18); }
      return;
    }
    if (it.kind === 'tree' && it.fruit) return this.res2.use(it); // DEMO REV2 (D5: wild fruit trees are not chopped)
    if (it.kind === 'tree') return this.tool === 'axe' ? this.chop(it) : this.shake(it, 8000, [['branch', 0.5], ['leaf', 0.3], ['fruit', 0.2]]);
    if (it.kind === 'bush' && this.tool === 'axe' && this.res2) return this.res2.chopBush(it); // DEMO REV2: bushes are cleared with the axe
    if (it.kind === 'bush') return this.shake(it, 6000, [['berry', 0.6], ['leaf', 0.3], ['branch', 0.1]]);
    if (it.kind === 'rock') return this.mine(it);
    if (it.kind === 'stump') return this.dig(it);
    if (it.kind === 'vehicle') return this.userWorld.ride(it);
    if (it.kind === 'lantern') return this.takeLantern(it);
    if (it.kind === 'torch') return this.gear.use(it);
    if (it.pool) return this.pick(it);
    if (it.kind === 'stones') return this.pickStone(it, it.o.tier ?? 2);
  }

  // ---- tools -------------------------------------------------------------------------------
  setTool(tool) {
    const owned = inv.ownedTools();
    if (tool && !owned[tool]) { emit('toast', { text: `還沒有${inv.TOOLS[tool]}。到工作台製作。` }); return; }
    if (this.fishing) this.stopFishing();
    this.tool = tool;
    emit('tool', { tool });
  }

  chips(x, y, tint, n = 8) {
    this.add.particles(x, y, 'leaf', {
      lifespan: 700, speedX: { min: -30, max: 30 }, speedY: { min: -40, max: -10 }, gravityY: 120,
      rotate: { min: 0, max: 360 }, alpha: { start: 1, end: 0 }, tint, emitting: false,
    }).setDepth(9800).explode(n);
  }

  chop(it) {
    if (it.falling) return;
    if (it.size >= 3 && needPermit('timber')) return;
    this.swing.use('axe');
    it.hp--;
    const img = it.img;
    this.tweens.add({ targets: img, angle: { from: -2.5, to: 2.5 }, duration: 55, yoyo: true, repeat: 3, onComplete: () => img.setAngle(0) });
    this.chips(img.x + (this.hero.x < img.x ? -4 : 4), img.y - 12, [0x8a5a2e, 0xb98a50]);
    if (it.hp > 0) return;
    this.fell(it);
  }

  fell(it) {
    it.falling = true;
    const { img, o } = it;
    const dir = this.hero.x < img.x ? 1 : -1;
    if (it.rect) { this.walls.remove(it.rect, true, true); it.rect = null; }
    if (o.collide) this.unbucket(o.collide);
    this.trees.splice(this.trees.indexOf(it), 1);
    this.targets.splice(this.targets.indexOf(it), 1);
    this.tweens.add({
      targets: img, angle: dir * 82, duration: 750, ease: 'Cubic.easeIn',
      onComplete: () => {
        this.add.particles(img.x + dir * o.h * 0.4, img.y - 6, 'leaf', {
          lifespan: 1300, speedX: { min: -45, max: 45 }, speedY: { min: -30, max: 5 }, gravityY: 60,
          rotate: { min: 0, max: 360 }, alpha: { start: 1, end: 0 }, tint: [0x7fb36a, 0xd9a03a], emitting: false,
        }).setDepth(9800).explode(16);
        this.tweens.add({ targets: img, alpha: 0, duration: 500, onComplete: () => img.destroy() });
        this.gain('wood', img.x + dir * 14, img.y - 12);
        for (let i = 1; i < WOOD_BY_SIZE[it.size]; i++) inv.add('wood', 1);
        this.time.delayedCall(250, () => this.gain('branch', img.x - dir * 8, img.y - 10));
        if (specialty(this.regionAtXY(img.x, img.y), 'tree')) for (let i = 0; i < it.size; i++) if (Math.random() < 0.6) this.time.delayedCall(600 + i * 150, () => this.gain(specialty(this.regionAtXY(img.x, img.y), 'tree'), img.x, img.y - 16));
        const [bid, bn] = TREE_BONUS[o.r] || TREE_BONUS.C;
        for (let i = 0; i < it.size; i++) if (Math.random() < bn * 0.5) this.time.delayedCall(450 + i * 150, () => this.gain(bid, img.x + dir * 10, img.y - 14));
      },
    });
    this.addStump(it, clock.day);
    this.saveResources();
    this.birds.treeFelled(o.yb);
    emit('toast', { text: `倒下了！樹墩留著，${TREE_NEED[it.size]} 天後會長回來（答題會讓它長得快一點；用鎬子挖掉樹根就不再長）。` });
  }

  // the stump a felled tree leaves and its regrowth record (`day` = the day it was cut); used by fell() and loadResources()
  addStump(it, day) {
    const { o } = it, x = o.x + o.w / 2;
    const stump = this.add.image(x, o.yb, this.stumpKey(o)).setOrigin(0.5, 1).setDepth(o.yb - 0.5);
    const f = { o, stump, day, need: TREE_NEED[it.size], size: it.size };
    this.felled.push(f);
    const st = { kind: 'stump', img: stump, rect: null, o, f, size: it.size, x, y: o.yb - 2, range: 16, label: '樹墩' };
    this.targets.push(st); f.target = st;
    return f;
  }

  // ---- FC-FINAL-006: resource state across reloads ----------------------------------------------------------------
  // forest-camp.resources = { v: 1, felled: [[x, yb, day], ...], mined: [[x, yb, day], ...], piles: [[x, yb], ...] }
  // x / yb are the map object's own position (the same identity as rootKey() and forest-camp.cleared); day is the game day
  // it was cut or broken (learnBoost moves it earlier). Regrowth rules are unchanged: respawn() decides, as before.
  // Stone piles never come back within a game, so a taken pile stays taken. Nothing else (ground pickups, flowers, bushes)
  // is stored: those regrow by themselves within 90 s or at the next morning. V2 Sprint 7: `plants: [[x, yb, dueDay], ...]` keeps
  // picked flowers / herbs / mushrooms / reeds gone until their regrowth day (1–3 days).
  saveResources() {
    const at = o => [o.x, o.yb];
    const rec = { v: RES_V, felled: this.felled.map(f => [...at(f.o), f.day]), mined: this.mined.map(m => [...at(m.o), m.day]), piles: [...this.pilesTaken].map(k => k.split(',').map(Number)),
      plants: (this.plantSpots || []).filter(p => p.gone && p.due > clock.day).map(p => [p.o.x, p.o.yb, p.due]), ...(this.res2?.save() || {}) }; // V2 Sprint 7 (extra field; older saves simply lack it)
    try { localStorage.setItem(RES_KEY, JSON.stringify(rec)); } catch (e) { /* private mode */ }
  }

  loadResources() {
    this.felled = []; this.mined = []; this.pilesTaken = new Set(); // runs inside create(), before the rest of the scene state
    let rec = null;
    try { rec = JSON.parse(localStorage.getItem(RES_KEY) || 'null'); } catch (e) { rec = null; }
    // no record (older saves, new games), a broken one or another version: start from the map as it is, invent nothing
    if (!rec || typeof rec !== 'object' || Array.isArray(rec) || rec.v !== RES_V) return;
    const list = a => (Array.isArray(a) ? a.slice(0, RES_MAX) : []);
    const keyOf = e => (Array.isArray(e) && Number.isFinite(e[0]) && Number.isFinite(e[1]) ? `${e[0]},${e[1]}` : null);
    const dayOf = e => (Number.isFinite(e[2]) ? Math.min(Math.trunc(e[2]), clock.day) : null); // never a day after today
    const byKey = arr => new Map(arr.map(t => [this.rootKey(t.o), t]));
    const trees = byKey(this.trees), rocks = byKey(this.rocks), piles = byKey(this.targets.filter(t => t.kind === 'stones'));
    const lift = t => { // take a map object out of the world (no reward, no effects)
      if (t.rect) { this.walls.remove(t.rect, true, true); t.rect = null; }
      if (t.o.collide) this.unbucket(t.o.collide);
      const i = this.targets.indexOf(t); if (i >= 0) this.targets.splice(i, 1);
      t.img.destroy();
    };
    for (const e of list(rec.felled)) {
      const k = keyOf(e), t = k && trees.get(k), d = t && dayOf(e);
      if (!t || d === null) continue; // unknown, dug out (cleared) or malformed: skipped
      trees.delete(k); this.trees.splice(this.trees.indexOf(t), 1); lift(t); this.addStump(t, d);
    }
    for (const e of list(rec.mined)) {
      const k = keyOf(e), r = k && rocks.get(k), d = r && dayOf(e);
      if (!r || d === null) continue;
      rocks.delete(k); this.rocks.splice(this.rocks.indexOf(r), 1); lift(r);
      this.mined.push({ o: r.o, day: d, need: r.vein ? veinDays(r.o.x, r.o.yb, d) : ROCK_NEED[r.size] });
    }
    for (const e of list(rec.piles)) {
      const k = keyOf(e), p = k && piles.get(k);
      if (!p) continue;
      piles.delete(k); p.gone = true; lift(p); this.pilesTaken.add(k);
    }
    // V2 Sprint 7: picked plants that are still waiting for their regrowth day
    const spots = new Map((this.plantSpots || []).map(p => [`${p.o.x},${p.o.yb}`, p]));
    for (const e of list(rec.plants)) { const k = keyOf(e), p = k && spots.get(k); if (!p || !Number.isFinite(e[2]) || e[2] <= clock.day) continue; p.gone = true; p.due = Math.min(Math.trunc(e[2]), clock.day + 3); p.img.setVisible(false); }
    this.res2?.load(rec); // DEMO REV2: picked fruit trees and cut bushes
    this.respawn(); // anything already due comes back now, exactly as it would have at the last morning
  }

  // a cut stump drawn from the bottom of the tree's own sprite, plus a pale cut face
  stumpKey(o) {
    const key = `stump-${o.sprite}`;
    if (this.textures.exists(key)) return key;
    const [fx, fy, , fh] = this.map.frames[o.sprite], src = this.textures.get('atlas').getSourceImage();
    const x0 = o.collide ? Phaser.Math.Clamp(o.collide[0] - o.x, 0, o.w - 4) : o.w / 2 - 6;
    const cw = Math.min(o.collide ? o.collide[2] - o.collide[0] : 12, o.w - x0), ch = 9;
    const tex = this.textures.createCanvas(key, cw, ch + 3), c = tex.getContext();
    c.drawImage(src, fx + x0, fy + fh - ch, cw, ch, 0, 3, cw, ch);
    c.fillStyle = '#c8a266'; c.beginPath(); c.ellipse(cw / 2, 3.5, cw / 2, 3.2, 0, 0, 6.3); c.fill();
    c.strokeStyle = '#8d6a3c'; c.lineWidth = 0.6; c.beginPath(); c.ellipse(cw / 2, 3.5, cw / 4, 1.5, 0, 0, 6.3); c.stroke();
    tex.refresh();
    return key;
  }

  mine(it) {
    if (this.tool !== 'pick') return emit('toast', { text: '大石頭要用鎬子才敲得動。到工作台製作鎬子，按 3 拿起。' });
    if ((it.size >= 3 || it.o.kind === 'crystal') && needPermit('mining')) return;
    this.swing.use('pick');
    it.hp--;
    const img = it.img, hx = img.x; // FC-FINAL-016: back to where it was drawn (the mineral layer may draw it with another frame)
    this.tweens.add({ targets: img, x: hx + 1.5, duration: 45, yoyo: true, repeat: 3, onComplete: () => { img.x = hx; } });
    this.chips(it.x, it.y - 8, [0x8a8478, 0xaaa498, 0x5f5a52], 7);
    if (it.hp > 0) return;
    if (it.rect) { this.walls.remove(it.rect, true, true); it.rect = null; }
    if (it.o.collide) this.unbucket(it.o.collide);
    this.rocks.splice(this.rocks.indexOf(it), 1);
    this.targets.splice(this.targets.indexOf(it), 1);
    this.tweens.add({ targets: img, alpha: 0, scaleY: 0.4, duration: 300, onComplete: () => img.destroy() });
    this.chips(it.x, it.y - 8, [0x8a8478, 0xaaa498], 14);
    // REV3: size = effort + stone quantity; geology = minerals (world/geology.js)
    const geo = geologyOf(it), sp = specialty(this.regionAtXY(it.x, it.y), 'rock');
    this.oreFlat ??= { layer: flatLayerOre(this.cache.json.get('minerals')?.rocks), size: meanSizeFactor(this.rocks.filter(r => !r.vein && r.oreP == null).map(r => r.size), ORE_BY_SIZE) };
    const drop = rockDrops({ size: it.size, geology: geo, oreChance: it.oreP != null ? this.oreFlat.layer : (ORE_BASE[it.o.r] ?? 0.15) * this.oreFlat.size, special: sp, boost: oreBoost() });
    for (let i = 1; i < drop.stone; i++) inv.add('stone', 1);
    this.gain('stone', it.x, it.y - 12);
    if (drop.crystal && geo === 'crystal') this.time.delayedCall(300, () => { this.gain('crystal', it.x + 6, it.y - 12); emit('toast', { text: '水晶岩敲下一塊水晶！' }); });
    const extra = sp && drop[sp] - (geo === 'crystal' && sp === 'crystal' ? 1 : 0); if (extra > 0) this.time.delayedCall(450, () => this.gain(sp, it.x - 6, it.y - 14));
    // FC-FINAL-016: it.oreP = the mineral layer's odds (deposits 1; the rest scaled so the region's expected ore is unchanged)
    if (drop.ore) this.time.delayedCall(300, () => { this.gain('ore', it.x + 6, it.y - 12); emit('toast', { text: geo === 'deposit' ? '礦脈：敲出礦石！' : '石頭裡有礦石！' }); });
    this.mined.push({ o: it.o, day: clock.day, need: it.vein ? veinDays(it.o.x, it.o.yb, clock.day) : ROCK_NEED[it.size] });
    this.saveResources();
  }

  pickStone(it, n) {
    it.gone = true;
    this.pilesTaken.add(this.rootKey(it.o)); this.saveResources();
    if (it.rect) { this.walls.remove(it.rect, true, true); it.rect = null; }
    if (it.o.collide) this.unbucket(it.o.collide);   // the box also lives in the blocked() buckets; leaving it there made the spot a permanent wall
    this.chips(it.x, it.y - 2, [0x8a8478, 0xaaa498], 4);
    it.img.destroy();
    this.targets.splice(this.targets.indexOf(it), 1);
    for (let i = 1; i < n; i++) inv.add('stone', 1);
    this.gain('stone', it.x, it.y - 6);
  }

  // ---- climbing ----------------------------------------------------------------------------
  tryClimb() {
    if (this.fishing) return;
    const p = this.frontPoint(), tr = this.trees.find(t => Math.hypot(t.x - p.x, t.y - p.y) < t.range && !t.falling);
    if (!tr) return emit('toast', { text: '站到樹幹前面再按 C 爬樹。' });
    const h = this.hero, top = Math.max(12, tr.o.yb - Math.min(tr.o.h * 0.5, 40));
    this.climbing = { tree: tr, moving: true, cool: 0 };
    h.body.enable = false; h.setVelocity(0, 0); h.setDepth(9400);
    this.play('idle-up');
    this.tweens.add({ targets: h, x: tr.x, y: top, scale: 0.8, duration: 600, ease: 'Sine.easeInOut', onComplete: () => { this.climbing.moving = false; } });
    emit('toast', { text: '爬上樹了。E 摘果，C 下樹。' });
  }

  pluck() {
    const c = this.climbing; if (c.moving) return;
    if (this.time.now < c.cool) return emit('toast', { text: '這裡剛摘過，換個樹枝試試。' });
    c.cool = this.time.now + 3500;
    if (c.tree.fruit) return this.res2.harvest(c.tree); // DEMO REV2: a wild fruit tree gives its own fruit, on its own schedule
    // REV3 (approved exploit fix): an ordinary tree gives CLIMB_PICKS picks a day and at most one 野果; saved, so reloading does not reset it
    const t = c.tree, rec = this.res2.daily(t.o);
    if (rec.pick >= CLIMB_PICKS) return emit('toast', { text: '這棵樹今天能摘的都摘了，明天再來。' });
    rec.pick++;
    const id = this.res2.wildFruit(rec, roll([['fruit', 0.5], ['leaf', 0.2], ['branch', 0.15], ['egg', 0.15]]));
    this.saveResources();
    this.tweens.add({ targets: t.img, angle: { from: -1.5, to: 1.5 }, duration: 80, yoyo: true, repeat: 2, onComplete: () => t.img.setAngle(0) });
    if (id === 'egg') { emit('toast', { text: '樹洞裡有一顆鳥蛋！鳥兒飛走了。' }); this.birds.treeFelled(t.o.yb); }
    this.gain(id, this.hero.x, this.hero.y - 14);
  }

  descend() {
    const c = this.climbing; if (!c || c.moving) return;
    c.moving = true;
    const h = this.hero, t = c.tree;
    this.tweens.add({
      targets: h, x: t.x, y: t.o.yb + 8, scale: 1, duration: 500, ease: 'Sine.easeInOut',
      onComplete: () => { h.body.reset(h.x, h.y); h.body.enable = true; this.climbing = null; this.facing = 'down'; },
    });
  }

  // ---- fishing -----------------------------------------------------------------------------
  cast() {
    const near = this.waterAhead(); if (!near) return;
    const wp = waterPermit(this.regionAtXY(near.x, near.y)); if (wp && needPermit(wp)) return;
    // throw out into the middle of the river, not onto the bank
    const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[this.facing];
    let target = near;
    for (let e = 4, far = rnd(18, 42); e <= far; e += 4) {
      const c = { x: near.x + d[0] * e, y: near.y + d[1] * e };
      if (!this.waterAt(c.x, c.y) || !this.waterAt(c.x + d[1] * 6, c.y + d[0] * 6)) break;
      target = c;
    }
    this.swing.use('rod');
    this.fishing = { state: 'wait', x: target.x, y: target.y, at: this.time.now + rnd(2000, 6000), ripple: 0 };
    const f = this.fishing;
    emit('toast', { text: `${waterOf(this.regionAtXY(f.x, f.y)).name}（今天免挑戰的魚還剩 ${freeLeft()}／${freeMax()}）` });
    f.bobber = this.add.image(this.hero.x, this.hero.y - 14, 'fish', 15).setDepth(9300).setScale(0.7);
    const dist = Math.hypot(f.x - this.hero.x, f.y - this.hero.y);
    this.tweens.add({ targets: f.bobber, x: f.x, duration: 300 + dist * 6, ease: 'Sine.easeOut' });
    this.tweens.add({ targets: f.bobber, y: { from: this.hero.y - 14, to: f.y }, duration: 300 + dist * 6, ease: 'Quad.easeIn' });
    this.tweens.add({ targets: f.bobber, scale: { from: 1, to: 0.7 }, duration: 300 + dist * 6 });
    this.hero.setVelocity(0, 0);
    this.play(`idle-${this.facing}`);
  }

  updateFishing(t) {
    const f = this.fishing; if (!f) return;
    if (f.state === 'quiz') return;
    if (Math.hypot(this.hero.x - f.x, this.hero.y - f.y) > 110) return this.stopFishing('離太遠了，收竿。');
    if (t > f.ripple) {
      f.ripple = t + (f.state === 'bite' ? 350 : 1400);
      const r = this.add.ellipse(f.x, f.y + 3, 6, 3).setStrokeStyle(0.7, 0xffffff, 0.7).setDepth(9290);
      this.tweens.add({ targets: r, scaleX: 3, scaleY: 3, alpha: 0, duration: 900, onComplete: () => r.destroy() });
    }
    if (f.state === 'wait' && t > f.at) {
      f.state = 'bite'; f.until = t + 1200;
      f.mark = this.add.text(f.x, f.y - 12, '!', { fontFamily: 'sans-serif', fontSize: '10px', color: '#ff6a5a', stroke: '#fff', strokeThickness: 2 }).setOrigin(0.5).setDepth(9400);
      this.tweens.add({ targets: f.bobber, y: f.y + 2, duration: 90, yoyo: true, repeat: 6 });
    } else if (f.state === 'bite' && t > f.until) {
      this.stopFishing('魚跑掉了。再試一次。');
    }
  }

  reel() {
    const f = this.fishing;
    if (f.state === 'quiz') return;
    if (f.state === 'wait') return this.stopFishing('拉太早了，什麼都沒有。');
    const reg = this.regionAtXY(f.x, f.y), water = waterOf(reg);
    const id = weightedRoll(water.fish, regionWeather(clock.day, reg).type), d = FISH_D[id], capped = freeLeft() <= 0; // REV3: the weather at the fishing spot
    f.id = id; f.reg = reg; f.quiz = d > 1 || capped;
    if (f.quiz) {
      if (!window.__learn?.ready) {
        if (capped) return this.stopFishing('今天免挑戰的魚釣完了，要答題才能再釣。題庫還在載入，等一下。');
        return this.landFish(id);
      }
      f.state = 'quiz'; f.mark?.destroy();
      emit('toast', { text: capped ? `今天免挑戰的 ${freeMax()} 條魚釣完了，之後每一條都要答對一題。` : d > 2 ? '好大一條！答對才拉得上來。' : '有點重！答對才拉得上來。' });
      emit('fishquiz', { id, d, capped });
      return;
    }
    this.landFish(id);
  }

  finishFish(ok) {
    const f = this.fishing; if (!f || f.state !== 'quiz') return;
    if (ok) this.landFish(f.id); else this.stopFishing('魚掙脫了。沒有任何損失，再拋一次。');
  }

  landFish(id) {
    const f = this.fishing;
    const { x, y } = this.hero;
    const free = !f.quiz, left = free ? useFree() : freeLeft(), first = dexAdd(id, f.reg ?? 4), water = waterOf(f.reg ?? 4);
    const pic = this.add.image(f.x, f.y, 'fish', FISH[id]).setDepth(9500);
    this.tweens.add({ targets: pic, x, y: y - 24, duration: 450, ease: 'Sine.easeOut', onComplete: () => this.tweens.add({ targets: pic, y: y - 38, alpha: 0, duration: 700, onComplete: () => pic.destroy() }) });
    this.time.delayedCall(450, () => this.gain(id, x, y - 30));
    this.stopFishing();
    if (first) emit('toast', { text: `${water.name}的新魚種：${ITEMS[id]}！（魚圖鑑在研究所）` });
    else if (FISH_D[id] > 2) emit('toast', { text: '稀有的魚！' });
    else if (free) emit('toast', { text: left > 0 ? `今天免挑戰的魚還剩 ${left} 條。` : `今天免挑戰的魚釣完了，之後每一條都要答對一題。` });
  }

  stopFishing(msg) {
    const f = this.fishing; if (!f) return;
    f.bobber?.destroy(); f.mark?.destroy(); this.fishing = null;
    if (msg) emit('toast', { text: msg });
  }

  // ---- gathering ---------------------------------------------------------------------------
  shake(it, cooldown, table) {
    // REV3: the daily shake count is saved (res2.daily), so a reload no longer gives a tree or bush a fresh shake
    const rec = this.res2 ? this.res2.daily(it.o) : (it.shook?.day === clock.day ? it.shook : (it.shook = { day: clock.day, shake: 0, fruit: 0 }));
    if (rec.shake >= SHAKES[it.kind]) return emit('toast', { text: it.kind === 'tree' ? '這棵樹今天搖過了，明天再來。' : '這叢灌木今天翻過兩次了，明天再來。' });
    if (this.time.now < it.cool) return emit('toast', { text: it.kind === 'tree' ? '剛搖過，樹葉還在飄，等一下再來。' : '剛翻過，等一下再來。' });
    it.cool = this.time.now + cooldown;
    rec.shake++;
    const img = it.img;
    this.tweens.add({ targets: img, angle: { from: -3, to: 3 }, duration: 70, yoyo: true, repeat: 5, onComplete: () => img.setAngle(0) });
    const top = img.y - (it.o.h * (it.kind === 'tree' ? 0.7 : 0.5));
    this.add.particles(img.x + (it.kind === 'tree' ? 0 : it.o.w / 2), top, 'leaf', {
      lifespan: 1600, speedX: { min: -25, max: 25 }, speedY: { min: -5, max: 15 }, gravityY: 35,
      rotate: { min: 0, max: 360 }, alpha: { start: 1, end: 0 }, tint: [0x7fb36a, 0xd9a03a], emitting: false,
    }).setDepth(9800).explode(10);
    const id = this.res2 ? this.res2.wildFruit(rec, roll(table)) : roll(table), spb = it.kind === 'bush' ? specialty(this.regionAtXY(img.x, img.y), 'bush') : null;
    this.saveResources();
    this.time.delayedCall(350, () => this.gain(id, img.x, top + 10));
    if (spb && Math.random() < 0.5) this.time.delayedCall(600, () => this.gain(spb, img.x, top));
  }

  reedAt(it) { return it.cat === 'cattail' && REED_REGIONS.includes(this.regionAtXY(it.cx ?? it.x, it.cy ?? it.y)); }

  pick(it) {
    const id = this.reedAt(it) ? 'reed' : it.kind; // FC-FINAL-012: cattails in the lake / marsh regions give reeds
    if (id === 'mushroom' && [3, 6].includes(this.regionAtXY(it.x, it.y)) && needPermit('forage')) return;
    // FC-FINAL-005: a ground pickup stays where it is when neither the backpack nor the warehouse has room (nothing is lost)
    if (it.pool === 'ground' && !canKeep(id)) return emit('toast', { text: `背包放不下${ITEMS[id] || id}了（最多 ${inv.MAX_KINDS} 種、每種 ${inv.MAX_EACH} 個），${ITEMS[id] || id}先留在原地。` });
    it.gone = true;
    if (id === 'stone') this.chips(it.x, it.y - 2, [0x8a8478, 0xaaa498], 4);
    else {
      this.add.particles(it.x, it.y - 2, 'petal', {
        lifespan: 900, speedX: { min: -20, max: 20 }, speedY: { min: -30, max: -8 }, gravityY: 60,
        alpha: { start: 1, end: 0 }, tint: [0xf2b6c8, 0xffffff, 0xf6e27a], emitting: false,
      }).setDepth(9800).explode(7);
    }
    it.img.setVisible(false);
    for (let i = 1; i < (it.n || 1); i++) inv.add(id, 1);
    this.gain(id, it.x, it.y - 6);
    if (it.pool === 'plant') { it.due = clock.day + plantDays(it.o.x, it.o.yb, clock.day, id === 'reed'); this.saveResources(); }
    else this.time.delayedCall(90000, () => this.regrowPlant(it));
  }

  // FC-FINAL-013: a ground pickup does not come back on the same spot: it turns up somewhere else in its zone, on ground that
  // suits it (same habitat rules as buildSpots), at least ~100 px away — so gathering means looking around, not camping on one
  // spot. The zone, and so the number of pickups per region, stays the same (early-game supply unchanged). Not saved.
  moveGround(it) {
    const [x0, y0, x1, y1, zoneW] = it.zone, hk = (x, y) => (this.habitat ? HAB[this.habitat.at(x, y)].key : null);
    const rnd = stream(it.cx | 0, it.cy | 0, clock.day * 7 + (it.moves = (it.moves || 0) + 1)); // V2 Sprint 7.4: seeded, not Math.random
    for (let i = 0; i < 80; i++) {
      const p = this.freeSpot(x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0), 10);
      if (p.x < x0 - 20 || p.x > x1 + 20 || p.y < y0 - 20 || p.y > y1 + 20 || Math.hypot(p.x - it.cx, p.y - it.cy) < 100) continue;
      if (this.targets.some(t => t !== it && t.pool === 'ground' && Math.hypot(t.cx - p.x, t.cy - p.y) < 24)) continue;
      if (this.wet && !this.landOk(p.x, p.y, 5)) continue; // FC-FINAL-015: never regrow on the painted shoreline water
      if (!this.reachableAt(p.x, p.y, 13)) continue; // V2 Sprint 7.4: same accessibility rule as the first placement
      const k = hk(p.x, p.y); if (k && i < 60 && rnd() > (GROUND_SUIT[k] ?? 0) / 1.2) continue;
      it.cx = p.x; it.cy = p.y; it.hab = k; it.weights = (k && GROUND_W[k]) || zoneW; return true;
    }
    return false; // nowhere better: it regrows where it was
  }

  regrowPlant(it) {
    if (!it.gone) return;
    // FC-FINAL-015: an intermittent "img.setTexture is not a function" came from here (90 s regrow timer). Its stack matched an
    // FC-013 development build and could not be reproduced with the current code; still, a spot whose picture is gone or is
    // not a texture object (or that was removed from the world meanwhile) is skipped instead of throwing inside the timer.
    if (!it.img || typeof it.img.setTexture !== 'function' || !it.img.scene || !this.targets.includes(it)) { console.warn('[regrow] skipped a spot without a live picture', it.kind, it.cx, it.cy); return; }
    if (it.pool === 'ground' && it.zone) this.moveGround(it);
    it.gone = false; it.due = 0; this.applyType(it, this.roll(this.pools[it.pool], it.tex, it.weights, unit(it.cx | 0, it.cy | 0, clock.day * 31 + (it.rolls = (it.rolls || 0) + 1))));
    it.img.setVisible(true).setAlpha(0); this.tweens.add({ targets: it.img, alpha: 1, duration: 600 });
  }

  itemName(id) { return ITEMS[id] || id; }
  gain(id, x, y) {
    inv.add(id, 1);
    if (gatherBonus(id)) { inv.add(id, 1); emit('toast', { text: `${ITEMS[id]}正當季，多找到 1 個。` }); }
    else if (weatherBonus(id, weather.local.kind === 'snow' ? null : weather.local.type)) { inv.add(id, 1); emit('toast', { text: `${weather.local.type === 'rain' ? '雨後' : '霧裡'}的${ITEMS[id]}特別好找，多找到 1 個。` }); } // V2 Sprint 8C
    const txt = this.add.text(x, y, `+1 ${ITEMS[id]}`, { fontFamily: '"Noto Sans TC", sans-serif', fontSize: '7px', color: '#fff', stroke: '#14210f', strokeThickness: 2 })
      .setOrigin(0.5, 1).setDepth(9999).setResolution(4);
    this.tweens.add({ targets: txt, y: y - 16, alpha: 0, duration: 1100, ease: 'Sine.easeOut', onComplete: () => txt.destroy() });
  }

  // ---- day cycle, saving, the cabin ----------------------------------------------------------
  onNewDay() {
    for (const it of this.targets) if (it.gone && it.pool && !(it.due > clock.day)) this.regrowPlant(it);
    this.saveResources();
    this.respawn();
  }

  respawn() {
    for (const f of [...this.felled]) {
      if (clock.day - f.day + respawnBonus() < f.need) continue;
      this.felled.splice(this.felled.indexOf(f), 1); f.stump.destroy();
      this.targets.splice(this.targets.indexOf(f.target), 1);
      const t = this.addTree(f.o); t.img.setAlpha(0); this.tweens.add({ targets: t.img, alpha: 1, duration: 800 });
      if (f.o.collide) this.bucketBox(f.o.collide);
    }
    for (const m of [...this.mined]) {
      if (clock.day - m.day + respawnBonus() < m.need) continue;
      this.mined.splice(this.mined.indexOf(m), 1);
      const img = this.add.image(m.o.x, m.o.yb, 'atlas', m.o.sprite).setOrigin(0, 1).setDepth(m.o.yb).setAlpha(0);
      this.addRock(m.o, img, m.o.collide ? this.solid(...m.o.collide) : null); if (m.o.collide) this.bucketBox(m.o.collide); this.tweens.add({ targets: img, alpha: 1, duration: 800 });
    }
    this.res2?.respawn(); // DEMO REV2
    this.saveResources();
  }

  // the first time a question is finished, what the pack is about helps that part of the land grow back sooner
  learnBoost({ pack, mode }) {
    const kind = BOOST_PACK[pack]; if (!kind) return;
    const d = mode === 'independent' ? 2 : 1;
    let n = 0;
    if (kind === 'tree' || kind === 'all') for (const f of this.felled) { f.day -= d; n++; }
    if (kind === 'rock' || kind === 'all') for (const m of this.mined) { m.day -= d; n++; }
    if (kind === 'plant' || kind === 'all') for (const it of this.targets) if (it.gone && it.pool) { this.regrowPlant(it); n++; }
    if (n) {
      this.respawn(); // also saves the earlier regrowth days (FC-FINAL-006)
      emit('toast', { text: `學會的東西讓${{ tree: '樹林', rock: '岩地', plant: '花草', all: '整片土地' }[kind]}長得快了一點。` });
    }
  }

  restAt(mode) {
    if (mode === 'save') return this.saveGame(true);
    rest(this, mode, () => this.saveGame(false));
  }

  saveGame(toast) {
    persist();
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, hero: { x: Math.round(this.hero.x), y: Math.round(this.hero.y), facing: this.facing }, tool: this.tool }));
    } catch (e) { /* private mode */ }
    if (toast) emit('toast', { text: `已存檔：第 ${clock.day} 天。背包、挑戰進度和工具本來就會自動保存。` });
  }

  loadGame() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { s = null; }
    if (!s?.hero || this.blocked(s.hero.x, s.hero.y, 0)) return;
    const pg = this.map.gates?.pier, isl = pg?.island; // FC-FINAL-016: never strand a save on the lake island before its crossing exists
    if (isl && !worldState.isOpen('pier') && s.hero.x >= isl.x0 && s.hero.x <= isl.x1 && s.hero.y >= isl.y0 && s.hero.y <= isl.y1) { const p = this.freeSpot(pg.shore.x, pg.shore.y, 8); s.hero.x = p.x; s.hero.y = p.y; } // the nearest dry ground by the dock
    this.hero.setPosition(s.hero.x, s.hero.y); this.facing = s.hero.facing || 'down';
    this.cameras.main.centerOn(s.hero.x, s.hero.y);
  }

  enterInterior(building) {
    this.hero.setVelocity(0, 0); this.locked = true;
    const cam = this.cameras.main;
    cam.fadeOut(250, 0, 0, 0);
    cam.once('camerafadeoutcomplete', () => { this.scene.pause(); this.scene.setVisible(false); this.scene.launch('interior', { building }); cam.resetFX(); });
  }

  // back outside: stand in front of the door we came through
  exitInterior(building) {
    const id = Object.keys(INTERIOR).find(k => INTERIOR[k] === building), door = this.targets.find(t => t.id === id);
    if (door) { this.hero.setPosition(door.x, door.y + 12); this.facing = 'down'; }
  }

  enterCabin() {
    this.hero.setVelocity(0, 0); this.locked = true;
    const cam = this.cameras.main;
    cam.fadeOut(250, 0, 0, 0);
    cam.once('camerafadeoutcomplete', () => { this.scene.pause(); this.scene.setVisible(false); this.scene.launch('cabin'); cam.resetFX(); });
  }
}
