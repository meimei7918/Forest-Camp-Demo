import { CampScene } from './world/CampScene.js';
import { CabinScene } from './world/CabinScene.js';
import { InteriorScene } from './world/InteriorScene.js';
import { on } from './core/events.js';
import { TOOLS, hasBag } from './core/inventory.js';
import { emit } from './core/events.js';
import { initChallenges } from './learn/ui.js';
import { Minimap } from './ui/minimap.js';
import { initNpc } from './ui/npc.js';
import { initBag } from './ui/bag.js';
import { initHud } from './ui/hud.js';
import { initGates } from './ui/gates.js';
import { initLake } from './ui/lake.js';
import { initBoss } from './ui/boss.js';
import { initPeople } from './ui/people.js';
import { initWorldCode } from './ui/worldedit.js';
import { initDecor } from './ui/decor.js';
import { initLights } from './ui/lights.js';
import { initPermits } from './ui/permits.js';
import { initSites } from './ui/site.js'; // V2 Sprint 3: regional development sites
import { initEquip } from './ui/equip.js'; // V2 Sprint 8B: player equipment panel
import { initWeek } from './ui/week.js';
import { initRemodel } from './ui/remodel.js';
import { initProjects } from './ui/projects.js';
import { initTutorial } from './ui/tutorial.js';
import { initAch } from './ui/ach.js';
import { initStorage } from './ui/storage.js';
import { initLessons } from './ui/lessons.js';
import { initGuide } from './ui/guide.js';
import { initPortfolio } from './ui/portfolio.js';
import { esc } from './ui/common.js';
import './core/storage.js';
import { calendar } from './core/calendar.js';
import { weather, WEATHER_ICON, WEATHER_LABEL, isNight, label as weatherLabel } from './core/weather.js';
import './core/season.js';
import './core/hearts.js';
import { initCalendar } from './ui/calendar.js';
import { initOrchardUI } from './ui/orchard.js';
import './core/orchard.js';
import { initRegions } from './ui/regions.js';
import { initAchievements } from './core/achievements.js';
import { initFurnish } from './ui/furnish.js';
import { initTouch } from './ui/touch.js';
import { initStones } from './ui/stones.js';
import { initSettle } from './core/settle.js';
import { initMapTable } from './ui/maptable.js';
import { initWellSite } from './ui/wellsite.js';
import { setProvider as setNoraProvider } from './ui/noraChat.js';
import { maybeUseServer } from './core/noraRemote.js'; // FC-FINAL-014: opt-in only (?nora=server + an enabled local server)
import { initCabinet } from './ui/cabinet.js';
import { initStudy } from './ui/study.js'; // FC-FINAL-017: 課程學習站 (Homework9 curriculum activities)
import './core/geo.js';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 512,
  height: 352,
  pixelArt: true,
  roundPixels: true,
  backgroundColor: '#171c18',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: { default: 'arcade', arcade: { debug: new URLSearchParams(location.search).has('debug') } },
  scene: [CampScene, CabinScene, InteriorScene],
});
window.game = game; // handy for debugging and tests
if (window.__FC_DEV) import('./dev/devmode.js').then(m => m.initDev(game)).catch(e => console.error('dev mode', e)); // FC-FINAL-015B: ?dev=1 on a local host only

const $ = id => document.getElementById(id);
const hud = $('hud'), bagBtn = $('bagBtn');
let t;
const say = (text, ms = 2500) => {
  hud.textContent = text;
  hud.hidden = false;
  clearTimeout(t);
  t = setTimeout(() => (hud.hidden = true), ms);
};

// the backpack (B) is earned by basic challenges; the panel itself lives in ui/bag.js
initBag($('bagpanel'), bagBtn);
initHud(); initGates($('gates')); initLake($('lake')); initBoss($('boss')); initPeople($('people')); initDecor($('decor')); initLights($('lights')); initPermits($('permits')); initFurnish($('furnish')); initWeek($('week'), $('weekBtn')); initRemodel($('remodel')); initProjects($('projects')); initTutorial($('tutorial')); initAch($('ach')); initStorage($('storage')); initLessons($('lessons')); initStones($('stones')); initMapTable($('maptable')); initWellSite($('wellsite')); initCabinet($('cabinet')); initSettle(); initGuide($('qarrow')); initPortfolio($('works')); initCalendar($('calendar')); initOrchardUI($('orchard')); initRegions($('regions')); initAchievements(); initTouch($('touch')); initWorldCode();
maybeUseServer(setNoraProvider); // FC-FINAL-014: stays on the offline prototype unless the page asks for it and the server is enabled

on('bag', ({ fresh }) => { if (fresh) say('獲得背包！按 B 打開，之後採到的東西都放在裡面。', 4500); });
let hinted = false;
on('toast', ({ text }) => say(text));
on('inventory', () => { if (!hasBag() && !hinted) { hinted = true; say('東西先抱在手上。到工作台完成基礎挑戰，就能做出背包。', 4500); } });
on('pano', ({ on: v }) => { $('pano').hidden = !v; });

initChallenges($('challenge'));
initStudy($('study'));
initSites($('site'));
initEquip($('equip')); // V2 Sprint 8B
initNpc($('talk'));
const waitScene = setInterval(() => {
  const sc = game.scene.getScene('camp');
  if (sc && sc.animals && sc.hero) { clearInterval(waitScene); new MinimapHolder(sc); }
}, 100);
function MinimapHolder(sc) { const m = new Minimap(sc, $('minimap')); sc.events.on('postupdate', () => m.update()); }

// tools: owned ones appear in a bar at the bottom; 1-4 or a click selects
const toolBar = $('tools');
let owned = {}, current = null, lampOn = false;
const paintTools = () => {
  const have = Object.keys(TOOLS).filter(k => owned[k] && k !== 'lamp');
  toolBar.hidden = !have.length && !owned.lamp;
  toolBar.innerHTML = [['', '手', 1], ...have.map(k => [k, TOOLS[k], { axe: 2, pick: 3, rod: 4 }[k]])]
    .map(([k, name, n]) => `<button data-t="${k}" class="${(current || '') === k ? 'on' : ''}">${n} ${name}</button>`).join('')
    + (owned.lamp ? `<button data-lamp="1" class="${lampOn ? 'on' : ''}">F 手提燈</button>` : '');
  toolBar.querySelectorAll('[data-lamp]').forEach(b => { b.onclick = () => window.dispatchEvent(new CustomEvent('camp:togglelamp')); });
  toolBar.querySelectorAll('button[data-t]').forEach(b => { b.onclick = () => window.dispatchEvent(new CustomEvent('camp:settool', { detail: { tool: b.dataset.t || null } })); });
};
on('tools', ({ tools, fresh }) => { owned = tools; paintTools(); if (fresh) say(`做好了${TOOLS[fresh]}！按數字鍵或點下方工具列拿起；手提燈按 F 開關。`, 4000); });
on('tool', ({ tool }) => { current = tool; paintTools(); });
on('lamp', ({ on: v }) => { lampOn = v; paintTools(); });

// clock and day/night tint
let lastClock = null;
const paintClock = () => {
  if (!lastClock) return;
  const { day, time } = lastClock, c = calendar(day);
  $('clock').textContent = `${c.season.name} ${c.dayIn}日・第 ${day} 天　${weatherLabel(weather.local) || WEATHER_ICON[weather.type] + WEATHER_LABEL[weather.type]}${isNight() ? ' 🌙' : ''}　${time}`;
};
on('clock', d => { lastClock = d; paintClock(); });
on('weather', paintClock);
on('indoors', ({ on: v }) => { $('minimap').style.visibility = v ? 'hidden' : 'visible'; });

// campfire menu: rest, skip to morning, save
const menu = $('menu');
const closeMenu = () => { menu.hidden = true; emit('lock', { on: false }); };
on('interact', ({ id }) => {
  if (id !== 'campfire') return;
  menu.innerHTML = `<div class="card"><h2>營火</h2><p class="sub">${esc($('clock').textContent)}。休息不會扣任何東西，睡一覺會到隔天早上 7 點，樹墩和石頭也會慢慢長回來。</p>
    <div class="opts"><button data-a="nap">小憩一下（過 2 小時）</button><button data-a="sleep">睡到天亮（跳過到隔天）</button><button data-a="save">存檔</button></div>
    <button class="close">關閉（Esc）</button></div>`;
  menu.hidden = false; emit('lock', { on: true });
  menu.querySelector('.close').onclick = closeMenu;
  menu.querySelectorAll('[data-a]').forEach(b => { b.onclick = () => { closeMenu(); emit('rest', { mode: b.dataset.a }); }; });
});
window.addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) closeMenu(); });
