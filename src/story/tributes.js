import * as THREE from 'three';
import { SKIN, HAIR, recolourCloth } from '../engine/people.js';
import { WEAPONS } from '../engine/combat.js';

/**
 * This year's twenty-four, as Chapter IV meets them. Names are original (see the naming rule in docs/DESIGN.md); the
 * ones already seen in the reaping recaps (Chapter II) keep their names and looks. Everyone trains in the same kit
 * with their district on a square on their back.
 *
 * drill: what each does when the hall is open (TributeDrill below)
 *   melee  works a dummy with a knife            throw  throwing knives at a board, then walks out to collect them
 *   spear  spears at a straw butt, then collects  kneel  works at a station on the floor (snares, the fire)
 *   study  stands at the plants counter            camo   crouched in the long grass
 *   jog    laps of the hall                        tree   up in the training tree
 * score: what the Gamemakers give them at the end of training (yours is earned).
 */
export const KIT = { cloth: 0x2e323a, cloth2: 0x22252b };
export const ROSTER = [
  { d: 1, name: 'Marcus Vey', sex: 'm', age: 18, career: true, hair: 'Hair_SimpleParted', skin: SKIN[0], hairColor: HAIR[6], scale: 1.08, drill: 'melee', slot: 0, score: 10 },
  { d: 1, name: 'Opaline Voss', sex: 'f', age: 17, career: true, hair: 'Hair_Long', skin: SKIN[0], hairColor: 0xe8d6a0, scale: 1.0, drill: 'throw', slot: 1, skill: 0.75, score: 9 },
  { d: 2, name: 'Varro Dane', sex: 'm', age: 18, career: true, hair: 'Hair_Buzzed', skin: SKIN[0], hairColor: 0xd8c08a, scale: 1.08, drill: 'melee', slot: 1, score: 10 },
  { d: 2, name: 'Cassia Rhen', sex: 'f', age: 18, career: true, hair: 'Hair_BuzzedFemale', skin: SKIN[1], hairColor: HAIR[0], scale: 1.04, drill: 'throw', slot: 0, skill: 0.97, score: 10 },
  { d: 3, name: 'Quill Ansel', sex: 'm', age: 14, hair: 'Hair_SimpleParted', skin: SKIN[1], hairColor: HAIR[4], scale: 0.9, drill: 'study', slot: 1, score: 5 },
  { d: 3, name: 'Tessa Lumen', sex: 'f', age: 15, hair: 'Hair_Buns', skin: SKIN[5], hairColor: HAIR[5], scale: 0.93, drill: 'kneel', at: 'snares', slot: 0, score: 5 },
  { d: 4, name: 'Corin Hale', sex: 'm', age: 17, career: true, hair: 'Hair_SimpleParted', skin: SKIN[3], hairColor: HAIR[2], scale: 1.05, drill: 'spear', slot: 0, skill: 0.8, score: 8 },
  { d: 4, name: 'Nerissa Kade', sex: 'f', age: 17, career: true, hair: 'Hair_Long', skin: SKIN[3], hairColor: HAIR[2], scale: 1.0, drill: 'spear', slot: 1, skill: 0.85, score: 9 },
  { d: 5, name: 'Otto Brandt', sex: 'm', age: 16, hair: 'Hair_Buzzed', skin: SKIN[0], hairColor: 0xa04a22, scale: 0.98, drill: 'kneel', at: 'fire', slot: 0, score: 5 },
  { d: 5, name: 'Ivy Sorrel', sex: 'f', age: 15, hair: 'Hair_Buns', skin: SKIN[0], hairColor: 0xa04a22, scale: 0.92, drill: 'study', slot: 0, score: 6 },
  { d: 6, name: 'Jory Fenn', sex: 'm', age: 15, hair: 'Hair_Buzzed', skin: SKIN[2], hairColor: HAIR[1], scale: 0.95, drill: 'jog', slot: 0, score: 4 },
  { d: 6, name: 'Mara Quist', sex: 'f', age: 14, hair: 'Hair_Long', skin: SKIN[1], hairColor: HAIR[3], scale: 0.9, drill: 'camo', slot: 0, score: 4 },
  { d: 7, name: 'Birch Calloway', sex: 'm', age: 18, hair: 'Hair_Beard', skin: SKIN[2], hairColor: HAIR[3], scale: 1.06, drill: 'melee', slot: 2, score: 8 },
  { d: 7, name: 'Sable Rowan', sex: 'f', age: 16, hair: 'Hair_Long', skin: SKIN[2], hairColor: HAIR[0], scale: 0.97, drill: 'kneel', at: 'snares', slot: 1, score: 6 },
  { d: 8, name: 'Wynn Haskell', sex: 'm', age: 15, hair: 'Hair_SimpleParted', skin: SKIN[4], hairColor: HAIR[0], scale: 0.94, drill: 'kneel', at: 'fire', slot: 1, score: 4 },
  { d: 8, name: 'Lark Tolliver', sex: 'f', age: 13, hair: 'Hair_Buns', skin: SKIN[0], hairColor: HAIR[5], scale: 0.84, drill: 'camo', slot: 1, score: 3 },
  { d: 9, name: 'Dace Moller', sex: 'm', age: 17, hair: 'Hair_Buzzed', skin: SKIN[1], hairColor: HAIR[2], scale: 1.02, drill: 'jog', slot: 1, score: 5 },
  { d: 9, name: 'Edda Grain', sex: 'f', age: 16, hair: 'Hair_Buns', skin: SKIN[5], hairColor: HAIR[6], scale: 0.95, drill: 'study', slot: 2, score: 5 },
  { d: 10, name: 'Rook Taggart', sex: 'm', age: 17, hair: 'Hair_Beard', skin: SKIN[3], hairColor: HAIR[1], scale: 1.05, drill: 'kneel', at: 'fire', slot: 2, score: 6 },
  { d: 10, name: 'Wenna Pike', sex: 'f', age: 14, hair: 'Hair_Long', skin: SKIN[2], hairColor: HAIR[4], scale: 0.9, drill: 'kneel', at: 'snares', slot: 2, score: 4 },
  { d: 11, name: 'Thane Oduya', sex: 'm', age: 18, hair: 'Hair_Buzzed', skin: SKIN[4], hairColor: HAIR[0], scale: 1.14, outfit: 'Ranger', drill: 'spear', slot: 2, skill: 0.75, score: 10 },
  { d: 11, name: 'Linnet Ashe', sex: 'f', age: 12, hair: 'Hair_Buns', skin: SKIN[4], hairColor: HAIR[0], scale: 0.78, drill: 'tree', slot: 0, score: 7 },
];
export const DISTRICT_NAMES = { 1: 'One', 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight', 9: 'Nine', 10: 'Ten', 11: 'Eleven', 12: 'Twelve' };
export const first = name => name.split(' ')[0];

/** The district square on someone's back: a cloth patch sewn between the shoulder blades (it moves with the spine). */
export function numberPatch(actor, n) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#7a1f28'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#e9e2d6'; g.lineWidth = 5; g.strokeRect(7, 7, 114, 114);
  g.fillStyle = '#f4efe6'; g.font = '800 78px "Helvetica Neue", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.17), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }));
  m.userData.qaIgnore = true; // part of a person, not scenery
  const bone = actor.bones.spine_03 || actor.bones.spine_02; if (!bone) return null;
  // measure where the back is: just behind the spine bone, facing backward, upright
  actor.object.updateMatrixWorld(true);
  const s = actor.scale ?? actor.object.scale.x, fw = new THREE.Vector3(Math.sin(actor.yaw), 0, Math.cos(actor.yaw));
  const at = bone.getWorldPosition(new THREE.Vector3()).addScaledVector(fw, -0.135 * s).add(new THREE.Vector3(0, 0.02 * s, 0));
  m.position.copy(at); m.rotation.set(0, actor.yaw + Math.PI, 0); m.scale.setScalar(s);
  actor.object.parent.add(m); bone.attach(m);
  return m;
}

/** Dress someone in the training kit (and their number on the back). */
export function kit(actor, district) { recolourCloth(actor.object, KIT.cloth, KIT.cloth2); actor.patch = numberPatch(actor, district); }

/**
 * Spawn the other tributes into the gym, in kit, each with a Fighter (so their knives and spears are the real
 * thing) and a drill. Returns { list, byName, drills }.
 */
export async function spawnTributes(game, gym, { only } = {}) {
  const { sys } = gym, list = [], byName = {}, drills = [];
  for (const t of ROSTER) {
    if (only && !only.includes(t.name)) continue;
    const a = await game.spawn({ hero: ['Marcus Vey', 'Cassia Rhen', 'Linnet Ashe', 'Ivy Sorrel', 'Thane Oduya', 'Varro Dane'].includes(t.name), sex: t.sex, outfit: t.outfit || 'Peasant', hair: t.hair, cloth: KIT.cloth, cloth2: KIT.cloth2, skin: t.skin, hairColor: t.hairColor, scale: t.scale, lod: 0.7 }, gym.O.x + (list.length % 6) * 0.9 - 2.5, gym.O.z + 9 + Math.floor(list.length / 6) * 0.9, Math.PI);
    a.name = first(t.name); a.update(1 / 30); numberPatch(a, t.d);
    const f = sys.add(a, { team: 'tribute', name: t.name, hp: 100 }); f.invulnerable = true; f.drill = true;
    const rec = { ...t, actor: a, f };
    list.push(rec); byName[first(t.name)] = rec;
  }
  return { list, byName, drills };
}

/**
 * What a tribute does at their station, over and over, until told otherwise. Everything they do is the real
 * mechanic: swings land on the dummy (it rocks), knives and spears fly and stick where they hit, and when they've
 * thrown everything they walk out, pull it all out of the target, and walk back.
 */
export class TributeDrill {
  constructor(game, gym, rec) {
    this.game = game; this.gym = gym; this.rec = rec; this.f = rec.f; this.a = rec.actor; this.sys = gym.sys;
    this.t = 0; this.next = 1 + Math.random() * 2; this.phase = 'go'; this.on = false;
  }
  get spot() {
    const r = this.rec, V = this.gym.V;
    switch (r.drill) {
      case 'melee': { const d = this.gym.dummies[r.slot].pos; return { at: [d.x + 0.95, d.z], face: [d.x, d.z] }; }
      case 'throw': { const x = [-12, -10][r.slot]; return { at: [this.gym.O.x + x, this.gym.O.z + 6.0], face: [this.gym.O.x + x, this.gym.O.z - 4], target: this.gym.targets['board' + r.slot] }; }
      case 'spear': { const [x, z, tg] = [[-17.6, 6.0, 'butt12'], [-16.4, 6.0, 'butt12'], [-19.2, 6.4, 'butt20']][r.slot]; const T = this.gym.targets[tg]; return { at: [this.gym.O.x + x, this.gym.O.z + z], face: [T.center.x, T.center.z], target: T }; }
      case 'kneel': {
        const c = this.gym.stations[r.at].face;
        // the fire: kneeling round the pit; snares: two at the table (standing), one kneeling at the demo snare
        const spots = r.at === 'fire' ? [[-1.15, 0.6, 0, 0], [1.15, 0.6, 0, 0], [0.0, -1.3, 0, 0]] /* outside the pit's stone rim */ : [[-0.85, 1.0, -0.85, 0], [0.8, 1.0, 0.8, 0], [1.85, 0.55, 1.75, -0.1]];
        const [ox, oz, fx, fz] = spots[r.slot]; return { at: [c.x + ox, c.z + oz], face: [c.x + fx, c.z + fz] };
      }
      case 'study': { const c = this.gym.stations.plants.face; const [ox, oz] = [[-1.0, 1.05], [0.95, 1.05], [1.75, 0.45]][r.slot]; return { at: [c.x + ox, c.z + oz], face: [c.x + ox * 0.5, c.z] }; }
      case 'camo': { const [x, z] = [[-12.6, 12.4], [-9.6, 11.4]][r.slot]; return { at: [this.gym.O.x + x, this.gym.O.z + z], face: [this.gym.O.x - 11, this.gym.O.z + 6] }; }
      case 'jog': return { at: this.lap()[(r.slot * 2 + (r.slot > 1 ? 1 : 0)) % 4], face: null };
      case 'tree': { const T = this.gym.TREE; return { at: [this.gym.O.x + T[0] + 0.5, this.gym.O.z + T[1] + 0.3], y: 7.0, face: [this.gym.O.x, this.gym.O.z + 3] }; }
    }
    return null;
  }
  lap() { const O = this.gym.O; return [[-6.9, 9], [-6.9, -6.4], [10.5, -6.4], [10.5, 9]].map(([x, z]) => [O.x + x, O.z + z]); }

  /** Walk to the station (or appear there, when the scene starts with everyone already at work). */
  async start({ place = false } = {}) {
    const s = this.spot, a = this.a; if (!s) return;
    this.on = true; this.phase = 'walk';
    if (s.y) { a.fixedY = true; a.position.set(s.at[0], s.y, s.at[1]); a.face(...s.face); this.begin(); return; }
    if (place) { a.position.set(s.at[0], this.game.world.heightAt(s.at[0], s.at[1]), s.at[1]); if (s.face) a.setYaw(Math.atan2(s.face[0] - s.at[0], s.face[1] - s.at[1])); this.begin(); return; }
    await a.walkTo([s.at], { speed: 1.3 });
    if (!this.on) return;
    if (s.face) a.face(...s.face);
    this.begin();
  }
  stop() { this.on = false; this.phase = 'off'; this.a.halt?.(); this.f.equip('fists'); if (this.a.fixedY && this.rec.drill === 'tree') { /* stays put until moved */ } }
  begin() {
    const r = this.rec, f = this.f, a = this.a;
    this.phase = 'work'; this.t = 0; this.next = 0.6 + Math.random() * 1.5;
    if (r.drill === 'melee') { f.give('knife'); f.equip('knife'); a.play('Sword_Idle', 0.3); }
    if (r.drill === 'throw') { f.give('throwing', 5 - f.ammo.knives); f.equip('throwing'); a.play('idle', 0.3); }
    if (r.drill === 'spear') { f.give('spear', 2 - f.ammo.spears); f.equip('spear'); a.play('idle', 0.3); }
    if (r.drill === 'kneel') a.play(r.at === 'snares' && r.slot < 2 ? 'interact' : 'kneel', 0.4);
    if (r.drill === 'study') a.play(r.slot === 1 ? 'interact' : 'idle', 0.4);
    if (r.drill === 'camo') a.play('crouch', 0.4);
    if (r.drill === 'tree') a.play('idle', 0.3);
    if (r.drill === 'jog') this.runLap();
  }
  async runLap() {
    const pts = this.lap(), k0 = (this.rec.slot * 2 + (this.rec.slot > 1 ? 1 : 0)) % 4;
    while (this.on) {
      for (let i = 1; i <= 4 && this.on; i++) await this.a.walkTo([pts[(k0 + i) % 4]], { speed: 2.9, run: true });
      if (this.on && Math.random() < 0.3) { this.a.play('idle', 0.4); await new Promise(r => this.sys.after(3 + Math.random() * 3, r)); }
    }
  }

  update(dt) {
    if (!this.on || this.phase !== 'work') return;
    const r = this.rec, f = this.f, a = this.a, s = this.spot;
    this.t += dt;
    if (this.t < this.next || f.busy) return;
    this.t = 0;
    if (r.drill === 'melee') {
      a.face(...s.face);
      const heavy = Math.random() < 0.2;
      f.attack(heavy);
      if (!heavy && Math.random() < 0.6) this.sys.after(0.42, () => { if (this.on) f.attack(false); });
      this.next = 1.4 + Math.random() * 1.6;
    } else if (r.drill === 'throw' || r.drill === 'spear') {
      const key = r.drill === 'throw' ? 'knives' : 'spears';
      if (f.ammo[key] > 0) {
        const T = s.target, jit = (1 - (r.skill ?? 0.6)) * 0.55;
        const aim = T.center.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2 * jit, (Math.random() - 0.5) * 2 * jit, 0));
        // the spear is carried in the left hand and thrown from the right: move it across first
        if (r.drill === 'spear') { this.sys.attachProp(f, WEAPONS.spear, 'r'); this.sys.throw(f, 'spear', aim); } else this.sys.throw(f, 'knife', aim);
        this.next = r.drill === 'spear' ? 3.2 + Math.random() * 1.5 : 1.7 + Math.random() * 1.0;
      } else this.collect(s);
    } else if (r.drill === 'study') {
      a.play(['idle', 'interact', 'talk'][(Math.random() * 3) | 0], 0.5); this.next = 4 + Math.random() * 4;
    } else if (r.drill === 'kneel') {
      if (r.at === 'snares' && r.slot < 2) a.play(['interact', 'idle'][(Math.random() * 2) | 0], 0.5);
      this.next = 5 + Math.random() * 5;
    } else this.next = 5;
  }
  /** Out to the target, pull everything of yours out of it, and back to the line. */
  async collect(s) {
    this.phase = 'collect';
    const T = s.target, mine = () => this.sys.pickups.filter(k => this.sys.projectiles.some(p => p.mesh === k.mesh && p.owner === this.f));
    const front = [T.center.x + (this.rec.slot - 1) * 0.75, T.center.z + 0.9]; // each to their own side of the target, not into each other
    await this.a.walkTo([front], { speed: 1.5 });
    if (!this.on) return;
    this.a.face(T.center.x, T.center.z); this.a.play('pickUp', 0.2, { once: true, speed: 1.2, restart: true });
    await new Promise(r => this.sys.after(1.1, r));
    let n = 0;
    for (const k of mine()) { this.sys.scene.remove(k.mesh); this.sys.pickups = this.sys.pickups.filter(x => x !== k); this.sys.projectiles = this.sys.projectiles.filter(x => x.mesh !== k.mesh); n++; }
    // anything that missed the target lies on the floor further back: give it back too (they'd fetch it)
    for (const p of this.sys.projectiles.filter(p => p.owner === this.f)) { this.sys.scene.remove(p.mesh); this.sys.pickups = this.sys.pickups.filter(x => x.mesh !== p.mesh); }
    this.sys.projectiles = this.sys.projectiles.filter(p => p.owner !== this.f);
    if (!this.on) return;
    await this.a.walkTo([s.at], { speed: 1.4 });
    if (!this.on) return;
    this.a.face(...s.face);
    this.begin();
  }
}
