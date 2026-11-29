import * as THREE from 'three';
import { prop, box, plane, flat, pbr } from '../engine/assets.js';
import { mergeStatic } from '../engine/merge.js';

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
  myBerth: [-0.6, 17.2], myDoor: [0.5, 19.0], corridor: [1.0, 12],
  diningSeats: { me: [-0.62, 30.4, Math.PI / 2], tam: [0.62, 30.4, -Math.PI / 2], mentor: [-0.62, 32.2, Math.PI / 2], escort: [0.62, 32.2, -Math.PI / 2] },
  obsSofa: [0, 47.6], screen: [0, 43.4], rearWindow: [0, 61.8], obsWindow: [-1.1, 56],
};

export async function buildTrain(scene, world) {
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
    glass: new THREE.MeshPhysicalMaterial({ color: 0xd8e4ea, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.12, envMapIntensity: 1.2, depthWrite: false }),
    lightStrip: flat(0xfff1d6, { emissive: 0xffe2b0, emissiveIntensity: 2.2 }),
    linen: flat(0xf4efe4, { roughness: 0.85 }),
    dark: flat(0x1b1714, { roughness: 0.6 }),
  };

  // ── Car shells: floor, ceiling, walls with real window openings ─────────
  const shell = (z0, z1, { winH = [1.0, 1.9], panoramic = false } = {}) => {
    const L = z1 - z0, cz = (z0 + z1) / 2;
    statics.add(box(CAR.w, 0.05, L, m.carpet, { y: -0.025, z: cz, cast: false }));
    statics.add(box(CAR.w, 0.08, L, m.ceiling, { y: H + 0.04, z: cz }));
    for (const sx of [-1, 1]) {
      const x = sx * (W + 0.05);
      const [y0, y1] = winH;
      // polished walnut below the windows, green jacquard above, brass between
      statics.add(box(0.1, y0, L, m.wood, { x, y: y0 / 2, z: cz }));
      statics.add(box(0.1, H - y1, L, m.fabric, { x, y: (y1 + H) / 2, z: cz }));
      statics.add(box(0.06, 0.08, L, m.wood, { x: sx * (W - 0.02), y: H - 0.12, z: cz })); // cornice
      // posts between windows, each with a pair of tied-back velvet drapes
      const step = panoramic ? 3.2 : 2.5, ww = panoramic ? 2.8 : 1.5, pw = step - ww;
      for (let z = z0; z < z1 - 0.3; z += step) {
        const pz = z + pw / 2;
        statics.add(box(0.12, y1 - y0, pw, m.wood, { x, y: (y0 + y1) / 2, z: pz }));
        for (const dz of [-1, 1]) {
          const dzp = pz + dz * (pw / 2 + 0.09);
          if (dzp < z0 + 0.1 || dzp > z1 - 0.1) continue;
          statics.add(box(0.07, y1 - y0 + 0.15, 0.2, m.drape, { x: sx * (W - 0.06), y: (y0 + y1) / 2 + 0.05, z: dzp }));
          statics.add(box(0.09, 0.05, 0.22, m.brass, { x: sx * (W - 0.07), y: y0 + 0.45, z: dzp }));
        }
      }
      // pelmet over the windows
      statics.add(box(0.1, 0.14, L, m.drape, { x: sx * (W - 0.06), y: y1 + 0.08, z: cz }));
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(L, y1 - y0), m.glass); glass.rotation.y = sx * Math.PI / 2; glass.position.set(sx * W, (y0 + y1) / 2, cz); glass.userData.keep = true; glass.renderOrder = 2;
      root.add(glass);
      // brass rail under the windows, light strip along the ceiling edge
      statics.add(box(0.05, 0.05, L, m.brass, { x: sx * (W - 0.03), y: y0 - 0.06, z: cz }));
      statics.add(box(0.12, 0.03, L, m.lightStrip, { x: sx * (W - 0.14), y: H - 0.03, z: cz, cast: false }));
      S(x, cz, 0.12, L, { h: 3 });
    }
    // ceiling: coffered with brass ribs
    for (let z = z0 + 1; z < z1; z += 2) statics.add(box(CAR.w, 0.04, 0.06, m.brass, { y: H - 0.01, z }));
  };
  shell(...CAR.sleeper); shell(...CAR.dining); shell(...CAR.obs, { winH: [0.55, 2.2], panoramic: true });

  // end walls with doorways (0.9 wide, centred) and vestibules between cars
  const endWall = (z, { door = true, glassWall = false, doorX = 0 } = {}) => {
    if (glassWall) {
      const g = new THREE.Mesh(new THREE.PlaneGeometry(CAR.w, H - 0.6), m.glass); g.position.set(0, 0.3 + (H - 0.6) / 2, z); g.userData.keep = true; root.add(g);
      statics.add(box(CAR.w, 0.3, 0.1, m.wood, { y: 0.15, z })); S(0, z, CAR.w, 0.15, { h: 3 });
      return;
    }
    if (!door) { statics.add(box(CAR.w, H, 0.1, m.wood, { y: H / 2, z })); S(0, z, CAR.w, 0.12, { h: 3 }); return; }
    const d0 = doorX - 0.45, d1 = doorX + 0.45;
    for (const [a, b] of [[-W, d0], [d1, W]]) if (b - a > 0.02) { statics.add(box(b - a, H, 0.1, m.wood, { x: (a + b) / 2, y: H / 2, z })); S((a + b) / 2, z, b - a, 0.12, { h: 3 }); }
    statics.add(box(0.9, H - 2.1, 0.1, m.wood, { x: doorX, y: 2.1 + (H - 2.1) / 2, z }));
    statics.add(box(1.0, 0.06, 0.14, m.brass, { x: doorX, y: 2.12, z }));
  };
  endWall(CAR.sleeper[0], { door: false });
  // the sleeper's door is on the corridor side; the vestibule jogs across to the dining car's centre door
  for (const [a, b, xa, xb, doorA] of [[CAR.sleeper[1], CAR.dining[0], -0.6, 1.5, 0.98], [CAR.dining[1], CAR.obs[0], -0.6, 0.6, 0]]) {
    endWall(a, { doorX: doorA }); endWall(b);
    const cx = (xa + xb) / 2, w = xb - xa;
    statics.add(box(w, 0.05, b - a, m.dark, { x: cx, y: -0.02, z: (a + b) / 2 }));
    statics.add(box(w, 0.06, b - a, m.dark, { x: cx, y: 2.15, z: (a + b) / 2 }));
    for (const x of [xa, xb]) { statics.add(box(0.08, 2.2, b - a, m.dark, { x, y: 1.1, z: (a + b) / 2 })); S(x, (a + b) / 2, 0.1, b - a, { h: 3 }); }
  }
  endWall(CAR.obs[1], { glassWall: true });

  // ── Sleeper car: corridor partition, four compartments ───────────────────
  {
    const [z0, z1] = CAR.sleeper, px = 0.45;
    for (let c = 0; c < 4; c++) {
      const a = z0 + c * 5, b = a + 5, d0 = b - 1.35, d1 = b - 0.5; // door near the forward end
      // partition with doorway
      statics.add(box(0.08, H, d0 - a, m.wood, { x: px, y: H / 2, z: (a + d0) / 2 })); S(px, (a + d0) / 2, 0.1, d0 - a, { h: 3 });
      statics.add(box(0.08, H, b - d1, m.wood, { x: px, y: H / 2, z: (d1 + b) / 2 })); S(px, (d1 + b) / 2, 0.1, b - d1, { h: 3 });
      statics.add(box(0.08, H - 2.05, d1 - d0, m.wood, { x: px, y: 2.05 + (H - 2.05) / 2, z: (d0 + d1) / 2 }));
      if (c > 0) { statics.add(box(W + px, H, 0.08, m.wood, { x: (px - W) / 2, y: H / 2, z: a })); S((px - W) / 2, a, W + px, 0.1, { h: 3 }); }
      // berth: a velvet daybed along the outer wall, with a reading lamp and a little table
      const bz = a + 2.1;
      statics.add(box(0.85, 0.42, 2.0, m.wood, { x: -W + 0.45, y: 0.21, z: bz }));
      statics.add(box(0.8, 0.14, 1.95, c === 3 ? m.velvetGreen : m.velvet, { x: -W + 0.45, y: 0.49, z: bz }));
      statics.add(box(0.12, 0.55, 1.95, c === 3 ? m.velvetGreen : m.velvet, { x: -W + 0.08, y: 0.8, z: bz }));
      S(-W + 0.45, bz, 0.9, 2.05, { h: 0.6 });
      statics.add(box(0.5, 0.04, 0.5, m.wood, { x: -0.25, y: 0.7, z: b - 0.45 }));
      statics.add(box(0.06, 0.68, 0.06, m.brass, { x: -0.25, y: 0.34, z: b - 0.45 }));
      S(-0.25, b - 0.45, 0.5, 0.5, { h: 0.8 });
    }
    // corridor lamps
    for (let z = 5; z < z1; z += 10) { const l = new THREE.PointLight(0xffcf90, 2.2, 7, 2); l.position.set(1.0, 2.25, z); root.add(l); }
  }

  // ── Dining car ───────────────────────────────────────────────────────────
  const [dz0, dz1] = CAR.dining, tz = 31.3;
  statics.add(box(1.0, 0.05, 3.4, m.wood, { y: 0.76, z: tz }));
  statics.add(box(1.04, 0.02, 3.44, m.linen, { y: 0.79, z: tz, cast: false }));
  for (const [x, z] of [[-0.4, tz - 1.5], [0.4, tz - 1.5], [-0.4, tz + 1.5], [0.4, tz + 1.5]]) statics.add(box(0.07, 0.74, 0.07, m.wood, { x, y: 0.37, z }));
  S(0, tz, 1.05, 3.45, { h: 0.85 });
  // sideboard along the back wall
  statics.add(box(0.5, 0.9, 3.2, m.wood, { x: -W + 0.3, y: 0.45, z: dz1 - 2.0 })); S(-W + 0.3, dz1 - 2.0, 0.55, 3.2, { h: 1 });
  statics.add(box(0.5, 0.9, 3.2, m.wood, { x: W - 0.3, y: 0.45, z: dz0 + 2.2 })); S(W - 0.3, dz0 + 2.2, 0.55, 3.2, { h: 1 });
  const diningLight = new THREE.PointLight(0xffd8a8, 4.5, 7, 2); diningLight.position.set(0, 2.1, tz); diningLight.castShadow = true; diningLight.shadow.mapSize.setScalar(512); diningLight.shadow.bias = -0.002; root.add(diningLight);
  for (const z of [dz0 + 3, dz1 - 3]) { const l = new THREE.PointLight(0xffd6a0, 1.8, 5, 2); l.position.set(0, 2.2, z); root.add(l); }

  // ── Observation car ──────────────────────────────────────────────────────
  const [oz0, oz1] = CAR.obs;
  const screenMat = new THREE.MeshBasicMaterial({ color: 0x050505 });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.18), screenMat); screen.position.set(0, 1.45, oz0 + 0.07); root.add(screen);
  statics.add(box(2.24, 1.32, 0.06, m.dark, { y: 1.45, z: oz0 + 0.04 }));
  statics.add(box(1.8, 0.5, 0.45, m.wood, { y: 0.25, z: oz0 + 0.3 })); S(0, oz0 + 0.3, 1.8, 0.5, { h: 0.6 });
  for (const z of [oz0 + 6, oz0 + 13]) { const l = new THREE.PointLight(0xffd6a0, 1.4, 5, 2); l.position.set(0, 2.25, z); root.add(l); }
  const obsLight = new THREE.PointLight(0x9ab6ff, 0, 4, 2); obsLight.position.set(0, 1.4, oz0 + 1.2); root.add(obsLight); // screen glow

  // ── Props ────────────────────────────────────────────────────────────────
  const put = async (name, x, y, z, ry = 0, { solid, scale = 1, keep } = {}) => {
    const o = await prop(name, { scale }); o.position.set(x, y, z); o.rotation.y = ry; root.add(o);
    if (keep) o.userData.keep = true;
    if (solid) S(x, z, solid[0], solid[1], { h: 1 });
    return o;
  };
  // compartments: pillows, a mirror on the partition wall of yours
  for (let c = 0; c < 4; c++) await put('throw_pillows_01', -W + 0.45, 0.56, c * 5 + 1.4, Math.PI / 2);
  await put('vintage_suitcase', -0.2, 0, 18.9, 0.4, { solid: [0.6, 0.4] });
  await put('brass_candleholders', -0.25, 0.72, 19.55, 0);
  // dining: chairs around the table, a chandelier, the food
  for (const [k, [x, z, ry]] of Object.entries(SPOTS.diningSeats)) { const c = await put('dining_chair_02', x * 1.25, 0, z, ry); c.userData.seat = k; }
  for (const [x, z, ry] of [[-0.78, 29.0, Math.PI / 2], [0.78, 33.6, -Math.PI / 2]]) await put('dining_chair_02', x, 0, z, ry);
  await put('Chandelier_01', 0, 1.82, tz, 0, { scale: 0.45 });
  const table = 0.8;
  const food = [['strawberry_chocolate_cake', 0, tz - 1.1], ['carrot_cake', 0.1, tz + 1.3], ['tea_set_01', -0.15, tz + 0.4], ['wine_bottles_01', 0.25, tz - 0.3], ['brass_goblets', -0.25, tz - 0.4],
    ['food_pomegranate_01', 0.15, tz + 0.1], ['food_lychee_01', -0.1, tz + 0.9], ['food_kiwi_01', 0.3, tz + 0.75], ['bananas', -0.3, tz + 1.4], ['croissant', 0.0, tz - 0.6]];
  for (const [n, x, z] of food) await put(n, x, table, z, Math.random() * 6);
  for (const [n, x, z] of [['croissant', -W + 0.3, dz1 - 2.8], ['food_apple_01', -W + 0.3, dz1 - 2.2], ['wine_bottles_01', -W + 0.3, dz1 - 1.2], ['brass_vase_01', W - 0.3, dz0 + 1.4], ['potted_plant_01', W - 0.3, dz0 + 3.2]]) await put(n, x, 0.9, z, 0);
  // observation car: sofas facing the screen, a coffee table, plants
  await put('Sofa_01', -0.55, 0, oz0 + 3.6, Math.PI, { solid: [1.0, 2.0] }).then(o => (o.rotation.y = Math.PI / 2 + Math.PI));
  await put('sofa_03', 0.85, 0, oz0 + 5.2, -Math.PI / 2, { solid: [0.9, 2.0] });
  await put('coffee_table_round_01', 0.1, 0, oz0 + 3.2, 0, { solid: [0.7, 0.7] });
  await put('mid_century_lounge_chair', -0.9, 0, oz1 - 2.6, Math.PI * 0.8, { solid: [0.8, 0.8] });
  await put('mid_century_lounge_chair', 0.9, 0, oz1 - 2.6, -Math.PI * 0.8, { solid: [0.8, 0.8] });
  await put('potted_plant_02', -1.15, 0, oz0 + 0.5, 0, { solid: [0.5, 0.5] });
  await put('potted_plant_02', 1.15, 0, oz0 + 0.5, 0, { solid: [0.5, 0.5] });
  await put('side_table_01', 0, 0, oz1 - 1.7, 0, { solid: [0.5, 0.5] });

  mergeStatic(statics);
  const occluders = statics.children.filter(c => c.name === 'merged').flatMap(g => g.children);

  const outside = buildLandscape(root);
  root.visible = false;
  return { root, outside, screen, screenMat, obsLight, diningLight, occluders, spots: SPOTS };
}

/**
 * The world outside the windows. Nothing actually moves the train: the landscape scrolls past at `speed`.
 * Phases: 'country' (fields and forest), 'night' (dark, distant district lights), 'tunnel', 'capitol'.
 */
function buildLandscape(root) {
  const g = new THREE.Group(); root.add(g);
  const state = { speed: 0, target: 0, phase: 'country' };
  // ground: a long strip whose textures scroll
  const groundMat = pbr('forest_floor', { size: 6, color: 0x6c7a4a }).clone();
  for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap']) { groundMat[k] = groundMat[k].clone(); }
  const ground = plane(900, 2400, groundMat, { y: -1.3, z: 0 }); g.add(ground);
  const ballastMat = pbr('gravel_road', { size: 2.5, color: 0x6f6a62 }).clone();
  for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap']) { ballastMat[k] = ballastMat[k].clone(); }
  g.add(plane(5, 2400, ballastMat, { y: -1.27, z: 0 }));
  // rails (continuous, so they can stay still)
  for (const x of [-0.72, 0.72]) g.add(box(0.07, 0.12, 2400, flat(0x6d6a66, { metalness: 0.8, roughness: 0.35 }), { x, y: -1.17, z: 0, cast: false }));
  // things that pass: sleepers, catenary poles, trees, shacks; all instanced and wrapped
  const movers = [];
  const addMover = (geo, mat, n, place, { span = 1600, cast = false } = {}) => {
    const im = new THREE.InstancedMesh(geo, mat, n); im.castShadow = cast; im.frustumCulled = false;
    const items = []; for (let i = 0; i < n; i++) { const it = place(i); items.push(it); }
    movers.push({ im, items, span }); g.add(im); return im;
  };
  addMover(new THREE.BoxGeometry(2.4, 0.12, 0.25), flat(0x3b322a), 400, i => ({ x: 0, y: -1.22, z: -800 + i * 4, s: 1, r: 0 }));
  addMover(new THREE.CylinderGeometry(0.1, 0.12, 7, 6).translate(0, 3.5, 0), flat(0x4a443c, { metalness: 0.5 }), 40, i => ({ x: 3.6, y: -1.3, z: -800 + i * 40, s: 1, r: 0 }), { cast: true });
  const trunk = new THREE.CylinderGeometry(0.18, 0.3, 3, 6).translate(0, 1.5, 0), crown = new THREE.ConeGeometry(2.3, 8, 7).translate(0, 6.5, 0);
  let seed = 9; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const treeItems = []; for (let i = 0; i < 900; i++) { const side = rnd() < 0.5 ? -1 : 1; treeItems.push({ x: side * (10 + rnd() ** 1.6 * 260), y: -1.3, z: -800 + rnd() * 1600, s: 0.7 + rnd() * 1.1, r: rnd() * 6 }); }
  const tTrunk = addMover(trunk, flat(0x3a2d22), 900, i => treeItems[i], { cast: false });
  const tCrown = addMover(crown, flat(0x34402e, { roughness: 1 }), 900, i => treeItems[i], { cast: true });
  for (let i = 0; i < 900; i++) tCrown.setColorAt(i, new THREE.Color().setHSL(0.24 + rnd() * 0.06, 0.2 + rnd() * 0.15, 0.14 + rnd() * 0.08));
  // distant hills: big soft cones that drift slowly (they're far away)
  const hillItems = []; for (let i = 0; i < 40; i++) { const side = rnd() < 0.5 ? -1 : 1; hillItems.push({ x: side * (380 + rnd() * 300), y: -10, z: -800 + i * 40, s: 1 + rnd() * 1.5, r: rnd() * 6, slow: 0.08 }); }
  addMover(new THREE.ConeGeometry(120, 70, 14).translate(0, 35, 0), flat(0x4d5644, { roughness: 1 }), 40, i => hillItems[i]);
  // night: distant district lights, little clusters near the horizon
  const lightItems = []; for (let i = 0; i < 300; i++) { const side = rnd() < 0.5 ? -1 : 1, cz = -800 + ((i / 25) | 0) * 140; lightItems.push({ x: side * (150 + rnd() * 120), y: -1 + rnd() * 2, z: cz + rnd() * 30, s: 1, r: 0, slow: 0.4 }); }
  const lights = addMover(new THREE.SphereGeometry(0.6, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffc070 }), 300, i => lightItems[i]);
  lights.visible = false;
  // tunnel: rings and lamps around the train
  const tunnel = new THREE.Group(); tunnel.visible = false; g.add(tunnel);
  const tunnelMat = pbr('brushed_concrete', { size: 3, color: 0x55524d, side: THREE.BackSide });
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 2400, 20, 1, true, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(-Math.PI / 2), tunnelMat); tube.position.y = -1.3; tunnel.add(tube);
  const lampItems = []; for (let i = 0; i < 60; i++) lampItems.push({ x: -3.6, y: 1.6, z: -800 + i * 26.6, s: 1, r: 0 });
  const lamps = addMover(new THREE.BoxGeometry(0.15, 0.15, 1.2), flat(0xffd9a0, { emissive: 0xffc070, emissiveIntensity: 4 }), 60, i => lampItems[i]);
  lamps.visible = false;
  const tunnelLight = new THREE.PointLight(0xffc070, 0, 9, 2); tunnelLight.position.set(-2.5, 1.6, 0); g.add(tunnelLight);

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const write = () => { for (const mv of movers) { mv.items.forEach((it, i) => mv.im.setMatrixAt(i, m4.compose(pv.set(it.x, it.y, it.z), q.setFromAxisAngle(up, it.r), sv.setScalar(it.s)))); mv.im.instanceMatrix.needsUpdate = true; } };
  write();
  let off = 0, flick = 0;
  return {
    group: g, state, tunnel,
    setPhase(p) {
      state.phase = p;
      const night = p === 'night', inTunnel = p === 'tunnel', city = p === 'city';
      lights.visible = night; tunnel.visible = inTunnel; lamps.visible = inTunnel;
      ground.visible = !inTunnel && !city;
      // the city: a causeway over the lake, so only the track furniture keeps passing
      for (const mv of movers) if (mv.im !== lamps && mv.im !== lights) mv.im.visible = mv.items === movers[0].items || mv.items === movers[1].items || (!inTunnel && !city);
      tunnelLight.intensity = inTunnel ? 4 : 0;
      if (state.skyline) state.skyline.visible = city;
    },
    update(dt) {
      state.speed += (state.target - state.speed) * Math.min(1, dt * 0.35);
      const d = state.speed * dt; off += d;
      for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap']) { groundMat[k].offset.y = -off / 6; ballastMat[k].offset.y = -off / 2.5; }
      for (const mv of movers) for (const it of mv.items) { it.z += d * (it.slow ?? 1); if (it.z > 800) it.z -= mv.span; }
      write();
      if (state.phase === 'city' && state.skyline) { state.skyline.position.z += d * 0.22; state.skyline.position.x += d * 0.04; }
      if (state.phase === 'tunnel') { flick += d; tunnelLight.intensity = 2 + 3 * Math.abs(Math.sin(flick / 26.6 * Math.PI)); }
    },
  };
}

/** The train seen from outside, for station shots: a long pearl-white body, gold stripe, a dark window band. */
export function trainExterior() {
  const g = new THREE.Group();
  const body = flat(0xe8e6e1, { metalness: 0.6, roughness: 0.25 });
  const band = flat(0x1a1c22, { metalness: 0.3, roughness: 0.15 });
  const gold = flat(0xc9a35a, { metalness: 1, roughness: 0.3 });
  const lit = flat(0xffe1b0, { emissive: 0xffc985, emissiveIntensity: 1.4 });
  const shape = new THREE.Shape(); const w = 1.75, h = 3.6, r = 0.6;
  shape.moveTo(-w, 0); shape.lineTo(w, 0); shape.lineTo(w, h - r); shape.quadraticCurveTo(w, h, w - r, h); shape.lineTo(-w + r, h); shape.quadraticCurveTo(-w, h, -w, h - r); shape.closePath();
  const cars = [[0, 20], [21.5, 41.5], [43, 63]];
  for (const [z0, z1] of cars) {
    const geo = new THREE.ExtrudeGeometry(shape, { depth: z1 - z0, bevelEnabled: false }); geo.translate(0, 0, z0);
    const c = new THREE.Mesh(geo, body); c.castShadow = c.receiveShadow = true; g.add(c);
    for (const sx of [-1, 1]) {
      g.add(box(0.04, 0.95, z1 - z0 - 0.6, band, { x: sx * (w + 0.01), y: 2.1, z: (z0 + z1) / 2 }));
      for (let z = z0 + 1.6; z < z1 - 1; z += 2.5) g.add(box(0.05, 0.7, 1.3, lit, { x: sx * (w + 0.015), y: 2.1, z, cast: false }));
      g.add(box(0.05, 0.08, z1 - z0, gold, { x: sx * (w + 0.02), y: 1.35, z: (z0 + z1) / 2 }));
    }
    for (const z of [z0 + 3, z1 - 3]) g.add(box(2.6, 0.7, 2.4, flat(0x1d1d1f), { y: 0.0, z }));
  }
  // streamlined nose (front at z=0, pointing -z)
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2), body);
  nose.scale.set(1.75, 3.2, 7.5); nose.position.set(0, 0.25, 0); nose.castShadow = true;
  const cut = new THREE.Group(); cut.add(nose); g.add(cut);
  const windscreen = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, Math.PI * 0.75, Math.PI * 0.5, Math.PI * 0.25, Math.PI * 0.18).rotateX(-Math.PI / 2), band);
  windscreen.scale.set(1.77, 3.22, 7.52); windscreen.position.set(0, 0.25, 0); g.add(windscreen);
  const seal = new THREE.Mesh(new THREE.CircleGeometry(0.45, 32), gold); seal.position.set(0, 1.6, -6.9); seal.rotation.y = Math.PI; g.add(seal);
  return g;
}
