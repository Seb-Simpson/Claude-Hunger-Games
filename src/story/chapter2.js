import * as THREE from 'three';
import { buildTrain, trainExterior, TX, CAR, SPOTS } from '../world/train.js';
import { buildSkyline, buildArrivalPlatform, CAPITOL_CLOTH, CAPITOL_HAIR } from '../world/capitol.js';
import { STATION } from '../world/district12.js';
import { prop, built } from '../engine/assets.js';
import { sitNear } from '../engine/furniture.js';
import { SKIN, HAIR } from '../engine/people.js';
import { scatter } from '../world/builders.js';
import { bakedCrowd, placards } from '../engine/crowd.js';
import { flat } from '../engine/assets.js';
import { lightShaft } from '../engine/atmosphere.js';
import { openingsFor } from '../world/train.js';
import { MOOD } from './chapter1.js';

/**
 * Chapter II — The Journey.
 * Logic Pass notes per scene are inline. The train interior is built at x = TX; the landscape scrolls past it.
 */
const ASSET = import.meta.env.BASE_URL + 'assets/';
const MENTOR = 'Corwin Ashby', ESCORT = 'Livia Sheen';
const T = (x, z) => [TX + x, z];

export const TRAIN_MOOD = {
  day: { fog: [0xb8b6ad, 120, 900], sun: [0xfff0d8, 3.2], sunDir: [-0.75, 0.55, 0.3], env: 0.38, bg: 1, exposure: 0.95, saturation: 0.86, contrast: 1.06, vignette: 0.35, bloom: 0.22,
    lift: [0.01, 0.01, 0.01], gain: [1.02, 1, 0.97], shadowTint: [0, 0.003, 0.008], highlightTint: [0.015, 0.01, 0], bleach: 0.06, haze: 0xbfc4c0, hazeDensity: 0.0012, hazeHeight: -5, hazeFalloff: 0.012, rays: 0.3, scatter: 0.8 },
  dusk: { fog: [0x9a7b66, 80, 700], sun: [0xffa860, 2.8], sunDir: [-0.85, 0.2, 0.2], env: 0.3, bg: 0.9, exposure: 1.05, saturation: 0.92, contrast: 1.1, vignette: 0.42, bloom: 0.4,
    lift: [0.014, 0.008, 0.006], gain: [1.08, 0.98, 0.9], shadowTint: [-0.006, 0.0, 0.014], highlightTint: [0.04, 0.016, -0.01], bleach: 0.04, haze: 0xb07a55, hazeDensity: 0.0018, hazeHeight: -5, hazeFalloff: 0.012, rays: 0.65, scatter: 1.6 },
  night: { fog: [0x0c1018, 40, 500], sun: [0x8fa6d8, 0.35], sunDir: [0.3, 0.6, -0.4], env: 0.12, bg: 0, exposure: 1.45, saturation: 0.8, contrast: 1.12, vignette: 0.5, bloom: 0.5,
    lift: [0.006, 0.008, 0.014], gain: [0.98, 1.0, 1.08], shadowTint: [-0.004, 0.0, 0.012], highlightTint: [0.02, 0.012, 0.0], bleach: 0.05, haze: 0x101624, hazeDensity: 0.002, hazeHeight: -5, hazeFalloff: 0.02, rays: 0, scatter: 0.2 },
  tunnel: { fog: [0x0a0908, 5, 80], sun: [0xffffff, 0], env: 0.05, bg: 0, exposure: 1.3, vignette: 0.6, bloom: 0.5, rays: 0, haze: 0x0a0908, hazeDensity: 0.004 },
  // the Capitol: saturated, clean, gold in the highlights, almost no haze
  // the Capitol is graded like a sweet wrapper: candy saturation, pink-gold highlights, glowing bloom, no grit at all
  capitol: { fog: [0xf2d8e8, 300, 2600], sun: [0xfff2e6, 3.6], sunDir: [-0.4, 0.75, 0.5], env: 1.0, bg: 1.15, exposure: 1.05, saturation: 1.23, contrast: 1.06, vignette: 0.2, bloom: 0.28,
    lift: [0.02, 0.006, 0.02], gain: [1.06, 0.99, 1.05], shadowTint: [0.01, -0.004, 0.03], highlightTint: [0.05, 0.012, 0.03], bleach: 0, grain: 0.01, haze: 0xf5d2e6, hazeDensity: 0.00034, hazeHeight: -10, hazeFalloff: 0.006, rays: 0.32, scatter: 0.65 },
};

/**
 * Build Chapter II's world (train, landscape, Capitol, arrival platform) ahead of time. Chapter I starts this in the
 * background once you're walking to the square, so there's no long black screen when the chapter changes.
 * Shaders are compiled now and sky images loaded now, rather than on the first frame they're needed.
 */
export async function prepareChapterTwo(game) {
  const { world, renderer } = game;
  const train = await buildTrain(game.scene, world, renderer.quality);
  const exterior = trainExterior(); exterior.position.set(STATION.railX, 0.15, -24); game.scene.add(exterior);
  const skyline = buildSkyline(); skyline.visible = false; train.outside.group.add(skyline); train.outside.state.skyline = skyline;
  await Promise.all([skyline.ready, exterior.ready]); // landmark towers and the train body finish loading before shaders are compiled
  const platform = buildArrivalPlatform(); platform.group.visible = false; train.root.add(platform.group);
  // only the carriage you're in is lit
  game.zoneLights(train.lights.sleeper, new THREE.Vector3(TX, 0, 10), 13);
  game.zoneLights(train.lights.dining, new THREE.Vector3(TX, 0, 31.5), 12);
  game.zoneLights([...train.lights.obs, ...platform.lights], new THREE.Vector3(TX, 0, 53), 13);
  for (const sky of ['kloofendal_48d_partly_cloudy_puresky_2k.hdr', 'aarfontein_dawn_2_2k.hdr']) await renderer.preloadSky(ASSET + 'hdri/' + sky);
  try {
    train.root.visible = true; skyline.visible = true; platform.group.visible = true;
    await renderer.renderer.compileAsync(train.root, renderer.camera, game.scene);
  } catch (e) { console.warn('shader prewarm skipped', e); }
  train.root.visible = false; skyline.visible = false; platform.group.visible = false;
  return { train, exterior, skyline, platform };
}

const CH = 'ch2:';
export async function chapterTwo(game, cast = {}, { skipTo } = {}) {
  const { director: d, ui, audio, world, renderer, player } = game;
  const S = game.state, first = S.name.split(' ')[0];
  const rnd = scatter(1, () => {}, 31);

  // ── Cast: carry over from Chapter I, or make them when jumping straight here ──
  let { me, tam, mentor, escort } = cast;
  if (!me) {
    me = await game.spawn({ hero: true, sex: 'f', outfit: 'Peasant', hair: 'Hair_Long', cloth: 0x4f6f99, cloth2: 0x2b3a52, skin: SKIN[2], hairColor: HAIR[1], scale: 0.97 }, 0, 0);
    game.actors = game.actors.filter(a => a !== me); player.actor = me;
    tam = await game.spawn({ hero: true, sex: 'm', outfit: 'Peasant', hair: 'Hair_SimpleParted', cloth: 0x5c5a52, cloth2: 0x3f4240, skin: SKIN[2], hairColor: HAIR[0], scale: 1.02 }, 0, 0);
    mentor = await game.spawn({ hero: true, sex: 'm', outfit: 'Peasant', hair: 'Hair_Beard', cloth: 0x3e3a34, cloth2: 0x2c2a27, skin: SKIN[1], hairColor: HAIR[3] }, 0, 0);
    escort = await game.spawn({ hero: true, sex: 'f', outfit: 'Peasant', hair: 'Hair_Buns', cloth: 0xd23d8e, cloth2: 0xb02d78, skin: SKIN[0], hairColor: 0xe07ab8 }, 0, 0);
  }
  tam.name = 'Tam'; mentor.name = MENTOR; escort.name = ESCORT; escort.formal = true;
  // everyone else stays in District 12
  for (const a of [...game.actors]) if (![tam, mentor, escort].includes(a)) game.despawn(a);
  game.interactables = []; world.clearZones(); game.tv.on = false;

  // ── Build the train and the Capitol ──────────────────────────────────────
  const { train, exterior, skyline, platform } = await (game.prep ??= prepareChapterTwo(game));
  const crew = await stationCrowd();
  game.loading = false; game.onLoaded?.();
  ui.hint('');

  const scenes = { station, compartment, dinner, recaps, nightTalk, arrival };
  const order = Object.keys(scenes);
  let i = Math.max(0, order.indexOf(skipTo || 'station'));
  if (i > 0) { enterTrain(); setTime(['', 'day', 'dusk', 'night', 'night', 'night'][i]); }
  for (; i < order.length; i++) { game.sceneId = CH + order[i]; await scenes[order[i]](); }
  return { me, tam, mentor, escort };

  // ══════════════════════════════════════════════════════════════════════════
  async function station() {
    // The station: a car brings you round the back of the square. Cameras everywhere; the train doesn’t belong here.
    const P = STATION.platform, x = P.x1 - 1.6;
    game.d12.hall.group.visible = false;
    renderer.setMood(MOOD.outdoor);
    audio.setBeds({ room: 0, wind: 0.5, crowd: 0.35, hum: 0.2, birds: 0.1, mine: 0 }, 1);
    me.halt(); me.position.set(x - 0.4, P.top, -4); me.setYaw(Math.PI);
    tam.position.set(x + 0.4, P.top, -3.6); tam.setYaw(Math.PI);
    escort.position.set(x, P.top, -9); escort.setYaw(0); escort.play('talk');
    mentor.position.set(x - 0.4, P.top, -14.5); mentor.setYaw(Math.PI / 2); mentor.play('idle');
    d.begin({ letterbox: true, broadcast: true });
    d.setBroadcast(true, { tag: 'Departure', title: 'District 12', sub: 'The tributes board the train to the Capitol' });
    renderer.grade.uniforms.fade.value = 0;
    await d.shot({ from: [STATION.platform.x1 - 4.4, 2.75, 18], to: [STATION.platform.x1 - 3.8, 2.45, 13], look: [STATION.railX, 1.8, -2], duration: 6, fov: 42 });
    await d.fade(0, 1.2);
    await d.say('', 'They drive you round the back of the square in a car with dark windows. Twelve has one train platform. Today it has thirty cameras.', { duration: 5.5 });
    audio.ripple(0.4, 2);
    flashes(6);
    await d.shot({ ...d.on(escort, { dist: 2.4, side: 0.35, height: 0.05, look: -0.1, fov: 32 }), duration: 0, handheld: 0.4 }); // on her, under the canopy, all smiles
    await d.say(ESCORT, '“Chins up, both of you! Smile! The whole country is watching you leave.”', { duration: 4 });
    // through your eyes: the train, impossibly clean against coal-black timber
    d.setBroadcast(false);
    await d.shot({ from: [P.x0 + 0.8, P.top + 1.65, -28.6], look: [STATION.railX, 1.85, -24.8], duration: 0, fov: 56, handheld: 0.8 });
    audio.setBeds({ crowd: 0.15 }, 2);
    await d.say('', 'The train is white and gold and so smooth it looks wet. There is no coal dust on it anywhere. Somebody cleans it every day.', { duration: 5 });
    me.walkTo([[x, -8.8]], { speed: 1.1 }); await d.wait(0.55); tam.walkTo([[x + 0.5, -8.2]], { speed: 0.97 }); audio.cheer(0.35, 6);
    await d.shot({ from: [x - 2.6, P.top + 1.3, -2.0], look: [x + 0.5, P.top + 1.2, -9], duration: 4, fov: 34, handheld: 0.5 });
    await d.say('', 'One last look. Past the end of the platform the rails run north, into the trees on the hill where you used to set snares.', { duration: 4.5 });
    // north along the platform edge and the rails, to the wooded hills (nothing built stands in the way)
    await d.shot({ from: [x, P.top + 1.6, -8.4], look: [x + 2, 10, -120], duration: 4.5, fov: 30, handheld: 0.7 });
    audio.step('metal', 1); audio.step('metal', 0.8);
    await d.fade(1, 1.2);
    audio.setBeds({ crowd: 0, wind: 0 }, 0.6);
    enterTrain();
    setTime('day');
  }

  async function compartment() {
    // Your compartment. More room than your whole house. Hot water, clothes in a drawer that fit you.
    const [bx, bz] = SPOTS.myBerth;
    me.halt(); me.position.set(TX + bx + 0.5, 0, bz + 0.6); me.setYaw(-Math.PI / 2);
    player.faceCamera(Math.PI / 2, 0.08);
    train.outside.state.speed = 0; train.outside.state.target = 46;
    audio.setBeds({ room: 0.9, hum: 0.25, wind: 0.2 }, 2);
    rumble(true);
    d.begin({ letterbox: true });
    await d.shot({ from: [TX - 0.1, 1.55, 16.2], look: [TX - 4, 1.4, 19], duration: 6, fov: 44, handheld: 0.4 });
    await d.fade(0, 1.4);
    await d.say('', 'The door seals with a sigh. Then the platform slides away, slowly, then not slowly at all.', { duration: 5 });
    audio.music?.stop(0.5); audio.music?.train({ level: 0.85 }); // the journey theme, under everything until the recaps
    await d.say('', 'The fence. The Meadow. The woods. Gone in less time than it takes to say them. You have never moved this fast in your life.', { duration: 5.5 });
    await d.end();
    player.distTarget = 1.5; player.dist = 1.5;
    player.setMode('free');
    ui.objective('The tribute train', 'Find the dining car. Dinner is at six.');
    ui.hint('<span class="key">WASD</span> Move <span class="key">E</span> Look closer');
    const lines = [
      [[TX + 1.2, 17.5], 'Look out of the window', 'Fields you have never seen. A river with nobody fishing in it. Everything outside Twelve is so big, and so empty.'],
      [[TX - 0.75, 19.0], 'Open the wardrobe', 'Clothes. Soft ones, bright ones, in your size. Somebody in the Capitol knew your size before your name was drawn.'],
      [[TX + 1.0, 12.2], 'Try the corridor tap', 'Hot water. As much as you want, the second you want it. At home it takes an hour on the stove.'],
    ];
    for (const [pos, label, text] of lines) game.interactable(new THREE.Vector3(pos[0], 0, pos[1]), label, async () => {
      player.setMode('locked'); await d.say('', text, { duration: 5 }); player.setMode('free');
    }, 1.2);
    await new Promise(res => world.zone('dining', TX, CAR.dining[0] + 1.6, 1.2, res));
  }

  async function dinner() {
    // Dinner. The whole team at one table; more food than the Hob sees in a week; a mentor who’s already drinking.
    ui.objective('', ''); ui.hint('');
    setTime('dusk', 0);
    // the low sun pours through the dining car's left windows, across the table
    const duskShafts = openingsFor(...CAR.dining, false).map(([a, b]) => lightShaft(game.scene, new THREE.Vector3(TX - 1.45, 1.75, (a + b) / 2), new THREE.Vector3(0.85, -0.28, -0.2).normalize(), { length: 2.8, width: 1.3, height: 0.75, strength: 0.16, color: 0xffb070 }));
    for (const sh of duskShafts) game.tickers.add(sh.update);
    d.setRig({ key: 4, rim: 10, keyColor: 0xffd8b0, rimColor: 0xffa860 });
    const seats = SPOTS.diningSeats;
    const sit = (a, k) => { const [x, z] = seats[k]; sitNear(a, game.scene, TX + x, z); };
    player.setMode('locked');
    await d.fade(1, 0.6);
    me.halt(); me.position.set(TX, 0, CAR.dining[0] + 1.6);
    d.begin({ letterbox: true });
    await d.shot({ from: [TX - 0.9, 1.6, 27], look: [TX, 1.25, 24], duration: 0, fov: 50 });
    me.walkTo([[TX, 26.5]], { speed: 1.12 });
    await d.fade(0, 0.65); await d.wait(1); await d.fade(1, 0.55);
    me.halt();
    sit(me, 'me'); sit(tam, 'tam'); sit(mentor, 'mentor'); sit(escort, 'escort');
    // the mentor's glass stands by his right hand: whisky, not wine
    const glass = await built('goblet', { shadows: false }); glass.scale.setScalar(1.35); const glassSpot = new THREE.Vector3(TX - 0.39, 0.8, 32.94);
    glass.position.copy(glassSpot); game.scene.add(glass);
    // a silent attendant waits by the door through the meal, in white, ready to clear and pour
    const attendant = await game.spawn({ sex: 'm', outfit: 'Peasant', hair: 'Hair_Buzzed', cloth: 0xf1efe8, cloth2: 0xe6e3da, skin: SKIN[1], hairColor: HAIR[0] }, TX - 0.84, 35.15, Math.PI);
    attendant.uniform = true; attendant.name = 'attendant';
    // cutlery on china, off-camera: the meal is heard, not mimed
    const cutlery = secs => { let t = 0, next = 0; const f = dt => { t += dt; if (t > next) { audio.step('metal', 0.12 + Math.random() * 0.1); next = t + 0.5 + Math.random() * 0.9; } if (t > secs) game.tickers.delete(f); }; game.tickers.add(f); };
    d.begin({ letterbox: true });
    await d.fade(1, 0.5);
    await d.shot({ from: [TX + 1.2, 1.9, 27.8], to: [TX + 1.0, 1.8, 28.4], look: [TX, 0.9, 31.6], duration: 7, fov: 40, handheld: 0.3 });
    await d.fade(0, 1);
    await d.say('', 'Lamb in a thick sauce. Something orange in a bowl of ice. A fruit with red seeds that bursts when you bite it. There is more food on this table than the Hob sees in a week.', { duration: 6.5 });
    // why you eat, and how, is yours to decide
    const meal = await d.choose('', [
      { label: 'Eat. Everything you can reach.', detail: 'You have been hungry your whole life. In a week, this might be what keeps you standing.', fx: () => { S.flags.ateWell = true; S.strength = (S.strength || 0) + 1; } },
      { label: 'Eat slowly, and watch the table.', detail: 'Everyone here is performing something. Learn what before they learn you.', fx: () => { S.flags.watchedTable = true; S.trust++; } },
    ]);
    meal.fx();
    cutlery(S.flags.ateWell ? 14 : 8);
    // close on faces, the plates just out of frame
    await d.shot({ from: [TX + 0.27, 1.48, 29.15], look: [TX - 0.76, 1.15, 30.43], duration: 4.5, fov: 42, handheld: 0.25 });
    await d.say('', S.flags.ateWell ? 'You eat until it hurts. Across the table Tam does the same, steadily, like someone filling a cellar for winter.' : 'You eat slowly and watch. The escort cuts everything into very small pieces and never quite eats any of it.', { duration: 5 });
    await d.shot({ from: [TX - 0.2, 1.5, 33.6], look: [TX + 0.78, 1.25, 32.2], duration: 0, fov: 32 });
    escort.play('sitTalk');
    await d.say(ESCORT, '“At least you two have manners. Last year’s pair ate with their hands. It completely upset my digestion.”', { duration: 5 });
    await d.shot({ from: [TX + 0.4, 1.45, 30.0], look: [TX - 0.78, 1.25, 32.2], duration: 0, fov: 30, handheld: 0.3 });
    mentor.play('sit');
    await d.say('', `${MENTOR}. Twelve’s only living victor. He hasn’t touched his plate. His glass has been refilled twice.`, { duration: 4.8 });
    // he talks to his drink, not to you
    mentor.lookTarget = glassSpot.clone();
    await d.say(MENTOR, '“The glasses on this train cost more than my first house.” He looks into his drink, not at you. “Before the city gets hold of you, decide what you want from me.”', { duration: 6 });
    // when he's done with it, the attendant clears it: walk over, pick it up, carry it away
    let cleared = false;
    const clearGlass = async () => {
      if (cleared) return; cleared = true;
      await attendant.walkTo([[TX - 0.65, 34.15], [TX - 0.46, 33.42]], { speed: 1.1 });
      attendant.face(glassSpot.x, glassSpot.z); attendant.play('pickUp', 0.2, { once: true });
      await d.wait(0.7); game.scene.remove(glass);
      attendant.walkTo([[TX - 0.65, 34.15], [TX - 0.84, 35.15]], { speed: 1.1 }).then(() => attendant.setYaw(Math.PI * 0.85));
    };
    const c = await d.choose('', [
      { label: '“How do we stay alive?”', detail: 'Ask for survival advice.', fx: () => { S.flags.askedSurvival = true; } },
      { label: '“How do we get sponsors?”', detail: 'Ask how the Games are really won.', fx: () => { S.flags.askedSponsors = true; S.sponsors++; } },
      { label: '“Put the glass down first.”', detail: 'Make him take you seriously.', fx: () => { S.flags.challengedMentor = true; S.trust++; } },
    ]);
    c.fx();
    if (S.flags.askedSurvival) {
      await d.say(MENTOR, '“Water. Not weapons, not friends. Water. The first day, most of them die at the Cornucopia. The next three, most of the rest die of thirst and stupidity.”', { duration: 6.5 });
    } else if (S.flags.askedSponsors) {
      setTimeout(() => (mentor.lookTarget = me.position.clone().setY(me.position.y + 1.25)), 3200);
      await d.say(MENTOR, '“Be someone they want to watch. Sponsors don’t pay for good tributes. They pay for good stories.” He finally looks at you. “Do you have a story?”', { duration: 6.5 });
    } else {
      mentor.lookTarget = me.position.clone().setY(me.position.y + 1.25);
      mentor.nod(0.8);
      await d.shot({ from: [TX + 0.5, 1.6, 34.2], look: [TX - 0.5, 1.05, 32.4], duration: 0, fov: 38, handheld: 0.2 });
      await Promise.all([clearGlass(), d.say('', 'He looks at you for a long moment. Then he nods to the attendant, and the glass is taken away.', { duration: 5 })]);
      await d.say(MENTOR, '“Fine. You’ve got my attention. Don’t waste it.”', { duration: 3.5 });
    }
    await d.shot({ from: [TX - 0.3, 1.45, 28.6], look: [TX + 0.78, 1.25, 30.4], duration: 0, fov: 32 });
    await d.say('Tam', '“What about training? We get three days, don’t we?”', { duration: 3.4 });
    await d.shot({ from: [TX + 0.35, 1.39, 33.9], look: [TX - 0.78, 1.19, 32.2], fov: 38, duration: 0 }); // onto him for the answer
    await d.say(MENTOR, '“Three days to learn what the Careers learned in ten years. So don’t. Learn one thing they never bothered with. And keep your best skill to yourself until the private session.”', { duration: 7 });
    await d.say(MENTOR, '“The recaps start at nine. Last car. Watch every face.”', { duration: 3.6 });
    mentor.lookTarget = null;
    await d.fade(1, 1.2);
    game.scene.remove(glass); game.despawn(attendant);
    for (const sh of duskShafts) { game.tickers.delete(sh.update); game.scene.remove(sh.group); }
    await d.end();
  }

  async function recaps() {
    // Night. The observation car, the screen, every reaping in Panem. The first time you see who you’ll have to kill.
    setTime('night');
    const sofa = [TX - 0.55, CAR.obs[0] + 3.6];
    player.setMode('locked');
    // everyone on the furniture facing the screen: the two of you and the escort on the long sofa, the partner on the
    // other, the mentor apart in a lounge chair at the back
    sitNear(me, game.scene, TX - 0.55, CAR.obs[0] + 4.05);
    sitNear(escort, game.scene, TX - 0.55, CAR.obs[0] + 3.0);
    sitNear(tam, game.scene, TX + 0.85, CAR.obs[0] + 5.2);
    sitNear(mentor, game.scene, TX - 0.9, CAR.obs[1] - 2.6);
    void sofa;
    train.obsLight.intensity = 2.5;
    d.setRig({ key: 2.5, rim: 7, keyColor: 0xffd0a0, rimColor: 0x9ab6ff });
    const studio = await buildStudio();
    game.tv.on = true;
    audio.music?.stop(2); setTimeout(() => audio.music?.anthem({ level: 0.8, bars: 8 }), 1200); // the anthem plays over the recaps, as it does in every home in Panem
    d.begin({ letterbox: true });
    await d.shot({ from: [TX + 0.9, 1.6, CAR.obs[0] + 6.4], look: [TX - 0.45, 1.35, CAR.obs[0] + 0.26], duration: 5, fov: 40 });
    await d.fade(0, 1.2);
    await d.say('', 'Outside, the lights of a district you’ll never visit go by in clusters. Inside, the anthem plays and the screen fills with faces.', { duration: 5.5 });
    // a fast cut of the faces that matter; the broadcast moves on before you've finished looking
    const picks = [[0, 'Marcus Vey, 18. Volunteers before the name is finished. Grinning.'], [1, 'Cassia Rhen, 18. A volunteer. She looks at the camera like it owes her something.', '“Careers. Trained since they could walk. Watch that one.”'],
      [3, 'Ivy Sorrel, 15. She isn’t watching the stage. She’s watching the exits.'], [5, 'Linnet Ashe, 12. Nobody in Eleven moves. Then the whole district does, very quietly.', '“Twelve years old.” He doesn’t say anything else.']];
    for (const [i, line, remark] of picks) {
      const t = studio.tributes[i];
      await studio.show(t);
      await d.shot({ from: i % 2 ? [TX - 0.2, 1.4, CAR.obs[0] + 2.3] : [TX + 0.6, 1.5, CAR.obs[0] + 3.4], look: [TX - 0.45, 1.45, CAR.obs[0] + 0.26], duration: 0, fov: i % 2 ? 32 : 38 });
      await d.say(`District ${t.district}`, line, { duration: 3.2 });
      if (remark) await d.say(MENTOR, remark, { duration: 2.8, offscreen: true }); // from the dark behind you, while the screen plays
    }
    // and then Twelve: you watch yourself walk to the stage
    await studio.showSelf(me);
    await d.shot({ from: [TX - 0.2, 1.4, CAR.obs[0] + 2.3], look: [TX - 0.45, 1.45, CAR.obs[0] + 0.26], duration: 0, fov: 26 });
    await d.say('District 12', `${S.name}, sixteen. ${S.flags.salute ? 'The camera catches three fingers raised to her lips, and the silence of the square.' : S.flags.defiant ? 'She looks straight down the lens and doesn\'t blink.' : 'She searches the crowd for someone, and finds them.'}`, { duration: 5.5 });
    await d.shot({ from: [TX + 0.2, 1.35, CAR.obs[0] + 5.6], look: [TX - 0.45, 1.25, CAR.obs[0] + 3.9], duration: 0, fov: 30, handheld: 0.4 });
    await d.say('', 'You look smaller on the screen than you feel. Everyone does.', { duration: 4 });
    await d.shot({ ...d.on(mentor, { dist: 1.9, side: 0.5, height: 0.15, look: -0.1, fov: 36 }), duration: 0 }); // he says it to your face
    await d.say(MENTOR, S.flags.salute ? '“That salute will be on every screen in the Capitol by breakfast. Some of them will love it. Some of them will remember it.”' : '“Not bad. Not memorable either. We’ll fix that.”', { duration: 5 });
    game.tv.on = false; train.screenMat.map = null; train.screenMat.color.set(0x050505); train.screenMat.needsUpdate = true;
    audio.music?.stop(2.5);
    train.obsLight.intensity = 0.4;
    studio.dispose();
    escort.walkTo([[TX + 1.0, CAR.obs[0] + 1.0], [TX + 1.0, CAR.obs[0] - 0.3], [TX + 0.4, CAR.dining[1] + 0.3], [TX, CAR.dining[1] - 1]], { speed: 1.3 });
    mentor.walkTo([[TX + 1.0, CAR.obs[0] + 1.0], [TX + 1.0, CAR.obs[0] - 0.3], [TX + 0.4, CAR.dining[1] + 0.3], [TX, CAR.dining[1] - 1]], { speed: 1.0 });
    await d.shot({ ...d.on(escort, { dist: 2.2, side: -0.35, height: 0.1, look: -0.05, fov: 40 }), duration: 0 }); // turning back at the door
    await d.say(ESCORT, '“Big, big day tomorrow! Bed, both of you.”', { duration: 3 });
    await d.end();
  }

  async function nightTalk() {
    // Tam stays at the rear window. The lights of another district slide away behind the train.
    game.despawn(escort); game.despawn(mentor);
    const lamp = new THREE.PointLight(0xffc88a, 1.4, 5, 2); lamp.position.set(TX - 1.0, 2.2, CAR.obs[1] - 2.2); const rearLights = game.zoneLights([lamp], lamp.position, 6);
    me.halt('idle'); me.fixedY = false; me.position.set(TX + 0.64, 0, CAR.obs[0] + 6.8);
    tam.halt(); tam.position.set(TX + 0.4, 0, CAR.obs[1] - 0.9); tam.setYaw(0); tam.play('rail'); tam.rest = 'rail';
    player.faceCamera(0, 0.1);
    player.setMode('free');
    ui.objective('Observation car', 'Tam is still at the back window.');
    audio.music?.train({ level: 0.6 });
    await new Promise(res => game.interactable(new THREE.Vector3(TX + 0.4, 0, CAR.obs[1] - 1.6), 'Stand with Tam', res, 1.6));
    me.walkTo([TX - 0.4, CAR.obs[1] - 1.0]).then(() => me.setYaw(0));
    player.setMode('locked');
    ui.objective('', '');
    d.begin({ letterbox: true });
    await d.shot({ from: [TX - 1.1, 1.55, CAR.obs[1] - 3.2], look: [TX, 1.3, CAR.obs[1] + 4], duration: 6, fov: 36, handheld: 0.3 });
    const fog = foggedPane(TX + 0.42, 1.45, CAR.obs[1] - 0.03);
    tam.halt(); tam.position.set(TX + 0.42, 0, CAR.obs[1] - 0.55); tam.setYaw(0); tam.play('idle'); tam.rest = 'idle';
    const at = (x, y) => new THREE.Vector3(TX + 0.42 + x, 1.45 + y, CAR.obs[1] - 0.04);
    const circle = t => { const a = Math.min(1, t / 1.6) * Math.PI * 2; return at(Math.cos(a) * 0.09, Math.sin(a) * 0.09); };
    setTimeout(() => { tam.gesture('draw', { dur: 2.0, path: circle }); fog.trace(t => circle(t), 1.6); }, 1500);
    await d.say('Tam', '“You can see the lights of the next district already.” He draws a little circle in the fog on the glass. “What are we going to tell them about Twelve?”', { duration: 6 });
    const c = await d.choose('', [
      { label: '“The truth. That we look after each other.”', detail: 'Build trust with Tam.', fx: () => { S.trust += 2; S.flags.tamTrust = true; } },
      { label: '“Nothing. We tell them nothing.”', detail: 'Keep your guard up. He might have to kill you.', fx: () => { S.flags.guarded = true; } },
      { label: '“Ask him how he’s holding up.”', detail: 'Listen first.', fx: () => { S.trust++; S.flags.listened = true; } },
    ]);
    c.fx();
    await d.shot({ from: [TX + 1.0, 1.5, CAR.obs[1] - 2.4], look: [TX + 0.4, 1.5, CAR.obs[1] - 0.9], duration: 0, fov: 30, handheld: 0.3 });
    if (S.flags.tamTrust) {
      const figures = t => { const k = Math.min(1, t / 1.4); return k < 0.5 ? at(-0.03, -0.05 + k * 0.16) : at(0.03, -0.05 + (k - 0.5) * 0.16); };
      tam.gesture('draw', { dur: 1.8, path: figures }); fog.trace(figures, 1.4, true);
      setTimeout(() => tam.play('talk'), 3000);
      await d.say('Tam', 'He adds two tiny figures inside the circle. “And the bakery dog. He counts as a person.” For the first time today, he laughs.', { duration: 5.5 });
    } else if (S.flags.guarded) {
      const wipe = t => at(-0.15 + Math.min(1, t / 0.8) * 0.3, Math.sin(t * 9) * 0.05);
      setTimeout(() => { tam.gesture('draw', { dur: 1.1, path: wipe }); fog.wipe(0.8); }, 600);
      await d.say('Tam', '“Right.” He wipes the circle away with his sleeve. “Right. Smart.” He doesn’t look at you again.', { duration: 4.5 });
      tam.setYaw(0.4);
    } else {
      // he leans in until his forehead rests on the cold glass
      tam.walkTo([TX + 0.42, CAR.obs[1] - 0.32], { speed: 0.4 }).then(() => { tam.setYaw(0); tam.lookTarget = at(0, -0.4); });
      await d.say('Tam', '“Cold. Tired. Better now.” He leans his head on the glass. “My dad said the train’s the nicest place we’ll ever sleep. He meant it as a joke.”', { duration: 6 });
    }
    await d.say('', 'The lights go by for a long time. Neither of you says the thing you’re both thinking.', { duration: 4.5 });
    audio.music?.stop(4);
    await d.fade(1, 2);
    rearLights.remove(); fog.dispose(); tam.lookTarget = null;
    await d.end();
  }

  async function arrival() {
    // Morning: the mountains, a tunnel, and then the Capitol, all at once.
    setTime('day');
    player.setMode('locked');
    me.halt(); me.play('idle'); me.position.set(TX - 1.0, 0, CAR.obs[0] + 9); me.setYaw(-Math.PI / 2);
    tam.halt(); tam.play('idle'); tam.position.set(TX - 1.0, 0, CAR.obs[0] + 11.0); tam.setYaw(-Math.PI / 2); // each at a pane, not a pier
    const fans = await capitolCrowd();          // built now, revealed at the platform
    fans.show(false);
    d.begin({ letterbox: true });
    await d.shot({ from: [TX + 0.8, 1.6, CAR.obs[0] + 6.5], look: [TX - 3, 1.5, CAR.obs[0] + 11], duration: 4, fov: 40 });
    await d.fade(0, 1);
    await d.say('', 'Morning. Mountains, close enough to touch. The Capitol is on the other side of them.', { duration: 4.5 });
    // the tunnel: darkness, lamps flicking past, the roar
    train.outside.setPhase('tunnel'); setTime('tunnel', 0.6);
    rumble(true, 1.8);
    exterior.visible = true; exterior.position.set(TX, -1.11, 0);
    await d.shot({ from: [TX - 2.25, 1.05, -19.5], look: [TX + 0.15, 1.05, -3], duration: 0, fov: 66, handheld: 0.25 });
    await d.say('', 'The world goes black. Lamps strobe past the window. The noise is a hand pressed over your ears.', { duration: 5 });
    // and out: the city
    exterior.visible = false;
    skyline.position.set(-470, -2.2, -260); skyline.rotation.y = Math.PI / 2;
    renderer.setMood({ exposure: 2.6, bloom: 0.9 }, 0); // stepping out of the dark: dazzled first
    setTime('capitol', 3.5); train.outside.setPhase('city');
    d.setRig({ key: 4, rim: 8, keyColor: 0xfff0e0, rimColor: 0xfff6e6 });
    train.outside.state.target = 22;
    rumble(true, 0.6);
    audio.music?.stop(0.3); audio.music?.reveal(1); // out of the dark, into the music
    await d.shot({ from: [TX + 0.6, 1.6, CAR.obs[0] + 8.0], to: [TX + 0.2, 1.62, CAR.obs[0] + 8.6], look: [TX - 30, 6, CAR.obs[0] + 2], lookTo: [TX - 30, 9, CAR.obs[0] - 4], duration: 9, fov: 40, handheld: 0.3 });
    await d.say('', 'Light. Then glass, and gold, and towers so tall the clouds catch on them. Colours you don’t have names for. Every building looks like it was made yesterday.', { duration: 7 });
    // exterior: the train small against the city
    exterior.visible = true; exterior.position.set(TX, -1.11, 0);
    const flyStart = [TX + 50, 12, -56], flyEnd = [TX + 26, 7, -27];
    await d.shot({ from: flyStart, to: flyEnd, look: [TX - 80, 13, -30], lookTo: [TX - 32, 7, -9], duration: 7, fov: 51 });
    await d.say('Tam', '“Look at them. They’re waving.”', { duration: 3, offscreen: true }); // his voice over the train pulling in
    // the platform: they press against the glass to see you
    train.outside.state.target = 0; train.outside.state.speed = 0; rumble(false);
    skyline.position.set(-420, -2.2, -120);
    platform.group.visible = true; platform.confetti(true); fans.show(true);
    exterior.visible = false;
    audio.setBeds({ crowd: 1, hum: 0.2, room: 0.2 }, 1.5);
    audio.ripple(0.9, 4); audio.cheer(1);
    audio.music?.anthem({ level: 1 }); // the Capitol band strikes up for the arrivals
    flashes(10);
    await d.shot({ from: [TX + 0.9, 1.55, CAR.obs[0] + 7.0], look: [TX - 4, 1.4, CAR.obs[0] + 9.6], duration: 5, fov: 38, handheld: 0.6 });
    await d.say('', 'The platform is packed. Pink hair, green skin, gold-dusted cheeks. They scream your names. They know your names.', { duration: 5.5 });
    tam.play('railCall');
    tam.gesture('reach', { dur: 6, target: new THREE.Vector3(TX - 1.5, 1.62, tam.position.z + 0.1) });
    setTimeout(() => audio.cheer(1, 3), 900);
    await d.say('Tam', 'Tam lifts a hand to the glass. The crowd roars like he’s done something wonderful.', { duration: 4.5 });
    const c = await d.choose('They\'re waiting for you to do something.', [
      { label: 'Wave back and smile', detail: 'Give them what they want. Sponsors are watching.', fx: () => { S.sponsors += 2; S.flags.charmedCapitol = true; me.gesture('wave', { dur: 6 }); for (const f of fans.slice(0, 30)) if (Math.random() < 0.7) setTimeout(() => f.gesture?.('wave', { dur: 4 }), 300 + Math.random() * 900); } },
      { label: 'Step back from the window', detail: 'You won\'t perform for the people who sent you here.', fx: () => { S.flags.refusedCapitol = true; me.walkTo([TX - 0.2, me.position.z]); } },
      { label: 'Press your token to the glass', detail: S.token === 'bird' ? 'Show them the paper bird.' : 'Show them where you\'re from.', fx: () => { S.flags.showedToken = true; S.trust++; S.sponsors++; me.gesture('reach', { dur: 6, target: new THREE.Vector3(TX - 1.5, 1.55, me.position.z) }); } },
    ]);
    c.fx();
    await d.shot({ from: [TX - 6, 1.6, CAR.obs[0] + 9.2], look: [TX - 1.0, 1.5, CAR.obs[0] + 9.4], duration: 4, fov: 34, handheld: 0.6 });
    await d.say('', S.flags.charmedCapitol ? 'You wave. Hundreds of hands wave back. It\'s horribly easy.' : S.flags.refusedCapitol ? 'You step back into the shadow of the carriage. A few of them boo. Most of them think it\'s mysterious. They cheer louder.' : 'You hold it flat against the glass. The ones nearest go quiet, for a second, as if they understood something.', { duration: 5.5 });
    await d.wait(1.5);
    await d.fade(1, 2);
    game.onFrame = null; audio.setTrain(0); rumble(false);
    platform.confetti(false); audio.cheer(0); audio.music?.stop(3);
    d.end();
    for (const f of fans) game.despawn(f);
    fans.cleanup?.();
    await ui.card('Chapter III', 'The Capitol', 'The prep team is waiting. They have a lot of work to do on you.', 4);
    train.root.visible = false; skyline.visible = false;
  }

  // ── helpers ───────────────────────────────────────────────────────────────
  function enterTrain() {
    game.d12.root.visible = false; exterior.visible = false;
    if (game.d12Atmos) { game.tickers.delete(game.d12Atmos.smk.update); game.tickers.delete(game.d12Atmos.dust.update); game.scene.remove(game.d12Atmos.smk.group, game.d12Atmos.dust.points); }
    train.root.visible = true;
    world.occluders = train.occluders;
    game.onFrame = dt => { train.outside.update(dt); platform.update(dt); audio.setTrain(train.outside.state.speed); };
    game.surface = 'carpet';
    for (const a of crew) game.despawn(a);
    crew.length = 0;
    // the train’s lamps are the light indoors; the sun still comes through the windows
    me.halt(); me.position.set(TX - 0.1, 0, SPOTS.myBerth[1] + 0.6);
    for (const a of [tam, mentor, escort]) { if (!game.actors.includes(a)) continue; a.halt(); a.position.set(TX + 1.0, 0, 6 + Math.random() * 4); }
    tam.position.set(TX - 0.48, 0, 12.4); tam.setYaw(-Math.PI / 2); tam.play('foldArms');
    sitNear(mentor, game.scene, TX + 0.78, 33.6); // the side chair by the window
    escort.position.set(TX + 0.74, 0, 24.1); escort.setYaw(Math.PI / 2); escort.play('interact'); // checking the sideboard before dinner
    train.outside.setPhase('country');
    train.outside.state.speed = train.outside.state.target = 46;
  }

  async function setTime(t, ease = 1.5) {
    if (!t) return;
    const sky = { day: 'kloofendal_48d_partly_cloudy_puresky_2k.hdr', dusk: 'aarfontein_dawn_2_2k.hdr', capitol: 'kloofendal_48d_partly_cloudy_puresky_2k.hdr' }[t];
    if (sky) await renderer.setSky(ASSET + 'hdri/' + sky, { intensity: TRAIN_MOOD[t].env, rotation: t === 'dusk' ? 2.4 : 0.6 });
    if (t === 'night' || t === 'tunnel') { game.scene.background = new THREE.Color(t === 'night' ? 0x070a12 : 0x050404); }
    renderer.setMood(TRAIN_MOOD[t], ease);
    if (t === 'night') train.outside.setPhase('night'); else if (t !== 'tunnel' && t !== 'capitol') train.outside.setPhase('country');
  }

  function rumble(on, level = 1) { audio.setBeds({ mine: on ? 0.55 * level : 0, wind: on ? 0.35 * level : 0 }, 2); }

  function flashes(n) {
    const l = new THREE.PointLight(0xffffff, 0, 14, 2); const zone = game.zoneLights([l], new THREE.Vector3(), Infinity);
    let k = 0;
    const iv = setInterval(() => {
      const p = player.position; l.position.set(p.x + (Math.random() - 0.5) * 8, p.y + 2.2, p.z + (Math.random() - 0.2) * 10);
      l.intensity = 40; setTimeout(() => (l.intensity = 0), 70); audio.flash();
      if (++k > n) { clearInterval(iv); setTimeout(() => zone.remove(), 200); }
    }, 260 + Math.random() * 300);
  }

  async function stationCrowd() {
    // Capitol camera crews in their bright clothes, Peacekeepers holding the platform, a few Seam faces behind the fence
    const P = STATION.platform, out = [];
    for (let k = 0; k < 6; k++) {
      const x = P.x0 + 1.0 + rnd() * 3, z = -1 + rnd() * 8;
      const sex = rnd() < 0.5 ? 'f' : 'm';
      const a = await game.spawn({ sex, outfit: 'Peasant', hair: sex === 'f' ? 'Hair_Buns' : 'Hair_Buzzed', cloth: CAPITOL_CLOTH[k % 10], cloth2: CAPITOL_CLOTH[(k + 3) % 10], skin: SKIN[0], hairColor: CAPITOL_HAIR[k % 8] }, x, z, Math.atan2(P.x1 - 1.6 - x, -4 - z));
      a.position.y = P.top; out.push(a);
      // every other crew member works a camera on a tripod beside them (not floating at shoulder height)
      if (k % 2 === 0) { const cam = await built('broadcast_camera'); cam.position.set(x + 0.55, P.top, z - 0.35); cam.rotation.y = a.yaw + Math.PI; game.scene.add(cam); a.cam = cam; }
    }
    for (let k = 0; k < 4; k++) { const a = await game.spawn(game.peacekeeper(rnd), P.x0 + 0.8, -10 + k * 5, Math.PI / 2); a.position.y = P.top; out.push(a); }
    return out;
  }

  /**
   * The Capitol platform crowd. The most-watched broadcast in Panem: the platform is packed wall to wall,
   * the gallery above is full, and they have made signs. The front rows are fully animated people;
   * everyone behind them is a baked crowd so there can be hundreds.
   */
  async function capitolCrowd() {
    const out = [], focusZ = CAR.obs[0] + 9, low = renderer.quality === 'low', mid = renderer.quality === 'medium';
    const capitolSpec = (sex, k) => ({ sex, outfit: rnd() < 0.65 ? 'Peasant' : 'Ranger', hair: sex === 'f' ? ['Hair_Buns', 'Hair_Long', 'Hair_BuzzedFemale'][(rnd() * 3) | 0] : ['Hair_Buzzed', 'Hair_SimpleParted', 'Hair_Beard'][(rnd() * 3) | 0],
      cloth: CAPITOL_CLOTH[(rnd() * 10) | 0], cloth2: CAPITOL_CLOTH[(rnd() * 10) | 0], skin: SKIN[[0, 1, 5, 2][(rnd() * 4) | 0]], hairColor: CAPITOL_HAIR[(rnd() * 8) | 0], scale: 0.95 + rnd() * 0.1, lod: 0.6 });
    // front row: real people pressed against the barrier along the observation car
    for (let k = 0; k < (low ? 16 : mid ? 26 : 36); k++) {
      const z = focusZ - 16 + k * (32 / (low ? 16 : 36)) + (rnd() - 0.5) * 0.5, x = -4.85 - rnd() * 0.7;
      const a = await game.spawn(capitolSpec(rnd() < 0.55 ? 'f' : 'm', k), TX + x, z, Math.PI / 2);
      a.play(['railCall', 'yes', 'rail', 'railCall'][(rnd() * 4) | 0], 0.2); a.timeScale = 0.85 + rnd() * 0.5; a.mixer.timeScale = a.timeScale;
      out.push(a);
    }
    // everyone else: packed in behind, densest where the tributes are, and up in the gallery
    const templates = [];
    for (const sex of ['f', 'm']) for (const outfit of ['Peasant', 'Ranger']) for (const [clip, t] of [['railCall', 0.25], ['yes', 0.45], ['idle', 0.3]]) {
      templates.push({ spec: { sex, outfit, hair: sex === 'f' ? (outfit === 'Peasant' ? 'Hair_Buns' : 'Hair_Long') : (outfit === 'Peasant' ? 'Hair_SimpleParted' : 'Hair_Buzzed'), cloth: 0xffffff }, clip, t });
    }
    const people = [], spacing = low ? 0.75 : mid ? 0.66 : 0.58; // still packed wall to wall, just fewer polygons on integrated graphics
    const add = (x, y, z) => people.push({ x: TX + x + (rnd() - 0.5) * 0.22, y, z: z + (rnd() - 0.5) * 0.22, yaw: Math.PI / 2 + (rnd() - 0.5) * 0.6,
      template: (rnd() * templates.length) | 0, cloth: CAPITOL_CLOTH[(rnd() * 10) | 0], skin: SKIN[[0, 1, 5, 2, 3][(rnd() * 5) | 0]], hair: CAPITOL_HAIR[(rnd() * 8) | 0], scale: 0.93 + rnd() * 0.12, energy: 0.6 + rnd() * 0.8 });
    for (let x = -6.2; x > -15.3; x -= spacing) for (let z = -14; z < 74; z += spacing) {
      const near = Math.abs(z - focusZ) < 26;
      if (rnd() < (near ? 0.9 : 0.4)) add(x, 0, z);
    }
    for (let x = -15.9; x > -17.8; x -= spacing) for (let z = -12; z < 72; z += spacing) if (rnd() < 0.7) add(x, 4.0, z);
    const baked = await bakedCrowd(templates, people, { detail: low ? 0.05 : mid ? 0.07 : 0.09 });
    game.scene.add(baked.group);
    // Capitol plumes and tall hats on a third of the heads
    const plumeItems = people.filter(() => rnd() < 0.33);
    const plumes = new THREE.InstancedMesh(new THREE.ConeGeometry(0.09, 0.55, 6).translate(0, 0.27, 0), flat(0xffffff, { roughness: 0.7 }), plumeItems.length);
    plumeItems.forEach((p, i) => plumes.setColorAt(i, new THREE.Color(CAPITOL_HAIR[(rnd() * 8) | 0])));
    game.scene.add(plumes);
    // signs
    const texts = [`WE ♥\n${first.toUpperCase()}`, 'TAM!!!', 'DISTRICT\n12', 'MAY THE ODDS\n♥ ♥ ♥', `${first.toUpperCase()}\n+ TAM`, '♥ ♥ ♥', 'TWELVE\nTWELVE!', 'WELCOME\nTRIBUTES'];
    const signItems = people.filter(p => p.y === 0 && rnd() < 0.12).map(p => ({ x: p.x + 0.12, y: 2.15 * p.scale, z: p.z, yaw: Math.PI / 2, sign: (rnd() * texts.length) | 0 }));
    const signs = placards(texts, signItems); game.scene.add(signs.group);
    const m4 = new THREE.Matrix4(); let time = 0;
    const tick = dt => {
      time += dt; baked.update(dt, 1);
      plumeItems.forEach((p, i) => { const b = Math.max(0, Math.sin(time * (5 + (p.phase % 2)) + p.phase)) * 0.09 * p.energy; m4.makeTranslation(p.x, p.y + 1.72 * p.scale + b, p.z); plumes.setMatrixAt(i, m4); });
      plumes.instanceMatrix.needsUpdate = true; signs.update(dt);
    };
    platform.tickers.push(tick);
    out.cleanup = () => { game.scene.remove(baked.group, plumes, signs.group); platform.tickers.length = 0; };
    out.show = on => { for (const a of out) a.object.visible = on; baked.group.visible = plumes.visible = signs.group.visible = on; };
    return out;
  }

  /**
   * Breath-fog on the rear window: a soft grey veil on a canvas. trace() clears a line along a path as a finger
   * draws it; wipe() clears a smeared band, as a sleeve would.
   */
  function foggedPane(x, y, z) {
    const N = 256, S2 = 0.42, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
    const grd = g.createRadialGradient(N / 2, N / 2, 10, N / 2, N / 2, N / 2); grd.addColorStop(0, 'rgba(160,172,180,0.34)'); grd.addColorStop(0.7, 'rgba(160,172,180,0.22)'); grd.addColorStop(1, 'rgba(160,172,180,0)');
    g.fillStyle = grd; g.fillRect(0, 0, N, N);
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.12})`; g.fillRect(Math.random() * N, Math.random() * N, 1 + Math.random() * 2, 1 + Math.random() * 2); }
    const tex = new THREE.CanvasTexture(c);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(S2, S2), new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.9 }));
    pane.position.set(x, y, z); pane.rotation.y = Math.PI; game.scene.add(pane);
    const toPx = p => [N / 2 - ((p.x - x) / S2) * N, N / 2 - ((p.y - y) / S2) * N];
    const run = (fn, secs, onDone) => { let t = 0; const f = dt => { t += dt; fn(Math.min(t, secs)); tex.needsUpdate = true; if (t >= secs) { game.tickers.delete(f); onDone?.(); } }; game.tickers.add(f); };
    let last = null;
    return {
      trace(path, secs, lift = false) {
        last = null; g.globalCompositeOperation = 'destination-out'; g.lineCap = 'round'; g.lineWidth = 7;
        run(t => { const [px, py] = toPx(path(t)); if (last && !(lift && Math.hypot(px - last[0], py - last[1]) > 20)) { g.beginPath(); g.moveTo(...last); g.lineTo(px, py); g.stroke(); } last = [px, py]; }, secs, () => (g.globalCompositeOperation = 'source-over'));
      },
      wipe(secs) { g.globalCompositeOperation = 'destination-out'; run(t => { const k = t / secs; g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, N * 0.3, N * k, N * 0.4); }, secs, () => (g.globalCompositeOperation = 'source-over')); },
      dispose() { game.scene.remove(pane); tex.dispose(); },
    };
  }

  /** The recap studio: a small lit set far from everything, where each district’s tribute stands for the camera. */
  async function buildStudio() {
    const SX = 5000, g = new THREE.Group(); g.position.set(SX, 0, 0); game.scene.add(g);
    const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), new THREE.MeshStandardMaterial({ color: 0x3a3f4a, roughness: 0.9 })); backdrop.position.set(0, 4, -3); g.add(backdrop);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 10).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.8 })); g.add(floor);
    const key = new THREE.SpotLight(0xfff0dc, 28, 20, 0.5, 0.5, 1.5); key.position.set(3, 5, 5); key.target.position.set(0, 1.4, 0); g.add(key, key.target);
    const rim = new THREE.SpotLight(0xa8c4ff, 22, 20, 0.6, 0.5, 1.5); rim.position.set(-3, 4, -2.5); rim.target.position.set(0, 1.5, 0); g.add(rim, rim.target);
    g.updateMatrixWorld(true); const studioLights = game.zoneLights([key, rim], new THREE.Vector3(), Infinity); // lit for the feed camera wherever you are
    const tributes = [
      { district: 1, spec: { sex: 'm', outfit: 'Ranger', hair: 'Hair_SimpleParted', cloth: 0xc8c2b4, skin: SKIN[0], hairColor: HAIR[6], scale: 1.08 }, bg: 0x6a5a3a, anim: 'foldArms', line: 'Marcus Vey, eighteen. He volunteers before the escort finishes reading the name. He’s grinning.', mentor: '“Careers. One, Two and Four. Trained since they could walk. They volunteer, they team up, and they hunt.”' },
      { district: 2, spec: { sex: 'f', outfit: 'Ranger', hair: 'Hair_BuzzedFemale', cloth: 0x6b6f75, skin: SKIN[1], hairColor: HAIR[0], scale: 1.04 }, bg: 0x4a4e58, anim: 'idle', line: 'Cassia Rhen, eighteen. A volunteer. She doesn’t smile at the crowd. She looks at the camera like it owes her something.', mentor: '“That one. Watch that one.”' },
      { district: 4, spec: { sex: 'f', outfit: 'Peasant', hair: 'Hair_Long', cloth: 0x3f7a86, skin: SKIN[3], hairColor: HAIR[2] }, bg: 0x2d5a63, anim: 'yes', line: 'Nerissa Kade, seventeen. A volunteer. She waves to the crowd like she’s already won.' },
      { district: 5, spec: { sex: 'f', outfit: 'Peasant', hair: 'Hair_Buns', cloth: 0x8a6a3a, skin: SKIN[0], hairColor: 0xa04a22, scale: 0.92 }, bg: 0x5a4a32, anim: 'idle', line: 'Ivy Sorrel, fifteen. Small, quick eyes. She doesn’t look at the stage once; she’s looking at the exits.', mentor: '“Clever ones are worse than strong ones. Strong ones you can see coming.”' },
      { district: 7, spec: { sex: 'm', outfit: 'Peasant', hair: 'Hair_Beard', cloth: 0x4a5a3a, skin: SKIN[2], hairColor: HAIR[3], scale: 1.06 }, bg: 0x3a4a2a, anim: 'foldArms', line: 'Birch Calloway, eighteen. A lumber district boy with an axe-callused grip. He doesn’t look scared. He looks angry.' },
      { district: 11, spec: { sex: 'f', outfit: 'Peasant', hair: 'Hair_Buns', cloth: 0x7a6a4a, skin: SKIN[4], hairColor: HAIR[0], scale: 0.76 }, bg: 0x4a4a2a, anim: 'idle', line: 'Linnet Ashe, twelve. The smallest of all of them. When her name is called, nobody in Eleven moves. Then the whole district does, very quietly.', mentor: '“Twelve years old.” He doesn’t say anything else.' },
      { district: 11, spec: { sex: 'm', outfit: 'Ranger', hair: 'Hair_Buzzed', cloth: 0x5a4a32, skin: SKIN[4], hairColor: HAIR[0], scale: 1.14 }, bg: 0x4a4a2a, anim: 'foldArms', line: 'Thane Oduya, eighteen. Enormous. The Careers will want him. He doesn’t look like he wants them.' },
    ];
    let current = null;
    const unshadow = a => a.object.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    const show = async t => {
      if (current) game.despawn(current);
      backdrop.material.color.set(t.bg);
      current = await game.spawn({ ...t.spec, hero: true }, SX, 0, 0); current.play(t.anim); unshadow(current);
      game.setFeed([SX + 0.4, 1.55, 2.6], [SX, 1.35 * (t.spec.scale ?? 1), 0], 30);
      bindScreen();
    };
    const showSelf = async () => {
      if (current) game.despawn(current);
      backdrop.material.color.set(0x3a3a3a);
      current = await game.spawn({ hero: true, sex: 'f', outfit: 'Peasant', hair: 'Hair_Long', cloth: 0x4f6f99, cloth2: 0x2b3a52, skin: SKIN[2], hairColor: HAIR[1], scale: 0.97 }, SX, 0, 0); unshadow(current);
      game.setFeed([SX + 0.4, 1.5, 2.4], [SX, 1.35, 0], 28);
      bindScreen();
    };
    const bindScreen = () => {
      if (!game.tv.rt) game.renderFeed(renderer, [train.screen]);
      train.screen.material = new THREE.MeshBasicMaterial({ map: game.tv.rt.texture }); game.tvScreens = [train.screen];
    };
    return { tributes, show, showSelf, dispose: () => { if (current) game.despawn(current); game.scene.remove(g); studioLights.remove(); } };
  }
}
