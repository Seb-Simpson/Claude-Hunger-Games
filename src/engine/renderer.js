import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';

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
  },
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float time, saturation, contrast, vignette, grain, broadcast, shock, fade;
    uniform vec3 lift, gain; varying vec2 vUv;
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
      c = mix(vec3(l), c, sat);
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

export class Renderer {
  constructor(canvas) {
    this.quality = (new URLSearchParams(location.search).get('q')) || Renderer.guessQuality();
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio, this.quality === 'high' ? 1.5 : 1));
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
    sun.shadow.mapSize.setScalar(this.quality === 'high' ? 4096 : 2048);
    const sc = sun.shadow.camera; sc.left = -38; sc.right = 38; sc.top = 38; sc.bottom = -38; sc.near = 1; sc.far = 260;
    sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.035; sun.shadow.radius = 3;
    this.sunDir = new THREE.Vector3(-0.55, 0.42, 0.72).normalize();
    this.focus = new THREE.Vector3();
    this.scene.add(sun, sun.target);

    this.scene.fog = new THREE.Fog(0xb7ab98, 30, 260);

    this.composer = new EffectComposer(r);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    if (this.quality === 'high') {
      const ao = this.ao = new GTAOPass(this.scene, this.camera, innerWidth, innerHeight);
      ao.blendIntensity = 0.9;
      ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.4, thickness: 1.2, scale: 1.0 });
      this.composer.addPass(ao);
      // soft particles (smoke, dust, glass) must not be treated as solid surfaces by the occlusion pass
      this.noAO = [];
      const render = ao.render.bind(ao);
      ao.render = (...args) => { const was = this.noAO.map(o => o.visible); this.noAO.forEach(o => (o.visible = false)); render(...args); this.noAO.forEach((o, i) => (o.visible = was[i])); };
    }
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.22, 0.65, 0.92);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    if (this.quality === 'high') this.composer.addPass(new SMAAPass());

    addEventListener('resize', () => this.resize());
  }

  /** First guess from the device: phones, tablets and integrated graphics start on low. */
  static guessQuality() {
    if (matchMedia('(pointer: coarse)').matches) return 'low';
    if ((navigator.deviceMemory ?? 8) <= 4) return 'low';
    try {
      const gl = document.createElement('canvas').getContext('webgl2'), ext = gl?.getExtension('WEBGL_debug_renderer_info');
      const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
      if (/Intel|Mali|Adreno|PowerVR|SwiftShader|llvmpipe/i.test(name)) return 'low';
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

  async setSky(url, { intensity = 1, background = true, rotation = 0, blur = 0 } = {}) {
    const hdr = await new HDRLoader().loadAsync(url);
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    const env = this.pmrem.fromEquirectangular(hdr).texture;
    this.scene.environment = env;
    this.scene.environmentIntensity = intensity;
    this.scene.environmentRotation.y = rotation;
    if (background) { this.scene.background = hdr; this.scene.backgroundRotation.y = rotation; this.scene.backgroundBlurriness = blur; }
  }

  /** Mood presets per location. */
  setMood(m) {
    const s = this.scene;
    if (m.fog) { s.fog.color.set(m.fog[0]); s.fog.near = m.fog[1]; s.fog.far = m.fog[2]; }
    if (m.sun) { this.sun.color.set(m.sun[0]); this.sun.intensity = m.sun[1]; }
    if (m.sunDir) this.sunDir.set(...m.sunDir).normalize();
    if (m.env !== undefined) s.environmentIntensity = m.env;
    if (m.bg !== undefined) s.backgroundIntensity = m.bg;
    if (m.exposure !== undefined) this.renderer.toneMappingExposure = m.exposure;
    const u = this.grade.uniforms;
    for (const k of ['saturation', 'contrast', 'vignette', 'grain']) if (m[k] !== undefined) u[k].value = m[k];
    if (m.lift) u.lift.value.set(...m.lift);
    if (m.gain) u.gain.value.set(...m.gain);
    if (m.bloom !== undefined) this.bloom.strength = m.bloom;
  }

  render(dt, t) {
    // keep the sun's shadow box centred on what the camera is looking at
    this.sun.position.copy(this.focus).addScaledVector(this.sunDir, 120);
    this.sun.target.position.copy(this.focus);
    this.grade.uniforms.time.value = t;
    this.composer.render(dt);
  }
}
