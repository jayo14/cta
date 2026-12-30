// node chrono.cjs PORT PREFIX SEX 'JSON [{rows:[…],times:[…],cam:[…]},…]'
const { chromium } = require('playwright');
(async () => {
  const [, , port, prefix, sex, js] = process.argv, W = 1400, H = 700; const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H } }), logs = []; p.on('console', (m) => { if (/error/i.test(m.type())) logs.push(m.text().slice(0, 900)); }); p.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
  await p.goto(`http://localhost:${port}/zz-people.html?q=medium`, { waitUntil: 'commit' }); await p.waitForFunction(() => window.ready, null, { timeout: 90000 });
  for (const [i, o] of JSON.parse(js).entries()) { console.log(i, JSON.stringify(await p.evaluate((o) => window.chrono(o), { sex, ...o }))); await p.evaluate(([c, W, H]) => window.shot(c, W, H), [o.cam, W, H]); await p.screenshot({ path: `shots/${prefix}${i}.jpg`, type: 'jpeg', quality: 88 }); }
  if (logs.length) console.log([...new Set(logs)].slice(0, 5).join('\n')); await b.close();
})().catch((e) => { console.error(e.message.slice(0, 1200)); process.exit(1); });
