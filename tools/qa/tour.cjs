// Photo tour + measured audit of whole scenes, unattended.
//
//   node tools/qa/tour.cjs <out-dir> ch1:home ch2:dinner ch3:apartment ... [--q=medium] [--closeups=0] [--frames=10] [--max=240]
//
// For each scene: loads the game straight into it (?qa&fast), plays it with an autopilot (first choice, walk to the
// next thing to use, step into the next trigger), and
//   - saves what the player sees at the start of every camera shot (frames),
//   - whenever the player has control: runs every measured check (src/engine/audit.js) and takes close-ups
//     (faces, seated people side-on at hip height, doors from both sides, things to use, a look round at eye height),
//   - writes report.json and an index.html contact sheet per scene, plus sheet.png (the sheet as one image).
// Needs the dev server (npm run dev) on BASE (default http://localhost:5173/).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');

const args = process.argv.slice(2), opt = {}, scenes = [];
for (const a of args.slice(1)) { const m = /^--(\w+)=(.*)$/.exec(a); if (m) opt[m[1]] = m[2]; else scenes.push(a); }
const OUT = args[0], Q = opt.q || 'medium', CLOSE = opt.closeups !== '0', FRAMES = +(opt.frames || 10), MAX = +(opt.max || 240);
const BASE = process.env.BASE || 'http://localhost:5173/';

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const summary = [];
  for (const sc of scenes) {
    const [ch, scene] = sc.replace('ch', '').split(':');
    const dir = path.join(OUT, sc.replace(':', '-')); fs.mkdirSync(dir, { recursive: true });
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = new Set();
    p.on('pageerror', e => errors.add('PAGEERR ' + e.message + ' @ ' + (e.stack || '').split('\n')[1]));
    p.on('console', m => { if (m.type() === 'error') errors.add(m.text().slice(0, 300)); });
    const t0 = Date.now();
    await p.goto(`${BASE}?chapter=${ch}&scene=${scene}&qa&fast&noload&q=${Q}`);
    await p.waitForFunction(() => window.__ready, null, { timeout: 400000 });
    await p.click('#begin');
    await p.waitForFunction(() => window.game?.player?.actor && !game.loading && window.__qa, null, { timeout: 600000 });
    const shots = [], checks = [];
    const snap = async (name, cam) => {
      if (cam) await p.evaluate(c => { const k = game.camera; k.position.set(...c.from); k.lookAt(...c.look); k.fov = c.fov || 45; k.updateProjectionMatrix(); game.renderer.focus.set(...c.look); game.player.actor.object.visible = !c.hidePlayer; }, cam);
      await p.evaluate(() => window.__render());
      if (cam?.hidePlayer) await p.evaluate(() => { game.player.actor.object.visible = true; });
      const file = `${String(shots.length).padStart(2, '0')}-${name}.png`.replace(/[^\w.-]/g, '');
      await p.screenshot({ path: path.join(dir, file) });
      const caption = await p.evaluate(() => (document.querySelector('.subtitle')?.innerText || '').replace(/\s+/g, ' ').slice(0, 90));
      shots.push({ file, name, caption });
    };
    const pilot = []; let seen = false, lastShot = -1, frames = 0, still = 0, lastKey = '', checkedAt = new Set(), t = 0;
    for (; t < MAX; t++) {
      await p.evaluate(() => window.__advance(1));
      const s = await p.evaluate(() => ({ id: game.sceneId, shot: game.director?.shotId ?? 0, mode: game.player.mode, active: game.director?.active, sub: document.querySelector('.subtitle')?.innerText || '', obj: document.querySelector('.objective .what')?.innerText || '', loading: !!game.loading, choice: !document.querySelector('.choices')?.classList.contains('hidden') }));
      if (s.id === 'ch' + ch + ':' + scene) seen = true; else if (seen) break;
      if (s.shot !== lastShot && s.active && frames < FRAMES) { lastShot = s.shot; frames++; await p.evaluate(() => window.__advance(0.6)); await snap('frame'); }
      const free = (s.mode === 'free' || s.mode === 'guided' || s.mode === 'action') && !s.active && !s.loading;
      const key = s.obj + '|' + s.mode;
      if (free && !checkedAt.has(s.obj)) {
        checkedAt.add(s.obj);
        const r = await p.evaluate(() => __qa.check());
        checks.push({ t, objective: s.obj, ...r });
        if (CLOSE) { const cams = await p.evaluate(() => __qa.cameras()); for (const c of cams) await snap(c.name, c); }
      }
      if (free && key === lastKey) still++; else still = 0;
      lastKey = key;
      if (s.choice || still >= 2) { const did = await p.evaluate(() => __qa.autopilot()); if (did) { still = 0; pilot.push(`${t}s ${did}`); } }
    }
    // scene-wide issues gathered along the way (props, shot framing, routes) + people at the end
    const all = await p.evaluate(() => { __qa.props(); __qa.audit.people(); return __qa.summary(); });
    const report = { scene: sc, seconds: t, wall: Math.round((Date.now() - t0) / 1000), checks, pilot, issues: all, errors: [...errors], shots };
    fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify(report, null, 1));
    fs.writeFileSync(path.join(dir, 'index.html'), sheet(report));
    // the sheet as one image (for a quick look): 4 across
    const sp = await b.newPage({ viewport: { width: 1600, height: 900 } });
    await sp.goto('file://' + path.resolve(dir, 'index.html')); await sp.waitForTimeout(300);
    await sp.screenshot({ path: path.join(dir, 'sheet.png'), fullPage: true }); await sp.close();
    await p.close();
    console.log(`\n== ${sc}: ${t}s of play, ${shots.length} shots, ${all.length} issues, ${errors.size} errors (${report.wall}s)`);
    console.log('  autopilot: ' + pilot.join(' · '));
    for (const c of checks) console.log(`  @${c.t}s “${c.objective}” walk:${JSON.stringify(c.walk)}`);
    for (const i of all) console.log('  ' + i);
    for (const e of errors) console.log('  ERR ' + e);
    summary.push({ scene: sc, issues: all.length, errors: errors.size });
  }
  console.log('\n' + summary.map(s => `${s.scene.padEnd(16)} issues ${s.issues}  errors ${s.errors}`).join('\n'));
  await b.close();
})();

function sheet(r) {
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  return `<!doctype html><meta charset="utf-8"><title>${esc(r.scene)}</title><style>
body{font:13px system-ui;background:#111;color:#ddd;margin:12px}h1{font-size:18px;margin:0 0 6px}ul{margin:4px 0 10px;padding-left:18px;color:#f5b971}
.g{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}.g div{background:#000}.g img{width:100%;display:block}.g p{margin:2px 4px 4px;font-size:11px;color:#aaa;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}</style>
<h1>${esc(r.scene)} — ${r.issues.length} issues, ${r.errors.length} errors</h1><ul>${r.issues.concat(r.errors).map(i => `<li>${esc(i)}</li>`).join('')}</ul>
<div class="g">${r.shots.map(s => `<div><img src="${s.file}"><p><b>${esc(s.name)}</b> ${esc(s.caption)}</p></div>`).join('')}</div>`;
}
