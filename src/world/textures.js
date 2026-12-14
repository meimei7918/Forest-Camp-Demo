// Tiny pixel sprites drawn from text so no extra image files are needed.
const PAL = {
  w: '#ffffff', b: '#3b3a36', B: '#7a5a3a', y: '#e6be46', d: '#5a4632', g: '#3f7a45', G: '#7fb36a', k: '#2f5a37',
  p: '#f2b6c8', o: '#d9822b', r: '#b3452f', e: '#ff9a3c', q: '#bcd4ff', S: '#8a8478', s: '#aaa498', T: '#5f5a52',
};

function draw(scene, key, rows, pal = PAL) {
  const h = rows.length, w = rows[0].length;
  const tex = scene.textures.createCanvas(key, w, h);
  const ctx = tex.getContext();
  rows.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === '.') return;
    ctx.fillStyle = pal[c];
    ctx.fillRect(x, y, 1, 1);
  }));
  tex.refresh();
}

// one bird species per region (indexed like the region ids): colours for body B, wings and legs d, beak y
export const BIRD_SPECIES = [
  { name: '藍鳥', B: '#4f7fc4', d: '#2f4f84', y: '#e6be46' }, { name: '烏鴉', B: '#3a3a42', d: '#232329', y: '#c9a24a' }, { name: '雪鵐', B: '#eef2f6', d: '#9aa6b4', y: '#e0a040' },
  { name: '貓頭鷹', B: '#6a5a7a', d: '#3a2f48', y: '#e8d060' }, { name: '麻雀', B: '#7a5a3a', d: '#5a4632', y: '#e6be46' }, { name: '翠鳥', B: '#2f9aa5', d: '#d9822b', y: '#2a2a2a', tall: true },
  { name: '蒼鷺', B: '#8a96a0', d: '#5d6a74', y: '#d9b04a', tall: true }, { name: '雲雀', B: '#b08a5a', d: '#7a5e3a', y: '#e6be46' }, { name: '知更鳥', B: '#b8553a', d: '#7a3a2a', y: '#e6be46' },
];
function makeBirds(scene) {
  // the Garden Birds sheets: 4x4 frames of 16px. Row 0 flies (wings up / mid), the rows below are perched
  BIRD_SPECIES.forEach((sp, i) => {
    const src = scene.textures.get(`bsh${i}`).getSourceImage();
    for (const [k, fx, fy] of [['perch', 0, 2], ['up', 0, 0], ['down', 2, 0], ['m1', 1, 0], ['m2', 3, 0]]) {
      const t = scene.textures.createCanvas(`bird-${k}-${i}`, 16, 16); t.getContext().drawImage(src, fx * 16, fy * 16, 16, 16, 0, 0, 16, 16); t.refresh();
    }
  });
}

export function makeTextures(scene) {
  if (scene.textures.exists('bird-perch-0')) return; // V2 Sprint 6.1: textures are global; a scene restart must not draw them twice
  makeBirds(scene);
  draw(scene, 'frog', ['.k..k.', 'kGkkGk', 'GGGGGG', 'kGGGGk', 'k.kk.k'], { ...PAL, k: '#2f6a3c', G: '#5aa24a' });
  draw(scene, 'bfly-open', ['.ww.ww.', 'wwwbwww', '.wwbww.', '..b.b..']);
  draw(scene, 'bfly-shut', ['..w.w..', '..wbw..', '..wbw..', '...b...']);
  draw(scene, 'bird-perch', ['...BB..', '..BBBB.', '.BBBByy', 'BBBBBB.', '.BBBB..', '..d.d..']);
  draw(scene, 'bird-up', ['d.....d.', 'dd.B.dd.', '.dBBBd..', '..BBB...']);
  draw(scene, 'bird-down', ['..BBB...', '.dBBBd..', 'dd.B.dd.', 'd.....d.']);
  draw(scene, 'leaf', ['gG', '.g']);
  draw(scene, 'petal', ['pp', 'p.']);
  draw(scene, 'streak', ['wwwwwwww']);
  draw(scene, 'spark', ['e']);
  draw(scene, 'tuft-a', ['..G...G...', '.GG..GG.G.', '.gG.GgG.G.', 'gggGggGgg.', 'kggggkgggk', '.kkkkkkkk.']);
  draw(scene, 'tuft-b', ['.G...G....', '.GG.GG..G.', 'GgGGgG.Gg.', 'gggggGgggG', '.kkgkkkkk.', '..kkkkkk..']);
  draw(scene, 'heart', ['.r.r.', 'rrrrr', 'rrrrr', '.rrr.', '..r..']);
  // 'stone-s', 'stone-m', 'mushroom' and 'mushroom-c' are images from the Forest tileset (loaded in CampScene.preload)
  draw(scene, 'stick', ['.....BB', '...BB..', '.BB....', 'BB.....']);
  draw(scene, 'lantern', ['..bb..', '.byyb.', '.byeb.', '.byyb.', '..bb..', '..B...', '..B...']);
  draw(scene, 'torch', ['..y..', '.yey.', '.eee.', '..B..', '..B..', '..B..', '..B..', '..B..', '.dBd.'], { ...PAL });
  // V2 Sprint 7.4 (GDD 照明 LIGHT-042): regional looks of a planted torch, procedural like the torch (no asset files)
  //   torch-branch  枝燈: a small lantern hung from a forked branch stake (Marsh, East Valley Lake)
  //   torch-pumpkin 南瓜燈: a carved pumpkin with a candle, on a short stake (Orchard, Flower Meadow)
  draw(scene, 'torch-branch', ['B......', '.B...B.', '..B.B..', '..BBy..', '..B.bb.', '..Bbyyb', '..Bbeyb', '..B.bb.', '..B....', '..B....', '.dBd...'], { ...PAL });
  draw(scene, 'torch-pumpkin', ['...g...', '.ooOoo.', 'ooOOOoo', 'oyoOoyo', 'oooOooo', 'oeeeeeo', '.ooooo.', '...B...', '..dBd..'], { ...PAL, O: '#b86a22', o: '#e08a2e', y: '#ffd860', e: '#ffb040', g: '#4a7a3a' });
  draw(scene, 'streetlamp', ['.bbbbbb.', 'bbbyybbb', '.byyyyb.', '.byyyyb.', '.bbbbbb.', '...TT...', '...TT...', '...TT...', '...TT...', '...TT...', '...TT...', '...TT...', '...TT...', '...TT...', '...TT...', '..TTTT..', '.TTTTTT.'], { ...PAL, b: '#3b4048', T: '#4a505a', y: '#ffe08a' });
  draw(scene, 'prop-book', ['.bbbb.', 'bwwbww', 'bwwbww', 'bwwbww', '.bbbb.'], { ...PAL, b: '#6a3f2a', w: '#f4ecd6' });
  draw(scene, 'prop-paper', ['wwwww', 'wbbbw', 'wwwww', 'wbbww', 'wwwww'], { ...PAL, w: '#f4ecd6', b: '#7a5a3a' });
  draw(scene, 'prop-map', ['yyyyyy', 'ygGgGy', 'yGwgGy', 'ygGgwy', 'yyyyyy'], { ...PAL, y: '#d9c08a', g: '#6aa05a', G: '#8ac07a', w: '#7ab4d4' });
  draw(scene, 'prop-hammer', ['SSS...', 'SSS...', '.B....', '.B....', '.B....', '.B....'], { ...PAL, S: '#9aa0aa', B: '#7a5a3a' });
  draw(scene, 'prop-umbrella', ['.....bbbbbb.....', '...bbwwwwwwbb...', '..bwwwwaawwwwab.', '.bwwwwwaawwwwwab', 'bwwwwwwaawwwwwwb', 'bwawwbwaawbwwawb', 'bbwbbdbwwbdbbwbb', '.b..b.bddb.b..b.', '......bd........', '.....bd.........'], { ...PAL, w: '#ffffff', a: '#c4c8d4', b: '#2f2a26', d: '#6a4a30' });
  draw(scene, 'drop', ['q', 'q', 'q']);
  draw(scene, 'shadow', ['.bbbbbb.', 'bbbbbbbb', '.bbbbbb.']);
}
