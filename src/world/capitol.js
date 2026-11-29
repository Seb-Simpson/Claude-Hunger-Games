import * as THREE from 'three';
import { box, plane, flat, pbr, signTexture } from '../engine/assets.js';
import { mergeStatic } from '../engine/merge.js';
import { banner, sealTexture } from './builders.js';

/**
 * The Capitol: a city of towers built into a mountain bowl, seen first across a lake.
 * Built as one merged group so it can be placed far ahead of the train and slid toward it.
 */
export function buildSkyline() {
  const g = new THREE.Group(); g.name = 'skyline';
  const statics = new THREE.Group(); g.add(statics);
  let seed = 21; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const facade = c => pbr('rectangular_facade_tiles', { size: 6, color: c, roughness: 0.6 });
  const pastel = [0xf6f1e7, 0xf2e2e6, 0xe3efe9, 0xe9e3f2, 0xf3ead2, 0xffffff, 0xe7eef5];
  const facades = pastel.map(facade);
  const glassCols = [0xbcd4e6, 0xe9d29a, 0xc9e7de, 0xe6c3d6];
  const glasses = glassCols.map(c => flat(c, { metalness: 0.9, roughness: 0.12 }));
  const gold = flat(0xd7b061, { metalness: 1, roughness: 0.25 });
  const green = flat(0x5c8a4a, { roughness: 1 });
  // terrace the city rises from
  statics.add(box(1500, 12, 700, pbr('marble_01', { size: 20, color: 0xece6da }), { y: 6, z: -350 }));
  for (let i = 0; i < 170; i++) {
    const x = (rnd() - 0.5) * 1300, z = -60 - rnd() ** 0.8 * 620;
    const centre = 1 - Math.min(1, Math.hypot(x / 650, (z + 300) / 340));
    const h = 40 + rnd() * 120 + centre * 220;
    const w = 18 + rnd() * 30, type = rnd();
    if (type < 0.4) { // stone tower with setbacks
      let y = 12, ww = w, hh = h;
      for (let s = 0; s < 3 && hh > 10; s++) { const seg = hh * (s === 0 ? 0.55 : 0.5); statics.add(box(ww, seg, ww, facades[(rnd() * facades.length) | 0], { x, y: y + seg / 2, z })); y += seg; hh -= seg; ww *= 0.72; statics.add(box(ww + 2, 1.2, ww + 2, gold, { x, y: y + 0.6, z })); }
      if (rnd() < 0.5) statics.add(box(ww * 0.8, 3, ww * 0.8, green, { x, y: y + 1.5, z }));
    } else if (type < 0.75) { // glass cylinder
      const c = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.5, w * 0.58, h, 24), glasses[(rnd() * glasses.length) | 0]); c.position.set(x, 12 + h / 2, z); statics.add(c);
      for (let y = 30; y < h; y += 22) { const ring = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.52, w * 0.52, 1.2, 24), facades[5]); ring.position.set(x, 12 + y, z); statics.add(ring); }
    } else if (type < 0.92) { // tapered prism
      const c = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.15, w * 0.7, h, 4), glasses[(rnd() * glasses.length) | 0]); c.rotation.y = Math.PI / 4; c.position.set(x, 12 + h / 2, z); statics.add(c);
    } else { // needle
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.6, w * 0.25, h * 1.3, 8), gold); c.position.set(x, 12 + h * 0.65, z); statics.add(c);
    }
  }
  // the President's mansion and tower at the centre
  statics.add(box(140, 30, 70, facades[5], { y: 27, z: -300 }));
  for (let i = 0; i < 12; i++) { const col = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 26, 12), facades[5]); col.position.set(-60 + i * 11, 25, -262); statics.add(col); }
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(6, 22, 420, 8), glasses[1]); tower.position.set(0, 220, -340); statics.add(tower);
  const crown = new THREE.Mesh(new THREE.ConeGeometry(10, 60, 8), gold); crown.position.set(0, 460, -340); statics.add(crown);
  // mountains behind, snow at the tops
  const rock = flat(0x6e6a68, { roughness: 1 }), snow = flat(0xf4f6f8, { roughness: 0.9 });
  for (let i = 0; i < 26; i++) {
    const x = -1300 + i * 105 + (rnd() - 0.5) * 60, z = -900 - rnd() * 500, hh = 380 + rnd() * 520, r = 180 + rnd() * 200;
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, hh, 9), rock); m.position.set(x, hh / 2 - 20, z); statics.add(m);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.32, hh * 0.32, 9), snow); cap.position.set(x, hh - 20 - hh * 0.16 + 1, z); statics.add(cap);
  }
  // the lake in front
  const water = new THREE.Mesh(new THREE.PlaneGeometry(2200, 500).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0x2c4a5e, roughness: 0.06, metalness: 0.1, clearcoat: 1 }));
  water.position.set(0, 0.5, 220); water.userData.keep = true; g.add(water);
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
  mergeStatic(statics);
  return g;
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
  return { group: g, update, confetti: on => (confettiOn = on), lights };
}
