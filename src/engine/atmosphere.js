import { noAO } from './renderer.js';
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
  const group = new THREE.Group(); scene.add(group); noAO.add(group);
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
  const mat = new THREE.PointsMaterial({ map: puffTexture(), color: 0xffe8c0, size: 0.012, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending });
  const pts = new THREE.Points(geo, mat); scene.add(pts); noAO.add(pts);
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


/**
 * A shaft of light through a window: three crossed planes with a soft additive shader. Bright at the window,
 * fading along its length and at its edges, with slowly drifting dust. `dir` is the direction light travels.
 */
const shaftMat = new THREE.ShaderMaterial({
  uniforms: { color: { value: new THREE.Color(1, 0.86, 0.62) }, strength: { value: 0.22 }, time: { value: 0 } },
  vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
  fragmentShader: /* glsl */`
    uniform vec3 color; uniform float strength, time; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 15731.7); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
    void main(){
      float along = vUv.y;                                   // 1 at the window, 0 at the far end
      float edge = smoothstep(0.0, 0.3, vUv.x) * smoothstep(1.0, 0.7, vUv.x);
      float face = pow(abs(dot(vN, vV)), 0.6);               // planes seen edge-on fade out, so no hard lines
      float dust = 0.75 + 0.5 * n(vec2(vUv.x * 9.0, vUv.y * 14.0 + time * 0.15));
      float a = edge * face * pow(along, 1.3) * strength * dust;
      gl_FragColor = vec4(color * a, a);
    }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
});
export function lightShaft(scene, from, dir, { length = 3.5, width = 0.9, height = 0.9, strength = 0.22, color } = {}) {
  const g = new THREE.Group();
  const mat = shaftMat.clone(); mat.uniforms.strength.value = strength; if (color) mat.uniforms.color.value.set(color);
  for (let i = 0; i < 3; i++) {
    const geo = new THREE.PlaneGeometry(i === 1 ? height : width, length).translate(0, -length / 2, 0);
    const m = new THREE.Mesh(geo, mat); m.rotation.y = i * Math.PI / 3; g.add(m);
  }
  // point the group's -y axis along the light's travel direction
  g.position.copy(from);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.clone().normalize());
  scene.add(g); noAO.add(g);
  return { group: g, update: dt => { mat.uniforms.time.value += dt; } };
}
