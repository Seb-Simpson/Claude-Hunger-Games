import * as THREE from 'three';
import { LightPool } from './engine/lightpool.js';
import { Actor } from './engine/actor.js';
import { SEAM, MERCHANT, SKIN, HAIR } from './engine/people.js';

/** Shared runtime: actors, interactables, follow behaviour, the broadcast feed on the big screens. */
const inRect = (r, p) => p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1;

export class Game {
  constructor(ctx) {
    Object.assign(this, ctx);
    this.actors = [];
    this.interactables = [];
    this.tickers = new Set();
    this.frame = 0;
    this.tv = { cam: new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 600), rt: null, on: false };
    this.tv.cam.position.set(0, 4.5, -4); this.tv.cam.lookAt(0, 2.6, -17);
    this.state = { name: 'Lia Hollis', flags: {}, trust: 0, sponsors: 0, supplies: 0 };
  }

  async spawn(spec, x, z, yaw = 0) {
    const a = await Actor.create(spec, this.scene);
    a.position.set(x, this.world.heightAt(x, z), z); a.setYaw(yaw);
    this.actors.push(a);
    return a;
  }
  /** The nearest spot to (x, z) where someone of radius r can stand clear of every solid (searching toward `toward`). */
  freeSpot(x, z, r = 0.3, toward) {
    if (!this.world.blocked(x, z, r, this.world.heightAt(x, z))) return [x, z];
    const [tx, tz] = toward || [x, z];
    for (let d = 0.2; d < 4; d += 0.2) for (let k = 0; k < 16; k++) {
      const a = Math.atan2(tx - x, tz - z) + (k % 2 ? 1 : -1) * Math.floor((k + 1) / 2) * Math.PI / 8, px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d;
      if (!this.world.blocked(px, pz, r, this.world.heightAt(px, pz))) return [px, pz];
    }
    return [x, z];
  }
  despawn(a) { this.scene.remove(a.object); this.actors = this.actors.filter(x => x !== a); }

  /** Random District 12 resident. */
  resident(rnd, { sex = rnd() < 0.5 ? 'f' : 'm', kid = false, merchant = false } = {}) {
    const pal = merchant ? MERCHANT : SEAM;
    const hairs = sex === 'f' ? ['Hair_Long', 'Hair_Buns', 'Hair_BuzzedFemale', 'Hair_Long'] : ['Hair_SimpleParted', 'Hair_Buzzed', kid ? 'Hair_SimpleParted' : 'Hair_Beard'];
    const seam = !merchant && rnd() < 0.75;
    return {
      sex, outfit: rnd() < (kid ? 0.85 : 0.7) ? 'Peasant' : 'Ranger',
      hair: hairs[(rnd() * hairs.length) | 0],
      cloth: pal[(rnd() * pal.length) | 0], cloth2: pal[(rnd() * pal.length) | 0],
      skin: seam ? SKIN[2 + ((rnd() * 3) | 0)] : SKIN[[0, 1, 5][(rnd() * 3) | 0]],
      hairColor: seam ? HAIR[(rnd() * 3) | 0] : HAIR[3 + ((rnd() * 4) | 0)],
      scale: kid ? 0.84 + rnd() * 0.12 : 0.96 + rnd() * 0.08,
    };
  }
  peacekeeper(rnd, sex = rnd() < 0.75 ? 'm' : 'f') {
    return { sex, outfit: 'Ranger', uniform: true, hair: sex === 'm' ? 'Hair_Buzzed' : 'Hair_BuzzedFemale', cloth: 0xf4f2ee, cloth2: 0xf4f2ee, skin: SKIN[(rnd() * 6) | 0], hairColor: HAIR[0], scale: 1.0 + rnd() * 0.05 };
  }

  interactable(pos, label, onUse, radius = 1.6) {
    const it = { pos: pos.isVector3 ? pos : new THREE.Vector3(...pos), label, onUse, radius, enabled: true };
    this.interactables.push(it); return it;
  }

  /** Family members and escorts keep pace with someone. */
  follow(actor, target, offset, speed = 1.6) { actor.followSpec = { target, offset: new THREE.Vector3(...offset), speed }; }
  unfollow(actor) { actor.followSpec = null; }

  setFeed(pos, look, fov = 38) { this.tv.cam.position.set(...pos); this.tv.cam.lookAt(...look); this.tv.cam.fov = fov; this.tv.cam.updateProjectionMatrix(); }
  feedOnActorFace(a, dist = 1.6) {
    const p = a.position, y = a.yaw;
    this.tv.cam.position.set(p.x + Math.sin(y) * dist, p.y + 1.55, p.z + Math.cos(y) * dist);
    this.tv.cam.lookAt(p.x, p.y + 1.5, p.z); this.tv.cam.fov = 30; this.tv.cam.updateProjectionMatrix();
  }

  /**
   * Keep a prop in someone's hand (a glass, a slip of paper): it follows the hand and stays upright.
   * Returns release(to): stop following, optionally gliding the prop to rest at a point.
   */
  holdProp(actor, obj, { side = 'r', offset = [0, -0.02, 0] } = {}) {
    const v = new THREE.Vector3(), off = new THREE.Vector3(...offset);
    const f = () => { actor.handPosition(side, v); obj.position.copy(v).add(off); obj.rotation.set(0, actor.yaw, 0); };
    this.tickers.add(f); f();
    return (to) => {
      this.tickers.delete(f);
      if (!to) return;
      const from = obj.position.clone(), end = to.isVector3 ? to : new THREE.Vector3(...to); let t = 0;
      const g = dt => { t += dt / 0.6; const k = Math.min(1, t); obj.position.lerpVectors(from, end, k * k * (3 - 2 * k)); if (k >= 1) this.tickers.delete(g); };
      this.tickers.add(g);
    };
  }

  /**
   * A real door. The leaf (origin on its hinge line) swings into `inside` when anyone in `who` (or the player) comes
   * within `reach` of the opening `at`, eases open and shut (no snapping), and closes again behind them; while it's
   * shut a solid fills the opening so nobody walks through the leaf. Registered in this.doors so the audit can check
   * it fills its frame ({width, height} is the clear opening). `ajar` leaves it slightly open at rest.
   * Returns { open(), close(), stop() } for scripted moments.
   */
  door(leaf, { at, inside, who = [], width, height = 2.05, sill = 0, label = 'door', reach = 1.7, angle = 1.6, ajar = 0, stayOpen = false, solid = true, locked = false } = {}) {
    const closed = leaf.userData.closedYaw ??= leaf.rotation.y;
    // which way is "in": try both swings and keep the one that carries the leaf toward the inside point
    const c = new THREE.Vector3(), test = s => { leaf.rotation.y = closed + s * 1.2; leaf.updateMatrixWorld(true); new THREE.Box3().setFromObject(leaf).getCenter(c); return c.distanceTo(inside); };
    const dir = inside ? (test(1) < test(-1) ? 1 : -1) : 1;
    leaf.rotation.y = closed; leaf.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(leaf), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    const along = size.x > size.z; // the leaf's long side when shut
    const block = solid ? this.world.solid(mid.x, mid.z, along ? size.x : 0.12, along ? 0.12 : size.z, { h: 2.2, y: at?.y ?? 0, tag: label }) : null;
    leaf.userData.door = true;
    const ease = k => k * k * (3 - 2 * k);
    let p = ajar / angle, target = p, away = 0, sounding = false;
    const set = () => { leaf.rotation.y = closed + dir * angle * ease(p); if (block) block.disabled = !locked && p > 0.25; };
    set();
    const openers = () => (locked ? [] : [...who, this.player?.actor].filter(Boolean));
    const f = dt => {
      if (!stayOpen || target < 1) {
        const near = openers().some(a => Math.hypot(a.position.x - at.x, a.position.z - at.z) < reach);
        if (near) { target = 1; away = 0; } else if (target === 1 && !stayOpen && (away += dt) > 1.4) target = ajar / angle;
      }
      if (p === target) return;
      if (target > p && !sounding) { sounding = true; this.audio?.sfx?.('creak', 0.5); }
      p = target > p ? Math.min(target, p + dt / 0.85) : Math.max(target, p - dt / 1.1);
      if (p === target) { sounding = false; if (p <= 0.001) this.audio?.sfx?.('thud', 0.5); }
      set();
    };
    this.tickers.add(f);
    (this.doors ||= []).push({ leaf, frame: { w: width ?? (along ? size.x : size.z), h: height }, sill, label, closed, normal: along ? [0, 1] : [1, 0] });
    return { open: () => { target = 1; }, close: () => { target = 0; }, stop: () => this.tickers.delete(f), get openness() { return p; },
      /** let people through (a locked door stays shut and solid, whatever its ajar) */ unlock: (list = who) => { locked = false; who = list; set(); } };
  }

  /**
   * A room you can be inside (a house, a hall). While the camera is in it, everything further than `radius` from
   * its centre is hidden: it's behind the walls, and drawing it anyway is what makes a small room slow on a laptop.
   * (Keep `radius` past whatever the windows and door look out on.)
   */
  interior({ x0, x1, z0, z1, y0 = -10, y1 = 50, radius = 30 }) {
    const room = { x0, x1, z0, z1, y0, y1, radius, centre: new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), hidden: null };
    (this.interiors ||= []).push(room);
    return room;
  }
  #cullInteriors() {
    const c = this.camera.position;
    for (const r of this.interiors || []) {
      const inside = c.x > r.x0 && c.x < r.x1 && c.z > r.z0 && c.z < r.z1 && c.y > r.y0 && c.y < r.y1;
      if (inside && !r.hidden) {
        r.hidden = []; const s = new THREE.Sphere(), cx = r.centre.x, cz = r.centre.z;
        this.scene.traverse(o => {
          if (!o.visible || !(o.isMesh || o.isPoints || o.isInstancedMesh)) return;
          // never people (or what they hold or wear): they move in and out of rooms, and someone placed by the scene a
          // moment ago would be measured where they were and stay hidden (Wren, the goodbye-room visitors, you)
          if (o.isSkinnedMesh) return;
          for (let p = o.parent; p; p = p.parent) if (p.isBone || p.userData.actor) return;
          const g = o.geometry; if (!g) return;
          if (!g.boundingSphere) g.computeBoundingSphere();
          s.copy(o.isInstancedMesh ? (o.boundingSphere || g.boundingSphere) : g.boundingSphere).applyMatrix4(o.matrixWorld);
          if (s.radius > 150) return; // ground, hills, sky: seen through the window
          if (Math.hypot(s.center.x - cx, s.center.z - cz) - s.radius > r.radius) { o.visible = false; o.userData.culled = true; r.hidden.push(o); }
        });
        // indoors the outdoor sun's shadow map is wasted work (rooms light themselves; sunlight comes in through
        // their own lights): skip it while inside
        const sun = this.renderer?.sun; if (sun) { r.sunShadow = sun.shadow.autoUpdate; sun.shadow.autoUpdate = false; }
      } else if (!inside && r.hidden) { for (const o of r.hidden) { o.visible = true; delete o.userData.culled; } r.hidden = null; if (this.renderer?.sun && r.sunShadow !== undefined) this.renderer.sun.shadow.autoUpdate = r.sunShadow; }
    }
  }

  /** Register lights that belong to an area; they're only switched on while the camera is inside it. */

  zoneLights(lights, centre, radius) {
    this.lightPool ??= new LightPool(this.scene, this.renderer?.quality === 'low' ? { points: 5, spots: 2 } : { points: 8, spots: 3 });
    return this.lightPool.add(lights, centre, radius);
  }

  update(dt) {
    this.frame++;
    // crowd members: the full body up close, the light one beyond ~15 m (a little hysteresis so nobody flickers)
    const cam = this.camera.position;
    for (const a of this.actors) {
      const lp = a.object.userData.lodPair; if (!lp) continue;
      const d = a.position.distanceTo(cam), far = lp.isFar ? d > 13.5 : d > 16;
      if (far !== lp.isFar) { lp.isFar = far; lp.near.visible = !far; lp.far.visible = far; }
    }
    if (this.interiors) this.#cullInteriors();
    this.lightPool?.update(this.camera);
    this.world.routeBudget = 3;
    for (const t of this.tickers) t(dt);
    const pp = this.player.position;
    for (const a of this.actors) {
      if (a.followSpec) {
        const f = a.followSpec, t = f.target, yaw = t.yaw ?? 0;
        const off = f.offset.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
        const want = t.position.clone().add(off);
        const d = Math.hypot(want.x - a.position.x, want.z - a.position.z);
        // rooms have one way out: someone inside heading outside walks to the door first
        const room = (this.rooms || []).find(r => inRect(r, a.position) && !inRect(r, want));
        const route = room ? [[room.door.x, room.door.z], [room.out.x, room.out.z], [want.x, want.z]] : [[want.x, want.z]];
        // never step into a wall, rope or post to keep formation: hold position until the spot is clear again
        const wantFree = !this.world.blocked(want.x, want.z, 0.22, t.position.y);
        if (d > 0.9 && wantFree) { if (!a.path || a.path.length === 0 || Math.hypot(a.path.at(-1).x - want.x, a.path.at(-1).z - want.z) > 0.5) a.walkTo(route, { speed: d > 3 ? f.speed * 1.6 : f.speed }); }
        // stuck (pinned against something) or left far behind: catch up while nobody is looking
        if (d < (f.best ?? 1e9) - 0.3) { f.best = d; f.stuck = 0; } else f.stuck = (f.stuck || 0) + dt;
        if (d < 1.5) f.best = d;
        if ((f.stuck > 2.5 && d > 2) || d > 30) {
          const seen = p => { this._v ??= new THREE.Vector3(); this._v.set(p.x, p.y + 1, p.z).project(this.camera); return Math.abs(this._v.x) < 1.1 && Math.abs(this._v.y) < 1.1 && this._v.z < 1; };
          if (!seen(a.position) || !seen(want) || d > 30) {
            const back = t.position.clone().add(off.clone().multiplyScalar(1.6));
            a.halt(); a.position.set(back.x, this.world.heightAt(back.x, back.z, t.position.y + 0.5), back.z); f.best = 1e9; f.stuck = 0;
          }
        }
        else if (a.path?.length && d < 0.4) a.stop();
        if (!a.path?.length) a.targetYaw = yaw;
      }
      // far actors animate at a lower rate
      const far = Math.hypot(a.position.x - pp.x, a.position.z - pp.z) > 40;
      if (far && !a.path?.length) { a.acc = (a.acc || 0) + dt; if ((this.frame + a.timeScale * 100 | 0) % 4) continue; a.update(a.acc, this.world); a.acc = 0; }
      else a.update(dt, this.world);
      if (a.solidR && !a.path?.length) this.world.resolve(a.position, a.solidR, a.position.y);
    }
    // interact prompt
    if (this.combat?.nearPickup && !this.combat.assisted && this.player.mode === 'action') this.ui.prompt('Pick up');
    else if (this.player.mode === 'free' || this.player.mode === 'guided' || this.player.mode === 'action') {
      let best = null, bd = 1e9;
      for (const it of this.interactables) {
        if (!it.enabled) continue;
        const d = Math.hypot(it.pos.x - pp.x, it.pos.z - pp.z);
        if (Math.abs((it.pos.y || 0) - pp.y) > 1.8) continue; // not from up a tree or on a balcony
        if (d < it.radius && d < bd) { best = it; bd = d; }
      }
      this.ui.prompt(best?.label);
      if (best && (this.input.take('interact'))) { best.enabled = false; this.ui.prompt(null); best.onUse(best); }
    } else this.ui.prompt(null);
  }

  /** The big screens in the square relay the Capitol feed (rendered every few frames at low res). */
  renderFeed(renderer, screens) {
    if (!screens?.length || !this.tv.on) return;
    if (!this.tv.rt) {
      const hi = renderer.quality === 'high';
      this.tv.rt = new THREE.WebGLRenderTarget(hi ? 512 : 384, hi ? 288 : 216, { type: THREE.HalfFloatType });
      this.tv.mat = new THREE.MeshBasicMaterial({ map: this.tv.rt.texture, toneMapped: false });
    }
    // every screen gets the feed the first time it's shown (the square's, the train's, the apartment's...)
    for (const s of screens) if (s.material !== this.tv.mat) { s.userData.standby ??= s.material; s.material = this.tv.mat; }
    if (this.frame % (renderer.quality === 'high' ? 6 : 12)) return;
    for (const s of screens) s.visible = false;
    const r = renderer.renderer, prev = r.getRenderTarget(), auto = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false; // reuse this frame's shadows rather than rendering them again for the screen
    let target = this.tv.rt;
    // recording for a replay later (the evening recap on the apartment TV): a small frame every few feed updates
    const rec = this.tv.record;
    const captured = rec?.frames.filter(frame => frame.district === rec.district).length;
    if (Number.isInteger(rec?.district) && rec.frames.length < rec.max && captured < 4 &&
        (!captured || (rec.tick = (rec.tick || 0) + 1) % rec.every === 0)) {
      target = new THREE.WebGLRenderTarget(256, 144, { type: THREE.HalfFloatType }); target.district = rec.district; rec.frames.push(target);
    }
    r.setRenderTarget(target); r.render(this.scene, this.tv.cam);
    this.tv.mat.map = target.texture;
    r.setRenderTarget(prev);
    r.shadowMap.autoUpdate = auto;
    for (const s of screens) s.visible = true;
  }
}
