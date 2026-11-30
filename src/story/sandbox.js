import * as THREE from 'three';
import { prop, built, builtInstances, seat } from '../engine/assets.js';
import { SKIN, HAIR, SEAM } from '../engine/people.js';
import { CombatSystem, ActionController, WEAPONS } from '../engine/combat.js';
import { HUD } from '../ui/hud.js';
import { CAPITOL_CLOTH, CAPITOL_HAIR } from '../world/capitol.js';
import { LoadingScreen } from '../ui/loading.js';
import { MeshoptSimplifier } from 'meshoptimizer/meshopt_simplifier.module.js';

/** Reduce every mesh in a library prop to roughly `ratio` of its triangles (for things seen from a distance). */
const lightened = new Map();
async function lighten(obj, ratio) {
  await MeshoptSimplifier.ready;
  obj.traverse(m => {
    if (!m.isMesh || !m.geometry.index) return;
    const key = m.geometry.uuid + ratio;
    if (!lightened.has(key)) {
      const g = m.geometry, idx = new Uint32Array(g.index.array), pos = new Float32Array(g.attributes.position.array);
      const [out] = MeshoptSimplifier.simplify(idx, pos, 3, Math.max(36, Math.floor(idx.length * ratio / 3) * 3), 0.05, []);
      const ng = g.clone(); ng.setIndex(new THREE.BufferAttribute(out, 1)); lightened.set(key, ng);
    }
    m.geometry = lightened.get(key);
  });
  return obj;
}

/**
 * The combat test room: the Training Center gym with every movement and fighting mechanic, a sparring trainer
 * and (from the T panel) a hostile Career. Not part of the story: it's where the feel gets tuned before training
 * (Chapter IV) and the arena are built on top of it. Layout numbers match tools/blender/training.py.
 */
const O = new THREE.Vector3(-5000, 0, 0);
const ASSET = import.meta.env.BASE_URL + 'assets/';
export const GYM_MOOD = { fog: [0x16181c, 60, 220], sun: [0xfff4e8, 2.0], sunDir: [0.18, 1, 0.22], env: 0.55, bg: 0, exposure: 1.0, saturation: 1.06, contrast: 1.1, vignette: 0.32, bloom: 0.14,
  lift: [0.004, 0.004, 0.006], gain: [1.02, 1.0, 0.99], shadowTint: [0, 0, 0.006], highlightTint: [0.01, 0.006, 0], bleach: 0.04, grain: 0.012, haze: 0x202226, hazeDensity: 0.0006, rays: 0, scatter: 0.06 };

export async function sandbox(game) {
  const { ui, world, renderer, player, input, audio } = game;
  const ls = new LoadingScreen(ASSET); ls.show(); ls.set(0.6, 'Opening the Training Center');
  for (const name of ['train', 'district12', 'capitolPlatform']) { const o = game.scene.getObjectByName(name); if (o) o.visible = false; }
  if (game.d12?.root) game.d12.root.visible = false;

  // ── models used by the fight ──
  const models = {};
  for (const n of ['knife', 'spear', 'bow', 'arrow']) models[n] = await built(n, { shadows: true });
  const sys = game.combat = new CombatSystem(game, { models });
  const hud = game.hud = new HUD(document.getElementById('ui'), game);

  // ── the hall and its collision ──
  const P = (x, z) => [O.x + x, O.z + z];
  const hall = await built('training_hall'); hall.position.copy(O); hall.traverse(m => { if (m.isMesh) m.castShadow = false; }); game.scene.add(hall);
  const S = (x, z, w, d, h = 3, opts = {}) => world.solid(O.x + x, O.z + z, w, d, { h, ...opts });
  const F = (x, z, w, d, top) => world.floor(O.x + x, O.z + z, w, d, top);
  S(0, -15.15, 44, 0.3, 9); S(-22.15, 0, 0.3, 30, 9); S(22.15, 0, 0.3, 30, 9); S(-12, 15.15, 20, 0.3, 9); S(12, 15.15, 20, 0.3, 9); S(0, 15.6, 4, 0.3, 9);
  for (const sx of [-1, 1]) S(sx * 12, -14, 2, 2, 5);
  // the ring: a raised mat, ropes on three sides, posts
  F(0, 0, 8, 8, 0.12);
  S(0, -3.9, 8, 0.12, 1.25); S(-3.9, 0, 0.12, 8, 1.25); S(3.9, 0, 0.12, 8, 1.25);
  for (const [x, z] of [[-3.9, 3.9], [3.9, 3.9]]) S(x, z, 0.26, 0.26, 1.4);
  S(-15, -13.8, 14, 0.12, 4);
  // the climbing tower: five 1 m blocks
  for (let k = 0; k < 5; k++) { const x0 = 20.5 - k * 1.4; S(x0, -10, 1.4, 3, k + 1); F(x0, -10, 1.4, 3, k + 1); }
  F(17.4, -6, 8, 5, 0.125); F(18, 1.5, 5, 5, 0.125);
  sys.mats.push({ x0: O.x + 13.4, x1: O.x + 21.4, z0: O.z - 8.5, z1: O.z - 3.5 }, { x0: O.x + 15.5, x1: O.x + 20.5, z0: O.z - 1, z1: O.z + 4 });
  // the training tree: a trunk, six branch pads a metre apart, a lookout
  const TREE = [18, 1.5];
  const tree = await built('training_tree'); tree.position.set(O.x + TREE[0], 0, O.z + TREE[1]); game.scene.add(tree);
  S(TREE[0], TREE[1], 0.8, 0.8, 6.9);
  for (let k = 0; k < 6; k++) { const a = k * 1.05 + 0.3; F(TREE[0] + Math.cos(a) * 1.1, TREE[1] - Math.sin(a) * 1.1, 0.8, 0.8, 1 + k); }
  F(TREE[0], TREE[1], 1.8, 1.8, 7.0);
  // foliage: library shrubs at each branch tip, out of the way of the climb
  const leaves = [];
  for (let k = 0; k < 6; k++) { const a = k * 1.05 + 0.3 + 0.55; leaves.push({ x: O.x + TREE[0] + Math.cos(a) * 1.7, y: 0.6 + k, z: O.z + TREE[1] - Math.sin(a) * 1.7, ry: k * 2.1, s: 1.5 }); }
  for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 + 0.3; leaves.push({ x: O.x + TREE[0] + Math.cos(a) * 1.55, y: 6.55, z: O.z + TREE[1] - Math.sin(a) * 1.55, ry: k * 1.3, s: 1.2 }); }
  // the obstacle lane: a wall, a bar, two platforms with a gap
  S(14, 11, 3.6, 0.4, 0.9); F(14, 11, 3.6, 0.4, 0.92);
  for (const sx of [-1, 1]) S(14 + sx * 1.8, 7.5, 0.12, 0.12, 1.2);
  const ctlBars = [{ x: O.x + 14, z: O.z + 7.5, hw: 1.8, hd: 0.08, y0: 0.93 }];
  for (const [z, sz] of [[4.3, 5.35], [1.5, 0.45]]) { S(14, z, 3.6, 1.4, 1.2); F(14, z, 3.6, 1.4, 1.2); S(14, sz, 3.6, 0.7, 0.6); F(14, sz, 3.6, 0.7, 0.6); }
  // the camouflage bed
  F(-11, 12, 6.2, 4.2, 0.15);
  sys.cover.push({ x0: O.x - 14, x1: O.x - 8, z0: O.z + 10, z1: O.z + 14 });
  const grass = [], shrubs = [];
  let seed = 9; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 42; i++) grass.push({ x: O.x - 13.8 + rnd() * 5.6, y: 0.15, z: O.z + 10.2 + rnd() * 3.6, ry: rnd() * 6, s: 1.6 + rnd() * 0.8 });
  for (let i = 0; i < 6; i++) shrubs.push({ x: O.x - 13.5 + rnd() * 5, y: 0.15, z: O.z + 10.5 + rnd() * 3, ry: rnd() * 6, s: 0.9 + rnd() * 0.5 });
  const g1 = await lighten(await prop('grass_medium_01'), 0.12), g2 = await lighten(await prop('shrub_01'), 0.2);
  for (const [src, list] of [[g1, grass], [g2, shrubs], [g2, leaves]]) { src.updateMatrixWorld(true); src.traverse(m => { if (!m.isMesh) return; const im = new THREE.InstancedMesh(m.geometry, m.material, list.length); list.forEach((p, i) => im.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.ry), new THREE.Vector3().setScalar(p.s)).multiply(m.matrixWorld))); im.receiveShadow = true; game.scene.add(im); }); }
  // benches, water
  for (const x of [-6.5, 6.5]) S(x, 13.6, 2.4, 0.45, 0.5);
  S(-4, 14.4, 0.5, 0.45, 1.3);

  // ── equipment: dummies, targets, racks ──
  const put = async (n, x, z, ry = 0, y = 0) => { const o = await built(n); o.position.set(O.x + x, y, O.z + z); o.rotation.y = ry; game.scene.add(o); return o; };
  for (const [x, z] of [[-5.6, -1.6], [-5.6, 0.9], [-5.6, 3.4]]) {
    const d = await put('dummy', x, z, Math.PI / 2); S(x, z, 0.5, 0.5, 1.9);
    let wob = 0, ax = new THREE.Vector3();
    sys.addStatic({ pos: d.position, radius: 0.25, height: 1.85, onHit: (dir, dmg) => { wob = Math.min(0.35, 0.12 + dmg * 0.01); ax.set(dir.z, 0, -dir.x); } });
    game.tickers.add(dt => { if (wob > 0.001) { wob *= Math.exp(-dt * 3); d.setRotationFromAxisAngle(ax, Math.sin(performance.now() * 0.018) * wob); d.rotateY(Math.PI / 2); } });
  }
  const ringScore = (label) => (score, at, pr) => {
    const name = { 6: 'Bullseye!', 5: 'Inner gold', 4: 'Red', 3: 'Blue', 2: 'Black', 1: 'Edge' }[score] || 'Hit';
    hud.toast(`${label}: ${name}`); if (pr.owner?.player) { stats.best[label] = Math.max(stats.best[label] || 0, score); }
  };
  const stats = { best: {} };
  for (const x of [-12, -10]) {
    await put('target_board', x, -4, 0); S(x, -4.3, 1.0, 0.5, 1.9);
    sys.addTarget({ center: new THREE.Vector3(O.x + x, 1.4, O.z - 4 + 0.065), normal: new THREE.Vector3(0, 0, 1), radius: 0.45, rings: [0.07, 0.16, 0.26, 0.36], onHit: ringScore('Board') });
  }
  for (const [x, z] of [[-19, -11], [-17, -3]]) {
    await put('archery_butt', x, z, 0); S(x, z - 0.2, 1.2, 0.6, 2.0);
    sys.addTarget({ center: new THREE.Vector3(O.x + x, 1.25, O.z + z + 0.18), normal: new THREE.Vector3(0, 0, 1), radius: 0.6, rings: [0.1, 0.2, 0.3, 0.4, 0.5], onHit: ringScore(z < -6 ? 'Butt (20 m)' : 'Butt (12 m)') });
  }
  const racks = [
    ['rack_knife', 3.6, 5.4, 0, 'Take a knife', f => { f.give('knife'); f.equip('knife'); }],
    ['rack_knife', -8.0, 7.2, 0, 'Take five throwing knives', f => { f.give('throwing', 5); f.equip('throwing'); }],
    ['rack_spear', -14.0, 7.2, 0, 'Take two spears', f => { f.give('spear', 2); f.equip('spear'); }],
    ['rack_bow', -21.0, 10.8, Math.PI / 2, 'Take the bow and twelve arrows', f => { f.give('bow', 12); f.equip('bow'); }],
  ];
  for (const [n, x, z, ry, label, fn] of racks) {
    await put(n, x, z, ry); S(x, z, ry ? 0.5 : 1.5, ry ? 1.5 : 0.5, 1.7);
    const it = game.interactable(new THREE.Vector3(O.x + x + (ry ? 0.8 : 0), 0, O.z + z + (ry ? 0 : 0.8)), label, () => { fn(me); hud.weapon(me); hud.toast(label.replace('Take', 'Took')); audio.sfx('block', 0.4); setTimeout(() => (it.enabled = true), 600); }, 1.4);
  }

  // ── people ──
  ls.set(0.85, 'The Gamemakers take their seats');
  const lia = await game.spawn({ hero: true, sex: 'f', outfit: 'Peasant', hair: 'Hair_Long', cloth: 0x2f3a52, cloth2: 0x1f2638, skin: SKIN[2], hairColor: HAIR[1], scale: 0.97 }, O.x, O.z + 12.5, Math.PI);
  game.actors = game.actors.filter(a => a !== lia); player.actor = lia; lia.name = game.state.name.split(' ')[0];
  const me = sys.add(lia, { player: true, team: 'player', name: game.state.name });
  const ctl = sys.player = new ActionController(game, me); ctl.bars = ctlBars;
  player.action = ctl; player.setMode('action'); player.yaw = 0; player.pitch = 0.15;
  // the trainer: a sparring partner in the ring
  // Atala, the head trainer (a Capitol fixture: canon name, see docs/DESIGN.md)
  const trainer = await game.spawn({ hero: true, sex: 'f', outfit: 'Peasant', hair: 'Hair_Buns', cloth: 0x2a2a2e, cloth2: 0xb3262e, skin: SKIN[3], hairColor: HAIR[0], scale: 1.03 }, O.x, O.z - 1.5, 0);
  trainer.name = 'Atala';
  const tf = sys.add(trainer, { team: 'trainer', name: 'Atala, head trainer', hp: 9999 });
  sys.addAI(tf, { spar: true, home: trainer.position.clone() });
  // the Gamemakers on their balcony, eating
  for (let k = 0; k < 6; k++) {
    const x = -4.2 + k * 1.7;
    const ch = await lighten(await prop('dining_chair_02', { shadows: false }), 0.12); ch.position.set(O.x + x, 5, O.z - 14.2); game.scene.add(ch); seat(ch, 5);
    const gm = await game.spawn({ hero: k === 2, sex: k % 2 ? 'f' : 'm', outfit: 'Peasant', hair: ['Hair_Beard', 'Hair_Buns', 'Hair_SimpleParted', 'Hair_Long', 'Hair_Buzzed', 'Hair_Buns'][k], cloth: CAPITOL_CLOTH[(k * 3) % 10], cloth2: CAPITOL_CLOTH[(k * 7) % 10], skin: SKIN[0], hairColor: k === 2 ? 0x1a1410 : CAPITOL_HAIR[k % 8], lod: 0.6 }, O.x + x, O.z - 14.15, 0);
    gm.fixedY = true; gm.position.y = 5; gm.play(k % 3 ? 'sit' : 'sitTalk'); gm.rest = gm.current?.getClip().name === 'Sitting_Talking_Loop' ? 'sitTalk' : 'sit';
    if (k === 2) gm.name = 'Seneca Crane';
  }

  // ── lights and mood ──
  await renderer.setSky(ASSET + 'hdri/bell_park_dawn_2k.hdr', { intensity: GYM_MOOD.env, rotation: 0.6 });
  renderer.setMood(GYM_MOOD, 0.01);
  game.scene.background = new THREE.Color(0x111214);
  const L = [[-11, 0, 0xfff2e0, 10], [-18, 0, 0xfff2e0, 10], [0, 0, 0xffffff, 12], [14, 6, 0xfff2e0, 10], [17, -6, 0xfff2e0, 10], [-17, 11, 0xfff0d8, 7], [0, -12, 0xffe0c8, 8], [0, 10, 0xfff2e0, 8]].map(([x, z, c, i]) => { const l = new THREE.PointLight(c, i, 18, 1.6); l.position.set(O.x + x, 6.5, O.z + z); return l; });
  game.zoneLights(L, O, 40);
  audio.setBeds({ room: 0.7, hum: 0.2, wind: 0, crowd: 0, mine: 0, birds: 0 }, 1);

  // ── the spar ──
  const spar = sys.spar = { on: false, trainer: tf, score: { you: 0, trainer: 0 } };
  const coachLines = {
    hit: ['Good. Again.', 'That one would have counted.'],
    tHit: ['Watch my shoulder. When it drops back, I\'m about to swing.', 'You stood still. Move, or block, or roll: anything but stand there.', 'Late. Block as I swing, not after.'],
    blocked: ['Blocked. Now punish me while I recover.', 'Good guard. It costs you stamina, though: watch the bar.'],
    parried: ['Parried! That\'s the timing. Block just before it lands.'],
    dodged: ['Nice roll. Now get back in before I recover.'],
  };
  let lastCoach = 0;
  spar.coach = (res, byTrainer) => {
    if (performance.now() - lastCoach < 2500) return; lastCoach = performance.now();
    const set = res === 'hit' ? (byTrainer ? coachLines.tHit : coachLines.hit) : coachLines[res];
    if (set) { ui.subtitle('Atala', set[(Math.random() * set.length) | 0]); clearTimeout(spar.sub); spar.sub = setTimeout(() => ui.subtitle(null), 3200); }
  };
  spar.done = won => { hud.toast(won ? 'You win the spar, 3 clean hits' : 'Atala wins the spar'); setTimeout(() => { spar.show = false; hud.spar(spar); }, 3000); sparIt.enabled = true; };
  const sparIt = game.interactable(new THREE.Vector3(O.x, 0, O.z + 4.4), 'Spar with the trainer', () => startSpar(), 2.2);
  function startSpar() {
    spar.on = true; spar.show = true; spar.score = { you: 0, trainer: 0 }; hud.spar(spar);
    tf.ai.cool = 1.5;
    hud.toast('First to three clean hits. Nobody gets hurt.');
  }

  // ── the hostile Career (from the test panel) ──
  let career = null;
  async function spawnCareer() {
    if (career) { sys.remove(career); game.despawn(career.actor); }
    const a = await game.spawn({ hero: true, sex: 'm', outfit: 'Peasant', hair: 'Hair_Buzzed', cloth: 0x8a2a22, cloth2: 0x2a1410, skin: SKIN[0], hairColor: 0xd8c08a, scale: 1.08 }, O.x + 10, O.z - 8, -Math.PI / 2);
    a.name = 'Varro'; // District 2's male tribute this year (an original tribute: see the naming rule in docs/DESIGN.md)
    career = sys.add(a, { team: 'career', name: 'Varro, District 2', weapon: 'knife', hp: 100 });
    career.give('knife');
    sys.addAI(career, { patrol: [P(10, -8), P(-6, -8), P(-6, -5), P(10, -5)], aggression: 0.75, skill: 0.55, sight: 22 });
    hud.toast('A Career is patrolling the north end. Stay low, or fight.');
  }

  // ── death and respawn ──
  sys.onDeath = f => {
    if (f.player) { hud.toast('You were killed'); setTimeout(() => resetPlayer(), 3500); }
    else hud.toast(`${f.name} is down`);
  };
  function resetPlayer() {
    me.dead = false; me.hp = me.maxHp; me.stamina = 100; me.state = 'free'; me.down = false;
    lia.position.set(O.x, 0, O.z + 12.5); lia.setYaw(Math.PI); lia.play('idle', 0.2); player.yaw = 0;
    ctl.vel.set(0, 0, 0); ctl.vy = 0; ctl.grounded = true; ctl.mantle = null; ctl.lock = null;
    if (career) career.ai.alert = 0, career.ai.state = 'patrol';
  }

  // ── test panel (T) ──
  const panel = document.createElement('div'); panel.className = 'testpanel hidden';
  panel.innerHTML = `<h4>Test panel</h4><button class="btn" data-a="career">Fight a Career (hostile)</button><button class="btn" data-a="spar">Spar with the trainer</button>
    <button class="btn" data-a="all">Give me every weapon</button><button class="btn" data-a="heal">Heal me</button><button class="btn" data-a="god">Invincible: off</button><button class="btn" data-a="reset">Back to the entrance</button>`;
  document.getElementById('ui').appendChild(panel);
  panel.addEventListener('click', e => {
    const a = e.target.dataset.a; if (!a) return;
    if (a === 'career') spawnCareer();
    if (a === 'spar') startSpar();
    if (a === 'all') { me.give('knife'); me.give('throwing', 5); me.give('spear', 2); me.give('bow', 12); hud.weapon(me); hud.toast('Every weapon: 1–5 to switch'); }
    if (a === 'heal') { me.hp = me.maxHp; me.stamina = 100; }
    if (a === 'god') { me.invulnerable = !me.invulnerable; e.target.textContent = `Invincible: ${me.invulnerable ? 'on' : 'off'}`; }
    if (a === 'reset') resetPlayer();
    togglePanel(false);
  });
  const togglePanel = on => { panel.classList.toggle('hidden', !on); if (on) input.releaseLock(); };

  // ── run ──
  game.tickers.add(dt => {
    if (input.take('help')) hud.help();
    if (input.take('panel')) togglePanel(panel.classList.contains('hidden'));
    sys.update(dt);
    hud.update(ctl);
  });
  hud.show(true, me); hud.help(true);
  game.sandbox = { sys, me, ctl, trainer: tf, spawnCareer: () => spawnCareer(), get career() { return career; }, startSpar, stats, O };
  game.loading = false; game.onLoaded?.(); ls.hide();
  hud.toast('Press H for the controls, T for the test panel');
  return new Promise(() => {}); // the room stays open
}
