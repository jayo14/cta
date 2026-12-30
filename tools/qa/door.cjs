// node door.cjs PORT PREFIX 'JSON [{kind,open,cams}]'
const { chromium } = require('playwright'), fs = require('fs');
(async () => {
  const [, , port, prefix, js] = process.argv, b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 760, height: 560 } }), logs = []; p.on('console', (m) => { if (/error/i.test(m.type())) logs.push(m.text().slice(0, 900)); }); p.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message + (e.stack || '').slice(0, 500)));
  await p.goto(`http://localhost:${port}/zz-people.html?q=medium`, { waitUntil: 'commit' }); await p.waitForFunction(() => window.ready, null, { timeout: 90000 }); let n = 0;
  for (const o of JSON.parse(js)) { console.log(o.kind, JSON.stringify(await p.evaluate((o) => window.car(o), o))); for (const c of o.cams) { if (c.length > 7) console.log('swing', await p.evaluate((k) => window.swing(k), c[7])); await p.evaluate((c) => window.shot(c, 760, 560), c.slice(0, 7)); await p.screenshot({ path: `shots/${prefix}${n++}.jpg`, type: 'jpeg', quality: 88 }); } }
  if (logs.length) console.log([...new Set(logs)].slice(0, 5).join('\n')); await b.close();
})().catch((e) => { console.error(e.message.slice(0, 900)); process.exit(1); });
