// Read a playtest notes file (downloaded from the game with B / pause menu) and, optionally, re-shoot each note
// from the same camera in the current build to compare before/after.
//
//   node tools/qa/notes.cjs <notes.html> <out-dir> [--reshoot] [--q=medium]
//
// Writes note-N.jpg (the player's picture) and, with --reshoot, note-N-now.png (the same view in this build),
// and prints one line per note: scene, objective, position, what they wrote.
const fs = require('fs'), path = require('path');
const [file, out, ...rest] = process.argv.slice(2);
const opt = Object.fromEntries(rest.map(a => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]));
const html = fs.readFileSync(file, 'utf8');
const notes = JSON.parse(/<script type="application\/json" id="notes">([\s\S]*?)<\/script>/.exec(html)[1]);
const images = [...html.matchAll(/<img src="(data:image\/jpeg;base64,[^"]+)"/g)].map(m => m[1]);
fs.mkdirSync(out, { recursive: true });
notes.forEach((n, i) => {
  if (images[i]) fs.writeFileSync(path.join(out, `note-${i + 1}.jpg`), Buffer.from(images[i].split(',')[1], 'base64'));
  console.log(`${i + 1}. [${n.scene}] “${n.note}” — ${n.objective || ''}${n.subtitle ? ' / ' + n.subtitle.slice(0, 60) : ''} @ ${n.player ? `${n.player.x},${n.player.y},${n.player.z}` : '-'} cam ${n.camera.pos.join(',')}${n.cutscene ? ' (cutscene)' : ''}`);
});
if (!opt.reshoot) process.exit(0);

(async () => {
  const { chromium } = require('playwright');
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const BASE = process.env.BASE || 'http://localhost:5173/';
  // one page per scene: load the scene, let it settle, then put player and camera where each note was taken
  const byScene = {};
  notes.forEach((n, i) => (byScene[n.scene] ||= []).push(i));
  for (const [scene, list] of Object.entries(byScene)) {
    const m = /^ch(\d):(\w+)$/.exec(scene); if (!m) { console.log('skip (not a chapter scene):', scene); continue; }
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
    await p.goto(`${BASE}?chapter=${m[1]}&scene=${m[2]}&fast&noload&q=${opt.q || 'medium'}`);
    await p.waitForFunction(() => window.__ready, null, { timeout: 400000 });
    await p.click('#begin');
    await p.waitForFunction(() => window.game?.player?.actor && !game.loading, null, { timeout: 600000 });
    await p.evaluate(() => window.__advance(4));
    for (const i of list) {
      const n = notes[i];
      await p.evaluate(n => {
        if (n.player) { game.player.position.set(n.player.x, n.player.y, n.player.z); game.player.actor.setYaw(n.player.yaw); }
        const c = game.camera; c.position.set(...n.camera.pos); c.lookAt(c.position.x + n.camera.dir[0], c.position.y + n.camera.dir[1], c.position.z + n.camera.dir[2]); c.fov = n.camera.fov; c.updateProjectionMatrix();
        window.__render();
      }, n);
      await p.screenshot({ path: path.join(out, `note-${i + 1}-now.png`) });
    }
    await p.close();
  }
  await b.close();
})();
