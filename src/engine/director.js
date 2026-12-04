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
    // cinematic rig: a key light 45 degrees off the camera and a rim light behind the subject.
    // Always in the scene (intensity 0 when unused) so switching it on never recompiles shaders.
    // always in the scene (at zero when unused): toggling lights recompiles every shader
    const mk = (c) => { const l = new THREE.SpotLight(c, 0, 7, 0.55, 0.85, 1.6); l.visible = renderer.quality !== 'low'; renderer.scene.add(l, l.target); return l; };
    this.key = mk(0xffe6cc); this.rim = mk(0xcfe0ff);
    this.rigLevel = 0; this.rigTarget = 0;
    this.rigStyle = { key: 5, rim: 9, keyColor: 0xffe6cc, rimColor: 0xcfe0ff };
  }

  /** Per-scene rig colours/strengths (warm rim at dusk, cool at night...). */
  setRig(style) { Object.assign(this.rigStyle, style); this.key.color.set(this.rigStyle.keyColor); this.rim.color.set(this.rigStyle.rimColor); }

  begin({ letterbox = true, broadcast = false, sting = true } = {}) {
    this.active = true;
    this.ui.letterbox(letterbox);
    this.setBroadcast(broadcast, undefined, sting);
    this.input.releaseLock();
    this.base.pos.copy(this.camera.position);
    const dir = new THREE.Vector3(); this.camera.getWorldDirection(dir);
    this.base.look.copy(this.camera.position).addScaledVector(dir, 5);
    this.base.fov = this.camera.fov;
  }

  async end({ fov = 55 } = {}) {
    this.ui.letterbox(false);
    this.rigTarget = 0; this.rigLevel = 0; this.key.intensity = this.rim.intensity = 0; this.renderer.setDOF(0, 0);
    this.setBroadcast(false);
    this.handheld = 0;
    this.camera.fov = fov; this.camera.updateProjectionMatrix();
    this.active = false;
  }

  setBroadcast(on, info, opts = true) {
    // every time the Capitol goes live, its fanfare plays first (callers pass false, or { fanfare: false }, to skip it)
    const fanfare = typeof opts === 'object' ? opts.fanfare ?? true : opts;
    if (on && !this.onAir && fanfare) this.audio?.music?.sting(1.1);
    this.onAir = !!on;
    this.broadcastTarget = on ? 1 : 0;
    this.ui.broadcast(on, info);
    document.body.classList.toggle('on-air', !!on); // subtitles lift above the lower-third caption
  }

  /** Run a per-frame task until it returns true. */
  task(fn) { return new Promise(res => { const t = { fn, res }; this.tasks.add(t); }); }

  wait(s) { let e = 0; return this.task(dt => (e += dt) >= s); }

  /** Animate the camera between two framings. Vectors or [x,y,z] arrays. */
  shot({ from, to, look, lookTo, fov = 45, fovTo, duration = 3, curve = 'inOut', handheld = 0, rig, dof }) {
    this.shotRig = rig; this.shotDof = dof;
    const V = a => (a ? (a.isVector3 ? a.clone() : new THREE.Vector3(...a)) : null);
    const p0 = V(from), p1 = V(to) || p0, l0 = V(look), l1 = V(lookTo) || l0;
    const f1 = fovTo ?? fov;
    this.handheld = handheld;
    let e = 0;
    const apply = k => {
      this.base.pos.lerpVectors(p0, p1, k); this.base.look.lerpVectors(l0, l1, k);
      this.base.fov = fov + (f1 - fov) * k;
    };
    // a new shot is a cut: whatever camera move was still running stops here
    const id = this.shotId = (this.shotId || 0) + 1;
    apply(0);
    if (duration <= 0) return Promise.resolve();
    return this.task(dt => { if (id !== this.shotId) return true; e += dt; const k = ease[curve](Math.min(1, e / duration)); apply(k); return e >= duration; });
  }

  /**
   * A framing taken from a person, so a shot follows them wherever the scene put them (never aim at hand-typed
   * coordinates for someone who can move or sit). dist: metres in front of the face; side: fraction of dist to
   * their right (negative: left); height: camera above eye level; look: aim point above (+) or below (-) the eyes.
   * Spread into shot(): d.shot({ ...d.on(wren, { side: -0.4 }), duration: 0 }).
   */
  on(actor, { dist = 1.4, side = 0.35, height = 0.05, look = -0.05, fov = 36, to, clear = true } = {}) {
    const h = (actor.head || actor.object).getWorldPosition(new THREE.Vector3()), y = actor.yaw;
    const f = new THREE.Vector3(Math.sin(y), 0, Math.cos(y)), r = new THREE.Vector3(-Math.cos(y), 0, Math.sin(y));
    const at = (d, sd, ht) => { const p = h.clone().addScaledVector(f, d).addScaledVector(r, sd * d); p.y += ht; return p; };
    let from = at(dist, side, height);
    // a clear view of the face: if a cake stand, a candlestick or someone's head is in the way, look for a better
    // spot nearby (a little higher, the other side, a little closer) before settling
    if (clear) {
      const tries = [[dist, side, height], [dist, side, height + 0.2], [dist, side, height + 0.4], [dist, -side, height], [dist, -side, height + 0.25], [dist * 0.7, side, height + 0.15], [dist * 0.7, -side, height + 0.15],
        [dist * 1.4, side * 0.5, height + 0.45], [dist * 1.4, -side * 0.5, height + 0.45], [dist * 1.8, 0, height + 0.7]];
      for (const [d, sd, ht] of tries) { const p = at(d, sd, ht); if (this.#clearView(p, h, actor)) { from = p; break; } }
    }
    const out = { from, look: h.clone().setY(h.y + look), fov };
    if (to) { const t = this.on(actor, { dist, side, height, look, fov, ...to }); out.to = t.from; out.lookTo = t.look; out.fovTo = t.fov; }
    return out;
  }

  /** nothing solid between the camera and a face (people count: a head in the way is in the way) */
  #clearView(from, target, subject) {
    this._ray ??= new THREE.Raycaster();
    const dir = target.clone().sub(from), L = dir.length(); this._ray.set(from, dir.normalize()); this._ray.near = 0.05; this._ray.far = L - 0.25;
    // only plain solid scenery (no sprites, points, people or glass), and a framing check must never break a scene
    const meshes = []; const seg = new THREE.Box3().setFromPoints([from, target]).expandByScalar(0.5), bb = new THREE.Box3();
    this.renderer.scene.traverse(o => {
      if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || !o.visible || o.material?.transparent || o.material?.depthWrite === false) return;
      for (let q = o.parent; q; q = q.parent) if (!q.visible) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      if (bb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).intersectsBox(seg)) meshes.push(o);
    });
    try { if (this._ray.intersectObjects(meshes, false).length) return false; } catch { return true; }
    // and nobody else's head right by the lens (a cheek filling half the frame)
    let crowded = false;
    const own = new Set(); subject.object.traverse(o => own.add(o));
    this.renderer.scene.traverse(o => { if (crowded || !o.isBone || o.name !== 'Head' || own.has(o)) return; for (let q = o; q; q = q.parent) if (!q.visible) return; if (o.getWorldPosition(new THREE.Vector3()).distanceTo(from) < 0.9) crowded = true; });
    return !crowded;
  }

  /** Hold the camera on a moving subject (function returning a Vector3) from an offset. */
  follow(getTarget, offset, { duration = 3, fov = 40, lookOffset = [0, 1.5, 0], handheld = 0.4 } = {}) {
    this.handheld = handheld; this.base.fov = fov;
    let e = 0; const off = new THREE.Vector3(...offset), lo = new THREE.Vector3(...lookOffset);
    const id = this.shotId = (this.shotId || 0) + 1;
    return this.task(dt => {
      if (id !== this.shotId) return true;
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
    // close shots get the rig and a shallow focus; wide shots stay natural
    const dist = c.position.distanceTo(this.base.look);
    const close = this.shotRig ?? dist < 6.5;
    this.rigTarget = close ? 1 : 0;
    this.rigLevel += (this.rigTarget - this.rigLevel) * Math.min(1, dt * 3);
    if (this.rigLevel > 0.01) {
      const subj = this.base.look, toCam = c.position.clone().sub(subj); toCam.y = 0; toCam.normalize();
      const side = new THREE.Vector3(-toCam.z, 0, toCam.x);
      this.key.position.copy(subj).addScaledVector(toCam, 1.6).addScaledVector(side, 1.6).add(new THREE.Vector3(0, 0.9, 0));
      this.rim.position.copy(subj).addScaledVector(toCam, -1.8).addScaledVector(side, -0.7).add(new THREE.Vector3(0, 1.1, 0));
      this.key.target.position.copy(subj); this.rim.target.position.copy(subj);
    }
    this.key.intensity = this.rigStyle.key * this.rigLevel; this.rim.intensity = this.rigStyle.rim * this.rigLevel;
    if (this.rigLevel <= 0.02) this.key.intensity = this.rim.intensity = 0;
    const dof = this.shotDof ?? (c.fov <= 36 && dist < 8);
    this.renderer.setDOF(dist, dof && this.renderer.quality !== 'low' ? 0.75 : 0, Math.max(0.7, dist * 0.45));
    if (Math.abs(c.fov - this.base.fov) > 0.01) { c.fov = this.base.fov; c.updateProjectionMatrix(); }
    this.renderer.focus.copy(this.base.look);
  }
}
