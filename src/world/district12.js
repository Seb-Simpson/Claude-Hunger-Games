import * as THREE from 'three';
import { prop, box, plane, flat, signTexture, pbr, built, builtInstances, seat, hang } from '../engine/assets.js';
import { solidFor, restOn } from '../engine/furniture.js';
import { mergeStatic } from '../engine/merge.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { noise } from './landscape.js';
import { M, ropeLine, banner, sealTexture, scatter } from './builders.js';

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
  stage: { x0: -9, x1: 9, z0: -21.8, z1: -15.5, top: 1.6 },
  lectern: { x: 0, z: -16.4, speakerZ: -17.04 },
  stairs: { x: 0, w: 3.2, z0: -15.5, z1: -12.2 },
  pens: { front: -11, row: 2.9, aisle: 1.4, outer: 14, ages: [18, 17, 16, 15, 14, 13, 12] },
  signin: { girls: [-5, 16], boys: [5, 16] },
  road: { x: 0, w: 8, z0: 33, z1: 132 },
  home: { x: -12, z: 122, w: 7.2, d: 6, h: 2.6, floor: 0.38 },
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
  // ground layers fade into each other at their edges (no hard seams between cobbles, road and packed earth)
  const earth = pbr('brown_mud_dry', { size: 6, color: 0x8a8270 }).clone();
  earth.vertexColors = true;
  const outer = new THREE.Mesh(groundGeometry(600, 600, 0, 0, 5), earth);
  outer.receiveShadow = true; statics.add(outer);
  root.add(feathered(46, L.road.z1 - L.road.z0 + 12, pbr('gravel_road', { size: 4, color: 0x9a9080 }), 0, (L.road.z0 + L.road.z1) / 2 + 2, 0.004, 6));
  root.add(feathered(L.road.w + 3, L.road.z1 - L.road.z0 + 10, mats.dirt, L.road.x, (L.road.z0 + L.road.z1) / 2 - 2, 0.008, 2.2));
  root.add(feathered(sq.x1 - sq.x0 + 4, sq.z1 - sq.z0 + 4, mats.cobble, (sq.x0 + sq.x1) / 2, (sq.z0 + sq.z1) / 2, 0.012, 2.5));

  // ── Justice Building (modelled in tools/blender/d12_buildings.py) ───────
  {
    const J = L.justice;
    const jb = await built('justice_building'); jb.position.set(J.x, 0, J.z); statics.add(jb);
    // the engraved name on the frieze and the clock in the pediment
    const nameplate = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 0.4), new THREE.MeshStandardMaterial({ map: signTexture('JUSTICE BUILDING', { bg: '#d3cab8', fg: '#3a3226', w: 1400, h: 68, size: 52, border: false }), roughness: 0.9 }));
    nameplate.position.set(J.x, 11.02, J.z + 11.37); statics.add(nameplate);
    const clock = new THREE.Mesh(new THREE.CircleGeometry(0.8, 40), new THREE.MeshStandardMaterial({ map: clockTexture(), roughness: 0.6 }));
    clock.position.set(J.x, 12.55, J.z + 11.47); statics.add(clock);
    // the building is solid from outside (a ring of thick walls); inside, only its rooms are walkable
    S(J.x, J.z - J.d / 2 + 0.3, J.w, 0.6, { h: J.h }); S(J.x, J.z + J.d / 2 - 0.3, J.w, 0.6, { h: J.h });
    S(J.x - J.w / 2 + 0.3, J.z, 0.6, J.d, { h: J.h }); S(J.x + J.w / 2 - 0.3, J.z, 0.6, J.d, { h: J.h });
    // the portico is raised to the height of the stage that is built against it; steps at each end
    world.floor(J.x, J.z + J.d / 2 + 1.6, 14.4, 3.2, L.stage.top);
    S(J.x, J.z + J.d / 2 + 1.6, 14.6, 3.2, { h: L.stage.top - 0.3 });
    for (const sx of [-1, 1]) world.floor(J.x + sx * 8.1, J.z + J.d / 2 + 1.6, 3.0, 1.8, L.stage.top, { ry: sx * Math.PI / 2, rise: L.stage.top });
    for (let i = 0; i < 6; i++) S(-6 + i * 2.4, J.z + J.d / 2 + 2.6, 0.95, 0.95, { y: L.stage.top, h: 9 });
    // banners hang between the columns, over the stage backdrop, and between the outer windows
    const seal = sealTexture();
    const iron = flat(0x39332c, { metalness: 0.6 });
    for (const [offset, width, height, y, depth, span] of [
      [4.8, 2, 5.2, 6.4, 2.95, 2.4], [9.7, 0.95, 4.2, 7.4, 0.2, 1.1],
    ]) {
      for (const x of [-offset, offset]) {
        const z = J.z + J.d / 2 + depth, head = y + height / 2;
        const cloth = banner(seal, width, height);
        cloth.position.set(x, y, z); dyn.add(cloth);
        statics.add(box(span + 0.08, 0.065, 0.08, iron, { x, y: head, z }));
        for (const end of [-1, 1]) {
          statics.add(box(0.08, 0.12, 0.42, iron, { x: x + end * span / 2, y: head, z: z - 0.18 }));
        }
      }
    }
  }
  progress(0.2);

  // ── Reaping stage: plank deck, velvet skirt, balustraded stairs, a runner to the lectern ─────
  {
    const s = L.stage, w = s.x1 - s.x0, d = s.z1 - s.z0, cz = (s.z0 + s.z1) / 2;
    const stg = await built('stage'); stg.position.set(0, 0, cz); statics.add(stg);
    const st = L.stairs;
    world.floor(0, cz, w, d, s.top);
    S(0, cz, w, d, { h: s.top });
    world.floor(st.x, (st.z0 + st.z1) / 2, st.w, st.z1 - st.z0, s.top, { ry: Math.PI, rise: s.top });
    for (const sx of [-1, 1]) S(sx * (st.w / 2 + 0.08), (st.z0 + st.z1) / 2, 0.12, st.z1 - st.z0, { h: 2.6 }); // balustrades
    // invisible rails on stage edges so nobody walks off
    const rail = (x, z, ww, dd) => S(x, z, ww, dd, { y: s.top, h: 1.2 });
    rail(s.x0, cz, 0.2, d); rail(s.x1, cz, 0.2, d);
    rail((s.x0 + st.x - st.w / 2) / 2, s.z1, st.x - st.w / 2 - s.x0, 0.2);
    rail((s.x1 + st.x + st.w / 2) / 2, s.z1, s.x1 - st.x - st.w / 2, 0.2);
  }
  // glass reaping balls cradled in brass stands, girls west, boys east
  const balls = {};
  for (const [side, x] of [['girls', -4.6], ['boys', 4.6]]) {
    const g = new THREE.Group(); g.position.set(x, L.stage.top, -18.3); g.userData.keep = true;
    g.add(await built('ball_stand'));
    const BY = 1.44; // the ring at 0.98 m holds the sphere just below its widest point
    const glass = new THREE.Mesh(new THREE.SphereGeometry(0.62, 40, 28), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.04, transmission: 0.92, thickness: 0.05, ior: 1.45, transparent: true, opacity: 0.35 }));
    glass.position.y = BY; g.add(glass);
    const slips = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.07, 0.035), flat(0xf1ead8, { side: THREE.DoubleSide }), 380);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < 380; i++) {
      const r = Math.cbrt(Math.random()) * 0.55, th = Math.random() * Math.PI * 2, y = -Math.random() * 0.55;
      const rr = Math.sqrt(Math.max(0, r * r - y * y));
      q.setFromEuler(e.set(Math.random() * 3, Math.random() * 3, Math.random() * 3));
      m4.compose(new THREE.Vector3(Math.cos(th) * rr, BY + y * 0.9, Math.sin(th) * rr), q, new THREE.Vector3(1, 1, 1)); slips.setMatrixAt(i, m4);
    }
    g.add(slips);
    root.add(g); balls[side] = g;
    S(x, -18.3, 0.9, 0.9, { y: L.stage.top, h: 2.5 });
  }
  // the lectern, with the Capitol seal on its front and a gooseneck microphone bent toward whoever speaks
  {
    const g = new THREE.Group(); g.position.set(L.lectern.x, L.stage.top, L.lectern.z);
    g.add(await built('lectern'));
    const sealPlate = new THREE.Mesh(new THREE.CircleGeometry(0.17, 32), new THREE.MeshStandardMaterial({ map: sealTexture({ w: 256, h: 256, text: '' }), roughness: 0.45, metalness: 0.3 }));
    sealPlate.position.set(0, 0.83, 0.29); g.add(sealPlate);
    const mic = await built('microphone', { shadows: false });
    mic.rotation.set(-0.26, Math.PI, 0);
    mic.position.set(0, 1.145, -0.17);
    mic.scale.y = 0.78; // shortened stand on the sloping desk puts the grille at mouth height
    g.add(mic);
    root.add(g); S(L.lectern.x, L.lectern.z, 1, 0.7, { y: L.stage.top, h: 1.2 });
  }
  // dignitaries' chairs at the back of the stage, in front of the portico columns
  const chairPos = [[-6.5, -21.15], [-2.2, -21.15], [2.2, -21.15], [6.5, -21.15]];
  for (const [x, z] of chairPos) { const c = await prop('GreenChair_01'); c.position.set(x, L.stage.top, z); statics.add(c); S(x, z, 0.7, 0.7, { y: L.stage.top, h: 1 }); }
  progress(0.3);

  // ── Shops around the square: brick, timber shopfronts with goods on display, canvas awnings ──
  const shops = [
    ['BAKERY', -36, -20, Math.PI / 2, 'shop_a'], ['APOTHECARY', -36, -6, Math.PI / 2, 'shop_b'], ['COBBLER', -36, 8, Math.PI / 2, 'shop_d'],
    ['MERCHANT GOODS', 36, -20, -Math.PI / 2, 'shop_c'], ['POST & TELEGRAPH', 36, -6, -Math.PI / 2, 'shop_a'], ['HARDWARE', 36, 8, -Math.PI / 2, 'shop_b'],
    ['SWEET SHOP', -36, 22, Math.PI / 2, 'shop_c'], ['TAILOR', 36, 22, -Math.PI / 2, 'shop_d'],
    ['MINING OFFICE', -18, 38.5, Math.PI, 'shop_c'], ['GRAIN STORE', 18, 38.5, Math.PI, 'shop_a'],
    ['HABERDASHERY', -21, -42, 0, 'shop_b'], ['IRONMONGER', 21, -42, 0, 'shop_d'],
  ];
  for (const v of ['shop_a', 'shop_b', 'shop_c', 'shop_d']) {
    const mine = shops.filter(s => s[4] === v);
    root.add(await builtInstances(v, mine.map(([, x, z, ry]) => ({ x, z, ry }))));
  }
  for (const [name, x, z, ry] of shops) {
    const w = 12, d = 10;
    S(x, z, Math.abs(Math.sin(ry)) > 0.5 ? d : w, Math.abs(Math.sin(ry)) > 0.5 ? w : d, { h: 7 });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 0.62), new THREE.MeshStandardMaterial({ map: signTexture(name, { w: 1024, h: 72, size: 50, bg: '#e4d8bd', fg: '#2a2219', border: false }), roughness: 0.8 }));
    sign.position.set(x + Math.sin(ry) * 5.102, 3.3, z + Math.cos(ry) * 5.102); sign.rotation.y = ry; statics.add(sign);
  }
  // continuous facades fill the gaps so the square reads as enclosed
  // plain brick terraces close the corners, so the square reads as enclosed
  const terr = [[-35, 34, Math.PI / 2, 'a'], [35, 34, -Math.PI / 2, 'b'], [-35, -32, Math.PI / 2, 'b'], [35, -32, -Math.PI / 2, 'a']];
  for (const v of ['a', 'b']) root.add(await builtInstances('terrace_' + v, terr.filter(t => t[3] === v).map(([x, z, ry]) => ({ x, z, ry }))));
  for (const [x, z] of terr) S(x, z, 8, 10, { h: 6 });
  progress(0.4);

  // ── Seam: road and houses (clapboard shacks modelled in tools/blender/seam_house.py) ─────────
  const VARIANT = { a: { w: 6, d: 5, porch: true }, b: { w: 6.6, d: 5.4, porch: true }, c: { w: 5.6, d: 4.8, porch: false }, d: { w: 7, d: 5, porch: true } };
  const houses = [], chimneys = [], placements = { a: [], b: [], c: [], d: [] }, backRow = { a: [], b: [], c: [], d: [] };
  const pipe = (v, x, z, ry) => { const V = VARIANT[v], lx = -V.w / 2 + 0.9, lz = -V.d * 0.18; return new THREE.Vector3(x + lx * Math.cos(ry) + lz * Math.sin(ry), 5.15, z - lx * Math.sin(ry) + lz * Math.cos(ry)); };
  for (let i = 0; i < 9; i++) for (const side of [-1, 1]) {
    const z = 48 + i * 9.5 + (side > 0 ? 3 : 0);
    const homeSlot = side < 0 && Math.abs(z - L.home.z) < 5;
    if (homeSlot) continue;
    const v = 'abdc'[(i * 3 + (side > 0 ? 1 : 0)) % 4], V = VARIANT[v];
    const x = side * (L.road.w / 2 + 3.4 + V.d / 2 + (i % 2) * 0.8), ry = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    placements[v].push({ x, z, ry }); houses.push({ position: new THREE.Vector3(x, 0, z), v });
    if ((i + side) % 3 === 0) chimneys.push(pipe(v, x, z, ry));
    S(x, z, V.d, V.w, { h: 4 });
    if (V.porch) S(x - side * (V.d / 2 + 0.75), z + side * 0.27 * V.w, 1.5, V.w * 0.62, { h: 0.25 }); // porch (low)
  }
  // back-row houses for depth
  for (let i = 0; i < 12; i++) for (const side of [-1, 1]) {
    const v = 'cadb'[(i + (side > 0 ? 2 : 0)) % 4];
    const x = side * (26 + (i % 3) * 2), z = 44 + i * 8, V = VARIANT[v];
    backRow[v].push({ x, z, ry: side < 0 ? Math.PI / 2 : -Math.PI / 2 });
    S(x, z, V.d, V.w, { h: 4 }); // you can reach them across the yards: they're solid like the front row
    if (V.porch) S(x - side * (V.d / 2 + 0.75), z + side * 0.27 * V.w, 1.5, V.w * 0.62, { h: 0.25 });
  }
  for (const v of 'abcd') {
    root.add(await builtInstances('seam_house_' + v, placements[v]));
    root.add(await builtInstances('seam_house_' + v, backRow[v], { shadows: false })); // skyline filler: no shadow pass
  }
  progress(0.5);

  // ── The fence ───────────────────────────────────────────────────────────
  // District 12 is closed in by a high chain-link fence topped with barbed wire, supposedly live day and night. It runs
  // behind the last yards of the Seam: the reason you can't walk off into the hills, and the first thing you'd see
  // if you tried. (Collision follows it exactly.)
  root.add(fence([[-36, 34], [-36, 152], [36, 152], [36, 34]], S));
  // reaping day: the streets out of the square's far corners are barricaded, a Peacekeeper post at each
  // (chapter1 posts the guards at `barricadePosts`)
  // (the walk audit found the openings: past the last shop at each far corner, and a sliver at each near corner)
  for (const sx of [-1, 1]) {
    root.add(barricade(sx * 30.3, -36.9, sx * 30.3, -42.7, S));          // the side street past the last shop
    root.add(barricade(sx * 30.3, -42.7, sx * 14.0, -42.7, S));          // across the street behind the last shop
    root.add(barricade(sx * 14.0, -42.7, sx * 14.0, -40.6, S));          // and up to the Justice Building's back corner
    root.add(barricade(sx * 24, 33.5, sx * 31.2, 33.5, S)); // close the lane between the corner terrace and the grain or mining office
    // the alleys between the shops are barricaded across their mouths; behind the shop fronts a continuous line
    // (inside the buildings) makes sure no gap is missed
    for (const z of [-26.5, -13, 1, 15, 28.5]) root.add(barricade(sx * 29.8, z - 1.3, sx * 29.8, z + 1.3, S));
    S(sx * 31.2, -4.6, 0.4, 76.2, { h: 3, tag: 'the backs of the shops' });
  }
  const barricadePosts = [[-29.2, -39.8], [-24, -41.6], [24, -41.6], [29.2, -39.8]];

  // ── Home (hollow, enterable) ─────────────────────────────────────────────
  const home = await buildHome(root, world);
  progress(0.55);

  let platformCam = null;
  const posts = []; // every rope post in the square becomes an iron stanchion (instanced below)
  // ── Pens ─────────────────────────────────────────────────────────────────
  {
    const P = L.pens, rows = P.ages.length, zEnd = P.front + rows * P.row;
    for (const sx of [-1, 1]) {
      // outer rope
      const outerPts = []; for (let z = P.front; z <= zEnd + 0.01; z += P.row / 2) outerPts.push([sx * P.outer, z]);
      statics.add(ropeLine(mats, outerPts, { posts })); S(sx * P.outer, (P.front + zEnd) / 2, 0.2, zEnd - P.front, { h: 1 });
      for (let i = 0; i <= rows; i++) {
        const z = P.front + i * P.row;
        // row dividers (front of front row is the stage rope)
        const pts = []; for (let x = P.aisle; x <= P.outer + 0.01; x += (P.outer - P.aisle) / 4) pts.push([sx * x, z]);
        statics.add(ropeLine(mats, pts, { posts })); S(sx * (P.aisle + P.outer) / 2, z, P.outer - P.aisle, 0.2, { h: 1 });
        if (i < rows) {
          // aisle-side rope with a gap (gate) at the back of each pen
          const gateZ = z + P.row - 0.75;
          statics.add(ropeLine(mats, [[sx * P.aisle, z], [sx * P.aisle, gateZ - 0.6]], { posts }));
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
    statics.add(ropeLine(mats, [[-L.pens.outer, -12.2], [-L.stairs.w / 2 - 0.3, -12.2]], { posts }));
    statics.add(ropeLine(mats, [[L.stairs.w / 2 + 0.3, -12.2], [L.pens.outer, -12.2]], { posts }));
    for (const sx of [-1, 1]) S(sx * (L.pens.outer + L.stairs.w / 2 + 0.3) / 2, -12.2, L.pens.outer - L.stairs.w / 2 - 0.3, 0.2, { h: 1, tag: 'the rope in front of the stage' });
  }
  progress(0.6);

  // ── Sign-in tables ───────────────────────────────────────────────────────
  for (const [x, z] of Object.values(L.signin)) {
    const t = await prop('WoodenTable_03'); t.position.set(x, 0, z); statics.add(t); S(x, z, 1.5, 0.8, { h: 0.9 });
    const c = await prop('wooden_stool_02'); c.position.set(x, 0, z - 0.75); statics.add(c);
    const ty = new THREE.Box3().setFromObject(t).max.y + 0.0125;
    root.add(box(0.62, 0.025, 0.44, flat(0x2a2620, { roughness: 0.7 }), { x: x - 0.18, y: ty, z: z - 0.05 }));
    const pages = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.4), new THREE.MeshStandardMaterial({ map: ledgerTexture(), roughness: 0.9 }));
    pages.rotation.x = -Math.PI / 2; pages.position.set(x - 0.18, ty + 0.016, z - 0.05); root.add(pages);
    const stand = new THREE.Group();
    stand.position.set(x + 0.40, 0, z + 0.12);
    const wood = flat(0x52402f);
    stand.add(box(0.50, 0.025, 0.15, wood, { y: 0.0125 }));
    stand.add(box(0.48, 0.17, 0.025, wood, { y: 0.11 }));
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.47, 0.16), new THREE.MeshStandardMaterial({ map: signTexture(['REGISTRATION', x < 0 ? 'FEMALE · AGES 12–18' : 'MALE · AGES 12–18'], { w: 700, h: 200, size: 70, bg: '#ede5d3', fg: '#28231c' }), roughness: 0.9 }));
    sign.position.set(0, 0.11, 0.013); stand.add(sign);
    restOn(stand, t); statics.add(stand);
  }
  // queue rails funnel arrivals from the road to the tables
  for (const sx of [-1, 1]) {
    statics.add(ropeLine(mats, [[sx * 3.4, 17.4], [sx * 3.4, 20.6], [sx * 3.4, 23.8], [sx * 3.4, 27]], { posts }));
    statics.add(ropeLine(mats, [[sx * 6.6, 17.4], [sx * 6.6, 20.6], [sx * 6.6, 23.8], [sx * 6.6, 27]], { posts }));
    S(sx * 3.4, 22.2, 0.2, 9.6, { h: 1 }); S(sx * 6.6, 22.2, 0.2, 9.6, { h: 1 });
  }

  root.add(await builtInstances('stanchion', posts));
  // ── Capitol camera platform and screens ──────────────────────────────────
  {
    // a timber scaffold the crew put up overnight, its draped front rail toward the stage
    const g = await built('camera_platform'); g.position.set(17.5, 0, -6); g.rotation.y = -2.17; statics.add(g);
    S(17.5, -6, 4, 3, { h: 1.2, ry: -2.17 }); world.floor(17.5, -6, 4, 3, 1.2, { ry: -2.17 });
    // a Capitol broadcast camera on the platform, a second on the ground by the stage
    // the platform camera is live: it pans, so it stays a separate object (see chapter1, "swivels toward the stage")
    const cam = await built('broadcast_camera'); cam.position.set(16.8, 1.2, -6.3); cam.userData.aim = Math.atan2(0 - 16.8, -18 + 6.3) + Math.PI; cam.rotation.y = cam.userData.aim + 0.7; root.add(cam); platformCam = cam;
    const cam2 = await built('broadcast_camera'); cam2.position.set(-11.5, 0, -13.2); cam2.rotation.y = Math.atan2(11.5, -18 + 13.2) + Math.PI; statics.add(cam2); S(-11.5, -13.2, 1.1, 1.1, { h: 1.8 });
    const lights = await prop('flood_lights'); lights.position.set(18.6, 1.2, -6.5); lights.rotation.y = -2.0; statics.add(lights); solidFor(world, lights);
  }
  const screens = [];
  for (const sx of [-1, 1]) {
    const g = new THREE.Group(); g.position.set(sx * 18.5, 0, -19); g.rotation.y = -sx * 0.55;
    g.add(await built('screen_rig'));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.6), new THREE.MeshBasicMaterial({ map: standbyTexture() }));
    scr.position.set(0, 6.4, 0.24); g.add(scr); screens.push(scr);
    root.add(g); S(sx * 18.5, -19, 7.4, 0.9, { h: 9, ry: -sx * 0.55 });
  }
  progress(0.7);

  // ── Props: lamps, poles, clutter (placed where people would put them) ───
  const lampSpots = [[-25, -12], [-25, 12], [25, -12], [25, 12], [-14, 28], [14, 28]];
  for (const [x, z] of lampSpots) { const l = await prop('street_lamp_01'); l.position.set(x, 0, z); statics.add(l); S(x, z, 0.4, 0.4, { h: 4 }); }
  const poleSpots = []; for (let z = 40; z < 128; z += 14) poleSpots.push([-5.2, z], [5.2, z + 7]);
  root.add(await builtInstances('utility_pole', poleSpots.map(([x, z]) => ({ x, z, ry: Math.PI / 2 }))));
  for (const [x, z] of poleSpots) S(x, z, 0.35, 0.35, { h: 7 });
  // sagging wires from insulator to insulator along each side of the road
  const wireMat = flat(0x1a1a1a);
  for (const sx of [-5.2, 5.2]) {
    const ps = poleSpots.filter(p => p[0] === sx);
    for (let i = 0; i < ps.length - 1; i++) for (const off of [-0.85, -0.4, 0.4, 0.85]) {
      const a = new THREE.Vector3(sx + 0.13, 7.53, ps[i][1] + off), b = new THREE.Vector3(sx + 0.13, 7.53, ps[i + 1][1] + off);
      const m = a.clone().lerp(b, 0.5); m.y -= 0.55;
      statics.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, m, b), 10, 0.01, 4), wireMat));
    }
  }
  const placed = new Map();
  const place = async (name, x, z, ry = 0, solid = 0.5) => {
    if (!placed.has(name)) placed.set(name, await prop(name));
    const o = placed.get(name).clone(); o.position.set(x, 0, z); o.rotation.y = ry; statics.add(o);
    if (solid !== false) solidFor(world, o); // its real footprint, whatever its shape
    return o;
  };
  // by each Seam porch: a bucket or barrel, a bench, a washtub
  const rnd = scatter(1, () => {}, 7);
  for (const h of houses) {
    if (!VARIANT[h.v].porch) continue;
    const side = h.position.x < 0 ? -1 : 1;
    const px = h.position.x - side * (VARIANT[h.v].d / 2 + 0.55), pz = h.position.z + VARIANT[h.v].w / 2 - 0.45;
    await place(h.v === 'b' ? 'Barrel_01' : 'wooden_bucket_01', px, pz, 0);
    if (rnd() < 0.5) await place('painted_wooden_bench', h.position.x - side * 3.4, h.position.z - side * 1.8, side < 0 ? Math.PI / 2 : -Math.PI / 2);
  }
  // the square: crates and barrels outside shops, a bench under each lamp
  for (const [x, z, n] of [[-28.8, -14, 'wooden_crate_01'], [-28.6, -12.6, 'Barrel_01'], [28.8, 5, 'wooden_crate_01'], [28.4, 6.4, 'wooden_crate_01'], [-28.6, 19, 'metal_trash_can'], [28.6, -24, 'Barrel_01']]) await place(n, x, z, rnd() * 6);
  progress(0.8);

  // ── Hills, forest and the mine on the horizon ────────────────────────────
  root.add(horizon(mats));

  // ── Justice Building interior room (for the goodbyes) ────────────────────
  const hall = await buildHall(root, world);

  // bunting across the square: cloth pennants in Capitol red and gold, put up for the broadcast
  {
    const pg = await loadPennant();
    // Tie each span into the upper brickwork, clear of the screen rigs at z = -19.
    const strings = [-6, 8].map(z => {
      for (const x of [-30.94, 30.94]) {
        statics.add(box(0.16, 0.2, 0.16, flat(0x40392e), { x, y: 5.9, z }));
      }
      return [new THREE.Vector3(-30.86, 5.9, z), new THREE.Vector3(30.86, 5.9, z), 1.6];
    });
    const total = strings.length * 48;
    const flags = new THREE.InstancedMesh(pg, new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide }), total);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), along = new THREE.Vector3(1, 0, 0); let k = 0;
    for (const [a, b, sag] of strings) {
      const mid = a.clone().lerp(b, 0.5); mid.y -= sag;
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      statics.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 30, 0.008, 4), flat(0x1a1714)));
      for (let i = 0; i < 48; i++) {
        const t = (i + 0.5) / 48, p = curve.getPoint(t);
        q.setFromUnitVectors(along, curve.getTangent(t));
        flags.setMatrixAt(k, m4.compose(p, q, new THREE.Vector3(0.8, 0.8, 0.8)));
        flags.setColorAt(k++, new THREE.Color(i % 2 ? 0x8e2a22 : 0xc8a25a));
      }
    }
    flags.castShadow = true; flags.computeBoundingSphere(); dyn.add(flags);
  }

  // ── The railway station, behind the east side of the square ─────────────
  const station = await buildStation(mats, root, statics, world);

  mergeStatic(statics);
  // collisions with walls also stop the camera
  world.occluders = statics.children.filter(c => c.name === 'merged').flatMap(g => g.children);
  progress(1);
  // the stage is off limits until you're called: Peacekeepers hold the foot of the stairs and the portico steps at
  // each end of the building (scenes open the gates: d12.stageGates.forEach(g => (g.disabled = true)))
  const stageGates = [S(0, L.stairs.z1 + 0.15, L.stairs.w + 0.6, 0.3, { h: 2, tag: 'the Peacekeepers at the stage steps' }),
    ...[-1, 1].map(sx => S(sx * 9.4, L.justice.z + L.justice.d / 2 + 1.6, 0.4, 3.4, { h: 2, tag: 'the Peacekeepers at the portico steps' }))];
  return { root, balls, screens, home, hall, mats, station, chimneys, platformCam, stageGates, barricadePosts };
}

// Broad coal-dust patches run across material boundaries. Slightly distort the metre UVs
// so the same cracks and stones don't line up in rows under the player's feet.
function groundGeometry(w, d, x, z, spacing = 1.5) {
  const geo = new THREE.PlaneGeometry(w, d, Math.ceil(w / spacing), Math.ceil(d / spacing));
  geo.rotateX(-Math.PI / 2);
  const { position, uv } = geo.attributes, colours = [];
  geo.setAttribute('uv1', uv.clone());
  for (let i = 0; i < position.count; i++) {
    const px = x + position.getX(i), pz = z + position.getZ(i);
    const patch = noise(px / 11, pz / 11), streak = noise(px / 3.6, pz / 8);
    const dust = THREE.MathUtils.smoothstep(patch + 0.4 * streak, -0.45, 0.5);
    colours.push(1 - 0.56 * dust, 1 - 0.53 * dust, 1 - 0.48 * dust);
    uv.setXY(i, px + 1.4 * noise(px / 7, pz / 7), -pz + 1.4 * noise(px / 7 + 23, pz / 7));
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  return geo;
}

/** A ground layer whose edges fade out over `feather` metres, so it blends into whatever is under it. */
function feathered(w, d, mat, x, z, y, feather) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const fx = Math.min(0.45, feather / w) * 256, fz = Math.min(0.45, feather / d) * 256;
  const img = g.createImageData(256, 256);
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
    const ex = Math.min(i, 255 - i) / fx, ez = Math.min(j, 255 - j) / fz;
    let a = Math.min(1, ex, ez); a = Math.max(0, Math.min(1, a + (r() - 0.5) * 0.35 * (a < 1 ? 1 : 0)));
    const k = (j * 256 + i) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = 255 * a * a * (3 - 2 * a); img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const alpha = new THREE.CanvasTexture(c);
  const m = mat.clone(); m.alphaMap = alpha; m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -1 - y * 100;
  // the alpha map spans the whole plane once while the colour maps keep tiling in metres
  m.vertexColors = true;
  const geo = groundGeometry(w, d, x, z);
  alpha.channel = 1; // sample the alpha with the second (whole-plane) UV set
  const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); mesh.receiveShadow = true; mesh.renderOrder = Math.round(y * 1000) - 20;
  return mesh;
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
async function buildStation(mats, root, statics, world) {
  const P = STATION.platform, cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2;
  // ballast and rails running north toward the mountains
  statics.add(plane(5, 400, mats.gravel, { x: STATION.railX, z: 0, y: 0.02 }));
  for (const dx of [-0.72, 0.72]) statics.add(box(0.07, 0.14, 400, flat(0x5a5652, { metalness: 0.7, roughness: 0.4 }), { x: STATION.railX + dx, y: 0.09, z: 0, cast: false }));
  const sleepers = new THREE.InstancedMesh(new THREE.BoxGeometry(2.4, 0.08, 0.22), mats.darkWood, 334);
  for (let i = 0; i < 334; i++) sleepers.setMatrixAt(i, new THREE.Matrix4().makeTranslation(STATION.railX, 0.04, -200 + i * 1.2));
  sleepers.receiveShadow = true; sleepers.computeBoundingSphere(); root.add(sleepers);
  // the platform: worn concrete, a painted edge line, iron canopy bays
  statics.add(box(P.x1 - P.x0, P.top, P.z1 - P.z0, mats.concrete, { x: cx, y: P.top / 2, z: cz }));
  statics.add(box(0.25, 0.01, P.z1 - P.z0, flat(0xc8b15a), { x: P.x1 - 0.2, y: P.top + 0.005, z: cz, cast: false }));
  world.floor(cx, cz, P.x1 - P.x0, P.z1 - P.z0, P.top);
  world.floor(cx - 4, cz, 2.5, 6, P.top, { ry: -Math.PI / 2, rise: P.top });
  const bays = []; for (let z = P.z0 + 6; z < P.z1 - 3; z += 6) { bays.push({ x: cx - 0.6, y: P.top, z, ry: Math.PI }); world.solid(cx - 0.6, z, 0.3, 0.3, { h: 4, y: P.top }); }
  root.add(await builtInstances('station_canopy', bays));
  // station house, its front to the platform
  const sh = await built('station_house'); sh.position.set(P.x0 - 3.5, 0, cz); sh.rotation.y = Math.PI / 2; statics.add(sh);
  world.solid(P.x0 - 3.5, cz, 7, 12, { h: 5 });
  const name = new THREE.Mesh(new THREE.PlaneGeometry(5, 0.7), new THREE.MeshStandardMaterial({ map: signTexture(['DISTRICT 12', 'CAPITOL RAIL · PLATFORM 1'], { w: 1024, h: 150, size: 70 }), roughness: 0.8 }));
  name.position.set(P.x0 + 0.11, 3.55, cz); name.rotation.y = Math.PI / 2; statics.add(name);
  const clk = await prop('wall_clock'); clk.position.set(P.x0 + 0.08, 2.6, cz + 2.2); clk.rotation.y = Math.PI / 2; statics.add(clk);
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

/** The family home at the end of the Seam road (tools/blender/seam_house.py, interior mode). Door faces the road. */
async function buildHome(root, world) {
  const H = L.home, F = H.floor;
  const g = await built('home'); g.position.set(H.x, 0, H.z); g.rotation.y = Math.PI / 2; root.add(g);
  g.userData.keep = true;
  const leaf = g.getObjectByName('door_leaf'); leaf.userData.closedYaw = leaf.rotation.y; // shut; chapter1 opens it a crack (game.door ajar)
  // walls (the door gap on the east wall is z ∈ [0.31, 1.29])
  const W = (x, z, w, d) => world.solid(H.x + x, H.z + z, w, d, { h: 3 });
  W(-3.6, 0, 0.25, 6.2); W(0, -3, 7.4, 0.25); W(0, 3, 7.4, 0.25);
  W(3.6, -1.35, 0.25, 3.3); W(3.6, 2.15, 0.25, 1.72);
  W(-1.0, -1.9, 0.12, 2.2); // partition boarding off the sleeping corner
  world.floor(H.x, H.z, 7.2, 6, F);
  world.floor(H.x + 4.35, H.z + 0.45, 1.5, 3.72, 0.35); // porch
  world.floor(H.x + 5.45, H.z + 0.8, 1.1, 0.7, 0.35, { ry: -Math.PI / 2, rise: 0.35 }); // porch steps
  // the sleeping corner's curtain hangs on a wire across its open side; it's morning, so it's drawn back
  // and bunched against the partition post (deep folds, gathered at the top, flaring at the hem)
  const cg = new THREE.PlaneGeometry(0.5, 2.05, 28, 8), cp = cg.attributes.position;
  for (let i = 0; i < cp.count; i++) { const x = cp.getX(i), y = cp.getY(i), t = (1.025 - y) / 2.05; cp.setX(i, x * (0.55 + 0.6 * t)); cp.setZ(i, Math.sin(x * 38) * (0.05 + 0.035 * t) + Math.sin(x * 9) * 0.015); }
  cg.computeVertexNormals();
  const curtain = new THREE.Mesh(cg, pbr('quatrefoil_jacquard_fabric', { size: 0.7, color: 0x6a5c4c, side: THREE.DoubleSide }));
  curtain.position.set(H.x - 1.22, F + 1.06, H.z - 0.8); curtain.castShadow = true; curtain.userData.prop = 'curtain'; root.add(curtain);
  // Stretch the privacy wire from the inside wall to the partition post.
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 2.49, 10), flat(0x39352e));
  wire.rotation.z = Math.PI / 2;
  wire.position.set(H.x - 2.245, curtain.position.y + 1.025, H.z - 0.8);
  root.add(wire);
  return { group: g, door: leaf, spawn: new THREE.Vector3(H.x - 2.2, F, H.z - 1.4), exit: new THREE.Vector3(H.x + 5.2, 0.3, H.z + 0.8), doorAt: new THREE.Vector3(H.x + 3.6, 0, H.z + 0.8) };
}

/** Rug for the goodbye room: a worn Capitol-made carpet, red field, gold border, a medallion. */
function rugTexture() {
  const c = document.createElement('canvas'); c.width = 840; c.height = 600; const g = c.getContext('2d');
  g.fillStyle = '#5a1c1a'; g.fillRect(0, 0, 840, 600);
  const band = (i, col, w) => { g.strokeStyle = col; g.lineWidth = w; g.strokeRect(i, i, 840 - 2 * i, 600 - 2 * i); };
  band(14, '#2a1410', 26); band(40, '#b48a4a', 10); band(58, '#1f2a3a', 22); band(80, '#b48a4a', 4);
  g.fillStyle = '#b48a4a';
  for (let x = 70; x < 780; x += 34) { g.beginPath(); g.arc(x, 58, 6, 0, 7); g.arc(x, 542, 6, 0, 7); g.fill(); }
  g.save(); g.translate(420, 300);
  for (let r = 0; r < 4; r++) { g.fillStyle = ['#b48a4a', '#2a3a52', '#7a2a24', '#d8c08a'][r]; g.beginPath(); g.ellipse(0, 0, 170 - r * 40, 120 - r * 28, 0, 0, 7); g.fill(); }
  for (let k = 0; k < 8; k++) { g.rotate(Math.PI / 4); g.fillStyle = '#b48a4a'; g.beginPath(); g.moveTo(0, 0); g.lineTo(18, 150); g.lineTo(-18, 150); g.fill(); }
  g.restore();
  // a path worn pale from the door to the chairs
  const wear = g.createLinearGradient(0, 600, 0, 0); wear.addColorStop(0, 'rgba(210,180,150,0.28)'); wear.addColorStop(0.7, 'rgba(210,180,150,0.05)'); wear.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = wear; g.fillRect(320, 0, 200, 600);
  for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,230,200'},${Math.random() * 0.06})`; g.fillRect(Math.random() * 840, Math.random() * 600, 2, 1 + Math.random() * 3); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** The room inside the Justice Building where tributes say goodbye (tools/blender/d12_buildings.py). */
async function buildHall(root, world) {
  const R = L.hall, cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2;
  const g = new THREE.Group();
  const room = await built('goodbye_room'); room.position.set(cx, R.y + 0.015, cz); g.add(room); // just above the building's plinth top
  world.floor(cx, cz, R.x1 - R.x0, R.z1 - R.z0 + 8, R.y);
  // the room's walls and the corridor behind its door
  const W = (x, z, w, d) => world.solid(x, z, w, d, { y: R.y, h: 4 });
  W(R.x0 - 0.1, cz, 0.2, R.z1 - R.z0); W(R.x1 + 0.1, cz, 0.2, R.z1 - R.z0); W(cx, R.z0 - 0.1, R.x1 - R.x0, 0.2);
  W((R.x0 + cx - 0.6) / 2, R.z1 + 0.1, cx - 0.6 - R.x0, 0.2); W((R.x1 + cx + 0.6) / 2, R.z1 + 0.1, R.x1 - cx - 0.6, 0.2);
  W(cx - 1.32, R.z1 + 1.9, 0.12, 3.4); W(cx + 1.32, R.z1 + 1.9, 0.12, 3.4); W(cx, R.z1 + 3.65, 2.6, 0.12);
  const leaf = room.getObjectByName('door_leaf');
  const pile = pbr('velour_velvet', { size: 0.24 });
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 3.3).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: rugTexture(), normalMap: pile.normalMap, normalScale: new THREE.Vector2(0.55, 0.55), roughness: 1 }));
  rug.position.set(cx + 0.2, R.y + 0.024, cz - 0.4); rug.receiveShadow = true; g.add(rug);
  // furniture stands on the floor and is solid; ornaments are rested on whatever they're put on (looked up, not typed)
  const put = async (n, x, z, ry = 0, { y = R.y, scale = 1, onto = false, solid = true } = {}) => {
    const o = await prop(n, { scale }); o.position.set(x, y, z); o.rotation.y = ry; g.add(o);
    if (onto) { o.position.y = R.y + 2.5; restOn(o, g); } else if (y === R.y) { seat(o, R.y); if (solid) solidFor(world, o); }
    return o;
  };
  // visitors' seating: a sofa against the mirror wall, two armchairs either side of the fireplace, an ottoman
  await put('Sofa_01', R.x0 + 0.7, cz + 0.4, Math.PI / 2);
  await put('coffee_table_round_01', cx - 1.6, cz + 0.4);
  await put('tea_set_01', cx - 1.6, cz + 0.4, 0.4, { onto: true });
  await put('ArmChair_01', -2.2, -35.6, 0.6); await put('ArmChair_01', 2.4, -36.3, -0.5);
  await put('Ottoman_01', 0.3, -35.2, 0.2);
  // the fireplace wall: a clock and candlesticks on the marble mantel
  await put('mantel_clock_01', 0, R.z0 + 0.22, 0, { onto: true });
  for (const sx of [-0.85, 0.85]) await put('brass_candleholders', sx, R.z0 + 0.22, 0, { onto: true, scale: 0.8 });
  await put('vintage_grandfather_clock_01', R.x0 + 0.45, R.z0 + 0.35, 0);
  // consoles under the paintings by the door: a marble bust, a vase
  await put('ClassicConsole_01', -3.0, R.z1 - 0.3, Math.PI);
  await put('marble_bust_01', -3.0, R.z1 - 0.3, Math.PI, { onto: true });
  await put('GothicCommode_01', 3.0, R.z1 - 0.32, Math.PI);
  await put('antique_ceramic_vase_01', 3.2, R.z1 - 0.3, 0, { onto: true });
  await put('side_table_01', R.x1 - 0.5, cz - 2.3);
  await put('brass_vase_01', R.x1 - 0.5, cz - 2.3, 0, { onto: true, scale: 0.6 });
  await put('potted_plant_02', R.x1 - 0.5, R.z0 + 0.5); await put('potted_plant_02', R.x1 - 0.55, R.z1 - 0.6, 1.3);
  const mir = await put('ornate_mirror_01', R.x0 + 0.06, cz + 0.4, Math.PI / 2, { y: R.y + 2.25 });
  const ch = await put('Chandelier_02', cx, cz, 0, { y: R.y + R.h, scale: 0.7 }); hang(ch, R.y + R.h - 0.2);
  root.add(g);
  const light = new THREE.PointLight(0xffd8a8, 9, 10, 2); light.position.set(cx, R.y + 3.4, cz); g.add(light);
  const fireGlow = new THREE.PointLight(0xffb070, 2.5, 4, 2); fireGlow.position.set(0, R.y + 2.3, R.z0 + 0.6); g.add(fireGlow);
  const corridor = new THREE.PointLight(0xffc890, 2, 4, 2); corridor.position.set(cx, R.y + 2.4, R.z1 + 2.5); g.add(corridor);
  g.visible = false;
  return { group: g, light, lights: [light, fireGlow, corridor], hinge: leaf, spawn: new THREE.Vector3(0.4, R.y, -33.4), door: new THREE.Vector3(cx, R.y, R.z1 - 0.6) };
}

let pennantGeo;
async function loadPennant() {
  if (pennantGeo) return pennantGeo;
  const o = await built('pennant', { shadows: true }); o.updateMatrixWorld(true);
  const geos = []; o.traverse(m => { if (m.isMesh) geos.push(m.geometry.clone().applyMatrix4(m.matrixWorld)); });
  const { mergeGeometries } = await import('three/examples/jsm/utils/BufferGeometryUtils.js');
  for (const gg of geos) for (const k of Object.keys(gg.attributes)) if (!['position', 'normal'].includes(k)) gg.deleteAttribute(k);
  pennantGeo = mergeGeometries(geos.map(gg => gg.index ? gg.toNonIndexed() : gg));
  return pennantGeo;
}

/** Low hills with forest and the mine headframe: what you see over the rooftops. */
/** A line of Peacekeeper sawhorse barriers (white and red rails on A-frame legs) with a stencilled board. */
let barricadeMats = null;
function barricade(x0, z0, x1, z1, S) {
  const g = new THREE.Group(); g.name = 'barricade';
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 2.3)), ry = Math.atan2(x1 - x0, z1 - z0);
  // the materials are made once for every barricade, and each barricade is merged to one mesh per material
  const { rail, leg, sign } = barricadeMats ??= (() => {
  const c = document.createElement('canvas'); c.width = 512; c.height = 64; const x = c.getContext('2d');
  for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#b3141c' : '#f2efe8'; x.beginPath(); x.moveTo(i * 40 - 20, 64); x.lineTo(i * 40 + 20, 0); x.lineTo(i * 40 + 60, 0); x.lineTo(i * 40 + 20, 64); x.fill(); }
  const rail = new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(c), roughness: 0.7 }); rail.map.colorSpace = THREE.SRGBColorSpace;
  const leg = new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.8 });
  const sc = document.createElement('canvas'); sc.width = 512; sc.height = 160; const sx = sc.getContext('2d');
  sx.fillStyle = '#f4f1ea'; sx.fillRect(0, 0, 512, 160); sx.fillStyle = '#1b1b1b'; sx.font = '700 54px Arial'; sx.textAlign = 'center'; sx.fillText('PEACEKEEPERS', 256, 70); sx.font = '600 38px Arial'; sx.fillText('NO ENTRY · REAPING', 256, 128);
  const sign = new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(sc), roughness: 0.85 }); sign.map.colorSpace = THREE.SRGBColorSpace;
  return { rail, leg, sign };
  })();
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n, b = new THREE.Group(); b.position.set(x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t); b.rotation.y = ry + Math.PI / 2;
    for (const y of [0.95, 0.6]) { const r = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 0.04), rail); r.position.y = y; b.add(r); }
    for (const e of [-0.9, 0.9]) for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.1, 0.06), leg); l.position.set(e, 0.52, s * 0.18); l.rotation.x = -s * 0.32; b.add(l); }
    if (k % 2 === 0) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.28), sign); p.position.set(0, 0.78, 0.03); b.add(p); }
    b.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.add(b);
  }
  S((x0 + x1) / 2, (z0 + z1) / 2, 0.5, L, { ry, h: 1.2, tag: 'the Peacekeepers\' barricade' });
  return mergeByMaterial(g);
}

/** One mesh per material for a group built from many small parts (same look, a fraction of the draws). */
function mergeByMaterial(g) {
  g.updateMatrixWorld(true);
  const byMat = new Map();
  g.traverse(o => { if (!o.isMesh) return; const geo = o.geometry.clone().applyMatrix4(o.matrixWorld); for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k); (byMat.get(o.material) || byMat.set(o.material, []).get(o.material)).push(geo.index ? geo : geo); });
  const out = new THREE.Group(); out.name = g.name;
  for (const [mat, list] of byMat) { const m = new THREE.Mesh(mergeGeometries(list, false), mat); m.castShadow = true; m.receiveShadow = true; out.add(m); }
  return out;
}

/** Chain-link on concrete-footed steel posts every 3 m, three strands of barbed wire on outward arms. */
function fence(points, S) {
  const g = new THREE.Group(); g.name = 'fence';
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.strokeStyle = '#c9ccc8'; x.lineWidth = 5; x.lineCap = 'round';
  for (const [a, b, d, e] of [[0, 0, 64, 64], [64, 64, 128, 0], [0, 128, 64, 64], [64, 64, 128, 128]]) { x.beginPath(); x.moveTo(a, b); x.lineTo(d, e); x.stroke(); }
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace;
  const H = 3.0, mesh = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.4, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.55, color: 0x9a9c98 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x6d706c, metalness: 0.7, roughness: 0.5 }), conc = new THREE.MeshStandardMaterial({ color: 0x8d877c, roughness: 0.95 });
  const posts = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i], [bx, bz] = points[i + 1], L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az);
    const n = Math.ceil(L / 3);
    for (let k = 0; k <= n; k++) posts.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n, ry]);
    const net = new THREE.Mesh(new THREE.PlaneGeometry(L, H - 0.05), mesh);
    net.geometry.attributes.uv.array.forEach((v, j, arr) => { arr[j] = j % 2 ? v * (H / 0.06) : v * (L / 0.06); });
    net.position.set((ax + bx) / 2, H / 2 + 0.05, (az + bz) / 2); net.rotation.y = ry + Math.PI / 2; g.add(net);
    // barbed wire: three strands leaning outward over the top
    const out = [-(bz - az) / L, (bx - ax) / L], sgn = (ax + bx) / 2 * out[0] + (az + bz) / 2 * out[1] > 0 ? 1 : -1;
    for (let w = 0; w < 3; w++) {
      const o = (0.12 + w * 0.13) * sgn, y = H + 0.08 + w * 0.12;
      const curve = new THREE.LineCurve3(new THREE.Vector3(ax + out[0] * o, y, az + out[1] * o), new THREE.Vector3(bx + out[0] * o, y, bz + out[1] * o));
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 1, 0.006, 4), steel));
    }
    S((ax + bx) / 2, (az + bz) / 2, 0.2, L, { ry, h: 3.4, tag: 'the fence' });
  }
  const pg = new THREE.CylinderGeometry(0.045, 0.045, H + 0.45, 8), fg = new THREE.CylinderGeometry(0.16, 0.18, 0.12, 10), ag = new THREE.BoxGeometry(0.04, 0.04, 0.5);
  const P = new THREE.InstancedMesh(pg, steel, posts.length), F = new THREE.InstancedMesh(fg, conc, posts.length), A = new THREE.InstancedMesh(ag, steel, posts.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  posts.forEach(([px, pz, ry], k) => {
    P.setMatrixAt(k, m.makeTranslation(px, (H + 0.45) / 2, pz)); F.setMatrixAt(k, m.makeTranslation(px, 0.06, pz));
    const sgn = px * Math.cos(ry) - pz * Math.sin(ry) > 0 ? 1 : -1; // tilt the arm outward
    q.setFromEuler(new THREE.Euler(0.7 * sgn, ry + Math.PI / 2, 0, 'YXZ')); A.setMatrixAt(k, m.compose(new THREE.Vector3(px, H + 0.25, pz), q, new THREE.Vector3(1, 1, 1)));
  });
  for (const o of [P, F, A]) { o.castShadow = true; o.receiveShadow = true; g.add(o); }
  return g;
}

function horizon(mats) { // eslint-disable-line no-unused-vars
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
  const near = [];
  const trunk = new THREE.CylinderGeometry(0.15, 0.25, 3, 6).translate(0, 1.5, 0);
  const crown = new THREE.ConeGeometry(2.2, 7.5, 7).translate(0, 6, 0);
  const n = 4000, tm = new THREE.InstancedMesh(trunk, flat(0x3a2d22), n), cm = new THREE.InstancedMesh(crown, flat(0xffffff, { roughness: 1 }), n);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  let k = 0, seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  while (k < n) {
    const a = rnd() * Math.PI * 2, r = 135 + rnd() * 250, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (x > -60 && x < 100 && z > -70 && z < 175) continue; // nothing grows inside the district
    if (z < 0 && Math.abs(x) < 60 && r < 200) continue; // keep the town's north view open over the Justice Building
    const t = Math.max(0, (r - 150) / 270);
    const hgt = r < 150 ? 0 : t ** 1.3 * (42 + 22 * Math.sin(a * 3) + 16 * Math.sin(a * 7 + 1) + 9 * Math.sin(a * 13));
    const sc = 0.8 + rnd() * 0.9;
    const ry = rnd() * 6, sy = sc * (0.9 + rnd() * 0.4);
    if (r < 215 && near.length < 1300) { near.push({ x, y: hgt - 0.6, z, ry, s: sc * 1.05 }); continue; } // close enough to read as real pines
    m4.compose(p.set(x, hgt - 1.2, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), s.set(sc, sy, sc));
    tm.setMatrixAt(k, m4); cm.setMatrixAt(k, m4); cm.setColorAt(k, new THREE.Color().setHSL(0.27 + rnd() * 0.05, 0.18 + rnd() * 0.1, 0.13 + rnd() * 0.06)); k++;
  }
  cm.castShadow = true; cm.receiveShadow = tm.receiveShadow = true; g.add(tm, cm);
  builtInstances('pine', near, { shadows: true }).then(pn => g.add(pn));
  // the mine: headframe, winding house and stack (built), slag heaps around it
  const mine = new THREE.Group(); mine.position.set(70, 0, 70);
  built('mine').then(m => mine.add(m));
  // slag heaps round the pithead, outside the district fence (x > 36), not in anyone's yard
  builtInstances('coal_heap', [0, 1, 2, 3, 4].map(i => ({ x: -2 - i * 3.5, z: 8 + i * 8, ry: i * 1.3, s: 0.7 + i * 0.18 }))).then(h => mine.add(h));
  g.add(mine);
  return g;
}
