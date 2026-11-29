import * as THREE from 'three';
import { buildPerson, CLIPS } from './people.js';
import { noAO } from './renderer.js';

/** A soft dark disc under the feet that grounds people where AO and shadows can't. */
let blobTex;
function blob() {
  if (!blobTex) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(0,0,0,0.55)'); r.addColorStop(0.6, 'rgba(0,0,0,0.22)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); blobTex = new THREE.CanvasTexture(c); }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false }));
  m.position.y = 0.015; m.renderOrder = 1; noAO.add(m); return m;
}

const tmp = new THREE.Vector3();

export class Actor {
  /** @param spec person spec (see people.js) plus { name } */
  static async create(spec, scene) {
    const { object } = await buildPerson(spec);
    const a = new Actor(object, spec);
    scene.add(object);
    return a;
  }

  constructor(object, look = {}) {
    this.object = object;
    this.name = look.name || '';
    this.root = new THREE.Group();
    this.speed = 1.35;
    this.path = null;
    this.mixer = new THREE.AnimationMixer(object);
    this.actions = {};
    this.current = null;
    this.additive = {};
    this.yaw = 0; this.targetYaw = null;
    this.solid = null;
    object.add(blob());
    this.play(look.anim || 'idle', 0);
    this.mixer.update(Math.random() * 3);
    this.timeScale = 0.9 + Math.random() * 0.2;
    this.mixer.timeScale = this.timeScale;
    object.traverse(o => { if (o.isBone && o.name === 'Head') this.head = o; if (o.isBone && o.name === 'neck_01') this.neck = o; });
  }

  get position() { return this.object.position; }

  action(name) {
    if (!this.actions[name]) {
      const clip = CLIPS[name]; if (!clip) { console.warn('missing clip', name); return null; }
      this.actions[name] = this.mixer.clipAction(clip);
    }
    return this.actions[name];
  }

  play(name, fade = 0.35, { once = false, speed = 1 } = {}) {
    const a = this.action(name); if (!a || a === this.current) return;
    a.reset(); a.setEffectiveTimeScale(speed); a.setEffectiveWeight(1);
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = once;
    if (this.current) a.crossFadeFrom(this.current, fade, false); else a.play();
    a.play();
    this.current = a;
  }

  face(x, z) { this.targetYaw = Math.atan2(x - this.position.x, z - this.position.z); }
  setYaw(y) { this.yaw = y; this.targetYaw = null; this.object.rotation.y = y; }

  /** Walk along waypoints. Resolves on arrival. */
  walkTo(points, { speed = 1.35, run = false, rest = 'idle' } = {}) {
    if (!Array.isArray(points[0])) points = [points];
    this.path = points.map(p => new THREE.Vector3(p[0], 0, p[1]));
    this.speed = speed; this.run = run;
    this.rest = rest; // whatever pose they held before (sitting, leaning) ends when they get up and walk
    this.play(run ? 'jog' : (this.formal ? 'walkFormal' : 'walk'), 0.3, { speed: run ? speed / 2.6 : speed / 1.3 });
    return new Promise(res => { this.arrive = res; });
  }
  stop() { this.path = null; this.play(this.rest || 'idle'); this.arrive?.(); this.arrive = null; }
  /** Stop on the spot (used when a scene repositions someone): no path, resting pose, pending walk resolved. */
  halt(rest) { if (rest) this.rest = rest; this.path = null; this.play(this.rest || 'idle', 0.2); const a = this.arrive; this.arrive = null; a?.(); }

  update(dt, world) {
    if (this.path?.length) {
      const p = this.position, t = this.path[0];
      tmp.set(t.x - p.x, 0, t.z - p.z);
      const d = tmp.length();
      if (d < 0.08) { this.path.shift(); if (!this.path.length) this.stop(); }
      else {
        tmp.multiplyScalar(Math.min(1, (this.speed * dt) / d));
        p.add(tmp);
        this.targetYaw = Math.atan2(tmp.x, tmp.z);
      }
    }
    if (world) this.position.y += (world.heightAt(this.position.x, this.position.z, this.position.y) - this.position.y) * Math.min(1, dt * 12);
    if (this.targetYaw !== null) {
      let d = this.targetYaw - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * 7);
      this.object.rotation.y = this.yaw;
    }
    if (this.solid) { this.solid.x = this.position.x; this.solid.z = this.position.z; }
    // safety net: nobody walks on the spot, and nobody glides while standing still
    const name = this.current?.getClip().name;
    const walking = name === CLIPS.walk?.name || name === CLIPS.jog?.name || name === CLIPS.walkFormal?.name;
    if (!this.path?.length && walking && !this.externalMotion) this.play(this.rest || 'idle', 0.25);
    if (this.path?.length && !walking) this.play(this.run ? 'jog' : (this.formal ? 'walkFormal' : 'walk'), 0.25, { speed: this.run ? this.speed / 2.6 : Math.max(0.6, this.speed / 1.3) });
    this.mixer.update(dt);
    if (this.lookTarget && this.head) this.#lookAt(dt);
  }

  #lookAt() {
    // turn the head toward a point (after the animation has posed it)
    const head = this.head; const wp = head.getWorldPosition(tmp);
    const dx = this.lookTarget.x - wp.x, dz = this.lookTarget.z - wp.z;
    let yaw = Math.atan2(dx, dz) - this.yaw; yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    yaw = Math.max(-1.0, Math.min(1.0, yaw));
    const pitch = Math.max(-0.4, Math.min(0.5, -Math.atan2(this.lookTarget.y - wp.y, Math.hypot(dx, dz))));
    this.lookW = (this.lookW ?? 0);
    head.rotation.y += yaw * 0.7; head.rotation.x += pitch * 0.6;
    if (this.neck) this.neck.rotation.y += yaw * 0.3;
  }
}
