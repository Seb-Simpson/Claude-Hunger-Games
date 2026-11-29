import * as THREE from 'three';
import { prop, box, plane, flat, pbr, seat, hang } from '../engine/assets.js';
import { mergeStatic } from '../engine/merge.js';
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
  myBerth: [-0.6, 17.2], myDoor: [0.5, 19.0], corridor: [1.0, 12],
  diningSeats: { me: [-0.62, 30.4, Math.PI / 2], tam: [0.62, 30.4, -Math.PI / 2], mentor: [-0.62, 32.2, Math.PI / 2], escort: [0.62, 32.2, -Math.PI / 2] },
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
  const shell = (z0, z1, { winH = [1.0, 1.9], panoramic = false } = {}) => {
    const L = z1 - z0, cz = (z0 + z1) / 2, [y0, y1] = winH, wh = y1 - y0;
    statics.add(box(CAR.w, 0.05, L, m.carpet, { y: -0.025, z: cz, cast: false }));
    statics.add(box(CAR.w, 0.08, L, m.ceiling, { y: H + 0.04, z: cz }));
    const step = panoramic ? 3.2 : 2.5, ww = panoramic ? 2.8 : 1.5, pw = step - ww;
    // window openings: centred in the car, whole windows only
    const openings = openingsFor(z0, z1, panoramic);
    for (const sx of [-1, 1]) {
      const wx = sx * (W + 0.05), inner = sx * W;
      statics.add(box(0.1, y0, L, m.wood, { x: wx, y: y0 / 2, z: cz }));
      statics.add(box(0.1, H - y1, L, m.fabric, { x: wx, y: (y1 + H) / 2, z: cz }));
      // solid wall between and around openings (posts)
      let prev = z0;
      for (const [a, b] of [...openings, [z1, z1]]) { if (a - prev > 0.005) statics.add(box(0.1, wh, a - prev, m.wood, { x: wx, y: (y0 + y1) / 2, z: (prev + a) / 2 })); prev = b; }
      for (const [a, b] of openings) {
        const oc = (a + b) / 2;
        // glass in the middle of the wall's thickness
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), m.glass); glass.rotation.y = -sx * Math.PI / 2; glass.position.set(wx, (y0 + y1) / 2, oc); glass.userData.keep = true; glass.renderOrder = 2; root.add(glass);
        // sill, head and side trims on the room side
        statics.add(box(0.14, 0.04, ww + 0.1, m.wood, { x: inner - sx * 0.07, y: y0 + 0.02, z: oc }));
        statics.add(box(0.03, 0.04, ww + 0.06, m.brass, { x: inner - sx * 0.015, y: y1 - 0.02, z: oc }));
        for (const ez of [a, b]) statics.add(box(0.03, wh, 0.04, m.brass, { x: inner - sx * 0.015, y: (y0 + y1) / 2, z: ez }));
        // a pair of drapes tied back at each side, hanging in front of the trims
        for (const [dz, dir] of [[a, 1], [b, -1]]) {
          const dw = panoramic ? 0.3 : 0.24;
          statics.add(box(0.05, wh + 0.04, dw, m.drape, { x: inner - sx * 0.1, y: (y0 + y1) / 2 + 0.06, z: dz + dir * dw / 2 }));
          statics.add(box(0.07, 0.035, dw + 0.02, m.brass, { x: inner - sx * 0.1, y: y0 + wh * 0.38, z: dz + dir * dw / 2 }));
        }
      }
      // pelmet above the windows hides the drape tops; a light strip runs under the ceiling
      statics.add(box(0.12, 0.16, L, m.drape, { x: inner - sx * 0.07, y: y1 + 0.13, z: cz }));
      statics.add(box(0.06, 0.08, L, m.wood, { x: inner - sx * 0.03, y: H - 0.04, z: cz }));
      statics.add(box(0.1, 0.02, L, m.lightStrip, { x: inner - sx * 0.2, y: H - 0.01, z: cz, cast: false }));
      S(wx, cz, 0.12, L, { h: 3 });
    }
    for (let z = z0 + 1; z < z1; z += 2) statics.add(box(CAR.w, 0.03, 0.06, m.brass, { y: H - 0.005, z }));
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
      // little table under the window beyond the berth, out of the way of the door
      statics.add(box(0.5, 0.04, 0.5, m.wood, { x: -1.05, y: 0.7, z: b - 0.55 }));
      statics.add(box(0.06, 0.68, 0.06, m.brass, { x: -1.05, y: 0.34, z: b - 0.55 }));
      S(-1.05, b - 0.55, 0.5, 0.5, { h: 0.8 });
    }
    // corridor lamps
    for (let z = 5; z < z1; z += 10) { const l = new THREE.PointLight(0xffcf90, 2.2, 7, 2); l.position.set(1.0, 2.25, z); root.add(l); lights.sleeper.push(l); }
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
  const diningLight = new THREE.PointLight(0xffd8a8, 4.5, 7, 2); diningLight.position.set(0, 2.1, tz); diningLight.castShadow = quality === 'high'; lights.dining.push(diningLight); diningLight.shadow.mapSize.setScalar(512); diningLight.shadow.bias = -0.002; root.add(diningLight);
  for (const z of [dz0 + 3, dz1 - 3]) { const l = new THREE.PointLight(0xffd6a0, 1.8, 5, 2); l.position.set(0, 2.2, z); root.add(l); lights.dining.push(l); }

  // ── Observation car ──────────────────────────────────────────────────────
  const [oz0, oz1] = CAR.obs;
  const screenMat = new THREE.MeshBasicMaterial({ color: 0x050505 });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.18), screenMat); screen.position.set(0, 1.45, oz0 + 0.095); root.add(screen);
  statics.add(box(2.24, 1.32, 0.06, m.dark, { y: 1.45, z: oz0 + 0.04 }));
  statics.add(box(1.8, 0.5, 0.45, m.wood, { y: 0.25, z: oz0 + 0.3 })); S(0, oz0 + 0.3, 1.8, 0.5, { h: 0.6 });
  for (const z of [oz0 + 6, oz0 + 13]) { const l = new THREE.PointLight(0xffd6a0, 1.4, 5, 2); l.position.set(0, 2.25, z); root.add(l); lights.obs.push(l); }
  const obsLight = new THREE.PointLight(0x9ab6ff, 0, 4, 2); obsLight.position.set(0, 1.4, oz0 + 1.2); root.add(obsLight); lights.obs.push(obsLight); // screen glow

  // ── Props ────────────────────────────────────────────────────────────────
  const put = async (name, x, y, z, ry = 0, { solid, scale = 1, keep } = {}) => {
    const o = await prop(name, { scale }); o.position.set(x, y, z); o.rotation.y = ry; root.add(o);
    if (keep) o.userData.keep = true;
    if (solid) S(x, z, solid[0], solid[1], { h: 1 });
    return o;
  };
  // compartments: pillows, a mirror on the partition wall of yours
  for (let c = 0; c < 4; c++) seat(await put('throw_pillows_01', -W + 0.45, 0.56, c * 5 + 1.4, Math.PI / 2), 0.56);
  seat(await put('vintage_suitcase', -0.3, 0, 15.45, 0.2, { solid: [0.5, 0.35] }), 0);
  seat(await put('brass_candleholders', -1.05, 0.72, 19.45, 0, { scale: 0.5 }), 0.72, { x0: -1.3, x1: -0.8, z0: 19.2, z1: 19.7 });
  // dining: chairs around the table, a chandelier, the food
  for (const [k, [x, z, ry]] of Object.entries(SPOTS.diningSeats)) { const c = await put('dining_chair_02', x * 1.25, 0, z, ry); c.userData.seat = k; }
  for (const [x, z, ry] of [[-0.78, 29.0, Math.PI / 2], [0.78, 33.6, -Math.PI / 2]]) await put('dining_chair_02', x, 0, z, ry);
  hang(await put('Chandelier_01', 0, 2.4, tz, 0, { scale: 0.5 }), H - 0.03);
  const table = 0.8;
  const food = [['strawberry_chocolate_cake', 0, tz - 1.1], ['carrot_cake', 0.1, tz + 1.3], ['tea_set_01', -0.15, tz + 0.4], ['wine_bottles_01', 0.25, tz - 0.3], ['brass_goblets', -0.25, tz - 0.4],
    ['food_pomegranate_01', 0.15, tz + 0.1], ['food_lychee_01', -0.1, tz + 0.9], ['food_kiwi_01', 0.3, tz + 0.75], ['bananas', -0.3, tz + 1.4], ['croissant', 0.0, tz - 0.6]];
  const tableTop = { x0: -0.48, x1: 0.48, z0: tz - 1.68, z1: tz + 1.68 };
  for (const [n, x, z] of food) seat(await put(n, x, table, z, Math.random() * 6), 0.805, tableTop);
  for (const [n, x, z] of [['croissant', -W + 0.3, dz1 - 2.8], ['food_apple_01', -W + 0.3, dz1 - 2.2], ['wine_bottles_01', -W + 0.32, dz1 - 1.2], ['wine_bottles_01', -W + 0.28, dz1 - 1.05], ['brass_vase_01', W - 0.3, dz0 + 1.4], ['potted_plant_02', W - 0.3, dz0 + 3.2]]) {
    const bx = x < 0 ? { x0: -W + 0.05, x1: -W + 0.55 } : { x0: W - 0.55, x1: W - 0.05 };
    seat(await put(n, x, 0.9, z, 0), 0.9, { ...bx, z0: -1e9, z1: 1e9 });
  }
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
  const g = new THREE.Group();
  const body = new THREE.MeshPhysicalMaterial({ color: 0xf1efe9, metalness: 0.35, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 });
  const roofMat = flat(0xb9b6b0, { metalness: 0.6, roughness: 0.4 });
  const band = new THREE.MeshPhysicalMaterial({ color: 0x14171c, metalness: 0.2, roughness: 0.05, clearcoat: 1 });
  const winTex = windowView();
  const win = new THREE.MeshPhysicalMaterial({ map: winTex, emissiveMap: winTex, emissive: 0xffffff, emissiveIntensity: 0.55, color: 0xffffff, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02, metalness: 0.0 });
  const gold = flat(0xd0a75a, { metalness: 1, roughness: 0.28 });
  const dark = flat(0x1b1c1f, { roughness: 0.7, metalness: 0.4 });
  const steel = flat(0x55575b, { metalness: 0.9, roughness: 0.4 });
  const FLOOR = 1.05, w = 1.72, h = 3.75; // body half-width, height from rail
  // body cross-section: slight tumblehome, rounded roof
  const section = (sx = 1, sy = 1, dy = 0) => {
    const sh = new THREE.Shape(), W = w * sx, top = (h - 0.55) * sy + 0.55 + dy, base = 0.55 + dy;
    sh.moveTo(-W * 0.92, base); sh.lineTo(W * 0.92, base);
    sh.quadraticCurveTo(W, base + 0.3, W, base + 1.0); sh.lineTo(W, top - 0.7);
    sh.quadraticCurveTo(W * 0.98, top - 0.05, W * 0.55, top); sh.lineTo(-W * 0.55, top);
    sh.quadraticCurveTo(-W * 0.98, top - 0.05, -W, top - 0.7); sh.lineTo(-W, base + 1.0);
    sh.quadraticCurveTo(-W, base + 0.3, -W * 0.92, base);
    return sh;
  };
  const cars = [[0, 20, false], [21.5, 41.5, false], [43, 63, true]];
  for (const [z0, z1, pano] of cars) {
    const len = z1 - z0;
    const geo = new THREE.ExtrudeGeometry(section(), { depth: len, bevelEnabled: false, curveSegments: 10 }); geo.translate(0, 0, z0);
    const c = new THREE.Mesh(geo, body); c.castShadow = c.receiveShadow = true; g.add(c);
    // roof panel and gear
    g.add(box(w * 1.0, 0.06, len - 0.4, roofMat, { y: h + 0.01, z: (z0 + z1) / 2 }));
    for (let z = z0 + 3; z < z1 - 2; z += 5) g.add(box(0.9, 0.25, 1.4, roofMat, { y: h + 0.15, z }));
    // window band, then the actual windows lined up with the interior
    const [y0, y1] = pano ? [0.55, 2.2] : [1.0, 1.9];
    for (const sx of [-1, 1]) {
      const x = sx * (w + 0.004);
      g.add(box(0.02, (y1 - y0) + 0.3, len - 0.8, band, { x, y: FLOOR + (y0 + y1) / 2, z: (z0 + z1) / 2, cast: false }));
      for (const [a, b] of openingsFor(z0, z1, pano)) {
        const wm = new THREE.Mesh(new THREE.PlaneGeometry(b - a - 0.06, y1 - y0 - 0.06), win); // 0..1 UVs so the painted view fits
        wm.position.set(x + sx * 0.016, FLOOR + (y0 + y1) / 2, (a + b) / 2); wm.rotation.y = sx * Math.PI / 2; g.add(wm);
      }
      g.add(box(0.025, 0.07, len, gold, { x: x + sx * 0.002, y: FLOOR + y0 - 0.28, z: (z0 + z1) / 2, cast: false }));
      g.add(box(0.02, 0.03, len, gold, { x: x + sx * 0.002, y: FLOOR + y1 + 0.3, z: (z0 + z1) / 2, cast: false }));
      // doors at each car end, with panel seams and a gold handle
      for (const dz of [z0 + 0.9, z1 - 0.9]) {
        g.add(box(0.02, 2.1, 0.95, dark, { x: x + sx * 0.002, y: FLOOR + 1.05, z: dz, cast: false }));
        g.add(box(0.03, 1.9, 0.86, body, { x: x + sx * 0.008, y: FLOOR + 1.05, z: dz, cast: false }));
        g.add(box(0.03, 0.5, 0.42, win, { x: x + sx * 0.012, y: FLOOR + 1.55, z: dz, cast: false }));
        g.add(box(0.05, 0.04, 0.2, gold, { x: x + sx * 0.02, y: FLOOR + 1.0, z: dz + 0.25, cast: false }));
      }
      // skirt
      g.add(box(0.04, 0.4, len - 5.5, dark, { x: sx * (w * 0.9), y: 0.55, z: (z0 + z1) / 2 }));
    }
    // bogies: frame plus four wheels each
    for (const bz of [z0 + 3, z1 - 3]) {
      g.add(box(2.3, 0.35, 2.8, dark, { y: 0.45, z: bz }));
      for (const [wx, wz] of [[-0.72, -0.95], [0.72, -0.95], [-0.72, 0.95], [0.72, 0.95]]) {
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 20).rotateZ(Math.PI / 2), steel); wh.position.set(wx, 0.42, bz + wz); g.add(wh);
      }
    }
    // name in gold along the middle car
    if (z0 === 21.5) for (const sx of [-1, 1]) {
      const t = lettering('PANEM  ·  TRIBUTE  EXPRESS');
      const p = new THREE.Mesh(new THREE.PlaneGeometry(8, 0.34), new THREE.MeshStandardMaterial({ map: t, transparent: true, metalness: 1, roughness: 0.3, color: 0xe0b866 }));
      p.position.set(sx * (w + 0.03), FLOOR + 2.55, 31.5); p.rotation.y = sx * Math.PI / 2; g.add(p);
    }
  }
  // bellows between cars
  for (const [a, b] of [[20, 21.5], [41.5, 43]]) g.add(box(2.6, 2.9, b - a, dark, { y: FLOOR + 1.35, z: (a + b) / 2 }));
  // lofted nose: the car section shrinks and drops toward a point 9 m ahead
  const steps = 18, ring = section().getPoints(14), verts = [], idx = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, k = Math.sqrt(1 - t * t * 0.985), z = -t * 9, drop = t * t * 1.6;
    for (const p of ring) verts.push(p.x * k, 0.55 + (p.y - 0.55) * (0.25 + 0.75 * k) - drop * ((p.y - 0.55) / (h - 0.55)) * 0.2 + t * 0.15, z);
  }
  const R = ring.length;
  for (let i = 0; i < steps; i++) for (let j = 0; j < R; j++) { const a = i * R + j, b = i * R + (j + 1) % R, c2 = a + R, d2 = b + R; idx.push(a, c2, b, b, c2, d2); }
  const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); ng.setIndex(idx); ng.computeVertexNormals();
  const nose = new THREE.Mesh(ng, body); nose.castShadow = true; g.add(nose);
  // wraparound windscreen: a dark strip following the nose top
  const ws = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.55, 2.6, 24, 1, true, -Math.PI * 0.42, Math.PI * 0.84).rotateX(Math.PI / 2 - 0.42), band);
  ws.position.set(0, 3.05, -2.4); ws.scale.set(1, 0.55, 1); g.add(ws);
  const lamp = flat(0xffffff, { emissive: 0xfff2d6, emissiveIntensity: 3 });
  for (const sx of [-1, 1]) g.add(box(0.3, 0.1, 0.12, lamp, { x: sx * 0.55, y: 1.1, z: -7.6, cast: false }));
  const seal = new THREE.Mesh(new THREE.CircleGeometry(0.42, 32), gold); seal.position.set(0, 1.7, -7.15); seal.rotation.set(-0.5, Math.PI, 0); g.add(seal);
  for (const sx of [-1, 1]) g.add(box(0.03, 0.07, 9, gold, { x: sx * 1.5, y: FLOOR + 0.72, z: -4.2 })).rotation;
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
