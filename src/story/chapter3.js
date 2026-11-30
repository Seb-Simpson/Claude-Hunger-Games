import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { prop, built, builtInstances, flat, seat, hang, loadGLTF, painting } from '../engine/assets.js';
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
const APT = new THREE.Vector3(CX - 300, 0, 0);
const ASSET = import.meta.env.BASE_URL + 'assets/';

const MOOD = {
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

export async function chapterThree(game, cast = {}, { skipTo } = {}) {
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
  const sets = await buildSets();
  game.loading = false; game.onLoaded?.(); ls?.hide();

  const scenes = { remake, parade, apartment };
  const order = Object.keys(scenes);
  let i = Math.max(0, order.indexOf(skipTo || 'remake'));
  for (; i < order.length; i++) await scenes[order[i]]();
  return { me, tam, mentor, escort };

  // ══════════════════════════════════════════════════════════════════════════
  async function remake() {
    // The Remake Centre. They scrub you raw, strip every hair, buff your nails, and talk the whole time.
    setMood('remake', 'bell_park_dawn_2k.hdr', 0.6);
    audio.setBeds({ room: 0.8, hum: 0.25, wind: 0, crowd: 0, mine: 0, birds: 0 }, 1);
    audio.music?.stop(0.5);
    const R = REMAKE, chair = sets.chair;
    sets.mirror.visible = true;
    recolourCloth(me.object, 0xf4f1ec, 0xefebe4); // a white robe
    me.halt(); me.fixedY = true; me.position.set(chair.position.x, 0.22, chair.position.z + 0.02); me.setYaw(Math.PI); me.play('sit'); me.rest = 'sit'; // in the chair, facing the mirror
    player.setMode('locked');
    const prep = sets.prep;
    prep.forEach((a, k) => { a.position.set(R.x + [-0.72, 0.78, 0.35][k], 0, R.z + [-1.2, -1.05, -0.3][k]); a.face(me.position.x, me.position.z); a.play(k === 1 ? 'talk' : 'idle'); a.lookTarget = me.position.clone().setY(1.25); });
    d.begin({ letterbox: true });
    renderer.grade.uniforms.fade.value = 1;
    // from the mirror: your face, scrubbed raw, the prep team crowding behind
    d.shot({ from: [R.x + 0.14, 1.36, R.z - 2.5], to: [R.x + 0.1, 1.34, R.z - 2.42], look: [R.x, 1.18, R.z - 1.3], duration: 8, fov: 50 });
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
    sets.skyline.position.set(A.x, -12, A.z - 360); sets.skyline.rotation.y = 0;
    audio.setBeds({ room: 0, hum: 0, wind: 0.2, crowd: 0.9 }, 1.5);
    const costume = { ember: [0x1a1512, 0x0d0b0a], gilded: [0xe2b24c, 0xb08a2a], miner: [0x4a4a46, 0x2b2b2a] }[S.costume || 'ember'];
    recolourCloth(me.object, ...costume); recolourCloth(tam.object, ...costume);
    const ours = sets.chariots.at(-1);
    for (const [a, dx] of [[me, -0.32], [tam, 0.32]]) { a.halt(); a.fixedY = true; a.play('idle'); a.rest = 'idle'; ours.riders.push([a, dx]); }
    me.setYaw(Math.PI); tam.setYaw(Math.PI);
    // the ember costume: real particles streaming back from your shoulders as the chariot moves
    const embers = S.costume === 'ember' ? emberTrail(ours) : null;
    sets.placeChariots(0);
    game.tv.on = true; game.tvScreens = sets.screens;
    d.begin({ letterbox: true, broadcast: true });
    d.setBroadcast(true, { tag: 'Tribute Parade', title: 'The City Circle', sub: 'Live · the 74th Hunger Games' });
    audio.music?.anthem({ level: 1.1, bars: 16 });
    // the stands from above: the whole city has come
    d.shot({ from: [A.x + 7, 19, A.z - 70], to: [A.x + 5, 16, A.z - 92], look: [A.x, 3, A.z - 170], duration: 9, fov: 50 });
    renderer.grade.uniforms.fade.value = 1;
    await d.fade(0, 1.5);
    let t = 0; const SPEED = 2.1;
    const roll = dt => { t += dt; sets.placeChariots(Math.min(t * SPEED, 62)); embers?.update(dt); const p = ours.group.position; game.setFeed([p.x + 2.2, 2.3, p.z - 4.5], [p.x, 1.55, p.z], 30); };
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
    await new Promise(res => { const f = () => { if (t * SPEED >= 62) { game.tickers.delete(f); res(); } }; game.tickers.add(f); });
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
    game.tickers.delete(roll); embers?.dispose(); game.tv.on = false;
    d.end();
  }

  async function apartment() {
    // The Training Center: the District 12 floor. Glass toward the city, because the city likes to look in.
    const P = APT;
    setMood('night', null, 2);
    game.scene.background = new THREE.Color(0x0d0816);
    sets.skyline.position.set(P.x, -12, P.z - 240); sets.skyline.rotation.y = 0;
    audio.setBeds({ crowd: 0, room: 0.7, hum: 0.35, wind: 0.05 }, 2);
    audio.music?.train({ level: 0.7 });
    for (const a of [me, tam]) { a.fixedY = false; a.gesture(null); }
    recolourCloth(me.object, 0x2f3a52, 0x1f2638); recolourCloth(tam.object, 0x3a3f46, 0x25282d); // evening clothes from the stylist
    me.halt(); me.position.set(P.x + 6.0, 0, P.z + 1.5); me.setYaw(-Math.PI / 2);
    tam.halt(); tam.position.set(P.x + 5.4, 0, P.z + 2.3); tam.setYaw(-Math.PI / 2 - 0.4);
    mentor.halt(); mentor.position.set(P.x - 2.0, 0, P.z - 3.7); mentor.setYaw(Math.PI); mentor.play('idle'); mentor.rest = 'idle'; // at the glass, looking down at the city
    escort.halt(); escort.position.set(P.x + 2.6, 0, P.z + 0.5); escort.setYaw(-Math.PI / 2); escort.play('talk');
    const st = sets.stylist; st.halt(); st.position.set(P.x + 0.9, 0, P.z + 1.4); st.setYaw(-0.6);
    player.setMode('locked');
    d.begin({ letterbox: true });
    await d.shot({ from: [P.x + 6.6, 1.7, P.z + 2.2], to: [P.x + 5.6, 1.65, P.z + 1.6], look: [P.x - 4.0, 1.3, P.z - 2.2], duration: 7, fov: 54 });
    renderer.grade.uniforms.fade.value = 1;
    await d.fade(0, 1.5);
    await d.say('', 'The lift opens on the twelfth floor. One whole wall is glass, and on the other side of it the Capitol is lit like a cake on fire.', { duration: 6 });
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
    await new Promise(res => game.interactable(new THREE.Vector3(P.x + 3.0, 0, P.z - 0.6), 'Sit down to dinner', res, 1.6));
    ui.objective('', ''); ui.hint('');
    // dinner: the team at the white table; dessert arrives before anyone has finished the soup
    player.setMode('locked');
    const seats = sets.seats;
    const sit = (a, k) => { const [x, z, ry] = seats[k]; a.halt(); a.position.set(x, 0, z); a.setYaw(ry); a.play('sit'); a.rest = 'sit'; };
    sit(me, 0); sit(tam, 1); sit(mentor, 2); sit(escort, 3); sit(st, 4);
    d.setRig({ key: 1.6, rim: 4, keyColor: 0xffe2c8, rimColor: 0xc8b8ff }); // soft: a white table throws a strong key straight back at the lens
    d.begin({ letterbox: true });
    await d.shot({ from: [P.x + 6.2, 1.9, P.z - 3.6], look: [P.x + 3.8, 0.9, P.z - 0.6], duration: 6, fov: 40, handheld: 0.2 });
    await d.say('', 'Soup the colour of a sunset. Then three courses you don’t have words for. Dessert comes before you’ve finished the soup. In the Capitol, nobody waits for anything.', { duration: 6.5 });
    await d.shot({ from: [P.x + 4.55, 1.38, P.z + 0.55], look: [P.x + 3.02, 1.2, P.z - 0.22], duration: 0, fov: 38 }); // across the table onto the mentor
    mentor.play('sitTalk');
    await d.say(MENTOR, '“Training starts tomorrow. Three days, then the Gamemakers score you, then the interviews. First question: do you two want to be coached together, or apart?”', { duration: 6.5 });
    const c1 = await d.choose('', [
      { label: '“Together.”', detail: 'You trust Tam. Or you want to be able to.', fx: () => { S.flags.coachTogether = true; S.trust++; } },
      { label: '“Apart.”', detail: 'Only one of you can come home. Better not pretend otherwise.', fx: () => { S.flags.coachApart = true; } },
    ]);
    c1.fx();
    tam.lookTarget = me.position.clone().setY(1.2);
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
    await d.say(STYLIST, '“And sleep. Tomorrow the whole Training Center will be looking at the girl from the parade.”', { duration: 4.5 });
    await d.fade(1, 2);
    audio.music?.stop(3);
    d.end();
    await ui.card('Chapter IV', 'Training', 'Twenty-four tributes, one hall, three days. Everyone is watching everyone.', 4);
    ui.screen(`<div class="kicker"><span class="tag">End of Chapter III</span></div><h1 class="title" style="font-size:64px">To be continued</h1>
      <p class="lede">Your parade: ${{ ember: 'the girl on fire', gilded: 'gold, like the Capitol', miner: 'plain and honest' }[S.costume || 'ember']} · ${S.flags.raisedHands ? 'you lifted Tam’s hand' : S.flags.wavedParade ? 'you waved' : 'you gave them nothing'} · coached ${S.flags.coachTogether ? 'together' : 'apart'} · your skill: ${{ snares: 'snares and plants', climb: 'climbing', knife: 'a knife' }[S.skill]}. Sponsor interest: ${S.sponsors}. Trust: ${S.trust}.</p>
      <div class="row"><button class="btn primary" onclick="location.reload()">Play again</button></div>`, null).style.opacity = 1;
  }

  // ── helpers ───────────────────────────────────────────────────────────────
  function setMood(name, sky, ease = 1.5) {
    if (sky) renderer.setSky(ASSET + 'hdri/' + sky, { intensity: MOOD[name].env, rotation: 0.6 });
    renderer.setMood(MOOD[name], ease);
  }

  /** Breathing synthetic flame: embers lifting off two riders and streaming back behind the chariot. */
  function emberTrail(chariot) {
    const N = 260, geo = new THREE.BufferGeometry(), pos = new Float32Array(N * 3), age = new Float32Array(N).map(() => Math.random() * 1.4);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xff7a22, size: 0.045, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
    game.scene.add(pts); renderer.noAO?.add?.(pts);
    const glow = new THREE.PointLight(0xff7a2a, 6, 6, 2); const zone = game.zoneLights([glow], new THREE.Vector3(), Infinity);
    const v = new THREE.Vector3();
    return {
      update(dt) {
        const g = chariot.group.position;
        glow.position.set(g.x, 2.0, g.z); glow.intensity = 1.8 + Math.sin(performance.now() * 0.02) * 0.5 + Math.random() * 0.4;
        for (let i = 0; i < N; i++) {
          age[i] += dt;
          if (age[i] > 1.4) { age[i] = 0; const side = i % 2 ? -0.32 : 0.32; v.set(g.x + side + (Math.random() - 0.5) * 0.35, 1.2 + Math.random() * 0.6, g.z + (Math.random() - 0.5) * 0.2); pos.set([v.x, v.y, v.z], i * 3); }
          else { pos[i * 3 + 1] += dt * (0.9 + Math.random() * 0.4); pos[i * 3 + 2] += dt * 2.4; pos[i * 3] += (Math.random() - 0.5) * dt * 0.6; }
        }
        geo.attributes.position.needsUpdate = true;
      },
      dispose() { game.scene.remove(pts); zone.remove(); },
    };
  }

  /** Every Chapter III set, built once. */
  async function buildSets() {
    const out = {};
    // shared: the city skyline (moved behind whichever set is in use)
    game.loadProgress?.(0.1, 'The prep team is waiting');
    out.skyline = buildSkyline(); game.scene.add(out.skyline); await out.skyline.ready;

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
    out.planted = async (plant, variant, pot, x, z, s = 1) => {
      const g = new THREE.Group(); const p0 = await built(pot); g.add(p0);
      const pl = await prop(plant, { variant, scale: s }); pl.position.y = pot === 'planter_tall' ? 0.46 : 0.19; g.add(pl);
      g.position.set(x, 0, z); game.scene.add(g); return g;
    };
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
    const people = [], tiers = low ? 4 : mid ? 6 : 8, step = low ? 1.1 : mid ? 0.85 : 0.72;
    for (const sx of [-1, 1]) for (let k = 0; k < tiers; k++) for (let z = -40; z > -282; z -= step) {
      if (rnd() < 0.1) continue;
      if (Math.abs(((-z - 20) % 24) - 12) < 0.5) continue; // keep the aisles clear
      people.push({ x: AVE.x + sx * (13.3 + k * 1.05 + 0.5) + (rnd() - 0.5) * 0.2, y: 0.55 * (k + 1), z: AVE.z + z + (rnd() - 0.5) * 0.3, yaw: sx < 0 ? Math.PI / 2 : -Math.PI / 2, template: (rnd() * templates.length) | 0,
        cloth: CAPITOL_CLOTH[(rnd() * 10) | 0], skin: SKIN[[0, 1, 5, 2, 3][(rnd() * 5) | 0]], hair: CAPITOL_HAIR[(rnd() * 8) | 0], scale: 0.93 + rnd() * 0.12, energy: 0.6 + rnd() * 0.8 });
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
      const a = await game.spawn({ sex: rnd() < 0.55 ? 'f' : 'm', outfit: 'Peasant', hair: rnd() < 0.5 ? 'Hair_Buns' : 'Hair_Buzzed', cloth: CAPITOL_CLOTH[(rnd() * 10) | 0], cloth2: CAPITOL_CLOTH[(rnd() * 10) | 0], skin: SKIN[0], hairColor: CAPITOL_HAIR[(rnd() * 8) | 0], lod: 0.6 }, AVE.x + sx * 13.75, AVE.z + z, sx < 0 ? Math.PI / 2 : -Math.PI / 2);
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
      h.traverse(o => { if (o.isMesh) { o.material = mat; o.castShadow = true; o.frustumCulled = false; } });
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
      const ch = { group: g, horses, riders: [] };
      if (k < 11) {
        const [c1, c2] = COSTUMES[k];
        for (const [sx, sex] of [[-0.32, 'f'], [0.32, 'm']]) {
          const a = await game.spawn({ sex, outfit: k % 3 ? 'Peasant' : 'Ranger', hair: sex === 'f' ? 'Hair_Long' : 'Hair_Buzzed', cloth: c1, cloth2: c2, skin: SKIN[(k + (sex === 'f' ? 1 : 3)) % 5], hairColor: HAIR[(k * 3) % 7], lod: 0.7 }, 0, 0, Math.PI);
          a.fixedY = true; ch.riders.push([a, sx]);
        }
      }
      out.chariots.push(ch);
    }
    game.tickers.add(dt => { for (const c of out.chariots) for (const h of c.horses) h.userData.mixer.update(dt * (out.rolling ? 1 : 0.25)); });
    /** Place every chariot for a distance travelled d (metres); your chariot is last in line. */
    out.placeChariots = (dist) => {
      out.rolling = dist > 0 && dist < 62;
      out.chariots.forEach((c, k) => {
        const z = AVE.z - 108 - (11 - k) * 10 - dist; // the leader stops in the forecourt, short of the steps
        c.group.position.set(AVE.x + (k % 2 ? 0.6 : -0.6) * 0, 0, z);
        for (const [a, dx] of c.riders) { a.position.set(c.group.position.x + dx, 0.7, z + 0.1); a.setYaw(Math.PI); }
      });
    };
    out.president = await game.spawn({ hero: true, sex: 'm', outfit: 'Peasant', hair: 'Hair_Beard', cloth: 0xf6f4ee, cloth2: 0xece8df, skin: SKIN[0], hairColor: 0xf0f0ee }, AVE.x, AVE.z - 302.5, 0);
    out.president.fixedY = true; out.president.position.y = 14.3; out.president.name = 'President Snow';
    const parLights = [0, 1, 2].map(k => { const l = new THREE.PointLight(0xffc8e0, 12, 50, 2); l.position.set(AVE.x, 18, AVE.z - 150 - k * 60); return l; });
    game.zoneLights(parLights, new THREE.Vector3(AVE.x, 0, AVE.z - 200), 200);

    // ── Training Center apartment ──
    game.loadProgress?.(0.85, 'Laying the table on the twelfth floor');
    const apt = await built('tc_apartment'); apt.position.copy(APT); game.scene.add(apt);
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
    await put('bronze_whale_statue', -0.6, -3.3, 2.4, [0.6, 0.6, 1.8], { y: 0.9 });
    // the table: chairs round it, food on the stands and the platter, candles down the runner
    out.seats = [];
    const tableX = P.x + 3.8, tz0 = P.z - 0.6;
    for (const [dx, dz, ry] of [[-0.95, -0.9, Math.PI / 2], [0.95, -0.9, -Math.PI / 2], [-0.95, 0.4, Math.PI / 2], [0.95, 0.4, -Math.PI / 2], [0, 2.1, Math.PI]]) {
      const c = await prop('dining_chair_02'); c.position.set(tableX + dx, 0, tz0 + dz); c.rotation.y = ry; game.scene.add(c); seat(c, 0);
      out.seats.push([tableX + dx * 0.82, tz0 + dz * (dz === 2.1 ? 0.9 : 1), ry]);
    }
    world.solid(tableX, tz0, 1.35, 3.55, { h: 0.85 });
    for (const [n, dx, dz, y] of [['strawberry_chocolate_cake', 0, -1.25, 0.975], ['carrot_cake', 0, 0.95, 0.975], ['food_pomegranate_01', -0.07, -0.3, 0.8], ['food_pomegranate_01', 0.08, -0.2, 0.8], ['food_lychee_01', 0.02, -0.36, 0.8], ['food_kiwi_01', -0.06, -0.14, 0.8], ['brass_candleholders', 0, -0.72, 0.795], ['brass_vase_03', 0.02, 0.32, 0.795], ['brass_vase_03', -0.03, 0.42, 0.795]]) {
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
      g.fillStyle = '#ffd34a'; g.font = '600 16px sans-serif'; g.fillText('TONIGHT’S HIGHLIGHTS · DISTRICT 12', 256, 86);
      g.fillStyle = '#c8102e'; g.fillRect(16, 16, 64, 22); g.fillStyle = '#fff'; g.font = '700 13px sans-serif'; g.fillText('REPLAY', 48, 32);
    });
    const aptTv = new THREE.Mesh(new THREE.PlaneGeometry(2.56, 1.44), new THREE.MeshBasicMaterial({ map: recap, color: 0xbdbdbd, toneMapped: false }));
    aptTv.position.set(P.x - 6.932, 1.75, P.z - 0.9); aptTv.rotation.y = Math.PI / 2; game.scene.add(aptTv);
    const menu = canvasTex((g, w, h) => {
      g.fillStyle = '#16101c'; g.fillRect(0, 0, w, h); g.fillStyle = '#e2b24c'; g.font = '700 26px Georgia'; g.textAlign = 'center'; g.fillText('Twelfth Floor · Menu', w / 2, 46);
      g.font = '17px Georgia'; g.fillStyle = '#f4e9f0'; g.textAlign = 'left';
      ['Sunset bisque, cream swirl', 'Lamb in plum sauce', 'Wild rice with green beans', 'Goat cheese and apple', 'Candied orange ice', 'Hot chocolate, whipped', 'Sugared petal cake', '… and 93 more'].forEach((l, i) => g.fillText(l, 34, 92 + i * 40));
    }, 360, 420);
    const menuP = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.7), new THREE.MeshBasicMaterial({ map: menu, color: 0xcfcfcf, toneMapped: false }));
    menuP.position.set(P.x + 6.947, 1.45, P.z - 0.9); menuP.rotation.y = -Math.PI / 2; game.scene.add(menuP);
    const aw = (x, z, w, dd) => world.solid(P.x + x, P.z + z, w, dd, { h: 4 });
    aw(-7.1, 0, 0.2, 9); aw(7.1, 0, 0.2, 9); aw(0, -4.6, 14, 0.2); aw(-3.95, 4.6, 6.3, 0.2); aw(3.95, 4.6, 6.3, 0.2);
    const aptLights = [[-4.9, -0.9, 0xffd8b0, 4.4], [3.8, -0.6, 0xffeedd, 3.6], [3.8, 3.4, 0xffe0c0, 3.0], [-3.8, 3.2, 0xffe0c0, 2.4], [0, 5.6, 0xfff0e0, 1.5]].map(([x, z, c, i]) => { const l = new THREE.PointLight(c, i, 9, 2); l.position.set(P.x + x, 2.8, P.z + z); return l; });
    game.zoneLights(aptLights, P, 14);

    // compile everything before the first shot, so the chapter never stalls
    for (const a of [...out.prep, out.stylist]) a.object.visible = true;
    game.loadProgress?.(0.95, 'Lighting the city');
    try { await renderer.renderer.compileAsync(game.scene, game.camera); } catch { /* compile on first draw */ }
    game.loadProgress?.(1, 'Ready');
    return out;
  }
}
