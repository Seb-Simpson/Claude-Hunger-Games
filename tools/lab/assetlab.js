// Asset viewer: ?a=name&cam=x,y,z&look=x,y,z  — renders one built asset under District 12 lighting
import * as THREE from 'three';
import { Renderer } from '/src/engine/renderer.js';
import { plane, pbr, built, prop } from '/src/engine/assets.js';
import { MOOD } from '/src/story/chapter1.js';
const q = new URLSearchParams(location.search);
const r = new Renderer(document.getElementById('view'));
await r.setSky('/assets/hdri/bell_park_dawn_2k.hdr', { intensity: 0.75, rotation: 0.6 });
r.setMood(MOOD[q.get('mood') || 'outdoor']);
r.scene.add(plane(80, 80, pbr('gravel_road', { size: 3, color: 0x9a9080 })));
for (const [i, n] of (q.get('a') || 'seam_house_a').split(',').entries()) { const o = n.startsWith('p:') ? await prop(n.slice(2)) : await built(n); o.position.x = i * (parseFloat(q.get('gap')) || 9); o.position.y = parseFloat(q.get('y') || 0); o.rotation.y = parseFloat(q.get('ry') || 0); r.scene.add(o); }
const cam = (q.get('cam') || '7,3.2,9').split(',').map(Number), look = (q.get('look') || '0,1.8,0').split(',').map(Number);
r.camera.position.set(...cam); r.camera.lookAt(...look); r.focus.set(look[0], 0, look[2]);
r.camera.fov = parseFloat(q.get('fov') || 50); r.camera.updateProjectionMatrix();
let last = performance.now();
r.renderer.setAnimationLoop(() => { const now = performance.now(); r.update((now - last) / 1000); r.render((now - last) / 1000, now / 1000); last = now; });
window.__ready = true;
