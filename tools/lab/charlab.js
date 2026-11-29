import * as THREE from 'three';
import { Renderer } from '/src/engine/renderer.js';
import { loadClips } from '/src/engine/people.js';
import { Actor } from '/src/engine/actor.js';
import { plane, pbr } from '/src/engine/assets.js';
import { SEAM, SKIN, HAIR } from '/src/engine/people.js';
const r = new Renderer(document.getElementById('view'));
await r.setSky('/assets/hdri/bell_park_dawn_2k.hdr', { intensity: 0.8 });
r.scene.add(plane(30, 30, pbr('cobblestone_floor_04', { size: 2.2 })));
await loadClips();
const specs = [
  { sex: 'f', outfit: 'Peasant', hair: 'Hair_Long', cloth: SEAM[0], cloth2: SEAM[3], skin: SKIN[0], hairColor: HAIR[2], anim: 'idle' },
  { sex: 'm', outfit: 'Peasant', hair: 'Hair_SimpleParted', cloth: SEAM[1], cloth2: SEAM[5], skin: SKIN[2], hairColor: HAIR[0], anim: 'walk' },
  { sex: 'f', outfit: 'Ranger', hair: 'Hair_Buns', cloth: SEAM[2], skin: SKIN[3], hairColor: HAIR[1], anim: 'talk' },
  { sex: 'm', outfit: 'Ranger', hair: 'Hair_Buzzed', cloth: SEAM[4], skin: SKIN[4], hairColor: HAIR[0], anim: 'foldArms' },
  { sex: 'f', outfit: 'Peasant', hair: 'Hair_BuzzedFemale', cloth: 0x2f4a6b, skin: SKIN[5], hairColor: HAIR[4], anim: 'idle', scale: 0.82 },
  { sex: 'm', outfit: 'Peasant', hair: 'Hair_Beard', cloth: SEAM[7], skin: SKIN[1], hairColor: HAIR[3], anim: 'no' },
];
const actors = [];
for (let i = 0; i < specs.length; i++) { const a = await Actor.create(specs[i], r.scene); a.position.set(-3.75 + i * 1.5, 0, 0); actors.push(a); }
r.camera.position.set(0, 1.5, 5.2); r.camera.lookAt(0, 1.0, 0); r.focus.set(0, 0, 0);
let last = performance.now();
r.renderer.setAnimationLoop(() => { const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now; for (const a of actors) a.update(dt); r.render(dt, now / 1000); });
window.__actors = actors; window.__ready = true;
