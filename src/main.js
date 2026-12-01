import * as THREE from 'three';
import { Renderer } from './engine/renderer.js';
import { Input } from './engine/input.js';
import { World } from './engine/world.js';
import { Audio } from './engine/audio.js';
import { Director } from './engine/director.js';
import { Player } from './engine/player.js';
import { loadClips } from './engine/people.js';
import { UI, esc } from './ui/ui.js';
import { LoadingScreen } from './ui/loading.js';
import { Game } from './game.js';
import { buildDistrict12 } from './world/district12.js';
import { chapterOne } from './story/chapter1.js';
import { chapterTwo, prepareChapterTwo } from './story/chapter2.js';
import { chapterThree } from './story/chapter3.js';
import { sandbox } from './story/sandbox.js';
import { chapterFour } from './story/chapter4.js';
import { installNotes } from './ui/bugnotes.js';

const ASSET = import.meta.env.BASE_URL + 'assets/';
const canvas = document.getElementById('view');
const ui = new UI(document.getElementById('ui'));
const params = new URLSearchParams(location.search);
if (params.has('qa')) globalThis.__noMerge = true;
if (params.has('fast')) window.__fast = true;

const title = ui.screen(`
  <div class="kicker"><span class="tag">Chapter I</span><span>District 12 · Reaping Day</span></div>
  <h1 class="title">The Reaping</h1>
  <p class="lede">The coal dust never quite settles in the Seam. Today the mines are closed, the square is roped off, and every child between twelve and eighteen will stand in it while two names are drawn.</p>
  <div class="field"><label for="name">Your name</label><input id="name" maxlength="28" autocomplete="off" value="Lia Hollis"></div>
  <div class="row"><button class="btn primary" id="begin">Begin</button><button class="btn" id="ch2">Chapter II · The Journey</button><button class="btn" id="ch3">Chapter III · The Capitol</button><button class="btn" id="ch4">Chapter IV · Training</button><button class="btn" id="sbx">Combat test room</button></div>
  <p class="note">Headphones recommended · WASD to move · mouse to look · E to interact · Space to advance dialogue · B to note anything that looks wrong</p>
  <div class="loadbar"><i></i></div>`, ASSET + 'menu/district.webp');
const bar = title.querySelector('.loadbar i');

const renderer = new Renderer(canvas);
const input = new Input(canvas);
const audio = new Audio();
const world = new World();
const director = new Director({ camera: renderer.camera, renderer, ui, input, audio });
const game = new Game({ scene: renderer.scene, camera: renderer.camera, renderer, ui, input, audio, world, director });
window.game = game; window.__B = THREE.Box3; window.__RC = THREE.Raycaster;

let ready = false, started = false, d12, loading = null, worldP = 0;
const STAGES = [[0.2, 'Raising the Justice Building'], [0.3, 'Building the reaping stage'], [0.4, 'Opening the shops on the square'], [0.5, 'Building the Seam'],
  [0.6, 'Roping off the pens'], [0.7, 'Setting up the Capitol cameras'], [0.8, 'Hanging the bunting'], [1.01, 'Clearing the station platform']];
const worldProgress = p => { worldP = p; bar.style.width = `${20 + p * 70}%`; loading?.set(0.08 + p * 0.5, STAGES.find(s => p < s[0])[1]); };
(async () => {
  await renderer.setSky(ASSET + 'hdri/bell_park_dawn_2k.hdr', { intensity: 0.75, rotation: 0.6 });
  bar.style.width = '10%';
  await loadClips();
  bar.style.width = '20%';
  d12 = await buildDistrict12(renderer.scene, world, worldProgress);
  game.d12 = d12;
  { // the home has one door: followers inside route through it
    const dA = d12.home.doorAt, hx = dA.x - 3.6, hz = dA.z - 0.8;
    game.rooms = [{ x0: hx - 3.6, x1: hx + 3.6, z0: hz - 3, z1: hz + 3, door: { x: dA.x - 0.5, z: dA.z }, out: { x: dA.x + 2.0, z: dA.z } }];
  }
  // player: a sixteen-year-old girl from the Seam
  const player = new Player(null, renderer.camera, input, world);
  game.player = player;
  player.onStep = fast => audio.step(game.surface || 'stone', fast ? 1.1 : 0.75);
  bar.style.width = '100%';
  ready = true;
  title.querySelector('#begin').textContent = 'Begin';
  window.__ready = true;
  if (params.has('auto')) start();
})();

title.querySelector('#begin').addEventListener('click', start);
title.querySelector('#ch2').addEventListener('click', () => { params.set('chapter', '2'); params.delete('scene'); start(); });
title.querySelector('#ch3').addEventListener('click', () => { params.set('chapter', '3'); params.delete('scene'); start(); });
title.querySelector('#ch4').addEventListener('click', () => { params.set('chapter', '4'); params.delete('scene'); start(); });
title.querySelector('#sbx').addEventListener('click', () => { params.set('sandbox', '1'); start(); });
title.querySelector('#name').addEventListener('keydown', e => { if (e.key === 'Enter') start(); });

async function start() {
  if (started) return;
  if (!loading && !params.has('noload')) { loading = new LoadingScreen(ASSET); loading.show(); loading.set(0.08 + worldP * 0.5, ready ? 'Gathering District 12' : 'Loading District 12'); }
  if (!ready) { title.querySelector('#begin').textContent = 'Loading…'; const wait = () => (ready ? start() : setTimeout(wait, 200)); return wait(); }
  started = true;
  game.state.name = (title.querySelector('#name').value || 'Lia Hollis').trim().replace(/\s+/g, ' ').slice(0, 28);
  audio.unlock();
  game.loading = true;
  title.querySelector('#begin').textContent = 'Preparing the square…';
  game.loadProgress = (p, stage) => loading?.set(0.58 + p * 0.42, stage);
  game.onLoaded = () => { title.style.opacity = 0; setTimeout(() => title.remove(), 900); loading?.hide(); loading = null; };
  // any mouse or touchpad at all (a touchscreen laptop still has one): the game can lock the pointer
  input.allowLock = matchMedia('(any-pointer: fine)').matches || !matchMedia('(pointer: coarse)').matches;
  game.onPrep = () => { game.prep ??= prepareChapterTwo(game); };
  const run = async () => {
    if (params.has('sandbox')) return sandbox(game);
    const ch = params.get('chapter') || '1', scene = params.get('scene');
    let cast = ch === '1' ? await chapterOne(game, { skipTo: scene }) : {};
    if (ch === '1' || ch === '2') cast = await chapterTwo(game, cast, { skipTo: ch === '2' ? scene : null });
    if (ch !== '4') cast = await chapterThree(game, cast, { skipTo: ch === '3' ? scene : null });
    await chapterFour(game, cast, { skipTo: ch === '4' ? scene : null });
  };
  run().catch(e => { console.error(e); });
}

// pause
let paused = false;
const pause = ui.screen('', null); pause.className = 'pause hidden';
pause.innerHTML = `<div class="panel"><h3>Paused</h3><button class="btn primary" id="resume">Resume</button>
  <button class="btn" id="quality">Quality: ${renderer.quality}</button><button class="btn" id="notesdl">Download playtest notes</button>
  <label class="vol">Music <input type="range" id="volmusic" min="0" max="1" step="0.05"></label><label class="vol">Sound <input type="range" id="volsound" min="0" max="1" step="0.05"></label><p class="note">WASD move · Shift jog · mouse look · E interact · Space advance dialogue<br>B · note something that looks wrong (saves a picture of the spot)</p></div>`;
pause.querySelector('#resume').onclick = () => setPause(false);
pause.querySelector('#quality').onclick = () => { location.search = '?q=' + (renderer.quality === 'high' ? 'low' : 'high'); };
function setPause(p, { quiet = false } = {}) { paused = p; pause.classList.toggle('hidden', !p || quiet); if (p) input.releaseLock(); }
const notes = installNotes({ game, renderer, canvas, setPause, isPaused: () => paused });
pause.querySelector('#notesdl').onclick = () => notes.download();
for (const k of ['music', 'sound']) { const el = pause.querySelector('#vol' + k); el.value = audio.volumes[k]; el.oninput = () => audio.setVolumes({ [k]: +el.value }); }

const lockHint = document.createElement('div'); lockHint.className = 'lockhint hidden'; lockHint.textContent = 'Click to look around'; document.body.appendChild(lockHint);
function step(dt) {
  if (input.take('pause') && started) setPause(!paused);
  // the player has control: the pointer should be locked to the game (and say so if it isn't)
  const control = started && !paused && !game.loading && !director.active && ['free', 'guided', 'action', 'locked'].includes(game.player?.mode);
  input.wantLock = control;
  lockHint.classList.toggle('hidden', !(control && input.allowLock && !input.pointerLocked) || !!document.querySelector('.helpcard:not(.hidden)'));
  lockHint.textContent = input.lockFailedAt ? 'The browser refused the mouse lock: click again, or hold the left button and drag to look' : 'Click to look around';
  if (paused) return;
  director.update(dt);
  renderer.update(dt);
  if (game.player?.actor) {
    game.player.update(dt, director.active);
    if (!director.active) renderer.focus.copy(game.player.position);
  }
  if (game.player?.actor) { game.player.crowd = game.actors; game.update(dt); }
  audio.update(dt);
  game.onFrame?.(dt);
}
// press F for a frame counter (handy for reporting performance)
const fpsEl = document.createElement('div'); fpsEl.style.cssText = 'position:fixed;left:8px;top:8px;font:600 12px monospace;color:#fff;background:#0009;padding:4px 7px;z-index:9;display:none;pointer-events:none';
document.body.appendChild(fpsEl);
addEventListener('keydown', e => { if (e.code === 'KeyF' && e.target.tagName !== 'INPUT') fpsEl.style.display = fpsEl.style.display === 'none' ? 'block' : 'none'; });
let fpsShowT = 0, fpsShowN = 0;
let last = performance.now(), simOnly = false, fpsFrames = 0, fpsTime = 0, fpsLast = performance.now();
renderer.renderer.setAnimationLoop(() => {
  const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000), rawDt = (now - last) / 1000; last = now;
  if (simOnly) return;
  fpsShowT += rawDt; fpsShowN++;
  if (fpsShowT > 0.5) { const i = game.frameStats || { triangles: 0, calls: 0 }; game.perf = { fps: Math.round(fpsShowN / fpsShowT), tris: i.tris || 0, calls: i.calls || 0 }; i.triangles = i.tris; fpsEl.textContent = `${(fpsShowN / fpsShowT).toFixed(0)} fps · ${renderer.quality}${renderer.adaptLevel ? ' −' + renderer.adaptLevel : ''} · ${(i.triangles / 1e6).toFixed(1)}M tris`; fpsShowT = fpsShowN = 0; }
  step(dt);
  if (started && !game.loading) {
    // count the whole frame (scene, shadows, feed, post passes), not just the last fullscreen pass
    renderer.renderer.info.autoReset = false; renderer.renderer.info.reset();
    if (d12) game.renderFeed(renderer, game.tvScreens || d12.screens);
    renderer.render(dt, now / 1000);
    { const i = renderer.renderer.info.render; game.frameStats = { tris: i.triangles, calls: i.calls }; } // the whole frame, just drawn
    // measure real frame rate in 4-second windows and step quality down if it's struggling
    const frameS = (now - fpsLast) / 1000; fpsLast = now;
    if (frameS > 3) { fpsFrames = fpsTime = 0; } // a long loading stall, not steady slowness
    else { fpsFrames++; fpsTime += frameS; }
    if (fpsTime > 4) { if (renderer.adapt(fpsFrames / fpsTime)) fpsTime = fpsFrames = 0; else { fpsTime = 0; fpsFrames = 0; } }
  } else fpsLast = now;
  input.endFrame();
});
// test hook: advance the simulation without rendering every frame (used by automated playtests)
window.__advance = async (seconds, fps = 20) => {
  simOnly = true;
  for (let t = 0, n = 0; t < seconds; t += 1 / fps, n++) { step(1 / fps); input.endFrame(); for (let k = 0; k < 4; k++) await Promise.resolve(); if (n % 40 === 0) await new Promise(r => setTimeout(r, 0)); }
  if (window.__fast) return 0; // logic-only test runs: no drawing until a screenshot asks for it
  return window.__render(fps); // stays paused until __resume()
};
window.__render = (fps = 20) => {
  game.frame = 0; if (d12) game.renderFeed(renderer, game.tvScreens || d12.screens);
  const t0 = performance.now();
  renderer.render(1 / fps, performance.now() / 1000);
  return performance.now() - t0;
};
if (params.has('qa')) import('./engine/qa.js').then(m => m.installQA(game, director, world));
window.__resume = () => { simOnly = false; };
export { esc, THREE };
