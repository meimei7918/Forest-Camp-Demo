// V2 Sprint 5, developer mode only: an in-game NPC lineup to decide the Pixel Crawler direction BEFORE anything is replaced.
// Row 1: the hero and today's cast (Farm RPG recolours), idle facing down. Row 2: Pixel Crawler Free 2.11
// candidates (unmodified sheets in assets/art/npc/pc/) at their native 1:1 pixel size, with the resident each is proposed for.
// Each candidate also has a walker that paces left and right (its walk sheet, mirrored for the other direction).
// Drawn above the scenery (depth 90000+) so trees never hide a candidate; depth sorting is checked with a real NPC, not here.
// Nothing here touches NPC ids, affinity, dialogue, schedules or saves; the sprites are removed with the same button.
const PC = [ // [file key, proposed resident, idle frame size, walk frame size, idle origin x, feet row in idle frame, feet row in walk frame]
  ['knight', '凱爾（守衛）', 32, 64, 14.5 / 32, 32, 64],
  ['wizard', '莫里斯（巫師）', 32, 64, 16.5 / 32, 32, 64],
  ['rogue', '老周（巡山員）', 32, 64, 16.5 / 32, 32, 64],
  ['peasant', '禾生（農人）', 64, 64, 0.5, 48, 48],
  ['tavernA', '艾文（磨坊主）', 64, 64, 28.5 / 64, 48, 48],
  ['tavernB', '米菈（養蜂人）', 64, 64, 0.5, 48, 48],
];
const MISSING = ['芙蘿（植物研究員）', '瑪琳（藥草師）', '石恩（礦工）', '伊娜（商隊）'];
const CAST = [['hero', '主角'], ['hao', '阿禾'], ['lia', '莉亞'], ['ellis', '艾莉絲'], ['nora', '諾拉'], ['wan1', '米娜'], ['wan2', '老周'], ['ren', '雷恩'], ['yan', '小岩'], ['qi', '琪琪'], ['fisher', '阿川']];

let shown = null;
const label = (s, x, y, t, c = '#fff') => s.add.text(x, y, t, { fontFamily: 'sans-serif', fontSize: '5px', color: c, stroke: '#000', strokeThickness: 2, resolution: 4 }).setOrigin(0.5, 0).setDepth(99999);

export function lineup(s) {
  if (shown) { shown.forEach(o => o.destroy()); shown = null; return '對照列已移除'; }
  const need = PC.filter(([k]) => !s.textures.exists(`pc-${k}-idle`));
  if (need.length) {
    for (const [k, , fi, fw] of need) {
      s.load.spritesheet(`pc-${k}-idle`, `assets/art/npc/pc/${k}_idle.png`, { frameWidth: fi, frameHeight: fi });
      s.load.spritesheet(`pc-${k}-walk`, `assets/art/npc/pc/${k}_walk.png`, { frameWidth: fw, frameHeight: fw });
    }
    s.load.once('complete', () => lineup(s)); s.load.start(); return '載入候選素材…';
  }
  const objs = shown = [], x0 = s.hero.x - 150, y1 = s.hero.y - 40, y2 = s.hero.y + 40, gap = 30;
  objs.push(label(s, x0 - 34, y1 - 30, '現有角色（Farm RPG 重新上色）', '#ffd27a').setOrigin(0, 0));
  CAST.forEach(([id, name], i) => {
    const key = id === 'hero' ? 'idle' : `npc-${id}`, x = x0 + i * gap; if (!s.textures.exists(key)) return;
    const a = `lu-${id}`; if (!s.anims.exists(a)) s.anims.create({ key: a, frames: s.anims.generateFrameNumbers(key, { start: 0, end: 3 }), frameRate: 3, repeat: -1 });
    objs.push(s.add.sprite(x, y1, key, 0).setOrigin(0.5, 26 / 32).setDepth(90000 + y1).play(a));
    objs.push(label(s, x, y1 + 4, name));
  });
  objs.push(label(s, x0 - 34, y2 - 44, 'Pixel Crawler Free 2.11 候選（原尺寸 1:1，未改色）', '#9fe08a').setOrigin(0, 0));
  PC.forEach(([k, who, fi, fw, ox, footI, footW], i) => {
    const x = x0 + i * 46;
    for (const [suf, fs] of [['idle', fi], ['walk', fw]]) { const a = `lu-pc-${k}-${suf}`; if (!s.anims.exists(a)) { const n = s.textures.get(`pc-${k}-${suf}`).frameTotal - 1; s.anims.create({ key: a, frames: s.anims.generateFrameNumbers(`pc-${k}-${suf}`, { start: 0, end: n - 1 }), frameRate: suf === 'idle' ? 4 : 8, repeat: -1 }); } }
    const idle = s.add.sprite(x, y2, `pc-${k}-idle`, 0).setOrigin(ox, footI / fi).setDepth(90000 + y2).play(`lu-pc-${k}-idle`);
    const walker = s.add.sprite(x, y2 + 34, `pc-${k}-walk`, 0).setOrigin(0.5, footW / fw).setDepth(90000 + y2 + 34).play(`lu-pc-${k}-walk`);
    const tw = s.tweens.add({ targets: walker, x: x + 18, duration: 1400, yoyo: true, repeat: -1, onYoyo: () => walker.setFlipX(true), onRepeat: () => walker.setFlipX(false) });
    objs.push(idle, walker, { destroy: () => tw.remove() }, label(s, x, y2 + 4, who));
  });
  MISSING.forEach((who, i) => objs.push(label(s, x0 + (PC.length + i) * 46, y2 - 12, `${who}\n沒有對應素材`, '#ff9a8a')));
  return '對照列：上排現有角色、下排 Pixel Crawler 候選（再按一次移除）';
}
