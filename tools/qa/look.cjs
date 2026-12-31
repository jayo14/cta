// The campus alone from places of your own: node look.cjs PORT PREFIX 'JSON [[name, x,y,z, lookx,looky,lookz, fov],…]' ; Q=low|medium
const { chromium } = require('playwright');
(async () => {
  setTimeout(() => { console.log('STOP'); process.exit(1); }, 110000); const [port, pre, js] = process.argv.slice(2), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 960, height: 540 } }); p.on('pageerror', (e) => console.log('ERR', e.message.slice(0, 300)));
  await p.goto(`http://localhost:${port}/zz-campus.html?q=${process.env.Q || 'low'}`, { waitUntil: 'commit' }); await p.waitForFunction(() => window.ready, null, { timeout: 90000 });
  for (const [n, x, y, z, a, c, d, f] of JSON.parse(js)) { await p.evaluate(([q, l, f]) => window.shot(q, l, f, 960, 540), [[x, y, z], [a, c, d], f ?? 60]); await p.screenshot({ path: `shots/${pre}-${n}.jpg`, type: 'jpeg', quality: 86, timeout: 60000 }); console.log(n); }
  await b.close(); process.exit(0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 700)); process.exit(1); });
