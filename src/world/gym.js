import * as THREE from 'three';
import { prop, built, seat } from '../engine/assets.js';
import { sitOn, solidFor } from '../engine/furniture.js';
import { CombatSystem } from '../engine/combat.js';
import { HUD } from '../ui/hud.js';
import { SKIN } from '../engine/people.js';
import { CAPITOL_CLOTH, CAPITOL_HAIR } from './capitol.js';
import { MeshoptSimplifier } from 'meshoptimizer/meshopt_simplifier.module.js';

/**
 * The Training Center gym, shared by the combat test room (story/sandbox.js) and Chapter IV (story/chapter4.js).
 * Layout numbers match tools/blender/training.py (hall coordinates: x across, z toward the entrance, origin at O).
 *
 * Set note
 *   what/where   the gym on the Training Center's lowest floor, below the tribute floors; reached by lift.
 *   player does  trains at stations, watches the other tributes, is watched by the Gamemakers from their balcony.
 *   feeling      a fair test that isn't: bright, clean, every weapon you could want, and people above you eating.
 *   bounds       concrete walls on four sides; the south opening leads to the lift lobby (closed on its other three
 *                sides; two lifts in its back wall, closed cars behind gold doors); the balcony stairs are behind doors.
 */
export const O_GYM = new THREE.Vector3(-5000, 0, 0);
export const GYM_MOOD = { fog: [0x16181c, 60, 220], sun: [0xfff4e8, 2.0], sunDir: [0.18, 1, 0.22], env: 0.55, bg: 0, exposure: 1.0, saturation: 1.06, contrast: 1.1, vignette: 0.32, bloom: 0.14,
  lift: [0.004, 0.004, 0.006], gain: [1.02, 1.0, 0.99], shadowTint: [0, 0, 0.006], highlightTint: [0.01, 0.006, 0], bleach: 0.04, grain: 0.012, haze: 0x202226, hazeDensity: 0.0006, rays: 0, scatter: 0.06 };
const ASSET = import.meta.env.BASE_URL + 'assets/';

/** Reduce every mesh in a library prop to roughly `ratio` of its triangles (for things seen from a distance). */
const lightened = new Map();
export async function lighten(obj, ratio) {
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

/** A plane with text drawn on it (station signs, numbers). */
export function textPlane(lines, w, h, { bg = '#1a1c20', fg = '#f4efe6', accent = '#e2b24c', px = 256, font = '700 64px "Helvetica Neue", Arial, sans-serif', sub = null } = {}) {
  const c = document.createElement('canvas'); c.width = Math.round(px * w / h); c.height = px; const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  if (accent) { g.fillStyle = accent; g.fillRect(0, c.height - 10, c.width, 10); }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font;
  const L = Array.isArray(lines) ? lines : [lines];
  L.forEach((l, i) => g.fillText(l, c.width / 2, c.height * (sub ? 0.4 : 0.5) + (i - (L.length - 1) / 2) * c.height * 0.36));
  if (sub) { g.font = font.replace(/\d+px/, m => Math.round(parseInt(m) * 0.42) + 'px').replace('700', '500'); g.fillStyle = accent || fg; g.fillText(sub, c.width / 2, c.height * 0.78); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
}

/**
 * Build the gym. Returns handles for whatever runs in it: the combat system and HUD, hall-space helpers, the
 * stations (where you stand to use each one), the lift doors, the Gamemakers.
 */
export async function buildGym(game, { O = O_GYM, gamemakers = true, racks: rackUse = true, progress = () => {} } = {}) {
  const { world, renderer, audio } = game;
  const out = { O };
  const P = (x, z) => [O.x + x, O.z + z];
  const V = (x, z, y = 0) => new THREE.Vector3(O.x + x, y, O.z + z);
  out.P = P; out.V = V;

  // ── models used by the fight ──
  const models = {};
  for (const n of ['knife', 'spear', 'bow', 'arrow']) models[n] = await built(n, { shadows: true });
  const sys = out.sys = game.combat = new CombatSystem(game, { models });
  out.hud = game.hud = new HUD(document.getElementById('ui'), game);

  // ── the hall and its collision ──
  progress(0.3, 'Opening the Training Center');
  const hall = await built('training_hall'); hall.position.copy(O); hall.traverse(m => { if (m.isMesh) m.castShadow = false; }); game.scene.add(hall);
  const lobby = await built('tc_lobby'); lobby.position.copy(O); lobby.traverse(m => { if (m.isMesh) m.castShadow = false; }); game.scene.add(lobby);
  out.hall = hall; out.lobby = lobby;
  // indoors: no sun shadows while the camera is in the hall or the lobby (all the light in here is the fittings')
  game.interior({ x0: O.x - 22.3, x1: O.x + 22.3, z0: O.z - 15.3, z1: O.z + 22.5, y0: -1, y1: 9.2, radius: 45 });
  { const pl = textPlane('TRAINING CENTER', 1.46, 0.38, { sub: 'tributes only beyond this point', bg: '#1a1618', fg: '#e2b24c', accent: null }); pl.position.set(O.x, 2.75, O.z + 20.4 - 0.12 - 0.022); pl.rotation.y = Math.PI; game.scene.add(pl); }
  const S = out.S = (x, z, w, d, h = 3, opts = {}) => world.solid(O.x + x, O.z + z, w, d, { h, ...opts });
  const F = out.F = (x, z, w, d, top) => world.floor(O.x + x, O.z + z, w, d, top);
  S(0, -15.15, 44, 0.3, 9); S(-22.15, 0, 0.3, 30, 9); S(22.15, 0, 0.3, 30, 9); S(-12, 15.15, 20, 0.3, 9); S(12, 15.15, 20, 0.3, 9);
  for (const sx of [-1, 1]) S(sx * 12, -14, 2, 2, 5);
  // the lift lobby: side walls, the back wall between the lifts, benches; the cars behind their doors
  for (const sx of [-1, 1]) { S(sx * 4.1, 17.85, 0.2, 5.3, 3.4); S(sx * 3.7, 16.6, 0.5, 1.8, 0.48); S(sx * 3.7, 19.0, 0.5, 1.8, 0.48); }
  S(0, 20.4, 2.8, 0.2, 3.4); S(-3.3, 20.4, 1.4, 0.2, 3.4); S(3.3, 20.4, 1.4, 0.2, 3.4);
  out.lifts = {};
  for (const [tag, cx] of [['a', -2], ['b', 2]]) {
    const door = S(cx, 20.3, 1.2, 0.1, 3); door.tag = 'the lift doors';
    S(cx, 22.45, 1.9, 0.1, 3); S(cx - 0.97, 21.3, 0.06, 2.0, 3); S(cx + 0.97, 21.3, 0.06, 2.0, 3);
    const L = lobby.getObjectByName(`lift${tag}_l`), R = lobby.getObjectByName(`lift${tag}_r`);
    const l0 = L?.position.clone(), r0 = R?.position.clone();
    let k = 0, to = 0;
    game.tickers.add(dt => {
      if (k === to) return;
      k = to > k ? Math.min(to, k + dt / 1.2) : Math.max(to, k - dt / 1.4);
      const e = k * k * (3 - 2 * k);
      // the leaves slide apart along the wall (the asset's x is the game's x)
      if (L) L.position.x = l0.x - 0.58 * e; if (R) R.position.x = r0.x + 0.58 * e;
      door.disabled = k > 0.6;
    });
    out.lifts[tag] = { x: O.x + cx, z: O.z + 21.3, open: v => { to = v; }, get openness() { return k; } };
  }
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
  const TREE = out.TREE = [18, 1.5];
  const tree = await built('training_tree'); tree.position.set(O.x + TREE[0], 0, O.z + TREE[1]); game.scene.add(tree);
  S(TREE[0], TREE[1], 0.8, 0.8, 6.9);
  for (let k = 0; k < 6; k++) { const a = k * 1.05 + 0.3; F(TREE[0] + Math.cos(a) * 1.1, TREE[1] - Math.sin(a) * 1.1, 0.8, 0.8, 1 + k); }
  F(TREE[0], TREE[1], 1.8, 1.8, 7.0);
  { const a = 0.3; S(TREE[0] + Math.cos(a) * 1.1, TREE[1] - Math.sin(a) * 1.1, 0.8, 0.8, 1.0); } // the lowest branch is at head height: you go up onto it, not under it
  const leaves = [];
  for (let k = 0; k < 6; k++) { const a = k * 1.05 + 0.3 + 0.55; leaves.push({ x: O.x + TREE[0] + Math.cos(a) * 1.7, y: 0.6 + k, z: O.z + TREE[1] - Math.sin(a) * 1.7, ry: k * 2.1, s: 1.5 }); }
  for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 + 0.3; leaves.push({ x: O.x + TREE[0] + Math.cos(a) * 1.55, y: 6.55, z: O.z + TREE[1] - Math.sin(a) * 1.55, ry: k * 1.3, s: 1.2 }); }
  // the obstacle lane: a wall, a bar, two platforms with a gap
  S(14, 11, 3.6, 0.4, 0.9); F(14, 11, 3.6, 0.4, 0.92);
  for (const sx of [-1, 1]) S(14 + sx * 1.8, 7.5, 0.12, 0.12, 1.2);
  out.bars = [{ x: O.x + 14, z: O.z + 7.5, hw: 1.8, hd: 0.08, y0: 0.93 }];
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
  progress(0.5, 'Racking the knives');
  const put = async (n, x, z, ry = 0, y = 0) => { const o = await built(n); o.position.set(O.x + x, y, O.z + z); o.rotation.y = ry; game.scene.add(o); return o; };
  out.put = put;
  out.dummies = [];
  for (const [x, z] of [[-5.6, -1.6], [-5.6, 0.9], [-5.6, 3.4]]) {
    const d = await put('dummy', x, z, Math.PI / 2); S(x, z, 0.5, 0.5, 1.9);
    let wob = 0; const ax = new THREE.Vector3();
    const st = sys.addStatic({ pos: d.position, radius: 0.25, height: 1.85, onHit: (dir, dmg) => { wob = Math.min(0.35, 0.12 + dmg * 0.01); ax.set(dir.z, 0, -dir.x); } });
    game.tickers.add(dt => { if (wob > 0.001) { wob *= Math.exp(-dt * 3); d.setRotationFromAxisAngle(ax, Math.sin(performance.now() * 0.018) * wob); d.rotateY(Math.PI / 2); } });
    out.dummies.push(st);
  }
  // targets report every hit to whoever is listening (a station challenge, the private session)
  out.onTarget = null;
  out.targets = {};
  const addTarget = (key, center, radius, rings) => { out.targets[key] = sys.addTarget({ center, normal: new THREE.Vector3(0, 0, 1), radius, rings, onHit: (score, at, pr) => out.onTarget?.(key, score, at, pr) }); };
  for (const [k, x] of [[0, -12], [1, -10]]) { await put('target_board', x, -4, 0); S(x, -4.3, 1.0, 0.5, 1.9); addTarget('board' + k, V(x, -4 + 0.065, 1.4), 0.45, [0.07, 0.16, 0.26, 0.36]); }
  for (const [k, x, z] of [[20, -19, -11], [12, -17, -3]]) { await put('archery_butt', x, z, 0); S(x, z - 0.2, 1.2, 0.6, 2.0); addTarget('butt' + k, V(x, z + 0.18, 1.25), 0.6, [0.1, 0.2, 0.3, 0.4, 0.5]); }
  const racks = [
    ['rack_knife', 3.6, 5.4, 0, 'Take a knife', f => { f.give('knife'); f.equip('knife'); }],
    ['rack_knife', -8.0, 7.2, 0, 'Take five throwing knives', f => { f.give('throwing', 5); f.equip('throwing'); }],
    ['rack_spear', -14.0, 7.2, 0, 'Take two spears', f => { f.give('spear', 2); f.equip('spear'); }],
    ['rack_bow', -21.0, 10.8, Math.PI / 2, 'Take the bow and twelve arrows', f => { f.give('bow', 12); f.equip('bow'); }],
  ];
  out.racks = [];
  for (const [n, x, z, ry, label, fn] of racks) {
    await put(n, x, z, ry); S(x, z, ry ? 0.5 : 1.5, ry ? 1.5 : 0.5, 1.7);
    if (!rackUse) continue; // in the story the station trainers hand out what each test needs
    const it = game.interactable(V(x + (ry ? 0.8 : 0), z + (ry ? 0 : 0.8)), label, () => {
      const me = sys.player?.f; if (!me) return;
      fn(me); out.hud.weapon(me); out.hud.toast(label.replace('Take', 'Took')); audio.sfx('block', 0.4); setTimeout(() => (it.enabled = true), 600);
    }, 1.4);
    out.racks.push(it);
  }

  // ── the survival stations, under the balcony where the Gamemakers can see them ──
  progress(0.6, 'Laying out the snares');
  const snares = await put('snare_station', 6.5, -8.6, 0); S(6.5, -8.6, 2.05, 0.9, 0.8); S(7.9, -8.85, 0.6, 0.5, 1.1);
  const plants = await put('plants_station', -6.5, -8.8, 0); S(-6.5, -8.8, 2.75, 0.8, 1.0); S(-6.5, -9.35, 1.0, 0.45, 2.0);
  out.kiosk = plants.getObjectByName('kiosk_screen');
  // the screen face: a plane of its own over the modelled one, so the game can draw on it with clean UVs
  out.kioskScreen = (lines, opts) => { const m = textPlane(lines, 0.92, 0.56, { bg: '#0f2a1e', fg: '#e8f4e0', accent: '#7ac47a', font: '700 44px "Helvetica Neue", Arial, sans-serif', ...opts }); m.position.set(O.x - 6.5, 1.62, O.z - 8.8 - 0.515); if (out.kioskMesh) game.scene.remove(out.kioskMesh); game.scene.add(m); out.kioskMesh = m; return m; };
  if (out.kiosk) out.kiosk.visible = false;
  out.kioskScreen(['WHAT GROWS', 'IN THE ARENA?'], { sub: 'touch to begin' });
  const pit = await prop('stone_fire_pit'); pit.position.set(O.x, 0, O.z - 9.0); game.scene.add(pit); seat(pit, 0); solidFor(world, pit, { h: 0.45 });
  const kit = await put('fire_kit', 0.2, -7.75, 0);
  const bounds = new THREE.Box3().setFromObject(pit);
  const hearth = bounds.getCenter(new THREE.Vector3());
  hearth.y = bounds.min.y + (bounds.max.y - bounds.min.y) * 0.40;
  out.fire = { pit, kit, at: hearth };
  // where you stand to use each station (and what the sign over it says)
  out.stations = {
    knives: { use: V(-8, 8), at: V(-11, 6.4), face: V(-11, -4), sign: ['THROWING', 'knives · spears'] },
    spears: { use: V(-14, 8), at: V(-13.6, 6.4), face: V(-17, -3), sign: null },
    bow: { use: V(-20.2, 10.8), at: V(-18, 9.4), face: V(-19, -11), sign: ['ARCHERY', 'butts at 12 m and 20 m'] },
    climb: { at: V(19.35, 2.3), face: V(19.05, 1.2), sign: ['CLIMBING', 'tower · tree'] }, // at the foot of the first branch
    course: { at: V(14, 13.2), face: V(14, 0), sign: ['AGILITY', 'vault · slide · jump'] },
    snares: { at: V(6.4, -7.5), face: V(6.5, -8.6), sign: ['SNARES', 'wire · cord · deadfalls'] },
    plants: { at: V(-6.5, -7.6), face: V(-6.5, -8.8), sign: ['EDIBLE PLANTS', 'what feeds you · what kills you'] },
    fire: { at: V(0.2, -7.1), face: V(0, -9), sign: ['FIRE', 'friction · tinder · shelter'] },
    camo: { at: V(-11, 9.4), face: V(-11, 12), sign: ['CAMOUFLAGE', 'mud · leaves · stillness'] },
    spar: { at: V(0, 4.4), face: V(0, 0), sign: null },
  };
  for (const [key, station] of Object.entries(out.stations)) {
    if (!station.use) continue;
    const mark = textPlane({ knives: 'KNIVES', spears: 'SPEARS', bow: 'ARCHERY' }[key], 1.25, 0.46, { bg: '#303b42', fg: '#fff2c8', accent: '#e6bf5e' });
    mark.position.copy(station.at); mark.position.y = 0.016;
    mark.rotation.x = -Math.PI / 2; game.scene.add(mark);
  }
  // signs: the hall's wall boards get their words; the stations under the balcony get standing signs
  const wallSigns = { knives: [-11.0, -14.93, 0], bow: [-18.0, -14.93, 0], climb: [21.93, -10.0, -Math.PI / 2], course: [21.93, 7.0, -Math.PI / 2], camo: [-11.0, 14.93, Math.PI] };
  for (const [k, [x, z, ry]] of Object.entries(wallSigns)) { const s = out.stations[k].sign, m = textPlane(s[0], 2.36, 0.56, { sub: s[1] }); m.position.set(O.x + x + Math.sin(ry) * 0.03, 3.0, O.z + z + Math.cos(ry) * 0.03); m.rotation.y = ry; game.scene.add(m); }
  for (const [k, x, z] of [['snares', 5.0, -9.3], ['plants', -8.4, -9.3], ['fire', -1.3, -9.9]]) {
    const s = out.stations[k].sign, g = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.9, 8), new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.3, metalness: 0.8 })); post.position.y = 0.95; g.add(post);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.03, 16), post.material); foot.position.y = 0.015; g.add(foot);
    const m = textPlane(s[0], 1.0, 0.36, { sub: s[1], font: '700 60px "Helvetica Neue", Arial, sans-serif' }); m.position.set(0, 2.05, 0.03); g.add(m);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.4, 0.04), new THREE.MeshStandardMaterial({ color: 0x1a1c20 })); back.position.set(0, 2.05, 0.0); g.add(back);
    g.position.set(O.x + x, 0, O.z + z); game.scene.add(g); S(x, z, 0.3, 0.3, 2.2);
  }

  // ── the Gamemakers on their balcony, eating ──
  out.gamemakers = [];
  if (gamemakers) {
    progress(0.8, 'The Gamemakers take their seats');
    for (let k = 0; k < 6; k++) {
      const x = -4.2 + k * 1.7;
      const ch = await lighten(await prop('dining_chair_02', { shadows: false }), 0.12); ch.position.set(O.x + x, 5, O.z - 14.2); game.scene.add(ch); seat(ch, 5);
      const gm = await game.spawn({ hero: k === 2, sex: k % 2 ? 'f' : 'm', outfit: 'Peasant', hair: ['Hair_Beard', 'Hair_Buns', 'Hair_SimpleParted', 'Hair_Long', 'Hair_Buzzed', 'Hair_Buns'][k], cloth: CAPITOL_CLOTH[(k * 3) % 10], cloth2: CAPITOL_CLOTH[(k * 7) % 10], skin: SKIN[0], hairColor: k === 2 ? 0x1a1410 : CAPITOL_HAIR[k % 8], lod: 0.6 }, O.x + x, O.z - 14.15, 0);
      sitOn(gm, ch, { anim: k % 3 ? 'sit' : 'sitTalk' });
      gm.chair = ch;
      if (k === 2) gm.name = 'Seneca Crane';
      out.gamemakers.push(gm);
    }
  }

  // ── the spar: Atala in the ring, first to three clean touches; she coaches as you go ──
  out.setupSpar = (tf, { interact = false } = {}) => {
    const { ui } = game, hud = out.hud;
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
      if (out.quiet || performance.now() - lastCoach < 2500) return; lastCoach = performance.now();
      const set = res === 'hit' ? (byTrainer ? coachLines.tHit : coachLines.hit) : coachLines[res];
      if (set) { ui.subtitle('Atala', set[(Math.random() * set.length) | 0]); clearTimeout(spar.sub); spar.sub = setTimeout(() => ui.subtitle(null), 3200); }
    };
    let sparIt = null;
    spar.done = won => {
      hud.toast(won ? 'You win the spar, 3 clean hits' : 'Atala wins the spar');
      setTimeout(() => { spar.show = false; hud.spar(spar); }, 3000);
      if (sparIt) sparIt.enabled = true;
      const cb = spar.onDone; spar.onDone = null; cb?.(won);
    };
    const start = () => {
      spar.on = true; spar.show = true; spar.score = { you: 0, trainer: 0 }; hud.spar(spar);
      tf.ai.cool = 1.5;
      hud.toast('First to three clean hits. Nobody gets hurt.');
    };
    if (interact) sparIt = game.interactable(V(0, 4.4), 'Spar with the trainer', () => start(), 2.2);
    return start;
  };

  // ── lights and mood ──
  out.light = async () => {
    await renderer.setSky(ASSET + 'hdri/bell_park_dawn_2k.hdr', { intensity: GYM_MOOD.env, rotation: 0.6 });
    renderer.setMood(GYM_MOOD, 0.01);
    game.scene.background = new THREE.Color(0x111214);
    audio.setBeds({ room: 0.7, hum: 0.2, wind: 0, crowd: 0, mine: 0, birds: 0 }, 1);
  };
  const L = [[-11, 0, 0xfff2e0, 10], [-18, 0, 0xfff2e0, 10], [0, 0, 0xffffff, 12], [14, 6, 0xfff2e0, 10], [17, -6, 0xfff2e0, 10], [-17, 11, 0xfff0d8, 7], [0, -12, 0xffe0c8, 8], [0, 10, 0xfff2e0, 8], [0, 18, 0xfff4ec, 4]].map(([x, z, c, i]) => { const l = new THREE.PointLight(c, i, 18, 1.6); l.position.set(O.x + x, x === 0 && z === 18 ? 3.0 : 6.5, O.z + z); return l; });
  out.lights = game.zoneLights(L, O, 40);
  return out;
}
