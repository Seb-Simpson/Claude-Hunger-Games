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
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _q4 = new THREE.Quaternion();
const _m = new THREE.Matrix4(), _X = new THREE.Vector3(1, 0, 0), _Yax = new THREE.Vector3(0, 1, 0);

/**
 * Gestures layered over whatever animation is playing: arms are aimed at world-space directions or points, so a
 * character can reach for someone, hug, raise a hand, or give the three-finger salute without a dedicated clip.
 * Each pose returns, per arm, where the upper arm and forearm should point (f = forward, u = up, r = their right).
 */
/** Two-bone IK: where the elbow goes for a shoulder S to reach T with segment lengths L1, L2, bending toward `pole`. */
function ik(S, T, L1, L2, pole) {
  const d = Math.min(L1 + L2 - 1e-3, Math.max(1e-3, S.distanceTo(T))), dir = T.clone().sub(S).normalize();
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const perp = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  return S.clone().addScaledVector(dir, a).addScaledVector(perp, h);
}

/** A relaxed hand: the finger rotations of the seated idle (hands resting on the knees, loosely curled), read once. */
let RELAXED = null;
function relaxed(bone) {
  if (!RELAXED) {
    RELAXED = new Map(); const clip = CLIPS.sit;
    for (const t of clip?.tracks || []) { const [n, prop] = t.name.split('.'); if (prop === 'quaternion' && /^(thumb|index|middle|ring|pinky)_/.test(n)) RELAXED.set(n, new THREE.Quaternion().fromArray(t.values, 0)); }
  }
  return RELAXED.get(bone);
}

/** clips where the hand holds or grips something: leave their fingers alone */
const GRIP = /Sword|Punch|Melee|Spell|Torch|Lantern|Carry|Phone|PickUp|Fixing|Push|Rail|Consume|Shoot|Bow/i;

const POSES = {
  // the District 12 salute: three fingers to the lips, then held out high toward the crowd
  salute: (t, A) => t < 0.9 ? { r: [A.f(0.55).add(A.u(-0.55)).add(A.r(0.15)), A.u(0.9).add(A.f(0.25)).add(A.r(-0.55))] }
                            : { r: [A.f(0.85).add(A.u(0.5)).add(A.r(0.1)), A.f(0.75).add(A.u(0.65))] },
  raiseHand: (t, A) => ({ r: [A.f(0.35).add(A.u(0.9)).add(A.r(0.15)), A.u(1).add(A.f(0.3))], open: ['r'] }),
  // arms round someone in front: elbows out, forearms wrapping inward
  hug: (t, A) => ({ r: [A.f(0.8).add(A.r(0.5)).add(A.u(-0.2)), A.f(0.55).add(A.r(-0.7)).add(A.u(0.05))], l: [A.f(0.8).add(A.r(-0.5)).add(A.u(-0.25)), A.f(0.55).add(A.r(0.7))], open: ['l', 'r'] }),
  // reach for a point (a face, a hand): upper arm toward it with the elbow low, forearm onto it
  reach: (t, A, g) => ({ r: [g.target.clone().sub(A.shoulder('r')).normalize().add(A.u(-0.35)), g.target.clone().sub(A.elbow('r')).normalize()], open: ['r'] }),
  contact: (t, A, g) => {
    const side = g.side || 'r', S = A.shoulder(side), E = A.elbow(side), T = g.target.clone().add(g.offset ??= A.u(0));
    const joint = ik(S, T, E.distanceTo(S), E.distanceTo(A.hand(side)), A.u(-1).add(A.r(side === 'r' ? 0.4 : -0.4)));
    return { [side]: [joint.clone().sub(S), T.clone().sub(joint)] };
  },
  // knife and fork: forearms dip to the plate and the right hand comes up to the mouth every couple of seconds
  eat: (t, A) => { const k = Math.max(0, Math.sin(t * 2.4)) ** 2; return { r: [A.f(0.55).add(A.u(-0.75)).add(A.r(0.25)), A.f(0.95 - 0.7 * k).add(A.u(-0.25 + 1.15 * k)).add(A.r(-0.35 * k))], l: [A.f(0.55).add(A.u(-0.75)).add(A.r(-0.25)), A.f(0.95).add(A.u(-0.3)).add(A.r(0.15))] }; },
  // Use the rig's existing two-bone solve to keep the hand at the ear while the elbow hangs down.
  tuckHair: (t, A, g) => {
    const shoulder = A.shoulder('r'), elbow = A.elbow('r');
    // The arm solver places the wrist. Allow for the open hand so the fingertips meet the hair.
    g.wristOffset ??= A.f(-0.16).add(A.r(0.085)).add(A.u(-0.075));
    const wrist = g.target.clone().add(g.wristOffset);
    const bend = ik(shoulder, wrist, elbow.distanceTo(shoulder), A.hand('r').distanceTo(elbow), A.u(-1));
    return { r: [bend.clone().sub(shoulder), wrist.sub(bend)], open: ['r'] };
  },
  // a glass held up at eye level and turned slowly in the light
  inspect: (t, A) => ({ r: [A.f(0.45).add(A.u(-0.65)).add(A.r(0.35)), A.f(0.55).add(A.u(0.85)).add(A.r(-0.2 + 0.08 * Math.sin(t * 1.3)))] }),
  wave: (t, A) => ({ r: [A.f(0.25).add(A.u(0.85)).add(A.r(0.45)), A.u(1).add(A.r(0.35 * Math.sin(t * 7)))], open: ['r'] }),
  // a fingertip tracing on a surface: reach for the target, with the path supplied by the scene
  draw: (t, A, g) => { const p = g.path ? g.path(t) : g.target; return { r: [p.clone().sub(A.shoulder('r')).normalize().add(A.u(-0.3)), p.clone().sub(A.elbow('r')).normalize()] }; },
  // a bow: the left arm straight out toward the aim; the right hand placed by two-bone IK, from the string (at rest)
  // back to the corner of the mouth (full draw), elbow out behind
  bow: (t, A, g) => {
    const k = g.draw ?? 0, S = A.shoulder('r'), aim = g.target.clone().sub(A.shoulder('l')).normalize();
    const L1 = A.elbow('r').distanceTo(S), L2 = A.hand('r').distanceTo(A.elbow('r'));
    const anchor = A.head().addScaledVector(aim, 0.1).add(A.r(0.05)).add(A.u(-0.08));
    const atRest = A.shoulder('l').addScaledVector(aim, 0.25).add(A.r(0.1));
    const T = atRest.lerp(anchor, k);
    const pole = A.r(1).addScaledVector(aim, -0.7).add(A.u(0.25)).normalize();
    const elbow = ik(S, T, L1, L2, pole);
    return { l: [aim, aim], r: [elbow.clone().sub(S).normalize(), T.clone().sub(elbow).normalize()] };
  },
  give: (t, A) => ({ r: [A.f(0.7).add(A.u(-0.6)).add(A.r(0.1)), A.f(1).add(A.u(0.1)), 1], l: [A.f(0.7).add(A.u(-0.6)).add(A.r(-0.1)), A.f(1).add(A.u(0.1)), -1], open: ['l', 'r'] }),
};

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
    this.bones = {};
    object.traverse(o => { if (o.isBone) { this.bones[o.name] = o; o.userData.rest = o.quaternion.clone(); } if (o.isBone && o.name === 'Head') this.head = o; if (o.isBone && o.name === 'neck_01') this.neck = o; });
    this.fingers = { l: [], r: [] };
    for (const [n, b] of Object.entries(this.bones)) { const m = /^(thumb|index|middle|ring|pinky)_0\d_(l|r)$/.exec(n); if (m) this.fingers[m[2]].push(b); }
    object.add(blob());
    this.play(look.anim || 'idle', 0);
    this.mixer.update(Math.random() * 3);
    this.timeScale = 0.9 + Math.random() * 0.2;
    this.mixer.timeScale = this.timeScale;
  }

  /** Layer a gesture over the current animation for `dur` seconds (Infinity holds it until gesture(null)). */
  gesture(name, { dur = 2.5, target = null, nod = 0, path = null } = {}) {
    if (!name) { if (this.g) this.g.out = true; return; }
    this.g = { name, t: 0, dur, path, target: target && (target.isVector3 ? target.clone() : new THREE.Vector3(...target)), w: 0, out: false };
    if (nod) this.nodT = nod;
    return new Promise(res => (this.g.done = res));
  }
  nod(seconds = 1.2) { this.nodT = seconds; }

  /** World position of a hand (for props held in it). */
  handPosition(side = 'r', out = new THREE.Vector3()) { const h = this.bones['hand_' + side]; return h ? h.getWorldPosition(out) : out.copy(this.position).setY(this.position.y + 1); }

  #applyGesture(dt) {
    const g = this.g;
    if (this.nodT > 0) { this.nodT -= dt; if (this.head) this.head.rotation.x += Math.sin((1.2 - this.nodT) * 10) * 0.22 * Math.min(1, this.nodT * 3); }
    if (!g) return;
    g.t += dt;
    if (g.t > g.dur) g.out = true;
    g.w = g.out ? Math.max(0, g.w - dt * 2.5) : Math.min(1, g.w + dt * 3.5);
    if (g.out && g.w <= 0) { this.g = null; g.done?.(); return; }
    this.object.updateMatrixWorld(true);
    const y = this.yaw, F = new THREE.Vector3(Math.sin(y), 0, Math.cos(y)), R = new THREE.Vector3(-Math.cos(y), 0, Math.sin(y)), U = new THREE.Vector3(0, 1, 0);
    const B = this.bones;
    const A = { f: k => F.clone().multiplyScalar(k), u: k => U.clone().multiplyScalar(k), r: k => R.clone().multiplyScalar(k),
      shoulder: s => B['upperarm_' + s].getWorldPosition(new THREE.Vector3()), elbow: s => B['lowerarm_' + s].getWorldPosition(new THREE.Vector3()),
      hand: s => B['hand_' + s].getWorldPosition(new THREE.Vector3()), head: () => (this.head ? this.head.getWorldPosition(new THREE.Vector3()) : this.position.clone().setY(this.position.y + 1.6)) };
    const pose = POSES[g.name]?.(g.t, A, g); if (!pose) return;
    for (const side of ['r', 'l']) if (pose[side]) this.#arm(side, pose[side][0], pose[side][1], g.w, pose[side][2]);
    if (g.name === 'contact' && g.w === 1) {
      const palm = B['middle_01_' + (g.side || 'r')].getWorldPosition(new THREE.Vector3());
      g.offset.addScaledVector(g.target.clone().sub(palm), Math.min(1, dt * 12)).clampLength(0, 0.25);
    }
    // an open hand (offering, waving, reaching): fingers ease out of the clip's grip toward the relaxed rest pose
    for (const side of pose.open || []) for (const f of this.fingers[side]) f.quaternion.slerp(f.userData.rest, g.w * 0.6);
    if (g.name === 'tuckHair' && g.w === 1) {
      // Account for the open hand's changing angle as the elbow bends.
      const finger = B.middle_03_r.getWorldPosition(new THREE.Vector3());
      g.wristOffset.addScaledVector(g.target.clone().sub(finger), Math.min(1, dt * 12)).clampLength(0, 0.24);
    }
  }

  /**
   * Pose one arm as a real limb: the upper arm points along d1 and turns about its own length so the elbow's hinge
   * lies across the bend; the forearm then only bends about that hinge (an elbow can't twist), so the sleeve and
   * skin around the joint never corkscrew. Any turn of the palm goes to the wrist, capped at what a wrist can do.
   * Rig facts (measured in tools/lab/riglab): each arm bone runs along local +Y and the elbow bends about the
   * upper arm's local +X, the forearm swinging toward +Z.
   */
  #arm(side, d1, d2, w, palm = 0) {
    const B = this.bones, ua = B['upperarm_' + side], la = B['lowerarm_' + side], hand = B['hand_' + side];
    if (!ua || !la || !ua.parent) return;
    const Y = _a.copy(d1).normalize(), F = _b.copy(d2).normalize();
    // hinge: across the bend; for a nearly straight arm keep the animation's own twist
    const X = _c.crossVectors(Y, F);
    const straight = X.length() < 0.15;
    if (straight) { _m.extractRotation(ua.matrixWorld); X.setFromMatrixColumn(_m, 0); }
    X.addScaledVector(Y, -X.dot(Y)).normalize();
    const Z = _d.crossVectors(X, Y).normalize();
    _m.makeBasis(X, Y, Z); _q.setFromRotationMatrix(_m);
    // world -> parent-local, blended over the animated pose
    const local = ua.parent.getWorldQuaternion(_q3).invert().multiply(_q);
    ua.quaternion.slerp(local, w); ua.updateMatrixWorld(true);
    // forearm: a pure bend about local X, by the angle between upper arm and forearm
    const bend = Math.acos(Math.max(-1, Math.min(1, Y.dot(F))));
    _q2.setFromAxisAngle(_X, Math.min(bend, 2.6));
    if (palm) _q2.multiply(_q4.setFromAxisAngle(_Yax, Math.max(-0.5, Math.min(0.5, palm * 0.35)))); // the radius rolls a little
    la.quaternion.slerp(_q2, w); la.updateMatrixWorld(true);
    if (palm && hand) { _q2.setFromAxisAngle(_Yax, Math.max(-1.2, Math.min(1.2, palm * 0.65))); hand.quaternion.slerp(_q4.copy(hand.quaternion).multiply(_q2), w); hand.updateMatrixWorld(true); }
  }

  get position() { return this.object.position; }

  action(name) {
    if (!this.actions[name]) {
      const clip = CLIPS[name]; if (!clip) { console.warn('missing clip', name); return null; }
      this.actions[name] = this.mixer.clipAction(clip);
    }
    return this.actions[name];
  }

  play(name, fade = 0.35, { once = false, speed = 1, restart = false, at = 0 } = {}) {
    const a = this.action(name); if (!a) return;
    if (a === this.current) {
      if (!restart) { if (speed !== a.getEffectiveTimeScale() && !once) a.setEffectiveTimeScale(speed); return; }
      a.reset(); a.setEffectiveTimeScale(speed); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = once; a.time = at; a.play(); return;
    }
    a.reset(); a.setEffectiveTimeScale(speed); a.setEffectiveWeight(1);
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = once; a.time = at;
    if (this.current) a.crossFadeFrom(this.current, fade, false); else a.play();
    a.play();
    this.current = a;
  }

  /** Progress through the current clip, 0..1 (clamped one-shots stay at 1). */
  progress() { const a = this.current; if (!a) return 1; const d = a.getClip().duration || 1; return Math.min(1, a.time / d); }

  face(x, z) { this.targetYaw = Math.atan2(x - this.position.x, z - this.position.z); }
  setYaw(y) { this.yaw = y; this.targetYaw = null; this.object.rotation.y = y; }

  /** Walk along waypoints. Resolves on arrival. */
  walkTo(points, { speed = 1.35, run = false, rest = 'idle' } = {}) {
    if (!Array.isArray(points[0])) points = [points];
    if (this.seated) { this.seated = null; this.fixedY = false; } // getting up: the floor carries them again
    this.path = points.map(p => new THREE.Vector3(p[0], 0, p[1]));
    this.routed = false;
    this.speed = speed; this.run = run;
    this.rest = rest; // whatever pose they held before (sitting, leaning) ends when they get up and walk
    this.play(run ? 'jog' : (this.formal ? 'walkFormal' : 'walk'), 0.3, { speed: run ? speed / 2.6 : speed / 1.3 });
    return new Promise(res => { this.arrive = res; });
  }
  stop() { this.path = null; this.play(this.rest || 'idle'); this.arrive?.(); this.arrive = null; }
  /** Stop on the spot (used when a scene repositions someone): no path, resting pose, pending walk resolved. */
  halt(rest) {
    if (rest) this.rest = rest;
    // moved somewhere by a scene without walking: they're no longer on the seat (sitOn re-seats them if wanted)
    if (this.seated && rest !== 'sit' && rest !== 'sitTalk') { this.seated = null; this.fixedY = false; if (/sit/i.test(this.rest || '')) this.rest = 'idle'; }
    this.path = null; this.play(this.rest || 'idle', 0.2); const a = this.arrive; this.arrive = null; a?.(); }

  update(dt, world) {
    // route around walls, ropes and furniture: any straight leg that would pass through something is replaced by a path
    if (this.path?.length && world && !this.routed && !this.noRoute) {
      // a few route searches per frame at most: a crowd setting off at once waits a frame or two instead of freezing it
      if (world.routeBudget !== undefined && world.routeBudget <= 0) { this.mixer.update(dt); return; }
      if (world.routeBudget !== undefined) world.routeBudget--;
      this.routed = true;
      const out = []; let ax = this.position.x, az = this.position.z;
      for (const t of this.path) {
        if (!world.clear(ax, az, t.x, t.z, 0.22, null)) {
          const r = world.findPath(ax, az, t.x, t.z, 0.22);
          if (r) for (const [x, z] of r) out.push(new THREE.Vector3(x, 0, z)); else out.push(t);
        } else out.push(t);
        ax = t.x; az = t.z;
      }
      this.path = out;
      world.onRoute?.(this, out);
    }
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
    if (world && !this.fixedY) this.position.y += (world.heightAt(this.position.x, this.position.z, this.position.y) - this.position.y) * Math.min(1, dt * 12);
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
    // the library's talking clips gesture like a semaphore: blend the calm pose (standing or seated) under them,
    // so people talk with their hands rather than signal with them
    const clipName = this.current?.getClip().name || '', talking = /Talking/.test(clipName);
    if (talking || this._calmW) {
      const seatedTalk = /Sitting/.test(clipName);
      for (const [key, src] of [['_calmStand', CLIPS.idle], ['_calmSit', CLIPS.sit]]) {
        if (!src) continue;
        if (!this[key]) { this[key] = this.mixer.clipAction(src.clone()); this[key].play(); this[key].setEffectiveWeight(0); }
        const want = talking && (key === '_calmSit') === seatedTalk ? 0.85 : 0;
        const w = this[key].getEffectiveWeight();
        this[key].setEffectiveWeight(w + (want - w) * Math.min(1, dt * 4));
      }
      this._calmW = (this._calmStand?.getEffectiveWeight() || 0) + (this._calmSit?.getEffectiveWeight() || 0) > 0.01;
    }
    // Restore the sampled pose before the mixer runs, including bones with constant animation tracks.
    if (this.headPose) this.head.quaternion.copy(this.headPose);
    if (this.neckPose) this.neck.quaternion.copy(this.neckPose);
    this.mixer.update(dt);
    if (this.head) (this.headPose ??= new THREE.Quaternion()).copy(this.head.quaternion);
    if (this.neck) (this.neckPose ??= new THREE.Quaternion()).copy(this.neck.quaternion);
    // the library clips clench every hand into a claw; ease idle hands toward a relaxed curl (close up only —
    // nobody sees fingers past a few metres). Clips that hold something keep their grip.
    if (this.relaxHands !== false && !GRIP.test(this.current?.getClip().name || '') && (this.nearCamera ?? true))
      for (const s of ['l', 'r']) for (const f of this.fingers[s]) { const q = relaxed(f.name); if (q) f.quaternion.slerp(q, 0.75); }
    // seated on something that isn't the clip's 46 cm: bend the knees so the feet still rest on the floor
    if (this.seated?.floor !== undefined && this.plantFeet !== false) this.#plantFeet(this.seated.floor);
    if (this.lookTarget && this.head) this.#lookAt(dt);
    if (this.g || this.nodT > 0) this.#applyGesture(dt);
  }

  /**
   * Two-bone leg IK: move each foot straight up or down until the ball of the foot is on the floor, bending at the
   * knee (in the plane the clip already bends it) and keeping the foot's angle to the shin.
   */
  #plantFeet(floorY) {
    const B = this.bones;
    this.object.updateMatrixWorld(true);
    for (const s of ['l', 'r']) {
      const th = B['thigh_' + s], ca = B['calf_' + s], ft = B['foot_' + s], ball = B['ball_' + s] || ft;
      if (!th || !ca || !ft) continue;
      const H = th.getWorldPosition(new THREE.Vector3()), K = ca.getWorldPosition(new THREE.Vector3()), F = ft.getWorldPosition(new THREE.Vector3()), Bl = ball.getWorldPosition(new THREE.Vector3());
      const dy = floorY + 0.017 - Bl.y; if (Math.abs(dy) < 0.008) continue;
      const T = F.clone(); T.y += dy;
      const L1 = K.distanceTo(H), L2 = F.distanceTo(K);
      const mid = H.clone().lerp(T, 0.5), pole = K.clone().sub(mid);
      if (pole.lengthSq() < 1e-6) pole.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      const knee = ik(H, T, L1, L2, pole.normalize());
      this.#turn(th, K, knee.clone().sub(H));
      const K2 = ca.getWorldPosition(new THREE.Vector3()), F2 = ft.getWorldPosition(new THREE.Vector3());
      this.#turn(ca, F2, T.clone().sub(K2));
    }
  }
  /** rotate `bone` (smallest turn, in world space) so the direction to its child's world position `cp` becomes `dir` */
  #turn(bone, cp, dir) {
    const bp = bone.getWorldPosition(_a), cur = _c.subVectors(cp, bp).normalize();
    _q.setFromUnitVectors(cur, dir.normalize());
    const target = _q.multiply(bone.getWorldQuaternion(_q2));
    bone.quaternion.copy(bone.parent.getWorldQuaternion(_q3).invert().multiply(target));
    bone.updateMatrixWorld(true);
  }

  #lookAt() {
    // turn the head toward a point (after the animation has posed it)
    const head = this.head; const wp = head.getWorldPosition(tmp);
    const dx = this.lookTarget.x - wp.x, dz = this.lookTarget.z - wp.z;
    let yaw = Math.atan2(dx, dz) - this.yaw; yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    yaw = Math.max(-0.72, Math.min(0.72, yaw));
    const pitch = Math.max(-0.4, Math.min(0.5, -Math.atan2(this.lookTarget.y - wp.y, Math.hypot(dx, dz))));
    this.lookW = (this.lookW ?? 0);
    head.rotation.y += yaw * 0.7; head.rotation.x += pitch * 0.6;
    if (this.neck) this.neck.rotation.y += yaw * 0.3;
  }
}
