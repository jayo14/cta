// Skirts and dresses on the move: node skirts.cjs PORT PREFIX 'top:bottom,dress,…' [BAG] [SEX]
// Each outfit is walked, jogged and sprinted on the plain ground; a strip per outfit shows one step of each. CAMS=side,far,back (far: the side her bag is on). CAM='[x,y,z, x,y,z, fov]' for one of your own.
const { chromium } = require('playwright');
(async () => {
  setTimeout(() => { console.log('STOP'); process.exit(1); }, 140000);
  const [port, pre = 'skirt', list = 'denim-skirt', bag = '', sex = 'female'] = process.argv.slice(2), W = 1500, H = 560;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: W, height: H } }), logs = [];
  p.on('pageerror', (e) => logs.push(e.message.slice(0, 300)));
  await p.goto(`http://localhost:${port}/zz-people.html?q=medium`, { waitUntil: 'commit' }); await p.waitForFunction(() => window.ready, null, { timeout: 90000 });
  const times = (process.env.TIMES || '2.55,2.85,4.5,4.68,6.9,7.05').split(',').map(Number);
  for (const it of list.split(',')) {
    const [a, c] = it.split(':'), worn = c ? { top: a, bottom: c } : /gown|dress|boubou|abaya|adire/.test(a) ? { top: a } : { bottom: a };
    await p.evaluate((o) => window.chrono(o), { sex, worn, bag: bag || undefined, rows: ['speed'], times, shift: 1.25, until: 0.5 });
    const all = { side: [0, 0.95, 9, 0, 0.85, 0, 13.5], far: [0, 0.95, -9, 0, 0.85, 0, 13.5], back: [-7.5, 1.6, -5.5, 0, 0.8, 0, 14.5] }, cams = process.env.CAM ? { cam: JSON.parse(process.env.CAM) } : Object.fromEntries((process.env.CAMS || 'side').split(',').map((k) => [k, all[k]]));
    for (const [n, cam] of Object.entries(cams)) { await p.evaluate(([c, W, H]) => window.shot(c, W, H), [cam, W, H]); await p.screenshot({ path: `shots/${pre}-${it.replace(':', '-')}-${n}.jpg`, type: 'jpeg', quality: 85, timeout: 60000 }); }
    console.log(it);
  }
  if (logs.length) console.log([...new Set(logs)].join('\n')); await b.close(); process.exit(0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 700)); process.exit(1); });
