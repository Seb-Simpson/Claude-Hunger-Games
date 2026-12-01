import * as THREE from 'three';

/**
 * Measured checks for what a player sees up close (loaded with ?qa, run by tools/qa/tour.cjs). Every check returns
 * plain findings — kind, message, where — so a test run reads as a list of things to fix, not a pile of screenshots.
 *
 *   people()   seated people really on their seat (not hovering over it or sunk through it), feet on the floor,
 *              nobody standing inside furniture or inside someone else
 *   walk()     flood-fills everywhere the player can walk from where they stand, then checks the scenery along it:
 *              walking into something solid-looking (a wall, a table: missing collision) and walking where there is
 *              no floor at all (a hole in a room, a way out into the void)
 *   screens()  every TV/screen registered in the scene shows a picture (not black, not the standby texture)
 *   doors()    door leaves fill their frames: no daylight down the sides or over the top
 *   motion(fn) scene-specific expectations (wheels turning, chariots not moving in lockstep)
 *
 * Rig numbers (tools/lab/riglab.js, Sitting_Idle_Loop): with the root on the floor the clip puts the buttocks
 * 0.455 m up and 0.33 m behind the root, i.e. 0.085 m under the pelvis bone; the balls of the feet rest 0.017 m up.
 */
export const RIG = { seatDrop: 0.085, seatHeight: 0.455, seatBack: 0.33, ball: 0.017 };

const visible = o => { for (let p = o; p; p = p.parent) if (!p.visible && !p.userData.culled) return false; return true; }; // culled indoors = still there
const label = o => {
  for (let p = o; p; p = p.parent) if (p.userData.prop || p.userData.built || p.userData.label) return p.userData.prop || p.userData.built || p.userData.label;
  for (let p = o; p; p = p.parent) if (p.name && !/^(Scene|merged|blend_export|)$/.test(p.name) && !p.isBone) return p.name;
  return o.type;
};
const ignored = o => { for (let p = o; p; p = p.parent) if (p.userData.qaIgnore || p.userData.door) return true; return false; };
/** Scenery that should stop a body: opaque, depth-writing, not people, not foliage cards. */
function sceneryMeshes(scene) {
  const out = [];
  scene.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh || !visible(o) || ignored(o)) return;
    const mats = [].concat(o.material);
    if (mats.every(m => !m || m.transparent || m.alphaTest > 0 || m.depthWrite === false || m.colorWrite === false || m.visible === false)) return;
    out.push(o);
  });
  return out;
}

const _box = new THREE.Box3(), _v = new THREE.Vector3(), _ray = new THREE.Raycaster(), DOWN = new THREE.Vector3(0, -1, 0);

export function installAudit(game, world, add) {
  const scene = game.scene;
  let boxes = null;
  const meshBoxes = () => {
    if (boxes) return boxes;
    boxes = sceneryMeshes(scene).map(m => ({ m, b: new THREE.Box3().setFromObject(m) }));
    setTimeout(() => (boxes = null), 0); // valid for this check only: scenes change
    return boxes;
  };
  /** first scenery surface straight below a point (within `far`), as {y, mesh} or null */
  const castDown = (x, y, z, far = 3, skip) => {
    const cand = meshBoxes().filter(({ m, b }) => m !== skip && x >= b.min.x && x <= b.max.x && z >= b.min.z && z <= b.max.z && b.min.y <= y && b.max.y >= y - far).map(e => e.m);
    _ray.set(_v.set(x, y, z), DOWN); _ray.far = far; _ray.near = 0;
    const h = _ray.intersectObjects(cand, false)[0];
    return h ? { y: h.point.y, mesh: h.object } : null;
  };

  const audit = {
    /** People: seats, feet, furniture, each other. `area` {x,z,r} limits it to a part of the map. */
    people(area) {
      const found = [];
      const near = a => !area || Math.hypot(a.position.x - area.x, a.position.z - area.z) < area.r;
      const actors = game.actors.filter(a => visible(a.object) && near(a) && a.bones?.pelvis);
      for (const a of actors) {
        a.object.updateMatrixWorld(true);
        const clip = a.current?.getClip().name || '', B = a.bones, who = a.name || 'someone';
        const pel = B.pelvis.getWorldPosition(new THREE.Vector3());
        const balls = ['l', 'r'].map(s => (B['ball_' + s] || B['foot_' + s]).getWorldPosition(new THREE.Vector3()));
        const where = a.position.toArray().map(v => +v.toFixed(2));
        if (/Sitting/.test(clip)) {
          const hit = castDown(pel.x, pel.y + 0.05, pel.z, 1.2);
          const butt = pel.y - RIG.seatDrop;
          if (!hit || hit.y < butt - 0.25) found.push(['seat', `${who} sits on thin air (${hit ? ((butt - hit.y) * 100).toFixed(0) + ' cm above ' + label(hit.mesh) : 'nothing below'})`, where]);
          else if (butt - hit.y > 0.035) found.push(['seat', `${who} hovers ${((butt - hit.y) * 100).toFixed(0)} cm above ${label(hit.mesh)}`, where]);
          else if (hit.y - butt > 0.08) found.push(['seat', `${who} sinks ${((hit.y - butt) * 100).toFixed(0)} cm into ${label(hit.mesh)}`, where]);
        }
        // feet: only for poses where both feet should be down (standing still or seated)
        if (/Idle|Sitting|Talking|FoldArms|Yes|No_Loop|Interact/.test(clip) && !/Sword_Idle|Crouch/.test(clip) && !a.path?.length) { // a fighting stance or a crouch isn't feet-flat
          let worst = 0, what = null;
          for (const f of balls) {
            const h = castDown(f.x, f.y + 0.3, f.z, 1.5);
            const floor = h ? h.y : 0, gap = f.y - RIG.ball - floor;
            if (Math.abs(gap) > Math.abs(worst)) { worst = gap; what = h ? label(h.mesh) : 'ground'; }
          }
          if (worst > 0.045) found.push(['feet', `${who}'s feet hang ${(worst * 100).toFixed(0)} cm above ${what}`, where]);
          if (worst < -0.05) found.push(['feet', `${who}'s feet sink ${(-worst * 100).toFixed(0)} cm into ${what}`, where]);
        }
        if (!/Sitting/.test(clip) && !a.path?.length) {
          const s = world.blocked(a.position.x, a.position.z, 0.05, a.position.y, a.solid);
          if (s && s.tag !== 'person') found.push(['inside', `${who} stands inside ${s.tag || 'a solid'}`, where]);
        }
      }
      for (let i = 0; i < actors.length; i++) for (let j = i + 1; j < actors.length; j++) {
        const A = actors[i].position, Bp = actors[j].position;
        if (Math.abs(A.y - Bp.y) < 0.5 && Math.hypot(A.x - Bp.x, A.z - Bp.z) < 0.32) found.push(['overlap', `${actors[i].name || 'someone'} and ${actors[j].name || 'someone'} stand inside each other`, A.toArray().map(v => +v.toFixed(2))]);
      }
      found.forEach(([k, m, w]) => add(k, m, { where: w }));
      return found.length;
    },

    /**
     * Walkable area from (x,z) (default: the player): flood fill on a 0.25 m grid with the player's radius, then every
     * scenery triangle near it is sampled into the grid. Reports clusters of cells where the body would be inside
     * visible geometry, cells with no floor under them, and how far the walkable area reaches.
     */
    walk({ x, z, R = 150, r = 0.28 } = {}) {
      const p = game.player?.position; x ??= p.x; z ??= p.z;
      // a room at 25 cm cells; a whole district at 40 (big enough to find the edges of the world, still quick)
      const C = R > 60 ? 0.4 : 0.25, N = Math.ceil((2 * R) / C), x0 = x - R, z0 = z - R;
      const H = new Float32Array(N * N).fill(NaN); // walk height of each reachable cell
      const ci = (px, pz) => [Math.floor((px - x0) / C), Math.floor((pz - z0) / C)];
      const [si, sj] = ci(x, z);
      const q = [[si, sj]]; H[sj * N + si] = world.heightAt(x, z, p?.y ?? 0);
      let count = 0, edge = false, minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      while (q.length && count < 600000) {
        const [i, j] = q.pop(); count++;
        const cx = x0 + (i + 0.5) * C, cz = z0 + (j + 0.5) * C, h = H[j * N + i];
        minX = Math.min(minX, cx); maxX = Math.max(maxX, cx); minZ = Math.min(minZ, cz); maxZ = Math.max(maxZ, cz);
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ni = i + di, nj = j + dj;
          if (ni < 1 || nj < 1 || ni >= N - 1 || nj >= N - 1) { edge = true; continue; }
          const k = nj * N + ni; if (!Number.isNaN(H[k])) continue;
          const nx = x0 + (ni + 0.5) * C, nz = z0 + (nj + 0.5) * C, nh = world.heightAt(nx, nz, h);
          if (Math.abs(nh - h) > 0.45 || world.blocked(nx, nz, r, nh)) continue;
          H[k] = nh; q.push([ni, nj]);
        }
      }
      // sample the scenery into the reachable cells
      const body = new Map(), floor = new Uint8Array(N * N);
      const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nrm = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
      const mark = (px, py, pz, horiz, m) => {
        const i = Math.floor((px - x0) / C), j = Math.floor((pz - z0) / C); if (i < 0 || j < 0 || i >= N || j >= N) return;
        const k = j * N + i, h = H[k]; if (Number.isNaN(h)) return;
        // the cell's centre must actually be near the sample (cells are 25 cm; the body may come within 12 cm of it)
        if (py > h + 0.35 && py < h + 1.7) { if (!body.has(k)) body.set(k, label(m)); }
        else if (horiz && py > h - 0.3 && py < h + 0.1) floor[k] = 1;
      };
      const region = new THREE.Box3(new THREE.Vector3(minX - 1, -50, minZ - 1), new THREE.Vector3(maxX + 1, 200, maxZ + 1));
      const tri = (m, M) => {
        const g = m.geometry, P = g.attributes.position; if (!P) return;
        const idx = g.index ? g.index.array : null, n = idx ? idx.length : P.count;
        const groups = Array.isArray(m.material) && g.groups.length ? g.groups : null;
        for (let t = 0; t < n; t += 3) {
          if (groups) { const gr = groups.find(gg => t >= gg.start && t < gg.start + gg.count); const mt = gr && m.material[gr.materialIndex]; if (!mt || mt.transparent || mt.alphaTest > 0 || mt.depthWrite === false) continue; }
          a.fromBufferAttribute(P, idx ? idx[t] : t).applyMatrix4(M); b.fromBufferAttribute(P, idx ? idx[t + 1] : t + 1).applyMatrix4(M); c.fromBufferAttribute(P, idx ? idx[t + 2] : t + 2).applyMatrix4(M);
          if (Math.max(a.x, b.x, c.x) < region.min.x || Math.min(a.x, b.x, c.x) > region.max.x || Math.max(a.z, b.z, c.z) < region.min.z || Math.min(a.z, b.z, c.z) > region.max.z) continue;
          e1.subVectors(b, a); e2.subVectors(c, a); nrm.crossVectors(e1, e2); const area2 = nrm.length(); if (area2 < 1e-9) continue; nrm.divideScalar(area2);
          if (Math.abs(nrm.y) > 0.6) {
            // flat: visit the grid cells under it and take the plane's height at each centre
            const i0 = Math.max(0, Math.floor((Math.min(a.x, b.x, c.x) - x0) / C)), i1 = Math.min(N - 1, Math.floor((Math.max(a.x, b.x, c.x) - x0) / C));
            const j0 = Math.max(0, Math.floor((Math.min(a.z, b.z, c.z) - z0) / C)), j1 = Math.min(N - 1, Math.floor((Math.max(a.z, b.z, c.z) - z0) / C));
            const d = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z); if (Math.abs(d) < 1e-12) continue;
            for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
              if (Number.isNaN(H[j * N + i])) continue;
              const px = x0 + (i + 0.5) * C, pz = z0 + (j + 0.5) * C;
              const l1 = ((b.z - c.z) * (px - c.x) + (c.x - b.x) * (pz - c.z)) / d, l2 = ((c.z - a.z) * (px - c.x) + (a.x - c.x) * (pz - c.z)) / d, l3 = 1 - l1 - l2;
              if (l1 < -0.02 || l2 < -0.02 || l3 < -0.02) continue;
              mark(px, l1 * a.y + l2 * b.y + l3 * c.y, pz, true, m);
            }
          } else {
            // steep (walls, legs, panels): sample its surface every ~10 cm
            const L = Math.max(e1.length(), e2.length(), b.distanceTo(c)), k = Math.min(160, Math.max(1, Math.ceil(L / 0.1)));
            for (let u = 0; u <= k; u++) for (let v = 0; u + v <= k; v++) {
              const px = a.x + (e1.x * u + e2.x * v) / k, py = a.y + (e1.y * u + e2.y * v) / k, pz = a.z + (e1.z * u + e2.z * v) / k;
              mark(px, py, pz, false, m);
            }
          }
        }
      };
      const _M = new THREE.Matrix4(), _I = new THREE.Matrix4();
      for (const m of sceneryMeshes(scene)) {
        _box.setFromObject(m); if (!_box.intersectsBox(region)) continue;
        if (m.isInstancedMesh) { for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, _I); tri(m, _M.multiplyMatrices(m.matrixWorld, _I)); } }
        else tri(m, m.matrixWorld);
      }
      // cluster the findings so one missing wall is one line, not a thousand
      const clusters = (set, kind) => {
        const seen = new Set(), out = [];
        for (const k0 of set.keys ? set.keys() : set) {
          if (seen.has(k0)) continue;
          const stack = [k0], cells = []; seen.add(k0);
          while (stack.length) { const k = stack.pop(); cells.push(k); const i = k % N, j = (k / N) | 0; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const nk = (j + dj) * N + i + di; if (!seen.has(nk) && (set.has ? set.has(nk) : false)) { seen.add(nk); stack.push(nk); } } }
          if (cells.length < 3) continue;
          let sx = 0, sz = 0; const names = new Map();
          for (const k of cells) { sx += x0 + ((k % N) + 0.5) * C; sz += z0 + (((k / N) | 0) + 0.5) * C; const nm = set.get?.(k); if (nm) names.set(nm, (names.get(nm) || 0) + 1); }
          const top = [...names.entries()].sort((p1, p2) => p2[1] - p1[1])[0]?.[0];
          out.push({ kind, cells: cells.length, at: [+(sx / cells.length).toFixed(1), +(sz / cells.length).toFixed(1)], what: top });
        }
        return out.sort((p1, p2) => p2.cells - p1.cells);
      };
      const voidSet = new Set(); for (let k = 0; k < N * N; k++) if (!Number.isNaN(H[k]) && !floor[k]) voidSet.add(k);
      const into = clusters(body, 'into'), voids = clusters(voidSet, 'void');
      for (const f of into.slice(0, 12)) add('walk', `can walk into ${f.what} (${(f.cells * C * C).toFixed(1)} m² of it) — missing collision`, { where: f.at });
      for (const f of voids.slice(0, 8)) add('void', `walkable with no floor under it: ${(f.cells * C * C).toFixed(1)} m²`, { where: f.at });
      if (edge) add('leak', `the walkable area runs off the ${R} m check radius — open to the outside`, { where: [+x.toFixed(1), +z.toFixed(1)] });
      /** where the walkable area crosses a line (x = v or z = v): the openings a boundary has to close */
      const crossings = (axis, v) => {
        const out = []; let run = null;
        for (let t = 0; t < N; t++) {
          const i = axis === 'x' ? Math.floor((v - x0) / C) : t, j = axis === 'x' ? t : Math.floor((v - z0) / C);
          const open = i >= 0 && j >= 0 && i < N && j < N && !Number.isNaN(H[j * N + i]);
          const at = axis === 'x' ? z0 + (t + 0.5) * C : x0 + (t + 0.5) * C;
          if (open && !run) run = [at, at]; else if (open) run[1] = at; else if (run) { out.push(run.map(q => +q.toFixed(1))); run = null; }
        }
        if (run) out.push(run.map(q => +q.toFixed(1)));
        return out;
      };
      return { cells: count, area: +(count * C * C).toFixed(1), bounds: [+minX.toFixed(1), +minZ.toFixed(1), +maxX.toFixed(1), +maxZ.toFixed(1)], into, voids, edge, crossings };
    },

    /** Screens: each should show the live feed (a render target), and that feed should not be black. */
    screens() {
      const list = game.tvScreens || game.d12?.screens || [];
      const r = game.renderer.renderer;
      let bad = 0;
      if (!game.tv.on) return 0; // screens are dark between broadcasts: nothing to check
      game.frame = 0; game.renderFeed(game.renderer, list); // draw the feed now (test runs skip frames)
      list.forEach((s, i) => {
        if (!visible(s)) return;
        const rt = game.tv.rt;
        if (!rt || s.material.map !== rt.texture) { add('screen', `screen ${i} (${label(s)}) isn't showing the feed`, { where: s.getWorldPosition(new THREE.Vector3()).toArray().map(v => +v.toFixed(1)) }); bad++; return; }
        const px = new Uint16Array(4 * 16); r.readRenderTargetPixels(rt, (rt.width / 2) | 0, (rt.height / 2) | 0, 4, 4, px);
        const lum = [...px].filter((_, k) => k % 4 !== 3).reduce((s2, v) => s2 + THREE.DataUtils.fromHalfFloat(v), 0) / 48;
        if (lum < 0.01) { add('screen', `screen ${i} feed is black`); bad++; }
      });
      return bad;
    },

    /** Doors: game.doors entries {leaf, frame:{w,h}, label}; the leaf, closed, should cover the opening to within 1 cm a side. */
    doors() {
      let bad = 0;
      for (const d of game.doors || []) {
        const leaf = d.leaf, keep = leaf.rotation.y; leaf.rotation.y = d.closed ?? 0; leaf.updateMatrixWorld(true);
        const lb = new THREE.Box3().setFromObject(leaf); leaf.rotation.y = keep; leaf.updateMatrixWorld(true);
        const size = lb.getSize(new THREE.Vector3()), w = Math.max(size.x, size.z);
        const side = (d.frame.w - w) / 2, top = d.frame.h - size.y - (d.sill ?? 0);
        if (side > 0.012) { add('door', `${d.label}: ${(side * 100).toFixed(1)} cm gap down each side of the leaf`); bad++; }
        if (top > 0.015) { add('door', `${d.label}: ${(top * 100).toFixed(1)} cm gap over the leaf`); bad++; }
      }
      return bad;
    },
  };
  return audit;
}
