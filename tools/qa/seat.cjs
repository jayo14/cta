// The leads in the back of a keke, on the plain ground: node seat.cjs PORT PREFIX [bottom or dress for her]
const { chromium } = require('playwright');
(async () => {
  setTimeout(() => { console.log('STOP'); process.exit(1); }, 110000); const [port, pre = 'seat', wear = 'denim-skirt'] = process.argv.slice(2), W = 760, H = 560;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: W, height: H } });
  p.on('pageerror', (e) => console.log('ERR', e.message.slice(0, 300))); await p.goto(`http://localhost:${port}/zz-people.html?q=medium`, { waitUntil: 'commit' }); await p.waitForFunction(() => window.ready, null, { timeout: 90000 });
  await p.evaluate(() => window.car({ kind: 'keke' }));
  for (const [i, who] of ['female', 'male'].entries()) {
    await p.evaluate((o) => window.seat(o), { sex: who, seat: 2, worn: who === 'male' ? {} : /gown|adire/.test(wear) ? { top: wear } : { bottom: wear } });
    for (const [n, c] of [['side', [-3.4, 1.5, 0.6, -0.2, 0.95, -0.45, 30]], ['front', [-2.1, 1.6, 2.6, -0.2, 0.95, -0.4, 30]]]) { await p.evaluate(([c, W, H]) => window.shot(c, W, H), [c, W, H]); await p.screenshot({ path: `shots/${pre}-${who}-${n}.jpg`, type: 'jpeg', quality: 86, timeout: 60000 }); } console.log(who);
  }
  await b.close(); process.exit(0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 700)); process.exit(1); });
