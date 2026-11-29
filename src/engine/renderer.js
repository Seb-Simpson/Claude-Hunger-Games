import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/**
 * Colour grade, vignette, grain and a "broadcast" look, applied after tone mapping (display space).
 * broadcast = 1 gives the Capitol TV feel: punchier contrast, a cooler cast, scanlines and a soft edge glow.
 */
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0 },
    saturation: { value: 0.82 },
    contrast: { value: 1.06 },
    lift: { value: new THREE.Vector3(0.012, 0.010, 0.008) },
    gain: { value: new THREE.Vector3(1.03, 1.0, 0.95) },
    vignette: { value: 0.38 },
    grain: { value: 0.045 },
    broadcast: { value: 0 },
    shock: { value: 0 },
    fade: { value: 0 },
    shadowTint: { value: new THREE.Vector3(0, 0, 0) },
    highlightTint: { value: new THREE.Vector3(0, 0, 0) },
    bleach: { value: 0 },
  },
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float time, saturation, contrast, vignette, grain, broadcast, shock, fade;
    uniform vec3 lift, gain, shadowTint, highlightTint; uniform float bleach; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec2 uv = vUv;
      // shock: slight chromatic split and tunnel blur toward the edges
      vec2 dir = uv - 0.5;
      float ca = 0.0025 * shock + 0.0008 * broadcast;
      vec3 c;
      c.r = texture2D(tDiffuse, uv - dir * ca).r;
      c.g = texture2D(tDiffuse, uv).g;
      c.b = texture2D(tDiffuse, uv + dir * ca).b;
      if (shock > 0.0) {
        vec3 blur = vec3(0.0);
        for (int i = 1; i <= 6; i++) blur += texture2D(tDiffuse, uv - dir * float(i) * 0.006 * shock).rgb;
        c = mix(c, blur / 6.0, smoothstep(0.15, 0.6, length(dir)) * shock);
      }
      float sat = mix(saturation, saturation + 0.22, broadcast) * (1.0 - 0.55 * shock);
      float con = mix(contrast, contrast + 0.12, broadcast);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // bleach bypass: overlay the image's own luminance for that silvery, low-saturation film look
      vec3 ov = mix(2.0 * c * l, 1.0 - 2.0 * (1.0 - c) * (1.0 - l), step(0.5, l));
      c = mix(c, ov, bleach);
      c = mix(vec3(l), c, sat);
      // split toning: tint the shadows one way and the highlights another
      c += shadowTint * (1.0 - smoothstep(0.0, 0.5, l)) + highlightTint * smoothstep(0.45, 1.0, l);
      c = (c - 0.5) * con + 0.5;
      c = c * mix(gain, vec3(0.97, 1.0, 1.06), broadcast) + lift;
      // broadcast scanlines and edge falloff
      c *= 1.0 - broadcast * 0.06 * (0.5 + 0.5 * sin(uv.y * 900.0));
      float v = smoothstep(0.85, 0.2, length(dir * vec2(1.0, 0.82)));
      c *= mix(1.0, v, vignette + 0.35 * shock);
      c += (hash(uv * 1000.0 + fract(time)) - 0.5) * grain * (1.0 + broadcast);
      c *= 1.0 - fade;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};

/**
 * Renders the scene once into its own target (colour + depth) so every later pass can read a stable depth buffer.
 */
class ScenePass extends Pass {
  constructor(scene, camera) {
    super(); this.scene = scene; this.camera = camera; this.needsSwap = true;
    this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(1, 1, THREE.FloatType) });
    this.copy = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tDiffuse, vUv); }' }));
  }
  setSize(w, h) { this.rt.setSize(w, h); }
  render(renderer, writeBuffer) {
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(this.scene, this.camera);
    this.copy.material.uniforms.tDiffuse.value = this.rt.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.copy.render(renderer);
  }
}

/**
 * Atmosphere, in linear HDR before tone mapping:
 *  - height haze that pools low and thins with altitude, glowing toward the sun (in-scattering)
 *  - crepuscular rays: the sky is blurred radially from the sun's position on screen, so light streams past
 *    rooftops, trees and through windows
 *  - depth of field for close-up cutscene shots
 */
const AtmosphereShader = {
  defines: { RAY_STEPS: 32 },
  uniforms: {
    tDiffuse: { value: null }, tDepth: { value: null },
    projInv: { value: new THREE.Matrix4() }, camWorld: { value: new THREE.Matrix4() }, camPos: { value: new THREE.Vector3() },
    sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunScreen: { value: new THREE.Vector2(0.5, 0.5) }, sunVis: { value: 0 },
    sunColor: { value: new THREE.Color(1, 0.9, 0.75) }, hazeColor: { value: new THREE.Color(0.7, 0.68, 0.62) },
    hazeDensity: { value: 0.004 }, hazeHeight: { value: 0 }, hazeFalloff: { value: 0.06 }, scatter: { value: 0.8 },
    rays: { value: 0.35 }, rayDecay: { value: 0.965 },
    dofFocus: { value: 5 }, dofRange: { value: 3 }, dofAmount: { value: 0 }, texel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse, tDepth; uniform mat4 projInv, camWorld; uniform vec3 camPos, sunDir, sunColor, hazeColor;
    uniform vec2 sunScreen, texel; uniform float sunVis, hazeDensity, hazeHeight, hazeFalloff, scatter, rays, rayDecay, dofFocus, dofRange, dofAmount;
    varying vec2 vUv;
    vec3 worldAt(vec2 uv, float d) { vec4 v = projInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); v /= v.w; return (camWorld * v).xyz; }
    void main(){
      float depth = texture2D(tDepth, vUv).x;
      bool sky = depth > 0.9999995;
      vec3 wp = worldAt(vUv, sky ? 0.9999 : depth);
      vec3 ray = wp - camPos; float dist = sky ? 1600.0 : length(ray); vec3 dir = normalize(ray);
      // depth of field: gather a disc whose radius grows with distance from the focus plane
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      if (dofAmount > 0.001) {
        float coc = clamp(abs(dist - dofFocus) / dofRange, 0.0, 1.0) * dofAmount * 9.0;
        if (coc > 0.4) {
          vec3 acc = col; float n = 1.0;
          for (int i = 0; i < 16; i++) { float a = float(i) * 2.39996; float r = sqrt(float(i) + 0.5) / 4.0; acc += texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * r * coc * texel).rgb; n += 1.0; }
          col = acc / n;
        }
      }
      // height haze along the view ray (analytic integral of an exponential density)
      float h0 = camPos.y - hazeHeight, dy = dir.y * dist;
      float k = hazeFalloff;
      float integ = abs(dy) > 0.01 ? (exp(-k * h0) - exp(-k * (h0 + dy))) / (k * dy) : exp(-k * h0);
      float f = 1.0 - exp(-hazeDensity * dist * max(integ, 0.0));
      float sunAmt = pow(max(dot(dir, sunDir), 0.0), 6.0);
      vec3 haze = hazeColor + sunColor * sunAmt * scatter;
      col = mix(col, haze, sky ? f * 0.35 : f);
      // god rays: march toward the sun on screen, accumulating sky that isn't blocked
      if (RAY_STEPS > 0 && rays > 0.0 && sunVis > 0.0) {
        vec2 stp = (sunScreen - vUv) / float(RAY_STEPS); vec2 p = vUv; float illum = 0.0, w = 1.0;
        for (int i = 0; i < RAY_STEPS; i++) { p += stp; if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) break; float s = texture2D(tDepth, p).x > 0.9999995 ? 1.0 : 0.0; illum += s * w; w *= rayDecay; }
        float fall = 1.0 - smoothstep(0.0, 0.9, length((vUv - sunScreen) * vec2(texel.y / texel.x, 1.0)));
        col += sunColor * illum / float(RAY_STEPS) * rays * sunVis * fall * 3.0;
      }
      gl_FragColor = vec4(col, 1.0);
    }`,
};

/** Objects the ambient-occlusion pass should ignore (soft particles, light shafts, contact shadows). */
export const noAO = new Set();

export class Renderer {
  constructor(canvas) {
    this.quality = (new URLSearchParams(location.search).get('q')) || Renderer.guessQuality();
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio, this.quality === 'ultra' ? 1.5 : this.quality === 'high' ? 1.25 : this.quality === 'medium' ? 1 : 0.85));
    if (this.quality === 'ultra') this.quality = 'high';
    r.setSize(innerWidth, innerHeight);
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.AgXToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.08, 1400);
    this.pmrem = new THREE.PMREMGenerator(r);

    // Sun: a single shadow-casting light whose shadow box follows the camera's focus.
    const sun = this.sun = new THREE.DirectionalLight(0xffe2bd, 2.4);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(this.quality === 'high' ? 4096 : this.quality === 'medium' ? 2048 : 1024);
    const sc = sun.shadow.camera; sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.near = 1; sc.far = 260;
    sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.035; sun.shadow.radius = 3;
    this.sunDir = new THREE.Vector3(-0.55, 0.42, 0.72).normalize();
    this.focus = new THREE.Vector3();
    this.scene.add(sun, sun.target);

    this.scene.fog = new THREE.Fog(0xb7ab98, 30, 260);

    this.composer = new EffectComposer(r, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType }));
    this.scenePass = new ScenePass(this.scene, this.camera);
    this.composer.addPass(this.scenePass);
    if (this.quality === 'high') {
      // reuse the scene pass's depth: normals are rebuilt from depth, so AO costs no extra scene render
      const ao = this.ao = new GTAOPass(this.scene, this.camera, innerWidth, innerHeight, { depthTexture: this.scenePass.rt.depthTexture });
      ao.blendIntensity = 0.75;
      ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.4, thickness: 1.2, scale: 1.0 });
      this.composer.addPass(ao);
      // soft particles (smoke, dust, glass) must not be treated as solid surfaces by the occlusion pass
      this.noAO = [];
      const render = ao.render.bind(ao);
      ao.render = (...args) => { const all = [...this.noAO, ...noAO], was = all.map(o => o.visible); all.forEach(o => (o.visible = false)); render(...args); all.forEach((o, i) => (o.visible = was[i])); };
    }
    this.atmos = new ShaderPass(AtmosphereShader);
    this.atmos.uniforms.tDepth.value = this.scenePass.rt.depthTexture;
    this.composer.addPass(this.atmos);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.22, 0.65, 0.92);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    if (this.quality === 'high') this.composer.addPass(new SMAAPass());
    // medium/low: fewer god-ray samples; low: no rays at all
    this.atmos.material.defines.RAY_STEPS = this.quality === 'high' ? 32 : this.quality === 'medium' ? 14 : 0; this.atmos.material.needsUpdate = true;

    addEventListener('resize', () => this.resize());
  }

  /** First guess from the device: phones, tablets and integrated graphics start on low. */
  static guessQuality() {
    if (matchMedia('(pointer: coarse)').matches) return 'low';
    if ((navigator.deviceMemory ?? 8) <= 4) return 'low';
    try {
      const gl = document.createElement('canvas').getContext('webgl2'), ext = gl?.getExtension('WEBGL_debug_renderer_info');
      const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
      if (/SwiftShader|llvmpipe|Mali|Adreno|PowerVR/i.test(name)) return 'low';
      // integrated graphics: Intel, AMD "Radeon(TM) Graphics" / Vega APUs (no RX/Pro model number), Apple GPUs are fine
      if (/Intel/i.test(name)) return 'medium';
      if (/Radeon/i.test(name) && !/RX\s?\d|Pro\s|W\d{4}|Vega\s?(56|64)|VII/i.test(name)) return 'medium';
    } catch { /* fall through */ }
    return 'high';
  }

  /** Called with the measured frame rate: steps quality down until the game runs smoothly. */
  adapt(fps) {
    if (fps >= 40 || this.adaptLevel >= 3) return false;
    this.adaptLevel = (this.adaptLevel ?? 0) + 1;
    if (this.adaptLevel === 1 && this.ao) { this.ao.enabled = false; }
    else if (this.adaptLevel <= 2) { this.renderer.setPixelRatio(Math.max(0.75, this.renderer.getPixelRatio() * 0.75)); this.resize(); }
    else { this.sun.shadow.mapSize.setScalar(1024); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; this.bloom.enabled = false; }
    console.info('Quality stepped down to level', this.adaptLevel, 'at', fps.toFixed(0), 'fps');
    return true;
  }

  resize() {
    this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth, innerHeight); this.composer.setSize(innerWidth, innerHeight);
  }

  /** Load and prefilter a sky once; later setSky calls with the same image are instant. */
  preloadSky(url) {
    this.skyCache ??= new Map();
    if (!this.skyCache.has(url)) this.skyCache.set(url, new HDRLoader().loadAsync(url).then(hdr => {
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      return { hdr, env: this.pmrem.fromEquirectangular(hdr).texture };
    }));
    return this.skyCache.get(url);
  }

  async setSky(url, { intensity = 1, background = true, rotation = 0, blur = 0 } = {}) {
    const { hdr, env } = await this.preloadSky(url);
    this.scene.environment = env;
    this.scene.environmentIntensity = intensity;
    this.scene.environmentRotation.y = rotation;
    if (background) { this.scene.background = hdr; this.scene.backgroundRotation.y = rotation; this.scene.backgroundBlurriness = blur; }
  }

  /**
   * Mood presets per location. Values ease over `time` seconds rather than snapping, so stepping from a dark
   * tunnel into sunlight dazzles first and settles, the way eyes adapt.
   */
  setMood(m, time = 0) {
    const s = this.scene, u = this.grade.uniforms, a = this.atmos.uniforms;
    const target = [];
    const num = (get, set, v) => { if (v !== undefined) target.push({ from: get(), to: v, set }); };
    const col = (c, v) => { if (v !== undefined) target.push({ from: c.clone(), to: new THREE.Color(v), set: x => c.copy(x), color: true }); };
    const vec = (vv, v) => { if (v) target.push({ from: vv.clone(), to: new THREE.Vector3(...v), set: x => vv.copy(x), vec: true }); };
    if (m.fog) { col(s.fog.color, m.fog[0]); num(() => s.fog.near, x => (s.fog.near = x), m.fog[1] * 1.6); num(() => s.fog.far, x => (s.fog.far = x), m.fog[2] * 1.7); }
    if (m.sun) { col(this.sun.color, m.sun[0]); num(() => this.sun.intensity, x => (this.sun.intensity = x), m.sun[1]); }
    if (m.sunDir) { const d = new THREE.Vector3(...m.sunDir).normalize(); vec(this.sunDir, d.toArray()); }
    num(() => s.environmentIntensity, x => (s.environmentIntensity = x), m.env);
    num(() => s.backgroundIntensity, x => (s.backgroundIntensity = x), m.bg);
    num(() => this.renderer.toneMappingExposure, x => (this.renderer.toneMappingExposure = x), m.exposure);
    for (const k of ['saturation', 'contrast', 'vignette', 'grain', 'bleach']) num(() => u[k].value, x => (u[k].value = x), m[k]);
    vec(u.lift.value, m.lift); vec(u.gain.value, m.gain); vec(u.shadowTint.value, m.shadowTint); vec(u.highlightTint.value, m.highlightTint);
    num(() => this.bloom.strength, x => (this.bloom.strength = x), m.bloom);
    // atmosphere: haze follows fog colour unless set; density from fog distance
    col(a.hazeColor.value, m.haze ?? (m.fog && m.fog[0]));
    num(() => a.hazeDensity.value, x => (a.hazeDensity.value = x), m.hazeDensity ?? (m.fog ? 1.2 / m.fog[2] : undefined));
    num(() => a.hazeHeight.value, x => (a.hazeHeight.value = x), m.hazeHeight);
    num(() => a.hazeFalloff.value, x => (a.hazeFalloff.value = x), m.hazeFalloff);
    num(() => a.rays.value, x => (a.rays.value = x), m.rays);
    num(() => a.scatter.value, x => (a.scatter.value = x), m.scatter);
    this.tween = { items: target, t: 0, time };
    if (!time) this.#tick(1e9);
  }

  #tick(dt) {
    const tw = this.tween; if (!tw) return;
    tw.t += dt; const k = tw.time ? Math.min(1, tw.t / tw.time) : 1, e = k * k * (3 - 2 * k);
    for (const it of tw.items) {
      if (it.color) it.set(it.from.clone().lerp(it.to, e));
      else if (it.vec) it.set(it.from.clone().lerp(it.to, e));
      else it.set(it.from + (it.to - it.from) * e);
    }
    if (k >= 1) this.tween = null;
  }

  /** Depth of field for cutscenes: focus distance in metres, amount 0..1. */
  setDOF(focus, amount, range) { const a = this.atmos.uniforms; a.dofFocus.value = focus; a.dofAmount.value = amount; a.dofRange.value = range ?? Math.max(0.8, focus * 0.6); }

  /** Advance timed transitions (moods). Called from the simulation step, not the render. */
  update(dt) { this.#tick(dt); }

  render(dt, t) {
    // keep the sun's shadow box centred on what the camera is looking at
    this.sun.position.copy(this.focus).addScaledVector(this.sunDir, 120);
    this.sun.target.position.copy(this.focus);
    this.grade.uniforms.time.value = t;
    // atmosphere: camera matrices and where the sun sits on screen
    const a = this.atmos.uniforms, cam = this.camera;
    cam.updateMatrixWorld();
    a.projInv.value.copy(cam.projectionMatrixInverse); a.camWorld.value.copy(cam.matrixWorld); a.camPos.value.setFromMatrixPosition(cam.matrixWorld);
    a.sunDir.value.copy(this.sunDir); a.sunColor.value.copy(this.sun.color).multiplyScalar(Math.min(1.5, this.sun.intensity / 2.5));
    const sp = this.sunDir.clone().multiplyScalar(1000).add(a.camPos.value).project(cam);
    const facing = cam.getWorldDirection(new THREE.Vector3()).dot(this.sunDir);
    a.sunScreen.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5);
    a.sunVis.value = facing > 0 ? THREE.MathUtils.smoothstep(facing, 0.0, 0.5) : 0;
    const w = this.renderer.domElement.width, h = this.renderer.domElement.height; a.texel.value.set(1 / w, 1 / h);
    this.composer.render(dt);
  }
}
