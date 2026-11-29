import * as THREE from 'three';
import { Renderer } from './engine/renderer.js';
import { Input } from './engine/input.js';
import { World } from './engine/world.js';
import { Audio } from './engine/audio.js';
import { Director } from './engine/director.js';
import { Player } from './engine/player.js';
import { loadClips } from './engine/people.js';
import { UI, esc } from './ui/ui.js';
import { Game } from './game.js';
import { buildDistrict12 } from './world/district12.js';
import { chapterOne } from './story/chapter1.js';
import { chapterTwo, prepareChapterTwo } from './story/chapter2.js';

const ASSET = import.meta.env.BASE_URL + 'assets/';
const canvas = document.getElementById('view');
const ui = new UI(document.getElementById('ui'));
const params = new URLSearchParams(location.search);

const title = ui.screen(`
  <div class="kicker"><span class="tag">Chapter I</span><span>District 12 · Reaping Day</span></div>
  <h1 class="title">The Reaping</h1>
  <p class="lede">The coal dust never quite settles in the Seam. Today the mines are closed, the square is roped off, and every child between twelve and eighteen will stand in it while two names are drawn.</p>
  <div class="field"><label for="name">Your name</label><input id="name" maxlength="28" autocomplete="off" value="Lia Hollis"></div>
  <div class="row"><button class="btn primary" id="begin">Begin</button><button class="btn" id="ch2">Chapter II · The Journey</button></div>
  <p class="note">Headphones recommended · WASD to move · mouse to look · E to interact · Space to advance dialogue</p>
  <div class="loadbar"><i></i></div>`, ASSET + 'menu/district.webp');
const bar = title.querySelector('.loadbar i');

const renderer = new Renderer(canvas);
const input = new Input(canvas);
const audio = new Audio();
const world = new World();
const director = new Director({ camera: renderer.camera, renderer, ui, input, audio });
const game = new Game({ scene: renderer.scene, camera: renderer.camera, renderer, ui, input, audio, world, director });
window.game = game; window.__B = THREE.Box3; window.__RC = THREE.Raycaster;

let ready = false, started = false, d12;
(async () => {
  await renderer.setSky(ASSET + 'hdri/bell_park_dawn_2k.hdr', { intensity: 0.75, rotation: 0.6 });
  bar.style.width = '10%';
  await loadClips();
  bar.style.width = '20%';
  d12 = await buildDistrict12(renderer.scene, world, p => (bar.style.width = `${20 + p * 70}%`));
  game.d12 = d12;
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
title.querySelector('#name').addEventListener('keydown', e => { if (e.key === 'Enter') start(); });

async function start() {
  if (started) return;
  if (!ready) { title.querySelector('#begin').textContent = 'Loading…'; const wait = () => (ready ? start() : setTimeout(wait, 200)); return wait(); }
  started = true;
  game.state.name = (title.querySelector('#name').value || 'Lia Hollis').trim().replace(/\s+/g, ' ').slice(0, 28);
  audio.unlock();
  game.loading = true;
  title.querySelector('#begin').textContent = 'Preparing the square…';
  game.onLoaded = () => { title.style.opacity = 0; setTimeout(() => title.remove(), 900); };
  input.allowLock = !matchMedia('(pointer: coarse)').matches;
  game.onPrep = () => { game.prep ??= prepareChapterTwo(game); };
  const run = async () => {
    const ch = params.get('chapter') || '1', scene = params.get('scene');
    const cast = ch === '1' ? await chapterOne(game, { skipTo: scene }) : {};
    await chapterTwo(game, cast, { skipTo: ch === '2' ? scene : null });
  };
  run().catch(e => { console.error(e); });
}

// pause
let paused = false;
const pause = ui.screen('', null); pause.className = 'pause hidden';
pause.innerHTML = `<div class="panel"><h3>Paused</h3><button class="btn primary" id="resume">Resume</button>
  <button class="btn" id="quality">Quality: ${renderer.quality}</button><p class="note">WASD move · Shift jog · mouse look · E interact · Space advance dialogue</p></div>`;
pause.querySelector('#resume').onclick = () => setPause(false);
pause.querySelector('#quality').onclick = () => { location.search = '?q=' + (renderer.quality === 'high' ? 'low' : 'high'); };
function setPause(p) { paused = p; pause.classList.toggle('hidden', !p); if (p) input.releaseLock(); }

function step(dt) {
  if (input.take('pause') && started) setPause(!paused);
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
  if (fpsShowT > 0.5) { const i = renderer.renderer.info.render; fpsEl.textContent = `${(fpsShowN / fpsShowT).toFixed(0)} fps · ${renderer.quality}${renderer.adaptLevel ? ' −' + renderer.adaptLevel : ''} · ${(i.triangles / 1e6).toFixed(1)}M tris`; fpsShowT = fpsShowN = 0; }
  step(dt);
  if (started && !game.loading) {
    if (d12) game.renderFeed(renderer, game.tvScreens || d12.screens);
    renderer.render(dt, now / 1000);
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
  game.frame = 0; if (d12) game.renderFeed(renderer, game.tvScreens || d12.screens);
  const t0 = performance.now();
  renderer.render(1 / fps, performance.now() / 1000);
  return performance.now() - t0; // stays paused until __resume()
};
window.__resume = () => { simOnly = false; };
export { esc, THREE };
