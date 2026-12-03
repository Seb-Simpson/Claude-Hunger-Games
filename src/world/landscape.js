import * as THREE from 'three';
import { pbr, flat, box, plane } from '../engine/assets.js';

/**
 * Panem seen from a train window: rolling farmland and forest between the districts, a ridge of mountains far off.
 * Nothing moves the train; the land scrolls past at `speed`. Terrain tiles recycle and are regenerated
 * from one continuous height function, so the ground is seamless however far you travel.
 */

// ── value noise ─────────────────────────────────────────────────────────────
const P = new Uint8Array(512); { let s = 7; const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) P[i] = p[i & 255]; }
const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
function grad(h, x, y) { const u = h & 1 ? x : -x, v = h & 2 ? y : -y; return (h & 4 ? u * 0.5 : u) + v; }
export function noise(x, y) {
  const X = Math.floor(x) & 255, Y = Math.floor(y) & 255; x -= Math.floor(x); y -= Math.floor(y);
  const u = fade(x), v = fade(y), a = P[X] + Y, b = P[X + 1] + Y;
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(grad(P[a], x, y), grad(P[b], x - 1, y), u), THREE.MathUtils.lerp(grad(P[a + 1], x, y - 1), grad(P[b + 1], x - 1, y - 1), u), v);
}
const fbm = (x, y, o = 4) => { let a = 0, f = 1, amp = 1, n = 0; for (let i = 0; i < o; i++) { a += noise(x * f, y * f) * amp; n += amp; f *= 2.03; amp *= 0.5; } return a / n; };

/** Ground height at lateral offset x and absolute distance along the line s. */
export function height(x, s) {
  const ax = Math.abs(x);
  const flat = THREE.MathUtils.smoothstep(ax, 14, 120);               // the railway runs on a level bed
  const hills = fbm(x * 0.004, s * 0.004) * 38 + fbm(x * 0.015, s * 0.015, 3) * 7;
  const ridge = THREE.MathUtils.smoothstep(ax, 380, 900) * (220 + fbm(x * 0.002 + 9, s * 0.002, 4) * 260);
  return -1.5 + flat * (hills + 6) + ridge;
}
/** What grows there: 0 fields, 1 meadow, 2 forest (by region). */
const landuse = (x, s) => { const n = fbm(x * 0.0035 + 40, s * 0.0035, 3); return n < -0.12 ? 0 : n < 0.12 ? 1 : 2; };

const FIELD = [new THREE.Color(0xb8a05a), new THREE.Color(0x7d8a3e), new THREE.Color(0x6a5238), new THREE.Color(0x9aa451), new THREE.Color(0xc4b06a)];
const GRASS = new THREE.Color(0x5f7040), FOREST = new THREE.Color(0x3c4a2c), ROCK = new THREE.Color(0x6e6a64), SNOW = new THREE.Color(0xeef2f4), DIRT = new THREE.Color(0x6c5a44);
const tmpC = new THREE.Color();
function groundColour(x, s, h, slope) {
  if (h > 210 + fbm(x * 0.01, s * 0.01, 2) * 40) return tmpC.copy(SNOW);
  if (h > 90 || slope > 0.9) return tmpC.copy(ROCK).lerp(GRASS, 0.2);
  const ax = Math.abs(x);
  if (ax < 6) return tmpC.copy(DIRT);
  const use = landuse(x, s);
  if (use === 0 && ax < 420) { // field patchwork: rectangles of crops, rows hinted by stripes
    const fx = Math.floor((x + 3000) / 55), fs = Math.floor((s + 1e6) / 80), k = (fx * 7 + fs * 13) % FIELD.length;
    tmpC.copy(FIELD[k]); const rows = Math.sin(x * 2.2) * 0.04; tmpC.offsetHSL(0, 0, rows);
    return tmpC;
  }
  return tmpC.copy(use === 2 ? FOREST : GRASS).offsetHSL(0, 0, fbm(x * 0.05, s * 0.05, 2) * 0.05);
}

export function buildLandscape(root) {
  const g = new THREE.Group(); root.add(g);
  const state = { speed: 0, target: 0, phase: 'country', skyline: null };
  let off = 0; // distance travelled; a fixed point of land has z = s + off

  // ── terrain tiles ─────────────────────────────────────────────────────────
  const LEN = 700, NT = 4, W = 2400, SX = 150, SZ = 70;
  const detail = pbr('forest_floor', { size: 9, color: 0xffffff, normal: 0.6 }).clone();
  detail.vertexColors = true; detail.map = null;
  const tiles = [];
  for (let t = 0; t < NT; t++) {
    const geo = new THREE.PlaneGeometry(W, LEN, SX, SZ); geo.rotateX(-Math.PI / 2);
    // denser columns near the track: warp x so detail sits where you can see it
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) { const u = pos.getX(i) / (W / 2); pos.setX(i, Math.sign(u) * Math.abs(u) ** 1.8 * (W / 2)); }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.count * 3), 3));
    const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i), pos.getZ(i));
    const mesh = new THREE.Mesh(geo, detail); mesh.receiveShadow = true; g.add(mesh);
    const tile = { mesh, z: 800 - LEN / 2 - t * LEN };
    tiles.push(tile); regen(tile);
  }
  function regen(tile) {
    const geo = tile.mesh.geometry, pos = geo.attributes.position, col = geo.attributes.color;
    tile.mesh.position.z = tile.z;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), s = pos.getZ(i) + tile.z - off;
      const h = height(x, s); pos.setY(i, h);
      const slope = Math.abs(height(x + 3, s) - h) / 3;
      const c = groundColour(x, s, h, slope); col.setXYZ(i, c.r, c.g, c.b);
    }
    pos.needsUpdate = col.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
  }

  // the railway: ballast bed, sleepers, rails
  const ballastMat = pbr('gravel_road', { size: 2.5, color: 0x6f6a62 }).clone();
  for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap']) ballastMat[k] = ballastMat[k].clone();
  const ballast = plane(5.5, 2400, ballastMat, { y: -1.27, z: 0 }); g.add(ballast);
  const rails = new THREE.Group(); g.add(rails);
  for (const x of [-0.72, 0.72]) rails.add(box(0.07, 0.12, 2400, flat(0x6d6a66, { metalness: 0.8, roughness: 0.35 }), { x, y: -1.17, z: 0, cast: false }));

  // ── things that pass ───────────────────────────────────────────────────────
  let seed = 9; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const movers = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const mover = (geo, mat, items, { cast = false, ground = true, span = 1600 } = {}) => {
    const im = new THREE.InstancedMesh(geo, mat, items.length); im.castShadow = cast; im.receiveShadow = true; im.frustumCulled = false;
    const mv = { im, items, ground, span }; movers.push(mv); g.add(im);
    items.forEach(it => { if (ground) it.y = height(it.x, it.z - off) + (it.dy ?? 0); });
    return mv;
  };
  const place = (mv, recycle) => {
    mv.items.forEach((it, i) => {
      if (recycle && it.z > 800) { it.z -= mv.span; if (mv.ground) { it.reroll?.(it); it.y = height(it.x, it.z - off) + (it.dy ?? 0); } }
      mv.im.setMatrixAt(i, m4.compose(pv.set(it.x, it.y, it.z), q.setFromAxisAngle(up, it.r), sv.set(it.s, it.s * (it.sy ?? 1), it.s)));
    });
    mv.im.instanceMatrix.needsUpdate = true;
  };

  // sleepers and catenary masts beside the line
  const sleepers = mover(new THREE.BoxGeometry(2.4, 0.12, 0.25), flat(0x3b322a), Array.from({ length: 400 }, (_, i) => ({ x: 0, y: -1.22, z: -800 + i * 4, s: 1, r: 0 })), { ground: false });
  const masts = mover(new THREE.CylinderGeometry(0.1, 0.13, 7.5, 6).translate(0, 3.75, 0), flat(0x4a443c, { metalness: 0.5 }), Array.from({ length: 40 }, (_, i) => ({ x: 3.8, y: -1.3, z: -800 + i * 40, s: 1, r: 0 })), { ground: false, cast: true });

  // conifers: four drooping tiers with jittered silhouettes, coloured darker at the base
  const pine = (() => {
    const parts = [new THREE.CylinderGeometry(0.16, 0.28, 3.2, 6).translate(0, 1.6, 0)];
    const pc = [0x3a2c20];
    for (let t = 0; t < 4; t++) {
      const r = 2.6 - t * 0.55, h = 3.6 - t * 0.4, y = 2.2 + t * 1.75;
      const c = new THREE.ConeGeometry(r, h, 9, 2, true).translate(0, y + h / 2, 0);
      const p = c.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + (Math.sin(i * 12.9898) * 0.5) * 0.22; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); if (p.getY(i) < y + 0.2) p.setY(i, p.getY(i) - 0.35 * k); }
      parts.push(c); pc.push(t % 2 ? 0x34452c : 0x2c3b26);
    }
    return mergeColoured(parts, pc);
  })();
  const broadleaf = (() => {
    const parts = [new THREE.CylinderGeometry(0.2, 0.35, 3.4, 6).translate(0, 1.7, 0)], pc = [0x4a3a2a];
    for (const [x, y, z, r] of [[0, 5.2, 0, 2.6], [1.4, 4.4, 0.6, 1.9], [-1.3, 4.6, -0.4, 2.0], [0.2, 6.4, -0.8, 1.8], [-0.4, 4.2, 1.4, 1.7]]) {
      const ico = new THREE.IcosahedronGeometry(r, 1); const p = ico.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + Math.sin(i * 7.31 + x) * 0.12; p.setXYZ(i, p.getX(i) * k + x, p.getY(i) * k * 0.85 + y, p.getZ(i) * k + z); }
      parts.push(ico); pc.push(0x4f6a34);
    }
    return mergeColoured(parts, pc);
  })();
  const vegMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
  const treeSpot = it => {
    for (let k = 0; k < 20; k++) {
      const side = rnd() < 0.5 ? -1 : 1, x = side * (12 + rnd() ** 1.4 * 520), s = it.z - off, use = landuse(x, s);
      if ((use === 2 && rnd() < 0.95) || (use === 1 && rnd() < 0.25) || (use === 0 && rnd() < 0.04)) { it.x = x; break; }
    }
    it.s = 0.75 + rnd() * 0.8; it.sy = 0.85 + rnd() * 0.4; it.r = rnd() * 6;
  };
  const mk = n => Array.from({ length: n }, () => { const it = { z: -800 + rnd() * 1600, dy: -0.3 }; treeSpot(it); it.reroll = treeSpot; return it; });
  const pines = mover(pine, vegMat, mk(1400), { cast: true });
  const oaks = mover(broadleaf, vegMat, mk(500), { cast: true });
  for (let i = 0; i < 500; i++) oaks.im.setColorAt(i, new THREE.Color().setHSL(0.18 + rnd() * 0.12, 0.35 + rnd() * 0.2, 0.42 + rnd() * 0.2));
  for (let i = 0; i < 1400; i++) pines.im.setColorAt(i, new THREE.Color().setHSL(0.28, 0.1, 0.75 + rnd() * 0.35));

  // farmsteads in the field country: a barn, a house, a silo, all scrolling as one
  const farmSpot = it => { for (let k = 0; k < 30; k++) { const side = rnd() < 0.5 ? -1 : 1, x = side * (40 + rnd() * 260); it.x = x; if (landuse(x, it.z - off) === 0) break; } it.r = rnd() * 6; it.s = 0.9 + rnd() * 0.4; };
  const farms = Array.from({ length: 14 }, (_, i) => { const it = { z: -800 + i * 115 + rnd() * 50 }; farmSpot(it); it.reroll = farmSpot; return it; });
  const barnGeo = mergeColoured([new THREE.BoxGeometry(9, 5, 14).translate(0, 2.5, 0), roofPrism(9.6, 14.6, 3.2).translate(0, 5, 0),
    new THREE.BoxGeometry(6, 3.5, 7).translate(12, 1.75, 2), roofPrism(6.6, 7.6, 2).translate(12, 3.5, 2), new THREE.CylinderGeometry(2, 2, 10, 12).translate(-8, 5, -4), new THREE.ConeGeometry(2.2, 2, 12).translate(-8, 11, -4)],
    [0x7a2e24, 0x3a3532, 0xd8cfbd, 0x5a4a40, 0xb8b4ae, 0x8a8682]);
  const farmBuildings = mover(barnGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), farms, { cast: true });
  // fence posts along the line in field country
  const fence = Array.from({ length: 260 }, (_, i) => ({ x: (i % 2 ? 1 : -1) * (14 + (i % 4 < 2 ? 0 : 0.01)), z: -800 + Math.floor(i / 2) * 12.3, s: 1, r: 0, dy: 0 }));
  const fenceMv = mover(new THREE.BoxGeometry(0.12, 1.2, 0.12).translate(0, 0.6, 0), flat(0x5a4a3a), fence);
  void fenceMv;
  // night: lights of other districts' towns, clustered
  const cottages = Array.from({ length: 84 }, (_, i) => {
    const cluster = Math.floor(i / 7), column = i % 4;
    return { x: (cluster % 2 ? 1 : -1) * (38 + column * 12), z: -790 + cluster * 132 + i % 7 * 9, s: 0.9 + rnd() * 0.2, r: cluster * 0.37 };
  });
  const cottage = mergeColoured([
    new THREE.BoxGeometry(5.4, 3.1, 7).translate(0, 1.55, 0), roofPrism(5.8, 7.5, 1.9).translate(0, 3.08, 0),
    new THREE.BoxGeometry(0.75, 2.2, 0.75).translate(1.45, 4.1, -1.5), new THREE.BoxGeometry(1, 2.15, 0.16).translate(0, 1.08, 3.52),
  ], [0xa8987c, 0x534e48, 0x775d50, 0x453c32]);
  const houses = mover(cottage, vegMat, cottages);
  const windowGeo = mergeColoured([
    new THREE.BoxGeometry(5.42, 0.85, 0.95).translate(0, 1.65, 1.7),
    new THREE.BoxGeometry(5.42, 0.85, 0.95).translate(0, 1.65, -1.4),
    new THREE.BoxGeometry(0.95, 0.85, 7.02).translate(-1.45, 1.65, 0),
  ], [0xffce86, 0xffb762, 0xffdbaf]);
  const lights = mover(windowGeo, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), cottages.map(it => ({ ...it })));
  lights.im.visible = false;

  // ── tunnel ─────────────────────────────────────────────────────────────────
  const tunnel = new THREE.Group(); tunnel.visible = false; g.add(tunnel);
  const tunnelMat = pbr('brushed_concrete', { size: 3, color: 0x4a4744, side: THREE.BackSide });
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 2400, 24, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), tunnelMat); tube.position.y = -1.4; tunnel.add(tube);
  tunnel.add(box(9, 0.2, 2400, tunnelMat, { y: -1.5 }));
  const lamps = mover(new THREE.BoxGeometry(0.22, 0.24, 1.2), flat(0xffd9a0, { emissive: 0xffc070, emissiveIntensity: 4 }), Array.from({ length: 120 }, (_, i) => ({ x: i % 2 ? 3.75 : -3.75, y: 1.6, z: -800 + Math.floor(i / 2) * 26.6, s: 1, r: 0 })), { ground: false });
  const ribs = mover(new THREE.TorusGeometry(4.28, 0.11, 6, 32, Math.PI), flat(0x756e65), Array.from({ length: 100 }, (_, i) => ({ x: 0, y: -1.4, z: -800 + i * 16, s: 1, r: 0 })), { ground: false });
  ribs.im.visible = false;
  lamps.im.visible = false;
  const tunnelLight = new THREE.PointLight(0xffc070, 0, 12, 2); tunnelLight.position.set(-2.8, 1.3, -8.5); g.add(tunnelLight);

  const viaduct = new THREE.Group(); g.add(viaduct); viaduct.visible = false;
  viaduct.add(box(5.6, 1.2, 2400, flat(0x82796e), { y: -1.93 }));
  const piers = mover(new THREE.BoxGeometry(4.2, 12, 1.8), flat(0x898176),
    Array.from({ length: 64 }, (_, i) => ({ x: 0, y: -8, z: -800 + i * 25, s: 1, r: 0 })), { ground: false });
  piers.im.visible = false;
  for (const mv of movers) place(mv, false);
  let flick = 0;
  const showLand = on => { for (const t of tiles) t.mesh.visible = on; for (const mv of [pines, oaks, farmBuildings, houses, fenceMv]) mv.im.visible = on; };

  return {
    group: g, state, tunnel,
    setPhase(p) {
      state.phase = p;
      const night = p === 'night', inTunnel = p === 'tunnel', city = p === 'city';
      lights.im.visible = night; tunnel.visible = inTunnel; lamps.im.visible = ribs.im.visible = inTunnel;
      showLand(!inTunnel && !city);
      masts.im.visible = !inTunnel; viaduct.visible = piers.im.visible = city;
      tunnelLight.intensity = inTunnel ? 4 : 0;
      if (state.skyline) state.skyline.visible = city;
    },
    update(dt) {
      state.speed += (state.target - state.speed) * Math.min(1, dt * 0.35);
      const d = state.speed * dt; off += d;
      for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap']) ballastMat[k].offset.y = -off / 2.5;
      // terrain tiles slide back; one that's fully behind the train is moved to the front and regrown
      for (const t of tiles) { t.z += d; t.mesh.position.z = t.z; }
      for (const t of tiles) if (t.z - LEN / 2 > 820) { t.z -= NT * LEN; regen(t); }
      for (const mv of movers) { for (const it of mv.items) it.z += d * (it.slow ?? 1); place(mv, true); }
      if (state.phase === 'city' && state.skyline) { state.skyline.position.z += d * 0.22; state.skyline.position.x += d * 0.04; }
      if (state.phase === 'tunnel') { flick += d; tunnelLight.intensity = 3 + 9 * Math.abs(Math.sin(flick / 26.6 * Math.PI)) ** 4; }
    },
  };
}

function roofPrism(w, d, h) {
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
}

/** Merge geometries, painting each with a flat vertex colour. */
function mergeColoured(geos, colours) {
  const out = [];
  geos.forEach((g0, i) => {
    const g = g0.index ? g0.toNonIndexed() : g0; const c = new THREE.Color(colours[i]);
    const n = g.attributes.position.count, arr = new Float32Array(n * 3); for (let k = 0; k < n; k++) arr.set([c.r, c.g, c.b], k * 3);
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(name)) g.deleteAttribute(name);
    out.push(g);
  });
  const merged = mergeGeos(out); merged.computeVertexNormals(); return merged;
}
function mergeGeos(list) {
  let total = 0; for (const g of list) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3), col = new Float32Array(total * 3); let o = 0;
  for (const g of list) { pos.set(g.attributes.position.array, o * 3); col.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(pos, 3)); m.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return m;
}
