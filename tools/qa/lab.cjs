// node lab.cjs PORT PREFIX 'JSON {roles, cam:[...], sets:[{...}]}' : quick pictures of people on a plain ground
const { chromium } = require('playwright');
(async () => {
  const [, , port, prefix, js] = process.argv, o = JSON.parse(js), W = +(process.env.W || 1280), H = +(process.env.H || 720), q = process.env.Q || 'high';
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H } }), logs = [];
  p.on('console', (m) => { if (/error|warn/i.test(m.type()) && !/Clock|ReadPixels/.test(m.text())) logs.push(m.text().slice(0, 1500)); }); p.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
  await p.goto(`http://localhost:${port}/zz-people.html?q=${q}`, { waitUntil: 'commit' }); await p.waitForFunction(() => window.ready, null, { timeout: 90000 }).catch(() => {}); let n = 0;
  for (const s of o.sets || [o]) { console.log(JSON.stringify(await p.evaluate((s) => window.set(s), s)).slice(0, 2500)); if (s.js) console.log(JSON.stringify(await p.evaluate(s.js))); for (const c of s.cam) { const k = await p.evaluate(([c, W, H]) => window.shot(c, W, H), [c, W, H]); await p.screenshot({ path: `shots/${prefix}${n++}.jpg`, type: 'jpeg', quality: 93 }); if (process.env.COUNT) console.log(JSON.stringify(k)); } }
  if (logs.length) console.log([...new Set(logs)].slice(0, 6).join('\n')); await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
