import * as THREE from 'three';
import { prop } from '../engine/assets.js';
import { sitOn, sitNear, seatAt, standUp, restOn } from '../engine/furniture.js';
import { SKIN, recolourCloth } from '../engine/people.js';
import { ActionController } from '../engine/combat.js';
import { buildGym, textPlane } from '../world/gym.js';
import { CAPITOL_CLOTH } from '../world/capitol.js';
import { spawnTributes, TributeDrill, ROSTER, KIT, numberPatch, first, DISTRICT_NAMES } from './tributes.js';
import { createStations, STATION_NAMES, SKILL_STATION } from './stations.js';
import { chapterThree, APT, MOOD as CH3_MOOD } from './chapter3.js';
import { LoadingScreen } from '../ui/loading.js';

/**
 * Chapter IV: Training.
 *   morning   the twelfth floor at breakfast: the mentor's two rules, and what you'll learn first
 *   hall      down in the lift; twenty-four tributes, Atala's rules; day one at the stations
 *   evening   dinner on the twelfth floor: what you showed, what Tam was offered, who's worth knowing
 *   day2      day two: the Careers have a new recruit (or don't), the smallest tribute, someone who watches exits
 *   session   day three: the private session, alone in the hall with the Gamemakers and their lunch
 *   scores    the scores on the wall screen, Caesar Flickerman reading them out, and what yours does to the room
 *
 * Logic Pass:
 *   - training is the only time all twenty-four are in one room before the arena: it's about watching and being
 *     watched. Every station is a real, playable test, and everybody else is really doing theirs (tributes.js).
 *   - the rule from the mentor (learn what you can't do, hide what you can) is a real choice at the station that
 *     matches your skill, and the private session pays it back.
 *   - sets have reasons: the gym is under the tribute floors (the lift goes straight down to it); the lobby is where
 *     you wait to be called; the Gamemakers' balcony is above everything, and they're eating.
 */
const ASSET = import.meta.env.BASE_URL + 'assets/';
const CH = 'ch4:';
const MOOD = {
  // the twelfth floor in the morning: cool daylight through the glass wall, the city pale and sharp below
  morning: { fog: [0xe4e8ee, 400, 2600], sun: [0xfff0dc, 2.4], sunDir: [-0.45, 0.55, -0.7], env: 0.85, bg: 1, exposure: 0.98, saturation: 1.12, contrast: 1.08, vignette: 0.22, bloom: 0.08,
    lift: [0.006, 0.006, 0.01], gain: [1.0, 1.0, 1.02], shadowTint: [0, 0, 0.01], highlightTint: [0.01, 0.006, 0], bleach: 0, grain: 0.008, haze: 0xe4e8ee, hazeDensity: 0.00003, rays: 0, scatter: 0.04 },
};
const STUDIO = new THREE.Vector3(12000, 0, 0); // Caesar's desk, far from everything; seen only through the feed

export async function chapterFour(game, cast = {}, { skipTo } = {}) {
  const { director: d, ui, audio, world, renderer, player } = game;
  const S = game.state; S.flags ??= {}; S.training ??= {};
  S.skill ??= 'snares'; if (S.flags.coachTogether === undefined && S.flags.coachApart === undefined) S.flags.coachTogether = true;
  const name = S.name, firstName = name.split(' ')[0];

  // ── Sets: the twelfth floor (Chapter III's, or built now), the gym, the studio ──
  ui.hint(''); ui.objective('', '');
  const ls = game.loading ? null : new LoadingScreen(ASSET);
  if (ls) { ls.show(); game.loadProgress = (p, s) => ls.set(p, s); }
  let sets = cast.sets;
  if (!sets) { const c3 = await chapterThree(game, cast, { setsOnly: 'apartment' }); Object.assign(cast, c3); sets = c3.sets; }
  const { me, tam, mentor, escort } = cast;
  mentor.name ||= 'Corwin Ashby'; escort.name ||= 'Livia Sheen';
  const MENTOR = mentor.name, ESCORT = escort.name;
  // whatever scene this starts at, the people who live on the twelfth floor are on the twelfth floor
  mentor.position.set(APT.x - 2.0, 0, APT.z - 3.7); mentor.setYaw(Math.PI); escort.position.set(APT.x + 2.6, 0, APT.z + 0.5); escort.setYaw(-Math.PI / 2);
  for (const a of [tam, mentor, escort]) if (!game.actors.includes(a)) game.actors.push(a);
  for (const a of [me, tam, mentor, escort]) { a.halt(); a.gesture(null); a.lookTarget = null; }
  if (sets.stylist) sets.stylist.object.visible = false;
  for (const a of [...(sets.prep || []), ...(sets.cheerers || []), ...(sets.chariots || []).flatMap(c => c.riders.map(r => r[0]))]) {
    if (a !== me && a !== tam) a.object.visible = false;
  }
  game.loadProgress?.(0.55, 'Opening the Training Center');
  const gym = await buildGym(game, { racks: false, progress: (p, s) => game.loadProgress?.(0.55 + p * 0.3, s) });
  const { sys, hud, V, O } = gym;
  sys.assisted = true; // in training the assistants collect what you throw
  game.loadProgress?.(0.88, 'Twenty-two others, in the same grey kit');
  const T = await spawnTributes(game, gym);
  const studio = await buildStudio();
  game.ch4 = { gym, T, sets }; // handle for test probes
  game.qaHold = () => !!(stations?.active);
  try { await renderer.renderer.compileAsync(game.scene, game.camera); } catch { /* compile on first draw */ }
  game.loadProgress?.(1, 'Ready');
  game.loading = false; game.onLoaded?.(); ls?.hide();

  // ── People in the gym: you and Tam (fighters, in kit), the trainers ──
  const meF = sys.add(me, { player: true, team: 'player', name });
  const ctl = sys.player = new ActionController(game, meF); ctl.bars = gym.bars;
  player.action = ctl;
  const tamF = sys.add(tam, { team: 'tribute', name: 'Tam' }); tamF.invulnerable = true; tamF.drill = true;
  const staff = {};
  staff.atala = await game.spawn({ hero: true, sex: 'f', outfit: 'Peasant', hair: 'Hair_Buns', cloth: 0x2a2a2e, cloth2: 0xb3262e, skin: SKIN[3], hairColor: 0x1d1612, scale: 1.03 }, O.x, O.z + 6.5, 0);
  staff.atala.name = 'Atala';
  const atalaF = sys.add(staff.atala, { team: 'trainer', name: 'Atala, head trainer', hp: 9999 });
  sys.addAI(atalaF, { spar: true, home: staff.atala.position.clone() });
  const startSpar = gym.setupSpar(atalaF);
  staff.brisa = await game.spawn({ hero: true, sex: 'f', outfit: 'Peasant', hair: 'Hair_BuzzedFemale', cloth: 0x2a2a2e, cloth2: 0xb3262e, skin: SKIN[1], hairColor: 0x2b1d14 }, O.x - 15.5, O.z + 8.2, Math.PI);
  staff.brisa.name = 'Brisa';
  staff.holm = await game.spawn({ hero: true, sex: 'm', outfit: 'Peasant', hair: 'Hair_Beard', cloth: 0x2a2a2e, cloth2: 0xb3262e, skin: SKIN[2], hairColor: 0x6b5136 }, O.x + 2.2, O.z - 6.8, Math.PI);
  staff.holm.name = 'Holm';
  const staffHome = { brisa: [O.x - 15.5, O.z + 8.2, Math.PI * 0.9], holm: [O.x + 2.2, O.z - 6.6, Math.PI] };
  const homeStaff = () => { for (const k of ['brisa', 'holm']) { const [x, z, y] = staffHome[k]; staff[k].halt('idle'); staff[k].position.set(x, 0, z); staff[k].setYaw(y); } };
  // the drills, by first name
  const drills = {};
  for (const rec of T.list) drills[first(rec.name)] = new TributeDrill(game, gym, rec);
  game.tickers.add(dt => { for (const k in drills) drills[k].update(dt); });
  const clear = names => {
    for (const n of names || []) {
      const dr = drills[n]; if (!dr?.on) continue; dr.stop();
      const a = dr.a, [x, z] = game.freeSpot(a.position.x + 1.4, a.position.z + 1.0, 0.35);
      a.walkTo([[x, z]], { speed: 1.2 }).then(() => { if (dr.on) return; a.face(me.position.x, me.position.z); a.play('foldArms', 0.3); });
    }
  };
  const restore = names => { for (const n of names || []) if (drills[n] && !drills[n].on) drills[n].start(); };
  // you in kit, with your number
  const intoKit = () => {
    recolourCloth(me.object, KIT.cloth, KIT.cloth2); recolourCloth(tam.object, KIT.cloth, KIT.cloth2);
    for (const a of [me, tam]) { if (!a.patch) { a.update(1 / 30); a.patch = numberPatch(a, 12); } a.patch.visible = true; }
  };
  const stations = createStations({ game, gym, hud, ui, d, S, me: meF, ctl, staff, clear, restore, startSpar, mentorName: MENTOR,
    onClimbed: res => { if (res === 'top') linnetAtTop(); }, onDone: key => onStationDone(key) });

  // the fight runs whenever you're in the gym: everyone's swings, throws and the spar
  game.tickers.add(dt => {
    if (player.mode === 'action' && game.input.take('help')) hud.help();
    sys.update(dt);
    if (player.mode === 'action') hud.update(ctl);
  });

  // foul: hitting another tribute in here gets you shouted at (and Atala won't say it twice)
  sys.onFoul = () => {
    S.flags.fouls = (S.flags.fouls || 0) + 1;
    ui.subtitle('Atala', S.flags.fouls === 1 ? '“Hands off the other tributes! You’ll get your chance in the arena.”' : '“That’s twice. Once more and you’re out of this room.”');
    setTimeout(() => ui.subtitle(null), 3500);
  };

  // ── Scenes ──
  const scenes = { morning, hall, evening, day2, session, scores };
  const order = Object.keys(scenes);
  let i = Math.max(0, order.indexOf(skipTo || 'morning'));
  if (i > 0) intoKit();
  for (; i < order.length; i++) { game.sceneId = CH + order[i]; await scenes[order[i]](); }
  return { me, tam, mentor, escort, sets };

  // ══════════════════════════════════════════════════════════════════════════
  async function morning() {
    const P = APT;
    renderer.setSky(ASSET + 'hdri/bell_park_dawn_2k.hdr', { intensity: MOOD.morning.env, rotation: 2.4 });
    renderer.setMood(MOOD.morning, 0.01);
    game.scene.background = null;
    sets.skyline.position.set(P.x, -45, P.z - 240); sets.skyline.rotation.y = 0; sets.cityLights.visible = false; sets.skyline.userData.setNight(false);
    audio.setBeds({ crowd: 0, room: 0.6, hum: 0.25, wind: 0.05, birds: 0 }, 1);
    hud.show(false);
    await breakfastTable(true);
    standAll();
    const seats = sets.seats;
    sitOn(me, seats[0]); sitOn(tam, seats[1]); sitOn(mentor, seats[2]); sitOn(escort, seats[3]);
    // The fifth setting belongs to the stylist who fitted the parade costume.
    if (!sets.stylist) sets.stylist = await game.spawn({ sex: 'm', outfit: 'Peasant', hair: 'Hair_SimpleParted', cloth: 0x121214, cloth2: 0x0c0c0e }, P.x, P.z);
    sets.stylist.object.visible = true; sitOn(sets.stylist, seats[4]); sets.stylist.gesture('eat', { dur: 14 });
    recolourCloth(me.object, 0x2f3a52, 0x1f2638); recolourCloth(tam.object, 0x3a3f46, 0x25282d);
    player.setMode('locked');
    d.setRig({ key: 1.6, rim: 4, keyColor: 0xfff0e0, rimColor: 0xd8e4ff });
    d.begin({ letterbox: true });
    renderer.grade.uniforms.fade.value = 1;
    await d.shot({ from: [P.x + 6.3, 1.9, P.z - 3.4], look: [P.x + 3.8, 0.85, P.z - 0.6], to: [P.x + 6.0, 1.8, P.z - 3.0], duration: 7, fov: 42 });
    await d.fade(0, 2);
    await d.say('', 'Morning over the Capitol is pale gold, and breakfast is already on the table: warm rolls, a jug of juice, fruit you don’t have names for.', { duration: 6 });
    await d.shot({ ...d.on(mentor, { dist: 1.7, side: -0.45, height: 0.1, look: -0.08, clear: true, fov: 36 }), duration: 0 });
    mentor.play('sitTalk');
    await d.say(MENTOR, S.flags.coachTogether ? '“Together, you said. So in there you stay together. Every station, side by side. Let them see a pair.”' : '“Apart, you said. Fine. You go down, you split up, and you don’t go looking for each other.”', { duration: 5.5 });
    await d.say(MENTOR, '“Three days. Every weapon you can think of, every trick for staying alive, and the other twenty-two watching you use them. Two rules.”', { duration: 6 });
    await d.say(MENTOR, '“One. Learn something you can’t do. Fire, water, what you can eat. The first ones to die in there die of cold and thirst, not knives.”', { duration: 6 });
    const skillLine = { snares: 'You can set a snare in the dark', climb: 'You can climb anything', knife: 'You can put a knife where you look' }[S.skill];
    await d.say(MENTOR, `“Two. ${skillLine}. Don’t let them see it. Save it for the private session, when the Gamemakers are the only ones watching.”`, { duration: 6.5 });
    mentor.play('sit');
    await d.shot({ ...d.on(tam, { dist: 1.6, side: 0.45, height: 0.05, look: -0.08, clear: true, fov: 34 }), duration: 0 });
    await d.say('Tam', S.flags.knowsCareers ? '“And the Careers?”' : '“What about the ones who volunteered?”', { duration: 2.5 });
    await d.say(MENTOR, '“They’ll show off. Swords, spears, the heaviest weights. Let them. Watch which ones they ignore: that’s who they’re not afraid of.”', { duration: 6 });
    await d.shot({ ...d.on(me, { dist: 1.7, side: -0.5, height: 0.08, look: -0.08, clear: true, fov: 36 }), duration: 0 });
    const c = await d.choose('Where will you start?', [
      { label: 'The survival stations', detail: 'Fire, plants, snares, hiding. The things that keep you alive when nobody’s chasing you.', v: 'survival' },
      { label: 'The weapons', detail: 'Knives, spears, the bow. If it comes to a fight, you want to have held one.', v: 'weapons' },
      { label: 'Watch the others first', detail: 'Find out who’s dangerous before they find out about you.', v: 'watch' },
    ]);
    S.flags.plan = c.v;
    await d.say(MENTOR, { survival: '“Good. The Careers won’t go near those. That alone tells you something.”', weapons: '“Then pick one and get good. Not all of them. One.”', watch: '“Watch, but do something with your hands while you do it. Standing still in that room is a statement.”' }[c.v], { duration: 4.5 });
    await d.shot({ ...d.on(escort, { dist: 1.8, side: 0.4, height: 0.1, look: -0.08, clear: true, fov: 38 }), duration: 0 });
    escort.play('sitTalk');
    await d.say(ESCORT, '“Ten o’clock sharp! The lift goes straight down to the gym. Training kit, both of you, and the numbers go on your backs, darlings, not your fronts.”', { duration: 6 });
    await d.fade(1, 1.2);
    // changed into the kit; the lift is waiting
    standAll();
    intoKit();
    me.position.set(P.x + 4.6, 0, P.z + 1.6); me.setYaw(Math.PI / 2);
    tam.position.set(P.x + 5.4, 0, P.z + 2.2); tam.setYaw(Math.PI / 2 + 0.3);
    escort.position.set(P.x + 3.3, 0, P.z + 2.6); escort.setYaw(Math.PI / 2); escort.play('idle');
    mentor.position.set(P.x - 2.0, 0, P.z - 3.7); mentor.setYaw(Math.PI); mentor.rest = 'idle'; mentor.play('idle');
    d.end(); await d.fade(0, 1);
    player.setMode('free'); player.distTarget = 2.2; player.faceCamera(-Math.PI / 2, 0.1);
    sets.openLift(1);
    ui.objective('The twelfth floor', 'Take the lift down to the Training Center.');
    ui.hint('<span class="key">WASD</span> Move <span class="key">E</span> Use');
    await new Promise(res => { const it = game.interactable(new THREE.Vector3(P.x + 7.6, 0, P.z + 1.5), 'Take the lift down', () => { it.enabled = false; res(); }, 1.4); });
    ui.objective('', ''); ui.hint('');
    player.setMode('locked');
    d.begin({ letterbox: true });
    me.halt(); me.position.set(P.x + 8.3, 0, P.z + 1.2); me.setYaw(-Math.PI / 2);
    tam.halt(); tam.position.set(P.x + 8.3, 0, P.z + 1.9); tam.setYaw(-Math.PI / 2);
    await d.shot({ from: [P.x + 8.75, 1.65, P.z + 0.65], look: [P.x + 6.6, 1.5, P.z + 1.9], duration: 0, fov: 52 });
    sets.openLift(0);
    await d.say('', 'The doors close on the twelfth floor. The lift falls so smoothly you only know it’s moving from your stomach.', { duration: 4.5 });
    await d.fade(1, 1.2);
    d.end();
  }

  // ══════════════════════════════════════════════════════════════════════════
  async function hall() {
    game.tv.on = false;
    await gym.light();
    hud.show(false);
    // everyone else is down already: a loose crowd south of the ring, the Careers together at the front
    const crowd = arrangeCrowd();
    for (const [rec, x, z] of crowd) { const a = rec.actor; a.halt('idle'); a.fixedY = false; a.position.set(x, 0, z); a.face(O.x, O.z + 6.0); a.play(rec.career ? 'foldArms' : 'idle'); }
    staff.atala.position.set(O.x, 0, O.z + 6.0); staff.atala.setYaw(0); staff.atala.play('idle');
    homeStaff();
    // the lift: you and Tam inside car A, the doors parting on the lobby
    me.halt(); me.fixedY = false; me.position.set(gym.lifts.a.x - 0.3, 0, gym.lifts.a.z); me.setYaw(Math.PI);
    tam.halt(); tam.fixedY = false; tam.position.set(gym.lifts.a.x + 0.35, 0, gym.lifts.a.z + 0.2); tam.setYaw(Math.PI);
    player.setMode('locked');
    d.begin({ letterbox: true });
    renderer.grade.uniforms.fade.value = 1;
    await d.shot({ from: [O.x - 2, 1.6, O.z + 17.2], look: [O.x - 2, 1.4, O.z + 20.2], duration: 0, fov: 50 });
    await d.fade(0, 1);
    audio.sfx('ding', 0.7);
    gym.lifts.a.open(1);
    await d.wait(1.3);
    me.walkTo([[O.x - 1.2, O.z + 14.2], [O.x - 0.6, O.z + 11.6]], { speed: 1.1 });
    tam.walkTo([[O.x - 0.4, O.z + 14.4], [O.x + 0.4, O.z + 11.8]], { speed: 1.1 });
    d.shot({ from: [O.x + 1.6, 1.7, O.z + 9.0], look: [O.x - 1.0, 1.4, O.z + 15.5], to: [O.x + 1.8, 1.8, O.z + 8.6], duration: 6, fov: 48 });
    await d.say('', 'You’re the last ones down. Twenty-two others stand about in the same grey kit, every one of them with a number on their back.', { duration: 5.5 });
    gym.lifts.a.open(0);
    await d.shot({ from: [O.x - 2.6, 1.7, O.z + 11.4], look: [O.x + 0.5, 1.3, O.z + 7.4], duration: 5, to: [O.x - 2.2, 1.75, O.z + 11.0], fov: 44 });
    await d.say('', 'The Careers stand together at the front, loose and easy, as if they came down in a lift of their own.', { duration: 4.5 });
    // Atala's rules
    staff.atala.play('talk');
    await d.shot({ ...d.on(staff.atala, { dist: 2.6, side: 0.3, height: 0.15, clear: true, fov: 38 }), duration: 0 });
    await d.say('Atala', '“I’m Atala, the head trainer. For three days, this room is yours.”', { duration: 3.5 });
    await d.say('Atala', '“No fighting each other. You’ll have trained assistants to practise on. Lay a hand on another tribute and you leave this room.”', { duration: 5.5 });
    await d.say('Atala', '“Every station has an expert. Use them. Most of you will go straight for the weapons. Most of you will die of something else: cold, thirst, a cut gone bad, the wrong berries.”', { duration: 7 });
    // from far enough back to see over the balcony's front: six of them at a long white table, eating
    await d.shot({ from: [O.x + 1.2, 3.3, O.z + 3.0], look: [O.x, 6.25, O.z - 14.0], duration: 5, to: [O.x + 0.9, 3.4, O.z + 2.4], fov: 28 });
    await d.say('Atala', '“The Gamemakers will be watching from up there.” She doesn’t look up. Nobody else can help it.', { duration: 4.5, offscreen: true });
    await d.shot({ ...d.on(staff.atala, { dist: 2.4, side: -0.35, height: 0.15, clear: true, fov: 38 }), duration: 0 });
    await d.say('Atala', '“Go.”', { duration: 1.6 });
    staff.atala.play('idle');
    d.end();
    // into the day
    // they don't all move at once: the Careers go first, the rest drift off in ones and twos
    Object.values(drills).filter(dr => dr.rec.drill !== 'tree').sort((a, b) => (b.rec.career ? 1 : 0) - (a.rec.career ? 1 : 0)).forEach((dr, k) => sys.after(k * 0.45 + Math.random() * 0.3, () => dr.start()));
    linnetToTree();
    tamDay(1);
    await trainingDay(1, 3);
  }

  /** A training day: you have the hall; the day ends when you take the lift up after `need` stations. */
  async function trainingDay(day, need) {
    toGym({ fresh: true });
    const done = new Set();
    S.flags['day' + day] = done;
    const status = () => hud.day(`Day ${day === 1 ? 'one' : 'two'} · training`, done.size < need ? `Stations today: ${done.size} of ${need}` : 'Take the lift up when you’re done');
    onStationDone = key => { done.add(key); status(); if (done.size === need) { hud.toast('That’s enough for today. Take the lift up when you’re ready.'); liftUp.enabled = true; } };
    status();
    ui.objective('The Training Center', day === 1 ? 'Train at three stations. Remember the rules: learn something new; hide what you’re good at.' : 'Train at two more stations, and find out who’s worth knowing.');
    ui.hint('<span class="key">E</span> Train at a station <span class="key">H</span> Controls');
    const its = [];
    for (const [key, st] of Object.entries(gym.stations)) {
      const it = game.interactable(st.use ?? st.at, `Train: ${STATION_NAMES[key]}`, async () => {
        for (const x of its) x.enabled = false;
        await stations.run(key);
        for (const x of its) x.enabled = true;
      }, 1.3);
      its.push(it);
    }
    const liftUp = game.interactable(V(0, 16.2), 'Take the lift up (end the day)', null, 1.6); liftUp.enabled = false;
    const beats = day === 1 ? dayOneBeats() : dayTwoBeats();
    await new Promise(res => { liftUp.onUse = () => { liftUp.enabled = false; res(); }; });
    beats.stop();
    for (const x of its) x.enabled = false;
    ui.objective('', ''); ui.hint(''); hud.day(''); hud.challenge(null);
    player.setMode('locked');
    d.begin({ letterbox: true });
    await d.shot({ from: [O.x + 1.5, 1.7, O.z + 16.2], look: [O.x - 2, 1.3, O.z + 20.5], duration: 0, fov: 50 });
    me.halt(); me.position.set(O.x - 1.3, 0, O.z + 17.5); me.setYaw(Math.PI);
    gym.lifts.a.open(1);
    await d.say('', day === 1 ? 'Atala’s whistle goes at five. The others drift toward the lifts in twos and threes, and nobody talks to anybody.' : 'The second day ends the way the first did: everyone leaving in silence, everyone counting.', { duration: 5 });
    await d.fade(1, 1.4);
    gym.lifts.a.open(0);
    d.end();
  }
  function onStationDone() { /* replaced by the running day */ }

  function toGym({ fresh = false } = {}) {
    me.fixedY = true; tam.fixedY = false;
    player.setMode('action'); if (fresh) { player.yaw = 0; player.pitch = 0.12; } // a new day: looking north, into the hall
    hud.show(true, meF); hud.help(false);
  }

  /** Day one's moments: Cassia at the boards; Linnet up the tree; the Careers noticing whatever you show them. */
  function dayOneBeats() {
    let cassiaSeen = false, stopped = false;
    const tick = async () => {
      if (stopped || d.active || stations.active) return;
      const p = me.position;
      if (!cassiaSeen && Math.hypot(p.x - (O.x - 11), p.z - (O.z + 6)) < 7) { cassiaSeen = true; await cassiaKnives(); }
    };
    const g = () => { tick(); };
    game.tickers.add(g);
    return { stop: () => { stopped = true; game.tickers.delete(g); } };
  }

  async function cassiaKnives() {
    const cas = T.byName.Cassia, dr = drills.Cassia;
    player.setMode('locked');
    d.begin({ letterbox: true });
    dr.stop();
    const a = cas.actor, at = dr.spot.at;
    a.position.set(at[0], 0, at[1]); a.setYaw(Math.PI);
    cas.f.give('throwing', 3 - cas.f.ammo.knives); cas.f.equip('throwing');
    await d.shot({ from: [at[0] + 2.2, 1.6, at[1] + 1.6], look: [at[0] - 0.4, 1.4, at[1] - 3], duration: 0, fov: 40 });
    await d.say('', 'At the throwing line, the girl from Two is waiting for the board to be clear. She doesn’t look like she minds waiting.', { duration: 4 });
    const board = gym.targets.board0.center;
    for (let k = 0; k < 3; k++) { sys.throw(cas.f, 'knife', board.clone()); await d.wait(1.35); }
    await d.shot({ from: [board.x + 0.9, 1.55, board.z + 2.2], look: [board.x, 1.4, board.z], duration: 0, fov: 30 });
    await d.say('', 'Three knives in the gold, so close together the handles knock.', { duration: 3.5 });
    await d.shot({ ...d.on(a, { dist: 2.0, side: 0.5, height: 0.1, clear: true, fov: 36 }), duration: 0 });
    a.face(me.position.x, me.position.z); a.lookTarget = me.position.clone().setY(1.5);
    await d.say('', 'Cassia Rhen turns round and looks straight at you, as if she’d known all along you were there.', { duration: 4 });
    const c = await d.choose('', [
      { label: 'Hold her stare', detail: 'Let her see you’re not afraid of her.', v: 'stare' },
      { label: 'Look away', detail: 'Be nobody. Nobody is hard to hunt.', v: 'away' },
    ]);
    S.flags.cassia = c.v;
    await d.say('', c.v === 'stare' ? 'You don’t look away. Neither does she. In the end she smiles, very slightly, and turns back to the board, and you can’t tell if you’ve won something or lost it.' : 'You look at the floor. When you look up, she’s already forgotten you. That was the idea.', { duration: 6 });
    a.lookTarget = null;
    d.end(); toGym();
    dr.start();
  }

  /** Linnet goes up the tree; the moment nobody's looking at it, she's at the top. */
  function linnetToTree() {
    const rec = T.byName.Linnet, a = rec.actor, dr = drills.Linnet, TR = gym.TREE;
    a.walkTo([[O.x + TR[0] + 1.6, O.z + TR[1] + 2.0]], { speed: 1.4 }).then(() => {
      a.face(O.x + TR[0], O.z + TR[1]);
      const top = new THREE.Vector3(O.x + TR[0], 7.4, O.z + TR[1]), base = new THREE.Vector3(O.x + TR[0] + 1.6, 1.0, O.z + TR[1] + 2.0);
      const g = () => {
        const cam = game.camera; cam.updateMatrixWorld();
        const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
        if (fr.containsPoint(top) || fr.containsPoint(base)) return;
        game.tickers.delete(g); dr.start({ place: true });
      };
      game.tickers.add(g);
    });
  }
  async function linnetAtTop() {
    if (S.flags.metLinnet || !drills.Linnet.on || drills.Linnet.rec.drill !== 'tree') return;
    S.flags.metLinnet = true;
    const a = T.byName.Linnet.actor;
    player.setMode('locked'); d.begin({ letterbox: true });
    a.face(me.position.x, me.position.z); a.lookTarget = me.position.clone().setY(me.position.y + 1.4);
    me.face(a.position.x, a.position.z);
    await d.shot({ ...d.on(a, { dist: 2.0, side: 0.5, height: 0.2, clear: true, fov: 40 }), duration: 0 });
    await d.say('', 'The little girl from Eleven is already up here, sitting on the edge of the lookout with her legs swinging. Nobody saw her climb.', { duration: 5 });
    await d.say('Linnet', '“This one’s easy. Ours at home sway.”', { duration: 2.8 });
    const c = await d.choose('', [
      { label: '“Show me how you got up so fast.”', detail: 'She could teach you something. And she’s twelve.', v: 'ask' },
      { label: 'Nod, and leave her to it', detail: 'Don’t get attached to anyone in here.', v: 'leave' },
    ]);
    if (c.v === 'ask') { S.flags.linnetTrust = (S.flags.linnetTrust || 0) + 1; await d.say('Linnet', '“Don’t look for the branch. Look for where you’ll be after it.” She grins. “That’s what my brother says.”', { duration: 5 }); }
    else await d.say('', 'She watches you climb down. When you look back from the mat, she’s gone further up the trunk than you thought it went.', { duration: 4.5 });
    a.lookTarget = null; d.end(); toGym();
  }

  /** Tam's day: at your side if you're coached together; otherwise his own (and on day two, maybe the Careers'). */
  function tamDay(day) {
    game.unfollow(tam); if (drills.Tam) drills.Tam.stop();
    if (day === 2 && S.flags.tamCareers) {
      // he works the third dummy, beside Marcus; Birch is moved off it to the spears
      // he works the third dummy beside Marcus; Birch, put off it, runs laps instead
      drills.Birch?.stop();
      drills.Tam = new TributeDrill(game, gym, { name: 'Tam', drill: 'melee', slot: 2, actor: tam, f: tamF });
      drills.Tam.start();
      const b = T.byName.Birch; if (b) { drills.Birch = new TributeDrill(game, gym, { ...b, drill: 'jog', slot: 3 }); drills.Birch.start(); }
      return;
    }
    if (S.flags.coachTogether) { game.follow(tam, me, [0.9, 0, -0.7], 3.0); return; }
    drills.Tam = new TributeDrill(game, gym, { name: 'Tam', drill: 'jog', slot: 2, actor: tam, f: tamF });
    drills.Tam.start();
  }

  function arrangeCrowd() {
    const out = [], careers = T.list.filter(r => r.career), rest = T.list.filter(r => !r.career);
    careers.forEach((r, k) => out.push([r, O.x - 1.9 + k * 0.8, O.z + 7.9 + (k % 2) * 0.3]));
    rest.forEach((r, k) => { const row = Math.floor(k / 6), col = k % 6; out.push([r, O.x - 2.6 + col * 1.05 + (row % 2) * 0.45, O.z + 9.0 + row * 0.85]); });
    return out;
  }

  // ══════════════════════════════════════════════════════════════════════════
  async function evening() {
    const P = APT;
    toApartment('night');
    game.tv.on = true; game.tvScreens = [sets.aptTv];
    for (const dr of Object.values(drills)) if (dr.rec.drill === 'throw') dr.start({ place: true });
    game.setFeed([O.x - 6, 3.5, O.z + 8], [O.x - 11, 1.3, O.z - 3], 46);
    await breakfastTable(false);
    standAll();
    const seats = sets.seats;
    sitOn(me, seats[0]); sitOn(tam, seats[1]); sitOn(mentor, seats[2]); sitOn(escort, seats[3]);
    player.setMode('locked');
    d.setRig({ key: 1.6, rim: 4, keyColor: 0xffe2c8, rimColor: 0xc8b8ff });
    d.begin({ letterbox: true });
    renderer.grade.uniforms.fade.value = 1;
    await d.shot({ from: [P.x + 6.2, 1.9, P.z - 3.6], look: [P.x + 3.8, 0.9, P.z - 0.6], duration: 6, fov: 40, handheld: 0.2 });
    await d.fade(0, 1.5);
    await d.say('', 'Dinner on the twelfth floor. Your arms ache in places you didn’t know had muscles.', { duration: 4 });
    await d.shot({ from: [P.x + 4.55, 1.38, P.z + 0.55], look: [P.x + 3.02, 1.2, P.z - 0.22], duration: 0, fov: 38 });
    mentor.play('sitTalk');
    await d.say(MENTOR, '“Well?”', { duration: 1.8 });
    const did = [...(S.flags.day1 || [])].map(k => STATION_NAMES[k].toLowerCase());
    const showed = S.flags.showedSkill, held = S.flags.heldBack;
    await d.say('', did.length ? `You tell him: ${did.slice(0, -1).join(', ')}${did.length > 1 ? ' and ' : ''}${did[did.length - 1]}.` : 'You tell him about the room, and the Careers, and not much else.', { duration: 4 });
    const survival = did.some(s => /snares|plants|fire|camouflage/.test(s));
    await d.say(MENTOR, showed ? `“I heard you put on a show. By now every Career down there knows your name, and what you can do. That’s one less thing you can surprise them with.”` : held ? '“And nobody down there knows what you can actually do. Good. Keep it that way one more day.”' : '“Fine. Nobody noticed you. In there, that’s not the worst thing.”', { duration: 6 });
    if (survival) await d.say(MENTOR, '“And you learned something that isn’t a weapon. That might matter more than all the rest of it put together.”', { duration: 5 });
    mentor.play('sit');
    if (S.flags.fouls) await d.say(ESCORT, '“And somebody hit another tribute. In front of the Gamemakers! I nearly died.”', { duration: 4 });
    // Tam's news
    await d.shot({ ...d.on(tam, { dist: 1.6, side: 0.45, height: 0.05, look: -0.08, clear: true, fov: 34 }), duration: 0 });
    tam.play('sitTalk');
    await d.say('Tam', '“Marcus Vey came over at the dummies. The boy from One.” He turns his fork over. “He wants me to train with them tomorrow. The Careers.”', { duration: 6 });
    tam.play('sit');
    await d.shot({ ...d.on(me, { dist: 1.7, side: -0.5, height: 0.08, look: -0.08, clear: true, fov: 36 }), duration: 0 });
    const c = await d.choose('Tam’s waiting for you to say something.', [
      { label: '“Take it. You’d be safer inside than out.”', detail: 'For a while, anyway.', v: 'take' },
      { label: '“Don’t. They’ll turn on you the first night.”', detail: 'They always do.', v: 'refuse' },
      { label: '“It’s your choice, not mine.”', detail: 'You won’t carry this one for him.', v: 'his' },
    ]);
    S.flags.tamCareers = c.v !== 'refuse';
    if (c.v === 'refuse') S.trust++;
    await d.shot({ ...d.on(tam, { dist: 1.6, side: 0.45, height: 0.05, look: -0.08, clear: true, fov: 34 }), duration: 0 });
    await d.say('Tam', { take: '“Yeah.” He doesn’t sound sure. “Yeah. I’d be watching them from the inside, at least.”', refuse: '“I know.” He puts the fork down. “I said I’d think about it. I’ve thought.”', his: '“Right.” He looks at you a moment longer than he needs to. “Right. Then I’ll go.”' }[c.v], { duration: 5 });
    // allies
    await d.shot({ from: [P.x + 4.55, 1.38, P.z + 0.55], look: [P.x + 3.02, 1.2, P.z - 0.22], duration: 0, fov: 38 });
    mentor.play('sitTalk');
    await d.say(MENTOR, '“Last thing. Anyone down there worth having on your side? Not friends. Allies. There’s a difference, and it’s about a day long.”', { duration: 6 });
    mentor.play('sit');
    const c2 = await d.choose('', [
      { label: 'The little one from Eleven', detail: S.flags.metLinnet ? 'Linnet. She was up the tree before anyone saw her move.' : 'Twelve years old. She moves like she weighs nothing.', v: 'Linnet' },
      { label: 'The girl from Five who watches the doors', detail: 'Ivy Sorrel. She hasn’t touched a weapon, and she knows where every exit is.', v: 'Ivy' },
      { label: 'Nobody', detail: 'Allies are just people who know where you sleep.', v: null },
    ]);
    S.ally = c2.v;
    await d.say(MENTOR, c2.v === 'Linnet' ? '“The twelve-year-old.” He rubs his face. “Fine. She’s quick and she’s quiet. Talk to her tomorrow.”' : c2.v === 'Ivy' ? '“The clever one. Clever ones live long. Find out what she’s been watching.”' : '“Then don’t sleep.”', { duration: 4.5 });
    await d.fade(1, 2);
    d.end();
  }

  // ══════════════════════════════════════════════════════════════════════════
  async function day2() {
    game.tv.on = false;
    await gym.light();
    intoKit();
    // the hall as they left it, everyone back at their stations
    for (const k in drills) { const dr = drills[k]; if (dr.on) dr.stop(); }
    for (const k in drills) if (drills[k].rec.name !== 'Tam') drills[k].start({ place: true });
    // today Linnet's at the snares (her first knot was better than anyone's yesterday) and Ivy's at the counter
    drills.Linnet.stop(); T.byName.Linnet.actor.fixedY = false;
    drills.Wenna.stop(); drills.Wenna.a.halt('crouch'); drills.Wenna.a.position.set(O.x - 10.8, 0.15, O.z + 13.2); drills.Wenna.a.setYaw(Math.PI); // she's in the long grass today
    drills.Linnet = new TributeDrill(game, gym, { ...T.byName.Linnet, drill: 'kneel', at: 'snares', slot: 2 }); drills.Linnet.start({ place: true });
    tamDay(2);
    me.halt(); me.fixedY = true; me.position.set(O.x - 0.6, 0, O.z + 12.5); me.setYaw(Math.PI);
    tam.position.set(O.x + 0.4, 0, O.z + 12.7);
    homeStaff();
    renderer.grade.uniforms.fade.value = 1;
    player.setMode('locked'); d.begin({ letterbox: true });
    await d.shot({ from: [O.x + 4.0, 3.2, O.z + 13.5], look: [O.x - 2.0, 1.0, O.z + 2.0], duration: 6, to: [O.x + 3.4, 3.0, O.z + 12.8], fov: 54 });
    await d.fade(0, 1.2);
    await d.say('', S.flags.tamCareers ? 'Day two. Tam goes straight to the dummies, where Marcus Vey slaps him on the back like they grew up together.' : 'Day two. The hall is louder. Everyone knows where they’re going now.', { duration: 5.5 });
    d.end();
    await trainingDay(2, 2);
  }

  /** Day two's moments: Linnet at the snares, Ivy at the counter, and Varro deciding to make a point. */
  function dayTwoBeats() {
    let stopped = false;
    const its = [], followers = [];
    const talk = (rec, label, fn) => { const it = game.interactable(rec.actor.position.clone(), label, async () => { it.enabled = false; await fn(); }, 1.5); its.push(it); const follow = () => it.pos.copy(rec.actor.position); game.tickers.add(follow); followers.push(follow); return it; };
    talk(T.byName.Linnet, 'Talk to Linnet', () => convo(T.byName.Linnet.actor, async () => {
      await d.say('Linnet', S.flags.metLinnet ? '“You again.” She doesn’t stop working. Her fingers are faster than the trainer’s.' : (S.costume === 'ember' ? '“You’re the one from Twelve. The fire girl.” She doesn’t stop working.' : '“You’re the one from Twelve.” She doesn’t stop working.'), { duration: 4.5 });
      await d.say('Linnet', '“This knot holds a deer. Your trainer’s holds a rabbit.” She pulls it tight. “Want it?”', { duration: 4.5 });
      const c = await d.choose('', [{ label: 'Let her show you', detail: 'A knot from Eleven.', v: 1 }, { label: '“I’ve got my own.”', detail: '', v: 0 }]);
      if (c.v) { S.flags.linnetTrust = (S.flags.linnetTrust || 0) + 1; S.training.snares = Math.max(S.training.snares ?? 0, 6); await d.say('', 'She shows you twice, slowly, then once at her own speed. On the third go yours holds.', { duration: 4.5 }); }
      else await d.say('Linnet', '“Okay.” She shrugs, and doesn’t ask again.', { duration: 2.5 });
    }));
    talk(T.byName.Ivy, 'Talk to Ivy', () => convo(T.byName.Ivy.actor, async () => {
      await d.say('Ivy', '“Don’t look up. They change who’s watching every forty minutes. The one in the middle never leaves.”', { duration: 5 });
      await d.say('Ivy', '“And the Careers haven’t touched a single plant. Not one. They think there’ll be food at the start.” She smiles at the counter. “There will be. For a bit.”', { duration: 6 });
      const c = await d.choose('', [{ label: '“What else have you noticed?”', detail: 'She knows more than she’s saying.', v: 1 }, { label: 'Leave her to her counting', detail: '', v: 0 }]);
      if (c.v) { S.flags.ivyTrust = (S.flags.ivyTrust || 0) + 1; await d.say('Ivy', '“The lift. It’s the only way in or out of this room, and they never lock it.” She looks at you for the first time. “Why would they? Where would we go?”', { duration: 6 }); }
    }));
    talk(T.byName.Thane, 'Talk to Thane', () => convo(T.byName.Thane.actor, async () => {
      await d.say('Thane', '“They asked me too.” He nods at the Careers without looking at them. “I said no. I don’t share.”', { duration: 4.5 });
      await d.say('', 'He goes back to throwing spears, each one into the butt with a sound like a door slamming.', { duration: 4 });
    }));
    // Varro and Linnet, once you've done a station
    let shoved = false;
    const watch = async () => {
      if (stopped || shoved || d.active || stations.active || !(S.flags.day2?.size >= 1)) return;
      shoved = true; await varroShove();
    };
    game.tickers.add(watch);
    return { stop: () => { stopped = true; game.tickers.delete(watch); for (const it of its) it.enabled = false; for (const f of followers) game.tickers.delete(f); } };
  }
  async function convo(a, fn) {
    player.setMode('locked'); d.begin({ letterbox: true });
    a.halt?.(a.rest); a.setYaw(Math.atan2(me.position.x - a.position.x, me.position.z - a.position.z)); a.lookTarget = me.position.clone().setY(1.45); me.setYaw(Math.atan2(a.position.x - me.position.x, a.position.z - me.position.z));
    await d.shot({ ...d.on(a, { dist: 1.9, side: 0.45, height: 0.15, clear: true, fov: 38 }), duration: 0 });
    await fn();
    a.lookTarget = null; d.end(); toGym();
  }
  async function varroShove() {
    const v = T.byName.Varro, l = T.byName.Linnet, dv = drills.Varro, dl = drills.Linnet;
    player.setMode('locked'); d.begin({ letterbox: true });
    dv.stop(); dl.stop();
    const la = l.actor, va = v.actor, at = la.position.clone();
    va.position.set(at.x - 2.8, 0, at.z + 1.6); va.face(at.x, at.z); va.equip?.('fists');
    await d.shot({ from: [at.x - 0.6, 1.6, at.z + 3.6], look: [at.x - 0.8, 0.9, at.z], duration: 0, fov: 44 });
    va.walkTo([[at.x - 0.55, at.z + 0.35]], { speed: 1.5 });
    await d.wait(1.8);
    va.face(at.x, at.z); va.play('Push_Loop', 0.1);
    la.play('Hit_Knockback', 0.05, { once: true, restart: true });
    audio.sfx('block', 0.6);
    await d.say('', 'Varro from Two walks through the snare station as if it isn’t there, and Linnet’s deer knot goes flying, and so does Linnet.', { duration: 5 });
    va.play('idle'); va.face(me.position.x, me.position.z);
    await d.shot({ ...d.on(va, { dist: 2.0, side: 0.4, height: 0.1, clear: true, fov: 38 }), duration: 0 });
    await d.say('Varro', '“Oops.” He doesn’t look at her. He looks at the Gamemakers’ balcony, to see if anyone saw.', { duration: 4 });
    await d.shot({ ...d.on(me, { dist: 2.0, side: -0.5, height: 0.1, clear: true, fov: 38 }), duration: 0 });
    const c = await d.choose('', [
      { label: 'Help her up', detail: 'In front of him. In front of all of them.', v: 'help' },
      { label: 'Stay where you are', detail: 'It isn’t your fight. Not yet.', v: 'stay' },
    ]);
    S.flags.helpedLinnet = c.v === 'help';
    if (c.v === 'help') {
      S.flags.linnetTrust = (S.flags.linnetTrust || 0) + 1; S.flags.careersNotice = true;
      me.walkTo([[at.x - 0.3, at.z + 0.9]], { speed: 1.4 });
      await d.wait(1.2);
      la.play('LayToIdle', 0.1, { once: true, speed: 1.2, restart: true });
      await d.say('', 'You put a hand down. Linnet takes it. Varro laughs, but he walks away to do it.', { duration: 4.5 });
      la.lookTarget = me.position.clone().setY(1.45);
      await d.shot({ ...d.on(la, { dist: 1.6, side: 0.45, height: 0.1, clear: true, fov: 38 }), duration: 0 });
      await d.say('Linnet', '“Thanks.” Quietly. Then she starts tying the knot again, from the beginning.', { duration: 4 });
      la.lookTarget = null;
    } else await d.say('', 'You stay where you are. Linnet gets up on her own, picks up the cord, and starts again from the beginning. She doesn’t look at anyone.', { duration: 5 });
    d.end(); toGym();
    dv.start(); dl.start({ place: true });
  }

  // ══════════════════════════════════════════════════════════════════════════
  async function session() {
    await gym.light();
    intoKit();
    // the hall is cleared for the private sessions; the waiting is done in the lobby, in district order
    for (const k in drills) drills[k].stop();
    game.unfollow(tam);
    for (const r of T.list) { r.actor.halt('idle'); r.actor.fixedY = false; r.actor.object.visible = false; r.actor.position.set(O.x - 30, 0, O.z + 30); sys.remove(r.f); }
    for (const k of ['atala', 'brisa', 'holm']) { staff[k].halt('idle'); staff[k].object.visible = false; staff[k].position.set(O.x - 30, 0, O.z + 32); }
    sys.remove(atalaF); sys.spar = null;
    // what's left of the waiting: Eleven and Twelve on the benches
    const thane = T.byName.Thane.actor, linnet = T.byName.Linnet.actor;
    for (const a of [thane, linnet]) { a.object.visible = true; }
    const bench = (a, x, z, yaw) => sitOn(a, seatAt(game.scene, x, z, yaw, { from: 0.9 }));
    bench(thane, O.x - 3.65, O.z + 16.2, Math.PI / 2); bench(linnet, O.x - 3.65, O.z + 17.1, Math.PI / 2);
    bench(tam, O.x + 3.65, O.z + 18.6, -Math.PI / 2); bench(me, O.x + 3.65, O.z + 19.4, -Math.PI / 2);
    hud.show(false);
    renderer.grade.uniforms.fade.value = 1;
    player.setMode('locked'); d.begin({ letterbox: true });
    await ui.card('Day three', 'The private sessions', 'Fifteen minutes each, alone with the Gamemakers. In district order.', 3);
    await d.shot({ from: [O.x - 2.6, 1.55, O.z + 20.0], look: [O.x + 3.6, 0.9, O.z + 17.0], duration: 7, fov: 46 });
    await d.fade(0, 1.5);
    await d.say('', 'They call you in one at a time. By the afternoon the lobby is nearly empty: just Eleven and Twelve on the benches, and the sound of something heavy hitting something hard through the wall.', { duration: 7 });
    audio.sfx('ding', 0.5);
    await d.say('A voice', '“District Eleven. Thane Oduya.”', { duration: 2.5 });
    standUp(thane, world); thane.walkTo([[O.x - 0.5, O.z + 14.4], [O.x - 0.5, O.z + 10]], { speed: 1.2 }).then(() => { thane.object.visible = false; });
    await d.wait(2.5);
    await d.say('', 'A long time later: “District Eleven. Linnet Ashe.” She looks across at you on the way past, and lifts one hand an inch.', { duration: 5 });
    standUp(linnet, world); linnet.walkTo([[O.x - 0.3, O.z + 14.4], [O.x - 0.3, O.z + 10]], { speed: 1.2 }).then(() => { linnet.object.visible = false; });
    await d.wait(2);
    await d.shot({ ...d.on(tam, { dist: 1.8, side: 0.4, height: 0.1, clear: true, fov: 38 }), duration: 0 });
    await d.say('A voice', '“District Twelve. Tam.”', { duration: 2.2 });
    await d.say('Tam', S.flags.tamCareers ? '“Don’t do anything stupid in there.” He stands. “Do something they’ll remember.”' : '“Shoot straight,” he says, which is what his dad says to everyone, about everything.', { duration: 4.5 });
    standUp(tam, world); tam.walkTo([[O.x + 0.4, O.z + 14.4], [O.x + 0.4, O.z + 10]], { speed: 1.2 }).then(() => { tam.object.visible = false; });
    await d.wait(2);
    await d.say('', 'Fifteen minutes. Then: “District Twelve.” Your name, read off a card.', { duration: 4 });
    standUp(me, world);
    await d.fade(1, 1);
    d.end();
    // the hall, empty; the Gamemakers at their table, lunch half eaten
    me.halt(); me.fixedY = true; me.position.set(O.x, 0, O.z + 12.0); me.setYaw(Math.PI);
    const gms = gym.gamemakers, crane = gms.find(g => g.name === 'Seneca Crane');
    player.setMode('locked'); d.begin({ letterbox: true });
    await d.shot({ from: [O.x + 1.2, 3.3, O.z + 3.2], look: [O.x, 6.25, O.z - 14.0], duration: 5, to: [O.x + 0.9, 3.4, O.z + 2.6], fov: 28 });
    await d.fade(0, 1);
    await d.say('', 'The hall is empty. Everything is back on its rack. Up on the balcony, the Gamemakers are on to dessert, and one of them is telling a story the others have heard before.', { duration: 6.5 });
    crane.play('sitTalk'); crane.lookTarget = me.position.clone().setY(1.5);
    await d.say('Seneca Crane', `“${name}, District Twelve. Whenever you’re ready.”`, { duration: 3.5 });
    crane.play('sit'); crane.lookTarget = null;
    d.end();
    // ninety seconds to show them
    toGym({ fresh: true }); meF.hp = meF.maxHp; meF.stamina = 100;
    const sessionStations = createStations({ game, gym, hud, ui, d, S: { ...S, training: {}, flags: S.flags }, me: meF, ctl, staff, clear: () => {}, restore: () => {}, startSpar: null, session: true, onDone: () => {} });
    game.qaHold = () => !!sessionStations.active;
    const results = {};
    let attention = 0.7, timeLeft = 90, bold = 0;
    const its = [];
    for (const [key, st] of Object.entries(gym.stations)) {
      if (key === 'spar' || key === 'camo') continue;
      const it = game.interactable(st.use ?? st.at, STATION_NAMES[key], async () => {
        for (const x of its) x.enabled = false;
        const r = await sessionStations.run(key);
        if (r) { results[key] = Math.max(results[key] ?? 0, r.score); attention = Math.min(1, Math.max(0, attention + (r.score - 5) * 0.07)); }
        for (const x of its) x.enabled = true; leave.enabled = true;
      }, 1.3);
      its.push(it);
    }
    const leave = game.interactable(V(0, 13.6), 'Thank them, and leave', null, 1.5); leave.enabled = false;
    sys.after(30, () => { leave.enabled = true; });
    ui.objective('The private session', 'Show them what you can do. Any station. You have until they call time.');
    ui.hint('<span class="key">E</span> Use a station');
    let watchTime = 0;
    const gmLook = (on, all = false) => {
      gms.forEach((gm, i) => {
        const watching = on && (all || (i + Math.floor(watchTime / 4)) % 3 === 0);
        gm.lookTarget = watching ? me.position.clone().setY(me.position.y + 1.4) : null;
        gm.play(!watching && i % 2 ? 'sitTalk' : 'sit', 0.4);
        gm.gesture(!watching && i % 2 === 0 ? 'eat' : null, { dur: 4.2 });
      });
    };
    let nextLook = 0;
    const end = await new Promise(res => {
      leave.onUse = () => res('left');
      const g = dt => {
        if (d.active) return;
        if (!sessionStations.active) timeLeft -= dt;
        attention = Math.max(0, attention - dt * 0.006);
        const on = attention > 0.45; watchTime += dt;
        if (watchTime >= nextLook) { gmLook(on); nextLook = watchTime + 4; }
        for (const gm of gms) if (gm.lookTarget) gm.lookTarget.copy(me.position).setY(me.position.y + 1.4);
        hud.day('Private session', `${Math.max(0, Math.ceil(timeLeft))} s · ${on ? 'the Gamemakers are watching' : 'the Gamemakers are talking among themselves'}`);
        if (timeLeft <= 0 && !sessionStations.active) { game.tickers.delete(g); res('time'); }
      };
      game.tickers.add(g);
      leave.cleanup = () => game.tickers.delete(g);
    });
    leave.cleanup?.(); leave.enabled = false; for (const x of its) x.enabled = false;
    ui.objective('', ''); ui.hint(''); hud.day(''); hud.challenge(null);
    // the end: if they weren't looking, you can make them
    player.setMode('locked'); d.begin({ letterbox: true });
    await d.shot({ from: [me.position.x + 1.6, 1.7, me.position.z + 2.2], look: [O.x, 5.8, O.z - 13.0], duration: 0, fov: 40 });
    const armed = meF.ammo.arrows > 0 || meF.ammo.knives > 0 || meF.owned.has('bow');
    if (attention < 0.45) {
      await d.say('', end === 'time' ? 'A bell. Time. Up on the balcony, nobody has noticed: someone is cutting the roast, and the story has got to the funny part.' : 'Up on the balcony, nobody is looking at you. Someone is cutting the roast, and the story has got to the funny part.', { duration: 5.5 });
      const c = await d.choose('', [
        { label: 'Leave', detail: 'Thank them, bow, and walk out. They’ll score what they saw.', v: 'leave' },
        ...(armed ? [{ label: 'Make them look', detail: meF.owned.has('bow') ? 'An arrow into the gold rail, a hand’s width from Seneca Crane’s glass.' : 'A knife into the gold rail, a hand’s width from Seneca Crane’s glass.', v: 'shot' }] : []),
        { label: 'Shout up at them', detail: `“I’m still here.”`, v: 'shout' },
      ]);
      if (c.v === 'shot') { bold = 2; await railShot(crane); }
      else if (c.v === 'shout') {
        bold = 1; await d.say(firstName, '“Excuse me. I’m still down here.”', { duration: 2.5 });
        gmLook(true, true); await d.say('', 'The story stops. Six faces turn to look down at you, and none of them are smiling. Then Seneca Crane does.', { duration: 5 });
      } else await d.say('', 'You bow to nobody in particular, and walk out. Behind you, someone laughs at the end of the story.', { duration: 4.5 });
    } else await d.say('', 'When you finish, they’re all looking at you. Seneca Crane makes a note on something you can’t see. “Thank you,” he says. “That will be all.”', { duration: 5.5 });
    S.flags.sessionBold = bold;
    // the score: what they saw, whether it surprised them, and whether they'll remember you
    const best = Math.max(0, ...Object.values(results)), tried = Object.keys(results).length;
    let score = 2 + Math.round(best * 0.6) + (tried >= 2 ? 1 : 0);
    const skillKey = SKILL_STATION[S.skill];
    if (S.flags.heldBack && !S.flags.showedSkill && (results[skillKey] ?? 0) >= 7) { score += 1; S.flags.surprised = true; }
    score += bold;
    if (attention < 0.3 && !bold) score -= 1;
    S.score = Math.max(1, Math.min(12, score));
    S.sessionResults = results;
    await d.fade(1, 1.5);
    d.end();
  }
  async function railShot(crane) {
    const from = me.position.clone().add(new THREE.Vector3(0, 1.5, 0)), to = new THREE.Vector3(crane.position.x + 0.35, 6.13, O.z - 11.82);
    const bow = meF.owned.has('bow');
    me.face(to.x, to.z); me.play(bow ? 'Pistol_Aim_Neutral' : 'OverhandThrow', 0.1, { once: !bow, restart: true });
    await d.shot({ from: [from.x - 1.2, 1.7, from.z + 1.6], look: [from.x, 1.6, from.z - 2], duration: 0, fov: 40 });
    await d.wait(0.7);
    const m = sys.models[bow ? 'arrow' : 'knife'].clone(); game.scene.add(m);
    audio.sfx(bow ? 'twang' : 'whiff', 0.9);
    await d.shot({ from: [to.x + 1.4, 6.6, to.z + 1.8], look: [to.x, 6.0, to.z], duration: 0, fov: 38 });
    let k = 0;
    await new Promise(res => { const g = dt => { k = Math.min(1, k + dt / 0.45); const p = from.clone().lerp(to, k); p.y += Math.sin(k * Math.PI) * 0.6; m.position.copy(p); m.lookAt(p.clone().add(to.clone().sub(from))); m.rotateY(Math.PI); if (k >= 1) { game.tickers.delete(g); res(); } }; game.tickers.add(g); });
    m.position.copy(to); audio.sfx('thunk', 1.2);
    for (const g of gym.gamemakers) { g.play('sit', 0.1); g.lookTarget = me.position.clone().setY(1.5); }
    await d.say('', `It ${bow ? 'thrums' : 'rings'} in the gold rail a hand’s width from Seneca Crane’s glass. The whole balcony goes still.`, { duration: 4.5 });
    await d.shot({ ...d.on(crane, { dist: 1.8, side: 0.3, height: 0.1, clear: true, fov: 34 }), duration: 0 });
    await d.say('', 'Then Seneca Crane picks up his glass, looks at it, looks at you, and very slowly raises it.', { duration: 4.5 });
    await d.say(firstName, '“Thank you for your consideration.”', { duration: 2.5 });
  }

  // ══════════════════════════════════════════════════════════════════════════
  async function scores() {
    const P = APT;
    toApartment('night');
    await breakfastTable(false);
    standAll();
    // the lounge, facing the wall screen: you and Tam on the sofa, the mentor in the armchair, the escort perched
    sitNear(me, game.scene, P.x - 3.4, P.z - 1.35); sitNear(tam, game.scene, P.x - 3.4, P.z - 0.45);
    sitNear(mentor, game.scene, P.x - 4.9, P.z - 2.6); sitNear(escort, game.scene, P.x - 4.9, P.z + 0.8);
    for (const a of [mentor, escort]) a.lookTarget = new THREE.Vector3(P.x - 6.9, 1.7, P.z - 0.9); // heads turned to the screen
    // the feed: Caesar at his desk, reading the scores
    game.tvScreens = [sets.aptTv]; game.tv.on = true;
    game.setFeed([STUDIO.x + 0.2, 1.55, STUDIO.z + 3.2], [STUDIO.x + 0.2, 1.35, STUDIO.z], 34);
    const lights = game.zoneLights(studio.lights, new THREE.Vector3(), Infinity);
    player.setMode('locked');
    d.begin({ letterbox: true });
    renderer.grade.uniforms.fade.value = 1;
    await d.shot({ from: [P.x - 1.6, 1.55, P.z + 0.4], look: [P.x - 6.9, 1.6, P.z - 1.0], duration: 0, fov: 48 });
    await d.fade(0, 1.5);
    audio.music?.sting?.(0.6);
    await d.say('', 'At eight o’clock the wall screen fills with gold, and Caesar Flickerman leans into the camera as if he’s about to tell you a secret.', { duration: 5.5 });
    studio.caesar.play('talk');
    studio.card(null);
    await d.shot({ from: [P.x - 4.4, 1.6, P.z - 0.9], look: [P.x - 6.9, 1.65, P.z - 0.9], duration: 0, fov: 40 });
    await d.say('Caesar Flickerman', '“Good evening, Panem! Three days of training, twenty-four tributes, one private session each, and the Gamemakers have been very busy. Here are the scores!”', { duration: 6.5, offscreen: true });
    S.score ??= 6; // (only unset when this scene is played on its own)
    const reads = ROSTER.map(r => ({ name: r.name, d: r.d, score: r.score }));
    reads.push({ name: 'Tam', d: 12, score: S.flags.tamCareers ? 8 : 7 }, { name, d: 12, score: S.score ?? 6, you: true });
    // the Careers one by one, the middle districts in a run, Eleven and Twelve slowly
    for (const r of reads) {
      const slow = r.d <= 2 || r.d >= 11;
      studio.card(r);
      if (r.you) break;
      if (slow) {
        if (r.d === 12) { await d.shot({ ...d.on(tam, { dist: 1.6, side: -0.4, height: 0.1, look: -0.05, clear: true, fov: 36 }), duration: 0 }); }
        await d.say('Caesar Flickerman', r.d === 11 && r.score >= 10 ? `“From District Eleven, ${r.name}: a ${r.score}!”` : `“${r.name}, District ${DISTRICT_NAMES[r.d]}: ${r.score}.”`, { duration: r.d === 12 ? 3.5 : 2.4, offscreen: true });
        if (r.d === 12) await d.say('', S.flags.tamCareers ? 'Tam lets out a breath. Eight is a Career number. Eight is a number that gets you invited.' : 'Tam nods at the screen. Seven is a respectable number. Seven doesn’t worry anybody.', { duration: 4.5 });
        if (r.d === 12) await d.shot({ from: [P.x - 4.4, 1.6, P.z - 0.9], look: [P.x - 6.9, 1.65, P.z - 0.9], duration: 0, fov: 40 });
      } else await d.wait(0.9);
    }
    // yours
    audio.music?.reveal?.(0.7);
    studio.card({ name, d: 12, hide: true });
    await d.say('Caesar Flickerman', `“And finally. From District Twelve… ${name}.”`, { duration: 3, offscreen: true });
    await d.shot({ ...d.on(me, { dist: 1.7, side: 0.45, height: 0.1, look: -0.05, clear: true, fov: 34 }), duration: 0 });
    await d.wait(1.2);
    studio.card({ name, d: 12, score: S.score, you: true });
    await d.shot({ from: [P.x - 4.6, 1.62, P.z - 0.9], look: [P.x - 6.9, 1.65, P.z - 0.9], duration: 0, fov: 36 });
    await d.say('Caesar Flickerman', `“…with a score of ${S.score}!”`, { duration: 3, offscreen: true });
    const s = S.score;
    S.sponsors += s >= 11 ? 4 : s >= 9 ? 3 : s >= 7 ? 2 : s >= 5 ? 1 : 0;
    // the room
    await d.shot({ from: [P.x - 1.9, 1.6, P.z - 0.1], look: [P.x - 4.0, 0.9, P.z - 0.9], duration: 0, fov: 46 });
    escort.play('sitTalk');
    await d.say(ESCORT, s >= 9 ? '“A ' + s + '! A ' + s + '! Oh, darling. Do you know what that does to a sponsor?”' : s >= 6 ? '“A ' + s + '. Well! That’s perfectly respectable. Respectable is good.”' : '“Oh.” She smooths her skirt. “Well. The interviews are what really count.”', { duration: 5 });
    escort.play('sit');
    await d.shot({ ...d.on(mentor, { dist: 1.7, side: 0.45, height: 0.1, look: -0.05, clear: true, fov: 36 }), duration: 0 });
    mentor.play('sitTalk');
    await d.say(MENTOR, s >= 10 ? (S.flags.sessionBold === 2 ? '“What did you do in there?” He’s almost laughing. “No. Don’t tell me. I’ll find out when everyone else does.”' : '“Every Career in that building just wrote your name down. Good. Now they’ll come for you first, and you’ll know they’re coming.”') : s >= 7 ? '“That’ll do. High enough to get you sponsors. Low enough that nobody’s scared of you. The best place to be.”' : '“Low scores live longer than you’d think. Nobody hunts a four.”', { duration: 6 });
    mentor.play('sit');
    if (S.flags.surprised) await d.say(MENTOR, '“And you hid it. Two days, and nobody down there saw it coming. That’s why they scored it.”', { duration: 4.5 });
    await d.shot({ ...d.on(tam, { dist: 1.6, side: -0.4, height: 0.1, look: -0.05, clear: true, fov: 36 }), duration: 0 });
    await d.say('Tam', s > (S.flags.tamCareers ? 8 : 7) ? `“${s}.” He shakes his head, smiling, and then not smiling. “They’ll want you now. The Careers.”` : '“They don’t know you,” he says. “They will.”', { duration: 4.5 });
    await d.fade(1, 2.5);
    lights.remove?.(); game.tv.on = false;
    d.end();
    await ui.card('Chapter V', 'The Interviews', 'One night, three minutes each, and the whole of Panem deciding whether to keep you alive.', 4);
    const did = Object.entries(S.training).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${STATION_NAMES[k].toLowerCase()} ${v}/10`).join(', ');
    ui.screen(`<div class="kicker"><span class="tag">End of Chapter IV</span></div><h1 class="title" style="font-size:64px">To be continued</h1>
      <p class="lede">Training score: <b>${S.score}</b> · best stations: ${did || 'none'} · ${S.flags.showedSkill ? 'you showed them your skill early' : S.flags.heldBack ? 'you hid your skill until the session' : 'you kept your head down'} · Tam ${S.flags.tamCareers ? 'trained with the Careers' : 'stayed with Twelve'} · ally: ${S.ally || 'nobody'}. Sponsor interest: ${S.sponsors}. Trust: ${S.trust}.</p>
      <div class="row"><button class="btn primary" onclick="location.reload()">Play again</button></div>`, null).style.opacity = 1;
  }

  // ── helpers ───────────────────────────────────────────────────────────────
  function toApartment(mood) {
    const P = APT;
    for (const k in drills) if (drills[k].on) drills[k].stop();
    game.unfollow(tam); hud.show(false); hud.day(''); ui.objective('', ''); ui.hint('');
    if (mood === 'night') { renderer.setMood(CH3_MOOD.night, 0.01); game.scene.background = new THREE.Color(0x0d0816); sets.cityLights.visible = true; sets.skyline.userData.setNight(true); }
    sets.skyline.position.set(P.x, -45, P.z - 240); sets.skyline.rotation.y = 0;
    audio.setBeds({ crowd: 0, room: 0.7, hum: 0.35, wind: 0.05 }, 2);
    for (const a of [me, tam]) { a.object.visible = true; a.halt(); a.fixedY = false; if (a.patch) a.patch.visible = false; }
    recolourCloth(me.object, 0x2f3a52, 0x1f2638); recolourCloth(tam.object, 0x3a3f46, 0x25282d); // changed out of the kit for the evening
    me.position.set(P.x + 6.0, 0, P.z + 1.5); tam.position.set(P.x + 5.4, 0, P.z + 2.3);
  }
  function standAll() { for (const a of [me, tam, mentor, escort]) { if (a.seated) standUp(a, world); a.halt('idle'); a.fixedY = false; } }
  /** Breakfast on the table in the morning; at night, dinner's cakes come back. */
  async function breakfastTable(morning) {
    breakfastTable.items ??= await (async () => {
      const tx = APT.x + 3.8, tz = APT.z - 0.6, out = [];
      // rolls on the gold stands where last night's cakes were, more on the cloth, juice, fruit
      for (const [n, dx, dz] of [['croissant', 0.02, -1.25], ['croissant', -0.04, -1.2], ['croissant', 0.0, 0.95], ['croissant', -0.34, -1.05], ['croissant', 0.32, 0.45], ['jug_01', 0.34, -0.3], ['food_apple_01', -0.3, 0.95], ['food_apple_01', -0.36, 1.08], ['bananas', 0.3, 1.25]]) {
        const o = await prop(n); o.position.set(tx + dx, 1.2, tz + dz); o.rotation.y = Math.random() * 6; game.scene.add(o); restOn(o, game.scene); out.push(o);
      }
      return out;
    })();
    for (const o of breakfastTable.items) o.visible = morning;
    game.scene.traverse(o => { if (['strawberry_chocolate_cake', 'carrot_cake'].includes(o.userData.prop) && Math.abs(o.position.x - APT.x - 3.8) < 1) o.visible = !morning; });
  }

  /** Caesar's studio: a desk, a gold backdrop, a lower third that changes as he reads. Only ever seen on the feed. */
  async function buildStudio() {
    const g = new THREE.Group(); g.position.copy(STUDIO); game.scene.add(g);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(8, 4.5), new THREE.MeshBasicMaterial({ color: 0x2a0f3a })); back.position.set(0, 2.2, -2.45); g.add(back);
    // a sunburst behind the desk: gold rays fanning up from below the frame
    for (let k = -5; k <= 5; k++) {
      const geo = new THREE.PlaneGeometry(0.05 + Math.abs(k) * 0.01, 7); geo.translate(0, 3.5, 0);
      const ray = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xe2b24c, transparent: true, opacity: 0.16 }));
      ray.position.set(0.2, -0.6, -2.43); ray.rotation.z = k * 0.16; g.add(ray);
    }
    const title = textPlane(['PANEM TONIGHT'], 3.4, 0.62, { bg: '#2a0f3a', fg: '#e2b24c', accent: '#e2b24c', sub: 'the training scores', font: '700 60px Georgia, serif' }); title.position.set(0.2, 2.55, -2.4); g.add(title);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 8).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1a0c22, roughness: 0.4, metalness: 0.2 })); g.add(floor);
    const desk = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 0.8), new THREE.MeshStandardMaterial({ color: 0xf6f0ea, roughness: 0.35 })); desk.position.set(0, 0.425, 0.15); g.add(desk);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.04, 0.84), new THREE.MeshStandardMaterial({ color: 0xe2b24c, roughness: 0.25, metalness: 0.9 })); edge.position.set(0, 0.86, 0.15); g.add(edge);
    const caesar = await game.spawn({ hero: true, sex: 'm', outfit: 'Peasant', hair: 'Hair_SimpleParted', cloth: 0x1a2a6a, cloth2: 0x0e1640, skin: SKIN[0], hairColor: 0x2a6fd0, scale: 1.0 }, STUDIO.x, STUDIO.z - 0.55, 0);
    caesar.name = 'Caesar Flickerman'; caesar.play('idle');
    caesar.object.traverse(o => { if (o.isMesh) { o.castShadow = false; } });
    const key = new THREE.SpotLight(0xfff0dc, 30, 14, 0.6, 0.5, 1.5); key.position.set(STUDIO.x + 2.2, 4, STUDIO.z + 3.5); key.target.position.set(STUDIO.x, 1.4, STUDIO.z - 0.5);
    const rim = new THREE.SpotLight(0xd8a8ff, 24, 14, 0.7, 0.5, 1.5); rim.position.set(STUDIO.x - 2.5, 3.5, STUDIO.z - 2.2); rim.target.position.set(STUDIO.x, 1.5, STUDIO.z - 0.5);
    game.scene.add(key.target, rim.target);
    let lower = null;
    const card = r => {
      if (lower) g.remove(lower);
      if (!r) { lower = null; return; }
      lower = textPlane([r.hide ? `${r.name}` : `${r.name} · ${r.score}`], 2.3, 0.36, { bg: r.you ? '#7a1f28' : '#1a1c20', fg: '#f4efe6', accent: '#e2b24c', font: '700 54px "Helvetica Neue", Arial, sans-serif', sub: `District ${DISTRICT_NAMES[r.d]}` });
      lower.position.set(-0.05, 0.98, 1.2); g.add(lower);
    };
    return { caesar, lights: [key, rim], card };
  }
  void CAPITOL_CLOTH;
}
