// Seat check: node tools/qa/seatlab.cjs <out-dir>  — every library seat with a person sat on it; prints the numbers, saves side views
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
(async () => {
  const out = process.argv[2] || 'seats'; fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 480, height: 400 } }); p.on('pageerror', e => console.log('PAGEERR', e.message));
  await p.goto((process.env.BASE || 'http://localhost:5173/') + 'tools/lab/seatlab.html?q=medium'); await p.waitForFunction(() => window.__ready, null, { timeout: 300000 });
  const rep = await p.evaluate(() => __lab.report);
  for (const [i, s] of rep.entries()) { console.log(s.name.padEnd(28), JSON.stringify(s)); await p.evaluate(i => __lab.view(i), i); await p.screenshot({ path: path.join(out, `${String(i).padStart(2, '0')}-${s.name}.png`) }); }
  await b.close();
})();
