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
export async function prop(name, { scale = 1, shadows = true, variant } = {}) {
  const g = await loadGLTF(`models/${name}/${name}.gltf`);
  const o = g.scene.clone(true);
  if (variant) {
    // library packs lay several variants side by side (plant_a, plant_b...): keep one, centred on the origin
    const keep = o.children.filter(c => c.name.endsWith('_' + variant));
    if (keep.length) {
      const x = keep[0].position.x, z = keep[0].position.z;
      for (const c of [...o.children]) if (!keep.includes(c)) o.remove(c);
      for (const c of keep) { c.position.x -= x; c.position.z -= z; }
    }
  }
  o.userData.prop = name;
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
  o.position.y += y - _b.max.y; o.userData.hung = true; return o;
}

/**
 * Assets modelled in Blender (tools/blender). Their materials are named, not stored:
 *   tex:<folder>:<tile>[:#tint]  ->  shared PBR material, with the baked AO vertex colour multiplied in
 *   flat:#hex[:roughness]        ->  plain material
 *   glass / lit                  ->  window glass / lamplit room behind a window
 */
/**
 * Oil paintings for gilt frames: dark varnished portraits of past mayors and Capitol officials,
 * and two landscapes (the District before the mines, the Capitol skyline). Painted procedurally.
 */
/** Capitol art (paint:10 and up): glossy candy pop, a stylised face in profile, halftone, gold leaf. No varnish. */
function capitolArt(n, c, r) {
  const W = (c.width = 640), H = (c.height = 360), g = c.getContext('2d');
  const pal = [['#ff3d9a', '#ffb347', '#2ee6c4', '#7a2bff', '#fff07a'], ['#2ee6c4', '#ff6fae', '#ffd34a', '#3a1a6a', '#ffffff'], ['#a77cff', '#ff8a5c', '#9cff57', '#1a1a3a', '#ffe0f0']][n % 3];
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, pal[0]); bg.addColorStop(1, pal[1]); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 7; i++) { g.fillStyle = pal[2 + (i % 3)]; g.globalAlpha = 0.55 + r() * 0.4; g.beginPath(); g.arc(r() * W, r() * H, 30 + r() * 110, 0, 7); g.fill(); }
  g.globalAlpha = 1;
  for (let y = 0; y < H; y += 9) for (let x = (y / 9) % 2 ? 4 : 0; x < W; x += 9) { g.fillStyle = 'rgba(255,255,255,0.13)'; g.beginPath(); g.arc(x, y, 1.2 + (x / W) * 2.2, 0, 7); g.fill(); }
  // a face in profile: brow, nose, lips, chin, with a tower of hair
  const cx = W * (0.36 + r() * 0.28), cy = H * 0.58;
  g.fillStyle = pal[3]; g.beginPath(); g.moveTo(cx - 90, H); g.lineTo(cx - 70, cy + 40); g.quadraticCurveTo(cx - 90, cy - 40, cx - 40, cy - 90); g.quadraticCurveTo(cx + 10, cy - 115, cx + 40, cy - 70);
  g.lineTo(cx + 48, cy - 35); g.lineTo(cx + 70, cy - 5); g.lineTo(cx + 50, cy + 5); g.quadraticCurveTo(cx + 60, cy + 20, cx + 45, cy + 30); g.quadraticCurveTo(cx + 55, cy + 45, cx + 35, cy + 60); g.lineTo(cx + 20, cy + 90); g.lineTo(cx + 30, H); g.fill();
  g.fillStyle = pal[4]; g.beginPath(); g.ellipse(cx - 30, cy - 150, 95, 75, -0.3, 0, 7); g.fill();
  g.fillStyle = pal[2]; g.beginPath(); g.ellipse(cx - 10, cy - 200, 50, 40, 0.4, 0, 7); g.fill();
  g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(cx + 18, cy - 50, 10, 5, 0, 0, 7); g.fill();
  g.fillStyle = '#ff1f6a'; g.beginPath(); g.ellipse(cx + 50, cy + 18, 9, 6, 0.2, 0, 7); g.fill();
  g.strokeStyle = '#e2b24c'; g.lineWidth = 10; g.strokeRect(14, 14, W - 28, H - 28);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function paintingTexture(n) {
  const c = document.createElement('canvas'); c.width = 384; c.height = 480; const g = c.getContext('2d');
  let s = n * 9301 + 49297; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  if (n >= 10) return capitolArt(n, c, r);
  const landscape = n === 3 || n === 4;
  if (landscape) { c.width = 576; c.height = 340; }
  const W = c.width, H = c.height;
  const bg = g.createLinearGradient(0, 0, 0, H);
  if (landscape) {
    const cap = n === 4;
    bg.addColorStop(0, cap ? '#c9a77a' : '#9fae9c'); bg.addColorStop(0.55, cap ? '#e8cfa0' : '#d7cfae'); bg.addColorStop(1, '#3d3a2a');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    if (cap) { // spires against a golden sky
      for (let i = 0; i < 26; i++) { const x = r() * W, w = 8 + r() * 26, h = 60 + r() * 170; g.fillStyle = `rgba(${90 + r() * 60},${80 + r() * 40},${90 + r() * 50},0.9)`; g.fillRect(x, H * 0.72 - h, w, h); g.beginPath(); g.moveTo(x, H * 0.72 - h); g.lineTo(x + w / 2, H * 0.72 - h - 30 - r() * 40); g.lineTo(x + w, H * 0.72 - h); g.fill(); }
    } else { // green hills, a river, a line of trees: the District before the coal
      for (let k = 0; k < 4; k++) { g.fillStyle = ['#6f7d5a', '#5c6c48', '#4c5a3a', '#3c4630'][k]; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 8) g.lineTo(x, H * (0.45 + k * 0.1) + Math.sin(x * 0.01 + k * 2 + n) * 18); g.lineTo(W, H); g.fill(); }
      g.strokeStyle = '#a9b5ac'; g.lineWidth = 6; g.beginPath(); g.moveTo(W * 0.2, H); g.quadraticCurveTo(W * 0.5, H * 0.7, W * 0.8, H * 0.62); g.stroke();
    }
    g.fillStyle = '#3d3a2a'; g.fillRect(0, H * 0.86, W, H * 0.14);
  } else {
    bg.addColorStop(0, '#2b2319'); bg.addColorStop(1, '#120e0a'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const halo = g.createRadialGradient(W / 2, H * 0.36, 10, W / 2, H * 0.4, W * 0.6); halo.addColorStop(0, 'rgba(120,90,55,0.55)'); halo.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = halo; g.fillRect(0, 0, W, H);
    const coat = ['#1d2230', '#2c2018', '#3a1a1c', '#1e2a22', '#2a2a2a'][n % 5], skin = ['#c49a7a', '#b88a6a', '#d0a888'][n % 3];
    g.fillStyle = coat; g.beginPath(); g.moveTo(W * 0.12, H); g.quadraticCurveTo(W * 0.18, H * 0.6, W * 0.5, H * 0.56); g.quadraticCurveTo(W * 0.82, H * 0.6, W * 0.88, H); g.fill();
    g.fillStyle = '#d9cfba'; g.beginPath(); g.moveTo(W * 0.44, H * 0.57); g.lineTo(W * 0.5, H * 0.7); g.lineTo(W * 0.56, H * 0.57); g.fill();
    g.fillStyle = skin; g.beginPath(); g.ellipse(W / 2, H * 0.4, W * 0.13, H * 0.13, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(W * 0.54, H * 0.42, W * 0.09, H * 0.12, 0, 0, 7); g.fill();
    g.fillStyle = ['#3a2a1a', '#8a8070', '#1a1410', '#5a4030'][n % 4]; g.beginPath(); g.ellipse(W / 2, H * 0.31, W * 0.14, H * 0.07, 0, Math.PI, 0); g.fill();
    if (n === 0) { g.fillStyle = '#b8935a'; g.font = '600 18px Georgia'; g.textAlign = 'center'; g.fillText('PRESIDENT', W / 2, H * 0.95); g.fillStyle = '#efe7da'; g.fillRect(W * 0.38, H * 0.28, W * 0.24, H * 0.05); }
  }
  // varnish: craquelure and darkened edges
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.08})`; g.fillRect(r() * W, r() * H, 1 + r() * 3, 1); }
  const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(20,10,0,0.55)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = anisotropy;
  return t;
}

const builtMats = new Map();
let glassMat;
function builtMaterial(name, coloured = true) {
  const key = name + (coloured ? '' : '|plain');
  if (builtMats.has(key)) return builtMats.get(key);
  let m;
  const parts = name.split(':');
  if (parts[0] === 'tex') {
    m = pbr(parts[1], { size: parseFloat(parts[2]) || 2, color: parts[3] ? new THREE.Color(parts[3]).getHex() : 0xffffff }).clone();
  } else if (parts[0] === 'flat') {
    m = new THREE.MeshStandardMaterial({ color: new THREE.Color(parts[1]), roughness: parts[2] ? parseFloat(parts[2]) : 0.85 });
  } else if (name === 'glass') {
    glassMat ??= new THREE.MeshPhysicalMaterial({ color: 0xa9bcbc, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.2, envMapIntensity: 0.35, clearcoat: 0.3, depthWrite: false });
    m = glassMat;
  } else if (name === 'lit') {
    m = new THREE.MeshStandardMaterial({ color: 0x3a2814, emissive: 0xffb860, emissiveIntensity: 1.1, roughness: 1 });
  } else if (name === 'carwindow') {
    // a carriage window seen from outside: dark glass with the sky in it and the lamplit room glowing behind
    m = new THREE.MeshPhysicalMaterial({ color: 0x1b2024, roughness: 0.04, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.03, emissive: 0x4a2a14, emissiveIntensity: 0.55, envMapIntensity: 1.4 });
  } else if (name === 'glow') {
    // Capitol light fittings: cold white, too bright
    m = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6fb, emissiveIntensity: 1.3, roughness: 0.6 });
  } else if (name === 'day') {
    m = new THREE.MeshStandardMaterial({ color: 0xdfe6ea, emissive: 0xd8dfe3, emissiveIntensity: 1.5, roughness: 1 });
  } else if (parts[0] === 'fabric') {
    // fabric:<cotton|ticking|quilt|wool>:<tile metres>:#hex — woven cloth drawn procedurally (any colour, no hue
    // baked into a photo texture to fight the tint), with a matching weave normal map and a soft sheen
    const { map, normalMap } = fabricTextures(parts[1], parts[3] || '#8a8a8a');
    const rep = 1 / (parseFloat(parts[2]) || 0.5);
    for (const t of [map, normalMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = anisotropy; }
    m = new THREE.MeshPhysicalMaterial({ map, normalMap, roughness: 0.92, sheen: 0.6, sheenRoughness: 0.7, sheenColor: new THREE.Color(parts[3] || '#8a8a8a').lerp(new THREE.Color(1, 1, 1), 0.4).multiplyScalar(0.5) });
    m.normalScale.setScalar(0.6);
  } else if (parts[0] === 'paint') {
    m = new THREE.MeshStandardMaterial({ map: paintingTexture(+parts[1]), roughness: 0.55 });
  } else m = new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.9 });
  if (m !== glassMat) m.vertexColors = coloured;
  builtMats.set(key, m);
  return m;
}

/** Procedural cloth: colour map and weave normal map for builtMaterial('fabric:...'). */
const fabricCache = new Map();
function fabricTextures(kind, hex) {
  const key = kind + hex; if (fabricCache.has(key)) return fabricCache.get(key);
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
  const base = new THREE.Color(hex), css = (col, k = 1) => `rgb(${(col.r * 255 * k) | 0},${(col.g * 255 * k) | 0},${(col.b * 255 * k) | 0})`;
  let s = 1234; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.fillStyle = css(base); g.fillRect(0, 0, N, N);
  if (kind === 'ticking') { // cream with paired blue-grey stripes
    g.fillStyle = '#d9d2c0'; g.fillRect(0, 0, N, N);
    for (let x = 0; x < N; x += 64) { g.fillStyle = css(base); g.fillRect(x + 8, 0, 10, N); g.fillRect(x + 24, 0, 4, N); }
  }
  if (kind === 'quilt') { // patchwork of faded squares, each a little different, with running stitches
    const pal = [base, base.clone().offsetHSL(0.05, -0.1, 0.08), base.clone().offsetHSL(-0.06, -0.05, -0.06), new THREE.Color('#b8ab90'), new THREE.Color('#7f8a78'), new THREE.Color('#9a6f5a'), new THREE.Color('#6f7c8f')];
    const q = N / 4;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const col = pal[(rnd() * pal.length) | 0].clone().multiplyScalar(0.85 + rnd() * 0.2);
      g.fillStyle = css(col); g.fillRect(i * q, j * q, q, q);
      if (rnd() < 0.4) { g.fillStyle = css(col, 0.8); for (let k = 0; k < 6; k++) g.fillRect(i * q, j * q + k * q / 6, q, q / 24); } // a striped patch
    }
    g.strokeStyle = 'rgba(235,225,200,0.55)'; g.lineWidth = 2; g.setLineDash([6, 5]);
    for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * q + 3, 0); g.lineTo(k * q + 3, N); g.stroke(); g.beginPath(); g.moveTo(0, k * q + 3); g.lineTo(N, k * q + 3); g.stroke(); }
    g.setLineDash([]);
  }
  // the weave: alternating warp and weft threads, finer for cotton, coarser for wool; plus fading and wear
  const step = kind === 'wool' ? 8 : 4;
  const img = g.getImageData(0, 0, N, N), d = img.data, h = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const cx = (x / step) | 0, cy = (y / step) | 0, over = (cx + cy) % 2 === 0;
    const fx = (x % step) / step, fy = (y % step) / step;
    const t = over ? Math.sin(fx * Math.PI) : Math.sin(fy * Math.PI);
    h[y * N + x] = t;
    const k = 0.86 + 0.14 * t + (rnd() - 0.5) * 0.06, i = (y * N + x) * 4;
    d[i] *= k; d[i + 1] *= k; d[i + 2] *= k;
  }
  g.putImageData(img, 0, 0);
  const n = document.createElement('canvas'); n.width = n.height = N; const ng = n.getContext('2d'), ni = ng.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)], dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x];
    const i = (y * N + x) * 4; ni.data[i] = 128 - dx * 60; ni.data[i + 1] = 128 - dy * 60; ni.data[i + 2] = 255; ni.data[i + 3] = 255;
  }
  ng.putImageData(ni, 0, 0);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const out = { map, normalMap: new THREE.CanvasTexture(n) };
  fabricCache.set(key, out); return out;
}

/** Stretch a flat picture's UVs to 0..1 across its largest face (canvas textures, not tiled ones). */
function fitUVs(geo) {
  if (geo.userData.fitted) return; geo.userData.fitted = true;
  geo.computeBoundingBox(); const b = geo.boundingBox, s = b.getSize(new THREE.Vector3());
  const thin = s.x < s.y && s.x < s.z ? 'x' : s.z < s.y ? 'z' : 'y';
  const [ua, va] = thin === 'x' ? ['z', 'y'] : thin === 'z' ? ['x', 'y'] : ['x', 'z'];
  const p = geo.attributes.position, uv = geo.attributes.uv;
  const v = new THREE.Vector3(), n = geo.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let u = (v[ua] - b.min[ua]) / (s[ua] || 1);
    if (n && ((thin === 'x' && n.getX(i) > 0) || (thin === 'z' && n.getZ(i) < 0))) u = 1 - u;
    uv.setXY(i, u, (v[va] - b.min[va]) / (s[va] || 1));
  }
  uv.needsUpdate = true;
}

/** A framed picture on a wall: a gold frame and a painted canvas (paint:N), centred on the group, facing +z. */
export function painting(n, w, h) {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.05), builtMaterial('flat:#e2b24c:0.25', false)); frame.position.z = 0.025; g.add(frame);
  const canvas = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: paintingTexture(n), roughness: 0.55 })); canvas.position.z = 0.052; g.add(canvas);
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
  return g;
}

export async function built(name, { shadows = true } = {}) {
  const g = await loadGLTF(`models/built/${name}.glb`);
  prepBuilt(g.scene, shadows);
  const o = g.scene.clone(true);
  o.userData.built = name;
  o.traverse(m => { if (m.isMesh) { m.castShadow = shadows; m.receiveShadow = true; } });
  return o;
}

/** Swap a loaded built scene's named materials for the shared game materials (once per file). */
function prepBuilt(scene, shadows) {
  if (scene.userData.prepped) return; scene.userData.prepped = true;
  scene.traverse(m => {
    if (!m.isMesh) return;
    if (!Array.isArray(m.material) && m.material.name.startsWith('paint:')) fitUVs(m.geometry);
    const swap = mm => builtMaterial(mm.name, !!m.geometry.attributes.color);
    m.material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material);
    m.castShadow = shadows; m.receiveShadow = true;
  });
}

/**
 * Many copies of one built asset as InstancedMeshes: one draw per material for the whole set.
 * `placements` are [{x, y, z, ry, s}]. Returns a Group (flagged keep so static merging leaves it alone).
 */
export async function builtInstances(name, placements, { shadows = true, chunk = 120 } = {}) {
  const g = await loadGLTF(`models/built/${name}.glb`);
  prepBuilt(g.scene, shadows);
  g.scene.updateMatrixWorld(true);
  const out = new THREE.Group(); out.name = name + '_set'; out.userData.keep = true; out.userData.built = name;
  const T = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), M4 = new THREE.Matrix4();
  // split the placements into chunk-sized cells: each cell is its own batch with tight bounds, so a row of houses
  // across a district isn't drawn in full when only two of them are in view
  const cells = new Map();
  for (const p of placements) { const k = Math.floor(p.x / chunk) + ',' + Math.floor(p.z / chunk); (cells.get(k) || cells.set(k, []).get(k)).push(p); }
  for (const list of cells.values()) {
    g.scene.traverse(m => {
      if (!m.isMesh) return;
      const im = new THREE.InstancedMesh(m.geometry, m.material, list.length);
      list.forEach((p, i) => {
        T.compose(new THREE.Vector3(p.x, p.y || 0, p.z), q.setFromAxisAngle(up, p.ry || 0), new THREE.Vector3().setScalar(p.s || 1));
        im.setMatrixAt(i, M4.multiplyMatrices(T, m.matrixWorld));
      });
      im.castShadow = shadows; im.receiveShadow = true;
      im.computeBoundingSphere();
      out.add(im);
    });
  }
  return out;
}
