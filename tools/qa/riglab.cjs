// Rig close-ups: node tools/qa/riglab.cjs <outdir> [poses.json]
// Each pose: { who, clip, t, gesture, target, views: ['arms-front', ...] }. Prints measured elbow bend/twist per pose.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const [out = 'rig', posesFile] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const poses = posesFile ? JSON.parse(fs.readFileSync(posesFile, 'utf8')) : [
    ...['idle', 'talk', 'walk', 'sit', 'sitTalk', 'foldArms', 'interact', 'jog', 'no', 'pickUp'].flatMap(clip => ['girl', 'man'].map(who => ({ who, clip, t: 0.4, views: ['arms-front', 'arm-r', 'arm-l'] }))),
    ...['wave', 'raiseHand', 'hug', 'give', 'salute', 'eat', 'inspect'].map(gesture => ({ who: 'girl', clip: 'idle', gesture, target: [0.3, 1.5, 0.6], views: ['arms-front', 'arm-r'] })),
  ];
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 520, height: 520 } });
  p.on('pageerror', e => console.log('PAGEERR', e.message));
  await p.goto((process.env.BASE || 'http://localhost:5173/') + 'tools/lab/riglab.html?q=high');
  await p.waitForFunction(() => window.__ready, null, { timeout: 180000 });
  for (const ps of poses) {
    const m = await p.evaluate(x => __lab.pose(x), ps);
    const name = [ps.who, ps.clip, ps.gesture].filter(Boolean).join('-');
    console.log(name.padEnd(24), JSON.stringify(m));
    for (const v of ps.views || ['arms-front']) { await p.evaluate(v => __lab.view(v), v); await p.screenshot({ path: path.join(out, `${name}-${v}.png`) }); }
  }
  await b.close();
})();
