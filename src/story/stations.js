import * as THREE from 'three';
import { campfire } from '../engine/fire.js';

/**
 * The training stations as short, playable tests. Each returns { score } (0–10) and keeps your best in S.training.
 *
 *   knives   five throwing knives at a board from the line           score: rings hit
 *   spears   three spears at the 12 m butt                           score: rings hit
 *   bow      six arrows at the 20 m butt                             score: rings hit
 *   climb    the training tree, ground to lookout, against the clock score: time
 *   course   the agility lane: vault, slide, step, jump the gap      score: time
 *   snares   set a spring snare, step by step, at the demo rig       score: steps right
 *   plants   the counter quiz: four trays, four questions            score: answers right
 *   fire     a bow drill: saw it in rhythm (A, D, A, D) until it takes score: time
 *   camo     lie up in the long grass while the trainer walks past   score: unseen or not
 *   spar     Atala in the ring, first to three clean touches         score: touches
 *
 * The station matching the skill you told your mentor about (knife, climbing, snares) asks first whether to show it
 * or hold it back for the private session. In the private session itself (ctx.session) nobody coaches and nothing is
 * held back: the Gamemakers are watching.
 */
export const SKILL_STATION = { knife: 'knives', climb: 'climb', snares: 'snares' };
export const STATION_NAMES = { knives: 'Throwing knives', spears: 'Spears', bow: 'Archery', climb: 'Climbing', course: 'Agility', snares: 'Snares', plants: 'Edible plants', fire: 'Fire', camo: 'Camouflage', spar: 'Sparring' };
const RING = { 6: 'Bullseye', 5: 'Inner gold', 4: 'Red', 3: 'Blue', 2: 'Black', 1: 'Edge' };

// unattended test runs (?qa) don't wait out the full clock on a challenge nobody is playing
const QUICK = typeof location !== 'undefined' && /[?&]qa\b/.test(location.search) ? 0.12 : 1;

export function createStations(ctx) {
  const { game, gym, hud, ui, d, S } = ctx;
  const sys = gym.sys, O = gym.O, input = game.input, player = game.player;
  S.training ??= {};
  let active = null;
  const me = () => ctx.me, ctl = () => ctx.ctl;
  const sayT = { t: 0 };
  const coach = (who, text, dur = 3.6) => { if (ctx.session) return; ui.subtitle(who, text); clearTimeout(sayT.t); sayT.t = setTimeout(() => ui.subtitle(null), dur * 1000); };
  /** run fn every frame until it returns a value */
  const every = fn => new Promise(res => { const g = dt => { const r = fn(dt); if (r !== undefined) { game.tickers.delete(g); res(r); } }; game.tickers.add(g); });
  const wait = s => new Promise(r => sys.after(s, r));
  const trainerSays = (who, text, opts) => ctx.session ? Promise.resolve() : d.say(who, text, opts);
  const lockedScene = async fn => { player.setMode('locked'); d.begin({ letterbox: false }); try { return await fn(); } finally { d.end(); player.setMode('action'); } };
  const local = p => ({ x: p.x - O.x, z: p.z - O.z });
  const clock = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
  const record = (key, score) => { S.training[key] = Math.max(S.training[key] ?? 0, score); return { score }; };
  const tidy = () => { // what you threw goes back on the rack: the assistants collect it
    for (const p of sys.projectiles.filter(p => p.owner === me())) { sys.scene.remove(p.mesh); sys.pickups = sys.pickups.filter(k => k.mesh !== p.mesh); }
    sys.projectiles = sys.projectiles.filter(p => p.owner !== me());
    const f = me(); f.ammo.knives = 0; f.ammo.spears = 0; f.ammo.arrows = 0; f.owned = new Set(['fists', ...(f.owned.has('knife') ? ['knife'] : [])]); f.equip('fists'); hud.weapon(f);
  };

  // ── show it, or hold it back ──
  async function showOrHold(key) {
    if (ctx.session || SKILL_STATION[S.skill] !== key || S.flags.decided?.[key]) return S.flags.decided?.[key] ?? 'show';
    const c = await lockedScene(async () => {
      await d.shot({ ...d.on(me().actor, { dist: 2.2, side: 0.6, height: 0.15, fov: 40 }), duration: 0 });
      return d.choose(`This is what you’re good at. ${ctx.mentorName || 'Your mentor'} said to keep it for the Gamemakers.`, [
        { label: 'Hold back', detail: 'Do it badly on purpose. Nobody in here needs to know.', v: 'hold' },
        { label: 'Show them', detail: 'Let the room see what you can do.', v: 'show' },
      ]);
    });
    (S.flags.decided ??= {})[key] = c.v;
    if (c.v === 'show') S.flags.showedSkill = true; else S.flags.heldBack = true;
    return c.v;
  }
  async function heldBack(key) {
    const lines = {
      knives: 'You throw like someone who’s only ever cut bread: one knife in the board, four in the floor. Behind you, somebody laughs.',
      climb: 'You make a slow, clumsy job of the first branch, and come down again as if it scared you.',
      snares: 'You tie the noose wrong twice, and let the trainer show you the knot you’ve tied a thousand times.',
    };
    await lockedScene(async () => { await d.shot({ ...d.on(me().actor, { dist: 3.0, side: -0.5, height: 0.4, fov: 44 }), duration: 0 }); await d.say('', lines[key], { duration: 5 }); });
    return record(key, 3);
  }

  // ── throwing: knives, spears, arrows ──
  async function range(key, { weapon, give, target, line, n, max, timeout, clear, who, intro }) {
    ctx.clear?.(clear);
    const f = me(); tidy(); f.give(weapon, give); f.equip(weapon); hud.weapon(f);
    coach(who, intro, 5);
    let total = 0, hits = 0, thrown = 0, foul = false, t = 0, last = f.ammo[{ throwing: 'knives', spear: 'spears', bow: 'arrows' }[weapon]];
    const ammoKey = { throwing: 'knives', spear: 'spears', bow: 'arrows' }[weapon];
    const eligible = ctx.session ? Object.keys(gym.targets).filter(k => k.startsWith(weapon === 'throwing' ? 'board' : 'butt')) : [target];
    gym.onTarget = (k, score, at, pr) => {
      if (pr.owner !== f || !eligible.includes(k)) return;
      total += score; hits++;
      hud.toast(score === gym.targets[k].rings.length + 1 ? 'Bullseye' : RING[score]);
    };
    if (ctx.session) hud.toast('Take your place at the floor marker. Either target counts.');
    const res = await every(dt => {
      t += dt;
      const now = f.ammo[ammoKey];
      if (now < last) { thrown += last - now; if (local(f.pos).z < line - 0.4) foul = true; }
      last = now;
      const flying = sys.projectiles.some(p => p.owner === f && !p.stuck);
      if (thrown >= n || (t * 10 | 0) !== ((t - dt) * 10 | 0)) hud.challenge({ title: STATION_NAMES[key], big: `${total} pts`, sub: `${thrown} of ${n} thrown · ${hits} on target${foul ? ' · <b>over the line</b>' : ''}` });
      if (thrown >= n && !f.pendingThrow && !flying) return 'done';
      if (t > timeout * QUICK) return 'time';
    });
    gym.onTarget = null; hud.challenge(null);
    const score = foul ? Math.min(4, Math.round(total / max * 10)) : Math.round(total / max * 10);
    await wait(0.6);
    tidy(); ctx.restore?.(clear);
    if (foul) coach(who, 'Behind the line. In the arena nobody will let you walk up to them.');
    else coach(who, score >= 8 ? 'Good hands. Again tomorrow, and it’ll be better.' : score >= 5 ? 'Not bad. Breathe out as you let go.' : 'You’re thinking about it too much. Look at the mark, not the blade.');
    return record(key, Math.max(res === 'time' && !thrown ? 0 : 1, score));
  }
  const knives = () => range('knives', { weapon: 'throwing', give: 5, target: 'board1', line: 6.0, n: 5, max: 25, timeout: 45, clear: ['Opaline'], who: 'Brisa', intro: 'Five knives, the right-hand board, from the white line. Hold right mouse to aim, click to throw.' });
  const spears = () => range('spears', { weapon: 'spear', give: 3, target: 'butt12', line: 6.0, n: 3, max: 18, timeout: 40, clear: ['Corin', 'Nerissa'], who: 'Brisa', intro: 'Three spears at the near butt. They’re heavier than they look: aim high and let it drop.' });
  const bow = () => range('bow', { weapon: 'bow', give: 6, target: 'butt20', line: 9.0, n: 6, max: 36, timeout: 75, clear: ['Thane'], who: 'Brisa', intro: 'Six arrows, the far butt, twenty metres, from the archery line. Hold to draw, let go to loose. Don’t hold it too long.' });

  // ── climbing: the tree, ground to lookout ──
  async function climb() {
    const f = me(); tidy();
    coach('Brisa', 'Ground to the lookout. Space takes you up onto the next branch. The clock starts on the first one.', 5);
    let t = 0, idle = 0, started = false;
    const res = await every(dt => {
      const p = f.pos;
      if (!started && p.y > 0.9) started = true; // on the first branch (a jump on the mat isn't a climb)
      if (started) t += dt; else idle += dt;
      hud.challenge({ title: 'Climbing', big: started ? clock(t) : 'Ready', sub: started ? `${Math.max(0, p.y).toFixed(1)} m of 7` : 'Climb the tree to the lookout' });
      if (p.y > 6.9) return 'top';
      if (started && p.y < 0.2) return 'fell';
      if (t > 60 * QUICK || idle > 45 * QUICK) return 'time';
    });
    hud.challenge(null);
    const score = res === 'top' ? Math.max(3, Math.min(10, Math.round(10 - (t - 11) / 2.5))) : 2;
    if (res === 'top') hud.toast(`The lookout in ${t.toFixed(1)} s`);
    coach('Brisa', res === 'top' ? (score >= 8 ? 'Quick. You’ve done that before.' : 'You got there. Faster tomorrow.') : 'Back on the mat. Try again when you’ve caught your breath.');
    ctx.onClimbed?.(res, t);
    return record('climb', score);
  }

  // ── the agility lane ──
  async function course() {
    const f = me(); tidy();
    coach('Brisa', 'Over the wall, under the bar, up and across the gap, down the far side. Stay in the lane. Go when you’re ready.', 5);
    let t = 0, idle = 0, started = false;
    const res = await every(dt => {
      const p = local(f.pos);
      if (!started && p.z < 12.4 && Math.abs(p.x - 14) < 2) started = true;
      if (started) t += dt; else idle += dt;
      if (started && (Math.abs(p.x - 14) > 2.4)) return 'out';
      hud.challenge({ title: 'Agility', big: started ? clock(t) : 'Ready', sub: started ? 'to the far end of the lane' : 'start behind the wall' });
      if (started && p.z < -0.3 && ctl().grounded) return 'done';
      if (t > 50 * QUICK || idle > 45 * QUICK) return 'time';
    });
    hud.challenge(null);
    const score = res === 'done' ? Math.max(3, Math.min(10, Math.round(10 - (t - 9) / 1.5))) : 2;
    if (res === 'done') hud.toast(`Through the lane in ${t.toFixed(1)} s`);
    coach('Brisa', res === 'out' ? 'Out of the lane. In there, the lane is the only way round.' : res === 'done' ? (score >= 8 ? 'Clean. Nobody else has gone under ten today.' : 'Good. Sprint the flat bits.') : 'Take your time. Then take less of it.');
    return record('course', score);
  }

  // ── snares: set the demo rig, step by step ──
  async function snares() {
    ctx.clear?.(['Tessa', 'Sable', 'Wenna']);
    const rig = gym.V(8.2, -8.6, 0.3);
    const r = await lockedScene(async () => {
      await d.shot({ from: [rig.x + 0.9, 1.05, rig.z + 1.3], look: [rig.x - 0.1, 0.35, rig.z], duration: 0, fov: 42 });
      await trainerSays('Holm', '“A spring snare. Catches a rabbit by the neck and lifts it off the ground, so nothing else eats it first. Set it with me.”', { duration: 5 });
      if (SKILL_STATION[S.skill] === 'snares' && (ctx.session || S.flags.decided?.snares === 'show')) {
        if (ctx.session) { await d.say('', 'Sapling, noose, trigger, run. You set it without thinking, the way you’ve done it every morning for years, and step back. Up on the balcony, somebody leans forward.', { duration: 6 }); return 4; }
        await d.say('', 'You don’t need telling. Sapling, noose, trigger, run: it’s set before he’s finished the sentence. He looks at you differently after that.', { duration: 6 });
        return 4;
      }
      const steps = [
        ['What do you tie the cord to?', [['The green sapling, bent down', 1], ['The dead branch lying there', 0], ['A heavy stone', 0]]],
        ['How big a noose?', [['A fist across, a hand off the ground', 1], ['As wide as your arm', 0], ['Flat on the ground, like a ring', 0]]],
        ['What holds the sapling down?', [['A notched peg the noose pulls free', 1], ['The cord, tied tight to a stake', 0], ['Nothing: the weight of the noose', 0]]],
        ['Where do you set it?', [['Across a run, where the grass is flattened', 1], ['In the open, where you can watch it', 0], ['By the water, where everything drinks', 0]]],
      ];
      let right = 0;
      for (const [q, opts] of steps) {
        const c = await d.choose(q, opts.map(([label, ok]) => ({ label, ok })).sort(() => Math.random() - 0.5));
        right += c.ok;
        if (ctx.session) await d.say('', c.ok ? 'It holds.' : 'It slips. You start that part again.', { duration: 1.8 });
        else await d.say('Holm', c.ok ? ['“Yes.”', '“That’s it.”', '“Good.”'][right % 3] : ['“No. Think about what it has to do.”', '“That won’t hold. Try again tomorrow.”'][right % 2], { duration: 2.2 });
      }
      return right;
    });
    ctx.restore?.(['Tessa', 'Sable', 'Wenna']);
    return record('snares', Math.round(r * 2.5));
  }

  // ── edible plants: the counter quiz ──
  async function plants() {
    const c0 = gym.stations.plants.face;
    const r = await lockedScene(async () => {
      await d.shot({ from: [c0.x + 0.25, 1.9, c0.z + 1.75], look: [c0.x, 1.3, c0.z - 0.35], duration: 0, fov: 50 }); // the trays and the screen above them
      const trays = [['1 · the dark berries', 'berries'], ['2 · the washed roots', 'roots'], ['3 · the pale mushrooms', 'mushrooms'], ['4 · the strips of bark', 'bark']];
      const qs = [
        ['ONE OF THESE KILLS', 'before you finish chewing', 'Which one would kill you before you’d finished chewing?', 'berries'],
        ['ONE IS WORTH DIGGING FOR', 'starchy · grows by water', 'Which is worth digging for, and grows by water?', 'roots'],
        ['ONE LOOKS SAFE', 'and isn’t', 'Which looks safe, and isn’t?', 'mushrooms'],
        ['WINTER. NOTHING ELSE.', 'what keeps you alive?', 'Winter, nothing else to eat. Which keeps you alive?', 'bark'],
      ];
      let right = 0;
      for (const [k, [h1, h2, q, ans]] of qs.entries()) {
        gym.kioskScreen([h1], { sub: h2 });
        const c = await d.choose(`${k + 1} of 4 · ${q}`, trays.map(([label, v]) => ({ label, v })));
        const ok = c.v === ans; right += ok;
        gym.kioskScreen([ok ? 'CORRECT' : 'NO'], { sub: { berries: 'nightlock: one handful', roots: 'katniss root: roast it', mushrooms: 'a death cap: the ring gives it away', bark: 'pine: the soft inner bark' }[ans], bg: ok ? '#0f2a1e' : '#3a1014' });
        await d.say('', ok ? 'The screen flashes green.' : 'The screen flashes red, and shows you the one you should have picked.', { duration: 2.4 });
      }
      gym.kioskScreen(['WHAT GROWS', 'IN THE ARENA?'], { sub: 'touch to begin' });
      return right;
    });
    return record('plants', Math.round(r * 2.5));
  }

  // ── fire: a bow drill, sawn in rhythm ──
  let fire = null;
  async function makeFire() {
    const f = me(), a = f.actor, kitAt = gym.V(0.2, -7.55);
    ctx.clear?.(['Otto', 'Wynn', 'Rook']);
    player.setMode('locked');
    a.position.set(kitAt.x, 0, kitAt.z + 0.45); a.setYaw(Math.PI); a.play('kneel', 0.3);
    d.begin({ letterbox: false });
    d.shot({ from: [kitAt.x + 1.5, 1.3, kitAt.z + 1.4], look: [kitAt.x - 0.1, 0.35, kitAt.z - 0.4], duration: 0, fov: 46 });
    fire ??= campfire(game.scene, gym.fire.at.clone().setY(0.18));
    const holm = ctx.staff?.holm; // he comes and stands over you while you work
    if (holm && !ctx.session) holm.walkTo([[kitAt.x - 1.05, kitAt.z + 0.75]], { speed: 1.3 }).then(() => holm.face(a.position.x, a.position.z));
    fire.strength = 0; game.tickers.add(fireTick);
    coach('Holm', 'A bow drill. Saw it back and forth, steady (A, D, A, D), not fast. Too fast and you only make noise. Steady makes heat.', 6);
    let heat = 0, t = 0, lastKey = null, lastAt = 0, strokes = 0;
    const res = await every(dt => {
      t += dt; heat = Math.max(0, heat - dt * 0.06);
      for (const k of ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight']) {
        const down = input.down.has(k); const was = makeFire.prev?.[k]; (makeFire.prev ??= {})[k] = down;
        if (!down || was) continue;
        const side = k === 'KeyA' || k === 'ArrowLeft' ? 'a' : 'd';
        if (side === lastKey) { heat = Math.max(0, heat - 0.03); continue; } // the same way twice: the bow skids
        const gap = t - lastAt; lastKey = side; lastAt = t; strokes++;
        if (gap > 0.2 && gap < 0.55) heat += 0.045; else if (gap <= 0.2) heat = Math.max(0, heat - 0.02);
      }
      fire.strength = heat > 0.75 ? 0.08 + (heat - 0.75) * 0.6 : 0;
      hud.challenge({ title: 'Fire', big: heat >= 1 ? 'It’s caught' : clock(t), sub: 'A, D, A, D: steady, about three strokes a second', meter: heat, band: [0.75, 1] });
      if (heat >= 1) return 'lit';
      if (t > 35 * QUICK) return 'time';
    });
    hud.challenge(null);
    if (res === 'lit') { await d.say('', 'A thread of smoke, then a coal. You fold it into the tinder and breathe on it, and it catches.', { duration: 4.5 }); fire.strength = 1; }
    else {
      if (ctx.session) await d.say('', 'Smoke, and then nothing. The board’s too hot to hold and the coal won’t come.', { duration: 3.5 });
      else { const h = ctx.staff?.holm; if (h) { h.face(a.position.x, a.position.z); await d.shot({ ...d.on(h, { dist: 2.0, side: 0.4, height: 0.1, clear: true, fov: 40 }), duration: 0 }); } await d.say('Holm', '“Your arm will learn it before your head does. Come back tomorrow.”', { duration: 3.5 }); }
      fire.strength = 0;
    }
    d.end(); a.play('idle', 0.4); player.setMode('action');
    sys.after(20, () => { if (fire) fire.strength = 0.35; }); // the trainer banks it down for the next person
    ctx.restore?.(['Otto', 'Wynn', 'Rook']);
    return record('fire', res === 'lit' ? Math.max(4, Math.min(10, Math.round(10 - (t - 12) / 3))) : 2);
  }
  const fireTick = dt => fire?.update(dt);

  // ── camouflage: lie up in the grass while the trainer walks the edge of the bed ──
  async function camo() {
    const f = me(), seer = ctx.staff?.holm;
    coach('Holm', 'Get into the long grass and get down (C). Then I walk round the edge, and if I see you, I say so. Twenty seconds.', 5);
    // he walks the rim of the bed, a step outside it, looking in
    const rim = [[-14.5, 9.5], [-7.5, 9.5], [-7.5, 14.4], [-14.5, 14.4]].map(([x, z]) => [O.x + x, O.z + z]);
    let walking = false, k = 0, there = !seer;
    const walk = async () => { walking = true; while (walking && seer) { await seer.walkTo([rim[k++ % 4]], { speed: 0.9 }); } };
    seer?.walkTo([rim[3]], { speed: 1.7 }).then(() => { there = true; k = 0; });
    let t = 0, idle = 0, inT = 0, seen = false;
    const res = await every(dt => {
      const hidden = ctl().hidden;
      if (!hidden && inT === 0) idle += dt; else t += dt;
      if (hidden && there) { inT += dt; if (!walking) walk(); }
      // what he sees: a cone ahead of him, nine metres for someone standing, much less low down, far less in the grass
      if (seer && walking) {
        const dx = f.pos.x - seer.position.x, dz = f.pos.z - seer.position.z, dist = Math.hypot(dx, dz);
        const range = 9 * (ctl().crouched ? 0.55 : 1) * (hidden ? 0.16 : 1);
        const ang = Math.abs(((Math.atan2(dx, dz) - seer.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        if (dist < range && ang < 1.0 && sys.lineOfSight(seer.position, f.pos)) seen = true;
      }
      hud.challenge({ title: 'Camouflage', big: inT > 0 ? `${Math.max(0, 20 - inT).toFixed(0)} s` : hidden ? 'Wait for him' : 'Get down in the grass', sub: inT > 0 ? 'stay low and still: he’s looking' : hidden ? 'he’s on his way over' : 'crouch (C) inside the bed' });
      if (seen) return 'seen';
      if (inT > 20) return 'hidden';
      if (!hidden && inT > 0.5) return 'moved';
      if (idle > 45 * QUICK) return 'time';
    });
    walking = false; hud.challenge(null);
    if (seer) { seer.halt?.(); seer.face(f.pos.x, f.pos.z); }
    const score = res === 'hidden' ? 9 : res === 'seen' ? 4 : 2;
    coach('Holm', res === 'hidden' ? 'Nothing. I walked right past you.' : res === 'seen' ? 'There. I could see your shoulder. Lower, and further in.' : res === 'moved' ? 'You got up. In there, getting up is when they see you.' : 'Next time.');
    ctx.onCamo?.(res);
    return record('camo', score);
  }

  // ── sparring with Atala ──
  async function spar() {
    tidy();
    if (!sys.spar) return record('spar', 0);
    const won = await new Promise(res => { sys.spar.onDone = res; ctx.startSpar(); });
    const s = sys.spar.score;
    return record('spar', won ? 7 + (3 - s.trainer) : s.you * 2);
  }

  const RUN = { knives, spears, bow, climb, course, snares, plants, fire: makeFire, camo, spar };
  return {
    get active() { return active; },
    async run(key) {
      if (active) return null;
      active = key;
      try {
        if (await showOrHold(key) === 'hold') return await heldBack(key);
        return await RUN[key]();
      } finally { active = null; ctx.onDone?.(key); }
    },
    fire: () => fire,
  };
}
