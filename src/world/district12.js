import * as THREE from 'three';
import { prop, box, plane, flat, signTexture, pbr } from '../engine/assets.js';
import { mergeStatic } from '../engine/merge.js';
import { M, seamHouse, shop, windowUnit, door, gableRoof, ropeLine, banner, sealTexture, scatter } from './builders.js';

/**
 * District 12: the Seam, the road into town, the square, the Justice Building and the reaping stage.
 *
 * Layout logic (see docs/DESIGN.md §2):
 *  - The Seam road runs south→north into the square, so every family walks the same way on reaping day.
 *  - Sign-in tables sit where the road enters the square: nobody reaches the pens without registering.
 *  - Pens are roped by age (18 at the front, 12 at the back), girls west, boys east, a central aisle to the stage stairs.
 *  - Families stand behind the pens and along the sides; Peacekeepers hold the perimeter and the aisle.
 *  - Capitol cameras sit on a platform with a clear view of stage and crowd; big screens relay the feed.
 */
export const L = {
  square: { x0: -30, x1: 30, z0: -42, z1: 33 },
  justice: { x: 0, z: -33, w: 28, d: 16, h: 11 },
  stage: { x0: -9, x1: 9, z0: -23, z1: -15.5, top: 1.6 },
  stairs: { x: 0, w: 3.2, z0: -15.5, z1: -12.2 },
  pens: { front: -11, row: 2.9, aisle: 1.4, outer: 14, ages: [18, 17, 16, 15, 14, 13, 12] },
  signin: { girls: [-5, 16], boys: [5, 16] },
  road: { x: 0, w: 8, z0: 33, z1: 132 },
  home: { x: -12, z: 122, w: 7.2, d: 6, h: 2.6 },
  hall: { x0: -5, x1: 5, z0: -38, z1: -30, y: 0.9, h: 4.2 },
};
export const penZ = age => { const i = L.pens.ages.indexOf(age); return [L.pens.front + i * L.pens.row, L.pens.front + (i + 1) * L.pens.row]; };

export async function buildDistrict12(scene, world, progress = () => {}) {
  const mats = M();
  const root = new THREE.Group(); root.name = 'district12'; scene.add(root);
  const statics = new THREE.Group(); root.add(statics);
  const dyn = new THREE.Group(); root.add(dyn);
  const S = (...a) => world.solid(...a);

  // ── Ground ───────────────────────────────────────────────────────────────
  const sq = L.square;
  statics.add(plane(sq.x1 - sq.x0, sq.z1 - sq.z0, mats.cobble, { x: (sq.x0 + sq.x1) / 2, z: (sq.z0 + sq.z1) / 2, y: 0.005 }));
  statics.add(plane(L.road.w, L.road.z1 - L.road.z0 + 4, mats.dirt, { x: L.road.x, z: (L.road.z0 + L.road.z1) / 2, y: 0.01 }));
  const outer = plane(600, 600, pbr('brown_mud_dry', { size: 6, color: 0x8a8270 }), { y: 0 }); statics.add(outer);
  // packed earth between houses
  statics.add(plane(40, L.road.z1 - L.road.z0, pbr('gravel_road', { size: 4, color: 0x9a9080 }), { x: 0, z: (L.road.z0 + L.road.z1) / 2, y: 0.004 }));

  // ── Justice Building ─────────────────────────────────────────────────────
  {
    const J = L.justice, g = new THREE.Group(); g.position.set(J.x, 0, J.z);
    const shell = box(J.w, J.h, J.d, mats.redBrick, { y: J.h / 2 }); g.add(shell);
    g.add(box(J.w + 0.6, 0.6, J.d + 0.6, mats.plaster, { y: J.h + 0.3 }));
    g.add(box(J.w + 0.2, 0.9, J.d + 0.2, mats.plaster, { y: 0.45 }));
    g.add(box(J.w + 0.2, 0.35, J.d + 0.2, mats.plaster, { y: 5.4 }));
    // pediment over the portico
    const ped = gableRoof(12.5, 3.2, 2.2, mats.plaster, 0.2); ped.position.set(0, J.h - 0.2, J.d / 2 + 1.3); g.add(ped);
    // portico: platform, steps, six columns, entablature
    g.add(box(14, 0.9, 3.2, mats.plaster, { y: 0.45, z: J.d / 2 + 1.6 }));
    for (let i = 0; i < 3; i++) g.add(box(14 + (3 - i) * 0.0, 0.3, 0.5, mats.plaster, { y: 0.15 + i * 0.3, z: J.d / 2 + 3.2 + (2 - i) * 0.5 + 0.25 }));
    const colGeo = new THREE.CylinderGeometry(0.42, 0.5, J.h - 1.6, 20);
    for (let i = 0; i < 6; i++) {
      const c = new THREE.Mesh(colGeo, mats.plaster); c.position.set(-6 + i * 2.4, 0.9 + (J.h - 1.6) / 2, J.d / 2 + 2.6); c.castShadow = c.receiveShadow = true; g.add(c);
      g.add(box(1.2, 0.25, 1.2, mats.plaster, { x: -6 + i * 2.4, y: 1.02, z: J.d / 2 + 2.6 }));
      g.add(box(1.2, 0.3, 1.2, mats.plaster, { x: -6 + i * 2.4, y: J.h - 0.85, z: J.d / 2 + 2.6 }));
    }
    g.add(box(14, 0.9, 3.4, mats.plaster, { y: J.h - 0.3, z: J.d / 2 + 1.7 }));
    // front: tall windows and double doors
    for (const x of [-11, -8.4, 8.4, 11]) for (const y of [3.2, 7.6]) { const w = windowUnit(mats, 1.3, 2.4); w.position.set(x, y, J.d / 2 + 0.01); g.add(w); }
    const dd = door(mats, 2.4, 3.6); dd.position.set(0, 0.9, J.d / 2 + 0.01); g.add(dd);
    // engraved name
    const nameplate = new THREE.Mesh(new THREE.PlaneGeometry(9, 0.8), new THREE.MeshStandardMaterial({ map: signTexture('JUSTICE BUILDING', { bg: '#cfc6b4', fg: '#3a3226', w: 1400, h: 124, size: 84, border: false }), roughness: 0.9 }));
    nameplate.position.set(0, J.h - 0.32, J.d / 2 + 3.42); g.add(nameplate);
    // clock
    const clock = new THREE.Mesh(new THREE.CircleGeometry(1.1, 40), new THREE.MeshStandardMaterial({ map: clockTexture(), roughness: 0.6 }));
    clock.position.set(0, J.h + 1.25, J.d / 2 + 1.32); g.add(clock);
    statics.add(g);
    S(J.x, J.z, J.w, J.d, { h: J.h });
    world.floor(J.x, J.z + J.d / 2 + 1.6, 14, 3.2, 0.9);
    // banners hang between the columns, over the stage backdrop
    const seal = sealTexture();
    for (const x of [-4.8, 4.8]) { const b = banner(seal, 2.0, 5.2); b.position.set(x, 6.1, J.z + J.d / 2 + 2.95); dyn.add(b); }
    for (const x of [-11.7, 11.7]) { const b = banner(seal, 1.6, 4.2); b.position.set(x, 7.6, J.z + J.d / 2 + 0.15); dyn.add(b); }
  }
  progress(0.2);

  // ── Reaping stage ────────────────────────────────────────────────────────
  const stageG = new THREE.Group();
  {
    const s = L.stage, w = s.x1 - s.x0, d = s.z1 - s.z0, cz = (s.z0 + s.z1) / 2;
    stageG.add(box(w, s.top, d, mats.plankDirt, { y: s.top / 2, z: cz }));
    // skirt of red cloth
    const skirt = box(w + 0.02, s.top - 0.1, d + 0.02, flat(0x6e1f19, { roughness: 1 }), { y: (s.top - 0.1) / 2, z: cz }); stageG.add(skirt);
    stageG.add(box(w + 0.2, 0.08, d + 0.2, mats.darkWood, { y: s.top + 0.04, z: cz }));
    // stairs (eight treads)
    const st = L.stairs, n = 8;
    for (let i = 0; i < n; i++) {
      const hgt = s.top * (i + 1) / n, dz = (st.z1 - st.z0) / n;
      stageG.add(box(st.w, hgt, dz, mats.plankDirt, { y: hgt / 2, z: st.z1 - dz * (i + 0.5) }));
    }
    for (const sx of [-1, 1]) {
      const len = Math.hypot(s.top, st.z1 - st.z0);
      const r = box(0.08, 0.08, len, mats.darkWood, { x: sx * (st.w / 2 + 0.05), y: s.top / 2 + 0.9, z: (st.z0 + st.z1) / 2 });
      r.rotation.x = Math.atan2(s.top, st.z1 - st.z0); stageG.add(r);
      for (const k of [0.1, 0.5, 0.9]) stageG.add(box(0.06, 0.9, 0.06, mats.darkWood, { x: sx * (st.w / 2 + 0.05), y: s.top * (1 - k) + 0.45, z: st.z0 + (st.z1 - st.z0) * k }));
    }
    world.floor(0, cz, w, d, s.top);
    S(0, cz, w, d, { h: s.top });
    world.floor(st.x, (st.z0 + st.z1) / 2, st.w, st.z1 - st.z0, s.top, { ry: Math.PI, rise: s.top });
    // invisible rails on stage edges so nobody walks off
    const rail = (x, z, ww, dd) => S(x, z, ww, dd, { y: s.top, h: 1.2 });
    rail(s.x0, cz, 0.2, d); rail(s.x1, cz, 0.2, d); rail(0, s.z0, w, 0.2);
    rail((s.x0 + st.x - st.w / 2) / 2, s.z1, st.x - st.w / 2 - s.x0, 0.2);
    rail((s.x1 + st.x + st.w / 2) / 2, s.z1, s.x1 - st.x - st.w / 2, 0.2);
    statics.add(stageG);
  }
  // glass reaping balls on pedestals, girls west, boys east
  const balls = {};
  for (const [side, x] of [['girls', -4.6], ['boys', 4.6]]) {
    const g = new THREE.Group(); g.position.set(x, L.stage.top, -18.3); g.userData.keep = true;
    g.add(box(0.7, 0.9, 0.7, mats.darkWood, { y: 0.45 }));
    const glass = new THREE.Mesh(new THREE.SphereGeometry(0.62, 40, 28), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.04, transmission: 0.92, thickness: 0.05, ior: 1.45, transparent: true, opacity: 0.35 }));
    glass.position.y = 1.5; g.add(glass);
    const slips = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.07, 0.035), flat(0xf1ead8, { side: THREE.DoubleSide }), 380);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < 380; i++) {
      const r = Math.cbrt(Math.random()) * 0.55, th = Math.random() * Math.PI * 2, y = -Math.random() * 0.55;
      const rr = Math.sqrt(Math.max(0, r * r - y * y));
      q.setFromEuler(e.set(Math.random() * 3, Math.random() * 3, Math.random() * 3));
      m4.compose(new THREE.Vector3(Math.cos(th) * rr, 1.5 + y * 0.9, Math.sin(th) * rr), q, new THREE.Vector3(1, 1, 1)); slips.setMatrixAt(i, m4);
    }
    g.add(slips);
    root.add(g); balls[side] = g;
    S(x, -18.3, 0.8, 0.8, { y: L.stage.top, h: 2.5 });
  }
  // podium + microphone
  {
    const g = new THREE.Group(); g.position.set(0, L.stage.top, -16.4);
    g.add(box(0.9, 1.15, 0.6, mats.darkWood, { y: 0.575 }));
    const sealPlate = new THREE.Mesh(new THREE.CircleGeometry(0.28, 32), new THREE.MeshStandardMaterial({ map: sealTexture({ w: 256, h: 256, text: '' }), roughness: 0.5 }));
    sealPlate.position.set(0, 0.65, 0.305); g.add(sealPlate);
    // the microphone leans back over the lectern toward whoever is speaking (the speaker stands on the -z side)
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5), flat(0x222222, { metalness: 0.8, roughness: 0.3 })); stand.position.set(0, 1.38, -0.1); stand.rotation.x = -0.55; g.add(stand);
    const mic = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.06, 4, 10), flat(0x333333, { metalness: 0.7, roughness: 0.35 })); mic.position.set(0, 1.6, -0.25); mic.rotation.x = -0.9; g.add(mic);
    root.add(g); S(0, -16.4, 1, 0.7, { y: L.stage.top, h: 1.2 });
  }
  // dignitaries' chairs at the back of the stage
  const chairPos = [[-6.5, -21.6], [-2.2, -21.6], [2.2, -21.6], [6.5, -21.6]];
  for (const [x, z] of chairPos) { const c = await prop('GreenChair_01'); c.position.set(x, L.stage.top, z); root.add(c); S(x, z, 0.7, 0.7, { y: L.stage.top, h: 1 }); }
  progress(0.3);

  // ── Shops around the square ──────────────────────────────────────────────
  const shops = [
    ['BAKERY', -36, -20, Math.PI / 2, 'brick'], ['APOTHECARY', -36, -6, Math.PI / 2, 'redBrick'], ['COBBLER', -36, 8, Math.PI / 2, 'brick'],
    ['MERCHANT GOODS', 36, -20, -Math.PI / 2, 'redBrick'], ['POST & TELEGRAPH', 36, -6, -Math.PI / 2, 'brick'], ['HARDWARE', 36, 8, -Math.PI / 2, 'brickDark'],
    ['SWEET SHOP', -36, 22, Math.PI / 2, 'brickDark'], ['TAILOR', 36, 22, -Math.PI / 2, 'brick'],
    ['MINING OFFICE', -18, 38.5, Math.PI, 'brickDark'], ['GRAIN STORE', 18, 38.5, Math.PI, 'redBrick'],
    ['', -21, -42, 0, 'brickDark'], ['', 21, -42, 0, 'brickDark'],
  ];
  const awnings = [0x4d3b2c, 0x3c4a3a, 0x5a4532, 0x4a3a3a, 0x3d4348, 0x55493a];
  shops.forEach(([name, x, z, ry, brick], i) => {
    const w = 12, d = 10;
    const s = shop(mats, name || ' ', { w, d, h: 6 + (i % 3) * 0.8, brick, awning: awnings[i % awnings.length], lit: i % 2 === 0 });
    s.position.set(x, 0, z); s.rotation.y = ry; statics.add(s);
    S(x, z, Math.abs(Math.sin(ry)) > 0.5 ? d : w, Math.abs(Math.sin(ry)) > 0.5 ? w : d, { h: 7 });
  });
  // continuous facades fill the gaps so the square reads as enclosed
  for (const [x, z, w, d] of [[-36, 34, 10, 6], [36, 34, 10, 6], [-36, -32, 10, 10], [36, -32, 10, 10]]) { statics.add(box(w, 5.6, d, mats.brickDark, { x, y: 2.8, z })); S(x, z, w, d, { h: 6 }); }
  progress(0.4);

  // ── Seam: road and houses ────────────────────────────────────────────────
  const houses = [], chimneys = [];
  for (let i = 0; i < 9; i++) for (const side of [-1, 1]) {
    const z = 48 + i * 9.5 + (side > 0 ? 3 : 0);
    const homeSlot = side < 0 && Math.abs(z - L.home.z) < 5;
    if (homeSlot) continue;
    const hw = 6 + ((i * 7 + side) % 3) * 0.6, hd = 5 + ((i + side) % 2) * 0.6;
    const x = side * (L.road.w / 2 + 3.2 + hd / 2 + (i % 2) * 0.8);
    const h = seamHouse(mats, { w: hw, d: hd, variant: i + (side > 0 ? 1 : 0), lit: (i + side) % 3 === 0 });
    h.position.set(x, 0, z); h.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    statics.add(h); houses.push(h); h.updateMatrixWorld(true); if ((i + side) % 3 === 0) chimneys.push(h.localToWorld(h.userData.chimney.clone()));
    S(x, z, hd, hw, { h: 4 });
    S(x - side * (hd / 2 + 0.7), z - hw * 0.12 * side, 1.4, hw * 0.6, { h: 0.25 }); // porch edge (low)
  }
  // back-row houses for depth
  for (let i = 0; i < 12; i++) for (const side of [-1, 1]) {
    const h = seamHouse(mats, { w: 6, d: 5, variant: i, porch: false });
    h.position.set(side * (26 + (i % 3) * 2), 0, 44 + i * 8); h.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2; statics.add(h);
  }
  progress(0.5);

  // ── Home (hollow, enterable) ─────────────────────────────────────────────
  const home = buildHome(mats, statics, world);
  progress(0.55);

  // ── Pens ─────────────────────────────────────────────────────────────────
  {
    const P = L.pens, rows = P.ages.length, zEnd = P.front + rows * P.row;
    for (const sx of [-1, 1]) {
      // outer rope
      const outerPts = []; for (let z = P.front; z <= zEnd + 0.01; z += P.row / 2) outerPts.push([sx * P.outer, z]);
      statics.add(ropeLine(mats, outerPts)); S(sx * P.outer, (P.front + zEnd) / 2, 0.2, zEnd - P.front, { h: 1 });
      for (let i = 0; i <= rows; i++) {
        const z = P.front + i * P.row;
        // row dividers (front of front row is the stage rope)
        const pts = []; for (let x = P.aisle; x <= P.outer + 0.01; x += (P.outer - P.aisle) / 4) pts.push([sx * x, z]);
        statics.add(ropeLine(mats, pts)); S(sx * (P.aisle + P.outer) / 2, z, P.outer - P.aisle, 0.2, { h: 1 });
        if (i < rows) {
          // aisle-side rope with a gap (gate) at the back of each pen
          const gateZ = z + P.row - 0.75;
          statics.add(ropeLine(mats, [[sx * P.aisle, z], [sx * P.aisle, gateZ - 0.6]]));
          S(sx * P.aisle, (z + gateZ - 0.6) / 2, 0.2, gateZ - 0.6 - z, { h: 1 });
        }
      }
      // age placards on the aisle posts
      P.ages.forEach((age, i) => {
        const z = P.front + i * P.row + 0.3;
        const t = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.3), new THREE.MeshStandardMaterial({ map: signTexture(String(age), { w: 256, h: 180, size: 120, bg: '#e9e1cf', fg: '#2b241b' }), roughness: 0.9 }));
        t.position.set(sx * (P.aisle + 0.02), 1.05, z); t.rotation.y = -sx * Math.PI / 2; statics.add(t);
      });
    }
    // rope in front of the stage
    statics.add(ropeLine(mats, [[-L.pens.outer, -12.2], [-L.stairs.w / 2 - 0.3, -12.2]]));
    statics.add(ropeLine(mats, [[L.stairs.w / 2 + 0.3, -12.2], [L.pens.outer, -12.2]]));
  }
  progress(0.6);

  // ── Sign-in tables ───────────────────────────────────────────────────────
  for (const [x, z] of Object.values(L.signin)) {
    const t = await prop('WoodenTable_03'); t.position.set(x, 0, z); root.add(t); S(x, z, 1.5, 0.8, { h: 0.9 });
    const c = await prop('wooden_stool_02'); c.position.set(x, 0, z - 0.75); root.add(c);
    const ty = 0.83;
    root.add(box(0.62, 0.025, 0.44, flat(0x2a2620, { roughness: 0.7 }), { x: x - 0.15, y: ty, z: z - 0.05 }));
    const pages = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.4), new THREE.MeshStandardMaterial({ map: ledgerTexture(), roughness: 0.9 }));
    pages.rotation.x = -Math.PI / 2; pages.position.set(x - 0.15, ty + 0.016, z - 0.05); root.add(pages);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.4), new THREE.MeshStandardMaterial({ map: signTexture(['REGISTRATION', x < 0 ? 'FEMALE · AGES 12–18' : 'MALE · AGES 12–18'], { w: 700, h: 200, size: 70, bg: '#ede5d3', fg: '#28231c' }), roughness: 0.9 }));
    sign.position.set(x, 0.62, z + 0.46); root.add(sign);
  }
  // queue rails funnel arrivals from the road to the tables
  for (const sx of [-1, 1]) {
    statics.add(ropeLine(mats, [[sx * 3.4, 17.4], [sx * 3.4, 27]], { postH: 0.95 }));
    statics.add(ropeLine(mats, [[sx * 6.6, 17.4], [sx * 6.6, 27]], { postH: 0.95 }));
    S(sx * 3.4, 22.2, 0.2, 9.6, { h: 1 }); S(sx * 6.6, 22.2, 0.2, 9.6, { h: 1 });
  }

  // ── Capitol camera platform and screens ──────────────────────────────────
  {
    const g = new THREE.Group(); g.position.set(17.5, 0, -6);
    g.add(box(4, 1.2, 3, mats.plankDirt, { y: 0.6 }));
    for (const [x, z] of [[-1.8, -1.3], [1.8, -1.3], [-1.8, 1.3], [1.8, 1.3]]) g.add(box(0.15, 1.2, 0.15, mats.darkWood, { x, z, y: 0.6 }));
    root.add(g); S(17.5, -6, 4, 3, { h: 1.2 });
    const cam = await prop('vintage_video_camera', { scale: 2.2 }); cam.position.set(16.7, 1.2, -6.2); cam.rotation.y = -2.2; root.add(cam);
    const lights = await prop('flood_lights'); lights.position.set(18.6, 1.2, -6.5); lights.rotation.y = -2.0; root.add(lights);
  }
  const screens = [];
  for (const sx of [-1, 1]) {
    const g = new THREE.Group(); g.position.set(sx * 18.5, 0, -19); g.rotation.y = -sx * 0.55;
    for (const x of [-3.2, 3.2]) g.add(box(0.25, 9, 0.25, mats.rust, { x, y: 4.5 }));
    g.add(box(6.9, 4.2, 0.35, flat(0x0b0b0d, { roughness: 0.5 }), { y: 6.4 }));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.6), new THREE.MeshBasicMaterial({ map: standbyTexture() }));
    scr.position.set(0, 6.4, 0.18); g.add(scr); screens.push(scr);
    root.add(g); S(sx * 18.5, -19, 7, 0.6, { h: 9, ry: -sx * 0.55 });
  }
  progress(0.7);

  // ── Props: lamps, poles, clutter (placed where people would put them) ───
  const lampSpots = [[-25, -12], [-25, 12], [25, -12], [25, 12], [-14, 28], [14, 28]];
  for (const [x, z] of lampSpots) { const l = await prop('street_lamp_01'); l.position.set(x, 0, z); root.add(l); S(x, z, 0.4, 0.4, { h: 4 }); }
  const poleSpots = []; for (let z = 40; z < 128; z += 14) poleSpots.push([-5.2, z], [5.2, z + 7]);
  for (const [x, z] of poleSpots) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 7.5, 8), mats.darkWood); p.position.set(x, 3.75, z); p.castShadow = true; statics.add(p);
    statics.add(box(1.6, 0.1, 0.1, mats.darkWood, { x, y: 7, z })); S(x, z, 0.3, 0.3, { h: 7 });
  }
  // sagging wires between poles
  for (const sx of [-5.2, 5.2]) {
    const ps = poleSpots.filter(p => p[0] === sx);
    for (let i = 0; i < ps.length - 1; i++) for (const off of [-0.7, 0.7]) {
      const a = new THREE.Vector3(sx + off, 7.05, ps[i][1]), b = new THREE.Vector3(sx + off, 7.05, ps[i + 1][1]);
      const m = a.clone().lerp(b, 0.5); m.y -= 0.6;
      statics.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, m, b), 10, 0.012, 4), flat(0x1a1a1a)));
    }
  }
  const clutter = ['Barrel_01', 'wooden_crate_01', 'wooden_bucket_01', 'metal_trash_can', 'wicker_basket_01', 'painted_wooden_bench', 'wooden_stool_01'];
  const placed = new Map();
  const place = async (name, x, z, ry = 0, solid = 0.5) => {
    if (!placed.has(name)) placed.set(name, await prop(name));
    const o = placed.get(name).clone(); o.position.set(x, 0, z); o.rotation.y = ry; root.add(o);
    if (solid) S(x, z, solid, solid, { h: 1 });
    return o;
  };
  // by each Seam porch: a bucket or barrel, a bench, a washtub
  const rnd = scatter(1, () => {}, 7);
  for (const h of houses) {
    const side = h.position.x < 0 ? -1 : 1;
    const px = h.position.x - side * 3.6, pz = h.position.z + (rnd() - 0.5) * 3;
    await place(clutter[(rnd() * 3) | 0], px, pz, rnd() * 6);
    if (rnd() < 0.5) await place('painted_wooden_bench', h.position.x - side * 3.4, h.position.z - side * 1.8, side < 0 ? Math.PI / 2 : -Math.PI / 2, 0);
  }
  // the square: crates and barrels outside shops, a bench under each lamp
  for (const [x, z, n] of [[-28.8, -14, 'wooden_crate_01'], [-28.6, -12.6, 'Barrel_01'], [28.8, 5, 'wooden_crate_01'], [28.4, 6.4, 'wooden_crate_01'], [-28.6, 19, 'metal_trash_can'], [28.6, -24, 'Barrel_01']]) await place(n, x, z, rnd() * 6);
  progress(0.8);

  // ── Hills, forest and the mine on the horizon ────────────────────────────
  root.add(horizon(mats));

  // ── Justice Building interior room (for the goodbyes) ────────────────────
  const hall = await buildHall(mats, root, statics, world);

  // bunting across the square: Capitol red and gold, put up for the broadcast
  for (const z of [-2, 14]) {
    const a = new THREE.Vector3(-26, 7.4, z), b = new THREE.Vector3(26, 7.4, z), mid = a.clone().lerp(b, 0.5); mid.y -= 1.6;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    statics.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 30, 0.01, 4), flat(0x111111)));
    const flags = new THREE.InstancedMesh(new THREE.ConeGeometry(0.22, 0.5, 3).rotateX(Math.PI).translate(0, -0.25, 0), flat(0xffffff, { roughness: 1 }), 40);
    for (let i = 0; i < 40; i++) {
      const p = curve.getPoint((i + 0.5) / 40); flags.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z));
      flags.setColorAt(i, new THREE.Color(i % 2 ? 0x8e2a22 : 0xc8a25a));
    }
    flags.castShadow = true; dyn.add(flags);
  }

  // ── The railway station, behind the east side of the square ─────────────
  const station = buildStation(mats, statics, world);

  mergeStatic(statics);
  // collisions with walls also stop the camera
  world.occluders = statics.children.filter(c => c.name === 'merged').flatMap(g => g.children);
  progress(1);
  return { root, balls, screens, home, hall, mats, station, chimneys };
}

function ledgerTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 352; const g = c.getContext('2d');
  g.fillStyle = '#e9e0cb'; g.fillRect(0, 0, 512, 352); g.fillStyle = '#d8cdb4'; g.fillRect(254, 0, 4, 352);
  g.strokeStyle = '#a99c84'; g.lineWidth = 1;
  for (let y = 30; y < 340; y += 18) { g.beginPath(); g.moveTo(14, y); g.lineTo(240, y); g.moveTo(272, y); g.lineTo(498, y); g.stroke(); }
  g.fillStyle = '#2c2620'; g.font = 'italic 13px Georgia';
  for (let y = 26; y < 330; y += 18) for (const x0 of [18, 276]) { if (Math.random() < 0.85) { g.fillText(['M. Harrow', 'J. Vell', 'R. Tamsin', 'P. Cole', 'E. Darrow', 'S. Pike', 'A. Lund', 'K. Moss'][(Math.random() * 8) | 0] + '   ' + (12 + ((Math.random() * 7) | 0)), x0, y); g.fillStyle = '#7a1d14'; g.beginPath(); g.arc(x0 + 210, y - 4, 3, 0, 7); g.fill(); g.fillStyle = '#2c2620'; } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** What the big screens show before the broadcast starts. */
export function standbyTexture() {
  const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d');
  const grd = g.createRadialGradient(320, 180, 20, 320, 180, 380); grd.addColorStop(0, '#5a1414'); grd.addColorStop(1, '#170606');
  g.fillStyle = grd; g.fillRect(0, 0, 640, 360);
  g.strokeStyle = '#e2c27a'; g.lineWidth = 6; g.beginPath(); g.arc(320, 150, 78, 0, 7); g.stroke();
  g.fillStyle = '#e2c27a'; g.font = '700 64px "Cormorant Garamond", Georgia'; g.textAlign = 'center'; g.fillText('P', 320, 172);
  g.font = '600 26px "Barlow Condensed", Arial'; g.fillText('THE REAPING · DISTRICT 12', 320, 280);
  g.font = '500 18px "Barlow Condensed", Arial'; g.fillStyle = '#d8c79f'; g.fillText('BROADCAST BEGINS AT 2:00', 320, 312);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export const STATION = { railX: 60, platform: { x0: 51.5, x1: 58.1, z0: -30, z1: 40, top: 0.9 } };
function buildStation(mats, statics, world) {
  const P = STATION.platform, cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2;
  // ballast and rails running north toward the mountains
  statics.add(plane(5, 400, mats.gravel, { x: STATION.railX, z: 0, y: 0.02 }));
  for (const dx of [-0.72, 0.72]) statics.add(box(0.07, 0.14, 400, flat(0x5a5652, { metalness: 0.7, roughness: 0.4 }), { x: STATION.railX + dx, y: 0.09, z: 0, cast: false }));
  for (let z = -200; z < 200; z += 1.2) statics.add(box(2.4, 0.08, 0.22, mats.darkWood, { x: STATION.railX, y: 0.04, z, cast: false }));
  // the platform: worn concrete, a painted edge line, a tin canopy on cast-iron posts
  statics.add(box(P.x1 - P.x0, P.top, P.z1 - P.z0, mats.concrete, { x: cx, y: P.top / 2, z: cz }));
  statics.add(box(0.25, 0.01, P.z1 - P.z0, flat(0xc8b15a), { x: P.x1 - 0.2, y: P.top + 0.005, z: cz, cast: false }));
  world.floor(cx, cz, P.x1 - P.x0, P.z1 - P.z0, P.top);
  world.floor(cx - 4, cz, 2.5, 6, P.top, { ry: -Math.PI / 2, rise: P.top });
  for (let z = P.z0 + 4; z < P.z1; z += 6) statics.add(box(0.16, 3.6, 0.16, mats.rust, { x: cx - 1.4, y: P.top + 1.8, z }));
  const awn = box(4.4, 0.06, P.z1 - P.z0 - 6, mats.tin, { x: cx - 0.2, y: P.top + 3.65, z: cz }); awn.rotation.z = -0.08; statics.add(awn);
  // station house
  statics.add(box(7, 4.2, 12, mats.brickDark, { x: P.x0 - 3.5, y: 2.1, z: cz })); world.solid(P.x0 - 3.5, cz, 7, 12, { h: 5 });
  const roof = gableRoof(12, 7, 1.6, mats.tin, 0.4); roof.rotation.y = Math.PI / 2; roof.position.set(P.x0 - 3.5, 4.2, cz); statics.add(roof);
  const name = new THREE.Mesh(new THREE.PlaneGeometry(5, 0.7), new THREE.MeshStandardMaterial({ map: signTexture(['DISTRICT 12', 'CAPITOL RAIL · PLATFORM 1'], { w: 1024, h: 150, size: 70 }), roughness: 0.8 }));
  name.position.set(P.x0 + 0.02, 3.2, cz); name.rotation.y = Math.PI / 2; statics.add(name);
  for (const z of [cz - 3, cz + 3]) { const w = windowUnit(mats, 1.1, 1.4, { lit: true }); w.position.set(P.x0 + 0.01, 1.9, z); w.rotation.y = Math.PI / 2; statics.add(w); }
  return { platform: P, railX: STATION.railX };
}

function clockTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#ece4d0'; g.beginPath(); g.arc(256, 256, 250, 0, 7); g.fill();
  g.strokeStyle = '#2b241b'; g.lineWidth = 14; g.stroke();
  g.fillStyle = '#2b241b'; g.font = '600 54px "Cormorant Garamond", Georgia'; g.textAlign = 'center'; g.textBaseline = 'middle';
  ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((n, i) => { const a = i / 12 * Math.PI * 2 - Math.PI / 2; g.fillText(n, 256 + Math.cos(a) * 190, 256 + Math.sin(a) * 190); });
  const hand = (a, l, w) => { g.lineWidth = w; g.beginPath(); g.moveTo(256, 256); g.lineTo(256 + Math.cos(a) * l, 256 + Math.sin(a) * l); g.stroke(); };
  hand((2 / 12) * Math.PI * 2 - Math.PI / 2 - 0.05, 120, 14); hand(-Math.PI / 2 - 0.3, 175, 8);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** The family home at the end of the Seam road. Hollow so the morning scene happens inside. */
function buildHome(mats, statics, world) {
  const H = L.home, g = new THREE.Group(); g.position.set(H.x, 0, H.z);
  const x0 = -H.w / 2, x1 = H.w / 2, z0 = -H.d / 2, z1 = H.d / 2, h = H.h, t = 0.16;
  g.add(box(H.w + 0.4, 0.3, H.d + 0.4, mats.concrete, { y: 0.15 }));
  g.add(box(H.w - 0.1, 0.02, H.d - 0.1, mats.floorWood, { y: 0.31 }));
  const inner = pbr('old_planks_02', { size: 2.4, color: 0xd6c8b4 });
  const wall = (cx, cz, w, d, hh = h, y = 0.3) => { g.add(box(w, hh, d, inner, { x: cx, y: y + hh / 2, z: cz })); world.solid(H.x + cx, H.z + cz, w, d, { h: 3 }); };
  wall(x0, 0, t, H.d); wall(0, z0, H.w, t); wall(0, z1, H.w, t);
  // east (front) wall, door gap 1.1m centred at z = +0.8
  const dz0 = 0.25, dz1 = 1.35;
  wall(x1, (z0 + dz0) / 2, t, dz0 - z0); wall(x1, (dz1 + z1) / 2, t, z1 - dz1);
  g.add(box(t, h - 2.1, dz1 - dz0, mats.planks, { x: x1, y: 0.3 + 2.1 + (h - 2.1) / 2, z: (dz0 + dz1) / 2 }));
  const dr = door(mats, 1.0, 2.05, mats.plankDirt); dr.position.set(x1 + 0.12, 0.3, (dz0 + dz1) / 2 - 0.55); dr.rotation.y = Math.PI / 2 - 1.2; dr.children[0].position.x = 0.5; dr.userData.keep = true; g.add(dr);
  // partition for the sleeping corner, with a curtain doorway
  g.add(box(t, h, 2.2, mats.planks, { x: -1.0, y: 0.3 + h / 2, z: z0 + 1.1 })); world.solid(H.x - 1.0, H.z + z0 + 1.1, t, 2.2, { h: 3 });
  // a faded curtain on a wire across the sleeping corner, with real folds
  const cg = new THREE.PlaneGeometry(1.25, 2.05, 24, 6), cp = cg.attributes.position;
  for (let i = 0; i < cp.count; i++) { const x = cp.getX(i), y = cp.getY(i); cp.setZ(i, Math.sin(x * 16) * 0.035 * (0.6 + (1 - y) * 0.25) + Math.sin(x * 5.3) * 0.02); }
  cg.computeVertexNormals();
  const curtain = new THREE.Mesh(cg, pbr('quatrefoil_jacquard_fabric', { size: 0.7, color: 0x7d6d58, side: THREE.DoubleSide })); curtain.position.set(-1.0, 1.36, z0 + 2.9); curtain.rotation.y = Math.PI / 2; curtain.castShadow = true; g.add(curtain);
  g.add(box(0.02, 0.02, 1.4, flat(0x2a2a2a, { metalness: 0.6 }), { x: -1.0, y: 2.42, z: z0 + 2.9 }));
  // ceiling and roof
  g.add(box(H.w, 0.06, H.d, mats.plankDirt, { y: 0.3 + h }));
  const roof = gableRoof(H.w, H.d, 1.2, mats.tin, 0.45); roof.position.y = 0.3 + h; g.add(roof);
  g.add(box(0.55, 1.9, 0.55, mats.brickDark, { x: x0 + 0.5, y: 0.3 + h + 0.6, z: z1 - 0.9 }));
  // windows: daylight from inside is a soft glowing pane
  const day = flat(0xdfe6ea, { emissive: 0xcfd9de, emissiveIntensity: 1.2 });
  const win = (x, z, ry) => { const w = windowUnit(mats, 0.8, 0.9); w.position.set(x, 1.65, z); w.rotation.y = ry; w.children[0].material = day; g.add(w); const w2 = windowUnit(mats, 0.8, 0.9); w2.position.set(x + Math.sin(ry) * 0.17, 1.65, z + Math.cos(ry) * 0.17); w2.rotation.y = ry + Math.PI; g.add(w2); };
  win(x1 + 0.09, -1.6, Math.PI / 2); win(1.6, z0 - 0.09, Math.PI); win(x0 - 0.09, 1.2, -Math.PI / 2);
  // porch
  g.add(box(1.6, 0.22, 2.6, mats.plankDirt, { x: x1 + 0.9, y: 0.21, z: 0.8 }));
  world.floor(H.x, H.z, H.w, H.d, 0.31);
  world.floor(H.x + x1 + 0.9, H.z + 0.8, 1.6, 2.6, 0.32);
  statics.add(g);
  return { group: g, door: dr, spawn: new THREE.Vector3(H.x - 2.2, 0.31, H.z - 1.4), exit: new THREE.Vector3(H.x + x1 + 1.2, 0.3, H.z + 0.8) };
}

/** A room inside the Justice Building: velvet chairs, a mirror, a tall window. Shares the building's footprint. */
async function buildHall(mats, root, statics, world) {
  const R = L.hall, g = new THREE.Group();
  const cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2, w = R.x1 - R.x0, d = R.z1 - R.z0;
  world.floor(cx, cz, w, d + 6, R.y);
  g.add(box(w, 0.05, d, mats.floorWood, { x: cx, y: R.y, z: cz }));
  const wallMat = flat(0x5c3f35, { roughness: 0.92 });
  for (const [x, z, ww, dd] of [[R.x0, cz, 0.2, d], [R.x1, cz, 0.2, d], [cx, R.z0, w, 0.2], [cx, R.z1, w, 0.2]]) g.add(box(ww, R.h, dd, wallMat, { x, y: R.y + R.h / 2, z }));
  g.add(box(w, 0.1, d, mats.plaster, { x: cx, y: R.y + R.h, z: cz }));
  // wainscot
  for (const [x, z, ww, dd] of [[R.x0 + 0.12, cz, 0.04, d], [R.x1 - 0.12, cz, 0.04, d], [cx, R.z0 + 0.12, w, 0.04]]) g.add(box(ww, 1.1, dd, mats.darkWood, { x, y: R.y + 0.55, z }));
  const winMat = flat(0xdfe6ea, { emissive: 0xd8dfe3, emissiveIntensity: 1.4 });
  const wnd = windowUnit(mats, 1.3, 2.4); wnd.position.set(R.x1 - 0.11, R.y + 2.1, cz); wnd.rotation.y = -Math.PI / 2; wnd.children[0].material = winMat; g.add(wnd);
  const drape = flat(0x6b1a1a, { roughness: 1, side: THREE.DoubleSide });
  for (const dz of [-1.1, 1.1]) g.add(box(0.06, 3.4, 0.6, drape, { x: R.x1 - 0.2, y: R.y + 2.0, z: cz + dz }));
  // the door: frame fixed in the wall, leaf on a hinge so it can actually open
  const dr = door(mats, 1.2, 2.5); dr.position.set(cx, R.y, R.z1 - 0.11); dr.rotation.y = Math.PI; g.add(dr);
  const hinge = new THREE.Group(); hinge.position.set(cx + 0.6, R.y, R.z1 - 0.13); g.add(hinge);
  for (const part of [dr.children[0], dr.children[4]]) { const wp = part.position.clone(); dr.remove(part); part.position.set(-0.6 + (wp.x * -1 + 0), wp.y, -wp.z); hinge.add(part); }
  // a worn rug, a sofa and table for visitors, a chandelier, a plant: the room the Capitol keeps for goodbyes
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 3.0).rotateX(-Math.PI / 2), pbr('quatrefoil_jacquard_fabric', { size: 1.2, color: 0x7a2a26 })); rug.position.set(cx, R.y + 0.03, cz + 0.3); rug.receiveShadow = true; g.add(rug);
  for (const [n, x, z, ry, sc] of [['Sofa_01', R.x0 + 0.7, cz + 0.4, Math.PI / 2, 1], ['coffee_table_round_01', cx - 1.6, cz + 0.4, 0, 1], ['potted_plant_02', R.x1 - 0.5, R.z0 + 0.5, 0, 1], ['side_table_01', R.x1 - 0.5, cz - 2.3, 0, 1]]) {
    const o = await prop(n, { scale: sc }); o.position.set(x, R.y, z); o.rotation.y = ry; g.add(o);
  }
  const vase = await prop('brass_vase_01', { scale: 0.6 }); vase.position.set(R.x1 - 0.5, R.y + 0.62, cz - 2.3); g.add(vase);
  const ch = await prop('Chandelier_02', { scale: 0.6 }); ch.position.set(cx, R.y + R.h - 0.05, cz); g.add(ch);
  root.add(g);
  const chairs = [];
  for (const [x, z, ry] of [[-2.2, -35.6, 0.6], [2.4, -36.3, -0.5]]) { const c = await prop('ArmChair_01'); c.position.set(x, R.y, z); c.rotation.y = ry; g.add(c); chairs.push(c); }
  const mir = await prop('ornate_mirror_01'); mir.position.set(R.x0 + 0.16, R.y + 1.6, cz); mir.rotation.y = Math.PI / 2; g.add(mir);
  const light = new THREE.PointLight(0xffd8a8, 6, 9, 2); light.position.set(cx, R.y + 3.6, cz); g.add(light);
  g.visible = false;
  return { group: g, light, hinge, spawn: new THREE.Vector3(0.4, R.y, -33.4), door: new THREE.Vector3(cx, R.y, R.z1 - 0.6) };
}

/** Low hills with forest and the mine headframe: what you see over the rooftops. */
function horizon(mats) {
  const g = new THREE.Group();
  const geo = new THREE.RingGeometry(150, 420, 256, 48); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x);
    const hgt = Math.max(0, (r - 150) / 270) ** 1.3 * (42 + 22 * Math.sin(a * 3) + 16 * Math.sin(a * 7 + 1) + 9 * Math.sin(a * 13));
    pos.setY(i, hgt);
  }
  geo.computeVertexNormals();
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 8, pos.getZ(i) / 8);
  const hills = new THREE.Mesh(geo, pbr('forest_floor', { size: 8, color: 0x4f5643 })); hills.receiveShadow = true; g.add(hills);
  // forest: instanced conifers on the hills and in a belt beyond the Seam
  const trunk = new THREE.CylinderGeometry(0.15, 0.25, 3, 6).translate(0, 1.5, 0);
  const crown = new THREE.ConeGeometry(2.2, 7.5, 7).translate(0, 6, 0);
  const n = 6000, tm = new THREE.InstancedMesh(trunk, flat(0x3a2d22), n), cm = new THREE.InstancedMesh(crown, flat(0x2f3a2a, { roughness: 1 }), n);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  let k = 0, seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  while (k < n) {
    const a = rnd() * Math.PI * 2, r = 135 + rnd() * 250, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (x > -60 && x < 100 && z > -70 && z < 175) continue; // nothing grows inside the district
    if (z < 0 && Math.abs(x) < 60 && r < 200) continue; // keep the town's north view open over the Justice Building
    const t = Math.max(0, (r - 150) / 270);
    const hgt = r < 150 ? 0 : t ** 1.3 * (42 + 22 * Math.sin(a * 3) + 16 * Math.sin(a * 7 + 1) + 9 * Math.sin(a * 13));
    const sc = 0.8 + rnd() * 0.9;
    m4.compose(p.set(x, hgt - 1.2, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6), s.set(sc, sc * (0.9 + rnd() * 0.4), sc));
    tm.setMatrixAt(k, m4); cm.setMatrixAt(k, m4); cm.setColorAt(k, new THREE.Color().setHSL(0.27 + rnd() * 0.05, 0.18 + rnd() * 0.1, 0.13 + rnd() * 0.06)); k++;
  }
  cm.castShadow = true; g.add(tm, cm);
  // mine headframe: steel lattice with wheel, east of the Seam
  const mine = new THREE.Group(); mine.position.set(70, 0, 70);
  const steel = flat(0x2c2a27, { metalness: 0.6, roughness: 0.6 });
  for (const [x, z] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) { const leg = box(0.4, 26, 0.4, steel, { x: x * 0.6, y: 13, z: z * 0.6 }); leg.rotation.set(z * 0.02, 0, -x * 0.02); mine.add(leg); }
  for (let y = 3; y < 26; y += 3.5) { mine.add(box(4, 0.2, 0.2, steel, { y, z: -1.8 })); mine.add(box(4, 0.2, 0.2, steel, { y, z: 1.8 })); mine.add(box(0.2, 0.2, 4, steel, { y, x: -1.8 })); mine.add(box(0.2, 0.2, 4, steel, { y, x: 1.8 })); }
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.18, 8, 40), steel); wheel.position.set(0, 27, 0); mine.add(wheel);
  mine.add(box(9, 6, 7, mats.brickDark, { x: 9, y: 3, z: 2 }));
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.3, 22, 16), mats.brickDark); stack.position.set(13, 11, -4); stack.castShadow = true; mine.add(stack);
  for (let i = 0; i < 5; i++) { const heap = new THREE.Mesh(new THREE.ConeGeometry(6 + i * 2, 4 + i, 12), flat(0x1b1a19, { roughness: 1 })); heap.position.set(-10 - i * 9, 2, 10 + i * 6); mine.add(heap); }
  g.add(mine);
  return g;
}
