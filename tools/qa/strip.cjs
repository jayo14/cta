// clips as rows of frames: node strip.cjs PORT PREFIX SEX 'JSON [[clip,clip,…],…]' ; N frames, TURN, GAP
const { chromium } = require('playwright'), fs = require('fs');
(async () => {
  const [, , port, prefix, sex, js] = process.argv, W = 1400, H = +(process.env.H || 900);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H } }), logs = []; p.on('console', (m) => { if (/error/i.test(m.type())) logs.push(m.text().slice(0, 900)); }); p.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
  await p.goto(`http://localhost:${port}/zz-people.html?q=medium`, { waitUntil: 'commit' }); await p.waitForFunction(() => window.ready, null, { timeout: 90000 });
  for (const [i, clips] of JSON.parse(js).entries()) {
    console.log(i, JSON.stringify(await p.evaluate((o) => window.strip(o), { sex, clips, n: +(process.env.N || 8), turn: +(process.env.TURN || 1.2), gap: +(process.env.GAP || 1.1), back: 2.6 })));
    const n = clips.length, d = 9.5, y = 3 + n * 0.5; await p.evaluate(([c, W, H]) => window.shot(c, W, H), [[0, y, d, 0, 0.6, -(n - 1) * 1.3, 48], W, H]); await p.screenshot({ path: `shots/${prefix}${i}.jpg`, type: 'jpeg', quality: 88 });
  }
  if (logs.length) console.log([...new Set(logs)].slice(0, 5).join('\n')); await b.close();
})().catch((e) => { console.error(e.message.slice(0, 900)); process.exit(1); });
