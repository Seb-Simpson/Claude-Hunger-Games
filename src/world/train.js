import * as THREE from 'three';
import { prop, box, plane, flat, pbr, seat, hang, built } from '../engine/assets.js';
import { mergeStatic } from '../engine/merge.js';
import { solidFor } from '../engine/furniture.js';
import { buildLandscape } from './landscape.js';

/**
 * The tribute train. Interior built at TX along the z axis; the train "moves" toward -z by scrolling
 * the landscape past it (+z). Front of train at z=0, rear at z=63.
 *
 * Logic Pass: a private Capitol train for one district's tributes and team.
 *   sleeper car (z 0–20): corridor on the +x side, four compartments on the -x side (escort, mentor, Tam, you)
 *   dining car (z 21.5–41.5): one long table for the team, a sideboard laden with food
 *   observation car (z 43–63, rear): sofas, a screen for the broadcasts, panoramic glass at the back
 */
export const TX = 3000;
export const CAR = { w: 3.0, h: 2.5, sleeper: [0, 20], dining: [21.5, 41.5], obs: [43, 63] };
export const SPOTS = {
  myBerth: [-1.05, 16.9], myDoor: [0.98, 13.75], corridor: [1.0, 10],
  diningSeats: { me: [-0.98, 30.4, Math.PI / 2], tam: [0.98, 30.4, -Math.PI / 2], mentor: [-0.98, 32.2, Math.PI / 2], escort: [0.98, 32.2, -Math.PI / 2] },
  obsSofa: [0, 47.6], screen: [0, 43.4], rearWindow: [0, 61.8], obsWindow: [-1.1, 56],
};

/** Window glass you can see: a faint green-grey tint, sky reflections, and the odd smear. */
export function glassMaterial({ opacity = 0.16, tint = 0xdbe6e4 } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#3a3a3a'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.09})`; g.beginPath(); g.ellipse(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 30, 1 + Math.random() * 6, Math.random() * 3, 0, 7); g.fill(); }
  const grd = g.createLinearGradient(0, 0, 0, 256); grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(1, 'rgba(255,255,255,0.1)'); g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  return new THREE.MeshPhysicalMaterial({ color: tint, roughness: 0.03, metalness: 0, ior: 1.5, specularIntensity: 0.35, clearcoat: 0.1, clearcoatRoughness: 0.02,
    transparent: true, opacity: opacity * 2.0, alphaMap: t, envMapIntensity: 0.22, depthWrite: false, side: THREE.DoubleSide });
}

export async function buildTrain(scene, world, quality = 'high') {
  const lights = { sleeper: [], dining: [], obs: [] };
  const root = new THREE.Group(); root.name = 'train'; root.position.x = TX; scene.add(root);
  const statics = new THREE.Group(); root.add(statics);
  const W = CAR.w / 2, H = CAR.h;
  const S = (x, z, w, d, o = {}) => world.solid(TX + x, z, w, d, o);

  const m = {
    wood: pbr('black_walnut_veneer_02', { size: 1.6, roughness: 0.42, color: 0x6a4630 }),
    fabric: pbr('quatrefoil_jacquard_fabric', { size: 0.6, color: 0x5d6b52 }),
    drape: pbr('velour_velvet', { size: 0.8, color: 0x5a1420 }),
    carpet: pbr('quatrefoil_jacquard_fabric', { size: 1.2, color: 0x8a2a2c }),
    velvet: pbr('velour_velvet', { size: 1, color: 0x6b1d2a }),
    velvetGreen: pbr('velour_velvet', { size: 1, color: 0x1f4a3e }),
    ceiling: flat(0xe8dcc0, { roughness: 0.55 }),
    brass: flat(0xc49a5a, { metalness: 1, roughness: 0.28 }),
    glass: glassMaterial(),
    lightStrip: flat(0xfff1d6, { emissive: 0xffe2b0, emissiveIntensity: 2.2 }),
    linen: flat(0xf4efe4, { roughness: 0.85 }),
    dark: flat(0x1b1714, { roughness: 0.6 }),
  };

  // ── Car shells: floor, ceiling, walls with real window openings ─────────
  /**
   * Car shell. Each side wall is assembled from parts that never overlap:
   * lower wood panel | posts and window openings | upper fabric panel. Trims sit on the room side of the wall,
   * drapes a little further in, so nothing passes through anything else.
   */
  // the carriages themselves are modelled in tools/blender/train.py (panelling, framed windows, vaulted
  // ceilings, drapes, berths, the dining table and tonight's dinner); here: collisions, lights and what moves
  const interior = await built('train_interior'); statics.add(interior);
  const shell = (z0, z1) => { for (const sx of [-1, 1]) S(sx * (W + 0.05), (z0 + z1) / 2, 0.12, z1 - z0, { h: 3 }); };
  shell(...CAR.sleeper); shell(...CAR.dining); shell(...CAR.obs);

  // end walls with doorways (0.9 wide, centred) and vestibules between cars
  const endWall = (z, { door = true, glassWall = false, doorX = 0 } = {}) => {
    if (glassWall || !door) { S(0, z, CAR.w, 0.15, { h: 3 }); return; }
    const d0 = doorX - 0.45, d1 = doorX + 0.45;
    for (const [a, b] of [[-W, d0], [d1, W]]) if (b - a > 0.02) S((a + b) / 2, z, b - a, 0.12, { h: 3 });
  };
  endWall(CAR.sleeper[0], { door: false });
  // the sleeper's door is on the corridor side; the vestibule jogs across to the dining car's centre door
  for (const [a, b, xa, xb, doorA, doorB] of [[CAR.sleeper[1], CAR.dining[0], -0.6, 1.5, 0.98, 0], [CAR.dining[1], CAR.obs[0], -0.6, 1.5, 0, 1.0]]) {
    endWall(a, { doorX: doorA }); endWall(b, { doorX: doorB });
    const cx = (xa + xb) / 2, w = xb - xa;
    void cx; void w;
    for (const x of [xa, xb]) S(x, (a + b) / 2, 0.1, b - a, { h: 3 });
  }
  endWall(CAR.obs[1], { glassWall: true });

  // ── Sleeper car: corridor partition, four compartments ───────────────────
  {
    const [z0, z1] = CAR.sleeper, px = 0.45;
    // three compartments off the corridor (escort, mentor, Tam); walls stand on piers between windows
    [[0, 3.75], [3.75, 8.75], [8.75, 13.75]].forEach(([a, b], c) => {
      const d0 = b - 1.35, d1 = b - 0.5; // door near the forward end
      S(px, (a + d0) / 2, 0.1, d0 - a, { h: 3 }); S(px, (d1 + b) / 2, 0.1, b - d1, { h: 3 });
      if (c > 0) S((px - W) / 2, a, W + px, 0.1, { h: 3 });
      S(-W + 0.45, a + (c === 0 ? 1.15 : 2.1), 0.9, 2.05, { h: 0.6 }); // berth
      if (c > 0) S(-1.05, b - 0.55, 0.5, 0.6, { h: 0.8 }); // writing table
    });
    // your suite: the full width of the car from 13.75 to the end, its door on the corridor side
    S((-W + 0.53) / 2, 13.75, 0.53 + W, 0.1, { h: 3 }); S((1.43 + W) / 2, 13.75, W - 1.43, 0.1, { h: 3 });
    S(-0.75, 19.55, 1.15, 0.65, { h: 2.2 }); // wardrobe against the end wall
    // corridor lamps
    for (let z = 5; z < z1; z += 10) { const l = new THREE.PointLight(0xffcf90, 2.2, 7, 2); l.position.set(1.0, 2.25, z); root.add(l); lights.sleeper.push(l); }
  }

  // ── Dining car ───────────────────────────────────────────────────────────
  const [dz0, dz1] = CAR.dining, tz = 31.3;
  S(0, tz, 1.1, 3.5, { h: 0.85 });
  S(-W + 0.3, dz1 - 2.0, 0.55, 3.2, { h: 1 }); S(W - 0.3, dz0 + 2.2, 0.55, 3.2, { h: 1 });
  const diningLight = new THREE.PointLight(0xffd8a8, 4.5, 7, 2); diningLight.position.set(0, 2.1, tz); diningLight.castShadow = quality === 'high'; lights.dining.push(diningLight); diningLight.shadow.mapSize.setScalar(512); diningLight.shadow.bias = -0.002; root.add(diningLight);
  for (const z of [dz0 + 3, dz1 - 3]) { const l = new THREE.PointLight(0xffd6a0, 1.8, 5, 2); l.position.set(0, 2.2, z); root.add(l); lights.dining.push(l); }

  // ── Observation car ──────────────────────────────────────────────────────
  const [oz0, oz1] = CAR.obs;
  const screenMat = new THREE.MeshBasicMaterial({ color: 0x050505 });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.9), screenMat); screen.position.set(-0.45, 1.45, oz0 + 0.256); root.add(screen);
  S(-0.45, oz0 + 0.3, 1.75, 0.55, { h: 0.6 });
  S(1.0, oz1 - 4.2, 0.5, 0.75, { h: 1 }); // drinks trolley
  for (const sx of [-1, 1]) S(sx * 1.38, (oz0 + oz1) / 2, 0.24, oz1 - oz0 - 0.6, { h: 0.8 }); // the low panoramic sills along both sides
  for (const z of [oz0 + 6, oz0 + 13]) { const l = new THREE.PointLight(0xffd6a0, 1.4, 5, 2); l.position.set(0, 2.25, z); root.add(l); lights.obs.push(l); }
  const obsLight = new THREE.PointLight(0x9ab6ff, 0, 4, 2); obsLight.position.set(0, 1.4, oz0 + 1.2); root.add(obsLight); lights.obs.push(obsLight); // screen glow

  // ── Props ────────────────────────────────────────────────────────────────
  const put = async (name, x, y, z, ry = 0, { solid, scale = 1, keep } = {}) => {
    const o = await prop(name, { scale }); o.position.set(x, y, z); o.rotation.y = ry; root.add(o);
    if (keep) o.userData.keep = true;
    if (solid) S(x, z, solid[0], solid[1], { h: 1 });
    return o;
  };
  // compartments are dressed in the model (berths made up, lamps, the welcome tray); your suite gets real furniture
  const berth = await put('vintage_day_bed', -W + 0.52, 0, 16.9, Math.PI / 2);
  seat(berth, 0);
  const bedBox = new THREE.Box3().setFromObject(berth);
  // Keep the upholstered side inside the trim, including assets whose origin is off centre.
  berth.position.x += TX - W + 0.18 - bedBox.min.x;
  solidFor(world, berth, { pad: 0 });
  seat(await put('ArmChair_01', 0.85, 0, 15.2, -Math.PI * 0.62, { solid: [0.8, 0.8] }), 0);
  seat(await put('side_table_tall_01', 1.15, 0, 16.2, 0, { solid: [0.4, 0.4] }), 0);
  seat(await put('antique_ceramic_vase_01', 1.15, 0.77, 16.2, 0.4, { scale: 0.8 }), 0.765);
  seat(await put('ClassicNightstand_01', -1.22, 0, 15.25, Math.PI / 2, { solid: [0.45, 0.6] }), 0);
  seat(await put('potted_plant_02', -1.22, 0, 18.55, 0, { solid: [0.42, 0.42] }), 0); // in the corner, clear of both doors
  // dining: chairs around the table, a chandelier, the food
  for (const [k, [x, z, ry]] of Object.entries(SPOTS.diningSeats)) { const c = await put('dining_chair_02', x, 0, z, ry); c.userData.seat = k; solidFor(world, c, { pad: 0 }); }
  for (const [x, z, ry] of [[-0.78, 29.0, Math.PI / 2], [0.78, 33.6, -Math.PI / 2]]) solidFor(world, await put('dining_chair_02', x, 0, z, ry), { pad: 0 });
  hang(await put('Chandelier_01', 0, 2.4, tz, 0, { scale: 0.5 }), H - 0.03);
  const table = 0.8;
  void table;
  // tonight's dinner is laid in the model (lamb, orange ice, bread); the fruit with red seeds sits in the middle
  for (const [x, z] of [[0.14, tz + 0.02], [0.05, tz - 0.08], [-0.06, tz + 0.06]]) seat(await put('food_pomegranate_01', x, 0.8, z, Math.random() * 6), 0.803);
  // the bread basket holds croissants from the asset library (soft, flaky, real)
  for (const [x, z, ry] of [[-0.33, tz - 1.17, 0.3], [-0.27, tz - 1.12, 2.1], [-0.3, tz - 1.2, 4.0]]) seat(await put('croissant', x, 0.84, z, ry, { scale: 0.6 }), 0.83);
  // desserts wait on the window sideboard for later; the mentor's decanters are on the other one
  for (const [n, z] of [['strawberry_chocolate_cake', dz0 + 1.3], ['carrot_cake', dz0 + 2.4]]) seat(await put(n, W - 0.3, 0.92, z, 0.4), 0.92, { x0: W - 0.55, x1: W - 0.05, z0: -1e9, z1: 1e9 });
  // observation car: sofas facing the screen, a coffee table, plants
  for (const [model, side, z] of [['Sofa_01', -1, oz0 + 3.6], ['sofa_03', 1, oz0 + 5.2]]) {
    const sofa = await put(model, side * 0.9, 0, z, -Math.PI / 2);
    seat(sofa, 0);
    const bounds = new THREE.Box3().setFromObject(sofa);
    const back = side < 0 ? bounds.min.x : bounds.max.x;
    sofa.position.x += TX + side * (W - 0.245) - back;
    solidFor(world, sofa, { pad: 0 });
  }
  await put('coffee_table_round_01', 0.1, 0, oz0 + 3.2, 0, { solid: [0.7, 0.7] });
  await put('mid_century_lounge_chair', -0.9, 0, oz1 - 2.6, Math.PI * 0.8, { solid: [0.8, 0.8] });
  await put('mid_century_lounge_chair', 0.9, 0, oz1 - 2.6, -Math.PI * 0.8, { solid: [0.8, 0.8] });
  seat(await put('potted_plant_02', -1.25, 0, oz0 + 0.55, 0, { solid: [0.45, 0.45] }), 0);
  seat(await put('potted_plant_02', 1.25, 0, oz0 + 0.55, 0, { solid: [0.45, 0.45] }), 0);
  await put('side_table_01', 0, 0, oz1 - 1.7, 0, { solid: [0.5, 0.5] });

  mergeStatic(statics);
  const occluders = statics.children.filter(c => c.name === 'merged').flatMap(g => g.children);

  const outside = buildLandscape(root);
  root.visible = false;
  return { root, outside, screen, screenMat, obsLight, diningLight, occluders, spots: SPOTS, lights };
}

/** Window openings for a car, shared by the interior shell and the exterior body so they line up. */
export function openingsFor(z0, z1, panoramic) {
  const L = z1 - z0, step = panoramic ? 3.2 : 2.5, ww = panoramic ? 2.8 : 1.5, pw = step - ww;
  const n = Math.floor((L - pw) / step), start = z0 + (L - (n * step - pw)) / 2;
  return Array.from({ length: n }, (_, k) => [start + k * step, start + k * step + ww]);
}

/**
 * The train seen from outside: a pearl body with a lofted streamlined nose, a dark glazed window band that
 * matches the interior windows, doors, gold trim, bogies with wheels, bellows between cars and roof gear.
 * Local frame: rail top at y = 0, interior floor at y = 1.05; front at z = 0, rear at z = 63.
 */
export function trainExterior() {
  // modelled in tools/blender/train.py: pearl body with tumblehome, recessed gold-framed windows that line up with
  // the interior, doors with steps and handrails, roof vents, ribbed gangways, sprung bogies, and the long nose
  const g = new THREE.Group();
  g.ready = built('train_exterior').then(o => { g.add(o); return g; });
  return g;
}

/** What you see through a carriage window from outside: a warm lamplit room, drapes at the sides, panelling below. */
function windowView() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 160; const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, 160); bg.addColorStop(0, '#2a1c14'); bg.addColorStop(0.55, '#4a2e1c'); bg.addColorStop(1, '#1c120c'); g.fillStyle = bg; g.fillRect(0, 0, 256, 160);
  const lamp = g.createRadialGradient(150, 30, 4, 150, 30, 120); lamp.addColorStop(0, 'rgba(255,214,150,0.85)'); lamp.addColorStop(1, 'rgba(255,190,120,0)'); g.fillStyle = lamp; g.fillRect(0, 0, 256, 160);
  g.fillStyle = '#5a1420'; g.fillRect(0, 0, 34, 160); g.fillRect(222, 0, 34, 160); // drapes
  g.fillStyle = '#3c0e16'; for (let x = 4; x < 34; x += 8) { g.fillRect(x, 0, 3, 160); g.fillRect(222 + x, 0, 3, 160); }
  g.fillStyle = '#c49a5a'; g.fillRect(0, 62, 34, 6); g.fillRect(222, 62, 34, 6); // tie-backs
  g.fillStyle = '#5a3a26'; g.fillRect(34, 128, 188, 32); // panelling beyond
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function lettering(text) {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 88; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.font = '600 64px "Cormorant Garamond", Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 1024, 46);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
