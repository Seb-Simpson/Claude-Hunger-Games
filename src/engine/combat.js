import * as THREE from 'three';
import { CLIPS } from './people.js';

/**
 * Fighting, movement and survival mechanics for training and the arena.
 *
 * Design: you're a sixteen-year-old from the Seam, not a warrior. Fights are short and costly; stamina makes panic
 * expensive; stealth and distance are how the weak win. Every hit is honest: an attack only lands inside its swing
 * window, within reach, in front of the attacker, with nothing solid in between. Every animation used is one the
 * library actually has (see docs/DESIGN.md §9 for the mapping and its limits).
 *
 *   Fighter          one combatant (the player or a tribute): health, stamina, the action they're in, their weapon
 *   ActionController the player's movement in action mode: jog/sprint/crouch, jump, mantle, roll, slide, aim, lock-on
 *   TributeAI        sight and hearing, suspicion, chase, telegraphed attacks, blocking, retreat; a sparring mode
 *   CombatSystem     resolves melee hits and projectiles, targets and pick-ups, and feeds the HUD
 */

const UP = new THREE.Vector3(0, 1, 0);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/** Weapons. Times are in the clip's own seconds; `hit` is the window [from, to] as a fraction of the clip. */
export const WEAPONS = {
  fists: { name: 'Fists', block: true,
    light: [{ clip: 'Punch_Jab', speed: 1.35, hit: [0.28, 0.5], reach: 1.05, arc: 0.95, dmg: 6, stam: 6, lunge: 0.25 },
            { clip: 'Punch_Cross', speed: 1.3, hit: [0.3, 0.52], reach: 1.1, arc: 0.95, dmg: 8, stam: 8, lunge: 0.3 }],
    heavy: { clip: 'Melee_Hook', speed: 0.75, hit: [0.35, 0.85], reach: 1.1, arc: 1.1, dmg: 14, stam: 16, lunge: 0.35, rec: 'Melee_Hook_Rec', knock: true } },
  knife: { name: 'Knife', block: true, prop: 'knife', hand: 'r',
    light: [{ clip: 'Sword_Regular_A', speed: 0.9, hit: [0.35, 0.8], reach: 1.3, arc: 1.0, dmg: 14, stam: 9, lunge: 0.35, rec: 'Sword_Regular_A_Rec', recSpeed: 1.6 },
            { clip: 'Sword_Regular_B', speed: 0.9, hit: [0.3, 0.75], reach: 1.3, arc: 1.0, dmg: 16, stam: 10, lunge: 0.35 }],
    heavy: { clip: 'Sword_Regular_C', speed: 1.3, hit: [0.42, 0.62], reach: 1.5, arc: 0.8, dmg: 30, stam: 22, lunge: 0.9, knock: true } },
  // the thrust animation drives the left arm forward, so the spear is held left-handed and moves to the right to throw
  spear: { name: 'Spear', block: false, prop: 'spear', hand: 'l', throwHand: 'r', throwable: 'spear', ammo: 'spears',
    light: [{ clip: 'Spell_Simple_Shoot', speed: 0.9, hit: [0.18, 0.62], reach: 2.1, arc: 0.45, dmg: 18, stam: 12, lunge: 0.5 }],
    heavy: { clip: 'Spell_Simple_Shoot', speed: 0.55, hit: [0.2, 0.6], reach: 2.3, arc: 0.45, dmg: 30, stam: 22, lunge: 1.3, knock: true } },
  throwing: { name: 'Throwing knives', block: false, prop: 'knife', hand: 'r', throwable: 'knife', ammo: 'knives', aimOnly: true },
  bow: { name: 'Bow', block: false, prop: 'bow', hand: 'l', bow: true, ammo: 'arrows' },
};
const PROJ = {
  knife: { range: 18, speed: 17, dmg: 24, model: 'knife', spin: 14, pick: 'knives' },
  spear: { range: 25, speed: 19, dmg: 42, model: 'spear', spin: 0, pick: 'spears' },
  arrow: { range: 38, speed: 26, dmg: 18, model: 'arrow', spin: 0, pick: 'arrows' },
};

// ═══════════════════════════════════════════════════════════════════════════════════════════════════════════
export class Fighter {
  constructor(sys, actor, { hp = 100, team = 'tribute', name = '', weapon = 'fists', player = false } = {}) {
    this.sys = sys; this.actor = actor; this.team = team; this.name = name || actor.name; this.player = player;
    this.hp = this.maxHp = hp; this.stamina = 100; this.staminaWait = 0;
    this.state = 'free'; this.t = 0; this.def = null; this.combo = 0; this.queued = null;
    this.blocking = false; this.blockT = 0; this.iframes = false; this.dead = false; this.down = false;
    this.ammo = { knives: 0, spears: 0, arrows: 0 }; this.owned = new Set(['fists']);
    this.radius = 0.3; this.height = 1.72;
    this.noise = 0; // how far away this fighter can be heard right now (m)
    this.weapon = 'fists'; this.equip(weapon);
  }
  get pos() { return this.actor.position; }
  get yaw() { return this.actor.yaw; }
  get busy() { return !['free', 'block'].includes(this.state); }
  forward(out = new THREE.Vector3()) { return out.set(Math.sin(this.actor.yaw), 0, Math.cos(this.actor.yaw)); }

  give(weapon, ammo = 0) { this.owned.add(weapon); const k = WEAPONS[weapon].ammo; if (k) this.ammo[k] += ammo; }
  equip(name) {
    if (!WEAPONS[name] || this.state === 'dead') return false;
    this.owned.add(name);
    this.weapon = name; this.sys.attachProp(this, WEAPONS[name]);
    return true;
  }
  get w() { return WEAPONS[this.weapon]; }

  spend(n) { if (this.stamina < n * 0.5) return false; this.stamina = Math.max(0, this.stamina - n); this.staminaWait = 0.8; return true; }

  /** Start an attack (light chains into a combo if pressed during the previous swing's follow-through). */
  attack(heavy = false) {
    if (this.dead || this.down) return false;
    const w = this.w; if (!w.light) return false;
    if (this.state === 'attack' && !heavy) { if (this.actor.progress() > 0.45) { this.queued = 'light'; return 'queued'; } return false; }
    if (this.busy && this.state !== 'recover') return false;
    const chain = this.state === 'recover' && !heavy ? (this.combo + 1) % w.light.length : 0;
    const def = heavy ? w.heavy : w.light[chain];
    if (!this.spend(def.stam)) { this.sys.say(this, 'Too tired'); return false; }
    this.combo = heavy ? 0 : chain;
    this.state = 'attack'; this.t = 0; this.def = def; this.hitSet = new Set(); this.queued = null; this.blocking = false;
    this.attacks = (this.attacks || 0) + 1;
    this.actor.play(def.clip, 0.08, { once: true, speed: def.speed, restart: true });
    if (this.player) this.sys.audio?.sfx('swing', 0.7); else this.sys.sfxAt('swing', 0.5, this.pos);
    this.noise = Math.max(this.noise, 9);
    if (this.onAttack) this.onAttack(def);
    return true;
  }

  get canDefend() { return !this.busy || this.state === 'recover' || (this.state === 'attack' && this.def?.reach > 0); }

  setBlock(on) {
    if (on && (!this.canDefend || !this.w.block || this.dead)) return;
    if (on && !this.blocking) { this.queued = null; this.active = false; this.blockT = 0; this.state = 'block'; this.actor.play('Sword_Block', 0.1, { once: true, speed: 1.4, restart: true }); }
    if (!on && this.blocking) { this.state = 'free'; }
    this.blocking = on;
  }

  roll(dir) {
    if (this.dead || this.down || !this.canDefend) return false;
    if (!this.spend(22)) { this.sys.say(this, 'Too tired'); return false; }
    this.active = false; this.queued = null;
    this.state = 'roll'; this.t = 0; this.rollDir = dir.clone().setY(0).normalize(); this.blocking = false;
    this.actor.setYaw(Math.atan2(this.rollDir.x, this.rollDir.z));
    this.actor.play('Roll', 0.06, { once: true, speed: 1.7, restart: true });
    this.noise = Math.max(this.noise, 5);
    return true;
  }

  /** Called by the system when an attack connects. Returns 'hit' | 'blocked' | 'parried' | 'dodged'. */
  receive(from, def, dir) {
    if (this.dead) return 'none';
    if (this.state === 'roll' && this.iframes) return 'dodged';
    const facing = this.forward(_u).dot(_w.copy(dir).negate()) > 0.35; // the blow comes from in front
    if (this.blocking && facing) {
      if (this.blockT < 0.22) return 'parried';
      const cost = def.dmg * 1.6;
      if (this.stamina < cost) { this.stamina = 0; this.blocking = false; this.stagger('Idle_Shield_Break', 1.0, 1.1); return 'broken'; }
      this.stamina -= cost; this.staminaWait = 0.8; this.hp -= def.dmg * 0.1;
      this.actor.play('Sword_Block', 0.05, { once: true, speed: 1.4, restart: true, at: 0.3 });
      return 'blocked';
    }
    if (this.invulnerable) return 'hit';
    this.hp -= def.dmg;
    if (this.hp <= 0) { this.die(); return 'killed'; }
    // poise: the third quick hit in a row doesn't stagger (you can't win by mashing); a heavy still knocks you down
    const now = this.sys.time; this.recentHits = (this.recentHits || []).filter(t => now - t < 1.6); this.recentHits.push(now);
    this.lastHurt = now;
    if (def.knock) this.knockDown();
    else if (this.recentHits.length < 3) this.stagger(Math.random() < 0.5 ? 'Hit_Chest' : 'Hit_Head', 1.0, 0.45);
    else { this.recentHits = []; if (this.ai) { this.ai.cool = 0; this.ai.counter = true; } }
    this.push = dir.clone().setY(0).normalize().multiplyScalar(def.knock ? 1.2 : 0.45);
    return 'hit';
  }
  stagger(clip, speed, dur) { this.state = 'stagger'; this.t = 0; this.stagDur = dur; this.blocking = false; this.actor.play(clip, 0.05, { once: true, speed, restart: true }); }
  knockDown() { this.state = 'down'; this.down = true; this.t = 0; this.blocking = false; this.actor.play('Hit_Knockback', 0.05, { once: true, speed: 1.0, restart: true }); }
  die() {
    this.hp = 0; this.dead = true; this.state = 'dead'; this.blocking = false;
    this.actor.play('Death01', 0.1, { once: true, speed: 1 });
    this.sys.onDeath?.(this);
  }

  update(dt) {
    this.noise = Math.max(0, this.noise - dt * 20);
    if (this.dead) return;
    this.t += dt;
    if (this.blocking) this.blockT += dt;
    // stamina comes back once you stop spending it
    this.staminaWait -= dt;
    if (this.staminaWait <= 0) this.stamina = Math.min(100, this.stamina + dt * (this.blocking ? 8 : 24));
    const a = this.actor, prog = a.progress();
    if (this.push) { const step = Math.min(1, dt * 6); this.move(this.push.x * step, this.push.z * step); this.push.multiplyScalar(1 - step); if (this.push.lengthSq() < 1e-4) this.push = null; }
    if (this.state === 'attack') {
      const def = this.def, [h0, h1] = def.hit;
      this.active = prog >= h0 && prog <= h1;
      if (def.lunge && prog < h1 && !this.drill) { /* drilling at a dummy, you stay on your spot */ const f = this.forward(_v).multiplyScalar(def.lunge / Math.max(0.1, (h1 * a.current.getClip().duration) / def.speed) * dt); this.move(f.x, f.z); }
      if (prog >= 1) {
        this.active = false;
        if (this.queued === 'light') { this.state = 'recover'; this.attack(false); return; }
        if (def.rec) { this.state = 'recover'; this.t = 0; a.play(def.rec, 0.08, { once: true, speed: def.recSpeed || 1.3 }); this.recDur = (CLIPS[def.rec]?.duration || 0.6) / (def.recSpeed || 1.3) * 0.6; }
        else { this.state = 'recover'; this.t = 0; this.recDur = 0.18; }
      }
    } else if (this.state === 'recover') {
      if (this.t > this.recDur) this.state = 'free';
    } else if (this.state === 'roll') {
      // i-frames in the middle of the roll; ~3 m covered
      this.iframes = prog > 0.08 && prog < 0.55;
      if (prog < 0.75) { const sp = 3.6 * dt / 0.86 * 1.2 * (1 - prog * 0.6); this.move(this.rollDir.x * sp, this.rollDir.z * sp); }
      if (prog >= 0.82) { this.state = 'free'; this.iframes = false; }
    } else if (this.state === 'stagger') {
      if (this.t > this.stagDur) this.state = 'free';
    } else if (this.state === 'down') {
      if (this.t > 1.5 && !this.gettingUp) { this.gettingUp = true; a.play('LayToIdle', 0.1, { once: true, speed: 1.3 }); }
      if (this.gettingUp && prog >= 0.95) { this.gettingUp = false; this.down = false; this.state = 'free'; }
    } else if (this.state === 'block') {
      if (prog > 0.42 && a.current) a.current.timeScale = 0; // hold the guard
    }
    if (this.state !== 'block' && a.current?.timeScale === 0 && !this.dead) a.current.timeScale = 1;
  }

  /** Move by (dx, dz), sliding along walls and other fighters. */
  move(dx, dz) {
    const p = this.actor.position; p.x += dx; p.z += dz;
    this.sys.world.resolve(p, this.radius, p.y);
    this.sys.separate(this);
  }
}

/** ClimbUp_1m's root path for a 1 m ledge, [height, forward] at clip time 0.15, 0.175, … 1 (see startMantle). */
const MANTLE_PATH = [[0, 0], [0, 0.052], [0.08, 0.103], [0.16, 0.155], [0.205, 0.176], [0.222, 0.18], [0.234, 0.189], [0.269, 0.233], [0.332, 0.242],
  [0.359, 0.282], [0.379, 0.326], [0.406, 0.365], [0.426, 0.409], [0.452, 0.448], [0.474, 0.492], [0.501, 0.531], [0.526, 0.575], [0.553, 0.615],
  [0.577, 0.659], [0.606, 0.699], [0.629, 0.743], [0.659, 0.784], [0.681, 0.827], [0.716, 0.871], [0.733, 0.911], [0.747, 0.965], [0.754, 1.02],
  [0.762, 1.081], [0.772, 1.136], [0.786, 1.18], [0.81, 1.195], [0.866, 1.205], [0.921, 1.214], [0.946, 1.225], [0.97, 1.237]];
function mantlePath(t) {
  const f = Math.max(0, (t - 0.15) / 0.025), i = Math.min(MANTLE_PATH.length - 2, Math.floor(f)), u = Math.min(1, f - i);
  const A = MANTLE_PATH[i], B = MANTLE_PATH[i + 1];
  return [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u];
}

// ═══════════════════════════════════════════════════════════════════════════════════════════════════════════
/** The player in action mode. Owns movement, the camera and input; the Fighter owns the fight. */
export class ActionController {
  constructor(game, fighter) {
    this.game = game; this.f = fighter; this.p = game.player; this.input = game.input; this.world = game.world;
    this.vy = 0; this.grounded = true; this.fallFrom = 0;
    this.crouched = false; this.sliding = 0; this.mantle = null; this.vel = new THREE.Vector3();
    this.aiming = false; this.draw = 0; this.drawT = 0; this.lock = null; this.press = 0;
    this.bars = []; // overhead bars: [{x, z, hw, hd, y0}]
    this.hidden = false; this.stepT = 0;
    this.releaseCount = this.input.releaseCount;
    fighter.actor.fixedY = true;
  }

  get speedNow() { return this.vel.length(); }
  bodyHeight() { return this.sliding > 0 || this.f.state === 'roll' ? 0.75 : this.crouched ? 1.15 : 1.75; }

  update(dt, owned) {
    const inp = this.input, f = this.f, a = f.actor, p = a.position, P = this.p;
    if (this.releaseCount !== inp.releaseCount) {
      this.releaseCount = inp.releaseCount;
      this.press = this.draw = this.drawT = this.sliding = 0;
      this.buffer = null; this.vel.set(0, 0, 0);
    }
    // ── look ──
    const look = inp.consumeLook();
    if (!owned) {
      const sens = this.aiming ? 0.55 : 1;
      P.yaw -= look.x * 0.0026 * sens; P.pitch = clamp(P.pitch + look.y * 0.0022 * sens, -0.6, 0.8);
    }
    if (owned || f.dead) { a.update(dt, null); if (!owned && f.dead) this.camera(dt); return; }

    // ── weapon slots, lock-on, help ──
    const slots = ['fists', 'knife', 'throwing', 'spear', 'bow'];
    for (let k = 0; k < 5; k++) if (inp.take('slot' + (k + 1))) { if (f.owned.has(slots[k])) { f.equip(slots[k]); this.game.hud?.weapon(f); } else this.game.hud?.toast(`No ${WEAPONS[slots[k]].name.toLowerCase()} yet. Take one from a rack.`); }
    if (inp.take('lock')) this.toggleLock();
    if (this.lock && (this.lock.dead || this.lock.pos.distanceTo(p) > 18)) this.lock = null;

    const w = f.w;
    // ── aim / block (right mouse) ──
    const rmb = inp.held('aim');
    const ranged = w.aimOnly || w.bow || (w.throwable && rmb);
    this.aiming = (rmb && (w.throwable || w.aimOnly || w.bow)) || (w.bow && this.draw > 0);
    if (w.throwHand && f.propHand !== (this.aiming ? w.throwHand : w.hand)) this.game.combat.attachProp(f, w, this.aiming ? w.throwHand : w.hand);
    if (w.block) f.setBlock(rmb);
    // ── attack / throw / draw (left mouse) ──
    const down = inp.take('attackDown'), up = inp.take('attackUp'), held = inp.held('attack');
    if (w.bow) {
      if ((down || held) && f.ammo.arrows > 0 && !f.busy && (this.draw > 0 || down)) { this.draw = Math.min(1, this.draw + dt / 0.85); this.drawT += dt; this.aiming = true; }
      if (down && f.ammo.arrows <= 0) this.game.hud?.toast('No arrows left. Collect them from the targets.');
      if ((up || !held) && this.draw > 0) { if (this.draw > 0.25) this.game.combat.shoot(f, this.draw, this.drawT, this.aimPoint()); this.draw = 0; this.drawT = 0; }
    } else if (ranged && this.aiming) {
      if (down) { if (f.ammo[w.ammo] > 0) this.game.combat.throw(f, w.throwable, this.aimPoint()); else this.game.hud?.toast(`No ${w.ammo} left.`); }
    } else if (w.aimOnly) {
      if (down) this.game.hud?.toast('Hold right mouse to aim, then click to throw.');
    } else {
      // a tap is a light attack, a hold a heavy one; presses during a swing are buffered briefly, not lost
      if (down) this.press = 0.0001;
      if (this.press > 0) { this.press += dt; if (this.press > 0.32) { this.buffer = { heavy: true, t: 0.45 }; this.press = 0; } }
      if (up && this.press > 0) { this.buffer = { heavy: false, t: 0.45 }; this.press = 0; }
      if (f.blocking) { this.press = 0; this.buffer = null; }
      if (this.buffer) {
        this.buffer.t -= dt;
        const fresh = !f.busy || f.state === 'recover';
        if (fresh || (f.state === 'attack' && !this.buffer.heavy)) {
          if (fresh) this.faceTarget();
          if (f.attack(this.buffer.heavy)) this.buffer = null;
        }
        if (this.buffer && this.buffer.t <= 0) this.buffer = null;
      }
    }

    // ── movement ──
    const canMove = !f.busy || f.state === 'recover';
    const ax = inp.axis();
    const fwd = _v.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)), right = _w.crossVectors(fwd, UP).normalize();
    const wish = new THREE.Vector3().addScaledVector(fwd, ax.y).addScaledVector(right, ax.x);
    const mag = Math.min(1, wish.length()); if (mag > 0.05) wish.normalize();
    const sprintKey = inp.held('sprint') && !this.aiming && !f.blocking && mag > 0.1;
    if (inp.take('crouch')) {
      if (sprintKey && this.grounded && this.speedNow > 4 && f.spend(10)) { this.sliding = 0.85; a.play('Slide_Loop', 0.08, { speed: 1 }); this.slideDir = this.vel.clone().normalize(); }
      else this.crouched = !this.crouched;
    }
    const sprint = sprintKey && f.stamina > 1 && !this.crouched;
    if (sprint) { f.stamina = Math.max(0, f.stamina - dt * 16); f.staminaWait = 0.6; }
    let speed = this.crouched ? 1.25 : sprint ? 5.4 : 3.1;
    if (this.aiming) speed = 1.5; if (f.blocking) speed = 1.3;
    if (f.state === 'roll' || f.state === 'stagger' || f.state === 'down') speed = 0;
    // overhead bars: you can't stand up under one
    if (this.crouched && !this.underBar(1.75)) { /* fine */ } else if (!this.crouched && this.underBar(1.75) && this.sliding <= 0) this.crouched = true;

    if (this.mantle) this.doMantle();
    else if (this.sliding > 0) {
      this.sliding -= dt;
      const s = 5.0 * Math.max(0.35, this.sliding / 0.85);
      this.vel.copy(this.slideDir).multiplyScalar(s);
      if (this.sliding <= 0) { if (this.underBar(1.75)) this.crouched = true; a.play('Slide_Exit', 0.1, { once: true, speed: 1.4 }); this.slideEndT = 0.25; }
    } else if (canMove && this.grounded) {
      const want = wish.clone().multiplyScalar(speed * mag * (canMove && f.state !== 'recover' ? 1 : 0.4));
      this.vel.lerp(want, Math.min(1, dt * (mag > 0.05 ? 10 : 12)));
    } else if (!this.grounded) {
      // a little air control
      this.vel.addScaledVector(wish, dt * 2.5 * mag); const h = Math.hypot(this.vel.x, this.vel.z); if (h > 5.6) this.vel.multiplyScalar(5.6 / h);
    } else this.vel.multiplyScalar(Math.max(0, 1 - dt * 12));

    // ── jump / mantle / climb (Space), dodge (Q) ──
    const jump = inp.take('jump');
    const vault = sprint && this.grounded && this.speedNow > 3 && this.world.blocked(p.x + wish.x * 0.65, p.z + wish.z * 0.65, f.radius, p.y);
    if ((jump || vault) && !f.busy && !this.mantle && this.sliding <= 0) {
      const ledge = this.findLedge(wish.lengthSq() > 0.01 ? wish : f.forward(new THREE.Vector3()), !jump);
      if (ledge && f.spend(6)) this.startMantle(ledge);
      else if (jump && this.grounded && f.spend(8)) { this.vy = 5.3; this.grounded = false; this.fallFrom = p.y; this.crouched = false; this.takeoff(); f.noise = Math.max(f.noise, 5); }
    }
    if (inp.take('dodge') && this.grounded && !this.mantle) {
      const dir = wish.lengthSq() > 0.01 ? wish : f.forward(new THREE.Vector3()).negate();
      if (f.roll(dir)) { this.press = 0; this.buffer = null; this.vel.set(0, 0, 0); this.crouched = false; }
    }

    // ── integrate ──
    if (!this.mantle && f.state !== 'roll' && !(f.state === 'attack' && f.def?.lunge)) {
      p.x += this.vel.x * dt; p.z += this.vel.z * dt;
      this.world.resolve(p, f.radius, p.y);
      this.resolveBars(p);
      this.game.combat.separate(f);
    }
    if (!this.mantle) this.gravity(dt);

    // ── facing and animation ──
    const moving = Math.hypot(this.vel.x, this.vel.z) > 0.3 && this.grounded && !this.mantle;
    if (this.aiming || (f.blocking && !this.lock)) a.targetYaw = P.yaw + Math.PI;
    else if (this.lock && !moving) { const l = this.lock.pos; a.targetYaw = Math.atan2(l.x - p.x, l.z - p.z); }
    else if (moving && !f.busy) a.targetYaw = Math.atan2(this.vel.x, this.vel.z);
    a.externalMotion = moving;
    this.slideEndT = (this.slideEndT || 0) - dt;
    if (!f.busy && !this.mantle && this.sliding <= 0 && this.slideEndT <= 0 && !f.blocking) {
      if (!this.grounded) { if (this.airT > 0.55 || a.current?.getClip().name !== 'Jump_Start') a.play('Jump_Loop', 0.25, { speed: 1 }); }
      else if (this.aiming && w.bow) a.play('Pistol_Aim_Neutral', 0.15);
      else if (this.aiming) a.play(moving ? 'walk' : 'idle', 0.2);
      else if (moving) {
        const v = this.speedNow;
        if (this.crouched) a.play('crouchWalk', 0.2, { speed: Math.max(0.6, v / 1.1) });
        else if (v > 4.4) a.play('run', 0.2, { speed: v / 5.4 * 1.05 });
        else a.play(v > 2.2 ? 'jog' : 'walk', 0.2, { speed: v > 2.2 ? v / 3.0 : Math.max(0.6, v / 1.3) });
      } else a.play(this.crouched ? 'crouch' : (w.light && this.lock ? 'Sword_Idle' : 'idle'), 0.25);
    }
    // the bow: left arm holds it out toward the aim, right hand draws to the cheek
    if (w.bow && this.aiming) { if (a.g?.name !== 'bow' || a.g.out) a.gesture('bow', { dur: Infinity, target: this.aimPoint() }); a.g.target = this.aimPoint(); a.g.draw = this.draw; }
    else if (a.g?.name === 'bow' && !a.g.out) a.gesture(null);

    // noise and footsteps
    const v = this.speedNow;
    if (moving) {
      f.noise = Math.max(f.noise, this.crouched ? 1.5 : v > 4.4 ? 14 : v > 2.2 ? 7 : 3.5);
      this.stepT -= dt * v / (v > 4.4 ? 1.9 : 1.4);
      if (this.stepT <= 0) { this.stepT = 0.5; this.game.audio.step('stone', this.crouched ? 0.3 : v > 4.4 ? 1.2 : 0.8); }
    }
    if (this.game.combat.nearPickup && !this.game.combat.assisted && inp.take('interact')) this.game.combat.takePickup();
    this.hidden = this.crouched && this.game.combat.inCover(p);
    a.update(dt, null);
    // the bow stays upright (a slight cant) with its back to the aim, whatever the animation does to the wrist
    if (w.bow && f.prop && this.aiming) {
      const aim = this.aimPoint().sub(p).setY(0).normalize();
      const up = new THREE.Vector3(0, 1, 0).applyAxisAngle(aim, -0.12);
      const zAxis = aim.clone().negate(), xAxis = new THREE.Vector3().crossVectors(up, zAxis).normalize(), yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis);
      const want = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis));
      const bone = f.prop.parent, bq = bone.getWorldQuaternion(new THREE.Quaternion());
      f.prop.quaternion.copy(bq.invert().multiply(want));
      // keep the grip in the fist: the model's grip sits 0.12 m in front of its origin
      const gripWorld = bone.localToWorld(new THREE.Vector3(0, 0.075, 0)); // the palm
      const originWorld = gripWorld.sub(new THREE.Vector3(0, 0, -0.12).applyQuaternion(want));
      f.prop.position.copy(bone.worldToLocal(originWorld));
    } else if (w.bow && f.prop && f.bowFitted) { this.game.combat.attachProp(f, w); }
    if (w.bow && f.prop) f.bowFitted = this.aiming;
    this.world.updateZones(p, p.y);
    this.camera(dt);
  }

  gravity(dt) {
    const f = this.f, p = f.actor.position;
    const ground = this.world.heightAt(p.x, p.z, p.y);
    if (this.grounded) {
      if (ground < p.y - 0.06) { this.grounded = false; this.vy = 0; this.fallFrom = p.y; }
      else { p.y += (ground - p.y) * Math.min(1, dt * 18); return; }
    }
    this.airT = (this.airT || 0) + dt;
    this.vy -= 18 * dt; p.y += this.vy * dt;
    const g2 = this.world.heightAt(p.x, p.z, p.y);
    if (p.y <= g2 && this.vy <= 0) {
      p.y = g2; this.grounded = true; this.airT = 0;
      const h = this.fallFrom - g2;
      if (h > 0.6) { this.game.audio.sfx('land', Math.min(1.2, h / 3)); f.noise = Math.max(f.noise, 8); }
      const soft = this.game.combat.onMat(p);
      if (h > 3.2 && !soft) { const dmg = Math.round((h - 3.2) * 16); f.hp -= dmg; this.game.hud?.hurt(); this.game.hud?.toast(`A hard landing (−${dmg})`); if (f.hp <= 0) f.die(); else f.stagger('Jump_Land', 1.6, 0.5); }
      // a real drop is absorbed: Jump_Land crouches through its first 0.2 s and stands by 0.8 s; run it quick
      else if (h > 0.9) { f.actor.play('Jump_Land', 0.06, { once: true, speed: 1.9, at: 0.02 }); this.slideEndT = 0.42 / 1.9 + 0.12; }
      this.vy = 0;
    }
  }

  /** Leaving the ground: Jump_Start from the frame the legs are straight and the feet lift (its first 0.13 s is the crouch). */
  takeoff() { this.airT = 0; this.f.actor.play('Jump_Start', 0.08, { once: true, speed: 1.15, restart: true, at: 0.1 * 1.333 }); }

  /**
   * A ledge to get up onto, just ahead (or, failing that, the nearest one round you within reach: the next branch up a
   * spiral). Returns { x, z, top, rise, lip, dist, dir } — the spot to stand on, how far up, and how far ahead its edge is.
   */
  findLedge(dir, forwardOnly = false) {
    const p = this.f.actor.position, d = dir.clone().setY(0).normalize();
    let best = null;
    const consider = (x, z) => {
      const top = this.world.heightAt(x, z, p.y + 1.6);
      const rise = top - p.y;
      if (rise < 0.36 || rise > 1.6) return;
      if (this.world.blocked(x, z, 0.2, top)) return; // no room to stand up there
      const dist = Math.hypot(x - p.x, z - p.z);
      if (!best || dist < best.dist) best = { x, z, top, rise, dist };
    };
    for (const r of [0.45, 0.7, 0.95, 1.2]) consider(p.x + d.x * r, p.z + d.z * r);
    if (!best && !forwardOnly) for (let k = -8; k <= 8; k++) {
      const ang = Math.atan2(d.x, d.z) + k * 0.39;
      for (const r of [0.6, 0.9, 1.2]) consider(p.x + Math.sin(ang) * r, p.z + Math.cos(ang) * r);
    }
    if (!best) return null;
    const dx = best.x - p.x, dz = best.z - p.z, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L;
    // the edge: march toward the spot until the floor rises
    let lip = 0;
    for (let s = 0; s <= L + 0.05; s += 0.04) { if (this.world.heightAt(p.x + ux * s, p.z + uz * s, best.top + 0.1) > p.y + 0.25) { lip = s; break; } }
    // stand well onto the top, not on its lip: as far as the clip carries you, if the surface goes on that far
    for (const past of [0.75, 0.6, 0.45, 0.35, 0.25]) {
      const x = p.x + ux * (lip + past), z = p.z + uz * (lip + past);
      if (Math.abs(this.world.heightAt(x, z, best.top + 0.1) - best.top) < 0.02 && !this.world.blocked(x, z, 0.22, best.top)) { best.x = x; best.z = z; break; }
    }
    best.lip = lip; best.dir = new THREE.Vector3(ux, 0, uz); best.dist = Math.hypot(best.x - p.x, best.z - p.z);
    return best;
  }

  /**
   * Getting up onto something. Low (under 0.75 m): a hop. Higher: the library's ClimbUp_1m, a step-up mantle (right foot
   * onto the top, left hand on it, push up, left foot through). The clip is authored in place, so the body's path is
   * ours; MANTLE_PATH is that path, measured from the clip by keeping whichever foot or hand is on a surface still
   * (tools: riglab limbs()). Playing the clip and reading its own time keeps the two in step, so feet don't skate.
   * For a ledge above 1 m the step is a leap of the extra height; the run of the edge and the landing spot stretch the
   * path's horizontal part so the foot lands just past the lip and the climb ends where there's room to stand.
   */
  startMantle(l) {
    const a = this.f.actor, p = a.position;
    this.vel.set(0, 0, 0); this.vy = 0; this.crouched = false;
    a.setYaw(Math.atan2(l.dir.x, l.dir.z));
    this.f.noise = Math.max(this.f.noise, 4);
    if (l.rise < 0.75) { // a hop up: physics carries it, aimed to land on the spot
      this.vy = Math.sqrt(2 * 18 * (l.rise + 0.22)); this.grounded = false; this.fallFrom = p.y;
      const tUp = this.vy / 18, tDown = Math.sqrt(2 * 0.22 / 18);
      this.vel.copy(l.dir).multiplyScalar(Math.min(3.2, Math.max(1.2, l.dist / (tUp + tDown))));
      this.takeoff();
      return;
    }
    const H = l.rise;
    this.mantle = { from: p.clone(), dir: l.dir.clone(), H, sA: Math.max(0, l.lip - 0.3), sEnd: l.dist, top: l.top };
    a.play('ClimbUp_1m', 0.08, { once: true, speed: 0.62 / (1 + 0.35 * Math.max(0, H - 1)), restart: true, at: 0.15 * 0.667 });
  }
  doMantle() {
    const m = this.mantle, a = this.f.actor, p = a.position;
    const t = a.current?.getClip().name === 'ClimbUp_1m' ? Math.min(1, a.current.time / a.current.getClip().duration) : 1;
    const [y1, z1] = mantlePath(t), zp = mantlePath(0.225)[1], zEnd = mantlePath(1)[1];
    const s = t <= 0.225 ? (z1 / zp) * m.sA : m.sA + (z1 - zp) / (zEnd - zp) * (m.sEnd - m.sA);
    // height: the clip's own rise for a 1 m ledge, plus (or minus) the difference, taken in the step-up
    const k = Math.min(1, Math.max(0, (t - 0.15) / 0.09)), hop = (m.H - 1) * k * k * (3 - 2 * k);
    const settle = 0.03 * Math.min(1, Math.max(0, (t - 0.225) / 0.775)); // the clip ends 3 cm under its own top
    let y = y1 + hop + settle;
    if (s < m.sA + 0.25) y = Math.max(0, y); // never below the floor you started on
    p.set(m.from.x + m.dir.x * s, m.from.y + y, m.from.z + m.dir.z * s);
    if (t >= 0.95) {
      p.y = m.top; this.mantle = null; this.grounded = true;
      const moving = this.input.axis(); a.play(Math.hypot(moving.x, moving.y) > 0.1 ? 'jog' : 'idle', 0.3);
    }
  }

  underBar(height) {
    const p = this.f.actor.position;
    return this.bars.some(b => Math.abs(p.x - b.x) < b.hw + 0.2 && Math.abs(p.z - b.z) < b.hd + 0.2 && p.y + height > b.y0 && p.y < b.y0);
  }
  resolveBars(p) {
    const h = this.bodyHeight();
    for (const b of this.bars) {
      if (!(p.y + h > b.y0 && p.y < b.y0)) continue;
      const dx = p.x - b.x, dz = p.z - b.z, ox = b.hw + 0.25 - Math.abs(dx), oz = b.hd + 0.25 - Math.abs(dz);
      if (ox > 0 && oz > 0) { if (ox < oz) p.x += Math.sign(dx) * ox; else p.z += Math.sign(dz) * oz; }
    }
  }

  toggleLock() {
    if (this.lock) { this.lock = null; return; }
    const cam = this.game.camera, f = this.f; let best = null, bs = 1e9;
    for (const o of this.game.combat.fighters) {
      if (o === f || o.dead || o.team === f.team) continue;
      const d = o.pos.distanceTo(f.pos); if (d > 16) continue;
      _v.copy(o.pos).setY(o.pos.y + 1.2).project(cam); if (Math.abs(_v.x) > 0.9 || Math.abs(_v.y) > 0.9 || _v.z > 1) continue;
      const s = d + Math.abs(_v.x) * 6; if (s < bs) { bs = s; best = o; }
    }
    this.lock = best;
    if (!best) this.game.hud?.toast('Nobody to lock on to.');
  }
  faceTarget() {
    const f = this.f, p = f.pos;
    let t = this.lock;
    if (!t) { // soft assist: the nearest opponent roughly ahead within reach
      let bs = 1e9;
      for (const o of this.game.combat.fighters) {
        if (o === f || o.dead) continue;
        const d = o.pos.distanceTo(p); if (d > 2.6) continue;
        const ang = Math.abs(wrap(Math.atan2(o.pos.x - p.x, o.pos.z - p.z) - (this.vel.lengthSq() > 0.2 ? Math.atan2(this.vel.x, this.vel.z) : this.p.yaw + Math.PI)));
        if (ang < 1.0 && d + ang < bs) { bs = d + ang; t = o; }
      }
      for (const s of this.game.combat.statics) { const d = s.pos.distanceTo(p); if (!t && d < 1.8) { t = s; } }
    }
    if (t) f.actor.setYaw(Math.atan2(t.pos.x - p.x, t.pos.z - p.z));
    else if (!this.vel.lengthSq()) f.actor.setYaw(this.p.yaw + Math.PI);
  }

  /** Where the reticle points: the first fighter, target or wall along the camera's centre ray (max 60 m). */
  aimPoint() {
    const cam = this.game.camera, o = cam.position, d = new THREE.Vector3(); cam.getWorldDirection(d);
    return this.game.combat.rayFirst(o, d, 60, this.f) ?? o.clone().addScaledVector(d, 60);
  }

  camera(dt) {
    const P = this.p, p = this.f.actor.position;
    if (this.lock && !this.aiming) {
      const t = this.lock.pos, want = Math.atan2(p.x - t.x, p.z - t.z);
      P.yaw += wrap(want - P.yaw) * Math.min(1, dt * 5);
      P.pitch += (0.18 - P.pitch) * Math.min(1, dt * 3);
    }
    const aim = this.aiming;
    P.distTarget = aim ? 1.35 : this.lock ? 3.4 : 3.0;
    P.shoulder = aim ? 0.55 : 0.45;
    P.height = (this.sliding > 0 || this.crouched ? 1.05 : 1.55) + (aim ? 0.08 : 0);
    const cam = this.game.camera, fov = aim ? 44 : 55;
    if (Math.abs(cam.fov - fov) > 0.1) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 8); cam.updateProjectionMatrix(); }
    P.cameraNow(dt);
    const sys = this.game.combat;
    if (sys.shake > 0) { cam.position.x += (Math.random() - 0.5) * sys.shake * 0.12; cam.position.y += (Math.random() - 0.5) * sys.shake * 0.12; sys.shake = Math.max(0, sys.shake - dt * 1.5); }
  }
}

// ═══════════════════════════════════════════════════════════════════════════════════════════════════════════
/**
 * A tribute who fights. Perception every 0.1 s: sight (a cone, range shortened by crouching and cover, blocked by
 * walls) and hearing (each fighter's noise radius). Suspicion builds to an alert; alerted tributes chase, circle,
 * telegraph and attack, block sometimes, and back off when hurt.
 *   spar: the trainer: slow, fair, says what you did wrong, never does real damage.
 */
export class TributeAI {
  constructor(sys, fighter, { patrol = [], spar = false, aggression = 0.6, skill = 0.5, sight = 22, home } = {}) {
    Object.assign(this, { sys, f: fighter, patrol, spar, aggression, skill, sight });
    this.state = spar ? 'spar' : patrol.length ? 'patrol' : 'idle';
    this.alert = 0; this.target = null; this.t = 0; this.think = 0; this.pi = 0; this.windup = 0; this.cool = 1;
    this.home = home ?? fighter.pos.clone(); this.lastSeen = null;
    fighter.ai = this;
  }
  get a() { return this.f.actor; }

  perceive(player, dt) {
    const f = this.f, p = f.pos, q = player.pos, d = p.distanceTo(q);
    let seen = 0;
    const ang = Math.abs(wrap(Math.atan2(q.x - p.x, q.z - p.z) - f.yaw));
    const ctl = this.sys.player;
    let range = this.sight * (ctl?.crouched ? 0.55 : 1) * (ctl?.hidden ? 0.18 : 1) * (player.state === 'roll' ? 0.8 : 1);
    if (this.state === 'engage') range = Math.max(range, 10); // once you're in a fight you can't vanish by crouching
    if (d < range && (ang < 1.0 || d < 2.2) && this.sys.lineOfSight(p, q)) seen = 1 - d / range;
    const heard = d < player.noise;
    if (seen > 0) { this.alert = Math.min(1.2, this.alert + dt * (0.8 + seen * 2.6)); this.lastSeen = q.clone(); }
    else if (heard) { this.alert = Math.min(0.95, this.alert + dt * 0.9); this.lastSeen = q.clone(); }
    else this.alert = Math.max(0, this.alert - dt * (this.state === 'engage' ? 0.12 : 0.25));
    this.sees = seen > 0;
    return { seen, heard, d };
  }

  update(dt, player) {
    const f = this.f, a = this.a;
    if (f.dead) { this.state = 'dead'; return; }
    if (!player) return;
    this.t += dt; this.think -= dt; this.cool -= dt;
    const per = this.perceive(player, dt);
    if (this.spar) return this.sparUpdate(dt, player, per);
    if (f.hp < f.maxHp * 0.25 && this.state === 'engage' && this.aggression < 0.9) this.state = 'flee';
    if (this.alert >= 1 && this.state !== 'flee') this.state = 'engage';
    else if (this.alert > 0.35 && ['idle', 'patrol'].includes(this.state)) this.state = 'search';
    if (this.state === 'search' && this.alert <= 0.05) { this.state = this.patrol.length ? 'patrol' : 'idle'; a.halt(); }
    if (f.busy) { a.path = null; return; }

    if (this.state === 'patrol' && this.think <= 0) {
      if (!a.path?.length) { const w = this.patrol[this.pi++ % this.patrol.length]; a.walkTo([w], { speed: 1.3 }); }
      this.think = 0.5;
    } else if (this.state === 'search') {
      if (this.lastSeen && this.think <= 0) { a.walkTo([[this.lastSeen.x, this.lastSeen.z]], { speed: 1.6 }); this.think = 1.0; }
      if (this.alert > 0.5) a.lookTarget = this.lastSeen?.clone().setY(1.4);
    } else if (this.state === 'engage') this.engage(dt, player, per);
    else if (this.state === 'flee' && this.think <= 0) {
      const away = f.pos.clone().sub(player.pos).setY(0).normalize().multiplyScalar(8).add(f.pos);
      a.walkTo([[away.x, away.z]], { speed: 4.4, run: true }); this.think = 1.2;
    }
  }

  engage(dt, player, per) {
    const f = this.f, a = this.a, d = per.d, p = f.pos, q = player.pos;
    const reach = (f.w.light?.[0]?.reach ?? 1.1) + 0.2;
    a.lookTarget = null;
    if (this.windup > 0) { // the tell: a beat of stillness with the weapon drawn back, then the swing
      this.windup -= dt; a.face(q.x, q.z);
      if (this.windup <= 0) { f.attack(this.heavyNext); this.cool = 0.9 + (1 - this.aggression) * 1.2; }
      return;
    }
    // react to the player's swing: block or step back, sometimes
    if (player.state === 'attack' && d < 2.6 && !this.reacted && player.t < 0.15 && !f.busy) {
      this.reacted = true; this.reactions = (this.reactions || 0) + 1;
      // someone who has just been hit is on guard: much more likely to block the next one
      const wary = this.sys.time - (f.lastHurt ?? -9) < 2.5 ? 0.4 : 0;
      const r = Math.random();
      if (f.w.block && r < this.skill * 0.6 + wary) { f.setBlock(true); this.unblockAt = this.t + 0.6; this.riposte = true; }
      else if (r < this.skill * 0.8 + wary * 0.5 && f.stamina > 40) f.roll(p.clone().sub(q).setY(0).normalize());
    }
    // after a successful block, strike back at once (that's the lesson: don't swing blind into a guard)
    if (this.riposte && !f.blocking && !f.busy) { this.riposte = false; if (d < reach + 0.4) this.cool = Math.min(this.cool, 0.05); }
    if (player.state !== 'attack') this.reacted = false;
    if (f.blocking && this.t > (this.unblockAt ?? 0)) f.setBlock(false);
    if (d > reach + 0.3) {
      if (this.think <= 0 || !a.path?.length) { a.walkTo([[q.x, q.z]], { speed: d > 6 ? 4.6 : 3.0, run: true }); this.think = 0.35; }
    } else {
      if (a.path?.length) a.halt('Sword_Idle');
      a.face(q.x, q.z);
      if (a.current?.getClip().name !== 'Sword_Idle' && !f.busy) a.play('Sword_Idle', 0.2);
      if (this.cool <= 0 && !f.blocking && (f.stamina > 15 || this.counter)) {
        this.heavyNext = Math.random() < 0.25;
        this.windup = (this.heavyNext ? 0.75 : 0.5) * (1.15 - this.skill * 0.3) * (this.cool < 0.1 && this.t - (this.unblockAt ?? -9) < 0.6 ? 0.6 : 1);
        if (this.counter) { this.counter = false; this.heavyNext = false; this.windup = 0.22; } // shrugging off a flurry: a quick counter
        a.play('Sword_Block', 0.15, { once: true, speed: 0.8, restart: true }); // weight back, weapon up: readable
        this.sys.tell(f, this.windup);
      }
    }
  }

  /** The trainer: approaches to sparring distance, telegraphs slowly, counts clean touches and coaches. */
  sparUpdate(dt, player, per) {
    const f = this.f, a = this.a, sp = this.sys.spar;
    if (!sp?.on) { if (a.path?.length) return; a.face(player.pos.x, player.pos.z); return; }
    this.aggression = 0.55; this.skill = 0.75; // a teacher: blocks blind swings and answers them, so timing beats mashing
    this.state = 'engage'; this.alert = 1.2;
    this.engage(dt, player, per);
    this.state = 'spar';
  }
}

// ═══════════════════════════════════════════════════════════════════════════════════════════════════════════
export class CombatSystem {
  constructor(game, { models } = {}) {
    this.game = game; this.world = game.world; this.audio = game.audio; this.scene = game.scene;
    this.fighters = []; this.ais = []; this.projectiles = []; this.targets = []; this.statics = []; this.pickups = []; this.cover = []; this.mats = [];
    this.models = models || {};
    this.stats = { staticHits: 0, hits: {}, targetHits: 0, last: null }; // for tests and the training scores
  }

  add(actor, opts) { const f = new Fighter(this, actor, opts); this.fighters.push(f); return f; }
  addAI(fighter, opts) { const ai = new TributeAI(this, fighter, opts); this.ais.push(ai); return ai; }
  remove(f) { this.fighters = this.fighters.filter(x => x !== f); this.ais = this.ais.filter(x => x.f !== f); if (f.prop) f.prop.parent?.remove(f.prop); }

  /** Put the weapon in the right hand (or the bow in the left). */
  attachProp(f, w, hand = w.hand || 'r') {
    if (f.prop) { f.prop.parent?.remove(f.prop); f.prop = null; }
    f.propHand = hand;
    if (!w.prop || !this.models[w.prop]) return;
    if (w.ammo && f.ammo && f.ammo[w.ammo] <= 0 && !w.light) return; // nothing left to hold
    const bone = f.actor.bones['hand_' + hand]; if (!bone) return;
    const m = this.models[w.prop].clone(); m.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
    const fit = PROP_FIT[w.prop], ws = bone.getWorldScale(new THREE.Vector3()).x || 1;
    m.position.set(...fit.pos).divideScalar(ws); m.quaternion.copy(fit.quat); m.scale.setScalar(1 / ws);
    if (hand === 'l' && w.prop !== 'bow') m.position.x *= -1;
    m.userData.qaIgnore = true; // in someone's hand: part of them, not scenery
    bone.add(m); f.prop = m;
  }

  say(f, text) { if (f.player) this.game.hud?.toast(text); }
  /** A sound from somewhere in the room: full for you, fading with distance for everyone else's. */
  sfxAt(name, vol, pos) { const me = this.player?.f; const d = me && pos ? me.pos.distanceTo(pos) : 0; const k = Math.max(0, 1 - d / 26); if (k > 0.04) this.audio?.sfx(name, vol * k); }
  tell(f, dur) { this.game.hud?.tell(f, dur); }

  separate(f) {
    for (const o of this.fighters) {
      if (o === f || o.dead) continue;
      const dx = f.pos.x - o.pos.x, dz = f.pos.z - o.pos.z, d = Math.hypot(dx, dz), r = f.radius + o.radius;
      if (d < r && d > 1e-4 && Math.abs(f.pos.y - o.pos.y) < 1.2) {
        // you shoulder past other tributes (they give way); only someone fighting you pushes back
        if (f.player && o.team === 'tribute' && !o.dead) { o.pos.x -= dx / d * (r - d); o.pos.z -= dz / d * (r - d); }
        else { f.pos.x += dx / d * (r - d); f.pos.z += dz / d * (r - d); }
      }
    }
  }

  lineOfSight(a, b) {
    // eye to chest, blocked by anything taller than 1.3 m
    const L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(L / 0.4));
    for (let i = 1; i < n; i++) {
      const t = i / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = a.y + 1.4 + (b.y - a.y) * t;
      for (const s of this.world.near(x, z)) {
        if (s.disabled || s.y1 < y || s.y0 > y) continue;
        const [lx, lz] = this.world.local(s, x, z); if (Math.abs(lx) < s.hw && Math.abs(lz) < s.hd) return false;
      }
    }
    return true;
  }
  inCover(p) { return this.cover.some(c => p.x > c.x0 && p.x < c.x1 && p.z > c.z0 && p.z < c.z1); }
  onMat(p) { return this.mats.some(c => p.x > c.x0 && p.x < c.x1 && p.z > c.z0 && p.z < c.z1); }

  /** A static thing you can hit (dummies): {pos, radius, height, onHit(dir, dmg)} */
  addStatic(s) { this.statics.push(s); return s; }
  /** A round target face: {center, normal, radius, rings:[r...], onHit(score, point)} */
  addTarget(t) { this.targets.push(t); return t; }

  // ── ranged ──
  throw(f, kind, point) {
    const w = f.w; if (f.busy) return;
    if (!f.spend(10)) { this.say(f, 'Too tired'); return; }
    f.pendingThrow = true;
    f.ammo[w.ammo]--; if (f.player) this.game.hud?.weapon(f);
    f.state = 'attack'; f.def = { clip: 'OverhandThrow', speed: 1.25, hit: [2, 2], reach: 0, arc: 0, dmg: 0, stam: 0 }; f.t = 0; f.hitSet = new Set();
    f.actor.setYaw(Math.atan2(point.x - f.pos.x, point.z - f.pos.z));
    f.actor.play('OverhandThrow', 0.06, { once: true, speed: 1.25, restart: true });
    // the projectile leaves the hand at the top of the throw
    const go = () => {
      f.pendingThrow = false;
      const from = f.actor.handPosition('r', new THREE.Vector3());
      this.launch(f, kind, from, point, 1);
      if (f.ammo[w.ammo] <= 0) { f.equip('fists'); if (f.player) this.game.hud?.weapon(f); if (!this.assisted) this.say(f, `That was your last ${kind}: go and pick it up (E)`); }
      this.sfxAt('whiff', 1, f.pos);
    };
    this.after(0.42 / 1.25 * 1.33, go);
    f.noise = Math.max(f.noise, 6);
  }
  shoot(f, draw, held, point) {
    if (f.ammo.arrows <= 0) return;
    f.ammo.arrows--; if (f.player) this.game.hud?.weapon(f);
    // hold a full draw too long and your arm starts to shake
    const shake = Math.max(0, held - 2.6) * 0.012 + (1 - draw) * 0.01;
    const from = f.actor.handPosition('l', new THREE.Vector3()).add(new THREE.Vector3(0, 0.05, 0));
    const dir = point.clone().sub(from).normalize();
    dir.x += (Math.random() - 0.5) * shake * 2; dir.y += (Math.random() - 0.5) * shake * 2; dir.z += (Math.random() - 0.5) * shake * 2;
    this.launch(f, 'arrow', from, from.clone().addScaledVector(dir.normalize(), from.distanceTo(point)), 0.45 + 0.55 * draw);
    this.sfxAt('twang', 1, f.pos);
    f.noise = Math.max(f.noise, 4);
  }
  launch(f, kind, from, point, power) {
    const def = PROJ[kind], v = point.clone().sub(from).normalize().multiplyScalar(def.speed * power);
    const mesh = this.models[def.model]?.clone() ?? new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.3), new THREE.MeshStandardMaterial());
    mesh.position.copy(from); this.scene.add(mesh);
    this.projectiles.push({ kind, def, owner: f, pos: from.clone(), vel: v, mesh, life: 0, remaining: def.range * power, power, spin: 0 });
  }
  after(s, fn) { let t = 0; const g = dt => { t += dt; if (t >= s) { this.game.tickers.delete(g); fn(); } }; this.game.tickers.add(g); }

  /** First thing along a ray: a fighter, a target, a static, or a wall/floor. Returns the point. */
  rayFirst(o, d, max, ignore) {
    let best = max, pt = null;
    for (const f of this.fighters) {
      if (f === ignore || f.dead) continue;
      const t = rayCylinder(o, d, f.pos, f.radius + 0.05, f.pos.y, f.pos.y + f.height); if (t !== null && t < best) best = t;
    }
    for (const s of this.statics) { const t = rayCylinder(o, d, s.pos, s.radius, s.pos.y, s.pos.y + s.height); if (t !== null && t < best) best = t; }
    for (const tg of this.targets) { const t = rayDisc(o, d, tg.center, tg.normal, tg.radius); if (t !== null && t < best) best = t; }
    for (let t = 0.5; t < best; t += 0.25) { // walls and floors
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (y < this.world.heightAt(x, z, y) || this.solidAt(x, y, z)) { best = t; break; }
    }
    pt = o.clone().addScaledVector(d, best);
    return pt;
  }
  solidAt(x, y, z) {
    for (const s of this.world.near(x, z)) {
      if (s.disabled || y < s.y0 || y > s.y1) continue;
      const [lx, lz] = this.world.local(s, x, z); if (Math.abs(lx) < s.hw && Math.abs(lz) < s.hd) return s;
    }
    return null;
  }

  update(dt) {
    this.time = (this.time || 0) + dt;
    const player = this.player?.f;
    for (const f of this.fighters) f.update(dt);
    for (const ai of this.ais) ai.update(dt, player);
    // melee: anyone mid-swing hits whoever is inside their reach and arc, with nothing solid between
    for (const f of this.fighters) {
      if (f.state !== 'attack' || !f.active || !f.def.reach) continue;
      const fw = f.forward(new THREE.Vector3());
      const tryHit = (o, isStatic) => {
        if (f.hitSet.has(o)) return;
        const dx = o.pos.x - f.pos.x, dz = o.pos.z - f.pos.z, d = Math.hypot(dx, dz);
        if (d > f.def.reach + (o.radius || 0.3) || Math.abs(o.pos.y - f.pos.y) > 1.0) return;
        const dot = (dx * fw.x + dz * fw.z) / (d || 1); if (Math.acos(clamp(dot, -1, 1)) > f.def.arc) return;
        // nothing solid in between (stop short of the target's own body: a dummy is a solid too)
        const stop = Math.max(0, d - (o.radius || 0.3) - 0.3);
        if (stop > 0.05 && !this.world.clear(f.pos.x, f.pos.z, f.pos.x + dx / d * stop, f.pos.z + dz / d * stop, 0.05, f.pos.y)) return;
        f.hitSet.add(o);
        const dir = _w.set(dx, 0, dz).normalize().clone();
        if (isStatic) { o.onHit?.(dir, f.def.dmg); if (f.player) { this.stats.staticHits++; this.audio?.sfx('hit', 0.6); this.game.hud?.hitmark(); } else this.sfxAt('hit', 0.5, f.pos); return; }
        this.resolveHit(f, o, f.def, dir);
      };
      // tributes only ever swing at the player (or, sparring, the trainer at you); you can hit anyone
      for (const o of this.fighters) if (o !== f && !o.dead && (f.player ? o.team !== f.team : o.player && !f.drill)) tryHit(o, false);
      if (f.player || f.drill) for (const s of this.statics) tryHit(s, true);
    }
    this.updateProjectiles(dt);
    this.updatePickups();
    if (this.spar?.on) { this.spar.pause = Math.max(0, (this.spar.pause || 0) - dt); this.sparCheck(); }
  }

  resolveHit(f, o, def, dir) {
    // sparring: touches are counted, nobody is hurt
    if (this.spar?.on && (f === this.spar.trainer || o === this.spar.trainer)) {
      if (this.spar.pause > 0) return; // after a touch both reset, like fencing: nothing counts until you're apart again
      const res = o.state === 'roll' && o.iframes ? 'dodged' : (o.blocking && o.forward(new THREE.Vector3()).dot(dir.clone().negate()) > 0.35) ? (o.blockT < 0.22 ? 'parried' : 'blocked') : 'hit';
      this.feedback(f, o, res, def, dir, true);
      if (res === 'hit') {
        this.spar.score[f === this.spar.trainer ? 'trainer' : 'you']++; this.game.hud?.spar(this.spar);
        this.spar.pause = 1.5; f.push = dir.clone().negate().multiplyScalar(0.6); o.push = dir.clone().multiplyScalar(0.9);
        if (this.spar.trainer.ai) this.spar.trainer.ai.cool = Math.max(this.spar.trainer.ai.cool, 1.6);
        const now = this.time; o.recentHits = (o.recentHits || []).filter(t => now - t < 1.6); o.recentHits.push(now); o.lastHurt = now;
        if (o.recentHits.length < 3) o.stagger('Hit_Chest', 1, 0.4); else { o.recentHits = []; if (o.ai) { o.ai.cool = 0; o.ai.counter = true; } }
      }
      if (res === 'parried') { f.stagger('Hit_Head', 1, 0.7); }
      this.spar.coach?.(res, f === this.spar.trainer);
      return;
    }
    if (f.player && o.team === 'tribute') this.onFoul?.(o); // hitting another tribute in training: someone will say something
    const res = o.receive(f, def, dir);
    this.feedback(f, o, res, def, dir, false);
    if (res === 'parried') f.stagger('Hit_Head', 1.0, 0.8);
  }
  feedback(f, o, res, def, dir, spar) {
    const hud = this.game.hud;
    this.stats.hits[res] = (this.stats.hits[res] || 0) + 1; this.stats.last = `${f.name} → ${o.name}: ${res}`;
    if (res === 'hit' || res === 'killed') { this.audio?.sfx('hit', def.knock ? 1.2 : 0.9); if (o.player) hud?.hurt(); else hud?.hitmark(); this.shake = Math.max(this.shake || 0, (def.knock ? 0.35 : 0.18) * (o.player ? 1 : 0.5)); }
    if (res === 'blocked') { this.audio?.sfx('block'); if (o.player) hud?.toast('Blocked'); }
    if (res === 'parried') { this.audio?.sfx('parry'); hud?.toast(o.player ? 'Parried!' : 'Parried'); }
    if (res === 'broken') { this.audio?.sfx('block', 1.3); hud?.toast(o.player ? 'Guard broken!' : 'Guard broken'); }
    if (res === 'dodged') { this.audio?.sfx('whiff'); if (o.player) hud?.toast('Dodged'); }
    if (res === 'killed') this.audio?.sfx('cannon');
  }

  updateProjectiles(dt) {
    const steps = 3, h = dt / steps;
    for (const pr of this.projectiles) {
      if (pr.stuck) continue;
      for (let s = 0; s < steps && !pr.stuck; s++) {
        pr.life += h;
        const a = pr.pos.clone();
        pr.vel.y -= 9.8 * h * (pr.kind === 'arrow' ? 0.6 : 0.85);
        // Keep the object recoverable at the end of its playable range.
        const travel = Math.hypot(pr.vel.x, pr.vel.z) * h;
        const fraction = travel ? Math.min(1, pr.remaining / travel) : 1;
        pr.pos.x += pr.vel.x * h * fraction; pr.pos.z += pr.vel.z * h * fraction;
        pr.pos.y += pr.vel.y * h;
        pr.remaining = Math.max(0, pr.remaining - travel);
        if (!pr.remaining) pr.vel.x = pr.vel.z = 0;
        const b = pr.pos;
        // fighters
        for (const f of this.fighters) {
          if (f === pr.owner || f.dead) continue;
          const t = segCylinder(a, b, f.pos, f.radius + 0.04, f.pos.y + 0.1, f.pos.y + f.height);
          if (t === null) continue;
          const at = a.clone().lerp(b, t), head = at.y > f.pos.y + 1.5;
          const dmg = Math.round(pr.def.dmg * pr.power * (head ? 1.6 : 1));
          const dir = pr.vel.clone().setY(0).normalize();
          if (pr.owner?.player && f.team === 'tribute') this.onFoul?.(f);
          const res = f.receive(pr.owner, { dmg, knock: pr.kind === 'spear' }, dir);
          this.feedback(pr.owner, f, res, { dmg }, dir, false);
          if (pr.owner?.player && res !== 'blocked' && res !== 'dodged') this.game.hud?.toast(head ? 'Head shot' : 'Hit');
          if (res === 'blocked' || res === 'dodged') { pr.vel.multiplyScalar(-0.15); continue; }
          pr.stuck = true; pr.mesh.visible = false; this.drop(pr, at.setY(f.pos.y + 0.05)); break;
        }
        if (pr.stuck) break;
        for (const st of this.statics) {
          const t = segCylinder(a, b, st.pos, st.radius, st.pos.y, st.pos.y + st.height); if (t === null) continue;
          const at = a.clone().lerp(b, t); st.onHit?.(pr.vel.clone().setY(0).normalize(), pr.def.dmg);
          this.stick(pr, at, 'thunk'); break;
        }
        if (pr.stuck) break;
        for (const tg of this.targets) {
          const t = segDisc(a, b, tg.center, tg.normal, tg.radius); if (t === null) continue;
          const at = a.clone().lerp(b, t), r = at.distanceTo(tg.center);
          const ring = tg.rings.findIndex(rr => r <= rr), score = ring < 0 ? 1 : tg.rings.length - ring + 1;
          tg.onHit?.(score, at, pr); this.stats.targetHits++; this.stats.lastScore = score;
          this.stick(pr, at.addScaledVector(pr.vel.clone().normalize(), 0.08), 'thunk'); break;
        }
        if (pr.stuck) break;
        // walls, floors
        const ground = this.world.heightAt(b.x, b.z, b.y);
        if (b.y <= ground) { this.stick(pr, b.clone().setY(ground + 0.02), 'land'); break; }
        if (this.solidAt(b.x, b.y, b.z)) { this.stick(pr, a.clone().lerp(b, 0.6), 'thunk'); break; }
      }
      if (!pr.stuck) {
        pr.mesh.position.copy(pr.pos);
        pr.mesh.lookAt(pr.pos.clone().sub(pr.vel));
        if (pr.def.spin) { pr.spin += dt * pr.def.spin; pr.mesh.rotateX(pr.spin); }
        if (pr.life > 8) { pr.stuck = true; this.drop(pr, pr.pos); }
      }
    }
  }
  stick(pr, at, sound) {
    pr.stuck = true; pr.mesh.position.copy(at); pr.mesh.lookAt(at.clone().sub(pr.vel)); this.sfxAt(sound, 0.7, at);
    this.pickups.push({ pos: at.clone(), kind: pr.def.pick, mesh: pr.mesh });
  }
  drop(pr, at) {
    const g = this.world.heightAt(at.x, at.z, at.y + 0.2);
    pr.mesh.visible = true; pr.mesh.position.set(at.x, g + 0.03, at.z); pr.mesh.rotation.set(0, Math.random() * 6, Math.PI / 2 * 0.98);
    if (pr.kind !== 'knife') pr.mesh.rotation.set(Math.PI / 2, 0, Math.random() * 6);
    this.pickups.push({ pos: pr.mesh.position.clone(), kind: pr.def.pick, mesh: pr.mesh });
  }
  updatePickups() {
    const pl = this.player?.f; if (!pl) return;
    let near = null, nd = 1.4;
    for (const k of this.pickups) { const d = Math.hypot(k.pos.x - pl.pos.x, k.pos.z - pl.pos.z); if (d < nd && Math.abs(k.pos.y - pl.pos.y - 0.8) < 1.6) { nd = d; near = k; } }
    this.nearPickup = near;
  }
  takePickup() {
    const k = this.nearPickup, pl = this.player.f; if (!k) return false;
    this.scene.remove(k.mesh); this.pickups = this.pickups.filter(x => x !== k);
    this.projectiles = this.projectiles.filter(x => x.mesh !== k.mesh);
    pl.ammo[k.kind]++; const w = { knives: 'throwing', spears: 'spear', arrows: 'bow' }[k.kind]; pl.owned.add(w);
    if (pl.weapon === w && pl.prop) pl.prop.visible = true;
    this.game.hud?.weapon(pl); this.game.hud?.toast(`Picked up: ${{ knives: 'a knife', spears: 'a spear', arrows: 'an arrow' }[k.kind]}`);
    return true;
  }

  sparCheck() {
    const s = this.spar;
    if (s.score.you >= 3 || s.score.trainer >= 3) {
      s.on = false; s.trainer.ai.state = 'spar'; s.trainer.actor.play('idle', 0.3);
      s.done?.(s.score.you >= 3);
    }
  }
}

/**
 * How each weapon sits in the hand bone. The rig's hand: fingers along +y, the fist's grip axis along z (little
 * finger at -z, index at +z), thumb toward -x on the right hand (+x on the left). Weapon models point along -z.
 *   knife, spear: pointing out of the thumb side of the fist (forward when the arm hangs), blade's width along the fingers.
 *   bow: the grip runs up through the fist (bow limbs along the grip axis), its back toward where the hand points.
 */
const Q = (...steps) => steps.reduce((q, [ax, ang]) => q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...ax), ang)), new THREE.Quaternion());
export const PROP_FIT = {
  knife: { pos: [-0.012, 0.075, -0.005], quat: Q([[0, 1, 0], Math.PI], [[0, 0, 1], Math.PI / 2]) },
  spear: { pos: [-0.012, 0.075, -0.005], quat: Q([[0, 1, 0], Math.PI], [[0, 0, 1], Math.PI / 2]) },
  bow: { pos: [0.012, -0.045, -0.005], quat: Q([[1, 0, 0], Math.PI / 2]) },
};

// ── geometry ──
function rayCylinder(o, d, c, r, y0, y1) {
  const ox = o.x - c.x, oz = o.z - c.z, a = d.x * d.x + d.z * d.z; if (a < 1e-8) return null;
  const b = 2 * (ox * d.x + oz * d.z), cc = ox * ox + oz * oz - r * r, disc = b * b - 4 * a * cc; if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / (2 * a); if (t < 0) return null;
  const y = o.y + d.y * t; return y >= y0 && y <= y1 ? t : null;
}
function rayDisc(o, d, c, n, r) {
  const den = d.dot(n); if (Math.abs(den) < 1e-6) return null;
  const t = _v.copy(c).sub(o).dot(n) / den; if (t < 0) return null;
  return o.clone().addScaledVector(d, t).distanceTo(c) <= r ? t : null;
}
function segCylinder(a, b, c, r, y0, y1) {
  const d = b.clone().sub(a), L = d.length(); if (L < 1e-6) return null; d.divideScalar(L);
  const t = rayCylinder(a, d, c, r, y0, y1); if (t === null || t > L) {
    // already inside at the start of the step
    if (Math.hypot(a.x - c.x, a.z - c.z) < r && a.y >= y0 && a.y <= y1) return 0;
    return null;
  }
  return t / L;
}
function segDisc(a, b, c, n, r) {
  const da = _u.copy(a).sub(c).dot(n), db = b.clone().sub(c).dot(n);
  if (da * db > 0) return null;
  const t = da / (da - db), p = a.clone().lerp(b, t);
  return p.distanceTo(c) <= r ? t : null;
}
