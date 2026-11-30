import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { prop, built, flat, seat, hang, loadGLTF } from '../engine/assets.js';
import { SKIN, HAIR, recolourCloth } from '../engine/people.js';
import { bakedCrowd, placards } from '../engine/crowd.js';
import { buildSkyline, CAPITOL_CLOTH, CAPITOL_HAIR } from '../world/capitol.js';
import { scatter } from '../world/builders.js';
import { TRAIN_MOOD } from './chapter2.js';
import { LoadingScreen } from '../ui/loading.js';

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
  remake: { fog: [0xf4eef2, 30, 200], sun: [0xffffff, 0.8], sunDir: [0.2, 0.9, 0.3], env: 0.45, bg: 1, exposure: 0.92, saturation: 1.22, contrast: 1.08, vignette: 0.22, bloom: 0.32,
    lift: [0.02, 0.016, 0.022], gain: [1.03, 1.0, 1.04], shadowTint: [0.0, 0.0, 0.01], highlightTint: [0.03, 0.012, 0.03], bleach: 0, grain: 0.01, haze: 0xf4eef2, hazeDensity: 0.00012, rays: 0, scatter: 0.1 },
  // the parade at dusk: a candy sunset, gold and pink, everything glowing
  parade: { ...TRAIN_MOOD.capitol, fog: [0xd890b0, 350, 2200], sun: [0xffb08a, 2.4], sunDir: [0.95, 0.3, -0.08], env: 0.7, exposure: 0.85, saturation: 1.55, contrast: 1.14, bloom: 0.07, haze: 0xe8a8c8, hazeDensity: 0.00006, hazeHeight: -10, hazeFalloff: 0.01, rays: 0, scatter: 0.15 },
  // night in the apartment: the room warm and dim, the city outside burning with light
  night: { ...TRAIN_MOOD.night, exposure: 1.05, saturation: 1.25, bloom: 0.45, fog: [0x140c1c, 200, 2400], haze: 0x1a1024, hazeDensity: 0.0002, scatter: 0.1 },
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
    recolourCloth(me.object, 0xf4f1ec, 0xefebe4); // a white robe
    me.halt(); me.fixedY = true; me.position.set(R.x, 0.22, R.z + 0.42); me.setYaw(Math.PI); me.play('sit'); me.rest = 'sit'; // in the chair, facing the mirror
    player.setMode('locked');
    const prep = sets.prep;
    prep.forEach((a, k) => { a.position.set(R.x + [-0.95, 0.9, 0.2][k], 0, R.z + [0.2, 0.35, 1.45][k]); a.face(me.position.x, me.position.z); a.play(k === 1 ? 'talk' : 'idle'); a.lookTarget = me.position.clone().setY(1.25); });
    d.begin({ letterbox: true });
    renderer.grade.uniforms.fade.value = 1;
    // your face in the mirror wall, ringed with bulbs
    d.shot({ from: [R.x + 0.1, 1.3, R.z - 2.6], to: [R.x + 0.05, 1.28, R.z - 2.2], look: [R.x, 1.15, R.z + 0.5], duration: 8, fov: 34 });
    await d.fade(0, 2.5);
    await d.say('', 'Three hours of scrubbing, stripping, buffing. Every hair below your eyebrows, gone. Your nails filed into perfect ovals.', { duration: 5.5 });
    await d.shot({ from: [R.x + 1.7, 1.55, R.z + 1.6], look: [R.x + 0.4, 1.35, R.z + 0.6], duration: 5, to: [R.x + 1.5, 1.5, R.z + 1.4], fov: 38, handheld: 0.3 });
    await d.say(PREP[1], '“Oh, the eyebrows. When did you last— no, don’t tell me. We’ll fix it. We fix everything.”', { duration: 4.5 });
    await d.say(PREP[0], '“She’s practically a person now!” They all laugh. They talk over you like you’re a chair they’re reupholstering.', { duration: 5 });
    // the stylist: they leave as he comes in, and he's the first person here who looks you in the eye
    prep.forEach((a, k) => { a.lookTarget = null; a.walkTo([[R.x + 2.4, R.z + 2.6], [R.x + 2.6, R.z + 4.4]], { speed: 1.2 + k * 0.1 }); });
    const st = sets.stylist; st.position.set(R.x + 2.6, 0, R.z + 4.2); st.setYaw(Math.PI);
    st.walkTo([[R.x + 2.3, R.z + 2.6], [R.x + 0.6, R.z + 1.5]], { speed: 0.9 }).then(() => { st.face(me.position.x, me.position.z); st.lookTarget = me.position.clone().setY(1.2); });
    await d.shot({ from: [R.x - 1.4, 1.35, R.z + 0.2], look: [R.x + 1.8, 1.45, R.z + 2.6], duration: 5, fov: 40 });
    await d.say('', 'The prep team leaves in a cloud of perfume. The man who comes in is dressed in plain black. His only decoration is a thin line of gold around his eyes.', { duration: 6 });
    await d.shot({ from: [R.x - 0.55, 1.3, R.z + 1.55], look: [R.x + 0.6, 1.55, R.z + 1.5], duration: 0, fov: 32, handheld: 0.2 });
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
    d.shot({ from: [A.x + 22, 22, A.z - 95], to: [A.x + 14, 18, A.z - 120], look: [A.x, 2, A.z - 175], duration: 9, fov: 48 });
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
    await d.shot({ from: [A.x - 9, 6, A.z - 150], look: [A.x + 13, 8, A.z - 186], duration: 4, fov: 40 });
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
    await d.say('The President', '“Welcome. Welcome, tributes. We salute your courage, and your sacrifice.”', { duration: 4.5 });
    await d.shot({ from: [A.x - 1.5, 15.9, A.z - 298.5], look: [A.x, 15.7, A.z - 302.5], duration: 0, fov: 26 });
    await d.say('The President', '“And we wish you, all of you: happy Hunger Games.” He smiles. His mouth is very red, and his eyes don’t move at all.', { duration: 6 });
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
    mentor.halt(); mentor.position.set(P.x - 3.4, 0, P.z - 2.6); mentor.setYaw(Math.PI); mentor.play('idle'); mentor.rest = 'idle';
    escort.halt(); escort.position.set(P.x + 2.6, 0, P.z + 0.5); escort.setYaw(-Math.PI / 2); escort.play('talk');
    const st = sets.stylist; st.halt(); st.position.set(P.x - 1.6, 0, P.z - 0.4); st.setYaw(0.4);
    player.setMode('locked');
    d.begin({ letterbox: true });
    await d.shot({ from: [P.x + 6.6, 1.7, P.z + 2.2], to: [P.x + 5.6, 1.65, P.z + 1.6], look: [P.x - 3, 1.4, P.z - 4.5], duration: 7, fov: 52 });
    renderer.grade.uniforms.fade.value = 1;
    await d.fade(0, 1.5);
    await d.say('', 'The lift opens on the twelfth floor. One whole wall is glass, and on the other side of it the Capitol is lit like a cake on fire.', { duration: 6 });
    await d.say(ESCORT, '“Our floor! Twelve gets the top. It’s the only advantage of being last, darling.”', { duration: 4 });
    await d.end();
    player.setMode('free'); player.distTarget = 2.2;
    ui.objective('The Training Center', 'Dinner is being laid. Look around, then join the others at the table.');
    ui.hint('<span class="key">WASD</span> Move <span class="key">E</span> Look closer');
    const look = [
      [[P.x - 4.5, P.z - 3.8], 'Look out over the city', 'Somewhere down there, a few thousand people are already placing bets on how long you’ll last. The lights don’t go off. They never do.'],
      [[P.x + 3.6, P.z + 4.0], 'Read the menu panel', 'A panel lists a hundred dishes. You touch one, and four minutes later it arrives on a silver tray, still steaming. You think of the Hob.'],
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
    await d.shot({ from: [P.x + 2.6, 1.45, P.z + 1.4], look: [P.x + 4.4, 1.25, P.z - 1.4], duration: 0, fov: 34 });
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

    // ── Remake Centre ──
    const room = await built('remake_room'); room.position.copy(REMAKE); game.scene.add(room);
    out.chair = await prop('BarberShopChair_01'); out.chair.position.set(REMAKE.x, 0, REMAKE.z + 0.4); out.chair.rotation.y = Math.PI; game.scene.add(out.chair); seat(out.chair, 0); // the model faces +z: turned, it faces the mirror wall
    const cart = await prop('CoffeeCart_01'); cart.position.set(REMAKE.x - 1.6, 0, REMAKE.z - 0.6); cart.rotation.y = 0.6; game.scene.add(cart); seat(cart, 0);
    const lamp = new THREE.PointLight(0xfff6fb, 7, 9, 2); lamp.position.set(REMAKE.x, 2.6, REMAKE.z + 0.4);
    const lamp2 = new THREE.PointLight(0xffe6f2, 4, 8, 2); lamp2.position.set(REMAKE.x, 2.2, REMAKE.z - 2.6);
    game.zoneLights([lamp, lamp2], REMAKE, 12);
    const W = (x, z, w, dd) => world.solid(REMAKE.x + x, REMAKE.z + z, w, dd, { h: 3 });
    W(-3.6, 0, 0.2, 7); W(3.6, 0, 0.2, 7); W(0, -3.6, 7, 0.2); W(-0.8, 3.6, 5.4, 0.2);
    out.prep = [];
    for (const [k, sex] of [[0, 'f'], [1, 'm'], [2, 'f']]) {
      const a = await game.spawn({ hero: true, sex, outfit: 'Peasant', hair: sex === 'f' ? 'Hair_Buns' : 'Hair_Buzzed', cloth: CAPITOL_CLOTH[[0, 2, 4][k]], cloth2: CAPITOL_CLOTH[[8, 1, 7][k]], skin: SKIN[0], hairColor: CAPITOL_HAIR[[0, 4, 1][k]] }, REMAKE.x, REMAKE.z + 3);
      a.name = PREP[k]; out.prep.push(a);
    }
    out.stylist = await game.spawn({ hero: true, sex: 'm', outfit: 'Peasant', hair: 'Hair_SimpleParted', cloth: 0x121214, cloth2: 0x0c0c0e, skin: SKIN[1], hairColor: 0x1a1410 }, REMAKE.x + 2.6, REMAKE.z + 4.2, Math.PI);
    out.stylist.name = STYLIST;

    // ── City Circle ──
    game.loadProgress?.(0.35, 'Filling the stands on the City Circle');
    const ave = await built('city_circle'); ave.position.copy(AVE); game.scene.add(ave);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(500, 700).rotateX(-Math.PI / 2), flat(0xf2dfe8, { roughness: 0.5 })); ground.position.set(AVE.x, -0.08, AVE.z - 250); ground.receiveShadow = true; game.scene.add(ground);
    // the stands, packed: a baked crowd on the front tiers, colours from a sweet shop
    const templates = [];
    for (const sex of ['f', 'm']) for (const outfit of ['Peasant', 'Ranger']) for (const [clip, t] of [['railCall', 0.25], ['yes', 0.45], ['idle', 0.3]]) templates.push({ spec: { sex, outfit, hair: sex === 'f' ? (outfit === 'Peasant' ? 'Hair_Buns' : 'Hair_Long') : (outfit === 'Peasant' ? 'Hair_SimpleParted' : 'Hair_Buzzed'), cloth: 0xffffff }, clip, t });
    const people = [], tiers = low ? 3 : mid ? 4 : 6, step = low ? 1.0 : mid ? 0.85 : 0.7;
    for (const sx of [-1, 1]) for (let k = 0; k < tiers; k++) for (let z = -110; z > -292; z -= step) {
      if (rnd() < 0.12) continue;
      people.push({ x: AVE.x + sx * (13 + 1.6 + k * 1.2) + (rnd() - 0.5) * 0.2, y: 0.5 + k * 0.6, z: AVE.z + z + (rnd() - 0.5) * 0.3, yaw: sx < 0 ? Math.PI / 2 : -Math.PI / 2, template: (rnd() * templates.length) | 0,
        cloth: CAPITOL_CLOTH[(rnd() * 10) | 0], skin: SKIN[[0, 1, 5, 2, 3][(rnd() * 5) | 0]], hair: CAPITOL_HAIR[(rnd() * 8) | 0], scale: 0.93 + rnd() * 0.12, energy: 0.6 + rnd() * 0.8 });
    }
    const baked = await bakedCrowd(templates, people, { detail: low ? 0.05 : mid ? 0.06 : 0.08 }); game.scene.add(baked.group);
    const texts = [`${first.toUpperCase()}!!`, 'TWELVE!', 'WE ♥ TAM', 'HAPPY\nHUNGER GAMES', 'DISTRICT\n12', 'MARRY ME\nMARCUS', 'ONE!\nONE!', '♥ ♥ ♥'];
    const signs = placards(texts, people.filter(p => rnd() < 0.05).map(p => ({ x: p.x, y: p.y + 2.1 * p.scale, z: p.z, yaw: p.yaw, sign: (rnd() * texts.length) | 0 }))); game.scene.add(signs.group);
    // a few dozen real people in the front row, who can wave back
    out.cheerers = [];
    for (let k = 0; k < (low ? 10 : 20); k++) {
      const sx = k % 2 ? -1 : 1, z = -150 - k * 6;
      const a = await game.spawn({ sex: rnd() < 0.55 ? 'f' : 'm', outfit: 'Peasant', hair: rnd() < 0.5 ? 'Hair_Buns' : 'Hair_Buzzed', cloth: CAPITOL_CLOTH[(rnd() * 10) | 0], cloth2: CAPITOL_CLOTH[(rnd() * 10) | 0], skin: SKIN[0], hairColor: CAPITOL_HAIR[(rnd() * 8) | 0], lod: 0.6 }, AVE.x + sx * 13.6, AVE.z + z, sx < 0 ? Math.PI / 2 : -Math.PI / 2);
      a.play(['railCall', 'yes'][k % 2]); out.cheerers.push(a);
    }
    // giant screens on masts either side, showing the live feed of your chariot
    out.screens = [];
    for (const sx of [-1, 1]) {
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(16, 9), new THREE.MeshBasicMaterial({ color: 0x111111 }));
      scr.position.set(AVE.x + sx * 13, 8.5, AVE.z - 186); scr.rotation.y = -sx * Math.PI / 2 * 0.6; game.scene.add(scr); out.screens.push(scr);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(16.8, 9.8, 0.6), flat(0x141216, { roughness: 0.4 })); frame.position.copy(scr.position); frame.rotation.copy(scr.rotation); frame.translateZ(-0.35); game.scene.add(frame);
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
        const z = AVE.z - 140 - (11 - k) * 10 - dist;
        c.group.position.set(AVE.x + (k % 2 ? 0.6 : -0.6) * 0, 0, z);
        for (const [a, dx] of c.riders) { a.position.set(c.group.position.x + dx, 0.7, z + 0.1); a.setYaw(Math.PI); }
      });
    };
    out.president = await game.spawn({ hero: true, sex: 'm', outfit: 'Peasant', hair: 'Hair_Beard', cloth: 0xf6f4ee, cloth2: 0xece8df, skin: SKIN[0], hairColor: 0xf0f0ee }, AVE.x, AVE.z - 302.5, 0);
    out.president.fixedY = true; out.president.position.y = 14.3; out.president.name = 'The President';
    const parLights = [0, 1, 2].map(k => { const l = new THREE.PointLight(0xffc8e0, 12, 50, 2); l.position.set(AVE.x, 18, AVE.z - 150 - k * 60); return l; });
    game.zoneLights(parLights, new THREE.Vector3(AVE.x, 0, AVE.z - 200), 200);

    // ── Training Center apartment ──
    game.loadProgress?.(0.85, 'Laying the table on the twelfth floor');
    const apt = await built('tc_apartment'); apt.position.copy(APT); game.scene.add(apt);
    const P = APT, put = async (n, x, z, ry = 0, solid, scale = 1) => { const o = await prop(n, { scale }); o.position.set(P.x + x, 0, P.z + z); o.rotation.y = ry; game.scene.add(o); seat(o, 0); if (solid) world.solid(P.x + x, P.z + z, solid[0], solid[1], { h: 1, ry }); return o; };
    await put('sofa_02', -3.2, -0.2, Math.PI, [2.2, 0.9]);
    await put('modern_coffee_table_01', -3.2, -1.4, 0, [1.2, 0.7]);
    await put('ArmChair_01', -5.2, -1.6, Math.PI / 2, [0.8, 0.8]); await put('ArmChair_01', -1.2, -1.6, -Math.PI / 2, [0.8, 0.8]);
    await put('potted_plant_01', -6.4, -3.8, 0, [0.5, 0.5]); await put('potted_plant_02', 6.4, -3.8, 0, [0.5, 0.5]);
    out.seats = [];
    const tableX = P.x + 3.8, tz0 = P.z - 0.6;
    for (const [k, [dx, dz, ry]] of [[-0.95, -0.9, Math.PI / 2], [0.95, -0.9, -Math.PI / 2], [-0.95, 0.4, Math.PI / 2], [0.95, 0.4, -Math.PI / 2], [0, 2.1, Math.PI]].entries()) {
      const c = await prop('dining_chair_02'); c.position.set(tableX + dx, 0, tz0 + dz); c.rotation.y = ry; game.scene.add(c); seat(c, 0);
      out.seats.push([tableX + dx * 0.82, tz0 + dz * (dz === 2.1 ? 0.9 : 1), ry]); void k;
    }
    world.solid(tableX, tz0, 1.3, 3.5, { h: 0.85 });
    for (const [n, dx, dz] of [['strawberry_chocolate_cake', 0, -1.1], ['carrot_cake', 0.1, 0.9], ['food_lychee_01', -0.2, 0.2], ['food_pomegranate_01', 0.2, -0.3], ['food_kiwi_01', -0.25, -0.5], ['bananas', 0.25, 0.4], ['brass_goblets', -0.3, 1.2]]) {
      const o = await prop(n); o.position.set(tableX + dx, 0.78, tz0 + dz); o.rotation.y = rnd() * 6; game.scene.add(o); seat(o, 0.781);
    }
    const ch2 = await prop('Chandelier_03', { scale: 0.45 }); ch2.position.set(tableX, 3.0, tz0); game.scene.add(ch2); hang(ch2, 3.58); // hung from the ceiling, well above heads
    const aw = (x, z, w, dd) => world.solid(P.x + x, P.z + z, w, dd, { h: 4 });
    aw(-7.1, 0, 0.2, 9); aw(7.1, 0, 0.2, 9); aw(0, -4.6, 14, 0.2); aw(-4, 4.6, 6, 0.2); aw(4, 4.6, 6, 0.2);
    const aptLights = [[-3.2, -1.2, 0xffd8b0, 3.5], [3.8, -0.6, 0xfff0e0, 2.6], [6, 2, 0xffe0c0, 2.5]].map(([x, z, c, i]) => { const l = new THREE.PointLight(c, i, 9, 2); l.position.set(P.x + x, 2.8, P.z + z); return l; });
    game.zoneLights(aptLights, P, 14);

    // compile everything before the first shot, so the chapter never stalls
    for (const a of [...out.prep, out.stylist]) a.object.visible = true;
    game.loadProgress?.(0.95, 'Lighting the city');
    try { await renderer.renderer.compileAsync(game.scene, game.camera); } catch { /* compile on first draw */ }
    game.loadProgress?.(1, 'Ready');
    return out;
  }
}
