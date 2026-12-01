import * as THREE from 'three';
import { SKIN, HAIR } from '../engine/people.js';
import { ActionController } from '../engine/combat.js';
import { LoadingScreen } from '../ui/loading.js';
import { buildGym, O_GYM, GYM_MOOD } from '../world/gym.js';
import { spawnTributes, TributeDrill } from './tributes.js';
export { GYM_MOOD };

/**
 * The combat test room: the Training Center gym (src/world/gym.js) with every movement and fighting mechanic, a
 * sparring trainer and (from the T panel) a hostile Career. Not part of the story: it's where the feel gets tuned.
 */
const O = O_GYM;
const ASSET = import.meta.env.BASE_URL + 'assets/';

export async function sandbox(game) {
  const { ui, world, renderer, player, input, audio } = game;
  const ls = new LoadingScreen(ASSET); ls.show(); ls.set(0.2, 'Opening the Training Center');
  for (const name of ['train', 'district12', 'capitolPlatform']) { const o = game.scene.getObjectByName(name); if (o) o.visible = false; }
  if (game.d12?.root) game.d12.root.visible = false;
  const gym = await buildGym(game, { progress: (p, t) => ls.set(p, t) });
  const { sys, hud, P } = gym, ctlBars = gym.bars;
  const stats = { best: {} };
  gym.onTarget = (key, score, at, pr) => {
    if (!pr.owner?.player) return;
    const label = key.startsWith('board') ? 'Board' : key === 'butt20' ? 'Butt (20 m)' : 'Butt (12 m)';
    hud.toast(`${label}: ${{ 6: 'Bullseye!', 5: 'Inner gold', 4: 'Red', 3: 'Blue', 2: 'Black', 1: 'Edge' }[score] || 'Hit'}`);
    stats.best[label] = Math.max(stats.best[label] || 0, score);
  };

  // ── people ──
  const lia = await game.spawn({ hero: true, sex: 'f', outfit: 'Peasant', hair: 'Hair_Long', cloth: 0x2f3a52, cloth2: 0x1f2638, skin: SKIN[2], hairColor: HAIR[1], scale: 0.97 }, O.x, O.z + 12.5, Math.PI);
  game.actors = game.actors.filter(a => a !== lia); player.actor = lia; lia.name = game.state.name.split(' ')[0];
  const me = sys.add(lia, { player: true, team: 'player', name: game.state.name });
  const ctl = sys.player = new ActionController(game, me); ctl.bars = ctlBars;
  player.action = ctl; player.setMode('action'); player.yaw = 0; player.pitch = 0.15;
  // the trainer: a sparring partner in the ring
  // Atala, the head trainer (a Capitol fixture: canon name, see docs/DESIGN.md)
  const trainer = await game.spawn({ hero: true, sex: 'f', outfit: 'Peasant', hair: 'Hair_Buns', cloth: 0x2a2a2e, cloth2: 0xb3262e, skin: SKIN[3], hairColor: HAIR[0], scale: 1.03 }, O.x, O.z - 1.5, 0);
  trainer.name = 'Atala';
  const tf = sys.add(trainer, { team: 'trainer', name: 'Atala, head trainer', hp: 9999 });
  sys.addAI(tf, { spar: true, home: trainer.position.clone() });
  await gym.light();

  // ── the spar ──
  const startSpar = gym.setupSpar(tf, { interact: true });

  // ── the hostile Career (from the test panel) ──
  let career = null;
  async function spawnCareer() {
    if (career) { sys.remove(career); game.despawn(career.actor); }
    const a = await game.spawn({ hero: true, sex: 'm', outfit: 'Peasant', hair: 'Hair_Buzzed', cloth: 0x8a2a22, cloth2: 0x2a1410, skin: SKIN[0], hairColor: 0xd8c08a, scale: 1.08 }, O.x + 10, O.z - 8, -Math.PI / 2);
    a.name = 'Varro'; // District 2's male tribute this year (an original tribute: see the naming rule in docs/DESIGN.md)
    career = sys.add(a, { team: 'career', name: 'Varro, District 2', weapon: 'knife', hp: 100 });
    career.give('knife');
    sys.addAI(career, { patrol: [P(10, -6.6), P(-4, -6.6), P(-4, -5), P(10, -5)], aggression: 0.75, skill: 0.55, sight: 22 });
    hud.toast('A Career is patrolling the north end. Stay low, or fight.');
  }

  // ── the other tributes at their stations (as in Chapter IV) ──
  let hallDrills = null;
  async function fillHall() {
    if (hallDrills) return;
    hallDrills = [];
    const t = await spawnTributes(game, gym);
    for (const rec of t.list) { const dr = new TributeDrill(game, gym, rec); hallDrills.push(dr); dr.start({ place: true }); }
    hud.toast('Twenty-two tributes at work');
  }
  game.tickers.add(dt => { if (hallDrills) for (const dr of hallDrills) dr.update(dt); });

  // ── death and respawn ──
  sys.onDeath = f => {
    if (f.player) { hud.toast('You were killed'); setTimeout(() => resetPlayer(), 3500); }
    else hud.toast(`${f.name} is down`);
  };
  function resetPlayer() {
    me.dead = false; me.hp = me.maxHp; me.stamina = 100; me.state = 'free'; me.down = false;
    lia.position.set(O.x, 0, O.z + 12.5); lia.setYaw(Math.PI); lia.play('idle', 0.2); player.yaw = 0;
    ctl.vel.set(0, 0, 0); ctl.vy = 0; ctl.grounded = true; ctl.mantle = null; ctl.lock = null;
    if (career) career.ai.alert = 0, career.ai.state = 'patrol';
  }

  // ── test panel (T) ──
  const panel = document.createElement('div'); panel.className = 'testpanel hidden';
  panel.innerHTML = `<h4>Test panel</h4><button class="btn" data-a="career">Fight a Career (hostile)</button><button class="btn" data-a="spar">Spar with the trainer</button>
    <button class="btn" data-a="hall">Fill the hall (all 22 tributes training)</button><button class="btn" data-a="all">Give me every weapon</button><button class="btn" data-a="heal">Heal me</button><button class="btn" data-a="god">Invincible: off</button><button class="btn" data-a="reset">Back to the entrance</button>`;
  document.getElementById('ui').appendChild(panel);
  panel.addEventListener('click', e => {
    const a = e.target.dataset.a; if (!a) return;
    if (a === 'career') spawnCareer();
    if (a === 'hall') fillHall();
    if (a === 'spar') startSpar();
    if (a === 'all') { me.give('knife'); me.give('throwing', 5); me.give('spear', 2); me.give('bow', 12); hud.weapon(me); hud.toast('Every weapon: 1–5 to switch'); }
    if (a === 'heal') { me.hp = me.maxHp; me.stamina = 100; }
    if (a === 'god') { me.invulnerable = !me.invulnerable; e.target.textContent = `Invincible: ${me.invulnerable ? 'on' : 'off'}`; }
    if (a === 'reset') resetPlayer();
    togglePanel(false);
  });
  const togglePanel = on => { panel.classList.toggle('hidden', !on); if (on) input.releaseLock(); };

  // ── run ──
  game.tickers.add(dt => {
    if (input.take('help')) hud.help();
    if (input.take('panel')) togglePanel(panel.classList.contains('hidden'));
    sys.update(dt);
    hud.update(ctl);
  });
  hud.show(true, me); hud.help(true);
  game.sandbox = { sys, me, ctl, trainer: tf, spawnCareer: () => spawnCareer(), get career() { return career; }, startSpar, stats, O, gym, fillHall, get drills() { return hallDrills; } };
  game.loading = false; game.onLoaded?.(); ls.hide();
  hud.toast('Press H for the controls, T for the test panel');
  return new Promise(() => {}); // the room stays open
}
