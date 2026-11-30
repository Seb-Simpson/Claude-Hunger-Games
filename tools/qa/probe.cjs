// Scripted look at one moment of a scene: load it, run steps, take pictures, print measurements.
//
//   node tools/qa/probe.cjs <scene e.g. ch3:parade> <out-prefix> <steps.json | inline JSON> [--q=medium] [--qa]
//
// steps: {adv: seconds} | {until: "js expr", max} | {shot: name, cam?: {from, look, fov}, camExpr?: "js returning cam"} | {eval: "js"} | {log: "js expr"}
//        {key: "KeyW", hold: seconds} | {choose: 1}
const { chromium } = require('playwright');
const fs = require('fs');
const [scene, prefix, stepsArg, ...rest] = process.argv.slice(2);
const opt = Object.fromEntries(rest.map(a => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]));
const steps = JSON.parse(fs.existsSync(stepsArg) ? fs.readFileSync(stepsArg, 'utf8') : stepsArg);
const BASE = process.env.BASE || 'http://localhost:5173/';
(async () => {
  const [, ch, sc] = /^ch(\d):(\w+)$/.exec(scene) || [];
  const url = scene === 'sandbox' ? `${BASE}?sandbox&fast&noload&q=${opt.q || 'medium'}` : `${BASE}?chapter=${ch}&scene=${sc}&fast&noload&q=${opt.q || 'medium'}${opt.qa ? '&qa' : ''}`;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: +(opt.w || 1280), height: +(opt.h || 720) } });
  const errors = new Set();
  p.on('pageerror', e => errors.add('PAGEERR ' + e.message + ' @ ' + (e.stack || '').split('\n')[1]));
  p.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && /sitOn|sitNear|seat/.test(m.text()))) errors.add(m.type() + ': ' + m.text().slice(0, 300)); });
  const t0 = Date.now();
  await p.goto(url);
  await p.waitForFunction(() => window.__ready, null, { timeout: 400000 });
  await p.click('#begin');
  await p.waitForFunction(() => window.game?.player?.actor && !game.loading, null, { timeout: 600000 });
  console.log('loaded in', ((Date.now() - t0) / 1000).toFixed(0) + 's');
  for (const s of steps) {
    if (s.key) { await p.evaluate(k => game.input.down.add(k), s.key); await p.evaluate(x => window.__advance(x), s.hold || 1); await p.evaluate(k => game.input.down.delete(k), s.key); }
    if (s.adv) await p.evaluate(x => window.__advance(x), s.adv);
    if (s.until) { let t = 0; while (t < (s.max || 120) && !(await p.evaluate(s.until))) { await p.evaluate(() => window.__advance(1)); t++; } console.log('until', s.until.slice(0, 60), '→', t + 's', t >= (s.max || 120) ? 'TIMEOUT' : ''); }
    if (s.choose) { await p.evaluate(n => document.querySelectorAll('.choices .choice')[n - 1]?.click(), s.choose); await p.evaluate(() => window.__advance(0.5)); }
    if (s.eval) await p.evaluate(s.eval);
    if (s.log) console.log((s.label || s.log).slice(0, 60).padEnd(60), JSON.stringify(await p.evaluate(s.log)));
    if (s.shot) {
      if (s.camExpr) s.cam = await p.evaluate(s.camExpr);
      if (s.cam) await p.evaluate(c => { const k = game.camera; k.position.set(...c.from); k.lookAt(...c.look); k.fov = c.fov || 45; k.updateProjectionMatrix(); game.renderer.focus.set(...c.look); }, s.cam);
      await p.evaluate(() => window.__render()); await p.screenshot({ path: `${prefix}-${s.shot}.png` });
      console.log('shot', s.shot, await p.evaluate(() => (document.querySelector('.subtitle')?.innerText || '').replace(/\s+/g, ' ').slice(0, 80)));
    }
  }
  console.log([...errors].join('\n') || 'no errors', '\ntotal', ((Date.now() - t0) / 1000).toFixed(0) + 's');
  await b.close();
})();
