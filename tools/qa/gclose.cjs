// node gclose.cjs PORT PREFIX 'JSON {kind,sex,seed,t,cams:[…]}'
const { chromium } = require('playwright'), fs = require('fs');
(async () => {
  const [, , port, prefix, js] = process.argv, o = JSON.parse(js), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 600, height: 600 } }), logs = []; p.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
  await p.goto(`http://localhost:${port}/zz-people.html?q=medium`, { waitUntil: 'commit' }); await p.waitForFunction(() => window.ready, null, { timeout: 90000 }); let n = 0;
  for (const s of o.seeds) { await p.evaluate((o) => window.greet(o), { ...o, seed: s }); for (const t of [].concat(o.t)) console.log(o.kind, s, JSON.stringify(await p.evaluate((t) => window.greetTo(t), t))); for (const c of o.cams) { await p.evaluate((c) => window.shot(c, 600, 600), c); await p.screenshot({ path: `shots/${prefix}${n++}.jpg`, type: 'jpeg', quality: 88 }); } }
  if (logs.length) console.log(logs.slice(0, 4).join('\n')); await b.close();
})().catch((e) => { console.error(e.message.slice(0, 900)); process.exit(1); });
