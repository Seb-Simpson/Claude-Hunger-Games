import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { loadGLTF } from './assets.js';
import { MeshoptSimplifier } from 'meshoptimizer/meshopt_simplifier.module.js';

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

/**
 * Triangle filters by skinning: each triangle belongs to the bone that weighs most on its vertices. Used to keep only
 * the head and neck of the base body (clothing supplies the rest), to take bare hands from the base body, and to cut
 * the leather gloves off outfits that have them (nobody in the Seam wears gloves to the reaping).
 */
const subCache = new Map();
const under = (b, names) => { for (let p = b; p; p = p.parent) if (names.includes(p.name)) return true; return false; };
function filterTris(mesh, roots, keepInside, tag) {
  const key = mesh.geometry.uuid + tag;
  if (subCache.has(key)) return subCache.get(key);
  const inside = new Set(); mesh.skeleton.bones.forEach((b, i) => { if (under(b, roots)) inside.add(i); });
  const g = mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const top = v => { let best = 0, w = -1; for (let k = 0; k < 4; k++) { const ww = sw.getComponent(v, k); if (ww > w) { w = ww; best = si.getComponent(v, k); } } return best; };
  const idx = g.index ? g.index.array : [...Array(g.attributes.position.count).keys()], out = [];
  for (let t = 0; t < idx.length; t += 3) {
    const n = inside.has(top(idx[t])) + inside.has(top(idx[t + 1])) + inside.has(top(idx[t + 2]));
    if (keepInside ? n > 0 : n < 3) out.push(idx[t], idx[t + 1], idx[t + 2]);
  }
  const ng = g.clone(); ng.setIndex(out); ng.userData.tris = out.length / 3;
  subCache.set(key, ng);
  return ng;
}
const headOnly = m => filterTris(m, ['Head', 'neck_01'], true, 'head');
const handsOnly = m => filterTris(m, ['hand_l', 'hand_r'], true, 'hands');
const withoutHands = m => filterTris(m, ['hand_l', 'hand_r'], false, 'nohands');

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
 * spec: { sex:'f'|'m', outfit:'Peasant'|'Ranger', hair:'Hair_Long'|..., cloth, cloth2, skin, hairColor, scale, height,
 *         hero (full detail + physical materials), lod (0..1 triangle ratio for crowd members) }
 *
 * Performance: each person is ONE skinned mesh with five material groups (skin, cloth, hair, brows, eyes) on one
 * skeleton. Parts are merged once per body/outfit/hair combination and the geometry is shared by everyone with
 * that combination; only a small colour attribute (cloth tints) is per person.
 */
const mergedCache = new Map();
const SLOTS = ['skin', 'cloth', 'hair', 'brows', 'eyes'];

async function mergedParts(sex, outfit, hair, lod) {
  const key = [sex, outfit, hair, lod].join('|');
  if (mergedCache.has(key)) return mergedCache.get(key);
  const promise = (async () => {
    const base = await part(`base/Superhero_${sex}_FullBody.gltf`);
    const parts = [{ g: base }, { g: await part(`outfits/${sex}_${outfit}.gltf`) }];
    if (hair) parts.push({ g: await part(`hair/${hair}.gltf`) });
    let baseMesh; base.scene.traverse(o => { if (o.isSkinnedMesh && /superhero/i.test(o.name)) baseMesh = o; });
    base.scene.updateMatrixWorld(true);
    const baseBones = baseMesh.skeleton.bones, byName = new Map(baseBones.map((b, i) => [b.name, i]));
    const baseBindInv = baseMesh.bindMatrix.clone().invert();
    const pieces = { skin: [], cloth: [], hair: [], brows: [], eyes: [] }, maps = {};
    let needHands = false;
    for (const { g } of parts) {
      g.scene.updateMatrixWorld(true);
      g.scene.traverse(m => {
        if (!m.isSkinnedMesh) return;
        const name = m.name + ' ' + (m.material.name || '');
        const slot = /Eyes/i.test(name) ? 'eyes' : /Eyebrow/i.test(name) ? 'brows' : /Hair/i.test(name) ? 'hair' : (/superhero/i.test(m.name) || /Regular/.test(m.material.name || '')) ? 'skin' : 'cloth';
        let geo = /superhero/i.test(m.name) ? headOnly(m) : m.geometry;
        // gloves: cut the hand part off any cloth mesh, and take bare hands from the base body instead
        if (slot === 'cloth') { const cut = withoutHands(m); if (cut.userData.tris < (m.geometry.index ? m.geometry.index.count / 3 : 0)) { geo = cut; needHands = true; } }
        if (slot === 'cloth' && !maps.cloth) maps.cloth = { map: m.material.map, normalMap: m.material.normalMap };
        if (slot === 'hair' && !maps.hair) maps.hair = { map: m.material.map, normalMap: m.material.normalMap };
        if (slot === 'eyes' && !maps.eyes) maps.eyes = { map: m.material.map };
        const legs = /Legs|Feet/.test(m.name);
        pieces[slot].push({ geo, mesh: m, legs, M: baseBindInv.clone().multiply(m.bindMatrix), remap: m.skeleton.bones.map(b => byName.get(b.name) ?? 0) });
      });
    }
    if (needHands) pieces.skin.push({ geo: handsOnly(baseMesh), mesh: baseMesh, legs: false, M: new THREE.Matrix4(), remap: baseBones.map((b, i) => i) });
    // build one geometry: compacted vertices, transformed into the base body's bind space, groups by slot
    const pos = [], nor = [], uv = [], si = [], sw = [], legs = [], index = [], groups = [];
    const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
    for (const slot of SLOTS) {
      const start = index.length;
      for (const pc of pieces[slot]) {
        const g = pc.geo, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
        const src = g.index ? g.index.array : [...Array(P.count).keys()];
        nm.getNormalMatrix(pc.M);
        const map = new Map(); // old vertex -> new vertex (drop anything no triangle uses)
        for (const old of src) {
          let nv = map.get(old);
          if (nv === undefined) {
            nv = pos.length / 3; map.set(old, nv);
            v.fromBufferAttribute(P, old).applyMatrix4(pc.M); pos.push(v.x, v.y, v.z);
            if (N) { n.fromBufferAttribute(N, old).applyMatrix3(nm).normalize(); nor.push(n.x, n.y, n.z); } else nor.push(0, 1, 0);
            uv.push(U ? U.getX(old) : 0, U ? U.getY(old) : 0);
            for (let k = 0; k < 4; k++) { si.push(pc.remap[SI.getComponent(old, k)]); sw.push(SW.getComponent(old, k)); }
            legs.push(pc.legs ? 1 : 0);
          }
          index.push(nv);
        }
      }
      groups.push({ slot, start, count: index.length - start });
    }
    let geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    geo.setIndex(index);
    // crowd members: fewer triangles per slot (attributes stay, only the index shrinks)
    if (lod < 1) {
      await MeshoptSimplifier.ready;
      const P = new Float32Array(pos), out = [], ng = [];
      for (const gr of groups) {
        // Only weld duplicates on the same material with the same bone influences.
        const seen = new Map(), canonical = new Map();
        const welded = index.slice(gr.start, gr.start + gr.count).map(i => {
          if (canonical.has(i)) return canonical.get(i);
          const v = i * 3, w = i * 4;
          let key = `${Math.round(P[v] * 1e4)},${Math.round(P[v + 1] * 1e4)},${Math.round(P[v + 2] * 1e4)}`;
          for (let k = w; k < w + 4; k++) if (sw[k]) key += `|${si[k]}:${sw[k]}`;
          const original = seen.get(key) ?? i;
          seen.set(key, original); canonical.set(i, original);
          return original;
        });
        let res = welded;
        if (gr.count > 300) {
          // the simplifier needs a buffer of unique positions: compact, simplify, then map back
          const local = new Map(), back = [], uniq = [];
          const cidx = new Uint32Array(welded.map(i => { let l = local.get(i); if (l === undefined) { l = back.length; local.set(i, l); back.push(i); uniq.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); } return l; }));
          const target = Math.max(3, Math.floor(gr.count * lod / 3) * 3);
          const [r] = MeshoptSimplifier.simplify(cidx, new Float32Array(uniq), 3, target, lod < 0.2 ? 0.08 : 0.03, ['LockBorder']);
          res = Array.from(r, l => back[l]);
        }
        ng.push({ slot: gr.slot, start: out.length, count: res.length }); for (const x of res) out.push(x);
      }
      geo.setIndex(out); groups.length = 0; groups.push(...ng);
    }
    groups.forEach((gr, i) => geo.addGroup(gr.start, gr.count, i));
    geo.computeBoundingSphere();
    return { geo, legs: new Float32Array(legs), baseMesh, maps };
  })();
  mergedCache.set(key, promise);
  return promise;
}

export async function buildPerson(spec) {
  const sex = spec.sex === 'm' ? 'Male' : 'Female', outfit = spec.outfit || 'Peasant', hero = !!spec.hero, lod = hero ? 1 : (spec.lod ?? 0.45);
  const merged = await mergedParts(sex, outfit, spec.hair || null, lod);
  const base = await part(`base/Superhero_${sex}_FullBody.gltf`);
  const root = SkeletonUtils.clone(base.scene);
  let baseMesh; root.traverse(o => { if (o.isSkinnedMesh && /superhero/i.test(o.name)) baseMesh = o; });
  const skeleton = baseMesh.skeleton;
  const top = new THREE.Color(spec.cloth ?? 0x6b6455), bottom = new THREE.Color(spec.cloth2 ?? spec.cloth ?? 0x4d4f46);
  const skinC = new THREE.Color(spec.skin ?? SKIN[1]), hairC = new THREE.Color(spec.hairColor ?? HAIR[0]);
  const Mat = hero ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const mats = [
    new Mat({ name: 'skin', color: skinC, roughness: 0.55 }),
    new Mat({ name: 'cloth', map: !spec.uniform && merged.maps.cloth?.map ? greyMap(merged.maps.cloth.map) : null, normalMap: merged.maps.cloth?.normalMap ?? null, vertexColors: true, color: new THREE.Color(1, 1, 1).multiplyScalar(spec.uniform ? 1.05 : hero ? 1.75 : 2.1), roughness: 0.93 }),
    new Mat({ name: 'hair', map: merged.maps.hair?.map ?? null, normalMap: merged.maps.hair?.normalMap ?? null, color: hairC.clone().multiplyScalar(1.5), roughness: 0.45 }),
    new Mat({ name: 'brows', color: hairC, roughness: 0.6 }),
    new Mat({ name: 'eyes', map: merged.maps.eyes?.map ?? null, roughness: 0.25 }),
  ];
  if (hero) {
    Object.assign(mats[0], { sheen: 0.45, sheenRoughness: 0.45 }); mats[0].sheenColor = new THREE.Color(1.0, 0.55, 0.42);
    Object.assign(mats[1], { sheen: 0.7, sheenRoughness: 0.8 }); mats[1].sheenColor = top.clone().lerp(new THREE.Color(1, 1, 1), 0.35).multiplyScalar(0.6);
    Object.assign(mats[2], { sheen: 0.8, sheenRoughness: 0.3, clearcoat: 0.25, clearcoatRoughness: 0.4 }); mats[2].sheenColor = hairC.clone().multiplyScalar(1.6);
  }
  /** A skinned mesh on this person's skeleton from a merged body. single: every part's colour baked into the vertex
   *  colours under one material (one draw instead of five, no cloth or hair texture). */
  const make = (m, single, name) => {
    const geo = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) geo.setAttribute(k, m.geo.attributes[k]);
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(m.legs.length * 3), 3));
    geo.setIndex(m.geo.index); geo.groups = m.geo.groups; geo.boundingSphere = m.geo.boundingSphere;
    if (single) {
      const part = new Uint8Array(m.legs.length), idx = geo.index.array; // 0 skin, 1 cloth, 2 hair, 3 brows, 4 eyes
      for (const gr of geo.groups) for (let i = gr.start; i < gr.start + gr.count; i++) part[idx[i]] = gr.materialIndex;
      geo.groups = []; geo.userData.part = part;
    }
    paint(geo, m.legs, top, bottom, { skin: skinC, hair: hairC });
    const mesh = new THREE.SkinnedMesh(geo, single ? new THREE.MeshStandardMaterial({ name: 'person', vertexColors: true, roughness: 0.85 }) : mats);
    mesh.name = name;
    baseMesh.parent.add(mesh);
    mesh.position.copy(baseMesh.position); mesh.quaternion.copy(baseMesh.quaternion); mesh.scale.copy(baseMesh.scale);
    mesh.bind(skeleton, baseMesh.bindMatrix);
    mesh.castShadow = spec.castShadow ?? hero; mesh.receiveShadow = true;
    // cull people who are off screen: the bind-pose sphere, padded for arms and legs in motion
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    mesh.boundingSphere = geo.boundingSphere.clone(); mesh.boundingSphere.radius *= 1.45;
    mesh.userData.legs = m.legs;
    return mesh;
  };
  const mesh = make(merged, false, 'person');
  // a crowd member gets a second, light body for when they're far from the camera (Game.update swaps them by
  // distance): full materials and detail up close, a third of the triangles and one draw further away
  let far = null;
  if (!hero && lod <= 0.5 && !spec.keepGroups) {
    far = make(await mergedParts(sex, outfit, spec.hair || null, 0.25), true, 'person_far');
    far.visible = false; root.userData.lodPair = { near: mesh, far, isFar: false };
  }
  // drop the original part meshes; the merged mesh replaces them
  const old = []; root.traverse(o => { if (o.isMesh && o !== mesh && o !== far) old.push(o); }); for (const o of old) o.parent.remove(o);
  const s = spec.scale ?? 1;
  root.scale.set(s, s * (spec.height ?? 1), s);
  return { object: root, skeleton, mesh };
}

/** Vertex colours: cloth top and legs (one material covers the whole outfit); on a one-material body, the rest too. */
function paint(geo, legs, top, bottom, { skin, hair } = {}) {
  const a = geo.attributes.color, part = geo.userData.part, eyes = new THREE.Color(0x2a2420);
  for (let i = 0; i < legs.length; i++) {
    const p = part ? part[i] : 1;
    if (p !== 1 && !skin) continue; // recolouring clothes only: leave skin and hair alone
    const c = p === 1 ? (legs[i] ? bottom : top) : p === 0 ? skin : p === 4 ? eyes : hair;
    a.setXYZ(i, c.r, c.g, c.b);
  }
  a.needsUpdate = true;
}

/** Change someone's clothes colour after they've been built (e.g. putting on the blue dress). */
export function recolourCloth(object, top, bottom = top) {
  const t = new THREE.Color(top), b = new THREE.Color(bottom);
  object.traverse(o => { if (o.name === 'person' || o.name === 'person_far') paint(o.geometry, o.userData.legs, t, b); });
  let mesh; object.traverse(o => { if (o.name === 'person') mesh = o; });
  const cloth = Array.isArray(mesh?.material) ? mesh.material[1] : null; if (cloth?.sheenColor) cloth.sheenColor = t.clone().lerp(new THREE.Color(1, 1, 1), 0.35).multiplyScalar(0.6);
}
