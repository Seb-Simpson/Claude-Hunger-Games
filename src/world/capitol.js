import * as THREE from 'three';
import { box, plane, flat, pbr, signTexture, built } from '../engine/assets.js';
import { mergeStatic } from '../engine/merge.js';
import { banner, sealTexture } from './builders.js';

/**
 * The Capitol: a city of towers built into a mountain bowl, seen first across a lake.
 * Built as one merged group so it can be placed far ahead of the train and slid toward it.
 */
/** Facade textures painted on a canvas: each tile is 12 m square, so they repeat at a believable scale. */
const facadeCache = new Map();
function facadeTex(style, base, glass, trim) {
  const key = [style, base, glass, trim].join();
  if (facadeCache.has(key)) return facadeCache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  const lit = () => (Math.random() < 0.15 ? '#f6e6c0' : glass);
  if (style === 'ribbon') for (let y = 8; y < 256; y += 32) { g.fillStyle = glass; g.fillRect(0, y, 256, 16); g.fillStyle = trim; g.fillRect(0, y + 16, 256, 2); }
  if (style === 'grid') for (let y = 6; y < 256; y += 32) for (let x = 6; x < 256; x += 21) { g.fillStyle = lit(); g.fillRect(x, y, 13, 20); }
  if (style === 'curtain') { g.fillStyle = glass; g.fillRect(0, 0, 256, 256); g.fillStyle = trim; for (let x = 0; x < 256; x += 32) g.fillRect(x, 0, 3, 256); for (let y = 0; y < 256; y += 32) g.fillRect(0, y, 256, 2); }
  if (style === 'fins') { for (let x = 0; x < 256; x += 16) { g.fillStyle = glass; g.fillRect(x + 4, 0, 8, 256); } g.fillStyle = trim; for (let y = 0; y < 256; y += 64) g.fillRect(0, y, 256, 4); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  facadeCache.set(key, t); return t;
}
function towerMat(style, base, glass, trim, { metal = 0.35, rough = 0.35 } = {}) {
  return new THREE.MeshStandardMaterial({ map: facadeTex(style, base, glass, trim), metalness: metal, roughness: rough, envMapIntensity: 1.3 });
}
/** Scale a geometry's UVs so a 12 m texture tile repeats correctly around and up a cylinder. */
function cylUV(geo, r, h) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (2 * Math.PI * r) / 12, uv.getY(i) * h / 12); return geo; }
function boxUV12(geo) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 12, uv.getY(i) / 12); return geo; }

/**
 * The Capitol: towers built into a mountain bowl, seen first across a lake. Glass curtain walls with gold
 * mullions, pastel stone with ribbon windows, roof gardens, sky bridges, spires, a waterfront promenade.
 */
export function buildSkyline({ apartmentStreet } = {}) {
  const g = new THREE.Group(); g.name = 'skyline';
  const statics = new THREE.Group(); g.add(statics);
  let seed = 21; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // the Capitol as processed food: sugared, glossy, too bright, colours with no names in District 12
  const pastel = ['#ff8cc2', '#86f2d8', '#fff07a', '#cfa8ff', '#ffb36b', '#fff6fb', '#8fd8ff', '#ff6f91'];
  const glassC = ['#ff4fa3', '#2ee6c4', '#a77cff', '#ffcc33', '#4fb0ff'];
  const mats = [];
  for (let i = 0; i < 14; i++) {
    const style = ['ribbon', 'grid', 'curtain', 'fins'][i % 4];
    mats.push(towerMat(style, pastel[i % pastel.length], glassC[(i * 3) % glassC.length], i % 3 ? '#d8b56a' : '#ffffff', style === 'curtain' ? { metal: 0.6, rough: 0.12 } : {}));
  }
  const panes = document.createElement('canvas'); panes.width = panes.height = 128;
  const pen = panes.getContext('2d'); pen.fillStyle = '#000'; pen.fillRect(0, 0, 128, 128);
  for (let y = 4; y < 128; y += 16) for (let x = 3; x < 128; x += 12) {
    if (rnd() < 0.58) continue;
    pen.fillStyle = rnd() < 0.8 ? '#ffd596' : '#bbdcee'; pen.fillRect(x, y, 6, 8);
  }
  const windows = new THREE.CanvasTexture(panes); windows.wrapS = windows.wrapT = THREE.RepeatWrapping; windows.colorSpace = THREE.SRGBColorSpace;
  for (const m of mats) { m.emissiveMap = windows; m.emissive.set(0xffffff); m.emissiveIntensity = 0.04; }
  g.userData.setNight = on => { for (const m of mats) m.emissiveIntensity = on ? 1.6 : 0.04; };
  const pick = () => mats[(rnd() * mats.length) | 0];
  const gold = flat(0xd7b061, { metalness: 1, roughness: 0.25 });
  const green = flat(0x5c8a4a, { roughness: 1 });
  const stone = pbr('marble_01', { size: 20, color: 0xece6da });
  statics.add(box(1500, 12, 700, stone, { y: 6, z: -350 }));
  if (apartmentStreet) {
    const block = new THREE.Group();
    block.add(box(230, 1, 110, flat(0x34333c), { y: -0.5, z: -43 }));
    for (let row = 0; row < 3; row++) for (let col = -3; col <= 3; col++) {
      const x = col * 32, z = -24 - row * 27;
      const height = 13 + (Math.abs(col + row) * 7 + row * 3) % 19;
      block.add(box(25, 0.32, 19, stone, { x, y: 0.16, z }));
      const facade = new THREE.Mesh(boxUV12(boxGeoUV(21, height, 16)), mats[(row * 3 + col + 3) % mats.length]);
      facade.position.set(x, height / 2 + 0.32, z); block.add(facade);
      block.add(box(22, 0.5, 17, stone, { x, y: height + 0.57, z }));
      block.add(box(8, 1.8, 5, flat(0x584f56), { x: x + 2, y: height + 1.7, z }));
    }
    apartmentStreet.add(block); mergeStatic(block);
  }
  const tops = [];
  for (let i = 0; i < 190; i++) {
    const x = (rnd() - 0.5) * 1300, z = -70 - rnd() ** 0.8 * 620;
    const centre = 1 - Math.min(1, Math.hypot(x / 650, (z + 300) / 340));
    const h = 40 + rnd() * 110 + centre * 230, w = 18 + rnd() * 28, type = rnd();
    let topY = 12 + h;
    if (type < 0.4) { // setback tower
      let y = 12, ww = w, hh = h; const mat = pick();
      for (let k = 0; k < 3 && hh > 10; k++) {
        const seg = hh * (k === 0 ? 0.55 : 0.5);
        const m = new THREE.Mesh(boxUV12(boxGeoUV(ww, seg, ww)), mat); m.position.set(x, y + seg / 2, z); statics.add(m);
        y += seg; hh -= seg; ww *= 0.72; statics.add(box(ww + 2.4, 1.0, ww + 2.4, gold, { x, y: y + 0.5, z }));
        if (rnd() < 0.5) statics.add(box(ww + 1.6, 1.4, ww + 1.6, green, { x, y: y + 1.2, z }));
      }
      topY = y;
    } else if (type < 0.75) { // glass cylinder with gold rings
      const r = w * 0.5, m = new THREE.Mesh(cylUV(new THREE.CylinderGeometry(r, r * 1.12, h, 28), r, h), pick()); m.position.set(x, 12 + h / 2, z); statics.add(m);
      for (let y = 30; y < h; y += 26) { const ring = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.04, r * 1.04, 1.0, 28), gold); ring.position.set(x, 12 + y, z); statics.add(ring); }
      const cap = new THREE.Mesh(new THREE.SphereGeometry(r * 0.95, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), rnd() < 0.5 ? gold : green); cap.position.set(x, 12 + h, z); statics.add(cap);
      topY = 12 + h + r * 0.9;
    } else if (type < 0.92) { // tapering prism
      const m = new THREE.Mesh(cylUV(new THREE.CylinderGeometry(w * 0.18, w * 0.72, h, 4), w * 0.5, h), pick()); m.rotation.y = Math.PI / 4; m.position.set(x, 12 + h / 2, z); statics.add(m);
    } else { // needle
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.6, w * 0.25, h * 1.3, 8), gold); c.position.set(x, 12 + h * 0.65, z); statics.add(c);
      topY = 12 + h * 1.3;
    }
    if (rnd() < 0.3 && type < 0.75) { const sp = new THREE.Mesh(new THREE.ConeGeometry(1.4, 22 + rnd() * 30, 8), gold); sp.position.set(x, topY + 15, z); statics.add(sp); }
    tops.push([x, z, h]);
  }
  // sky bridges between some neighbouring towers
  for (let i = 0; i < 40; i++) {
    const [ax, az, ah] = tops[(rnd() * tops.length) | 0], near = tops.filter(t => t !== undefined && Math.hypot(t[0] - ax, t[1] - az) < 70 && Math.hypot(t[0] - ax, t[1] - az) > 25)[0];
    if (!near) continue;
    const y = 12 + Math.min(ah, near[2]) * 0.6, dx = near[0] - ax, dz = near[1] - az, L = Math.hypot(dx, dz);
    const br = new THREE.Mesh(new THREE.BoxGeometry(4, 3, L), mats[2]); br.position.set((ax + near[0]) / 2, y, (az + near[1]) / 2); br.rotation.y = Math.atan2(dx, dz); statics.add(br);
  }
  // the President's mansion and tower at the centre
  statics.add(box(140, 30, 70, stone, { y: 27, z: -300 }));
  for (let i = 0; i < 12; i++) { const col = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 26, 12), stone); col.position.set(-60 + i * 11, 25, -262); statics.add(col); }
  // landmarks modelled in tools/blender/capitol.py: the President's spire, the Training Center dome, twisted glass towers, a ziggurat of gardens
  const land = [['capitol_spire', 0, -340, 1.15], ['capitol_dome', -190, -230, 1], ['capitol_twist', 170, -250, 1], ['capitol_twist', -330, -390, 0.85], ['capitol_ziggurat', 310, -420, 1]];
  g.ready = Promise.all(land.map(([n, x, z, s]) => built(n, { shadows: false }).then(o => { o.position.set(x, 12, z); o.scale.setScalar(s); o.rotation.y = rnd() * 6; g.add(o); })));
  // giant broadcast billboards: the Games are on every wall
  const boards = [];
  for (let i = 0; i < 7; i++) {
    const [x, z, y] = [[-120, -150, 70], [90, -170, 85], [260, -200, 60], [-260, -180, 95], [30, -120, 50], [-60, -210, 120], [200, -320, 140]][i];
    const tex = billboardTexture(i);
    // a free-standing screen on its own mast: its frame is 4 m behind the picture, so the two never fight for depth at distance
    const m = new THREE.Mesh(new THREE.PlaneGeometry(36, 20), new THREE.MeshBasicMaterial({ map: tex, color: 0xd8d8d8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    m.position.set(x, y, z + 12); m.userData.keep = true; g.add(m); boards.push(m);
    statics.add(box(38, 22, 1.5, flat(0x111114, { roughness: 0.4 }), { x, y, z: z + 12 - 4 }));
    statics.add(box(2.5, y, 2.5, flat(0xd7b061, { metalness: 1, roughness: 0.3 }), { x, y: y / 2, z: z + 12 - 4 }));
  }
  g.userData.boards = boards;
  // waterfront: a promenade of low arcaded buildings, trees, and banners on poles
  statics.add(box(1400, 2, 30, stone, { y: 1, z: -55 }));
  for (let x = -680; x < 680; x += 26 + rnd() * 14) {
    const w = 18 + rnd() * 10, h = 10 + rnd() * 14;
    const m = new THREE.Mesh(boxUV12(boxGeoUV(w, h, 16)), pick()); m.position.set(x, 12 + h / 2, -78); statics.add(m);
    statics.add(box(w + 1, 0.8, 17, gold, { x, y: 12 + h + 0.4, z: -78 }));
    for (let k = -w / 2 + 2; k < w / 2; k += 4) { const arch = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.6, 12, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(-Math.PI / 2), flat(0x2a2a30)); arch.position.set(x + k, 13.6, -69.8); statics.add(arch); }
  }
  const tree = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.2, 1).translate(0, 4, 0), flat(0x6f9a52, { roughness: 1 }), 120);
  for (let i = 0; i < 120; i++) tree.setMatrixAt(i, new THREE.Matrix4().makeTranslation(-660 + i * 11, 2, -48 + (i % 2) * 6));
  g.add(tree);
  const bannerColours = [0xc8102e, 0xd7b061, 0x2fc0c9, 0xe23c8c];
  for (let x = -640; x < 640; x += 40) { statics.add(box(0.3, 14, 0.3, gold, { x, y: 9, z: -42 })); statics.add(box(0.1, 6, 2.4, flat(bannerColours[((x + 640) / 40) % 4], { roughness: 0.9 }), { x: x + 1.3, y: 12, z: -42 })); }
  // mountains behind, snow at the tops
  const rock = flat(0x6e6a68, { roughness: 1 }), snow = flat(0xf4f6f8, { roughness: 0.9 });
  for (let i = 0; i < 26; i++) {
    const x = -1300 + i * 105 + (rnd() - 0.5) * 60, z = -900 - rnd() * 500, hh = 380 + rnd() * 520, r = 180 + rnd() * 200;
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, hh, 9), rock); m.position.set(x, hh / 2 - 20, z); statics.add(m);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.32, hh * 0.32, 9), snow); cap.position.set(x, hh - 20 - hh * 0.16 + 1, z); statics.add(cap);
  }
  const water = new THREE.Mesh(new THREE.PlaneGeometry(2200, 500, 240, 96).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0x2c4a5e, roughness: 0.06, metalness: 0.1, clearcoat: 1 }));
  const surface = water.geometry.attributes.position;
  for (let i = 0; i < surface.count; i++) {
    const x = surface.getX(i), z = surface.getZ(i);
    surface.setY(i, 0.2 * Math.sin(0.19 * z + 0.037 * x) + 0.12 * Math.sin(0.29 * z - 0.064 * x));
  }
  water.geometry.computeVertexNormals();
  water.position.set(0, 0.5, 220); water.userData.keep = true; g.add(water);
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
  mergeStatic(statics);
  return g;
}
/** What the city's giant screens show: the Games, the tributes, the seal, in saturated broadcast colour. */
function billboardTexture(i) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 288; const g = c.getContext('2d');
  const bgs = [['#ff2e88', '#ffcc33'], ['#1fd1c1', '#a24bff'], ['#ffd400', '#ff5a36'], ['#c42bff', '#2ee6ff'], ['#ff6f91', '#ffe66d'], ['#00c2a8', '#ff3d7f'], ['#ffb000', '#ff2e88']][i % 7];
  const grd = g.createLinearGradient(0, 0, 512, 288); grd.addColorStop(0, bgs[0]); grd.addColorStop(1, bgs[1]); g.fillStyle = grd; g.fillRect(0, 0, 512, 288);
  g.fillStyle = 'rgba(255,255,255,0.18)'; for (let k = 0; k < 12; k++) { g.beginPath(); g.arc(Math.random() * 512, Math.random() * 288, 10 + Math.random() * 60, 0, 7); g.fill(); }
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const lines = [['THE 74TH', 'HUNGER GAMES'], ['HAPPY', 'HUNGER GAMES!'], ['MAY THE ODDS', 'BE EVER IN YOUR FAVOUR'], ['MEET THE', 'TRIBUTES'], ['DISTRICT 12', 'ARRIVING TODAY'], ['TRIBUTE PARADE', 'TONIGHT'], ['PANEM', 'TODAY · TOMORROW · FOREVER']][i % 7];
  g.font = '700 64px "Barlow Condensed", Arial'; g.fillText(lines[0], 256, 112);
  g.font = '600 40px "Barlow Condensed", Arial'; g.fillText(lines[1], 256, 182);
  g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(14, 14, 484, 260);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function boxGeoUV(w, h, d) {
  const geo = new THREE.BoxGeometry(w, h, d), uv = geo.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0], uv.getY(k) * dims[f][1]); }
  return geo;
}

/** Capitol citizens: the same bodies as the districts, dressed in impossible colours. */
export const CAPITOL_CLOTH = [0xe23c8c, 0x2fc0c9, 0xb6e03a, 0xf2b632, 0x9b5de5, 0xff6f59, 0xf7f1e8, 0x00a6a6, 0xff9ecb, 0x7ad3ff];
export const CAPITOL_HAIR = [0xff4fa3, 0x2ee6d6, 0xc7a0ff, 0xf5e6b8, 0x9cff57, 0xffb347, 0xe8e8f0, 0x6fa8ff];

/**
 * The arrival platform, built beside the train (left side, -x) so you see it through the windows.
 * Marble, a vaulted glass canopy, gold barriers, banners, and room for the crowd.
 */
export function buildArrivalPlatform() {
  const g = new THREE.Group(); g.name = 'capitolPlatform';
  const statics = new THREE.Group(); g.add(statics);
  const marble = pbr('marble_tiles', { size: 2.4, roughness: 0.6 });
  const steel = flat(0xe9e6df, { metalness: 0.8, roughness: 0.3 });
  const gold = flat(0xd4ac5c, { metalness: 1, roughness: 0.25 });
  // platform deck level with the carriage floor
  statics.add(box(16, 1.3, 90, marble, { x: -10.6, y: -0.65, z: 30 }));
  statics.add(box(0.3, 0.06, 90, gold, { x: -2.7, y: 0.01, z: 30 })); // gold edge line
  // gold barrier keeping the crowd a metre back from the edge
  for (let z = -10; z <= 70; z += 3) g.add(box(0.08, 1.0, 0.08, gold, { x: -4.4, y: 0.5, z }));
  statics.add(box(0.06, 0.06, 80, gold, { x: -4.4, y: 1.0, z: 30 }));
  // vaulted canopy: steel ribs and glass
  for (let z = -12; z <= 72; z += 8) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(12, 0.25, 6, 30, Math.PI), steel); rib.position.set(-8, -1.2, z); rib.scale.set(1, 0.95, 1); statics.add(rib);
  }
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(12, 12, 84, 24, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false }));
  roof.scale.set(1, 0.95, 1); roof.position.set(-8, -1.2, 30); roof.userData.keep = true; g.add(roof);
  // back wall with banners
  statics.add(box(0.6, 8.5, 90, pbr('marble_01', { size: 6, color: 0xf1ece2 }), { x: -18.5, y: 4.25, z: 30 }));
  const seal = sealTexture({ bg: '#8b1d2c', fg: '#f2cf7a', text: 'PANEM' });
  for (let z = -4; z < 70; z += 12) { const b = banner(seal, 2.6, 6); b.position.set(-18.1, 4.6, z); b.rotation.y = Math.PI / 2; g.add(b); }
  const welcome = new THREE.Mesh(new THREE.PlaneGeometry(22, 2.2), new THREE.MeshStandardMaterial({ map: signTexture(['WELCOME, TRIBUTES', 'THE CAPITOL CELEBRATES YOU'], { w: 2048, h: 220, size: 120, bg: '#f6f1e6', fg: '#8b1d2c' }), emissive: 0xffffff, emissiveIntensity: 0.15 }));
  welcome.position.set(-18.15, 7.6, 30); welcome.rotation.y = Math.PI / 2; g.add(welcome);
  // a gallery along the back wall so the crowd can stack up two storeys high
  statics.add(box(2.6, 0.3, 88, marble, { x: -16.9, y: 3.85, z: 30 }));
  for (let z = -12; z <= 72; z += 6) statics.add(box(0.3, 4.0, 0.3, gold, { x: -15.7, y: 2.0, z }));
  statics.add(box(0.06, 0.06, 88, gold, { x: -15.6, y: 5.0, z: 30 }));
  for (let z = -13; z <= 73; z += 0.9) g.add(box(0.03, 1.0, 0.03, gold, { x: -15.6, y: 4.5, z, cast: false }));
  mergeStatic(statics);
  const lights = [];
  for (let z = 0; z < 66; z += 16) { const l = new THREE.PointLight(0xfff4e0, 6, 18, 2); l.position.set(-9, 8, z); g.add(l); lights.push(l); }
  // confetti: instanced coloured scraps that fall and drift
  const n = 900, conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.06, 0.09), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.5, metalness: 0.3 }), n);
  const items = []; for (let i = 0; i < n; i++) { items.push({ x: -14 + Math.random() * 12, y: Math.random() * 9, z: -5 + Math.random() * 70, r: Math.random() * 6, s: 0.5 + Math.random() }); conf.setColorAt(i, new THREE.Color(CAPITOL_CLOTH[i % CAPITOL_CLOTH.length])); }
  conf.frustumCulled = false; g.add(conf);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3(1, 1, 1), pv = new THREE.Vector3();
  let confettiOn = false;
  const update = (dt) => {
    if (!confettiOn) { conf.visible = false; return; }
    conf.visible = true;
    items.forEach((it, i) => { it.y -= dt * (0.6 + it.s * 0.5); it.r += dt * 3 * it.s; it.x += Math.sin(it.r) * dt * 0.3; if (it.y < 0) it.y = 9; conf.setMatrixAt(i, m4.compose(pv.set(it.x, it.y, it.z), q.setFromEuler(e.set(it.r, it.r * 0.7, 0)), sv)); });
    conf.instanceMatrix.needsUpdate = true;
  };
  const tickers = [];
  return { group: g, update: dt => { update(dt); for (const t of tickers) t(dt); }, confetti: on => (confettiOn = on), lights, tickers };
}
