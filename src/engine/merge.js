import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { collectSeats } from './furniture.js';

/**
 * Merge every static, non-skinned mesh under `root` into one mesh per material.
 * Cuts thousands of draw calls down to a few dozen. Objects flagged userData.keep stay separate.
 */
const CELL = 40, _p = new THREE.Vector3();
export function mergeStatic(root) {
  collectSeats(root); // read the chairs and sofas before they're melted into one mesh
  if (globalThis.__noMerge) return new THREE.Group(); // QA runs keep objects separate so checks can name them
  root.updateMatrixWorld(true);
  const groups = new Map();
  const remove = [];
  root.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.userData.keep || Array.isArray(o.material)) return;
    let p = o.parent; while (p) { if (p.userData.keep) return; p = p.parent; }
    // one merged mesh per material per 40 m cell: big enough to keep draws low, small enough that what's off
    // screen (or behind the walls of the room you're in) can be skipped
    o.getWorldPosition(_p); const key = o.material.uuid + (o.castShadow ? 'c' : '') + '|' + Math.floor(_p.x / CELL) + ',' + Math.floor(_p.z / CELL);
    if (!groups.has(key)) groups.set(key, { mat: o.material, cast: o.castShadow, geos: [] });
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    const keep = ['position', 'normal', 'uv'];
    if (o.material.vertexColors) { keep.push('color'); if (!g.attributes.color) g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); }
    for (const name of Object.keys(g.attributes)) if (!keep.includes(name)) g.deleteAttribute(name);
    if (g.attributes.color && g.attributes.color.itemSize === 4) { // glTF RGBA → RGB so every piece matches
      const c = g.attributes.color, a = new Float32Array(c.count * 3);
      for (let i = 0; i < c.count; i++) { a[i * 3] = c.getX(i); a[i * 3 + 1] = c.getY(i); a[i * 3 + 2] = c.getZ(i); }
      g.setAttribute('color', new THREE.Float32BufferAttribute(a, 3));
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.morphAttributes = {};
    groups.get(key).geos.push(g);
    remove.push(o);
  });
  for (const o of remove) o.parent.remove(o);
  const out = new THREE.Group(); out.name = 'merged';
  for (const { mat, cast, geos } of groups.values()) {
    const merged = mergeGeometries(geos, false); if (!merged) continue;
    merged.computeBoundingSphere();
    const m = new THREE.Mesh(merged, mat); m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false;
    out.add(m);
  }
  root.add(out);
  // the root's own transform was baked in; reset children-only groups left behind are harmless
  out.matrix.copy(root.matrixWorld).invert(); out.matrixAutoUpdate = false;
  return out;
}
