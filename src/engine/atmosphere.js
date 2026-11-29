import * as THREE from 'three';

/** Soft round sprite texture shared by smoke and dust. */
let puff;
function puffTexture() {
  if (puff) return puff;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(255,255,255,0.9)'); r.addColorStop(0.5, 'rgba(255,255,255,0.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  puff = new THREE.CanvasTexture(c); return puff;
}

/** Thin grey smoke rising from chimneys and drifting with the wind. */
export function smoke(scene, sources, { perSource = 14, colour = 0x8d8a86, wind = new THREE.Vector3(0.5, 0, 0.25), height = 9, size = 1.6 } = {}) {
  const group = new THREE.Group(); scene.add(group);
  const parts = [];
  for (const src of sources) for (let i = 0; i < perSource; i++) {
    const m = new THREE.SpriteMaterial({ map: puffTexture(), color: colour, transparent: true, depthWrite: false, opacity: 0 });
    const s = new THREE.Sprite(m); group.add(s);
    parts.push({ s, src, t: Math.random(), speed: 0.06 + Math.random() * 0.04 });
  }
  const update = dt => {
    for (const p of parts) {
      p.t += dt * p.speed; if (p.t > 1) p.t -= 1;
      const k = p.t;
      p.s.position.set(p.src.x + wind.x * k * height + Math.sin(k * 6 + p.speed * 90) * 0.3, p.src.y + k * height, p.src.z + wind.z * k * height);
      p.s.scale.setScalar(size * (0.4 + k * 2.2));
      p.s.material.opacity = Math.sin(Math.PI * Math.min(1, k * 1.4)) * 0.45 * (1 - k);
    }
  };
  return { group, update };
}

/** Dust motes hanging in a shaft of light: tiny, slow, catching the sun. */
export function motes(scene, centre, size, n = 140) {
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), seeds = [];
  for (let i = 0; i < n; i++) { seeds.push([Math.random(), Math.random(), Math.random(), Math.random() * 10]); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ map: puffTexture(), color: 0xfff0d0, size: 0.03, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
  const pts = new THREE.Points(geo, mat); scene.add(pts);
  let time = 0;
  const update = dt => {
    time += dt;
    seeds.forEach(([a, b, c, ph], i) => {
      pos[i * 3] = centre.x + (a - 0.5) * size.x + Math.sin(time * 0.13 + ph) * 0.25;
      pos[i * 3 + 1] = centre.y + (((b + time * 0.008) % 1) - 0.5) * size.y;
      pos[i * 3 + 2] = centre.z + (c - 0.5) * size.z + Math.cos(time * 0.11 + ph) * 0.25;
    });
    geo.attributes.position.needsUpdate = true;
  };
  return { points: pts, update };
}
