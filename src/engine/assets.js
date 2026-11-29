import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

const BASE = import.meta.env.BASE_URL + 'assets/';
const gltfLoader = new GLTFLoader();
const texLoader = new THREE.TextureLoader();
const gltfCache = new Map();
const texCache = new Map();
const matCache = new Map();
let anisotropy = 8;

export function setAnisotropy(a) { anisotropy = a; }

export function loadGLTF(path) {
  if (!gltfCache.has(path)) gltfCache.set(path, gltfLoader.loadAsync(BASE + path));
  return gltfCache.get(path);
}

/** A Poly Haven prop as a ready-to-place clone with shadows enabled. */
export async function prop(name, { scale = 1, shadows = true } = {}) {
  const g = await loadGLTF(`models/${name}/${name}.gltf`);
  const o = g.scene.clone(true);
  o.scale.setScalar(scale);
  o.traverse(m => { if (m.isMesh) { m.castShadow = shadows; m.receiveShadow = true; } });
  return o;
}

export async function character(file) {
  const g = await loadGLTF(`chars/${file}`);
  const o = SkeletonUtils.clone(g.scene);
  o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; } });
  return { object: o, animations: g.animations };
}

function tex(path, srgb) {
  const key = path + srgb;
  if (!texCache.has(key)) {
    const t = texLoader.load(BASE + path);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = anisotropy;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    texCache.set(key, t);
  }
  return texCache.get(key);
}

/**
 * PBR material from a texture folder (diff / nor / arm). Geometry UVs are in metres,
 * so `size` is how many metres one tile of the texture covers.
 */
export function pbr(name, { size = 2, color = 0xffffff, roughness = 1, normal = 1, metalness = 0, side } = {}) {
  const key = [name, size, color, roughness, normal, metalness, side].join('|');
  if (matCache.has(key)) return matCache.get(key);
  const rep = 1 / size;
  const clone = t => { const c = t.clone(); c.repeat.set(rep, rep); return c; };
  const diff = clone(tex(`tex/${name}/diff.jpg`, true));
  const nor = clone(tex(`tex/${name}/nor.jpg`, false));
  const arm = clone(tex(`tex/${name}/arm.jpg`, false));
  const m = new THREE.MeshStandardMaterial({ map: diff, normalMap: nor, roughnessMap: arm, aoMap: arm, aoMapIntensity: 0.9, roughness, metalness, color });
  if (side !== undefined) m.side = side;
  m.normalScale.setScalar(normal);
  matCache.set(key, m);
  return m;
}

/** Plain material for things that don't need a texture (fabric, paint, glass). */
export function flat(color, { roughness = 0.9, metalness = 0, emissive, emissiveIntensity = 1, transparent, opacity = 1, side } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, emissiveIntensity, opacity });
  if (emissive !== undefined) m.emissive.set(emissive);
  if (transparent) m.transparent = true;
  if (side !== undefined) m.side = side;
  return m;
}

/** Box with UVs in metres on every face, so tiled textures keep a constant scale. */
export function boxGeo(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; // px nx py ny pz nz
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
    const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0], uv.getY(k) * dims[f][1]);
  }
  g.setAttribute('uv1', uv.clone());
  return g;
}

export function box(w, h, d, mat, { x = 0, y = 0, z = 0, ry = 0, cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(boxGeo(w, h, d), mat);
  m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = cast; m.receiveShadow = receive;
  return m;
}

/** Ground plane with metre UVs. */
export function plane(w, d, mat, { x = 0, y = 0, z = 0 } = {}) {
  const g = new THREE.PlaneGeometry(w, d);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * d);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.receiveShadow = true;
  return m;
}

/** Text painted onto a canvas texture, for signs, banners and screens. */
export function signTexture(lines, { w = 1024, h = 256, bg = '#2a2219', fg = '#e8dcc0', font = 'Cormorant Garamond', size = 120, border = true, weight = 600 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  // weathering
  for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`; g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 30, 1 + Math.random() * 2); }
  if (border) { g.strokeStyle = fg; g.globalAlpha = 0.55; g.lineWidth = h * 0.03; g.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h - h * 0.12); g.globalAlpha = 1; }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const arr = Array.isArray(lines) ? lines : [lines];
  arr.forEach((ln, i) => {
    const s = i === 0 ? size : size * 0.42;
    g.font = `${i === 0 ? weight : 500} ${s}px "${font}", Georgia, serif`;
    const y = arr.length === 1 ? h / 2 : h * (0.42 + i * 0.3);
    g.fillText(ln, w / 2, y);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = anisotropy;
  return t;
}

export { THREE };

const _b = new THREE.Box3(), _inv = new THREE.Matrix4();
/**
 * Rest an object on a surface: its lowest point goes to `y` (in its parent's space), and if `bounds`
 * {x0,x1,z0,z1} is given it's nudged so its footprint stays inside them. Call after adding to a parent.
 */
export function seat(o, y, bounds) {
  const parent = o.parent; parent?.updateMatrixWorld(true); o.updateMatrixWorld(true);
  _b.setFromObject(o);
  if (parent) _b.applyMatrix4(_inv.copy(parent.matrixWorld).invert());
  o.position.y += y - _b.min.y;
  if (bounds) {
    const m = 0.02;
    if (_b.min.x < bounds.x0 + m) o.position.x += bounds.x0 + m - _b.min.x; else if (_b.max.x > bounds.x1 - m) o.position.x -= _b.max.x - (bounds.x1 - m);
    if (_b.min.z < bounds.z0 + m) o.position.z += bounds.z0 + m - _b.min.z; else if (_b.max.z > bounds.z1 - m) o.position.z -= _b.max.z - (bounds.z1 - m);
  }
  return o;
}
/** Hang an object so its highest point touches `y` (ceilings). */
export function hang(o, y) {
  const parent = o.parent; parent?.updateMatrixWorld(true); o.updateMatrixWorld(true);
  _b.setFromObject(o); if (parent) _b.applyMatrix4(_inv.copy(parent.matrixWorld).invert());
  o.position.y += y - _b.max.y; return o;
}
