import * as THREE from 'three';
import { Renderer } from '/src/engine/renderer.js';
import { loadClips, CLIPS, SEAM, SKIN, HAIR } from '/src/engine/people.js';
import { Actor } from '/src/engine/actor.js';
import { plane, pbr } from '/src/engine/assets.js';

/**
 * Rig lab: one person at a time, frozen on any frame of any clip (or gesture), framed close on the joints.
 * Driven from tests:  __lab.pose({ who, clip, t, gesture, target })  then  __lab.view('arms-front' | 'arms-side' | 'full' | 'hips-side')
 * __lab.measure() returns joint angles and twist per arm (degrees) so bad elbows show up as numbers, not just pictures.
 */
const r = new Renderer(document.getElementById('view'));
await r.setSky('/assets/hdri/bell_park_dawn_2k.hdr', { intensity: 0.9 });
r.scene.add(plane(30, 30, pbr('cobblestone_floor_04', { size: 2.2 })));
await loadClips();
const SPECS = {
  girl: { sex: 'f', outfit: 'Peasant', hair: 'Hair_Long', cloth: SEAM[0], cloth2: SEAM[3], skin: SKIN[0], hairColor: HAIR[2], hero: true },
  man: { sex: 'm', outfit: 'Peasant', hair: 'Hair_SimpleParted', cloth: SEAM[1], cloth2: SEAM[5], skin: SKIN[2], hairColor: HAIR[0], hero: true },
  ranger: { sex: 'f', outfit: 'Ranger', hair: 'Hair_Buns', cloth: SEAM[2], skin: SKIN[3], hairColor: HAIR[1], hero: true },
  rangerM: { sex: 'm', outfit: 'Ranger', hair: 'Hair_Buzzed', cloth: 0xf4f2ee, cloth2: 0xdedbd4, skin: SKIN[4], hairColor: HAIR[0], hero: true },
};
const actors = {};
for (const [k, s] of Object.entries(SPECS)) { const a = await Actor.create(s, r.scene); a.object.visible = false; actors[k] = a; }
let cur = actors.girl;
const lab = document.getElementById('lab');
window.__lab = {
  clips: () => Object.keys(CLIPS),
  pose({ who = 'girl', clip = 'idle', t = 0.5, gesture = null, target = null, frames = 40 } = {}) {
    for (const a of Object.values(actors)) a.object.visible = false;
    cur = actors[who]; cur.object.visible = true;
    cur.position.set(0, 0, 0); cur.setYaw(0); cur.g = null;
    cur.mixer.stopAllAction(); cur.current = null; cur.mixer.timeScale = 1;
    cur.play(clip, 0);
    const d = cur.current.getClip().duration; cur.current.time = d * t; cur.mixer.update(0);
    cur.mixer.timeScale = 0; // frozen on this frame; update() still re-applies the pose and any gesture on top
    if (gesture) cur.gesture(gesture, { dur: 99, target });
    for (let i = 0; i < (gesture ? frames : 1); i++) cur.update(1 / 30);
    lab.textContent = `${who} · ${clip} @${t}${gesture ? ' · ' + gesture : ''}`;
    cur.object.updateMatrixWorld(true);
    return this.measure();
  },
  view(v = 'full') {
    const B = cur.bones, P = new THREE.Vector3();
    const at = n => B[n].getWorldPosition(new THREE.Vector3());
    const c = r.camera;
    if (v === 'full') { c.position.set(0, 1.1, 3.2); c.lookAt(0, 0.95, 0); c.fov = 40; }
    if (v === 'side') { c.position.set(3.4, 1.1, 0); c.lookAt(0, 0.95, 0); c.fov = 40; }
    if (v === 'arms-front') { P.copy(at('spine_03')); c.position.set(P.x, P.y + 0.1, P.z + 1.5); c.lookAt(P.x, P.y - 0.15, P.z); c.fov = 50; }
    if (v === 'arms-back') { P.copy(at('spine_03')); c.position.set(P.x, P.y + 0.1, P.z - 1.5); c.lookAt(P.x, P.y - 0.15, P.z); c.fov = 50; }
    if (v === 'arm-r') { P.copy(at('lowerarm_r')); c.position.set(P.x - 0.9, P.y + 0.15, P.z + 0.5); c.lookAt(P); c.fov = 40; }
    if (v === 'arm-l') { P.copy(at('lowerarm_l')); c.position.set(P.x + 0.9, P.y + 0.15, P.z + 0.5); c.lookAt(P); c.fov = 40; }
    if (v === 'hips-side') { P.copy(at('pelvis')); c.position.set(P.x + 1.8, P.y + 0.1, P.z); c.lookAt(P.x, P.y - 0.2, P.z); c.fov = 45; }
    c.updateProjectionMatrix(); r.focus.copy(P);
    r.render(1 / 60, performance.now() / 1000);
  },
  /** the elbow's hinge axis in upper-arm space, from the current pose: (upper x fore) in the upperarm bone's local frame */
  hinge(side = 'r') {
    const B = cur.bones, ua = B['upperarm_' + side], la = B['lowerarm_' + side], h = B['hand_' + side];
    const S = ua.getWorldPosition(new THREE.Vector3()), E = la.getWorldPosition(new THREE.Vector3()), H = h.getWorldPosition(new THREE.Vector3());
    const n = E.clone().sub(S).normalize().cross(H.clone().sub(E).normalize());
    const len = n.length(); n.normalize();
    const q = ua.getWorldQuaternion(new THREE.Quaternion()).invert();
    return { axis: n.applyQuaternion(q).toArray().map(v => +v.toFixed(3)), strength: +len.toFixed(3), boneAxis: la.position.clone().normalize().toArray().map(v => +v.toFixed(3)), restLocal: la.quaternion.toArray().map(v => +v.toFixed(3)) };
  },
  /** where the body really is in this frame: lowest skinned vertex near the hips (what sits on a seat), soles, pelvis bone */
  body() {
    let mesh; cur.object.traverse(o => { if (o.isSkinnedMesh) mesh = o; });
    const P = mesh.geometry.attributes.position, v = new THREE.Vector3(), pel = cur.bones.pelvis.getWorldPosition(new THREE.Vector3());
    let butt = Infinity, sole = Infinity, minAll = Infinity;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); mesh.applyBoneTransform(i, v); v.applyMatrix4(mesh.matrixWorld);
      minAll = Math.min(minAll, v.y);
      if (Math.hypot(v.x - pel.x, v.z - pel.z) < 0.16 && v.y < pel.y) butt = Math.min(butt, v.y);
    }
    const foot = s => cur.bones['foot_' + s].getWorldPosition(new THREE.Vector3());
    const ball = s => cur.bones['ball_' + s]?.getWorldPosition(new THREE.Vector3());
    return { pelvis: pel.toArray().map(x => +x.toFixed(3)), buttock: +butt.toFixed(3), lowest: +minAll.toFixed(3), footL: foot('l').toArray().map(x => +x.toFixed(3)), ballL: ball('l')?.toArray().map(x => +x.toFixed(3)) };
  },
  /** hands and balls of the feet, relative to the root: [up, forward] each (forward = the way they face, +z) */
  limbs() {
    const B = cur.bones, v = n => B[n].getWorldPosition(new THREE.Vector3());
    const r = {}; for (const n of ['hand_l', 'hand_r', 'ball_l', 'ball_r', 'pelvis']) { const q = v(n); r[n] = [+q.y.toFixed(3), +q.z.toFixed(3)]; }
    return r;
  },
  /** elbow bend and forearm twist relative to the bind pose, per side */
  measure() {
    const out = {}, B = cur.bones;
    for (const s of ['l', 'r']) {
      const ua = B['upperarm_' + s], la = B['lowerarm_' + s], h = B['hand_' + s];
      const S = ua.getWorldPosition(new THREE.Vector3()), E = la.getWorldPosition(new THREE.Vector3()), H = h.getWorldPosition(new THREE.Vector3());
      const bend = 180 - THREE.MathUtils.radToDeg(S.clone().sub(E).angleTo(H.clone().sub(E)));
      // twist: rotation of the forearm about its own axis relative to the upper arm, from local quaternion (swing-twist)
      const q = la.quaternion, axis = h.position.clone().normalize();
      const pr = axis.clone().multiplyScalar(axis.dot(new THREE.Vector3(q.x, q.y, q.z)));
      const tw = new THREE.Quaternion(pr.x, pr.y, pr.z, q.w).normalize();
      const twist = THREE.MathUtils.radToDeg(2 * Math.acos(Math.min(1, Math.abs(tw.w)))) * Math.sign(tw.w || 1);
      const qh = h.quaternion, ax2 = (h.children[0]?.position || new THREE.Vector3(1, 0, 0)).clone().normalize();
      const pr2 = ax2.clone().multiplyScalar(ax2.dot(new THREE.Vector3(qh.x, qh.y, qh.z)));
      const tw2 = new THREE.Quaternion(pr2.x, pr2.y, pr2.z, qh.w).normalize();
      out[s] = { bend: +bend.toFixed(0), forearmTwist: +twist.toFixed(0), wristTwist: +THREE.MathUtils.radToDeg(2 * Math.acos(Math.min(1, Math.abs(tw2.w)))).toFixed(0) };
    }
    return out;
  },
};
r.renderer.setAnimationLoop(null);
window.__ready = true;
