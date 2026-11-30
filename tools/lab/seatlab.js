import * as THREE from 'three';
import { Renderer } from '/src/engine/renderer.js';
import { loadClips, SEAM, SKIN, HAIR } from '/src/engine/people.js';
import { Actor } from '/src/engine/actor.js';
import { plane, pbr, prop } from '/src/engine/assets.js';
import { seatOf, sitOn } from '/src/engine/furniture.js';
import { RIG } from '/src/engine/audit.js';

/**
 * Seat lab: every seat in the library with a person sat on it by sitOn(), side by side, plus the numbers
 * (seat height found, how far the buttocks are from the surface under them). ?only=name to look at one.
 *   __lab.view(i)   frame seat i side-on;   __lab.report   per seat: { name, seatY, yawDeg, gapCm }
 */
const SEATS = ['dining_chair_02', 'ArmChair_01', 'GreenChair_01', 'WoodenChair_01', 'Rockingchair_01', 'BarberShopChair_01', 'Sofa_01', 'sofa_02', 'sofa_03', 'mid_century_lounge_chair', 'modern_arm_chair_01', 'Ottoman_01', 'wooden_stool_01', 'wooden_stool_02', 'folding_wooden_stool', 'painted_wooden_bench', 'vintage_day_bed'];
const q = new URLSearchParams(location.search), only = q.get('only');
const r = new Renderer(document.getElementById('view'));
await r.setSky('/assets/hdri/bell_park_dawn_2k.hdr', { intensity: 0.9 });
r.scene.add(plane(80, 80, pbr('old_wooden_floor_01', { size: 2 })));
await loadClips();
const list = only ? [only] : SEATS, report = [], spots = [];
const ray = new THREE.Raycaster();
for (const [i, n] of list.entries()) {
  const o = await prop(n); o.position.set(i * 2.6, 0, 0); o.rotation.y = 0.5; r.scene.add(o); o.updateMatrixWorld(true);
  const a = await Actor.create({ sex: i % 2 ? 'm' : 'f', outfit: 'Peasant', hair: 'Hair_Long', cloth: SEAM[i % 8], skin: SKIN[i % 6], hairColor: HAIR[1] }, r.scene);
  const s = sitOn(a, o);
  a.mixer.update(0.5); a.object.updateMatrixWorld(true);
  const pel = a.bones.pelvis.getWorldPosition(new THREE.Vector3());
  ray.set(pel.clone().setY(pel.y + 0.05), new THREE.Vector3(0, -1, 0)); const hit = ray.intersectObject(o, true)[0];
  report.push({ name: n, seatY: s && +s.y.toFixed(3), half: s && +s.half.toFixed(2), back: s?.hasBack, yawDeg: s && Math.round(THREE.MathUtils.radToDeg(s.yaw)), gapCm: hit ? Math.round((pel.y - RIG.seatDrop - hit.point.y) * 100) : null });
  spots.push({ o, a });
}
window.__lab = {
  report,
  view(i) { const { o } = spots[i]; const c = r.camera, p = o.position; c.position.set(p.x + 2.2, 0.75, p.z + 0.5); c.lookAt(p.x, 0.55, p.z); c.fov = 45; c.updateProjectionMatrix(); r.focus.copy(p); r.render(1 / 60, 0); },
};
window.__ready = true;
