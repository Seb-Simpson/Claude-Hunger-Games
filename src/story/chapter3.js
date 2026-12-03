import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { prop, built, builtInstances, flat, seat, hang, loadGLTF, painting } from '../engine/assets.js';
import { sitOn, sitNear, solidFor } from '../engine/furniture.js';
import { flameCape } from '../engine/fire.js';
import { SKIN, HAIR, recolourCloth } from '../engine/people.js';
import { bakedCrowd, placards } from '../engine/crowd.js';
import { buildSkyline, CAPITOL_CLOTH, CAPITOL_HAIR } from '../world/capitol.js';
import { scatter } from '../world/builders.js';
import { TRAIN_MOOD } from './chapter2.js';
import { LoadingScreen } from '../ui/loading.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

/**
 * Chapter III: The Capitol (part one).
 *   remake     the Remake Centre: the prep team, the stylist, and what you'll wear tonight
 *   parade     the Tribute Parade down the City Circle at dusk; the President's welcome
 *   apartment  the District 12 floor of the Training Center; dinner, and a plan for training
 *
 * Logic Pass:
 *   - the Capitol is shown through what it does to you: it scrubs you, dresses you and parades you, and the city
 *     cheers. Nothing it does is cruel on its face, which is the point.
 *   - every line that describes an action is either acted (walks, turns, nods, raised hands, waving) or kept
 *     off-camera (the prep team's work happens in close-ups on your face, not mimed with empty hands).
 *   - the sets have reasons: a salon with a mirror wall and a ring light; an avenue built for a parade, with stands
 *     and screens; an apartment that is all glass toward the city because the city wants to see in.
 */
const CX = 8000;                          // Chapter III's sets stand far from Chapters I and II
const REMAKE = new THREE.Vector3(CX, 0, 0);
const AVE = new THREE.Vector3(CX + 400, 0, 0);
export const APT = new THREE.Vector3(CX - 300, 0, 0);
const ASSET = import.meta.env.BASE_URL + 'assets/';

export const MOOD = {
  // clinical: white light from everywhere, skin too smooth, colours just past natural
  remake: { fog: [0xf4eef2, 40, 200], sun: [0xffffff, 0.5], sunDir: [0.2, 0.9, 0.3], env: 0.5, bg: 1, exposure: 0.95, saturation: 1.2, contrast: 1.1, vignette: 0.22, bloom: 0.12,
    lift: [0.02, 0.016, 0.022], gain: [1.03, 1.0, 1.04], shadowTint: [0.0, 0.0, 0.01], highlightTint: [0.03, 0.012, 0.03], bleach: 0, grain: 0.01, haze: 0xf4eef2, hazeDensity: 0.00003, rays: 0, scatter: 0.04 },
  // the parade at dusk: a candy sunset, gold and pink, everything glowing
  parade: { ...TRAIN_MOOD.capitol, fog: [0xd890b0, 350, 2200], sun: [0xffb08a, 2.3], sunDir: [0.95, 0.3, -0.08], env: 0.55, exposure: 0.76, saturation: 1.5, contrast: 1.22, bloom: 0.06, bg: 0.9, lift: [0.0, -0.004, 0.008], highlightTint: [0.03, 0.008, 0.02], haze: 0xe8a8c8, hazeDensity: 0.00002, hazeHeight: -10, hazeFalloff: 0.01, rays: 0, scatter: 0.05 },
  // night in the apartment: the room warm and dim, the city outside burning with light
  night: { ...TRAIN_MOOD.night, exposure: 1.1, saturation: 1.25, bloom: 0.3, fog: [0x140c1c, 200, 2400], haze: 0x1a1024, hazeDensity: 0.0002, scatter: 0.1 },
};

/** Districts' parade costumes, each after its industry (District 12 is yours to choose). */
const COSTUMES = [[0xf2d58a, 0xffffff], [0x8a8f96, 0x5d6168], [0x2ec4c9, 0x1b6f8a], [0x2a7fd4, 0x9fe3ff], [0xffe14a, 0x2a2a2a], [0xc9ced6, 0x7e858f],
  [0x3f8a3a, 0x7a5a32], [0x9b4dff, 0xff7ad9], [0xe8c776, 0x9a7b3a], [0x8a5a32, 0xe8d6b8], [0x6f8a3a, 0xc9b27a]];

const CH = 'ch3:';
export async function chapterThree(game, cast = {}, { skipTo, setsOnly } = {}) {
  const { director: d, ui, audio, world, renderer, player } = game;
  const S = game.state, first = S.name.split(' ')[0];
  const rnd = scatter(1, () => {}, 73);
  const low = renderer.quality === 'low', mid = renderer.quality === 'medium';

  // ── Cast ─────────────────────────────────────────────────────────────────
  let { me, tam, mentor, escort } = cast;
  if (!me) {
    me = await game.spawn({ hero: true, sex: 'f', outfit: 'Peasant', hair: 'Hair_Long', cloth: 0x4f6f99, cloth2: 0x2b3a52, skin: SKIN[2], hairColor: HAIR[1], scale: 0.97 }, 0, 0);
    game.actors = game.actors.filter(a => a !== me); player.actor = me;
    tam = await game.spawn({ hero: true, sex: 'm', outfit: 'Peasant', hair: 'Hair_SimpleParted', cloth: 0x5c5a52, cloth2: 0x3f4240, skin: SKIN[2], hairColor: HAIR[0], scale: 1.02 }, 0, 0);
    mentor = await game.spawn({ hero: true, sex: 'm', outfit: 'Peasant', hair: 'Hair_Beard', cloth: 0x3e3a34, cloth2: 0x2c2a27, skin: SKIN[1], hairColor: HAIR[3] }, 0, 0);
    escort = await game.spawn({ hero: true, sex: 'f', outfit: 'Peasant', hair: 'Hair_Buns', cloth: 0xd23d8e, cloth2: 0xb02d78, skin: SKIN[0], hairColor: 0xe07ab8 }, 0, 0);
  }
  for (const a of [tam, mentor, escort]) if (!game.actors.includes(a)) game.actors.push(a);
  tam.name = 'Tam'; const MENTOR = mentor.name || 'Corwin Ashby', ESCORT = escort.name || 'Livia Sheen';
  for (const a of [me, tam, mentor, escort]) { a.halt(); a.fixedY = false; a.gesture(null); a.lookTarget = null; }
  // anything left over from Chapter II goes dark; Chapter III lives at CX
  for (const name of ['train', 'district12', 'capitolPlatform']) { const o = game.scene.getObjectByName(name); if (o) o.visible = false; }
  if (game.d12?.root) game.d12.root.visible = false;

  const STYLIST = 'Orrin Vale', PREP = ['Pell', 'Silka', 'Dorrit'];

  // ── Build the sets (behind the chapter card) ──────────────────────────────
  ui.hint(''); ui.objective('', '');
  // arriving from Chapter II, the sets load behind their own loading screen; jumping straight here, main's is up
  const ls = game.loading ? null : new LoadingScreen(ASSET);
  if (ls) { ls.show(); game.loadProgress = (p, s) => ls.set(p, s); }
  const sets = await buildSets(setsOnly);
  game.ch3 = sets; // handle for test probes (tools/qa/probe.cjs)
  if (setsOnly) { if (ls) game.loadProgress = null; ls?.hide(); return { me, tam, mentor, escort, sets }; } // Chapter IV borrows the twelfth floor
  game.loading = false; game.onLoaded?.(); ls?.hide();

  const scenes = { remake, parade, apartment };
  const order = Object.keys(scenes);
  let i = Math.max(0, order.indexOf(skipTo || 'remake'));
  for (; i < order.length; i++) { game.sceneId = CH + order[i]; await scenes[order[i]](); }
  return { me, tam, mentor, escort, sets };

  // ══════════════════════════════════════════════════════════════════════════
  async function remake() {
    // The Remake Centre. They scrub you raw, strip every hair, buff your nails, and talk the whole time.
    setMood('remake', 'bell_park_dawn_2k.hdr', 0.6);
    audio.setBeds({ room: 0.8, hum: 0.25, wind: 0, crowd: 0, mine: 0, birds: 0 }, 1);
    audio.music?.stop(0.5);
    const R = REMAKE, chair = sets.chair;
    sets.mirror.visible = true;
    recolourCloth(me.object, 0xf4f1ec, 0xefebe4); // a white robe
    sitOn(me, chair); // in the styling chair, facing the mirror
    player.setMode('locked');
    const prep = sets.prep;
    prep.forEach((a, k) => { a.position.set(R.x + [-0.72, 0.78, 0.35][k], 0, R.z + [-1.2, -1.05, -0.3][k]); a.face(me.position.x, me.position.z); a.play(k === 1 ? 'talk' : 'idle'); a.lookTarget = me.position.clone().setY(1.25); });
    d.begin({ letterbox: true });
    renderer.grade.uniforms.fade.value = 1;
    // from the mirror: your face, scrubbed raw, the prep team crowding behind
    d.shot({ from: [R.x + 1.25, 1.62, R.z - 2.82], to: [R.x + 1.14, 1.56, R.z - 2.73], look: [R.x, 1.18, R.z - 1.1], duration: 8, fov: 58 });
    await d.fade(0, 2.5);
    await d.say('', 'Three hours of scrubbing, stripping, buffing. Every hair below your eyebrows, gone. Your nails filed into perfect ovals.', { duration: 5.5 });
    await d.shot({ from: [R.x + 2.1, 1.6, R.z - 0.1], look: [R.x - 0.1, 1.2, R.z - 1.8], duration: 5, to: [R.x + 1.95, 1.55, R.z - 0.25], fov: 46, handheld: 0.3 });
    await d.say(PREP[1], '“Oh, the eyebrows. When did you last— no, don’t tell me. We’ll fix it. We fix everything.”', { duration: 4.5 });
    await d.say(PREP[0], '“She’s practically a person now!” They all laugh. They talk over you like you’re a chair they’re reupholstering.', { duration: 5 });
    // the stylist: they leave as he comes in, and he's the first person here who looks you in the eye
    prep.forEach((a, k) => { a.lookTarget = null; a.walkTo([[R.x + 1.7, R.z + 0.6], [R.x + 2.6, R.z + 1.4], [R.x + 4.1, R.z + 1.4], [R.x + 4.1, R.z + 4.6 + k * 0.5]], { speed: 1.2 + k * 0.1 }); });
    const st = sets.stylist; st.position.set(R.x + 4.1, 0, R.z + 4.4); st.setYaw(Math.PI);
    d.wait(1.8).then(() => st.walkTo([[R.x + 4.1, R.z + 1.4], [R.x + 2.4, R.z + 1.4], [R.x + 1.0, R.z - 0.95]], { speed: 0.9 })).then(() => { st.face(me.position.x, me.position.z); st.lookTarget = me.position.clone().setY(1.2); });
    await d.shot({ from: [R.x - 1.5, 1.4, R.z - 2.1], look: [R.x + 2.8, 1.4, R.z + 1.2], duration: 6, fov: 44 });
    await d.say('', 'The prep team leaves in a cloud of perfume. The man who comes in is dressed in plain black. His only decoration is a thin line of gold around his eyes.', { duration: 6 });
    await d.shot({ from: [R.x + 0.3, 1.45, R.z - 2.2], look: [R.x + 1.0, 1.58, R.z - 0.95], duration: 0, fov: 36, handheld: 0.2 });
    st.play('talk');
    await d.say(STYLIST, `“I’m ${STYLIST}. I asked for District 12.” A pause. “Nobody else did. I wanted to know what I could do with that.”`, { duration: 5.5 });
    await d.say(STYLIST, '“Tonight is the parade. Every tribute rides through the City Circle, and Panem decides who you are in about four seconds. So. Who are you?”', { duration: 6 });
    const c = await d.choose('What will they see?', [
      { label: 'Coal, burning', detail: 'Something from home: let them watch it catch fire.', fx: () => { S.costume = 'ember'; S.sponsors += 2; } },
      { label: 'Gold, like them', detail: 'Make me look like I belong here. Give them what they want.', fx: () => { S.costume = 'gilded'; S.sponsors++; } },
      { label: 'Plain and honest', detail: 'Dress me like I’m from Twelve. Let them see what they took.', fx: () => { S.costume = 'miner'; S.trust++; } },
    ]);
    c.fx();
    st.play('idle');
    await d.say(STYLIST, { ember: '“Fire.” He almost smiles. “Synthetic flame. It won’t burn you. You’ll be the only thing on that avenue anyone remembers.”', gilded: '“Then we’ll make you shine brighter than they do. Be careful: the Capitol loves what it recognises, and forgets it by morning.”', miner: '“Brave.” He studies you. “They’ll call it dull. The districts won’t.”' }[S.costume], { duration: 5.5 });
    await d.fade(1, 1.5);
    for (const a of prep) a.object.visible = false;
    sets.mirror.visible = false;
    d.end();
  }

  async function parade() {
    // The Tribute Parade: twelve chariots down the City Circle at dusk, the crowd in the stands, the President waiting.
    const A = AVE;
    setMood('parade', 'aarfontein_dawn_2_2k.hdr', 2.4);
    sets.skyline.position.set(A.x, -12, A.z - 360); sets.skyline.rotation.y = 0; sets.cityLights.visible = false; sets.skyline.userData.setNight(false);
    audio.setBeds({ room: 0, hum: 0, wind: 0.2, crowd: 0.9 }, 1.5);
    S.costume ??= 'ember'; // straight into the parade (no Remake Centre): the stylist's fire
    const costume = { ember: [0x1a1512, 0x0d0b0a], gilded: [0xe2b24c, 0xb08a2a], miner: [0x4a4a46, 0x2b2b2a] }[S.costume || 'ember'];
    recolourCloth(me.object, ...costume); recolourCloth(tam.object, ...costume);
    const ours = sets.chariots.at(-1);
    for (const [a, dx] of [[me, -0.32], [tam, 0.32]]) { a.halt(); a.fixedY = true; a.play('idle'); a.rest = 'idle'; ours.riders.push([a, dx]); }
    me.setYaw(Math.PI); tam.setYaw(Math.PI);
    // the ember costume: capes of real flame from both your shoulders, a crown of it, sparks thrown off behind
    const capes = S.costume === 'ember' ? [me, tam].map(a => flameCape(a, { scene: game.scene })) : [];
    const glow = capes.length ? new THREE.PointLight(0xff7a2a, 6, 7, 2) : null; const glowZone = glow && game.zoneLights([glow], new THREE.Vector3(), Infinity);
    sets.resetChariots();
    game.tv.on = true; game.tvScreens = sets.screens;
    game.tv.record = { frames: [], max: 48, every: 3 }; // tonight's recap on the apartment screen is this broadcast
    audio.music?.stop(0.2);
    d.begin({ letterbox: true, broadcast: true, sting: false });
    d.setBroadcast(true, { tag: 'Tribute Parade', title: 'The City Circle', sub: 'Live · the 74th Hunger Games' });
    audio.music?.anthem({ level: 1.1, bars: 16 });
    // the stands from above: the whole city has come
    d.shot({ from: [A.x + 7, 19, A.z - 70], to: [A.x + 5, 16, A.z - 92], look: [A.x, 3, A.z - 170], duration: 9, fov: 50 });
    renderer.grade.uniforms.fade.value = 1;
    await d.fade(0, 1.5);
    let broadcastTime = 0;
    const roll = dt => {
      broadcastTime += dt;
      sets.driveChariots(dt);
      for (const c of capes) c.update(dt, ours.v, game.camera);
      const p = ours.group.position;
      if (glow) { glow.position.set(p.x, 2.0, p.z + 0.3); glow.intensity = 4 + Math.sin(performance.now() * 0.021) * 1.2 + Math.random() * 1.2; }
      const district = Math.floor(broadcastTime / 2.4) % sets.chariots.length;
      const shot = sets.chariots[district].group.position;
      game.tv.record.district = district;
      game.setFeed([shot.x + 2.2, 2.3, shot.z - 4.5], [shot.x, 1.55, shot.z], 34);
    };
    game.tickers.add(roll);
    audio.cheer(0.8, 4);
    await d.say('', 'The City Circle. Stands twenty rows deep, and every seat filled. The noise arrives before the light does.', { duration: 5 });
    // on the chariot with you
    // the camera rides alongside for as long as the line lasts (a follow that ends early leaves an empty frame)
    d.follow(() => ours.group.position.clone(), [1.6, 1.9, -2.8], { duration: 9, fov: 38, lookOffset: [0, 1.5, 0], handheld: 0.5 });
    await d.wait(1.5);
    await d.say('', { ember: 'The flames catch as the horses pull out. Not real fire, but it moves like it. The crowd sees you, and the noise doubles.', gilded: 'Gold catches the last of the sun. The crowd shrieks at the shine of it, the way they shriek at everything.', miner: 'Grey cloth and a miner’s collar, in a parade of feathers and sequins. A ripple goes through the stands: confusion, then attention.' }[S.costume || 'ember'], { duration: 5.5 });
    // your face on the giant screens
    await d.shot({ from: [A.x - 7, 7, A.z - 150], look: [A.x + 16, 15.5, A.z - 186], duration: 4, fov: 42 });
    await d.say('', 'And there you are, ten metres tall on the screens, smaller and paler than you thought.', { duration: 4 });
    const ch = await d.choose('The cameras find you. Tam glances over.', [
      { label: 'Take Tam’s hand and lift it high', detail: 'Two from Twelve, together. The Capitol loves a pair.', fx: () => { S.flags.raisedHands = true; S.sponsors += 2; S.trust++; } },
      { label: 'Wave to the stands', detail: 'Smile. Work for it. Sponsors are watching.', fx: () => { S.flags.wavedParade = true; S.sponsors++; } },
      { label: 'Stand still, chin up, eyes front', detail: 'Give them nothing they can use.', fx: () => { S.flags.stoicParade = true; S.trust++; } },
    ]);
    ch.fx();
    if (S.flags.raisedHands) { me.gesture('raiseHand', { dur: 9 }); tam.gesture('raiseHand', { dur: 9 }); }
    else if (S.flags.wavedParade) me.gesture('wave', { dur: 8 });
    for (const f of sets.cheerers) if (rnd() < 0.5) setTimeout(() => f.gesture?.('wave', { dur: 3 + rnd() * 3 }), 500 + rnd() * 2500);
    audio.cheer(1, 5);
    d.follow(() => ours.group.position.clone(), [-1.8, 1.7, -3.2], { duration: 9, fov: 34, lookOffset: [0, 1.6, 0], handheld: 0.6 });
    await d.wait(1.5);
    await d.say('', S.flags.raisedHands ? 'You find his hand and lift it. The roar is a physical thing: it hits your chest like heat from a furnace.' : S.flags.wavedParade ? 'You wave. A thousand hands wave back, and somebody throws a rose that lands at your feet.' : 'You stand like you’re waiting for a shift whistle. The cameras can’t get anything out of you, and they keep trying.', { duration: 5.5 });
    // the President's balcony
    await new Promise(res => { const f = () => { if (sets.parked()) { game.tickers.delete(f); res(); } }; game.tickers.add(f); });
    audio.music?.stop(2); audio.cheer(0.4, 2);
    const pres = sets.president;
    await d.shot({ from: [A.x + 2.4, 14.6, A.z - 293], to: [A.x + 1.8, 14.9, A.z - 295], look: [A.x, 15.6, A.z - 302.5], duration: 5, fov: 30 });
    pres.play('talk');
    await d.say('President Snow', '“Welcome. Welcome, tributes. We salute your courage, and your sacrifice.”', { duration: 4.5 });
    await d.shot({ from: [A.x - 1.5, 15.9, A.z - 298.5], look: [A.x, 15.7, A.z - 302.5], duration: 0, fov: 26 });
    await d.say('President Snow', '“And we wish you, all of you: happy Hunger Games.” He smiles. His mouth is very red, and his eyes don’t move at all.', { duration: 6 });
    pres.play('idle');
    audio.music?.sting(1.1); audio.cheer(1, 4);
    await d.wait(2);
    await d.fade(1, 2);
    game.tickers.delete(roll); for (const c of capes) c.dispose(); glowZone?.remove(); game.tv.on = false;
    d.end();
  }

  async function apartment() {
    // The Training Center: the District 12 floor. Glass toward the city, because the city likes to look in.
    const P = APT;
    setMood('night', null, 2);
    game.scene.background = new THREE.Color(0x0d0816);
    sets.skyline.rotation.y = 0;
    audio.setBeds({ crowd: 0, room: 0.7, hum: 0.35, wind: 0.05 }, 2);
    // the wall screen plays tonight's recap: the parade as the Capitol broadcast it (recorded from the live feed)
    const stopReel = sets.recordedReel();
    game.tv.record = null; game.tv.on = false;
    audio.music?.stop(0.8);
    for (const a of [me, tam]) { a.fixedY = false; a.gesture(null); }
    recolourCloth(me.object, 0x2f3a52, 0x1f2638); recolourCloth(tam.object, 0x3a3f46, 0x25282d); // evening clothes from the stylist
    // the lift: you arrive in it with Tam and the escort; the doors part on the twelfth floor
    sets.skyline.position.set(P.x, -45, P.z - 240); sets.cityLights.visible = true; sets.skyline.userData.setNight(true); // forty-odd metres up, the city below
    me.halt(); me.position.set(P.x + 7.55, 0, P.z + 1.25); me.setYaw(-Math.PI / 2);
    tam.halt(); tam.position.set(P.x + 7.55, 0, P.z + 1.85); tam.setYaw(-Math.PI / 2);
    escort.halt(); escort.position.set(P.x + 8.3, 0, P.z + 1.55); escort.setYaw(-Math.PI / 2); escort.play('idle');
    mentor.halt(); mentor.position.set(P.x - 2.0, 0, P.z - 3.7); mentor.setYaw(Math.PI); mentor.play('idle'); mentor.rest = 'idle'; // at the glass, looking down at the city
    const st = sets.stylist; st.halt(); st.position.set(P.x + 0.9, 0, P.z + 1.4); st.setYaw(-0.6);
    player.setMode('locked');
    d.begin({ letterbox: true });
    // inside the car behind your shoulder, the gold doors shut in front of you
    await d.shot({ from: [P.x + 8.65, 1.7, P.z + 1.0], look: [P.x + 6.4, 1.5, P.z + 1.6], duration: 0, fov: 50 });
    renderer.grade.uniforms.fade.value = 1;
    await d.fade(0, 1.2);
    audio.sfx('ding', 0.8);
    await d.say('', 'The lift doesn’t stop until the very top. Twelve floors up, a chime, and the doors slide apart.', { duration: 4 });
    sets.openLift(1);
    await d.wait(1.4);
    d.shot({ from: [P.x + 8.6, 1.7, P.z + 1.2], to: [P.x + 6.4, 1.7, P.z + 1.9], look: [P.x - 4.0, 1.3, P.z - 2.2], duration: 6, fov: 54 });
    me.walkTo([[P.x + 6.0, P.z + 1.5]], { speed: 1.0 }).then(() => me.setYaw(-Math.PI / 2));
    tam.walkTo([[P.x + 5.4, P.z + 2.3]], { speed: 1.0 }).then(() => tam.setYaw(-Math.PI / 2 - 0.4));
    escort.walkTo([[P.x + 2.6, P.z + 0.5]], { speed: 1.2 }).then(() => { escort.setYaw(-Math.PI / 2); escort.play('talk'); });
    await d.say('', 'One whole wall is glass, and on the other side of it the Capitol is lit like a cake on fire. The street is so far down the cars are sparks.', { duration: 6 });
    sets.openLift(0);
    await d.say(ESCORT, '“Our floor! Twelve gets the top. It’s the only advantage of being last, darling.”', { duration: 4 });
    await d.end();
    player.setMode('free'); player.distTarget = 2.2;
    ui.objective('The Training Center', 'Dinner is being laid. Look around, then join the others at the table.');
    ui.hint('<span class="key">WASD</span> Move <span class="key">E</span> Look closer');
    const look = [
      [[P.x - 2.6, P.z - 3.9], 'Look out over the city', 'Somewhere down there, a few thousand people are already placing bets on how long you’ll last. The lights don’t go off. They never do.'],
      [[P.x + 6.3, P.z - 0.9], 'Read the menu panel', 'A panel lists a hundred dishes. You touch one, and four minutes later it arrives on a silver tray, still steaming. You think of the Hob.'],
      [[P.x + 6.6, P.z + 1.5], 'Look at the lift', 'Tomorrow it takes you down to the Training Center, where the other twenty-two will be watching you too.'],
    ];
    for (const [[x, z], label, text] of look) game.interactable(new THREE.Vector3(x, 0, z), label, async () => { player.setMode('locked'); await d.say('', text, { duration: 5.5 }); player.setMode('free'); }, 1.3);
    // before dinner, the people on this floor (each once): what you ask them changes what you know and who trusts you
    tam.walkTo([[P.x + 1.2, P.z - 3.5]], { speed: 0.9 }).then(() => { tam.setYaw(Math.PI); tam.rest = 'idle'; }); // to the glass, alone
    const scene = async fn => { player.setMode('locked'); d.begin({ letterbox: true }); await fn(); await d.end(); player.setMode('free'); };
    game.interactable(new THREE.Vector3(P.x + 1.2, 0, P.z - 2.9), 'Talk to Tam', () => scene(async () => {
      me.walkTo([[P.x + 0.6, P.z - 3.2]], { speed: 1 }).then(() => me.face(tam.position.x, tam.position.z)); tam.face(P.x + 0.6, P.z - 3.2);
      await d.shot({ ...d.on(tam, { dist: 1.7, side: -0.5, height: 0.1, fov: 40 }), duration: 0 });
      await d.say('Tam', '“From up here you can’t hear any of it. The crowd. It’s like it never happened.”', { duration: 4.5 });
      const c = await d.choose('', [
        { label: 'Ask about his family', detail: 'Two little brothers, a father on the night shift.', fx: () => { S.flags.askedFamily = true; S.trust++; } },
        { label: '“It happened. Tomorrow they’ll all be watching.”', detail: 'Keep him sharp.', fx: () => { S.flags.keptSharp = true; } },
        { label: 'Say nothing. Stand with him.', detail: 'The city doesn’t need any more noise.', fx: () => { S.flags.stoodWithTam = true; S.trust++; } },
      ]);
      c.fx();
      await d.say('Tam', S.flags.askedFamily ? '“Two brothers. Ash is nine, he cried at the station. Dad didn’t.” He stops. “Dad doesn’t.”' : S.flags.keptSharp ? '“I know.” He straightens up. “I know. Thanks.”' : 'For a minute neither of you says anything. It’s the best minute you’ve had since the reaping.', { duration: 5 });
    }), 1.3);
    game.interactable(new THREE.Vector3(P.x - 2.0, 0, P.z - 3.0), 'Talk to ' + MENTOR, () => scene(async () => {
      mentor.face(me.position.x, me.position.z);
      await d.shot({ ...d.on(mentor, { dist: 1.8, side: 0.4, height: 0.1, fov: 38 }), duration: 0 });
      await d.say(MENTOR, '“You want advice already. Good. Ask me one thing.”', { duration: 3.5 });
      const c = await d.choose('', [
        { label: '“How did you win?”', detail: 'Everyone in Twelve has wondered.', fx: () => (S.flags.askedHowWon = true) },
        { label: '“What will the Careers do in training?”', detail: 'Know who you’re up against.', fx: () => { S.flags.knowsCareers = true; } },
        { label: '“Will you actually help us?”', detail: 'He hasn’t sobered up all week.', fx: () => { S.flags.challengedMentor = true; S.trust--; } },
      ]);
      c.fx();
      await d.say(MENTOR, S.flags.askedHowWon ? '“Badly.” He turns back to the glass. “That’s all you get tonight.”' : S.flags.knowsCareers ? '“Show off. The swords, the spears, the heaviest weights. They want the others scared by day one. Let them. Watch which ones they ignore.”' : '“I’m standing here sober, aren’t I?” He isn’t smiling. “Ask me again after training.”', { duration: 5 });
    }), 1.3);
    game.interactable(new THREE.Vector3(P.x - 3.0, 0, P.z - 0.9), 'Watch the recap', () => scene(async () => {
      sitNear(me, game.scene, P.x - 3.4, P.z - 0.9);
      await d.shot({ from: [P.x - 1.9, 1.5, P.z - 0.1], look: [P.x - 6.9, 1.6, P.z - 0.9], duration: 7, fov: 46 });
      await d.say('', game.tv.lastReel?.length ? 'The Capitol is replaying the parade. Twelve chariots, then the last one: you. On the screen you look like someone else. Someone they might bet on.' : 'Highlights from the parade, again and again. The commentators can’t agree on anything except District 12’s chariot.', { duration: 6 });
      S.sponsors += S.costume === 'ember' ? 1 : 0;
      await me.walkTo([[P.x - 2.6, P.z - 0.4]], { speed: 1 });
    }), 1.3);
    game.interactable(new THREE.Vector3(P.x - 2.6, 0, P.z + 5.2), 'Open your door', () => scene(async () => {
      await d.shot({ from: [P.x - 2.6, 1.6, P.z + 4.9], look: [P.x - 2.6, 1.3, P.z + 6.8], duration: 0, fov: 50 });
      await d.say('', 'A bed wider than your whole house is long. A shower with a hundred buttons. A window that shows whatever you tell it to. You tell it the woods. It gets them almost right.', { duration: 6 });
    }), 1.2);
    await new Promise(res => game.interactable(new THREE.Vector3(P.x + 3.0, 0, P.z - 0.6), 'Sit down to dinner', res, 1.6));
    ui.objective('', ''); ui.hint('');
    // dinner: the team at the white table; dessert arrives before anyone has finished the soup
    player.setMode('locked');
    const seats = sets.seats;
    const sit = (a, k) => sitOn(a, seats[k]);
    sit(me, 0); sit(tam, 1); sit(mentor, 2); sit(escort, 3); sit(st, 4);
    const server = await game.spawn({ sex: 'f', outfit: 'Peasant', hair: 'Hair_Buns', cloth: 0xecebe7, cloth2: 0xecebe7 }, P.x + 5.9, P.z - 2.7);
    server.name = 'Avox';
    server.walkTo([[P.x + 4.5, P.z - 2.7]], { speed: 0.85 }).then(() => {
      server.face(P.x + 3.8, P.z - 1.8);
      server.gesture('reach', { dur: 2.2, target: new THREE.Vector3(P.x + 4.12, 1.02, P.z - 2.12) });
    });
    d.setRig({ key: 1.6, rim: 4, keyColor: 0xffe2c8, rimColor: 0xc8b8ff }); // soft: a white table throws a strong key straight back at the lens
    d.begin({ letterbox: true });
    await d.shot({ from: [P.x + 6.2, 1.9, P.z - 3.6], look: [P.x + 3.8, 0.9, P.z - 0.6], duration: 6, fov: 40, handheld: 0.2 });
    await d.say('', 'Soup the colour of a sunset. Then three courses you don’t have words for. Dessert comes before you’ve finished the soup. In the Capitol, nobody waits for anything.', { duration: 6.5 });
    await d.shot({ ...d.on(mentor, { dist: 1.85, height: 0.22, side: 0.55, fov: 42 }), duration: 0 }); // across the table onto the mentor
    server.walkTo([[P.x + 5.8, P.z - 2.7]], { speed: 0.85 });
    mentor.play('sitTalk');
    await d.say(MENTOR, '“Training starts tomorrow. Three days, then the Gamemakers score you, then the interviews. First question: do you two want to be coached together, or apart?”', { duration: 6.5 });
    const c1 = await d.choose('', [
      { label: '“Together.”', detail: 'You trust Tam. Or you want to be able to.', fx: () => { S.flags.coachTogether = true; S.trust++; } },
      { label: '“Apart.”', detail: 'Only one of you can come home. Better not pretend otherwise.', fx: () => { S.flags.coachApart = true; } },
    ]);
    c1.fx();
    tam.lookTarget = me.position.clone().setY(1.2);
    await d.shot({ ...d.on(tam, { dist: 1.6, side: 0.45, height: 0.05, look: -0.08, fov: 34 }), duration: 0 });
    await d.say('Tam', S.flags.coachTogether ? '“Together,” Tam says, and something in his shoulders lets go.' : '“Fine,” Tam says. “Apart.” He looks at his plate for the rest of the meal.', { duration: 4.5 });
    tam.lookTarget = null;
    await d.say(MENTOR, '“Next. What can you actually do? Don’t be modest. Modest people die in the first hour.”', { duration: 4.5 });
    const c2 = await d.choose('', [
      { label: 'Snares and plants', detail: 'You’ve kept your family fed from the woods for years.', fx: () => { S.skill = 'snares'; } },
      { label: 'Climbing, and running', detail: 'You’re small and fast, and trees are where you hide.', fx: () => { S.skill = 'climb'; } },
      { label: 'A knife', detail: 'For skinning game. You’re better with it than you let anyone see.', fx: () => { S.skill = 'knife'; } },
    ]);
    c2.fx();
    mentor.nod(0.9);
    await d.say(MENTOR, '“Then don’t show them. In training, learn something you can’t do. Keep that one for the Gamemakers, in private, where it scores.”', { duration: 5.5 });
    await d.shot({ ...d.on(st, { dist: 1.8, side: -0.4, height: 0.08, look: -0.08, fov: 36 }), duration: 0 });
    await d.say(STYLIST, '“And sleep. Tomorrow the whole Training Center will be looking at the girl from the parade.”', { duration: 4.5 });
    await d.fade(1, 2);
    audio.music?.stop(3);
    d.end();
    game.despawn(server); stopReel?.();
    // on into Chapter IV (its card is the bridge; the end-of-story summary comes at the end of the last chapter)
    await ui.card('Chapter IV', 'Training', 'Twenty-four tributes, one hall, three days. Everyone is watching everyone.', 4);
  }

  // ── helpers ───────────────────────────────────────────────────────────────
  function setMood(name, sky, ease = 1.5) {
    if (sky) renderer.setSky(ASSET + 'hdri/' + sky, { intensity: MOOD[name].env, rotation: 0.6 });
    renderer.setMood(MOOD[name], ease);
  }

  /**
   * Low-poly library animals come flat-shaded (every face its own normal): average the normals of vertices that share
   * a position so the body reads as rounded muscle, without touching skinning or topology. Once per geometry.
   */
  function smoothNormals(g) {
    if (g.userData.smoothed) return; g.userData.smoothed = true;
    const P = g.attributes.position, N = g.attributes.normal, acc = new Map(), key = i => `${P.getX(i).toFixed(4)},${P.getY(i).toFixed(4)},${P.getZ(i).toFixed(4)}`;
    for (let i = 0; i < P.count; i++) { const k = key(i); const a = acc.get(k) || [0, 0, 0]; a[0] += N.getX(i); a[1] += N.getY(i); a[2] += N.getZ(i); acc.set(k, a); }
    for (let i = 0; i < P.count; i++) { const a = acc.get(key(i)), l = Math.hypot(...a) || 1; N.setXYZ(i, a[0] / l, a[1] / l, a[2] / l); }
    N.needsUpdate = true;
  }

  /** The Capitol's streets seen from a tower at night: a lit grid on the plaza, brighter avenues, traffic. */
  function cityAtNight(street) {
    const N = 2048, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
    g.fillStyle = '#07050a'; g.fillRect(0, 0, N, N);
    let s2 = 7; const r2 = () => ((s2 = (s2 * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 2; k++) for (let i = 0; i < N; i += 64) {
      const major = (i / 64) % 4 === 0, w = major ? 6 : 3;
      g.fillStyle = major ? 'rgba(255,214,150,0.95)' : 'rgba(255,190,120,0.6)';
      if (k) g.fillRect(i, 0, w, N); else g.fillRect(0, i, N, w);
    }
    for (let i = 0; i < 4000; i++) { g.fillStyle = r2() < 0.5 ? 'rgba(255,240,220,0.9)' : 'rgba(255,60,90,0.8)'; const along = r2() < 0.5, line = Math.floor(r2() * 32) * 64 + 2; g.fillRect(along ? r2() * N : line, along ? line : r2() * N, 3, 3); }
    for (let i = 0; i < 900; i++) { g.fillStyle = ['#ff7ac0', '#7affe0', '#fff07a', '#b08aff'][i % 4]; g.globalAlpha = 0.35; g.fillRect(r2() * N, r2() * N, 10 + r2() * 30, 10 + r2() * 30); }
    g.globalAlpha = 1;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1500, 700).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
    const traffic = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.7, 0.9), new THREE.MeshBasicMaterial({ color: 0xffe5ac, toneMapped: false }), 60);
    street.add(traffic);
    const matrix = new THREE.Matrix4(); let time = 0;
    game.tickers.add(dt => {
      traffic.visible = m.visible;
      if (!traffic.visible) return;
      time += dt;
      for (let i = 0; i < traffic.count; i++) {
        const side = i % 2 ? 1 : -1, x = ((time * 8 + i * 37) % 220 - 110) * side;
        traffic.setMatrixAt(i, matrix.makeTranslation(x, 0.6, -10.5 - Math.floor(i / 2) % 3 * 27 + side * 1.6));
      }
      traffic.instanceMatrix.needsUpdate = true;
      if (!traffic.boundingSphere) traffic.computeBoundingSphere();
    });
    m.position.set(0, 12.06, -350); m.userData.qaIgnore = true; // lies on the skyline's plaza
    return m;
  }

  /** Every Chapter III set, built once (only: 'apartment' builds just the twelfth floor and the city round it). */
  async function buildSets(only) {
    const out = {};
    out.planted = async (plant, variant, pot, x, z, s = 1) => {
      const g = new THREE.Group(); const p0 = await built(pot); g.add(p0);
      const pl = await prop(plant, { variant, scale: s }); pl.position.y = pot === 'planter_tall' ? 0.46 : 0.19; pl.userData.planted = true; g.add(pl); // rooted in the soil, below the rim
      g.position.set(x, 0, z); game.scene.add(g); return g;
    };
    // shared: the city skyline (moved behind whichever set is in use)
    game.loadProgress?.(0.1, 'The prep team is waiting');
    const street = new THREE.Group(); street.position.set(APT.x, -41, APT.z); game.scene.add(street);
    out.skyline = buildSkyline({ apartmentStreet: street }); game.scene.add(out.skyline); await out.skyline.ready;

    if (only !== 'apartment') {
    // ── Remake Centre: a private prep suite (dressing sheet in tools/blender/capitol_sets.py) ──
    const room = await built('remake_room'); room.position.copy(REMAKE); game.scene.add(room);
    const R = REMAKE, putR = async (n, x, z, ry = 0, opts = {}) => { const o = await prop(n, opts); o.position.set(R.x + x, opts.y ?? 0, R.z + z); o.rotation.y = ry; game.scene.add(o); seat(o, opts.y ?? 0); return o; };
    out.chair = await putR('BarberShopChair_01', 0, -1.45, Math.PI); // the model faces +z: turned, it faces the mirror
    await putR('sofa_02', -0.7, 2.5, Math.PI);
    await putR('side_table_01', -2.0, 2.66); await putR('side_table_01', 0.6, 2.66);
    await putR('ceramic_vase_02', -2.08, 2.6, 0, { y: 0.55 }); await putR('potted_plant_04', -1.86, 2.74, 0, { y: 0.55 });
    await putR('brass_vase_02', 0.6, 2.64, 0, { y: 0.55 });
    await putR('modern_wooden_cabinet', 2.72, -1.3, -Math.PI / 2);
    await putR('ceramic_vase_01', 2.72, -2.2, 0, { y: 0.68 }); await putR('ceramic_vase_03', 2.74, -1.95, 0, { y: 0.68 });
    await putR('book_encyclopedia_set_01', 2.66, -0.95, -Math.PI / 2, { y: 0.68 }); await putR('standing_picture_frame_01', 2.74, -0.45, -Math.PI / 2 - 0.3, { y: 0.68 });
    await putR('chinese_screen_panels', -1.7, 2.05, 0.75);
    await putR('bronze_whale_statue', 2.35, 2.45, -2.3);
    await out.planted('pachira_aquatica_01', 'b', 'planter_tall', R.x - 2.55, R.z + 2.58, 0.9);
    await out.planted('calathea_orbifolia_01', 'b', 'planter_bowl', R.x + 2.55, R.z - 2.45, 1.1);
    // the mirror is a mirror: a live reflection, only while you're in the room
    out.mirror = new Reflector(new THREE.PlaneGeometry(2.0, 1.4), { clipBias: 0.003, textureWidth: low ? 512 : 1024, textureHeight: low ? 360 : 716, color: 0xc4c4c4 });
    out.mirror.position.set(R.x, 1.7, R.z - 2.982); out.mirror.visible = false; game.scene.add(out.mirror);
    // the Capitol feed on the wall: tonight's parade, trailed every few minutes
    const tvTex = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 288; const g = c.getContext('2d');
      const bg = g.createLinearGradient(0, 0, 512, 288); bg.addColorStop(0, '#ff3d9a'); bg.addColorStop(1, '#5a1a8a'); g.fillStyle = bg; g.fillRect(0, 0, 512, 288);
      g.fillStyle = 'rgba(255,255,255,0.12)'; for (let i = 0; i < 14; i++) { g.beginPath(); g.arc(256, 330, 40 + i * 26, Math.PI, 0); g.lineWidth = 6; g.strokeStyle = g.fillStyle; g.stroke(); }
      g.fillStyle = '#ffe9a8'; g.font = '700 22px sans-serif'; g.textAlign = 'center'; g.fillText('TONIGHT ON CAPITOL TV', 256, 70);
      g.fillStyle = '#ffffff'; g.font = '800 54px Georgia'; g.fillText('THE TRIBUTE', 256, 140); g.fillText('PARADE', 256, 196);
      g.fillStyle = '#e2b24c'; g.fillRect(156, 222, 200, 3); g.fillStyle = '#ffffff'; g.font = '600 18px sans-serif'; g.fillText('LIVE FROM THE CITY CIRCLE · DUSK', 256, 252);
      g.fillStyle = '#c8102e'; g.fillRect(18, 18, 54, 22); g.fillStyle = '#fff'; g.font = '700 14px sans-serif'; g.fillText('LIVE', 45, 35);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const tv = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.9), new THREE.MeshBasicMaterial({ map: tvTex, color: 0xcfcfcf, toneMapped: false }));
    tv.position.set(R.x + 2.947, 1.75, R.z - 1.3); tv.rotation.y = -Math.PI / 2; game.scene.add(tv);
    const lamp = new THREE.PointLight(0xfff6fb, 6, 7, 2); lamp.position.set(R.x, 2.7, R.z - 1.3);
    const lamp2 = new THREE.PointLight(0xffe2ef, 3, 5, 2); lamp2.position.set(R.x, 1.9, R.z - 2.55);
    const lamp3 = new THREE.PointLight(0xfff0e6, 3.5, 7, 2); lamp3.position.set(R.x - 0.6, 2.6, R.z + 1.4);
    const lamp4 = new THREE.PointLight(0xfff6fb, 2, 5, 2); lamp4.position.set(R.x + 4.15, 2.4, R.z + 1.4);
    game.zoneLights([lamp, lamp2, lamp3, lamp4], REMAKE, 12);
    const W = (x, z, w, dd, h = 3) => world.solid(R.x + x, R.z + z, w, dd, { h });
    W(-3.075, 0, 0.15, 6); W(0, -3.075, 6, 0.15); W(0, 3.075, 6, 0.15); W(3.075, -1.05, 0.15, 3.9); W(3.075, 2.45, 0.15, 1.1);
    W(5.3, 1.5, 0.15, 7); W(4.15, -2.05, 2.2, 0.15);
    W(0, -2.72, 2.7, 0.6, 1); W(-2.15, -2.8, 1.25, 0.42); W(2.15, -2.8, 1.25, 0.42); W(-2.7, -0.5, 0.66, 1.56, 1); W(-2.58, 1.3, 0.5, 1.6, 1.9);
    W(-0.7, 2.57, 1.9, 0.86, 0.8); W(-2.0, 2.66, 0.56, 0.46, 0.6); W(0.6, 2.66, 0.56, 0.46, 0.6); W(2.72, -1.3, 0.54, 2.44, 0.7);
    W(-1.05, -2.0, 0.5, 0.66, 1); W(-1.7, 2.05, 1.3, 0.5, 1.6); W(2.35, 2.45, 0.9, 0.9, 1); W(-2.55, 2.58, 0.5, 0.5, 2); W(2.55, -2.45, 0.6, 0.6, 0.5);
    out.prep = [];
    for (const [k, sex] of [[0, 'f'], [1, 'm'], [2, 'f']]) {
      const a = await game.spawn({ hero: true, sex, outfit: 'Peasant', hair: sex === 'f' ? 'Hair_Buns' : 'Hair_Buzzed', cloth: CAPITOL_CLOTH[[0, 2, 4][k]], cloth2: CAPITOL_CLOTH[[8, 1, 7][k]], skin: SKIN[0], hairColor: CAPITOL_HAIR[[0, 4, 1][k]] }, REMAKE.x + 4.1, REMAKE.z + 3 + k * 0.6);
      a.name = PREP[k]; out.prep.push(a);
    }
    out.stylist = await game.spawn({ hero: true, sex: 'm', outfit: 'Peasant', hair: 'Hair_SimpleParted', cloth: 0x121214, cloth2: 0x0c0c0e, skin: SKIN[1], hairColor: 0x1a1410 }, REMAKE.x + 4.1, REMAKE.z + 4.4, Math.PI);
    out.stylist.name = STYLIST;

    // ── City Circle ──
    game.loadProgress?.(0.35, 'Filling the stands on the City Circle');
    const ave = await built('city_circle'); ave.position.copy(AVE); game.scene.add(ave);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(500, 700).rotateX(-Math.PI / 2), flat(0xf2dfe8, { roughness: 0.5 })); ground.position.set(AVE.x, -0.08, AVE.z - 250); ground.receiveShadow = true; game.scene.add(ground);
    // the stands (24 m bays, mirrored for the left side) and the townhouses behind them
    const bays = [], houses = { a: [], b: [], c: [], d: [] };
    for (let i = 0; i < 11; i++) {
      const z0 = AVE.z - 20 - i * 24;
      bays.push({ x: AVE.x, z: z0, ry: 0 }, { x: AVE.x, z: z0 - 24, ry: Math.PI });
      houses['abcd'[i % 4]].push({ x: AVE.x + 22.4, z: z0 - 12, ry: 0 });
      houses['abcd'[(i + 2) % 4]].push({ x: AVE.x - 22.4, z: z0 - 12, ry: Math.PI });
    }
    game.scene.add(await builtInstances('grandstand', bays));
    for (const v of 'abcd') game.scene.add(await builtInstances('townhouse_' + v, houses[v], { shadows: false }));
    // gilded statues on the mansion's parapet, either side of the pediment
    for (const sx of [-1, 1]) { const st = await prop('gothic_statue', { scale: 2.6 }); st.position.set(AVE.x + sx * 19.5, 31.4, AVE.z - 305.6); st.rotation.y = -sx * 0.25; game.scene.add(st); seat(st, 31.4); }
    // the stands, packed: a baked crowd on all eight tiers, colours from a sweet shop
    const templates = [];
    for (const sex of ['f', 'm']) for (const outfit of ['Peasant', 'Ranger']) for (const [clip, t] of [['railCall', 0.25], ['yes', 0.45], ['idle', 0.3]]) templates.push({ spec: { sex, outfit, hair: sex === 'f' ? (outfit === 'Peasant' ? 'Hair_Buns' : 'Hair_Long') : (outfit === 'Peasant' ? 'Hair_SimpleParted' : 'Hair_Buzzed'), cloth: 0xffffff }, clip, t });
    const people = [], tiers = 8, step = low ? 1.32 : mid ? 0.98 : 0.72;
    for (const sx of [-1, 1]) for (let k = 0; k < tiers; k++) for (let z = -21; z > -282; z -= step) {
      if (rnd() < 0.1) continue;
      if (Math.abs(((-z - 20) % 24) - 12) < 0.5) continue; // keep the aisles clear
      people.push({ x: AVE.x + sx * (13.3 + k * 1.05 + 0.5) + (rnd() - 0.5) * 0.2, y: 0.55 * (k + 1), z: AVE.z + z + (rnd() - 0.5) * 0.3, yaw: sx < 0 ? Math.PI / 2 : -Math.PI / 2, template: (rnd() * templates.length) | 0,
        cloth: CAPITOL_CLOTH[(rnd() * 10) | 0], cloth2: [0xf7f1e8, 0x1d1a22, 0xe2b24c, 0xffffff, 0x3a2a4a, ...CAPITOL_CLOTH][(rnd() * 15) | 0], skin: SKIN[[0, 1, 5, 2, 3][(rnd() * 5) | 0]], hair: CAPITOL_HAIR[(rnd() * 8) | 0], scale: 0.93 + rnd() * 0.12, energy: 0.6 + rnd() * 0.8 });
    }
    const cheerAt = []; for (let k = 0; k < (low ? 10 : 20); k++) cheerAt.push([AVE.x + (k % 2 ? -1 : 1) * 13.8, AVE.z - 150 - k * 6]);
    for (let i = people.length - 1; i >= 0; i--) if (cheerAt.some(([x, z]) => Math.abs(people[i].x - x) < 0.6 && Math.abs(people[i].z - z) < 0.6)) people.splice(i, 1);
    const baked = await bakedCrowd(templates, people, { detail: low ? 0.05 : mid ? 0.06 : 0.08, ratio: low ? 0.12 : mid ? 0.15 : 0.2 }); game.scene.add(baked.group);
    const texts = [`${first.toUpperCase()}!!`, 'TWELVE!', 'WE ♥ TAM', 'HAPPY\nHUNGER GAMES', 'DISTRICT\n12', 'MARRY ME\nMARCUS', 'ONE!\nONE!', '♥ ♥ ♥'];
    const signs = placards(texts, people.filter(p => rnd() < 0.05).map(p => ({ x: p.x, y: p.y + 2.1 * p.scale, z: p.z, yaw: p.yaw, sign: (rnd() * texts.length) | 0 }))); game.scene.add(signs.group);
    // a few dozen real people in the front row, who can wave back
    out.cheerers = [];
    for (let k = 0; k < (low ? 10 : 20); k++) {
      const sx = k % 2 ? -1 : 1, z = -150 - k * 6;
      const sex = rnd() < 0.55 ? 'f' : 'm';
      const a = await game.spawn({ sex, outfit: 'Peasant', hair: sex === 'f' ? 'Hair_Buns' : 'Hair_Buzzed', cloth: CAPITOL_CLOTH[(rnd() * 10) | 0], cloth2: CAPITOL_CLOTH[(rnd() * 10) | 0], skin: SKIN[0], hairColor: CAPITOL_HAIR[(rnd() * 8) | 0], lod: 0.6 }, AVE.x + sx * 13.75, AVE.z + z, sx < 0 ? Math.PI / 2 : -Math.PI / 2);
      a.fixedY = true; a.position.y = 0.55; // on the first tier, at the barrier
      a.play(['railCall', 'yes'][k % 2]); out.cheerers.push(a);
    }
    // giant screens on masts either side, showing the live feed of your chariot
    out.screens = [];
    for (const sx of [-1, 1]) {
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(16, 9), new THREE.MeshBasicMaterial({ color: 0x111111 }));
      scr.position.set(AVE.x + sx * 16, 16.2, AVE.z - 186); scr.rotation.y = -sx * Math.PI / 2 * 0.6; game.scene.add(scr); out.screens.push(scr);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(16.8, 9.8, 0.6), flat(0x141216, { roughness: 0.4 })); frame.position.copy(scr.position); frame.rotation.copy(scr.rotation); frame.translateZ(-0.35); game.scene.add(frame);
      for (const dx of [-5, 5]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 6, 10), flat(0xd7b061, { metalness: 1, roughness: 0.3 })); post.position.copy(frame.position); post.rotation.copy(frame.rotation); post.translateX(dx); post.translateZ(-0.4); post.position.y = 10; game.scene.add(post); }
    }
    // the chariots and their horses
    game.loadProgress?.(0.65, 'Harnessing the horses');
    const horseG = await loadGLTF('chars/animals/Horse.gltf');
    const plume = await built('plume', { shadows: false });
    const makeHorse = (color) => {
      const h = SkeletonUtils.clone(horseG.scene);
      const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.05 });
      h.traverse(o => { if (o.isMesh) { o.material = mat; o.castShadow = true; o.frustumCulled = false; smoothNormals(o.geometry); } });
      const b = new THREE.Box3().setFromObject(h), size = b.getSize(new THREE.Vector3());
      const s = 2.5 / Math.max(size.x, size.z); h.scale.setScalar(s); h.position.y = -b.min.y * s;
      const holder = new THREE.Group(); holder.add(h);
      const p = plume.clone(); p.scale.setScalar(0.9); p.position.set(0, size.y * s * 0.98, (size.z > size.x ? 1 : 0) * 0.9); holder.add(p);
      p.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.set(CAPITOL_HAIR[(rnd() * 8) | 0]); } });
      const mixer = new THREE.AnimationMixer(h); const walk = horseG.animations.find(a => a.name === 'Walk');
      if (walk) { const act = mixer.clipAction(walk); act.play(); act.time = Math.random() * walk.duration; }
      holder.userData.mixer = mixer; holder.userData.long = size.z > size.x;
      return holder;
    };
    const chariotBase = await built('chariot');
    out.chariots = [];
    for (let k = 0; k < 12; k++) {
      const g = new THREE.Group(); g.add(chariotBase.clone(true)); game.scene.add(g);
      const horses = [];
      for (const sx of [-1, 1]) {
        const h = makeHorse(k === 11 ? 0x16120f : [0xf4f1ea, 0xd9c7a8, 0x8a5a3a, 0x2a2420][k % 4]);
        // the model's long axis is z; it walks toward its +z, so turn it to face the chariot's -z
        h.rotation.y = Math.PI; h.position.set(sx * 0.62, 0, -3.6); g.add(h); horses.push(h);
      }
      const wheels = ['wheel_l', 'wheel_r'].map(n => g.getObjectByName(n)).filter(Boolean);
      // each driver is a little different: pace drifts, a lazy weave across the avenue, a start that waits its turn
      const ch = { group: g, horses, riders: [], wheels, s: 0, v: 0, lane: (rnd() - 0.5) * 0.5, a: rnd() * 6, b: rnd() * 6, c: rnd() * 6, start: k * 0.45, stop: 62 + (rnd() - 0.5) * 1.2 };
      if (k < 11) {
        const [c1, c2] = COSTUMES[k];
        for (const [sx, sex] of [[-0.32, 'f'], [0.32, 'm']]) {
          const a = await game.spawn({ sex, outfit: k % 3 ? 'Peasant' : 'Ranger', hair: sex === 'f' ? 'Hair_Long' : 'Hair_Buzzed', cloth: c1, cloth2: c2, skin: SKIN[(k + (sex === 'f' ? 1 : 3)) % 5], hairColor: HAIR[(k * 3) % 7], lod: 0.7 }, 0, 0, Math.PI);
          a.fixedY = true; ch.riders.push([a, sx]);
        }
      }
      out.chariots.push(ch);
    }
    // horses step at the pace of their own chariot (and nearly stand when it stops)
    game.tickers.add(dt => { for (const c of out.chariots) for (const h of c.horses) h.userData.mixer.update(dt * Math.max(0.2, Math.min(1.5, c.v / 1.8))); });
    /**
     * The procession. Every chariot is driven on its own: the front one sets off first and the rest follow in turn,
     * each holding its gap to the one ahead, its pace drifting, weaving a little across the avenue, easing to a stop
     * in its place in the forecourt. Wheels turn with the ground they cover; the body rocks on its springs.
     */
    const z0 = k => AVE.z - 108 - (11 - k) * 10;
    let clock = 0;
    const place = (c, k) => {
      const z = z0(k) - c.s, x = AVE.x + c.lane + 0.3 * Math.sin(0.11 * c.s + c.c);
      const dx = 0.3 * 0.11 * Math.cos(0.11 * c.s + c.c); // weave slope: x per metre forward
      c.group.position.set(x, 0.006 * Math.abs(Math.sin(c.s * 2.6 + c.a)), z);
      c.group.rotation.set(0, Math.atan2(dx, 1), 0.012 * Math.sin(clock * 1.4 + c.b));
      c.group.updateMatrixWorld(true);
      for (const [a, dx2] of c.riders) { const w = c.group.localToWorld(new THREE.Vector3(dx2, 0.66, -0.18)); a.position.copy(w); a.setYaw(c.group.rotation.y + Math.PI);
        if (a === me || a === tam) {
          const side = dx2 < 0 ? 'l' : 'r', x = Math.sign(dx2) * 0.62, arc = Math.sqrt(1 - (x / 0.82) ** 2);
          const target = c.group.localToWorld(new THREE.Vector3(x, 1.17 + 0.4 * arc + 0.045, 0.05 - 0.66 * arc));
          if (!a.g) { a.gesture('contact', { dur: Infinity, target }); a.g.side = side; }
          if (a.g.name === 'contact') a.g.target.copy(target);
        }
      }
    };
    out.driveChariots = (dt, go = true) => {
      clock += dt;
      out.chariots.forEach((c, k) => {
        let want = 0;
        if (go && clock > c.start) {
          want = 2.1 * (1 + 0.07 * Math.sin(0.31 * clock + c.a) + 0.04 * Math.sin(0.83 * clock + c.b));
          const ahead = out.chariots[k - 1];
          if (ahead) { const gap = (z0(k) - c.s) - (z0(k - 1) - ahead.s); want *= THREE.MathUtils.clamp((gap - 7) / 2.5, 0, 1.15); }
          want = Math.min(want, Math.sqrt(Math.max(0, 2 * 0.55 * (c.stop - c.s)))); // ease into the forecourt
        }
        c.v += THREE.MathUtils.clamp(want - c.v, -0.9 * dt, 0.7 * dt);
        const ds = c.v * dt; c.s += ds;
        for (const w of c.wheels) w.rotation.x -= ds / 0.66; // rolling toward -z
        place(c, k);
      });
      out.rolling = out.chariots.some(c => c.v > 0.05);
    };
    out.parked = () => out.chariots.every(c => c.v < 0.03 && c.s > c.stop - 0.5);
    out.resetChariots = () => { clock = 0; out.chariots.forEach((c, k) => { c.s = 0; c.v = 0; place(c, k); }); };
    out.president = await game.spawn({ hero: true, sex: 'm', outfit: 'Peasant', hair: 'Hair_Beard', cloth: 0xf6f4ee, cloth2: 0xece8df, skin: SKIN[0], hairColor: 0xf0f0ee }, AVE.x, AVE.z - 302.5, 0);
    out.president.fixedY = true; out.president.position.y = 14.3; out.president.name = 'President Snow';
    const parLights = [0, 1, 2].map(k => { const l = new THREE.PointLight(0xffc8e0, 12, 50, 2); l.position.set(AVE.x, 18, AVE.z - 150 - k * 60); return l; });
    game.zoneLights(parLights, new THREE.Vector3(AVE.x, 0, AVE.z - 200), 200);

    } // end of the Remake Centre and the City Circle

    // ── Training Center apartment ──
    game.loadProgress?.(0.85, 'Laying the table on the twelfth floor');
    const apt = await built('tc_apartment'); apt.position.copy(APT); game.scene.add(apt); apt.updateMatrixWorld(true);
    const P = APT, put = async (n, x, z, ry = 0, solid, opts = {}) => { const o = await prop(n, opts); o.position.set(P.x + x, opts.y ?? 0, P.z + z); o.rotation.y = ry; game.scene.add(o); seat(o, opts.y ?? 0); if (solid) world.solid(P.x + x, P.z + z, solid[0], solid[1], { h: solid[2] ?? 1 }); return o; };
    // the lounge, facing the wall screen
    await put('sofa_02', -3.4, -0.9, -Math.PI / 2, [0.85, 1.85]);
    await put('modern_coffee_table_02', -4.9, -0.9, 0, [1.2, 1.2, 0.4]);
    await put('modern_arm_chair_01', -4.9, -2.6, 0, [0.85, 1.0]); await put('modern_arm_chair_01', -4.9, 0.8, Math.PI, [0.85, 1.0]);
    await put('modern_wooden_cabinet', -6.72, -0.9, Math.PI / 2, [0.55, 2.44, 0.7]);
    await put('ceramic_vase_02', -6.72, -1.85, 0, null, { y: 0.68 }); await put('brass_vase_03', -6.72, 0.1, 0, null, { y: 0.68 });
    await put('book_encyclopedia_set_01', -4.75, -1.05, 0.3, null, { y: 0.37 }); await put('ceramic_vase_04', -5.15, -0.65, 0, null, { y: 0.37 });
    await put('Ottoman_01', -4.0, 1.9, 0.4, [0.9, 0.7, 0.6]);
    await put('mid_century_lounge_chair', -5.6, 3.3, 2.6, [1.1, 1.2]);
    await put('side_table_tall_01', -6.45, 3.95, 0, [0.4, 0.4]); await put('potted_plant_04', -6.45, 3.95, 0, null, { y: 0.76 });
    const lampL = await prop('modern_ceiling_lamp_01'); lampL.position.set(P.x - 4.9, 3, P.z - 0.9); game.scene.add(lampL); hang(lampL, 3.4);
    // the sideboard and art
    await put('modern_wooden_cabinet', 3.8, 4.22, Math.PI, [2.44, 0.55, 0.7]);
    await put('brass_vase_02', 2.95, 4.25, 0, null, { y: 0.68 }); await put('marble_bust_01', 4.6, 4.25, Math.PI, null, { y: 0.68 }); await put('ceramic_vase_01', 3.35, 4.3, 0, null, { y: 0.68 });
    for (const [n, x, z, ry, w, h] of [[11, 3.8, 4.47, Math.PI, 1.9, 1.07], [12, -4.0, 4.47, Math.PI, 1.6, 0.9]]) { const pic = painting(n, w, h); pic.position.set(P.x + x, 1.95, P.z + z); pic.rotation.y = ry; game.scene.add(pic); }
    // plants, a sculpture between the lounge and the table
    await out.planted('pachira_aquatica_01', 'b', 'planter_tall', P.x - 6.4, P.z - 3.85, 1.0);
    await out.planted('pachira_aquatica_01', 'c', 'planter_tall', P.x + 6.4, P.z - 3.85, 1.0);
    await out.planted('calathea_orbifolia_01', 'a', 'planter_bowl', P.x - 1.45, P.z + 4.05, 1.1);
    await out.planted('calathea_orbifolia_01', 'c', 'planter_bowl', P.x + 1.45, P.z + 4.05, 1.1);
    for (const [x, z] of [[-6.4, -3.85], [6.4, -3.85], [-1.45, 4.05], [1.45, 4.05]]) world.solid(P.x + x, P.z + z, 0.6, 0.6, { h: 1 });
    await put('bronze_whale_statue', -0.6, -3.3, 2.4, [0.85, 0.85, 1.8], { y: 0.9 }); // on its plinth: the plinth is the footprint
    // the table: chairs round it, food on the stands and the platter, candles down the runner
    out.seats = [];
    const tableX = P.x + 3.8, tz0 = P.z - 0.6;
    for (const [dx, dz, ry] of [[-0.95, -0.9, Math.PI / 2], [0.95, -0.9, -Math.PI / 2], [-0.95, 0.4, Math.PI / 2], [0.95, 0.4, -Math.PI / 2], [0, 2.1, Math.PI]]) {
      const c = await prop('dining_chair_02'); c.position.set(tableX + dx, 0, tz0 + dz); c.rotation.y = ry; game.scene.add(c); seat(c, 0); solidFor(world, c, { pad: 0 });
      out.seats.push(c);
    }
    world.solid(tableX, tz0, 1.35, 3.55, { h: 0.85 });
    for (const [n, dx, dz, y] of [['strawberry_chocolate_cake', 0, -1.25, 0.975], ['carrot_cake', 0, 0.95, 0.975], ['food_pomegranate_01', -0.07, -0.3, 0.8], ['food_pomegranate_01', 0.08, -0.2, 0.8], ['food_lychee_01', 0.02, -0.36, 0.8], ['food_kiwi_01', -0.06, -0.14, 0.8], ['brass_vase_03', 0.02, 0.32, 0.795], ['brass_vase_03', -0.03, 0.42, 0.795]]) {
      const o = await prop(n); o.position.set(tableX + dx, y, tz0 + dz); o.rotation.y = rnd() * 6; game.scene.add(o); seat(o, y);
    }
    const ch2 = await prop('Chandelier_03', { scale: 0.45 }); ch2.position.set(tableX, 3.0, tz0); game.scene.add(ch2); hang(ch2, 3.4);
    // what the wall screen shows tonight, and the menu panel
    const canvasTex = (draw, w = 512, h = 288) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
    const recap = canvasTex((g, w, h) => {
      const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#2a0f3a'); bg.addColorStop(1, '#0d0612'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,${120 + Math.random() * 100 | 0},40,${0.3 + Math.random() * 0.6})`; g.beginPath(); g.arc(150 + Math.random() * 210, 120 + Math.random() * 140, 1 + Math.random() * 4, 0, 7); g.fill(); }
      g.fillStyle = '#e2b24c'; g.beginPath(); g.ellipse(256, 236, 110, 36, 0, Math.PI, 0); g.fill();
      g.fillStyle = '#ffffff'; g.font = '700 30px Georgia'; g.textAlign = 'center'; g.fillText('THE TRIBUTE PARADE', 256, 58);
      g.fillStyle = '#ffd34a'; g.font = '600 16px sans-serif'; g.fillText('TONIGHT’S HIGHLIGHTS · ALL TWELVE DISTRICTS', 256, 86);
      g.fillStyle = '#c8102e'; g.fillRect(16, 16, 64, 22); g.fillStyle = '#fff'; g.font = '700 13px sans-serif'; g.fillText('REPLAY', 48, 32);
    });
    const aptTv = new THREE.Mesh(new THREE.PlaneGeometry(2.56, 1.44), new THREE.MeshBasicMaterial({ map: recap, color: 0xbdbdbd, toneMapped: false }));
    aptTv.position.set(P.x - 6.932, 1.75, P.z - 0.9); aptTv.rotation.y = Math.PI / 2; game.scene.add(aptTv); out.aptTv = aptTv;
    // Prefer this playthrough’s footage. Scene jumps and slow devices can miss districts.
    out.recordedReel = () => {
      const captured = game.tv.record?.frames ?? game.tv.lastReel ?? [];
      const loader = new THREE.TextureLoader();
      const districts = Array.from({ length: 12 }, (_, district) => {
        const frames = captured.filter(frame => frame.district === district);
        if (frames.length) return frames;
        const texture = loader.load(ASSET + 'parade/district-' + (district + 1) + '.webp');
        texture.colorSpace = THREE.SRGBColorSpace;
        return [{ district, texture }];
      });
      game.tv.lastReel = districts.flat();
      const material = aptTv.material, title = material.map;
      let time = 0;
      const play = dt => {
        time = (time + dt) % (districts.length * 1.6 + 0.75);
        const playhead = time / 1.6, district = Math.floor(playhead);
        const frames = districts[district];
        material.map = frames ? frames[Math.floor((playhead - district) * frames.length)].texture : title;
      };
      game.tickers.add(play);
      return () => { game.tickers.delete(play); material.map = title; };
    };
    const menu = canvasTex((g, w, h) => {
      g.fillStyle = '#16101c'; g.fillRect(0, 0, w, h); g.fillStyle = '#e2b24c'; g.font = '700 26px Georgia'; g.textAlign = 'center'; g.fillText('Twelfth Floor · Menu', w / 2, 46);
      g.font = '17px Georgia'; g.fillStyle = '#f4e9f0'; g.textAlign = 'left';
      ['Sunset bisque, cream swirl', 'Lamb in plum sauce', 'Wild rice with green beans', 'Goat cheese and apple', 'Candied orange ice', 'Hot chocolate, whipped', 'Sugared petal cake', '… and 93 more'].forEach((l, i) => g.fillText(l, 34, 92 + i * 40));
    }, 360, 420);
    const menuP = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.7), new THREE.MeshBasicMaterial({ map: menu, color: 0xcfcfcf, toneMapped: false }));
    menuP.position.set(P.x + 6.947, 1.45, P.z - 0.9); menuP.rotation.y = -Math.PI / 2; game.scene.add(menuP);
    const aw = (x, z, w, dd) => world.solid(P.x + x, P.z + z, w, dd, { h: 4 });
    aw(-7.1, 0, 0.2, 9); aw(7.1, -1.7, 0.2, 5.6); aw(7.1, 3.6, 0.2, 1.8); aw(0, -4.6, 14, 0.2); aw(-3.95, 4.6, 6.3, 0.2); aw(3.95, 4.6, 6.3, 0.2);
    // the bedroom corridor behind the doorway: closed in on every side (the rooms are behind their doors)
    aw(0, 6.85, 9.2, 0.2); aw(-4.6, 5.7, 0.2, 2.3); aw(4.6, 5.7, 0.2, 2.3);
    // the lift: its doors are a wall while shut; the car behind them is closed on its other three sides
    const liftWall = aw(7.1, 1.5, 0.2, 2.0); liftWall.tag = 'the lift doors';
    aw(9.0, 1.5, 0.2, 2.4); aw(8.0, 0.35, 2.0, 0.1); aw(8.0, 2.65, 2.0, 0.1);
    const liftL = apt.getObjectByName('lift_l'), liftR = apt.getObjectByName('lift_r'), l0 = liftL?.position.z, r0 = liftR?.position.z;
    let liftK = 0, liftTo = 0;
    out.openLift = to => { liftTo = to; };
    game.tickers.add(dt => {
      if (liftK === liftTo) return;
      liftK = liftTo > liftK ? Math.min(liftTo, liftK + dt / 1.2) : Math.max(liftTo, liftK - dt / 1.4);
      const e = liftK * liftK * (3 - 2 * liftK);
      if (liftL) liftL.position.z = l0 - 0.95 * e; if (liftR) liftR.position.z = r0 + 0.95 * e;
      liftWall.disabled = liftK > 0.6;
    });
    // the city far below the glass at night: streets as lines of light, a scatter of moving car lights
    out.cityLights = cityAtNight(street); out.cityLights.visible = false; out.skyline.add(out.cityLights);
    const aptLights = [[-4.9, -0.9, 0xffd8b0, 4.4], [3.8, -0.6, 0xffeedd, 3.6], [3.8, 3.4, 0xffe0c0, 3.0], [-3.8, 3.2, 0xffe0c0, 2.4], [0, 5.6, 0xfff0e0, 1.5]].map(([x, z, c, i]) => { const l = new THREE.PointLight(c, i, 9, 2); l.position.set(P.x + x, 2.8, P.z + z); return l; });
    game.zoneLights(aptLights, P, 14);

    // compile everything before the first shot, so the chapter never stalls
    for (const a of [...(out.prep || []), out.stylist].filter(Boolean)) a.object.visible = true;
    game.loadProgress?.(0.95, 'Lighting the city');
    try { await renderer.renderer.compileAsync(game.scene, game.camera); } catch { /* compile on first draw */ }
    game.loadProgress?.(1, 'Ready');
    return out;
  }
}
