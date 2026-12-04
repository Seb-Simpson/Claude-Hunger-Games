import * as THREE from 'three';
import { prop, box, flat, seat, built } from '../engine/assets.js';
import { sitNear, solidFor } from '../engine/furniture.js';
import { L, penZ } from '../world/district12.js';
import { scatter } from '../world/builders.js';
import { SKIN, HAIR, recolourCloth } from '../engine/people.js';
import { smoke, motes, lightShaft } from '../engine/atmosphere.js';

/**
 * Chapter I — The Reaping.
 * Every beat below passed the Logic Pass in docs/DESIGN.md §2: where am I, why, who else is here,
 * what would they be doing, how much control do I have, what should I feel, what connects to the next beat.
 */
const PLAYER_AGE = 16;
const PARTNER = { name: 'Tam Rook', age: 17 };
const MOTHER = 'Mother', SISTER = 'Wren';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (a, x, z) => Math.atan2(x - a.position.x, z - a.position.z);

const CH = 'ch1:';
export async function chapterOne(game, { skipTo } = {}) {
  const { director: d, ui, audio, world, renderer, player } = game;
  const rnd = scatter(1, () => {}, 12);
  const S = game.state;
  const first = S.name.split(' ')[0];

  // The distant forest is geometry. A sky-only panorama leaves its light and haze to the scene.
  await renderer.setSky(import.meta.env.BASE_URL + 'assets/hdri/kloofendal_48d_partly_cloudy_puresky_2k.hdr',
    { intensity: MOOD.outdoor.env, rotation: -1.67 });

  // ── Cast ──────────────────────────────────────────────────────────────────
  game.loadProgress?.(0.05, 'Waking the household');
  const me = await game.spawn({ hero: true, sex: 'f', outfit: 'Peasant', hair: 'Hair_Long', cloth: 0x6b6455, cloth2: 0x4d4f46, skin: SKIN[2], hairColor: HAIR[1], scale: 0.97 }, 0, 0);
  game.actors = game.actors.filter(a => a !== me); // the controller updates the player
  player.actor = me;
  const mother = await game.spawn({ hero: true, sex: 'f', outfit: 'Peasant', hair: 'Hair_Buns', cloth: 0x5a6670, cloth2: 0x4a4f52, skin: SKIN[1], hairColor: HAIR[4] }, 0, 0);
  const wren = await game.spawn({ hero: true, sex: 'f', outfit: 'Peasant', hair: 'Hair_Long', cloth: 0x8a7f62, cloth2: 0x6b6455, skin: SKIN[1], hairColor: HAIR[5], scale: 0.8 }, 0, 0);
  wren.name = SISTER; mother.name = MOTHER;
  game.loadProgress?.(0.2, 'Laying out the blue dress');
  await furnishHome(game);
  game.loadProgress?.(0.35, 'Lighting the stove');
  // chimney smoke over the Seam and the mine stack; dust in the light at home
  const smk = smoke(game.scene, [...game.d12.chimneys, new THREE.Vector3(90, 23.2, 78)], { perSource: 12 });
  const dust = motes(game.scene, new THREE.Vector3(L.home.x + 2.2, 1.3, L.home.z - 1.0), new THREE.Vector3(2.2, 1.6, 1.4), 90);
  game.tickers.add(smk.update); game.tickers.add(dust.update);
  game.renderer.noAO?.push(smk.group, dust.points);
  // sunlight through the east and north windows, and the glow it throws back off the floor
  const sunTravel = new THREE.Vector3(-0.75, -0.45, 0.45).normalize();
  const shafts = [
    lightShaft(game.scene, new THREE.Vector3(L.home.x + 3.45, 1.85, L.home.z - 1.44), sunTravel, { length: 3.4, width: 0.9, height: 0.9, strength: 0.26 }),
    lightShaft(game.scene, new THREE.Vector3(L.home.x + 0.0, 1.85, L.home.z - 2.85), sunTravel, { length: 3.0, width: 0.9, height: 0.9, strength: 0.2 }),
  ];
  for (const sh of shafts) game.tickers.add(sh.update);
  const bounce = new THREE.PointLight(0xffc890, 1.2, 4.5, 2); bounce.position.set(L.home.x + 1.5, 1.1, L.home.z - 0.4); game.scene.add(bounce);
  game.zoneLights([bounce], new THREE.Vector3(L.home.x, 0, L.home.z), 9);
  game.zoneLights(game.d12.hall.lights, new THREE.Vector3(0, 0, -34), 8); // the goodbye room's lamps, managed from the start
  game.d12Atmos = { smk, dust, shafts };
  game.loadProgress?.(0.45, 'Gathering every family in District 12');
  const crowd = await populateSquare(game, rnd);
  // build Chapter II now, behind the loading screen, and compile every shader you'll meet in District 12,
  // so nothing stalls the game while you play (walking out of the house, starting cutscenes, the road)
  game.loadProgress?.(0.93, 'Readying the train to the Capitol');
  if (game.onPrep) { game.onPrep(); await game.prep; }
  game.loadProgress?.(0.98, 'Polishing the brass');
  const hallWas = game.d12.hall.group.visible; game.d12.hall.group.visible = true;
  try { await game.renderer.renderer.compileAsync(game.scene, game.camera); } catch { /* older drivers: compile on first draw instead */ }
  { // upload every texture to the GPU now, not the first time it comes into view
    const seen = new Set(), r = game.renderer.renderer;
    game.scene.traverse(o => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'metalnessMap']) if (m[k] && !seen.has(m[k])) { seen.add(m[k]); try { r.initTexture(m[k]); } catch { /* ignore */ } } });
  }
  game.d12.hall.group.visible = hallWas;
  // Submit the actual street geometry during loading. Shader compilation alone skips vertex buffers and skinning textures.
  const streetCamera = game.camera.clone(), door = game.d12.home.exit;
  streetCamera.position.copy(door).y += 1.6; streetCamera.lookAt(0, 1.6, 31);
  const gpu = renderer.renderer, oldTarget = gpu.getRenderTarget();
  const streetTarget = new THREE.WebGLRenderTarget(16, 9, { type: THREE.HalfFloatType });
  try { gpu.setRenderTarget(streetTarget); gpu.render(game.scene, streetCamera); }
  finally { gpu.setRenderTarget(oldTarget); streetTarget.dispose(); }
  game.loadProgress?.(1, 'Ready');
  game.loading = false; game.onLoaded?.();
  ui.hint('<span class="key">WASD</span> Move <span class="key">Shift</span> Jog <span class="key">E</span> Interact');

  // indoors, the rest of the district is behind the walls: don't draw it (see Game.interior)
  game.interior({ x0: L.home.x - 3.7, x1: L.home.x + 3.7, z0: L.home.z - 3.1, z1: L.home.z + 3.1, y1: 3.4, radius: 22 });
  game.interior({ x0: -5, x1: 5, z0: -38, z1: -30, y0: 0.9, y1: 5, radius: 12 }); // the goodbye room
  const scenes = { home, road, signin, pen, reaping, walk, partner, hall };
  const order = Object.keys(scenes);
  let i = Math.max(0, order.indexOf(skipTo || 'home'));
  if (i > 0) await prepareSkip(order[i]);
  for (; i < order.length; i++) { game.sceneId = CH + order[i]; await scenes[order[i]](); }
  return { me, tam: crowd.partner, mentor: crowd.stage.victor, escort: crowd.stage.escort };

  // ══════════════════════════════════════════════════════════════════════════
  async function home() {
    renderer.setMood(MOOD.indoor); audio.setBeds({ room: 1, wind: 0.25, crowd: 0, birds: 0.4, mine: 0.15, dogs: 0.5 }, 0.1);
    game.surface = 'wood';
    const H = game.d12.home;
    const hx = L.home.x, hz = L.home.z;
    // the door stands a crack open for the morning air, but nobody's going anywhere until you're dressed
    const homeDoor = game.door(H.door, { at: H.doorAt, inside: new THREE.Vector3(L.home.x, 1, L.home.z), width: 0.93, height: 2.045, sill: 0.05, label: 'home door', ajar: 0.22, locked: true });
    // she's up before anyone tells her to be: at the east window, watching the Seam wake on reaping day
    me.position.set(hx + 3.0, L.home.floor, hz - 1.44); me.setYaw(Math.PI / 2); player.faceCamera(-Math.PI / 2, 0.18);
    mother.position.set(hx - 2.5, L.home.floor, hz + 1.9); mother.setYaw(-0.5); mother.play('interact'); mother.rest = 'idle';
    sitNear(wren, game.scene, hx + 0.2, hz + 1.62, { face: [hx + 0.65, hz + 0.75] }); // on the stool by the table, turned to the room
    // The room's first visibility pass uses world bounds, including the newly seated mesh.
    wren.object.updateMatrixWorld(true);
    // outside, a neighbour is already on the road with a bucket: the Seam is awake
    const neighbour = await game.spawn(game.resident(rnd, { sex: 'f' }), -2.6, 127, Math.PI);
    neighbour.walkTo([[-2.8, 118], [-2.4, 104]], { speed: 0.75 });
    renderer.grade.uniforms.fade.value = 1;
    d.begin({ letterbox: true });
    // a slow push in behind her: her silhouette against the dirty glass, dust turning in the light
    d.shot({ from: [hx + 0.3, 1.62, hz + 0.7], to: [hx + 1.3, 1.66, hz - 0.2], look: [hx + 3.6, 1.82, hz - 1.5], duration: 10, fov: 44, handheld: 0.35 });
    await d.fade(0, 3);
    audio.music?.district({ level: 0.4 }); // home: a quiet tune, until the square
    await d.say('', 'Reaping day. The mines are closed. Nobody in the Seam sleeps in.', { duration: 4 });
    // her mother's voice: she turns from the window
    me.face(mother.position.x, mother.position.z);
    mother.face(me.position.x, me.position.z); // she turns from the stove to say it
    await d.shot({ from: [hx - 0.9, 1.55, hz + 0.3], look: [hx - 2.5, 1.45, hz + 1.9], duration: 0, fov: 40 });
    mother.play('talk');
    d.handheld = 0.4;
    await d.say(MOTHER, `“I let out the hem of my blue dress last night. It's on your bed, ${first}.”`);
    mother.play('idle');
    await d.shot({ ...d.on(wren, { dist: 0.98, side: -0.28, height: 0.12, look: 0.045, fov: 39, clear: true }), duration: 0 }); // on Wren at her stool, over the table
    await d.say(SISTER, '“It\'s my first reaping. My name\'s only in once. That\'s nothing, right?”');
    const c = await d.choose('', [
      { label: '“Once is nothing. They won\'t pick you.”', detail: 'Reassure her.', fx: () => (S.flags.reassured = true) },
      { label: '“Stand at the back with the twelves. Don\'t look at the cameras.”', detail: 'Tell her how to get through it.', fx: () => (S.flags.advised = true) },
    ]);
    c.fx();
    wren.nod(1.2);
    await d.say(SISTER, S.flags.reassured ? '“…Okay.” She nods. She doesn\'t believe you, but she wants to.' : '“The back. No cameras.” She nods and repeats it under her breath like a lesson.');
    await d.end();
    // hand control back looking across the room toward the curtained corner where the dress is
    me.halt(); me.position.set(L.home.x + 1.3, L.home.floor, L.home.z + 0.3); me.setYaw(-Math.PI / 2 - 0.1);
    player.faceCamera(Math.PI / 2 - 0.1, 0.12); player.camPos.set(0, 0, 0);
    player.distTarget = 1.7; player.dist = 1.7;
    player.setMode('free');
    ui.objective('The Seam · Home', 'Change into your mother\'s blue dress.');
    // the dress lies folded on the bed
    await new Promise(res => game.interactable(new THREE.Vector3(L.home.x - 2.3, L.home.floor, L.home.z - 1.6), 'Put on the blue dress', res, 1.6));
    await d.fade(1, 0.8);
    game.homeDress.visible = false;
    recolourCloth(me.object, 0x4f6f99, 0x2b3a52);
    // you come out from behind the curtain into the room, where there's light and space for the moment
    me.halt(); me.position.set(L.home.x - 1.9, L.home.floor, L.home.z + 1.0); me.setYaw(Math.PI / 2 - 0.3);
    mother.halt(); mother.position.set(L.home.x - 0.6, L.home.floor, L.home.z + 1.9);
    S.flags.blueDress = true;
    await d.fade(0, 0.8);
    await d.begin({ letterbox: true });
    const portrait = me.head.getWorldPosition(new THREE.Vector3());
    await d.shot({ from: [L.home.x + 0.45, portrait.y + 0.1, L.home.z + 0.45], look: portrait, duration: 0, fov: 34 });
    mother.walkTo([[me.position.x + 0.39, me.position.z + 0.26]]).then(() => mother.face(me.position.x, me.position.z));
    await d.wait(1.6);
    me.setYaw(yawTo(me, mother.position.x, mother.position.z));
    // her hand to the side of your head, and it stays there
    const ear = me.head.getWorldPosition(new THREE.Vector3());
    ear.add(new THREE.Vector3(Math.cos(me.yaw) * 0.09, 0.11, -Math.sin(me.yaw) * 0.09));
    mother.gesture('tuckHair', { dur: 3.2, target: ear });
    await d.say(MOTHER, '“There.” She tucks a loose strand behind your ear. Her hand stays a moment longer than it needs to.');
    await d.end();
    ui.objective('The Seam', 'Walk to the square with your family.');
    game.follow(mother, me, [-1.0, 0, 0.35]); game.follow(wren, me, [1.0, 0, 0.5]);
    game.despawn(neighbour);
    homeDoor.unlock([me, mother, wren]); // dressed: now you can all go
    player.setMode('free');
    await new Promise(res => world.zone('leftHome', H.exit.x + 1.5, H.exit.z, 1.6, res));
  }

  async function road() {
    // (the train and the Capitol are built during loading now, not while you walk)
    player.distTarget = 2.6;
    renderer.setMood(MOOD.outdoor); audio.setBeds({ room: 0, wind: 0.7, birds: 0.6, mine: 0.5, clanks: 0.4, crowd: 0.15, dogs: 0.8 }, 3);
    game.surface = 'dirt'; audio.mineWhistle();
    ui.objective('The Seam', 'Walk to the square with your family.');
    // families walk the same way: the whole district is going to the same place
    for (const w of crowd.walkers) w.go();
    audio.bell(0.5, 1); audio.bell(3.5, 1);
    await new Promise(res => world.zone('square', 0, 31, 6, res));
    game.surface = 'stone'; audio.setBeds({ dogs: 0 }, 1);
    // at the edge of the square, the family has to part: Mother to the rope, Wren to the line ahead of you
    player.setMode('locked', { lookLimit: { yaw: player.yaw, range: 1.2 } });
    game.unfollow(mother); game.unfollow(wren);
    mother.walkTo([me.position.x - 0.6, me.position.z - 0.8]).then(() => mother.face(me.position.x, me.position.z));
    wren.walkTo([me.position.x + 0.6, me.position.z - 0.9]).then(() => wren.face(me.position.x, me.position.z));
    await d.wait(1.2);
    await d.say(MOTHER, '“Go and sign in, both of you. I\'ll be behind the rope. I\'ll be right there.”');
    mother.walkTo([[-9, 30], [-11, 14], [-9.5, 12]]).then(() => { mother.face(-9.5, -18); mother.play('foldArms'); });
    crowd.queue.join(wren, true);
    player.setMode('free');
  }

  async function signin() {
    audio.music?.stop(6); // the square is silent: only the crowd, the Peacekeepers, the cameras
    renderer.setMood(MOOD.outdoor);
    ui.objective('The Square', 'Join the girls\' registration line.');
    crowd.queue.trim(3);
    await new Promise(res => world.zone('queueTail', -5, 26.2, 1.4, res));
    // you stand in the line: you can look around, you can't leave it
    crowd.queue.join(me);
    player.setMode('locked', { lookLimit: { yaw: 0, range: 1.6 } });
    player.faceCamera(0, 0.1);
    ui.objective('The Square', 'Wait your turn.');
    await crowd.queue.until(me);
    // at the table: a Peacekeeper clerk, a ledger, a needle
    const clerk = crowd.clerk;
    d.begin({ letterbox: true });
    await d.shot({ from: [me.position.x - 0.35, 1.55, me.position.z + 0.6], look: [-5, 1.35, 15.0], duration: 0, fov: 32, handheld: 0.3 });
    await d.say('Clerk', '“Name.”', { duration: 1.6 });
    await d.shot({ from: [-4.2, 1.45, 15.1], look: [me.position.x, 1.4, me.position.z], duration: 0, fov: 34, handheld: 0.2 });
    await d.say(first, `“${S.name}.”`, { duration: 1.6 });
    await d.say('Clerk', '“Hand.”', { duration: 1.4 });
    await d.shot({ from: [me.position.x + 0.5, 1.6, me.position.z - 0.5], look: [-5, 0.85, 16.1], duration: 0, fov: 30, handheld: 0.6 });
    clerk.play('interact', 0.2, { once: true });
    await d.wait(0.9);
    audio.step('metal', 0.6);
    await d.say('', 'A needle. A bead of blood pressed onto the page next to your name. It doesn\'t hurt. That\'s almost worse.', { duration: 4.5 });
    await d.shot({ from: [-4.2, 1.45, 15.1], look: [me.position.x, 1.4, me.position.z], duration: 0, fov: 34, handheld: 0.2 });
    await d.say('Clerk', `“${S.name}. Sixteen. Girls' side, third section from the front. Move along.”`);
    clerk.play('idle');
    await d.end();
    crowd.queue.leave(me);
    player.setMode('free');
  }

  async function pen() {
    const [z0, z1] = penZ(PLAYER_AGE);
    ui.objective('The Square', 'Take your place with the sixteen-year-old girls.');
    const spot = crowd.playerSpot;
    const mark = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.34, 32).rotateX(-Math.PI / 2), flat(0xd6b77a, { emissive: 0xd6b77a, emissiveIntensity: 0.6, transparent: true, opacity: 0.5 }));
    mark.position.set(spot.x, 0.03, spot.z); game.scene.add(mark);
    // a Peacekeeper at the gate points you in
    const pk = crowd.gatePK; pk.face(me.position.x, me.position.z);
    await new Promise(res => world.zone('penSpot', spot.x, spot.z, 0.7, res));
    game.scene.remove(mark);
    me.walkTo([spot.x, spot.z]);
    player.setMode('locked', { lookLimit: { yaw: 0, range: 1.9 } });
    player.faceCamera(0, 0.08);
    ui.objective('The Square', '');
    ui.hint('');
    // the square fills; the clock is about to strike
    for (const w of crowd.walkers) w.finish?.();
    crowd.queue.flush();
    audio.setBeds({ crowd: 0.55, wind: 0.5, birds: 0.2, mine: 0, hum: 0.6 }, 4);
    await d.wait(5);
    { // the platform camera pans from the crowd to the stage while the line plays
      const cam = game.d12.platformCam; const from = cam.rotation.y, to = cam.userData.aim; let t = 0;
      const pan = dt => { if (t < 1.8 && t + dt >= 1.8) audio.sfx('cough'); t += dt; const k = Math.min(1, Math.max(0, (t - 2.2) / 1.6)); cam.rotation.y = from + (to - from) * k * k * (3 - 2 * k); if (k >= 1) game.tickers.delete(pan); };
      game.tickers.add(pan);
    }
    await d.say('', 'Thousands of people, and almost no sound. Someone coughs. A camera on the platform swivels toward the stage.', { duration: 5 });
    void z0; void z1;
  }

  async function reaping() {
    const st = crowd.stage;
    // the clock strikes two
    audio.bell(0, 0.98); audio.bell(2.2, 0.98);
    audio.setBeds({ crowd: 0.12, wind: 0.45, hum: 0.8 }, 3);
    await d.wait(2.5);
    game.tv.on = true;
    d.begin({ letterbox: true, broadcast: true });
    d.setBroadcast(true, { tag: 'The Reaping', title: 'District 12', sub: 'Live from the Justice Building' });
    // Capitol broadcast: a slow crane down over the crowd onto the stage
    d.shot({ from: [0, 22, 34], to: [0, 7.5, 6], look: [0, 4, -18], lookTo: [0, 3.2, -18], duration: 11, fov: 40, fovTo: 34 });
    game.setFeed([0, 9, 10], [0, 3, -18], 30);
    const atMic = [L.lectern.x, L.lectern.speakerZ];
    await Promise.all([st.mayor.walkTo([[2.2, -20.4], atMic]), d.wait(5.5)]);
    st.mayor.position.x = atMic[0]; st.mayor.position.z = atMic[1];
    st.mayor.setYaw(0); st.mayor.play('talk');
    audio.micTap();
    await d.wait(1.6);
    await d.say('Mayor', '“Out of the ashes of what was once called North America rose Panem: a shining Capitol, ringed by thirteen districts.”', { duration: 5.5 });
    await d.shot({ from: [3.2, 3.4, -11.5], look: [atMic[0], 3.2, atMic[1]], duration: 0, fov: 30 });
    game.setFeed([2, 3.4, -12], [atMic[0], 3.1, atMic[1]], 26);
    await d.say('Mayor', '“Then came the Dark Days. The uprising. Thirteen was destroyed. And from the Treaty of Treason, the Hunger Games.”', { duration: 5.5 });
    await d.say('Mayor', '“A time for repentance, and a time for thanks.”', { duration: 3.2 });
    // the past victors' chair is empty except for one man who doesn't look up
    await d.shot({ from: [8.4, 3.05, -18.0], look: [6.5, 2.3, -21.5], duration: 3.5, fov: 32, handheld: 0.15 });
    st.victor.lookTarget = new THREE.Vector3(st.victor.position.x + Math.sin(st.victor.yaw) * 0.8, 0.6, st.victor.position.z + Math.cos(st.victor.yaw) * 0.8); // eyes on the boards
    await d.say('', 'District 12 has had two victors in seventy years. Only one is alive. He hasn\'t looked up once.', { duration: 4.2 });
    st.mayor.walkTo([[0.4, -19], [2.2, -20.5]]).then(() => sitNear(st.mayor, game.scene, 2.2, -21.15)); // back to his chair
    st.escort.walkTo([[-2.2, -20.4], [0, -17.3]]).then(() => { st.escort.setYaw(0); st.escort.play('talk'); });
    await d.shot({ from: [-1.2, 3.2, -12.6], to: [-0.8, 3.25, -13.4], look: [0, 3.1, -17.3], duration: 5, fov: 30 });
    await d.say('Escort', '“Happy Hunger Games! And may the odds be ever in your favour!”', { duration: 3.8 });
    audio.music?.stop(0);
    audio.ripple(0.15, 2);
    await d.say('Escort', '“As always: ladies first!”', { duration: 2.4 });
    // the walk to the girls' ball
    st.escort.walkTo([[-2.5, -17.4], [-4.2, -17.6]]).then(() => st.escort.face(-4.6, -18.3));
    await d.shot({ from: [-1.6, 3.7, -15.2], look: [-4.6, 3.05, -18.3], duration: 3.5, fov: 30 });
    // Through your eyes: you can see the ball over the heads of the girls in front
    d.setBroadcast(false);
    await d.shot({ from: [me.position.x + 0.15, 1.62 * 0.97, me.position.z - 0.1], look: [-4.6, 3.0, -18.3], duration: 0, fov: 24, handheld: 0.9 });
    audio.setBeds({ crowd: 0, wind: 0.35 }, 2); audio.heartbeat(true, 72);
    st.escort.play('interact', 0.2, { once: true });
    await d.wait(3.2);
    d.setBroadcast(true, undefined, { fanfare: false });
    st.escort.walkTo([[-2.4, -17.4], [0, -17.3]]).then(() => { st.escort.setYaw(0); st.escort.play('pickUp', 0.3, { once: true }); });
    await d.shot({ from: [0.6, 3.1, -14.8], look: [0, 3.05, -17.3], duration: 4.8, fov: 28 });
    audio.micTap();
    await d.wait(0.8);
    audio.heartbeat(true, 96);
    await d.wait(1.6);
    // your name
    d.setBroadcast(false);
    await d.shot({ from: [0.3, 3.15, -15.9], look: [0, 3.05, -17.3], duration: 0, fov: 22 });
    await d.say('Escort', `“${S.name}.”`, { duration: 2.6 });
    // shock: the world goes underwater, the girls around you step away
    audio.muffle(0.85, 0.6); audio.heartbeat(true, 128);
    d.shock(1, 1.2);
    await d.shot({ from: [me.position.x + 0.2, 1.55, me.position.z - 1.1], to: [me.position.x + 0.1, 1.55, me.position.z - 0.75], look: [me.position.x, 1.45, me.position.z], duration: 5, fov: 30, handheld: 1.1 });
    game.feedOnActorFace(me, 1.8);
    for (const g of crowd.near(me.position, 2.4)) {
      const dx = g.position.x - me.position.x, dz = g.position.z - me.position.z, l = Math.hypot(dx, dz) || 1;
      // they shrink back from you, but nobody crosses the ropes of their own pen to do it
      const away = [0.9, 0.6, 0.35].map(k => [g.position.x + dx / l * k, g.position.z + dz / l * k]).find(([x, z]) => !world.blocked(x, z, 0.24, 0) && world.clear(g.position.x, g.position.z, x, z, 0.2, 0));
      if (away) g.walkTo(away, { speed: 0.9 }).then(() => g.face(me.position.x, me.position.z)); else g.face(me.position.x, me.position.z);
    }
    for (const g of crowd.all) g.lookTarget = me.position.clone().setY(1.5);
    await d.wait(2.2);
    await d.say('', 'Every face in the square turns toward you.', { duration: 3 });
    // the giant screens: you are on them
    await d.shot({ from: [me.position.x + 2.5, 1.7, me.position.z + 3.5], look: [-18.5, 6.2, -19], duration: 0, fov: 34, handheld: 0.6 });
    await d.wait(3);
  }

  async function walk() {
    audio.music?.stop(0.3); // the walk to the stage is silent: the crowd, your footsteps, nothing else (playtest note)
    const st = crowd.stage;
    d.end();
    d.shock(0.55, 1);
    // you walk. There's nowhere else to go: a corridor from your spot to the stage, and two Peacekeepers behind you
    const path = [V(me.position.x, 0, me.position.z), V(-2.0, 0, (penZ(PLAYER_AGE)[1] - 0.6)), V(0, 0, (penZ(PLAYER_AGE)[1] - 0.8)), V(0, 0, -11.6), V(0, 0, -15.6), V(-1.9, 0, -16.6)];
    for (const g of game.d12.stageGates) g.disabled = true; // they stand aside for you
    player.setMode('guided', { speed: 0.55, leash: corridor(path, 0.55) });
    player.faceCamera(Math.PI * 0.15, 0.1);
    ui.objective('The Square', 'Walk to the stage.');
    ui.hint('<span class="key">W</span> Walk');
    const [pk1, pk2] = crowd.aislePKs;
    const gz = penZ(PLAYER_AGE)[1] - 0.7;
    pk1.walkTo([[-1.0, -12.2], [-0.75, gz - 1.6]], { speed: 1.6 }).then(() => pk1.face(me.position.x, me.position.z));
    pk2.walkTo([[1.0, -12.2], [0.75, gz - 1.4]], { speed: 1.6 }).then(() => pk2.face(me.position.x, me.position.z));
    const fallIn = () => { if (me.position.x > -1.2) { game.tickers.delete(fallIn); game.follow(pk1, me, [-1.0, 0, -0.9], 1.2); game.follow(pk2, me, [1.0, 0, -0.9], 1.2); } };
    game.tickers.add(fallIn);
    for (const g of crowd.all) g.lookTarget = null;
    let cue = false;
    await new Promise(res => world.zone('stageMark', -1.9, -16.6, 0.6, res, { once: true }));
    void cue;
    game.unfollow(pk1); game.unfollow(pk2);
    pk1.walkTo([[-2.6, -14.8], [-3.2, -13.2]]).then(() => pk1.face(0, 0)); pk2.walkTo([[2.6, -13.2]]).then(() => pk2.face(0, 0));
    player.setMode('locked', { lookLimit: { yaw: 0, range: 1.4 } });
    me.walkTo([-1.9, -16.6]).then(() => me.setYaw(0));
    ui.hint(''); ui.objective('The Stage', '');
    audio.muffle(0.25, 2); audio.heartbeat(true, 100);
    d.shock(0.2, 2);
    d.begin({ letterbox: true, broadcast: true, sting: false });
    d.setBroadcast(true, { tag: 'Female Tribute', title: S.name, sub: 'District 12 · Age 16' });
    await d.shot({ from: [-1.4, 3.3, -12.4], to: [-1.6, 3.3, -13.6], look: [-1.9, 3.0, -16.6], duration: 5, fov: 28 });
    game.setFeed([-1.6, 3.3, -13.6], [-1.9, 3.0, -16.6], 24);
    await d.say('Escort', '“Lovely! Just lovely. And are there any volunteers?”', { duration: 3.4 });
    audio.heartbeat(false);
    await d.shot({ from: [-1.9, 3.3, -16.0], look: [-6, 1.2, -2], duration: 0, fov: 36, handheld: 0.35 });
    await d.wait(1.8);
    await d.say('', 'Nobody moves. In District 12, nobody ever does.', { duration: 3.6 });
    // the crowd's answer: no applause. Somewhere at the back, three fingers rise
    await d.shot({ from: [-1.9, 3.3, -16.0], look: [-4, 1.6, 6], duration: 3.5, fov: 30, handheld: 0.35 });
    const choice = await d.choose('The cameras are on you.', [
      { label: 'Find your mother and sister in the crowd', detail: 'Let the district see who you\'re thinking of.', fx: () => { S.flags.lookedHome = true; S.trust++; } },
      { label: 'Stare straight into the Capitol camera', detail: 'Give them nothing.', fx: () => { S.flags.defiant = true; S.sponsors++; } },
      { label: 'Lift three fingers to your lips', detail: 'The old district farewell.', fx: () => { S.flags.salute = true; S.sponsors++; S.trust++; } },
    ]);
    choice.fx();
    if (S.flags.lookedHome) {
      await d.shot({ from: [-1.9, 3.3, -16.0], look: [-9.5, 1.5, 12], duration: 0, fov: 18, handheld: 0.6 });
      setTimeout(() => mother.nod(1.0), 1400);
      await d.say('', 'Your mother is at the rope. She doesn\'t cry. She nods, once, the way she does when you leave for school.', { duration: 4.5 });
    } else if (S.flags.defiant) {
      await d.shot({ from: [16.7, 2.5, -6.4], look: [-1.9, 3.0, -16.6], duration: 0, fov: 14 });
      game.setFeed([16.7, 2.5, -6.4], [-1.9, 3.0, -16.6], 14);
      setTimeout(() => { const op = crowd.operator; op.face(op.position.x + 3, op.position.z + 2); }, 2200);
      await d.say('', 'You look into the lens until the operator looks away first.', { duration: 3.5 });
    } else {
      await d.shot({ from: [-1.4, 3.2, -14.6], look: [-1.9, 3.1, -16.6], duration: 0, fov: 26 });
      me.gesture('salute', { dur: 6 });
      // one by one, people in the square answer with the same gesture, held up silently
      const answer = crowd.all.filter(a => a !== me && a.position.z > -12 && !a.uniform).sort(() => rnd() - 0.5).slice(0, 34);
      answer.forEach((a, i) => setTimeout(() => a.gesture('raiseHand', { dur: 5.5 - i * 0.08 }), 1800 + i * 110 + rnd() * 300));
      await d.say('', 'You touch three fingers to your lips and hold them out to the square. Silence. Then, one by one, hands rise in the crowd.', { duration: 5 });
      await d.shot({ from: [-1.9, 3.3, -16.0], look: [-4, 1.9, 4], duration: 3.5, fov: 34, handheld: 0.35 });
    }
    void st;
  }

  async function partner() {
    audio.music?.stop(0.3); audio.music?.reaping();
    const st = crowd.stage, boy = crowd.partner;
    d.setBroadcast(true, { tag: 'The Reaping', title: 'District 12', sub: 'Male tribute' }, false);
    await d.shot({ from: [0.6, 3.1, -14.8], look: [0, 3.05, -17.3], duration: 0, fov: 30 });
    await d.say('Escort', '“And now, the boys!”', { duration: 2 });
    st.escort.walkTo([[2.5, -17.4], [4.2, -17.6]]).then(() => { st.escort.face(4.6, -18.3); st.escort.play('interact', 0.2, { once: true }); });
    await d.shot({ from: [1.8, 3.6, -15.0], look: [4.6, 3.0, -18.3], duration: 4.5, fov: 30 });
    st.escort.walkTo([[2.4, -17.4], [0, -17.3]]).then(() => { st.escort.setYaw(0); st.escort.play('pickUp', 0.3, { once: true }); });
    await d.wait(3.8);
    await d.shot({ ...d.on(st.escort, { dist: 2.0, side: 0.3, fov: 38 }), duration: 0 });
    await d.say('Escort', `“${PARTNER.name}.”`, { duration: 2.4 });
    // a boy from the seventeens: you know his face from school, not much more
    const [bz0, bz1] = penZ(PARTNER.age);
    await d.shot({ from: [4.5, 2.6, bz0 - 2.5], look: [boy.position.x, 1.4, boy.position.z], duration: 0, fov: 28, handheld: 0.5 });
    game.feedOnActorFace(boy, 2);
    boy.walkTo([[2.0, bz1 - 0.6], [0.4, bz1 - 0.8], [0.4, -11.6], [0.4, -15.6], [1.9, -16.6]], { speed: 1.0 }).then(() => boy.setYaw(0));
    await d.wait(3);
    await d.shot({ from: [-2.6, 3.2, -15.0], look: [0.4, 2.0, -12], duration: 6, fov: 34 });
    await d.say('', `${PARTNER.name.split(' ')[0]} Rook. His father works the same shift as yours did. He walks like he's counting the steps.`, { duration: 5 });
    await new Promise(r => { const chk = () => (boy.path?.length ? setTimeout(chk, 200) : r()); chk(); });
    // shake hands for the cameras
    const z = -15.95, centreX = -1.48;
    await Promise.all([me.walkTo([[centreX - 0.31, z]], { speed: 0.95 }), boy.walkTo([[centreX + 0.31, z]], { speed: 1.12 })]);
    me.setYaw(Math.PI / 2); boy.setYaw(-Math.PI / 2);
    const grip = me.position.clone().lerp(boy.position, 0.5); grip.y += 1.05;
    const lens = [centreX - 0.25, grip.y + 0.6, z + 2.35], centre = [centreX, grip.y + 0.28, z];
    await d.shot({ from: lens, look: centre, duration: 0, fov: 38 });
    game.setFeed(lens, centre, 38);
    await d.say('Escort', '“Well? Shake hands, you two!”', { duration: 2.4 });
    for (const a of [me, boy]) a.gesture('contact', { dur: 6, target: grip });
    await d.wait(1.6);
    await d.say('', 'His hand is warm, and steady, and he holds on one second too long.', { duration: 3.6 });
    me.gesture(null); boy.gesture(null);
    d.setBroadcast(true, { tag: 'Tributes', title: 'District 12', sub: `${S.name} · ${PARTNER.name}` });
    audio.music?.stop(0.4);
    audio.anthem(14);
    audio.setBeds({ hum: 0.3 }, 4);
    await d.shot({ from: [0, 5.5, -6], to: [0, 8, 4], look: [0, 3, -17], duration: 10, fov: 32 });
    me.setYaw(0); boy.setYaw(0);
    await d.say('Escort', '“Our tributes from District Twelve!”', { duration: 3 });
    await d.wait(4);
    // led into the Justice Building
    const [pk1, pk2] = crowd.aislePKs;
    // between the middle pair of portico columns, Peacekeepers closing in either side
    pk1.walkTo([[-3.2, -18.5], [-1.45, -20.5]]); pk2.walkTo([[3.2, -18.5], [1.45, -20.5]], { speed: 1.18 });
    me.walkTo([[-1.0, -19], [-0.38, -21.0], [-0.36, -23.5], [-0.4, -24.6]], { speed: 1.1 }); await d.wait(0.45); boy.walkTo([[1.0, -19], [0.38, -21.0], [0.36, -23.5], [0.4, -24.6]], { speed: 1.1 });
    await d.shot({ from: [0, 4.2, -11], look: [0, 2.6, -22], duration: 4.5, fov: 32 });
    audio.muffle(0, 1);
    await d.fade(1, 1.4);
    game.tv.on = false;
  }

  async function hall() {
    // inside: thick walls, the crowd is gone, only a clock
    const hall = game.d12.hall;
    hall.group.visible = true;
    d.end();
    audio.setBeds({ crowd: 0, wind: 0.08, hum: 0, room: 1, birds: 0, mine: 0, clanks: 0 }, 0.5);
    audio.heartbeat(false); d.shock(0, 0.5);
    renderer.setMood(MOOD.hall);
    const hs = lightShaft(game.scene, new THREE.Vector3(4.75, 3.7, -34), new THREE.Vector3(-0.8, -0.5, 0.25).normalize(), { length: 4.8, width: 1.3, height: 2.2, strength: 0.18 });
    game.tickers.add(hs.update);
    const hb = new THREE.PointLight(0xffcfa0, 2.2, 4, 2); hb.position.set(1.8, 1.2, -33.4); game.scene.add(hb);
    game.zoneLights([hb], new THREE.Vector3(0, 0, -34), 7);
    me.halt(); me.position.copy(hall.spawn); me.setYaw(Math.PI * 0.85);
    for (const a of [mother, wren]) { a.halt(); game.unfollow(a); }
    mother.position.set(hall.door.x, 0.9, hall.door.z + 3); wren.position.set(hall.door.x + 0.4, 0.9, hall.door.z + 3.2);
    d.begin({ letterbox: true });
    await d.shot({ from: [3.9, 2.7, -31.0], to: [3.6, 2.6, -31.4], look: [-2.6, 1.5, -35.2], duration: 6, fov: 46 });
    await d.fade(0, 1.5);
    await d.say('', 'The Justice Building. Velvet chairs. A carpet worn through in a path from the door. They give you three minutes with each visitor.', { duration: 5 });
    audio.step('wood', 1); audio.step('wood', 0.8);
    // the door is opened from the corridor by a Peacekeeper (it swings into the room), and shut again behind them
    const hallDoor = game.door(hall.hinge, { at: hall.door, inside: new THREE.Vector3(0, 1.9, -34), width: 1.2, height: 2.48, label: 'goodbye room door', reach: 0, stayOpen: true, angle: 1.45 });
    audio.step('wood', 0.8); hallDoor.open(); await d.wait(0.9);
    wren.walkTo([[hall.door.x, hall.door.z], [0.4, -32.4]], { speed: 2.4 }).then(() => wren.face(me.position.x, me.position.z));
    mother.walkTo([[hall.door.x, hall.door.z], [1.2, -32.6]], { speed: 1.2 }).then(() => mother.face(me.position.x, me.position.z));
    await d.shot({ from: [-1.6, 2.40, -34.6], look: [0.5, 2.10, -32.6], duration: 3.5, fov: 34, handheld: 0.4 });
    await d.say(SISTER, `“${first}—”`, { duration: 1.6 });
    // the embrace: Wren in close, Mother around you both
    me.face(0.4, -32.4);
    wren.walkTo([0.42, -32.95], { speed: 1.4 }).then(() => { wren.face(me.position.x, me.position.z); wren.gesture('hug', { dur: 5 }); });
    mother.walkTo([0.95, -33.0], { speed: 1.2 }).then(() => { mother.face(me.position.x - 0.1, me.position.z + 0.3); mother.gesture('hug', { dur: 4.4 }); });
    setTimeout(() => me.gesture('hug', { dur: 4.6 }), 700);
    await d.say('', 'Wren reaches you first and holds on with her whole body. Your mother puts her arms around both of you.', { duration: 4.5 });
    await d.wait(0.8);
    wren.walkTo([0.4, -32.4], { speed: 0.8 }).then(() => wren.face(me.position.x, me.position.z));
    mother.walkTo([1.2, -32.7], { speed: 0.8 }).then(() => mother.face(me.position.x, me.position.z));
    await d.shot({ from: [1.9, 2.40, -34.2], look: [0.5, 2.30, -33.0], duration: 0, fov: 30, handheld: 0.4 });
    mother.gesture('give', { dur: 4 });
    await d.say(MOTHER, '“Something for the road, or something for when the road feels long.” She holds out her faded scarf, folded around a heel of bread and a paper bird.');
    const t = await d.choose('Choose one to carry into the arena.', [
      { label: 'The bread', detail: 'One more supply when it matters.', fx: () => { S.supplies++; S.token = 'bread'; } },
      { label: 'The paper bird', detail: 'A token from home. Wren folded it.', fx: () => { S.trust++; S.token = 'bird'; } },
    ]);
    t.fx();
    await d.say(S.token === 'bread' ? MOTHER : SISTER, S.token === 'bread' ? '“It\'s the corner piece. I saved it.”' : '“One wing says COME HOME. I wrote it small so they wouldn\'t notice.”');
    const promise = await d.choose('', [
      { label: '“I\'ll come home.”', detail: 'Promise them.', fx: () => (S.flags.promised = true) },
      { label: '“Look after each other. Whatever happens.”', detail: 'Ask your mother to be strong for Wren.', fx: () => (S.flags.entrusted = true) },
    ]);
    promise.fx();
    await d.say(MOTHER, S.flags.promised ? '“Then come home.” She says it like it\'s an order, and you love her for it.' : '“We will. You look after you.”');
    await d.say('Peacekeeper', '“Time.”', { duration: 1.6 });
    // out through the door one after the other (it's one leaf wide), Wren a step behind her mother
    mother.walkTo([[hall.door.x - 0.1, hall.door.z], [hall.door.x - 0.3, hall.door.z + 3]], { speed: 1 });
    wren.walkTo([[hall.door.x + 0.15, hall.door.z - 0.9], [hall.door.x + 0.15, hall.door.z], [hall.door.x + 0.45, hall.door.z + 2.2]], { speed: 0.8 });
    await d.shot({ from: [-1.0, 2.45, -34.0], look: [hall.door.x, 2.3, hall.door.z], duration: 5, fov: 34, handheld: 0.5 });
    await d.say('', 'Wren looks back at the door. Then it closes.', { duration: 2.2 });
    hallDoor.close(); await d.wait(1.1); audio.step('wood', 1.2);
    await d.wait(1.2);
    await d.fade(1, 2);
    d.end();
    await ui.card('Chapter II', 'The Journey', 'The train leaves at four. The Capitol is a day and a night away.', 3);
  }

  // ── helpers ───────────────────────────────────────────────────────────────
  async function prepareSkip(scene) {
    const H = game.d12.home;
    renderer.setMood(MOOD.outdoor);
    audio.setBeds({ wind: 0.6, birds: 0.4, crowd: 0.4, mine: 0.3 }, 0.1);
    mother.position.set(-9.5, 0, 12); mother.setYaw(Math.PI); wren.position.set(-6, 0, -18);
    const at = { road: [H.exit.x + 2, H.exit.z], signin: [-5, 28], pen: [-3, 12], reaping: [crowd.playerSpot.x, crowd.playerSpot.z], walk: [crowd.playerSpot.x, crowd.playerSpot.z], partner: [-1.9, -16.6], hall: [0, -24] }[scene] || [0, 30];
    me.position.set(at[0], world.heightAt(at[0], at[1]), at[1]); me.setYaw(Math.PI); player.faceCamera(0, 0.1);
    if (scene === 'road') { game.follow(mother, me, [-1.0, 0, 0.35]); game.follow(wren, me, [1.0, 0, 0.5]); mother.position.set(at[0] - 1, 0, at[1] + 1); wren.position.set(at[0] + 1, 0, at[1] + 1); }
    else { wren.position.copy(crowd.wrenSpot); wren.setYaw(Math.PI); }
    if (['reaping', 'walk', 'partner'].includes(scene)) { crowd.queue.flush(); audio.setBeds({ crowd: 0.12, hum: 0.6 }, 0.1); }
    if (scene === 'walk' || scene === 'partner') { game.tv.on = true; d.begin({ letterbox: false }); }
    if (scene === 'partner' || scene === 'hall') for (const g of game.d12.stageGates) g.disabled = true;
    if (scene === 'partner') { me.setYaw(0); crowd.stage.escort.position.set(0, 1.6, -17.3); crowd.stage.escort.setYaw(0); d.begin({ letterbox: true, broadcast: true }); }
    player.setMode('free');
  }
}

/** Keep a position within `width` of a polyline (the only way forward is the path). */
function corridor(points, width) {
  let progress = 0;
  return p => {
    let best = null, bd = 1e9, bt = 0;
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1], ab = b.clone().sub(a); ab.y = 0;
      const t = THREE.MathUtils.clamp(((p.x - a.x) * ab.x + (p.z - a.z) * ab.z) / ab.lengthSq(), 0, 1);
      const q = a.clone().addScaledVector(ab, t); const dd = Math.hypot(p.x - q.x, p.z - q.z);
      if (dd < bd) { bd = dd; best = q; bt = i + t; }
    }
    if (bt < progress - 0.25) { // no going back
      const i = Math.floor(progress - 0.25), t = progress - 0.25 - i, a = points[i], b = points[Math.min(i + 1, points.length - 1)];
      best = a.clone().lerp(b, t); p.x = best.x; p.z = best.z; return;
    }
    progress = Math.max(progress, bt);
    if (bd > width) { const k = width / bd; p.x = best.x + (p.x - best.x) * k; p.z = best.z + (p.z - best.z) * k; }
  };
}

export const MOOD = {
  // District 12: drained, coal-toned, teal in the shadows and a weak gold in the light, haze lying low
  outdoor: { fog: [0xb4aa98, 65, 300], sun: [0xffdcb8, 3.0], sunDir: [-0.43, 0.74, 0.51], env: 0.6, bg: 0.85, exposure: 0.95, saturation: 0.78, contrast: 1.08, vignette: 0.38, bloom: 0.22,
    lift: [0.010, 0.010, 0.010], gain: [1.03, 1.0, 0.96], shadowTint: [-0.004, 0.004, 0.012], highlightTint: [0.022, 0.012, -0.004], bleach: 0.16,
    haze: 0xb4aa98, hazeDensity: 0.0013, hazeHeight: -2, hazeFalloff: 0.05, rays: 0.35, scatter: 0.45 },
  indoor: { fog: [0x6b6152, 20, 200], sun: [0xffdcb0, 2.6], sunDir: [0.75, 0.45, -0.45], env: 0.2, bg: 0.85, exposure: 1.2, saturation: 0.8, contrast: 1.1, vignette: 0.5, bloom: 0.38,
    lift: [0.008, 0.007, 0.006], gain: [1.07, 1.0, 0.92], shadowTint: [0.0, 0.004, 0.01], highlightTint: [0.03, 0.016, 0.0], bleach: 0.1,
    haze: 0x8a7a64, hazeDensity: 0.002, hazeHeight: 0, hazeFalloff: 0.1, rays: 0.7, scatter: 1.2 },
  hall: { fog: [0x3d3530, 20, 200], sun: [0xffe2c0, 1.6], env: 0.24, exposure: 1.15, saturation: 0.74, contrast: 1.12, vignette: 0.55, bloom: 0.32,
    lift: [0.006, 0.005, 0.006], gain: [1.05, 0.98, 0.92], shadowTint: [0.004, 0.0, 0.006], highlightTint: [0.03, 0.014, 0.0], bleach: 0.14,
    haze: 0x5a4a40, hazeDensity: 0.003, hazeHeight: 0, hazeFalloff: 0.1, rays: 0.5, scatter: 1.0 },
};

/** Height of whatever furniture is under (x,z): cast a ray straight down onto the scene's props. */
function surfaceTop(game, x, z, self) {
  const rc = new THREE.Raycaster(new THREE.Vector3(x, 3, z), new THREE.Vector3(0, -1, 0), 0, 3);
  const inSelf = o => { while (o) { if (o === self) return true; o = o.parent; } return false; };
  const hits = rc.intersectObjects(game.homeProps || [], true).filter(h => !inSelf(h.object));
  return hits.length ? hits[0].point.y : L.home.floor;
}

/** Home furniture, placed where a family of three would put it in a two-room shack. */
async function furnishHome(game) {
  const H = L.home, y = H.floor;
  const put = async (name, x, z, ry = 0, solid = [0.6, 0.6], scale = 1) => {
    const o = await prop(name, { scale }); o.position.set(H.x + x, y, H.z + z); o.rotation.y = ry; game.scene.add(o);
    seat(o, y); // feet on the floorboards: nothing floats, nothing sinks
    (game.homeProps ||= []).push(o); o.updateMatrixWorld(true);
    if (solid) game.world.solid(H.x + x, H.z + z, solid[0], solid[1], { h: 1, y, ry });
    return o;
  };
  const bed = await put('old_bed_frame', -2.5, -1.6, Math.PI / 2, [2.0, 1.1]);
  // the iron frame came bare: a thin mattress, a pillow and a worn quilt (tools/blender/d12_props.py bedding), built in
  // the frame's own coordinates so they take its transform and sit exactly on its spring
  const onBed = o => { o.position.copy(bed.position); o.rotation.copy(bed.rotation); game.scene.add(o); return o; };
  onBed(await built('home_bedding')).userData.label = 'bedding';
  await put('WoodenTable_03', 1.2, 1.6, 0, [1.5, 0.9]);
  solidFor(game.world, await put('wooden_stool_01', 0.2, 1.62, 0.3, null)); // a stool you can sit at the table on (Wren's)
  solidFor(game.world, await put('wooden_stool_02', 2.2, 1.5, -0.4, null));
  solidFor(game.world, await put('folding_wooden_stool', 1.3, 2.55, 0.1, null));
  await put('barrel_stove', -3.0, 2.4, 0, [0.7, 0.7]);
  await put('pot_enamel_01', -3.0, 2.4, 0.5, null).then(o => seat(o, surfaceTop(game, H.x - 3.0, H.z + 2.4, o)));
  await put('painted_wooden_cabinet', 2.3, -2.72, 0, [1.0, 0.5]);
  await put('wooden_bucket_01', -2.2, 2.7, 0, [0.4, 0.4]);
  await put('Rockingchair_01', -2.6, 0.9, 2.2, [0.8, 0.8]);
  await put('Lantern_01', 1.2, 1.6, 0.4, null).then(o => seat(o, surfaceTop(game, H.x + 1.2, H.z + 1.6, o)));
  await put('jug_01', 0.9, 1.7, 0, null).then(o => seat(o, surfaceTop(game, H.x + 0.9, H.z + 1.7, o)));
  await put('wooden_bowl_01', 1.5, 1.4, 0, null).then(o => seat(o, surfaceTop(game, H.x + 1.5, H.z + 1.4, o)));
  await put('wicker_basket_01', 3.15, -2.0, 0, [0.5, 0.5]);
  await put('wooden_broom', 3.3, 2.6, 0.3, null);
  await put('wooden_bucket_02', -3.15, 1.4, 0.8, [0.4, 0.4]);
  await put('vintage_oil_lamp', -2.5, -1.6, 0, null).then(o => { o.position.set(H.x - 3.25, 0, H.z - 2.6); seat(o, surfaceTop(game, H.x - 3.25, H.z - 2.6, o)); });
  await put('wooden_cutting_board', 1.75, 1.55, 0.2, null).then(o => seat(o, surfaceTop(game, H.x + 1.75, H.z + 1.55, o)));
  await put('yellow_onion', 1.85, 1.45, 0, null).then(o => seat(o, surfaceTop(game, H.x + 1.85, H.z + 1.45, o)));
  // her mother's blue dress, laid out on the quilt for her (cloth-simulated onto this bed in Blender)
  const dress = onBed(await built('dress')); game.homeDress = dress; dress.userData.label = 'blue dress';
  dress.traverse(m => { if (m.isMesh) m.castShadow = true; });
  // warm light from the stove side, cool daylight from the window
  const warm = new THREE.PointLight(0xff9a50, 5, 5, 2); warm.position.set(H.x - 2.8, 1.0, H.z + 2.2); game.scene.add(warm);
  // daylight pouring through the front window, with shadows so it reads as a beam
  // the sun is outside: its light reaches the room only through the window opening
  const sun = new THREE.SpotLight(0xffe6c4, 90, 16, 0.42, 0.6, 1.4); sun.position.set(H.x + 6.2, 3.1, H.z - 1.9); sun.target.position.set(H.x - 1.0, 0.3, H.z - 0.6);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(1024); sun.shadow.bias = -0.0004; game.scene.add(sun, sun.target);
  const fill = new THREE.PointLight(0xc9d6e0, 3.5, 8, 2); fill.position.set(H.x + 0.5, 2.2, H.z + 0.2); game.scene.add(fill);
  game.homeLights = [warm, sun, fill];
  game.zoneLights([warm, sun, fill], new THREE.Vector3(H.x, 0, H.z), 9);
}

/** Everyone in the square, with the queue system that moves arrivals from the road to the pens. */
async function populateSquare(game, rnd) {
  const all = [], walkers = [];
  const low = game.renderer.quality === 'low';
  const perPen = low ? 3 : 5;
  const spotsTaken = [];
  const free = (x, z, r = 0.8) => !spotsTaken.some(p => Math.hypot(p[0] - x, p[1] - z) < r);
  const take = (x, z) => spotsTaken.push([x, z]);
  const [pz0, pz1] = penZ(PLAYER_AGE);
  const playerSpot = V(-5.2, 0, (pz0 + pz1) / 2 + 0.2); take(playerSpot.x, playerSpot.z);
  const facing = (x, z) => Math.atan2(0 - x, -18 - z);
  const penSpot = (age, sex) => {
    const [z0, z1] = penZ(age), sx = sex === 'f' ? -1 : 1;
    for (let k = 0; k < 40; k++) {
      const x = sx * (2.0 + rnd() * (L.pens.outer - 2.6)), z = z0 + 0.45 + rnd() * (z1 - z0 - 0.9);
      if (free(x, z)) { take(x, z); return [x, z]; }
    }
    return [sx * 8, (z0 + z1) / 2];
  };
  // pens
  game.loadProgress?.(0.5, 'Filling the pens, eighteens at the front');
  for (const age of L.pens.ages) for (const sex of ['f', 'm']) {
    const n = age === PLAYER_AGE && sex === 'f' ? perPen + 3 : perPen;
    for (let k = 0; k < n; k++) {
      const [x, z] = age === PLAYER_AGE && sex === 'f' && k < 4 ? nearPlayer() : penSpot(age, sex);
      const a = await game.spawn(game.resident(rnd, { sex, kid: true }), x, z, facing(x, z) + (rnd() - 0.5) * 0.4);
      a.rest = 'idle'; a.solidR = 0.25; all.push(a);
    }
  }
  function nearPlayer() {
    for (let k = 0; k < 60; k++) { const x = playerSpot.x + (rnd() - 0.5) * 3.2, z = playerSpot.z + (rnd() - 0.5) * 2.2; if (z > pz0 + 0.4 && z < pz1 - 0.4 && x < -1.9 && free(x, z, 0.85)) { take(x, z); return [x, z]; } }
    return penSpot(PLAYER_AGE, 'f');
  }
  const wrenSpot = V(...(() => { const s = penSpot(12, 'f'); return [s[0], 0, s[1]]; })());
  game.wrenSpot = wrenSpot;
  // the partner stands among the seventeens
  const [bx, bz] = penSpot(PARTNER.age, 'm');
  const partner = await game.spawn({ hero: true, sex: 'm', outfit: 'Peasant', hair: 'Hair_SimpleParted', cloth: 0x5c5a52, cloth2: 0x3f4240, skin: SKIN[2], hairColor: HAIR[0], scale: 1.02 }, bx, bz, facing(bx, bz));
  partner.name = PARTNER.name; all.push(partner);
  // families behind the pens and along the sides, adults only
  const famSpots = [];
  for (let k = 0; k < (low ? 14 : 28); k++) famSpots.push(rnd() < 0.55 ? [(rnd() - 0.5) * 2 * 13 + (rnd() < 0.5 ? -1 : 1) * 0, 10.6 + rnd() * 3] : [(rnd() < 0.5 ? -1 : 1) * (15.3 + rnd() * 6), -10 + rnd() * 18]);
  game.loadProgress?.(0.7, 'Families taking their places behind the ropes');
  for (const [x, z] of famSpots) {
    if (Math.abs(x) < 8 && z > 10) { if (Math.abs(x) < 7.5 && Math.abs(x) > 2.6) continue; }
    if (!free(x, z, 0.9)) continue; take(x, z);
    const a = await game.spawn(game.resident(rnd, { merchant: rnd() < 0.3 }), x, z, facing(x, z));
    a.solidR = 0.25; if (rnd() < 0.35) a.play('foldArms'); all.push(a);
  }
  // Peacekeepers: aisle, stairs, perimeter, sign-in, the gate to your pen
  const pks = [];
  for (const [x, z, yaw] of [[-1.15, -12.0, 0], [1.15, -12.0, 0], [-1.0, 4, Math.PI / 2], [1.0, -6, -Math.PI / 2], [-14.8, -12, Math.PI / 2], [14.8, -12, -Math.PI / 2], [-15, 9.6, Math.PI / 2], [15, 9.6, -Math.PI / 2], [-5.6, 14.6, 0], [5.6, 14.6, 0], [-3, 31, Math.PI], [3, 31, Math.PI], [-1.0, pz1 - 0.2, -Math.PI / 2]]) {
    const a = await game.spawn(game.peacekeeper(rnd), x, z, yaw); a.solidR = 0.28; pks.push(a); a.rest = 'idle';
  }
  for (const a of pks) a.uniform = true;
  const gatePK = pks.at(-1);
  // the Capitol camera operator on the scaffold, behind the platform camera
  const opYaw = Math.atan2(0 - 17.4, -18 + 5.7);
  const operator = await game.spawn({ sex: 'm', outfit: 'Peasant', hair: 'Hair_Buzzed', cloth: 0xc23f8e, cloth2: 0x2b2f6a, skin: SKIN[0], hairColor: 0x8fd3e8 }, ...game.freeSpot(17.45, -5.75, 0.3), opYaw);
  operator.name = 'camera operator'; operator.uniform = true;
  const aislePKs = [pks[0], pks[1]];
  game.loadProgress?.(0.82, 'Peacekeepers taking their posts');
  const clerk = await game.spawn({ ...game.peacekeeper(rnd), hero: true }, -5, 15.0, 0); pks.push(clerk);
  const clerk2 = await game.spawn(game.peacekeeper(rnd), 5, 15.0, 0); pks.push(clerk2);
  // the guards on the barricades at the square's far corners, facing in
  for (const [x, z] of game.d12.barricadePosts) { const g = await game.spawn(game.peacekeeper(rnd), ...game.freeSpot(x, z + 0.8, 0.3, [x, -20]), 0); g.play('idle'); pks.push(g); }
  // the stage party
  const stage = {
    mayor: await game.spawn({ hero: true, sex: 'm', outfit: 'Peasant', hair: 'Hair_Beard', cloth: 0x2a2f3a, cloth2: 0x22262e, skin: SKIN[0], hairColor: 0x8c8378 }, 2.2, -21.3, 0),
    escort: await game.spawn({ hero: true, sex: 'f', outfit: 'Peasant', hair: 'Hair_Buns', cloth: 0xd23d8e, cloth2: 0xb02d78, skin: SKIN[0], hairColor: 0xe07ab8 }, -2.2, -21.3, 0),
    victor: await game.spawn({ hero: true, sex: 'm', outfit: 'Peasant', hair: 'Hair_Beard', cloth: 0x3e3a34, cloth2: 0x2c2a27, skin: SKIN[1], hairColor: HAIR[3] }, 6.5, -21.5, 0),
  };
  for (const a of Object.values(stage)) a.position.y = 1.6;
  // the stage party in the dignitaries' chairs: mayor and escort in the middle pair, the victor alone at the end
  sitNear(stage.mayor, game.scene, 2.2, -21.15); sitNear(stage.escort, game.scene, -2.2, -21.15); sitNear(stage.victor, game.scene, 6.5, -21.15); stage.escort.formal = true;
  // the registration queue
  const queue = makeQueue(game, rnd, all, penSpot, facing);
  game.loadProgress?.(0.9, 'The queue forms at the sign-in tables');
  for (let k = 0; k < 6; k++) { const a = await game.spawn(game.resident(rnd, { sex: 'f', kid: true }), -5, 18 + k * 0.9, Math.PI); queue.join(a); all.push(a); }
  // walkers on the Seam road, heading in
  for (let k = 0; k < (low ? 6 : 12); k++) {
    const z = 40 + rnd() * 70, x = (rnd() - 0.5) * 5;
    const kid = rnd() < 0.5, sex = rnd() < 0.5 ? 'f' : 'm';
    const a = await game.spawn(game.resident(rnd, { kid, sex }), x, z, Math.PI);
    all.push(a); a.solidR = 0.25;
    const w = {
      go: () => a.walkTo([[x * 0.6, 34]], { speed: 1.2 + rnd() * 0.3 }).then(() => {
        if (kid && sex === 'f') queue.join(a);
        else { const s = [(rnd() < 0.5 ? -1 : 1) * (15.5 + rnd() * 5), -8 + rnd() * 16]; a.walkTo([[s[0] * 0.5, 28], [Math.sign(s[0]) * 16.5, 12], s]).then(() => a.face(0, -18)); } // round the end of the rope line, not through it
      }),
      finish: () => { if (a.path?.length) { a.halt(); const s = penSpot(14, sex); a.position.set(s[0], 0, s[1]); a.setYaw(facing(...s)); a.play('idle'); } },
    };
    walkers.push(w);
  }
  return {
    all, walkers, queue, clerk, gatePK, aislePKs, stage, partner, playerSpot, wrenSpot, operator,
    near: (p, r) => all.filter(a => a !== partner && Math.hypot(a.position.x - p.x, a.position.z - p.z) < r),
  };
}

/** The girls' registration line. Front person is processed every few seconds, then walks to her pen. */
function makeQueue(game, rnd, all, penSpot, facing) {
  const line = [], X = -5, Z0 = 17.4, GAP = 0.85, TIME = 2.8;
  let timer = TIME, playerWait = null;
  const slot = i => [X + (rnd() - 0.5) * 0.12, Z0 + i * GAP];
  const relayout = () => line.forEach((a, i) => { const [x, z] = slot(i); if (Math.hypot(a.position.x - x, a.position.z - z) > 0.2) a.walkTo([x, z], { speed: 0.9 }).then(() => a.setYaw(Math.PI)); });
  const toPen = (a, isWren) => {
    const age = isWren ? 12 : [18, 17, 15, 14, 13, 12][(rnd() * 6) | 0];
    const s = isWren ? null : penSpot(age, 'f');
    const target = isWren ? [game.wrenSpot?.x ?? -6, game.wrenSpot?.z ?? 8] : s;
    const [z0, z1] = penZ(age);
    a.walkTo([[-3.1, 16.4], [-0.5, 12], [-0.5, z1 - 0.65], [-2.2, z1 - 0.65], target], { speed: 1.25 }).then(() => a.setYaw(facing(...target)));
  };
  const q = {
    join(a, isWren = false) { a.isWren = isWren; line.push(a); relayout(); },
    leave(a) { const i = line.indexOf(a); if (i >= 0) line.splice(i, 1); relayout(); },
    trim(n) { while (line.length > n) { const a = line.splice(n, 1)[0]; if (!a.isWren) toPen(a); else { line.splice(n, 0, a); break; } } relayout(); },
    flush() { for (const a of line.splice(0)) if (a !== game.player.actor) { a.halt(); const s = a.isWren ? [game.wrenSpot.x, game.wrenSpot.z] : penSpot(15, 'f'); a.position.set(s[0], 0, s[1]); a.setYaw(facing(...s)); a.play('idle'); } },
    until(a) { return new Promise(res => (playerWait = { a, res })); },
  };
  const prev = game.onFrame;
  game.onFrame = dt => {
    prev?.(dt);
    if (!line.length) return;
    const front = line[0];
    if (front.path?.length) return;
    if (playerWait && front === playerWait.a) { const r = playerWait.res; playerWait = null; r(); return; }
    if (front === game.player.actor) return;
    if ((timer -= dt) > 0) return;
    timer = TIME + rnd() * 1.4;
    line.shift(); toPen(front, front.isWren); relayout();
  };
  return q;
}
