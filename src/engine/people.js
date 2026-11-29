import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { loadGLTF } from './assets.js';

/**
 * Builds people from Quaternius parts (CC0) that share one skeleton:
 *   base body (head, eyes, brows) + outfit + hair, then recoloured per person.
 * Animations from the Universal Animation Library bind by bone name.
 */
const Q = 'chars/q/';
export const CLIPS = {};
const ALIAS = {
  idle: 'Idle_Loop', talk: 'Idle_Talking_Loop', walk: 'Walk_Loop', walkFormal: 'Walk_Formal_Loop', jog: 'Jog_Fwd_Loop', run: 'Sprint_Loop',
  sit: 'Sitting_Idle_Loop', sitTalk: 'Sitting_Talking_Loop', sitDown: 'Sitting_Enter', standUp: 'Sitting_Exit', interact: 'Interact', pickUp: 'PickUp_Table',
  foldArms: 'Idle_FoldArms_Loop', no: 'Idle_No_Loop', yes: 'Yes', lantern: 'Idle_Lantern_Loop', consume: 'Consume', carry: 'Walk_Carry_Loop',
  crouch: 'Crouch_Idle_Loop', crouchWalk: 'Crouch_Fwd_Loop', death: 'Death01', hitChest: 'Hit_Chest', push: 'Push_Loop', rail: 'Idle_Rail_Loop', railCall: 'Idle_Rail_Call',
  kneel: 'Fixing_Kneeling', torch: 'Idle_Torch_Loop', lay: 'LayToIdle', phone: 'Idle_TalkingPhone_Loop',
};

export async function loadClips() {
  for (const f of ['UAL1_Standard.glb', 'UAL2_Standard.glb']) {
    const g = await loadGLTF(Q + 'anim/' + f);
    for (const c of g.animations) CLIPS[c.name] = c;
  }
  for (const [k, v] of Object.entries(ALIAS)) if (CLIPS[v]) CLIPS[k] = CLIPS[v];
  // the clips are authored in place (root motion disabled), so movement is ours
}

/** Palette of believable District 12 cloth colours: faded, dusty, coal-stained. */
export const SEAM = [0x6b6455, 0x575f63, 0x6e5a48, 0x4d4f46, 0x7a7262, 0x5c4f45, 0x63605a, 0x4a5357, 0x80776a, 0x5d6650];
export const MERCHANT = [0x7d6b56, 0x5f6b7a, 0x7a5f5a, 0x6c7564, 0x8a7a63];
export const SKIN = [0xf0c8a8, 0xd9a882, 0xc08a66, 0x9a6a4c, 0x7a5038, 0xe8b996];
export const HAIR = [0x1d1612, 0x2b1d14, 0x3a2a1c, 0x4f3a26, 0x6b5136, 0x14110f, 0x8a6a45];

/** Keep only the triangles of the base body that belong to the head and neck; clothing supplies the rest. */
const headCache = new Map();
function headOnly(mesh) {
  const key = mesh.geometry.uuid;
  if (headCache.has(key)) return headCache.get(key);
  const keep = new Set();
  mesh.skeleton.bones.forEach((b, i) => {
    let p = b; while (p) { if (p.name === 'Head' || p.name === 'neck_01') { keep.add(i); break; } p = p.parent; }
  });
  const g = mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const top = v => { let best = 0, w = -1; for (let k = 0; k < 4; k++) { const ww = sw.getComponent(v, k); if (ww > w) { w = ww; best = si.getComponent(v, k); } } return best; };
  const idx = g.index.array, out = [];
  for (let t = 0; t < idx.length; t += 3) if (keep.has(top(idx[t])) && keep.has(top(idx[t + 1])) && keep.has(top(idx[t + 2]))) out.push(idx[t], idx[t + 1], idx[t + 2]);
  const ng = g.clone(); ng.setIndex(out);
  headCache.set(key, ng);
  return ng;
}

/** Greyscale copy of a cloth texture so any colour can be multiplied in without the original hue fighting it. */
const greyCache = new Map();
function greyMap(tex) {
  if (!tex?.image) return tex;
  if (greyCache.has(tex.uuid)) return greyCache.get(tex.uuid);
  const img = tex.image, c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), a = d.data;
  for (let i = 0; i < a.length; i += 4) { const l = Math.min(255, (0.3 * a[i] + 0.59 * a[i + 1] + 0.11 * a[i + 2]) * 1.35 + 18); a[i] = a[i + 1] = a[i + 2] = l; }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.flipY = tex.flipY; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.channel = tex.channel;
  greyCache.set(tex.uuid, t);
  return t;
}

function toPhysical(m, kind) {
  const p = new THREE.MeshPhysicalMaterial({ map: m.map, normalMap: m.normalMap, roughnessMap: m.roughnessMap, metalnessMap: m.metalnessMap, aoMap: m.aoMap, color: m.color.clone(), metalness: 0 });
  if (m.normalScale) p.normalScale.copy(m.normalScale);
  if (kind === 'skin') { p.roughness = 0.5; p.sheen = 0.45; p.sheenRoughness = 0.45; p.sheenColor = new THREE.Color(1.0, 0.55, 0.42); }
  if (kind === 'cloth') { p.roughness = 0.92; p.sheen = 0.7; p.sheenRoughness = 0.8; p.sheenColor = m.color.clone().lerp(new THREE.Color(1, 1, 1), 0.35).multiplyScalar(0.6); }
  if (kind === 'hair') { p.roughness = 0.42; p.sheen = 0.8; p.sheenRoughness = 0.3; p.sheenColor = m.color.clone().multiplyScalar(1.6); p.clearcoat = 0.25; p.clearcoatRoughness = 0.4; }
  return p;
}

const partCache = new Map();
async function part(path) {
  if (!partCache.has(path)) partCache.set(path, loadGLTF(Q + path));
  return partCache.get(path);
}

/**
 * spec: { sex:'f'|'m', outfit:'Peasant'|'Ranger', hair:'Hair_Long'|..., cloth, cloth2, skin, hairColor, scale, height }
 * Returns an Object3D whose skinned meshes all share the base skeleton.
 */
export async function buildPerson(spec) {
  const sex = spec.sex === 'm' ? 'Male' : 'Female';
  const base = await part(`base/Superhero_${sex}_FullBody.gltf`);
  const root = SkeletonUtils.clone(base.scene);
  const bones = {}; root.traverse(o => { if (o.isBone) bones[o.name] = o; });
  let baseSkeleton; root.traverse(o => { if (o.isSkinnedMesh && !baseSkeleton) baseSkeleton = o.skeleton; });

  const attach = async (path, recolour) => {
    const g = await part(path);
    const c = SkeletonUtils.clone(g.scene);
    const meshes = []; c.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
    for (const m of meshes) {
      const sk = new THREE.Skeleton(m.skeleton.bones.map(b => bones[b.name] || b), m.skeleton.boneInverses);
      m.bind(sk, m.bindMatrix);
      m.material = recolour(m.material.clone(), m.name);
      root.add(m);
    }
  };

  // base body: show head/eyes/brows; the suit body becomes skin so hands and neck read correctly
  root.traverse(o => {
    if (!o.isMesh) return;
    o.material = o.material.clone();
    if (/superhero/i.test(o.name)) {
      o.material.map = null; o.material.color = new THREE.Color(spec.skin ?? SKIN[1]); o.material.roughness = 0.62;
      o.geometry = headOnly(o);
    }
    if (/Eyebrows/.test(o.name)) o.material.color = new THREE.Color(spec.hairColor ?? HAIR[0]);
  });
  await attach(`outfits/${sex}_${spec.outfit || 'Peasant'}.gltf`, (mat, name) => {
    if (/Regular/.test(mat.name)) { mat.map = null; mat.color = new THREE.Color(spec.skin ?? SKIN[1]); return mat; }
    // tint cloth: multiply the base texture toward the chosen colour, keeping its detail
    const col = /Legs|Feet/.test(name) ? (spec.cloth2 ?? spec.cloth) : spec.cloth;
    if (col !== undefined) { mat.map = greyMap(mat.map); mat.color = new THREE.Color(col).multiplyScalar(spec.uniform ? 1.05 : 1.75); }
    mat.roughness = 0.95; mat.metalness = 0;
    return mat;
  });
  if (spec.hair) await attach(`hair/${spec.hair}.gltf`, mat => { mat.color = new THREE.Color(spec.hairColor ?? HAIR[0]).multiplyScalar(1.5); return mat; });

  // physical materials: skin glows faintly where light grazes it, cloth has a soft sheen, hair a highlight
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
    const m = o.material, name = o.name + ' ' + (m.name || '');
    const kind = /Eyes/i.test(name) ? null : /Hair|Eyebrow/i.test(name) ? 'hair' : (/superhero/i.test(o.name) || /Regular/.test(m.name || '')) ? 'skin' : 'cloth';
    if (kind) o.material = toPhysical(m, kind);
  });
  const s = spec.scale ?? 1;
  root.scale.set(s, s * (spec.height ?? 1), s);
  return { object: root, skeleton: baseSkeleton };
}
