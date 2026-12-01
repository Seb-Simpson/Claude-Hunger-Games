import * as THREE from 'three';
import { buildPerson, CLIPS } from './people.js';
import { MeshoptSimplifier } from 'meshoptimizer/meshopt_simplifier.module.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Large crowds. A handful of people are posed with real animation clips, then "baked": their skinned meshes are
 * frozen into static geometry split into cloth / skin / hair. Each baked pose becomes an InstancedMesh, so
 * hundreds of people cost a few dozen draw calls. Per-instance colour gives every person their own clothes,
 * skin and hair; per-frame bobbing and swaying keeps them alive.
 */
const v = new THREE.Vector3();

/** Reduce a geometry to roughly `ratio` of its triangles (people far away don't need fingers). */
function simplify(geo, ratio) {
  if (ratio >= 1 || !geo.index) return geo;
  const idx = new Uint32Array(geo.index.array), pos = new Float32Array(geo.attributes.position.array);
  const target = Math.max(60, Math.floor(idx.length * ratio / 3) * 3);
  const [out] = MeshoptSimplifier.simplify(idx, pos, 3, target, 0.02, ['LockBorder']);
  const g = geo.clone(); g.setIndex(new THREE.BufferAttribute(out, 1)); return g;
}

async function bake(spec, clip, t, detail = 0.3, ratio = 1) {
  const { object, mesh } = await buildPerson({ ...spec, scale: 1, height: 1, lod: detail, keepGroups: true });
  const mixer = new THREE.AnimationMixer(object);
  const a = mixer.clipAction(CLIPS[clip] || CLIPS.idle); a.play(); mixer.setTime(t * (a.getClip().duration || 1));
  object.updateMatrixWorld(true); mesh.skeleton.update();
  const g = mesh.geometry, P = g.attributes.position, idx = g.index.array;
  // five parts, each its own colour per person: top, legs (a two-tone outfit reads as clothes, one colour as a
  // mannequin), skin, hair and brows, and the eyes (kept dark so a face has a face)
  const parts = { cloth: [], legs: [], skin: [], hair: [], eyes: [] }, legsFlag = mesh.userData.legs;
  for (const gr of g.groups) {
    const slot = mesh.material[gr.materialIndex].name;
    const base = slot === 'cloth' ? 'cloth' : (slot === 'hair' || slot === 'brows') ? 'hair' : slot === 'eyes' ? 'eyes' : 'skin';
    const outs = { cloth: [], legs: [], skin: [], hair: [], eyes: [] };
    for (let k = 0; k < gr.count; k += 3) {
      const kind = base === 'cloth' && legsFlag?.[idx[gr.start + k]] ? 'legs' : base;
      for (let j = 0; j < 3; j++) { const i = idx[gr.start + k + j]; v.fromBufferAttribute(P, i); mesh.applyBoneTransform(i, v); v.applyMatrix4(mesh.matrixWorld); outs[kind].push(v.x, v.y, v.z); }
    }
    for (const [kind, arr] of Object.entries(outs)) if (arr.length) parts[kind].push(new Float32Array(arr));
  }
  const merged = {};
  for (const [k, list] of Object.entries(parts)) {
    if (!list.length) continue;
    const n = list.reduce((s2, a2) => s2 + a2.length, 0), arr = new Float32Array(n); let o = 0; for (const a2 of list) { arr.set(a2, o); o += a2.length; }
    let geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    if (ratio < 1) { geo = simplify(mergeVertices(geo, 1e-4), ratio); }
    geo.computeVertexNormals();
    merged[k] = geo;
  }
  return merged;
}

/**
 * @param templates [{spec, clip, t}] poses to bake
 * @param people [{x, z, yaw, template, cloth, skin, hair, scale, energy}] where everyone stands
 */
/** ratio < 1 simplifies the baked bodies (stands seen from the avenue: a quarter of the triangles reads the same). */
export async function bakedCrowd(templates, people, { cast = false, detail = 0.15, ratio = 1 } = {}) {
  await MeshoptSimplifier.ready;
  const group = new THREE.Group();
  const mats = {
    cloth: new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0.05 }),
    legs: new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0.03 }),
    eyes: new THREE.MeshStandardMaterial({ color: 0x241c18, roughness: 0.3 }),
    skin: new THREE.MeshStandardMaterial({ roughness: 0.6 }),
    hair: new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.1 }),
  };
  const batches = [];
  for (let ti = 0; ti < templates.length; ti++) {
    const t = templates[ti], geos = await bake(t.spec, t.clip, t.t, detail, ratio);
    const mine = people.filter(p => p.template === ti);
    if (!mine.length) continue;
    const meshes = {};
    for (const [k, geo] of Object.entries(geos)) {
      const im = new THREE.InstancedMesh(geo, mats[k], mine.length); im.castShadow = cast; im.receiveShadow = true;
      if (k !== 'eyes') mine.forEach((p, i) => im.setColorAt(i, new THREE.Color(k === 'cloth' ? p.cloth : k === 'legs' ? (p.cloth2 ?? new THREE.Color(p.cloth).multiplyScalar(0.55).getHex()) : k === 'skin' ? p.skin : p.hair)));
      group.add(im); meshes[k] = im;
    }
    batches.push({ meshes, people: mine });
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
  let time = 0;
  const update = (dt, excitement = 1) => {
    time += dt;
    for (const b of batches) {
      b.people.forEach((pp, i) => {
        const ph = pp.phase ??= Math.random() * 10, en = (pp.energy ?? 1) * excitement;
        const bounce = Math.max(0, Math.sin(time * (5 + (ph % 2)) + ph)) * 0.09 * en;
        e.set(Math.sin(time * 1.3 + ph) * 0.05 * en, pp.yaw + Math.sin(time * 0.9 + ph) * 0.18 * en, Math.sin(time * 1.7 + ph) * 0.05 * en);
        m4.compose(p.set(pp.x, (pp.y ?? 0) + bounce, pp.z), q.setFromEuler(e), s.setScalar(pp.scale ?? 1));
        for (const im of Object.values(b.meshes)) im.setMatrixAt(i, m4);
      });
      for (const im of Object.values(b.meshes)) im.instanceMatrix.needsUpdate = true;
    }
  };
  update(0);
  return { group, update };
}

/** Hand-painted placards people hold up: names, hearts, the district number. */
export function placards(texts, items) {
  const cols = 4, rows = Math.ceil(texts.length / cols), W = 256, H = 160;
  const c = document.createElement('canvas'); c.width = cols * W; c.height = rows * H; const g = c.getContext('2d');
  const bgs = ['#ffffff', '#ffe36e', '#ff7ab8', '#7ff2e6', '#c6a6ff', '#ffb36b'];
  texts.forEach((txt, i) => {
    const x = (i % cols) * W, y = Math.floor(i / cols) * H;
    g.fillStyle = bgs[i % bgs.length]; g.fillRect(x + 6, y + 6, W - 12, H - 12);
    g.strokeStyle = '#c0102c'; g.lineWidth = 6; g.strokeRect(x + 12, y + 12, W - 24, H - 24);
    g.fillStyle = i % 3 ? '#b0102c' : '#1e1450'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const lines = txt.split('\n'); lines.forEach((ln, k) => { g.font = `800 ${lines.length > 1 ? 40 : 52}px "Barlow Condensed", Arial`; g.fillText(ln, x + W / 2, y + H / 2 + (k - (lines.length - 1) / 2) * 44); });
  });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(0.75, 0.47);
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, side: THREE.DoubleSide });
  // one InstancedMesh per sign face so each can show a different cell of the atlas
  const group = new THREE.Group(), meshes = [];
  texts.forEach((_, i) => {
    const mine = items.filter(it => it.sign === i); if (!mine.length) return;
    const gg = geo.clone(), uv = gg.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, ((i % cols) + uv.getX(k)) / cols, 1 - (Math.floor(i / cols) + 1 - uv.getY(k)) / rows);
    const im = new THREE.InstancedMesh(gg, mat, mine.length); group.add(im); meshes.push({ im, items: mine });
  });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
  let time = 0;
  const update = dt => {
    time += dt;
    for (const { im, items: its } of meshes) {
      its.forEach((it, k) => { const ph = it.phase ??= Math.random() * 10; m4.compose(p.set(it.x, it.y + Math.abs(Math.sin(time * 4 + ph)) * 0.18, it.z), q.setFromEuler(e.set(0, it.yaw, Math.sin(time * 2.2 + ph) * 0.2)), s); im.setMatrixAt(k, m4); });
      im.instanceMatrix.needsUpdate = true;
    }
  };
  update(0);
  return { group, update };
}
