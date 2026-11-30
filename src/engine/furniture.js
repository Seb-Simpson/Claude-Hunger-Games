import * as THREE from 'three';
import { RIG } from './audit.js';

/**
 * Sitting people on real furniture. Never position a seated person by hand: ask the furniture where its seat is.
 *
 * seatOf(obj) reads the model itself: the largest flat, upward-facing panel between 25 and 80 cm up is the seat;
 * anything taller behind it is the back, and the person faces away from it. Benches and sofas take `along`
 * (metres from the middle, along the seat). Results are cached per model and placement.
 *
 * sitOn(actor, obj) then puts the person so the sitting clip's buttocks land on that seat (RIG numbers measured in
 * tools/lab/riglab.js): hips 0.33 m behind the root, buttocks 0.455 m above it. The audit (src/engine/audit.js)
 * re-measures every seated person each test run, so a seat that doesn't suit the clip shows up.
 */
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3(), _e1 = new THREE.Vector3(), _e2 = new THREE.Vector3();

export function seatOf(obj, { along = 0, front } = {}) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj), base = box.min.y;
  const flats = [], tall = [];
  obj.traverse(m => {
    if (!m.isMesh || m.isSkinnedMesh) return;
    const g = m.geometry, P = g.attributes.position, idx = g.index?.array, n = idx ? idx.length : P.count;
    for (let t = 0; t < n; t += 3) {
      _a.fromBufferAttribute(P, idx ? idx[t] : t).applyMatrix4(m.matrixWorld);
      _b.fromBufferAttribute(P, idx ? idx[t + 1] : t + 1).applyMatrix4(m.matrixWorld);
      _c.fromBufferAttribute(P, idx ? idx[t + 2] : t + 2).applyMatrix4(m.matrixWorld);
      _n.crossVectors(_e1.subVectors(_b, _a), _e2.subVectors(_c, _a)); const area = _n.length() / 2; if (area < 1e-7) continue; _n.normalize();
      const cx = (_a.x + _b.x + _c.x) / 3, cy = (_a.y + _b.y + _c.y) / 3, cz = (_a.z + _b.z + _c.z) / 3;
      if (_n.y > 0.8 && cy > base + 0.2 && cy < base + 1.0) flats.push({ x: cx, y: Math.max(_a.y, _b.y, _c.y), z: cz, area });
      else tall.push({ x: cx, y: cy, z: cz, area });
    }
  });
  if (!flats.length) return null;
  // the seat: of the 3 cm height bands of upward-facing surface, the one that is a single solid patch. Armrests
  // are two strips far apart (lots of empty space between them), stretchers are thin; a seat fills its outline.
  const bins = new Map(); for (const f of flats) { const k = Math.round(f.y / 0.03); (bins.get(k) || bins.set(k, []).get(k)).push(f); }
  // measured in the furniture's own heading (so the answer doesn't change when it's turned)
  const c0 = Math.cos(-obj.rotation.y), s0 = Math.sin(-obj.rotation.y);
  const cands = [];
  for (const k of bins.keys()) {
    const band = [k - 1, k, k + 1].flatMap(j => bins.get(j) || []);
    let A = 0, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const f of band) { const lx = f.x * c0 - f.z * s0, lz = f.x * s0 + f.z * c0; A += f.area; x0 = Math.min(x0, lx); x1 = Math.max(x1, lx); z0 = Math.min(z0, lz); z1 = Math.max(z1, lz); }
    const cover = Math.min(1, A / Math.max(0.01, (x1 - x0 + 0.08) * (z1 - z0 + 0.08)));
    // something you sit on is at least 30 cm up and a hand-span or more across both ways (not a footrest or rail)
    if (k * 0.03 - base < 0.3 || x1 - x0 < 0.22 || z1 - z0 < 0.22) continue;
    cands.push({ k, A, cover, score: A * cover * cover });
  }
  if (!cands.length) return null;
  // of the solid patches (a seat fills its outline; armrests are two strips with nothing between), the highest:
  // cushions sit on top of a sofa's base frame
  const maxA = Math.max(...cands.map(c => c.A));
  const solid = cands.filter(c => c.cover > 0.3 && c.A > 0.4 * maxA); // (a sofa's end roll is solid but small)
  const best = (solid.length ? solid.sort((a, b) => b.k - a.k)[0] : cands.sort((a, b) => b.score - a.score)[0]).k;
  const seat = flats.filter(f => Math.abs(Math.round(f.y / 0.03) - best) <= 1);
  // height: the area-weighted mean of the patch (a cushion's front roll stands proud of where you actually sit)
  let A = 0, sx = 0, sz = 0, sy = 0; for (const f of seat) { A += f.area; sx += f.x * f.area; sz += f.z * f.area; sy += f.y * f.area; }
  sx /= A; sz /= A; const top = sy / A;
  // the back: anything clearly above the seat
  const back = tall.filter(f => f.y > top + 0.2); let B = 0, bx = 0, bz = 0; for (const f of back) { B += f.area; bx += f.x * f.area; bz += f.z * f.area; }
  let yaw;
  if (front !== undefined) yaw = front;
  else if (B > 0.02) { bx /= B; bz /= B; yaw = Math.atan2(sx - bx, sz - bz); }
  else yaw = obj.rotation.y;
  const f = [Math.sin(yaw), Math.cos(yaw)], side = [-f[1], f[0]];
  // how far the seat runs sideways (a sofa seats three, a chair one)
  let half = 0; for (const fl of seat) half = Math.max(half, Math.abs((fl.x - sx) * side[0] + (fl.z - sz) * side[1]));
  // the real surface along the line where people sit (cushions dip, seats slope): sampled every 10 cm, so the
  // height used is the height under the buttocks, wherever along a sofa they are
  const prof = [], meshes = []; obj.traverse(m => { if (m.isMesh) meshes.push(m); });
  const ray = new THREE.Raycaster(); ray.far = 0.6;
  const n = Math.max(1, Math.ceil(half / 0.1));
  for (let i = -n; i <= n; i++) {
    const a = (i / n) * half;
    ray.set(new THREE.Vector3(sx + side[0] * a - f[0] * 0.04, top + 0.3, sz + side[1] * a - f[1] * 0.04), new THREE.Vector3(0, -1, 0));
    const h = ray.intersectObjects(meshes, false)[0];
    prof.push(h && Math.abs(h.point.y - top) < 0.12 ? h.point.y : top);
  }
  return place({ cx: sx, cz: sz, y: top, h: top - base, yaw, half, hasBack: B > 0.02, prof }, along);
}

/** A seat record plus a sideways offset -> the exact spot the buttocks go (a little behind the middle of the seat). */
function place(s, along = 0) {
  const f = [Math.sin(s.yaw), Math.cos(s.yaw)], side = [-f[1], f[0]];
  const a = Math.max(-Math.max(0, s.half - 0.22), Math.min(Math.max(0, s.half - 0.22), along));
  let y = s.y;
  if (s.prof?.length > 1 && s.half > 0) { const u = (a / s.half + 1) / 2 * (s.prof.length - 1), i = Math.min(s.prof.length - 2, Math.floor(u)); y = s.prof[i] + (s.prof[i + 1] - s.prof[i]) * (u - i); }
  else if (s.prof?.length === 1) y = s.prof[0];
  return { ...s, along: a, y, x: s.cx + side[0] * a - f[0] * 0.04, z: s.cz + side[1] * a - f[1] * 0.04 };
}

/** Every seat placed so far, recorded before static merging takes the objects apart. */
const SEATS = [];
export const SEATABLE = /chair|stool|sofa|bench|ottoman|day_bed|lounge|settee|couch/i;
/** Record the seats under `root` (called by mergeStatic before it merges, and by sitNear for loose props). */
export function collectSeats(root) {
  root.updateMatrixWorld(true);
  root.traverse(o => {
    if (!o.userData.prop || o.userData.seatDone || !SEATABLE.test(o.userData.prop)) return;
    o.userData.seatDone = true;
    const s = seatOf(o); if (s) SEATS.push({ ...s, label: o.userData.prop });
  });
}

/**
 * Sit someone on whichever seat is nearest (x, z): the usual call from a scene ("Wren on the stool by the table").
 * On a sofa or bench, (x, z) also picks where along it they sit. Warns (and the audit flags it) if nothing is near.
 */
export function sitNear(actor, scene, x, z, { anim = 'sit', within = 1.2, face } = {}) {
  collectSeats(scene);
  let best = null, bd = within;
  for (const s of SEATS) {
    const f = [Math.sin(s.yaw), Math.cos(s.yaw)], side = [-f[1], f[0]];
    const along = (x - s.cx) * side[0] + (z - s.cz) * side[1], clamped = Math.max(-s.half, Math.min(s.half, along));
    const d = Math.hypot(x - (s.cx + side[0] * clamped), z - (s.cz + side[1] * clamped));
    if (d < bd) { bd = d; best = place(s, along); }
  }
  if (!best) {
    // nothing to sit on: say so (the audit will flag them standing), but leave them where the scene meant them to be
    console.warn(`sitNear: no seat within ${within} m of ${x.toFixed(2)}, ${z.toFixed(2)} for ${actor.name}`);
    actor.halt('idle'); actor.position.set(x, actor.position.y, z); return null;
  }
  // a stool has no front: turn to face what the scene says (a table, a person)
  if (face && !best.hasBack) best = place({ ...best, yaw: Math.atan2(face[0] - best.cx, face[1] - best.cz) }, best.along);
  return sitOn(actor, best, { anim });
}

/** Sit someone on a piece of furniture (or at a seat from seatOf/seatAt). Returns the seat used. */
export function sitOn(actor, objOrSeat, { along = 0, front, anim = 'sit' } = {}) {
  const s = objOrSeat.isObject3D ? seatOf(objOrSeat, { along, front }) : objOrSeat;
  if (s?.h !== undefined && Math.abs(s.h - RIG.seatHeight) > 0.15) console.warn(`sitOn: ${actor.name || 'someone'}'s seat (${s.label || 'seat'}) is ${(s.h * 100).toFixed(0)} cm high; the sitting clip suits ~46 cm, so their feet won't meet the floor`);
  if (!s) { console.warn('sitOn: no seat found on', objOrSeat.userData?.prop || objOrSeat.name); return null; }
  actor.halt(anim);
  actor.fixedY = true; actor.seated = s.h !== undefined ? { ...s, floor: s.y - s.h } : s; // the floor under the seat: feet are planted on it
  actor.position.set(s.x + Math.sin(s.yaw) * RIG.seatBack, s.y - RIG.seatHeight, s.z + Math.cos(s.yaw) * RIG.seatBack);
  actor.setYaw(s.yaw);
  actor.play(anim, 0.3); actor.rest = anim;
  return s;
}

/** Stand back up from a seat: on your feet a step in front of it, height following the floor again. */
export function standUp(actor, world) {
  const s = actor.seated; actor.seated = null; actor.fixedY = false;
  if (s) { const k = RIG.seatBack + 0.15; actor.position.set(s.x + Math.sin(s.yaw) * k, world ? world.heightAt(s.x, s.z, s.y) : actor.position.y, s.z + Math.cos(s.yaw) * k); }
  actor.rest = 'idle'; actor.play('idle', 0.3);
}

/**
 * A seat inside a big modelled set (a train bench, a balcony row) where there's no separate object to read:
 * look straight down at the contact point (x, z) from `from` metres up and take the first surface as the seat.
 */
export function seatAt(scene, x, z, yaw, { from = 0.9, floor = 0 } = {}) {
  const ray = new THREE.Raycaster(new THREE.Vector3(x, floor + from, z), new THREE.Vector3(0, -1, 0), 0, from);
  const meshes = []; scene.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && o.visible) meshes.push(o); });
  const h = ray.intersectObjects(meshes, false)[0];
  return { x, y: h ? h.point.y : floor + RIG.seatHeight, z, yaw, hasBack: true };
}

/**
 * Collision for a placed prop, taken from its own shape: the footprint of its model (in its own rotation), padded a
 * little, as a world solid. Use it for every piece of furniture a person could otherwise walk through.
 */
export function solidFor(world, obj, { pad = 0.03, h, tag } = {}) {
  let root = obj; while (root.parent) root = root.parent; root.updateMatrixWorld(true);
  // world position and heading (props inside a moved group, like the train, still get collision in the right place)
  const wp = obj.getWorldPosition(new THREE.Vector3()), yaw = new THREE.Euler().setFromQuaternion(obj.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y;
  const inv = new THREE.Matrix4().makeRotationY(-yaw), box = new THREE.Box3(), v = new THREE.Vector3();
  // the bounding box in the prop's own heading: rotate world-space vertices back by its yaw
  obj.traverse(m => {
    if (!m.isMesh) return; const P = m.geometry.attributes.position;
    for (let i = 0; i < P.count; i += Math.max(1, (P.count / 600) | 0)) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld).sub(wp).applyMatrix4(inv); box.expandByPoint(v); }
  });
  if (box.isEmpty()) return null;
  const c = box.getCenter(new THREE.Vector3()).applyMatrix4(new THREE.Matrix4().makeRotationY(yaw)), s = box.getSize(new THREE.Vector3());
  return world.solid(wp.x + c.x, wp.z + c.z, s.x + pad * 2, s.z + pad * 2, { ry: yaw, h: h ?? s.y, y: wp.y + box.min.y, tag: tag || obj.userData.prop });
}

/**
 * Rest a prop on whatever is under it (a mantel, a console, a table) instead of a typed-in height: look straight
 * down through its footprint from above and put its lowest point on the highest surface found. `within` limits
 * the search to scenery under `root`.
 */
export function restOn(obj, root, { from = 3 } = {}) {
  root.updateMatrixWorld(true); obj.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(obj), own = new Set(); obj.traverse(o => own.add(o));
  const meshes = []; root.traverse(o => { if (o.isMesh && !own.has(o) && !o.isSkinnedMesh && o.visible) meshes.push(o); });
  const ray = new THREE.Raycaster(); let top = -Infinity;
  for (const [fx, fz] of [[0.5, 0.5], [0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]]) {
    ray.set(new THREE.Vector3(b.min.x + (b.max.x - b.min.x) * fx, b.min.y + from, b.min.z + (b.max.z - b.min.z) * fz), new THREE.Vector3(0, -1, 0)); ray.far = from + 2;
    const h = ray.intersectObjects(meshes, false).find(x => x.point.y < b.max.y + from - 0.01);
    if (h) top = Math.max(top, h.point.y);
  }
  if (top === -Infinity) return obj;
  obj.position.y += top - b.min.y;
  return obj;
}
