import * as THREE from 'three';

const ease = {
  linear: t => t,
  inOut: t => t * t * (3 - 2 * t),
  out: t => 1 - (1 - t) ** 3,
  in: t => t ** 3,
};

/**
 * Cutscene director. Everything is a promise so scenes read as scripts:
 *   await d.shot({ from, to, look, lookTo, duration: 4 });
 *   await d.say('Escort', 'Ladies first!');
 * The director owns the camera while `active`; the player's camera resumes after `end()`.
 */
export class Director {
  constructor({ camera, renderer, ui, input, audio }) {
    Object.assign(this, { camera, renderer, ui, input, audio });
    this.active = false;
    this.tasks = new Set();
    this.shake = 0; this.handheld = 0;
    this.base = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 55 };
    this.t = 0;
    this.skipping = false;
  }

  begin({ letterbox = true, broadcast = false } = {}) {
    this.active = true;
    this.ui.letterbox(letterbox);
    this.setBroadcast(broadcast);
    this.input.releaseLock();
    this.base.pos.copy(this.camera.position);
    const dir = new THREE.Vector3(); this.camera.getWorldDirection(dir);
    this.base.look.copy(this.camera.position).addScaledVector(dir, 5);
    this.base.fov = this.camera.fov;
  }

  async end({ fov = 55 } = {}) {
    this.ui.letterbox(false);
    this.setBroadcast(false);
    this.handheld = 0;
    this.camera.fov = fov; this.camera.updateProjectionMatrix();
    this.active = false;
  }

  setBroadcast(on, info) {
    this.broadcastTarget = on ? 1 : 0;
    this.ui.broadcast(on, info);
  }

  /** Run a per-frame task until it returns true. */
  task(fn) { return new Promise(res => { const t = { fn, res }; this.tasks.add(t); }); }

  wait(s) { let e = 0; return this.task(dt => (e += dt) >= s); }

  /** Animate the camera between two framings. Vectors or [x,y,z] arrays. */
  shot({ from, to, look, lookTo, fov = 45, fovTo, duration = 3, curve = 'inOut', handheld = 0 }) {
    const V = a => (a ? (a.isVector3 ? a.clone() : new THREE.Vector3(...a)) : null);
    const p0 = V(from), p1 = V(to) || p0, l0 = V(look), l1 = V(lookTo) || l0;
    const f1 = fovTo ?? fov;
    this.handheld = handheld;
    let e = 0;
    const apply = k => {
      this.base.pos.lerpVectors(p0, p1, k); this.base.look.lerpVectors(l0, l1, k);
      this.base.fov = fov + (f1 - fov) * k;
    };
    apply(0);
    if (duration <= 0) return Promise.resolve();
    return this.task(dt => { e += dt; const k = ease[curve](Math.min(1, e / duration)); apply(k); return e >= duration; });
  }

  /** Hold the camera on a moving subject (function returning a Vector3) from an offset. */
  follow(getTarget, offset, { duration = 3, fov = 40, lookOffset = [0, 1.5, 0], handheld = 0.4 } = {}) {
    this.handheld = handheld; this.base.fov = fov;
    let e = 0; const off = new THREE.Vector3(...offset), lo = new THREE.Vector3(...lookOffset);
    return this.task(dt => {
      e += dt; const t = getTarget();
      this.base.pos.lerp(t.clone().add(off), Math.min(1, dt * 3));
      this.base.look.lerp(t.clone().add(lo), Math.min(1, dt * 5));
      return e >= duration;
    });
  }

  async say(speaker, text, { duration, voice = 'neutral', wait = true } = {}) {
    const d = duration ?? Math.max(2.2, text.split(/\s+/).length * 0.36 + 0.8);
    this.ui.subtitle(speaker, text);
    this.audio?.murmur?.(voice, d);
    if (wait) {
      let e = 0;
      await this.task(dt => { e += dt; return e >= d || (e > 0.4 && (this.input.take('advance') || this.input.take('click'))); });
      this.ui.subtitle(null);
    }
  }

  async fade(to, s = 1) {
    const u = this.renderer.grade.uniforms.fade; const from = u.value; let e = 0;
    await this.task(dt => { e += dt; u.value = from + (to - from) * ease.inOut(Math.min(1, e / s)); return e >= s; });
  }

  async shock(to, s = 1) {
    const u = this.renderer.grade.uniforms.shock; const from = u.value; let e = 0;
    await this.task(dt => { e += dt; u.value = from + (to - from) * ease.inOut(Math.min(1, e / s)); return e >= s; });
  }

  choose(prompt, options) { return this.ui.choice(prompt, options, this.input); }

  update(dt) {
    this.t += dt;
    for (const t of [...this.tasks]) if (t.fn(dt)) { this.tasks.delete(t); t.res(); }
    const g = this.renderer.grade.uniforms.broadcast;
    g.value += ((this.broadcastTarget || 0) - g.value) * Math.min(1, dt * 4);
    if (!this.active) return;
    const c = this.camera;
    c.position.copy(this.base.pos);
    if (this.handheld) {
      const t = this.t, h = this.handheld * 0.02;
      c.position.x += Math.sin(t * 1.3) * h + Math.sin(t * 3.1) * h * 0.4;
      c.position.y += Math.sin(t * 1.7 + 1) * h * 0.8;
    }
    c.lookAt(this.base.look);
    if (this.handheld) c.rotation.z += Math.sin(this.t * 0.9) * 0.004 * this.handheld;
    if (Math.abs(c.fov - this.base.fov) > 0.01) { c.fov = this.base.fov; c.updateProjectionMatrix(); }
    this.renderer.focus.copy(this.base.look);
  }
}
