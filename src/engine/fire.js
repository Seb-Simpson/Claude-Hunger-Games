import * as THREE from 'three';
import { noAO } from './renderer.js';

/**
 * Fire that reads as fire: sheets of procedural flame (fbm noise rising through a colour ramp, additive, so bloom
 * makes it glow) with sparks. Used for the costume at the Tribute Parade; meant for torches, campfires and the
 * arena too.
 *
 *   const cape = flameCape(actor, { scene });  cape.update(dt, speed);  cape.dispose();
 *   flameMaterial({ intensity, hot })  — the shader on its own, for any mesh with uv.y running base (0) to tip (1)
 */
const VERT = /* glsl */`
varying vec2 vUv; varying vec3 vWorld;
void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAG = /* glsl */`
uniform float uTime, uIntensity, uSeed, uRise, uTaper;
uniform vec3 uHot, uMid, uCool;
varying vec2 vUv; varying vec3 vWorld;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int k = 0; k < 5; k++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
void main() {
  // flames rise along the sheet (uv.y), licking sideways; edges and tips burn away
  vec2 p = vec2(vUv.x * 3.0 + uSeed, vUv.y * 2.6 - uTime * uRise);
  float n = fbm(p + vec2(fbm(p * 1.7 + uTime * 0.6) * 0.9, 0.0));
  // a flame's shape: soft at the base, narrowing as it rises (uTaper), its outline eaten by the noise
  float cx = abs(vUv.x - 0.5) * 2.0 + (n - 0.5) * 0.5;
  float width = mix(1.0, 1.0 - uTaper, vUv.y);
  float mask = smoothstep(1.0, 0.55, cx / max(width, 0.05)) * smoothstep(0.0, 0.14, vUv.y);
  float body = n * mask * (1.25 - vUv.y) * 1.7;
  float a = smoothstep(0.22, 0.7, body);
  vec3 col = mix(uCool, uMid, smoothstep(0.2, 0.55, body));
  col = mix(col, uHot, smoothstep(0.55, 0.95, body));
  gl_FragColor = vec4(col * uIntensity * a, a);
}`;

export function flameMaterial({ intensity = 2.2, rise = 1.4, taper = 0.6, hot = 0xfff1b8, mid = 0xff8a1c, cool = 0xb3240a } = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { uTime: { value: Math.random() * 10 }, uIntensity: { value: intensity }, uSeed: { value: Math.random() * 20 }, uRise: { value: rise }, uTaper: { value: taper },
      uHot: { value: new THREE.Color(hot) }, uMid: { value: new THREE.Color(mid) }, uCool: { value: new THREE.Color(cool) } },
  });
}

let sparkTex;
/** a soft round dot: sparks as glowing points, not squares */
function sparkTexture() {
  if (sparkTex) return sparkTex;
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d');
  const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,220,160,0.8)'); r.addColorStop(1, 'rgba(255,120,40,0)');
  g.fillStyle = r; g.fillRect(0, 0, 32, 32); sparkTex = new THREE.CanvasTexture(c); return sparkTex;
}

/**
 * A cape of flame on someone: a sheet from the shoulders that streams back and up as they move (wind), a crown of
 * flame at the head, and sparks thrown off behind. Follows the skeleton every frame.
 */
export function flameCape(actor, { scene, intensity = 1.35 } = {}) {
  const ROWS = 14, COLS = 6, L = 1.9, W = 0.62;
  const geo = new THREE.PlaneGeometry(1, 1, COLS, ROWS); // positions rewritten every frame
  const cape = new THREE.Mesh(geo, flameMaterial({ intensity }));
  cape.frustumCulled = false; cape.renderOrder = 3;
  const crownGeo = new THREE.PlaneGeometry(0.42, 0.55, 1, 1); crownGeo.translate(0, 0.24, 0);
  const crown = new THREE.Mesh(crownGeo, flameMaterial({ intensity: intensity * 0.8, rise: 2.2, taper: 0.9 })); crown.renderOrder = 3;
  // a second sheet edge-on to the first, streaming straight back: the fire has depth from the side too
  const TR = 10, trailGeo = new THREE.PlaneGeometry(1, 1, 1, TR);
  { const uv = trailGeo.attributes.uv; for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v2 = uv.getY(i); uv.setXY(i, 1 - v2, u); } } // flames rise across it
  const trail = new THREE.Mesh(trailGeo, flameMaterial({ intensity: intensity * 0.6, rise: 1.8, taper: 0.7 })); trail.frustumCulled = false; trail.renderOrder = 3;
  // sparks
  const N = 220, sp = new Float32Array(N * 3), life = new Float32Array(N).map(() => Math.random()), vel = new Float32Array(N * 3);
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const sparks = new THREE.Points(sg, new THREE.PointsMaterial({ map: sparkTexture(), color: 0xffb050, size: 0.06, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  sparks.frustumCulled = false;
  const group = new THREE.Group(); group.add(cape, crown, trail, sparks); scene.add(group);
  for (const o of [cape, crown, trail, sparks]) noAO.add(o);
  const TP = trailGeo.attributes.position;
  const B = actor.bones, P = geo.attributes.position, v = new THREE.Vector3(), sh = new THREE.Vector3(), hd = new THREE.Vector3();
  let t = 0;
  return {
    group,
    update(dt, speed = 0, camera) {
      t += dt;
      for (const m of [cape.material, crown.material, trail.material]) m.uniforms.uTime.value += dt;
      (B.spine_03 || B.spine_02).getWorldPosition(sh); (B.Head || B.neck_01).getWorldPosition(hd);
      const y = actor.yaw, f = [Math.sin(y), Math.cos(y)], r = [-Math.cos(y), Math.sin(y)];
      const wind = Math.min(1, speed / 2.5);
      // the sheet: across the shoulders at the top row, trailing behind (and lifted by the wind) down the rows
      for (let j = 0; j <= ROWS; j++) {
        const k = j / ROWS;
        const back = 0.12 + k * (0.25 + 1.1 * wind) , down = k * L * (1 - 0.55 * wind) - Math.sin(k * 3 + t * 2) * 0.05;
        for (let i = 0; i <= COLS; i++) {
          const s = (i / COLS - 0.5) * W * (1 + k * 0.6);
          const flutter = Math.sin(t * 7 + k * 5 + i) * 0.04 * k;
          v.set(sh.x + r[0] * s - f[0] * back + r[0] * flutter, sh.y + 0.05 - down + wind * k * 0.35, sh.z + r[1] * s - f[1] * back + r[1] * flutter);
          P.setXYZ(j * (COLS + 1) + i, v.x, v.y, v.z);
        }
      }
      // uv.y must run base -> tip: the plane's rows go top -> bottom, which is where the flames start, so flip once
      if (!geo.userData.flipped) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); uv.needsUpdate = true; geo.userData.flipped = true; }
      P.needsUpdate = true; geo.computeBoundingSphere();
      // the trail: rows run back from the shoulders, each row a vertical span from the waist to above the head
      for (let j = 0; j <= TR; j++) {
        const k = j / TR, back = 0.1 + k * (0.4 + 1.5 * wind), lift = wind * k * 0.4;
        for (let i = 0; i <= 1; i++) {
          const yy = i === 0 ? sh.y + 0.45 + lift : sh.y - 0.75 + lift * 0.5;
          TP.setXYZ(j * 2 + i, sh.x - f[0] * back + Math.sin(t * 5 + k * 4) * 0.03 * k, yy, sh.z - f[1] * back);
        }
      }
      TP.needsUpdate = true; trailGeo.computeBoundingSphere();
      crown.position.set(hd.x - f[0] * 0.05, hd.y + 0.08, hd.z - f[1] * 0.05);
      if (camera) crown.quaternion.copy(camera.quaternion); // a flame always faces you
      // sparks: born along the cape, carried back and up
      for (let i = 0; i < N; i++) {
        life[i] -= dt * (0.8 + (i % 7) * 0.08);
        if (life[i] <= 0) {
          life[i] = 1; const k = Math.random(), s = (Math.random() - 0.5) * W;
          sp[i * 3] = sh.x + r[0] * s - f[0] * (0.1 + k * 0.5); sp[i * 3 + 1] = sh.y - k * L * 0.6; sp[i * 3 + 2] = sh.z + r[1] * s - f[1] * (0.1 + k * 0.5);
          vel[i * 3] = -f[0] * (0.6 + 2.2 * wind) + (Math.random() - 0.5) * 0.5; vel[i * 3 + 1] = 0.7 + Math.random() * 0.9; vel[i * 3 + 2] = -f[1] * (0.6 + 2.2 * wind) + (Math.random() - 0.5) * 0.5;
        } else { sp[i * 3] += vel[i * 3] * dt; sp[i * 3 + 1] += vel[i * 3 + 1] * dt; sp[i * 3 + 2] += vel[i * 3 + 2] * dt; }
      }
      sg.attributes.position.needsUpdate = true;
    },
    dispose() { scene.remove(group); geo.dispose(); sg.dispose(); trailGeo.dispose(); },
  };
}

/**
 * A campfire: three sheets of flame crossed through the centre (so it reads from any side), an ember bed, sparks
 * and a warm light that flickers. `strength` (0..1) grows it from a curl of smoke-and-ember to a full fire.
 *   const f = campfire(scene, position);  f.update(dt);  f.strength = 0.4;  f.dispose();
 */
export function campfire(scene, at, { size = 0.55, light = true } = {}) {
  const group = new THREE.Group(); group.position.copy(at); scene.add(group);
  const sheets = [];
  for (let k = 0; k < 3; k++) {
    const g = new THREE.PlaneGeometry(size, size * 1.5, 1, 1); g.translate(0, size * 0.75, 0);
    const m = new THREE.Mesh(g, flameMaterial({ intensity: 2.0, rise: 1.6, taper: 0.75 })); m.rotation.y = k * Math.PI / 3; m.renderOrder = 3;
    group.add(m); sheets.push(m); noAO.add(m);
  }
  const ember = new THREE.Mesh(new THREE.CircleGeometry(size * 0.42, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff6a1c, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  ember.position.y = 0.02; group.add(ember); noAO.add(ember);
  const N = 60, sp = new Float32Array(N * 3), life = new Float32Array(N).map(() => Math.random()), vel = new Float32Array(N * 3);
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const sparks = new THREE.Points(sg, new THREE.PointsMaterial({ map: sparkTexture(), color: 0xffb050, size: 0.04, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  sparks.frustumCulled = false; group.add(sparks); noAO.add(sparks);
  const lamp = light ? new THREE.PointLight(0xff9a4a, 0, 6, 2) : null; if (lamp) { lamp.position.y = 0.5; group.add(lamp); }
  let t = 0;
  const api = {
    group, strength: 0,
    update(dt) {
      t += dt; const s = api.strength;
      sheets.forEach((m, k) => { m.material.uniforms.uTime.value += dt; m.material.uniforms.uIntensity.value = 2.0 * Math.min(1, s * 1.4); m.scale.set(0.5 + 0.5 * s, Math.max(0.05, s) * (1 + 0.08 * Math.sin(t * 9 + k)), 1); m.visible = s > 0.04; });
      ember.material.opacity = Math.min(0.85, s * 2.5) * (0.85 + 0.15 * Math.sin(t * 7));
      if (lamp) lamp.intensity = s * (3.2 + Math.sin(t * 13) * 0.4 + Math.sin(t * 5.3) * 0.5);
      for (let i = 0; i < N; i++) {
        life[i] -= dt * 0.9;
        if (life[i] <= 0) { life[i] = 1; sp[i * 3] = (Math.random() - 0.5) * size * 0.5; sp[i * 3 + 1] = 0.1; sp[i * 3 + 2] = (Math.random() - 0.5) * size * 0.5; vel[i * 3] = (Math.random() - 0.5) * 0.3; vel[i * 3 + 1] = (0.6 + Math.random()) * s; vel[i * 3 + 2] = (Math.random() - 0.5) * 0.3; }
        else { sp[i * 3] += vel[i * 3] * dt; sp[i * 3 + 1] += vel[i * 3 + 1] * dt; sp[i * 3 + 2] += vel[i * 3 + 2] * dt; }
      }
      sg.attributes.position.needsUpdate = true; sparks.visible = s > 0.15;
    },
    dispose() { scene.remove(group); },
  };
  return api;
}
