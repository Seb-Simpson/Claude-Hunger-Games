import * as THREE from 'three';
import { installAudit } from './audit.js';

/**
 * Automated logic checks for test runs (load the game with ?qa). Catches the class of bugs a player notices:
 *  - props floating above, or sunk into, whatever they stand on
 *  - cutscene cameras whose view of the subject is blocked by a wall, curtain or prop
 *  - people with no walkable route to where the script sends them
 * Results collect in window.__qa; call __qa.props() at any point, __qa.summary() for everything so far.
 */
const HUNG = /curtain|chandelier|mirror|clock_0?1?$|wall_clock|picture|lamp_02|hanging|sconce|frame/i;

export function installQA(game, director, world) {
  const issues = [];
  const add = (kind, msg, data = {}) => { const key = kind + msg; if (issues.some(i => i.key === key)) return; issues.push({ key, kind, msg, ...data, at: subtitle() }); };
  const subtitle = () => (document.querySelector('.subtitle')?.innerText || document.querySelector('.objective .what')?.innerText || '').replace(/\s+/g, ' ').slice(0, 70);
  const visible = o => { for (let p = o; p; p = p.parent) if (!p.visible && !p.userData.culled) return false; return true; }; // culled indoors = still there
  const label = o => {
    for (let p = o; p; p = p.parent) if (p.userData.prop || p.userData.built) return p.userData.prop || p.userData.built;
    for (let p = o; p; p = p.parent) if (p.name && !/^(Scene|merged|blend_export|)$/.test(p.name) && !p.isBone) return p.name;
    return o.type;
  };
  // thin things (a microphone stand, a rope) don't block a shot; walls, curtains, furniture and buildings do
  const sizeCache = new WeakMap(), bx = new THREE.Box3(), sz = new THREE.Vector3();
  const bulky = o => { if (!sizeCache.has(o)) { bx.setFromObject(o).getSize(sz); const s = [sz.x, sz.y, sz.z].sort((a, b) => a - b); sizeCache.set(o, s[1] > 0.3); } return sizeCache.get(o); };
  const rootOf = o => { let r = o; for (let p = o; p; p = p.parent) if (p.userData.prop || p.userData.built) r = p; return r; };
  const ray = new THREE.Raycaster();
  const solidMeshes = () => {
    const out = [];
    game.scene.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && visible(o) && !(o.material?.transparent && o.material.opacity < 0.6) && o.material?.depthWrite !== false) out.push(o); });
    return out;
  };

  const qa = window.__qa = {
    issues,
    /** Every placed prop should rest on something: report gaps over 2.5 cm and anything sunk over 6 cm. */
    props(area) {
      const meshes = solidMeshes(); const b = new THREE.Box3(), bb = new THREE.Box3();
      const props = []; game.scene.traverse(o => { if ((o.userData.prop || o.userData.small) && visible(o) && !o.userData.hung && !o.userData.planted && !HUNG.test(o.userData.prop || '')) props.push(o); });
      for (const p of props) {
        b.setFromObject(p); if (b.isEmpty()) continue;
        const c = b.getCenter(new THREE.Vector3());
        if (area && Math.hypot(c.x - area.x, c.z - area.z) > area.r) continue;
        const own = new Set(); p.traverse(o => own.add(o));
        // anything under the prop's footprint can hold it up, including big merged sets (a room's plinth, a stand)
        const cand = meshes.filter(m => { if (own.has(m)) return false; bb.setFromObject(m); return bb.min.y <= b.min.y + 0.05 && bb.min.x <= b.max.x && bb.max.x >= b.min.x && bb.min.z <= b.max.z && bb.max.z >= b.min.z; });
        let top = -Infinity;
        for (const [fx, fz] of [[0.5, 0.5], [0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]]) {
          const o = new THREE.Vector3(b.min.x + (b.max.x - b.min.x) * fx, b.min.y + 0.12, b.min.z + (b.max.z - b.min.z) * fz); // just above its base: not the tier of a stand above it
          ray.set(o, new THREE.Vector3(0, -1, 0)); ray.near = 0; ray.far = 4;
          const h = ray.intersectObjects(cand, false)[0]; if (h) top = Math.max(top, h.point.y);
        }
        if (top === -Infinity) top = 0;
        const gap = b.min.y - top;
        const where = c.toArray().map(v => +v.toFixed(2));
        if (gap > 0.025) add('floating', `${label(p)} floats ${(gap * 100).toFixed(0)} cm`, { where });
        else if (gap < -0.06) add('sunk', `${label(p)} sunk ${(-gap * 100).toFixed(0)} cm into ${'support'}`, { where });
      }
      return issues.filter(i => i.kind === 'floating' || i.kind === 'sunk').length;
    },
    summary() { return issues.map(i => `[${i.kind}] ${i.msg}${i.where ? ' @' + i.where.join(',') : ''}${i.at ? ' — “' + i.at + '”' : ''}`); },
    /** Run every measured check at this moment; returns only what this run found (plus the walk stats). */
    check({ walk = true, area } = {}) {
      const before = issues.length;
      qa.props(area); qa.audit.people(area); qa.audit.screens(); qa.audit.doors();
      const w = walk && game.player?.actor && game.player.mode !== 'none' ? qa.audit.walk() : null;
      return { found: issues.slice(before).map(i => `[${i.kind}] ${i.msg}${i.where ? ' @' + i.where.join(',') : ''}`), walk: w && { area: w.area, bounds: w.bounds, edge: w.edge } };
    },
    /**
     * What the camera is paying for right now: triangles and meshes inside the view, grouped by the scene object
     * they belong to (people separately). Find what to cull or simplify. Returns the top entries.
     */
    cost(top = 14) {
      const c = game.camera; c.updateMatrixWorld(); const F = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
      const by = {};
      game.scene.traverse(o => {
        if (!(o.isMesh || o.isInstancedMesh) || !visible(o)) return;
        if (o.frustumCulled !== false && !o.isInstancedMesh && !F.intersectsObject(o)) return;
        const g = o.geometry, t = (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1);
        let k = o.isSkinnedMesh ? 'people' : label(o);
        by[k] ??= [0, 0]; by[k][0] += t; by[k][1]++;
      });
      return Object.entries(by).sort((a, b) => b[1][0] - a[1][0]).slice(0, top).map(([k, [t, n]]) => `${k}: ${(t / 1e3).toFixed(0)}k tris, ${n} meshes`);
    },
    /**
     * Keep a scene moving in an unattended run: pick the first option of any choice, otherwise walk the player to the
     * nearest thing they can use (and use it), otherwise into the next trigger zone. Returns what it did.
     */
    autopilot() {
      const btn = document.querySelector('.choices:not(.hidden) .choice'); if (btn) { btn.click(); return 'choice'; }
      const pl = game.player; if (!pl?.actor || !(pl.mode === 'free' || pl.mode === 'guided' || pl.mode === 'action')) return null;
      if (game.qaHold?.()) return null; // a challenge is running: let it play out
      const P = pl.position;
      // the nearest thing it hasn't used yet (a station used once already goes to the back of the queue)
      const it = game.interactables.filter(i => i.enabled).sort((a, b) => ((a.qaUses || 0) - (b.qaUses || 0)) * 1000 + a.pos.distanceTo(P) - b.pos.distanceTo(P))[0];
      if (it) { it.qaUses = (it.qaUses || 0) + 1; P.set(it.pos.x - 0.4, world.heightAt(it.pos.x - 0.4, it.pos.z, (it.pos.y || 0) + 0.5), it.pos.z); game.input.pressed.add('interact'); return 'use ' + it.label; }
      const zn = world.zones.find(z => z.enabled);
      if (zn) { P.set(zn.x, world.heightAt(zn.x, zn.z, 99), zn.z); return 'zone ' + zn.name; } // stand on whatever floor is there (a stage, a porch)
      return null;
    },
    /**
     * Close-up camera positions for a photo tour of this moment: the people nearest the action (face and full
     * figure, and side-on at hip height for anyone seated), every door, every live interactable, and a look round
     * from the player's eye height. Returns [{name, from, look, fov}].
     */
    cameras({ max = 8 } = {}) {
      const out = [], cam = game.camera.position, P = game.player?.position || cam;
      const v = (x, y, z) => [+x.toFixed(2), +y.toFixed(2), +z.toFixed(2)];
      const actors = game.actors.filter(a => { for (let p = a.object; p; p = p.parent) if (!p.visible) return false; return a.bones?.Head; })
        .map(a => ({ a, d: a.position.distanceTo(P) })).filter(e => e.d < 20).sort((x, y) => x.d - y.d).slice(0, max);
      for (const { a } of actors) {
        const h = a.bones.Head.getWorldPosition(new THREE.Vector3()), y = a.yaw, f = [Math.sin(y), Math.cos(y)], rgt = [-Math.cos(y), Math.sin(y)];
        const nm = (a.name || 'person').replace(/\W+/g, '');
        out.push({ name: nm + '-face', from: v(h.x + f[0] * 0.95 + rgt[0] * 0.35, h.y + 0.02, h.z + f[1] * 0.95 + rgt[1] * 0.35), look: v(h.x, h.y - 0.05, h.z), fov: 35 });
        const seated = /Sitting/.test(a.current?.getClip().name || '');
        const pel = a.bones.pelvis.getWorldPosition(new THREE.Vector3());
        if (seated) out.push({ name: nm + '-seat', from: v(pel.x + rgt[0] * 1.7, pel.y + 0.05, pel.z + rgt[1] * 1.7), look: v(pel.x, pel.y - 0.12, pel.z), fov: 40 });
        else out.push({ name: nm + '-body', from: v(a.position.x + f[0] * 2.2 + rgt[0] * 1.2, a.position.y + 1.2, a.position.z + f[1] * 2.2 + rgt[1] * 1.2), look: v(a.position.x, a.position.y + 0.9, a.position.z), fov: 42 });
      }
      for (const d of game.doors || []) {
        const c = new THREE.Box3().setFromObject(d.leaf).getCenter(new THREE.Vector3()), n = d.normal || [0, 0, 1];
        for (const s of [1, -1]) out.push({ name: (d.label || 'door').replace(/\W+/g, '') + (s > 0 ? '-out' : '-in'), from: v(c.x + n[0] * 2.2 * s, 1.55, c.z + n[1] * 2.2 * s), look: v(c.x, 1.1, c.z), fov: 50 });
      }
      for (const it of game.interactables.filter(i => i.enabled && i.pos.distanceTo(P) < 25).slice(0, 6)) {
        const dx = it.pos.x - P.x, dz = it.pos.z - P.z, L = Math.hypot(dx, dz) || 1;
        out.push({ name: 'use-' + String(it.label).replace(/\W+/g, '').slice(0, 20), from: v(it.pos.x - (dx / L) * 1.6, (it.pos.y || 0) + 1.55, it.pos.z - (dz / L) * 1.6), look: v(it.pos.x, (it.pos.y || 0) + 0.8, it.pos.z), fov: 55 });
      }
      for (let k = 0; k < 4; k++) { const yaw = k * Math.PI / 2; out.push({ name: 'eye-' + 'NESW'[k], from: v(P.x, P.y + 1.6, P.z), look: v(P.x + Math.sin(yaw) * 5, P.y + 1.4, P.z - Math.cos(yaw) * 5), fov: 70, hidePlayer: true }); }
      // never put the camera inside a wall: slide it toward the subject until the view is clear
      const meshes = solidMeshes();
      for (const c of out) {
        const from = new THREE.Vector3(...c.from), look = new THREE.Vector3(...c.look);
        if (c.hidePlayer) continue;
        const dir = from.clone().sub(look), L = dir.length(); dir.normalize();
        ray.set(look, dir); ray.near = 0.25; ray.far = L;
        const h = ray.intersectObjects(meshes, false)[0];
        if (h) c.from = v(...look.clone().addScaledVector(dir, Math.max(0.45, h.distance - 0.12)).toArray());
      }
      return out;
    },
  };
  qa.audit = installAudit(game, world, add);

  // cutscene framing: is the subject actually visible from the camera at the start and end of each shot?
  const shot = director.shot.bind(director);
  director.shot = opts => {
    const V = a => (a ? (a.isVector3 ? a.clone() : new THREE.Vector3(...a)) : null);
    const checks = [[V(opts.from), V(opts.look)], [V(opts.to) || V(opts.from), V(opts.lookTo) || V(opts.look)]];
    const r = shot(opts);
    queueMicrotask(() => {
      const meshes = solidMeshes();
      for (const [from, look] of checks) {
        if (!from || !look) continue;
        const dir = look.clone().sub(from), dist = dir.length(); if (dist < 0.3) continue; dir.normalize();
        const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(0.35);
        for (const [name, target] of [['subject', look], ['left of subject', look.clone().add(side)], ['right of subject', look.clone().sub(side)]]) {
          const d2 = target.clone().sub(from); const L = d2.length();
          ray.set(from, d2.normalize()); ray.near = 0.05; ray.far = L - 0.45;
          const h = ray.intersectObjects(meshes, false).find(x => bulky(x.object));
          if (h) add('shot', `${name} hidden by ${label(h.object)} ${h.distance.toFixed(1)} m from camera`, { where: from.toArray().map(v => +v.toFixed(1)) });
        }
      }
    });
    return r;
  };

  // dialogue: whoever is speaking should be on screen (voices from off-screen are rare, and the script says so)
  const say = director.say.bind(director), tmpCam = new THREE.PerspectiveCamera();
  director.say = (speaker, text, opts = {}) => {
    if (speaker && director.active && !opts.offscreen) {
      const a = game.actors.find(x => x.name && x.name.toLowerCase() === String(speaker).toLowerCase());
      if (a?.head) {
        tmpCam.position.copy(director.base.pos); tmpCam.lookAt(director.base.look); tmpCam.fov = director.base.fov; tmpCam.aspect = game.camera.aspect; tmpCam.updateProjectionMatrix(); tmpCam.updateMatrixWorld(true);
        const p = a.head.getWorldPosition(new THREE.Vector3()), v = p.clone().project(tmpCam);
        const inView = v.z < 1 && Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95;
        let hidden = null;
        if (inView) { const dir = p.clone().sub(tmpCam.position), L = dir.length(); ray.set(tmpCam.position, dir.normalize()); ray.near = 0.1; ray.far = L - 0.3; const h = ray.intersectObjects(solidMeshes(), false).find(x => bulky(x.object)); if (h) hidden = label(h.object); }
        if (!inView) add('framing', `${a.name} speaks off screen: “${text.slice(0, 50)}”`);
        else if (hidden) add('framing', `${a.name} speaks hidden behind ${hidden}: “${text.slice(0, 50)}”`);
      }
    }
    return say(speaker, text, opts);
  };

  // routes: anyone sent somewhere they can't get to
  world.onRoute = (actor, path) => {
    let ax = actor.position.x, az = actor.position.z;
    path.forEach((t, i) => {
      // the last half-metre may end at a chair, a table or a doorway: that's arrival, not a collision
      let tx = t.x, tz = t.z; if (i === path.length - 1) { const L = Math.hypot(t.x - ax, t.z - az); if (L < 0.8) { ax = t.x; az = t.z; return; } tx = ax + (t.x - ax) * (1 - 0.8 / L); tz = az + (t.z - az) * (1 - 0.8 / L); }
      if (!world.clear(ax, az, tx, tz, 0.18, null)) { const sb = world.lastBlock; add('route', `${actor.name || 'someone'} has no clear way to (${t.x.toFixed(1)}, ${t.z.toFixed(1)})${sb ? ` — blocked by ${sb.tag || 'a ' + (sb.hw * 2).toFixed(1) + '×' + (sb.hd * 2).toFixed(1) + ' m solid'} at ${sb.x.toFixed(1)},${sb.z.toFixed(1)}` : ''}`); } ax = t.x; az = t.z; });
  };
  return qa;
}
