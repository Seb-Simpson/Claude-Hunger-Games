import * as THREE from 'three';
import { pbr, flat, box, boxGeo, signTexture } from '../engine/assets.js';

/** Small helpers that build believable architecture from textured primitives. Units: metres. */

export const M = () => ({
  cobble: pbr('cobblestone_floor_04', { size: 2.2 }),
  dirt: pbr('brown_mud_dry', { size: 3 }),
  gravel: pbr('gravel_road', { size: 3 }),
  planks: pbr('old_planks_02', { size: 2.4, color: 0xb8a898 }),
  plankPaint: pbr('distressed_painted_planks', { size: 2.4, color: 0xc9c1b3 }),
  plankDirt: pbr('wood_planks_dirt', { size: 2.2 }),
  tin: pbr('corrugated_iron_02', { size: 2.5, metalness: 0.35, roughness: 1, color: 0x9a8f84 }),
  rust: pbr('rusty_metal_02', { size: 2, metalness: 0.4 }),
  brick: pbr('large_red_bricks', { size: 2.4, color: 0xc0a090 }),
  brickDark: pbr('factory_brick', { size: 3 }),
  redBrick: pbr('red_brick_03', { size: 2.4 }),
  plaster: pbr('grey_plaster', { size: 3, color: 0xd8d0c0 }),
  floorWood: pbr('old_wooden_floor_01', { size: 2.4 }),
  concrete: pbr('concrete_floor_worn_001', { size: 3 }),
  darkWood: pbr('dark_wood', { size: 1.6 }),
  trim: flat(0x3b3128, { roughness: 0.85 }),
  trimLight: flat(0xb9ad97, { roughness: 0.8 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0x1c2226, roughness: 0.08, metalness: 0, transmission: 0, reflectivity: 0.6, envMapIntensity: 1.4 }),
  glassLit: flat(0xffcf8a, { emissive: 0xffb45a, emissiveIntensity: 1.6, roughness: 0.6 }),
  rope: flat(0xa89272, { roughness: 1 }),
  cloth: flat(0x8b2f26, { roughness: 0.95, side: THREE.DoubleSide }),
});

/** A window: recessed dark glass with a frame and sill. Faces +z in local space. */
export function windowUnit(mats, w = 0.9, h = 1.2, { lit = false } = {}) {
  const g = new THREE.Group();
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lit ? mats.glassLit : mats.glass);
  glass.position.z = 0.012; g.add(glass); // just proud of the wall face, behind the glazing bars
  const t = 0.07;
  g.add(box(w + t * 2, t, 0.1, mats.trim, { y: h / 2 + t / 2, cast: false }));
  g.add(box(w + t * 2, t, 0.1, mats.trim, { y: -h / 2 - t / 2, cast: false }));
  g.add(box(t, h, 0.1, mats.trim, { x: -w / 2 - t / 2, cast: false }));
  g.add(box(t, h, 0.1, mats.trim, { x: w / 2 + t / 2, cast: false }));
  g.add(box(t * 0.6, h, 0.05, mats.trim, { cast: false }));
  g.add(box(w, t * 0.6, 0.05, mats.trim, { cast: false }));
  g.add(box(w + 0.25, 0.05, 0.18, mats.trim, { y: -h / 2 - 0.1, z: 0.06 }));
  return g;
}

export function door(mats, w = 0.95, h = 2.05, mat) {
  const g = new THREE.Group();
  g.add(box(w, h, 0.06, mat || mats.darkWood, { y: h / 2, z: -0.02 }));
  g.add(box(w + 0.16, 0.1, 0.12, mats.trim, { y: h + 0.05 }));
  g.add(box(0.08, h, 0.12, mats.trim, { x: -w / 2 - 0.04, y: h / 2 }));
  g.add(box(0.08, h, 0.12, mats.trim, { x: w / 2 + 0.04, y: h / 2 }));
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), flat(0x6f5a3a, { metalness: 0.8, roughness: 0.4 }));
  knob.position.set(w * 0.38, 1.0, 0.04); g.add(knob);
  return g;
}

/** Gable roof (ridge along local x) as a proper prism with overhang. */
export function gableRoof(w, d, rise, mat, overhang = 0.35) {
  const W = w + overhang * 2, D = d + overhang * 2;
  const shape = new THREE.Shape();
  shape.moveTo(-D / 2, 0); shape.lineTo(D / 2, 0); shape.lineTo(0, rise); shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: W, bevelEnabled: false });
  geo.translate(0, 0, -W / 2); geo.rotateY(Math.PI / 2);
  // metre UVs on the slopes
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i), Math.hypot(pos.getY(i), pos.getZ(i)));
  const roof = new THREE.Mesh(geo, mat); roof.castShadow = roof.receiveShadow = true;
  // thin slab so slopes read as sheets, plus a ridge cap
  const g = new THREE.Group(); g.add(roof);
  return g;
}

/**
 * A Seam house: one storey, weathered clapboard, tin roof, small porch, crooked chimney.
 * Front faces local +z. Returns { group, solids:[...] } footprint info for collision.
 */
export function seamHouse(mats, { w = 6, d = 5, h = 2.7, variant = 0, lit = false, porch = true } = {}) {
  const g = new THREE.Group();
  const wall = variant % 2 ? mats.plankPaint : mats.planks;
  g.add(box(w, 0.35, d, mats.concrete, { y: 0.175 }));
  g.add(box(w, h, d, wall, { y: 0.35 + h / 2 }));
  const roof = gableRoof(w, d, 1.3, mats.tin, 0.4); roof.position.y = 0.35 + h; g.add(roof);
  // gable ends filled
  const front = new THREE.Group(); front.position.z = d / 2 + 0.005; g.add(front);
  const dr = door(mats, 0.9, 2.0, variant % 3 === 0 ? mats.plankDirt : mats.darkWood); dr.position.set(-w * 0.18, 0.35, 0); front.add(dr);
  const win = windowUnit(mats, 0.8, 1.0, { lit }); win.position.set(w * 0.22, 1.75, 0.0); front.add(win);
  const back = windowUnit(mats, 0.7, 0.9); back.position.set(0, 1.75, -d - 0.01); back.rotation.y = Math.PI; g.add(back);
  const side = windowUnit(mats, 0.7, 0.9, { lit }); side.position.set(w / 2 + 0.005, 1.75, 0); side.rotation.y = Math.PI / 2; g.add(side);
  // chimney
  g.add(box(0.55, 1.9, 0.55, mats.brickDark, { x: -w / 2 + 0.7, y: 0.35 + h + 0.7, z: -d * 0.2 }));
  g.userData.chimney = new THREE.Vector3(-w / 2 + 0.7, 0.35 + h + 1.7, -d * 0.2);
  if (porch) {
    g.add(box(w * 0.6, 0.22, 1.4, mats.plankDirt, { x: -w * 0.12, y: 0.24, z: d / 2 + 0.7 }));
    const awn = box(w * 0.66, 0.06, 1.6, mats.tin, { x: -w * 0.12, y: 2.55, z: d / 2 + 0.75 }); awn.rotation.x = 0.16; g.add(awn);
    for (const sx of [-1, 1]) g.add(box(0.12, 2.3, 0.12, mats.darkWood, { x: -w * 0.12 + sx * w * 0.3, y: 1.4, z: d / 2 + 1.4 }));
  }
  // rain barrel / washtub clutter placeholders are added by the scene with props
  return g;
}

/** Two-storey brick shop on the square with an awning and a painted sign. Front is local +z. */
export function shop(mats, name, { w = 9, d = 8, h = 6.4, brick = 'brick', awning = 0x5b4a36, lit = true } = {}) {
  const g = new THREE.Group();
  g.add(box(w, h, d, mats[brick], { y: h / 2 }));
  g.add(box(w + 0.3, 0.3, d + 0.3, mats.trim, { y: h + 0.15 })); // cornice
  g.add(box(w + 0.1, 0.5, d + 0.1, mats.trim, { y: h - 0.6 }));
  g.add(box(w, 1.1, 0.3, mats[brick], { y: h + 0.55, z: d / 2 - 0.15 })); // parapet
  const f = new THREE.Group(); f.position.z = d / 2 + 0.005; g.add(f);
  // shopfront: big windows + door
  const sw = windowUnit(mats, w * 0.32, 1.7, { lit }); sw.position.set(-w * 0.26, 1.55, 0); f.add(sw);
  const sw2 = windowUnit(mats, w * 0.22, 1.7, { lit }); sw2.position.set(w * 0.3, 1.55, 0); f.add(sw2);
  const dr = door(mats, 1.05, 2.3); dr.position.set(w * 0.05, 0, 0); f.add(dr);
  for (const x of [-0.3, 0, 0.3]) { const u = windowUnit(mats, 0.95, 1.45); u.position.set(w * x, 4.6, 0); f.add(u); }
  // sign board
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.7, 0.6), new THREE.MeshStandardMaterial({ map: signTexture(name, { w: 1024, h: 140, size: 86 }), roughness: 0.8 }));
  sign.position.set(0, 3.3, 0.04); f.add(sign);
  // awning
  const aw = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.05, 1.5), flat(awning, { roughness: 0.95 }));
  aw.position.set(0, 2.75, 0.7); aw.rotation.x = 0.28; aw.castShadow = true; f.add(aw);
  return g;
}

/** Rope barrier between posts, with sag. */
export function ropeLine(mats, points, { postH = 1.0, sag = 0.12, posts } = {}) {
  const g = new THREE.Group();
  // with a `posts` list the caller instances proper iron stanchions there; the rope hangs from their eyes
  const at = posts ? 0.88 : postH - 0.08;
  if (posts) for (const [x, z] of points) { if (!posts.some(p => Math.abs(p.x - x) < 0.05 && Math.abs(p.z - z) < 0.05)) posts.push({ x, z }); }
  else {
    const postGeo = new THREE.CylinderGeometry(0.045, 0.06, postH, 8);
    for (const [x, z] of points) { const p = new THREE.Mesh(postGeo, mats.darkWood); p.position.set(x, postH / 2, z); p.castShadow = true; g.add(p); }
  }
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, z0] = points[i], [x1, z1] = points[i + 1];
    const mid = new THREE.Vector3((x0 + x1) / 2, at - sag, (z0 + z1) / 2);
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x0, at, z0), mid, new THREE.Vector3(x1, at, z1));
    const r = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.016, 5), mats.rope); r.castShadow = true; g.add(r);
  }
  return g;
}

/** Hanging cloth banner with a printed texture. */
export function banner(tex, w, h) {
  const geo = new THREE.PlaneGeometry(w, h, 6, 10);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getY(i) * 2.1 + pos.getX(i)) * 0.03);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, side: THREE.DoubleSide }));
  m.castShadow = true;
  return m;
}

/** Panem seal drawn to a canvas (eagle-ish emblem in a ring). */
export function sealTexture({ w = 512, h = 1024, bg = '#7a1f18', fg = '#e2c27a', text = 'PANEM' } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  const grd = g.createLinearGradient(0, 0, w, 0); grd.addColorStop(0, '#0004'); grd.addColorStop(.5, '#0000'); grd.addColorStop(1, '#0004'); g.fillStyle = grd; g.fillRect(0, 0, w, h);
  g.strokeStyle = fg; g.lineWidth = 10; g.strokeRect(24, 24, w - 48, h - 48);
  const cx = w / 2, cy = h * 0.4, R = w * 0.33;
  g.lineWidth = 12; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, R - 22, 0, Math.PI * 2); g.stroke();
  // stylised eagle: body, spread wings, head
  g.fillStyle = fg;
  g.beginPath(); g.moveTo(cx, cy - R * 0.55); g.lineTo(cx + R * 0.12, cy - R * 0.3); g.lineTo(cx + R * 0.1, cy + R * 0.45); g.lineTo(cx, cy + R * 0.6); g.lineTo(cx - R * 0.1, cy + R * 0.45); g.lineTo(cx - R * 0.12, cy - R * 0.3); g.closePath(); g.fill();
  for (const s of [-1, 1]) {
    g.beginPath(); g.moveTo(cx + s * R * 0.1, cy - R * 0.15);
    for (let i = 0; i < 5; i++) { g.lineTo(cx + s * R * (0.3 + i * 0.13), cy - R * (0.55 - i * 0.04)); g.lineTo(cx + s * R * (0.28 + i * 0.13), cy - R * (0.3 - i * 0.12)); }
    g.lineTo(cx + s * R * 0.1, cy + R * 0.2); g.closePath(); g.fill();
  }
  g.font = `700 ${w * 0.13}px "Cormorant Garamond", Georgia, serif`; g.textAlign = 'center'; g.fillText(text, cx, h * 0.78);
  g.font = `600 ${w * 0.07}px "Barlow Condensed", Arial`; g.fillText('DISTRICT XII', cx, h * 0.86);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function scatter(n, fn, seed = 1) {
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) fn(i, rnd);
  return rnd;
}

export { boxGeo };
