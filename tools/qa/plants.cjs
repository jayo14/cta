// Trees and hedges on a plain ground, without the campus: node plants.cjs PORT PREFIX 'JSON [{row:[[kind,x,z,scale,turn],…],cam:[x,y,z,x,y,z,fov],hour,far,name},…]'
const { chromium } = require('playwright');
(async () => {
  setTimeout(() => { console.log('STOP'); process.exit(1); }, 120000); const [port, pre = 'plants', js] = process.argv.slice(2), W = +(process.env.W || 1200), H = +(process.env.H || 675);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: W, height: H } });
  p.on('pageerror', (e) => console.log('ERR', e.message.slice(0, 400))); p.on('console', (m) => { if (m.type() === 'error') console.log('CON', m.text().slice(0, 600)); });
  await p.goto(`http://localhost:${port}/zz-people.html?q=medium`, { waitUntil: 'commit' }); await p.waitForFunction(() => window.ready, null, { timeout: 90000 });
  for (const [i, o] of JSON.parse(js).entries()) { console.log(o.name ?? i, JSON.stringify(await p.evaluate((o) => window.plants(o), o))); await p.evaluate(([c, W, H]) => window.shot(c, W, H), [o.cam, W, H]); await p.screenshot({ path: `shots/${pre}-${o.name ?? i}.jpg`, type: 'jpeg', quality: 86, timeout: 60000 }); }
  await b.close(); process.exit(0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 700)); process.exit(1); });
