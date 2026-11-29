import * as THREE from 'three';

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
  const visible = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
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
      const props = []; game.scene.traverse(o => { if ((o.userData.prop || o.userData.small) && visible(o) && !o.userData.hung && !HUNG.test(o.userData.prop || '')) props.push(o); });
      for (const p of props) {
        b.setFromObject(p); if (b.isEmpty()) continue;
        const c = b.getCenter(new THREE.Vector3());
        if (area && Math.hypot(c.x - area.x, c.z - area.z) > area.r) continue;
        const own = new Set(); p.traverse(o => own.add(o));
        const cand = meshes.filter(m => { if (own.has(m)) return false; bb.setFromObject(m); return bb.max.y <= b.min.y + 0.35 && bb.min.x <= b.max.x && bb.max.x >= b.min.x && bb.min.z <= b.max.z && bb.max.z >= b.min.z; });
        let top = -Infinity;
        for (const [fx, fz] of [[0.5, 0.5], [0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]]) {
          const o = new THREE.Vector3(b.min.x + (b.max.x - b.min.x) * fx, b.min.y + 0.3, b.min.z + (b.max.z - b.min.z) * fz);
          ray.set(o, new THREE.Vector3(0, -1, 0)); ray.far = 4;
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
  };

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
