import * as THREE from 'three';

const up = new THREE.Vector3(0, 1, 0);
const v = new THREE.Vector3(), w = new THREE.Vector3();
const ray = new THREE.Raycaster();

/**
 * Third-person controller. Modes:
 *  free   – normal movement
 *  guided – movement limited to a corridor (`leash` function clamps position), slower
 *  locked – no movement, but the player can still look around (used during speeches)
 *  none   – a cutscene owns the camera
 */
export class Player {
  constructor(actor, camera, input, world) {
    this.actor = actor; this.camera = camera; this.input = input; this.world = world;
    this.yaw = Math.PI; this.pitch = 0.12;
    this.dist = 2.6; this.height = 1.55; this.shoulder = 0.42; this.distTarget = 2.6;
    this.mode = 'free';
    this.walkSpeed = 1.5; this.runSpeed = 3.4;
    this.speedScale = 1;
    this.radius = 0.28;
    this.leash = null;
    this.camPos = new THREE.Vector3();
    this.lookAt = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.onStep = null;
    this.lookLimit = null; // {yaw, range} for locked mode
  }

  get position() { return this.actor.position; }

  setMode(m, opts = {}) {
    this.mode = m;
    this.leash = opts.leash ?? null;
    this.speedScale = opts.speed ?? 1;
    this.lookLimit = opts.lookLimit ?? null;
    if (m !== 'free' && m !== 'guided') { this.vel.set(0, 0, 0); if (!this.actor.path?.length) this.actor.play(this.actor.rest || 'idle'); }
  }

  /** Point the camera behind the player facing a direction. */
  faceCamera(yaw, pitch = 0.1) { this.yaw = yaw; this.pitch = pitch; }

  update(dt, cameraOwned) {
    if (this.mode === 'action' && this.action) { this.action.update(dt, cameraOwned); return; }
    const inp = this.input, a = this.actor;
    if (!cameraOwned) {
      const look = inp.consumeLook();
      this.yaw -= look.x * 0.0026; this.pitch = THREE.MathUtils.clamp(this.pitch + look.y * 0.0022, -0.55, 0.75);
      if (this.lookLimit) {
        let d = this.yaw - this.lookLimit.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
        this.yaw = this.lookLimit.yaw + THREE.MathUtils.clamp(d, -this.lookLimit.range, this.lookLimit.range);
      }
    } else inp.consumeLook();

    let moving = false, fast = false, phaseBefore;
    if ((this.mode === 'free' || this.mode === 'guided') && !cameraOwned) {
      const ax = inp.axis();
      const run = this.mode === 'free' && inp.held('sprint');
      const speed = (run ? this.runSpeed : this.walkSpeed) * this.speedScale;
      // camera-relative direction
      const fwd = v.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const right = w.crossVectors(fwd, up).normalize();
      const want = fwd.multiplyScalar(ax.y).addScaledVector(right, ax.x);
      const mag = Math.min(1, want.length());
      if (mag > 0.05) want.normalize().multiplyScalar(speed * mag); else want.set(0, 0, 0);
      this.vel.lerp(want, Math.min(1, dt * 9));
      moving = this.vel.lengthSq() > 0.04;
      const p = a.position;
      p.x += this.vel.x * dt; p.z += this.vel.z * dt;
      this.world.resolve(p, this.radius, p.y);
      if (this.crowd) for (const o of this.crowd) {
        if (o.followSpec) continue;
        const dx = p.x - o.position.x, dz = p.z - o.position.z, d = Math.hypot(dx, dz), r = this.radius + 0.24;
        if (d < r && d > 1e-4 && Math.abs(o.position.y - p.y) < 1) { p.x += dx / d * (r - d); p.z += dz / d * (r - d); }
      }
      if (this.leash) this.leash(p);
      if (moving) a.targetYaw = Math.atan2(this.vel.x, this.vel.z);
      a.externalMotion = moving;
      fast = this.vel.length() > this.walkSpeed * 1.25;
      a.play(moving ? (fast ? 'jog' : 'walk') : 'idle', 0.25, { speed: moving ? (fast ? this.vel.length() / 2.6 : Math.max(0.6, this.vel.length() / 1.3)) : 1 });
      if (moving) phaseBefore = a.progress();
      this.world.updateZones(p, p.y);
    }
    a.update(dt, this.world);
    if (moving) {
      // Walk_Loop lands on the heel at phase 0; Jog_Fwd_Loop lands on the forefoot at 0.04.
      // The opposite foot follows half a cycle later. Compare across the actual mixer update.
      const plant = fast ? 0.04 : 0, phase = a.progress();
      const halfStep = p => Math.floor((p - plant) * 2);
      if (halfStep(phaseBefore) !== halfStep(phase + (phase < phaseBefore ? 1 : 0))) this.onStep?.(fast);
    }

    if (!cameraOwned) this.#camera(dt);
  }

  cameraNow(dt) { this.#camera(dt); }

  #camera(dt) {
    const p = this.actor.position;
    const target = v.set(p.x, p.y + this.height, p.z);
    const back = w.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const pivot = target.clone().addScaledVector(right, this.shoulder);
    this.dist += (this.distTarget - this.dist) * Math.min(1, dt * 3);
    const desired = pivot.clone().addScaledVector(back, this.dist);
    // A scene cut can put the player an entire set away from the previous camera.
    if (this.camPos.distanceToSquared(desired) > 36 || this.camPos.lengthSq() === 0) this.camPos.copy(desired);
    else this.camPos.lerp(desired, Math.min(1, dt * 14));
    // Sweep from the actor to the actual camera, including its shoulder offset and smoothing.
    if (this.world.occluders.length) {
      const offset = this.camPos.clone().sub(target), length = offset.length();
      if (length > 0.001) {
        ray.set(target, offset.divideScalar(length)); ray.far = length + 0.18;
        const hit = ray.intersectObjects(this.world.occluders, false)[0];
        if (hit) this.camPos.copy(target).addScaledVector(ray.ray.direction, Math.max(0, hit.distance - 0.18));
      }
    }
    this.lookAt.copy(pivot).addScaledVector(back, -4);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.lookAt);
  }
}
