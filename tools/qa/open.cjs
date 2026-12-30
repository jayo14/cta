// the opening of one lead, then a lecture: node open.cjs PORT PREFIX QUALITY GENDER 'JSON [t…]' [lecture]
const { chromium } = require('playwright'), fs = require('fs');
(async () => {
  const [, , port, prefix, q, g, js, lec] = process.argv, T0 = Date.now(); setTimeout(() => { console.log('STOP'); process.exit(1); }, 114000);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1100, height: 620 } }), logs = []; p.on('console', (m) => { if (m.type() === 'error') logs.push(m.text().slice(0, 500)); }); p.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message + e.stack?.slice(0, 300)));
  await p.addInitScript(() => { window.__hook = setInterval(() => { const G = window.game; if (G?.r && !G.r.__h) { G.r.__h = 1; G.r.nextCheck = 1e9; const draw = G.r.render.bind(G.r); G.r.render = (d) => { if (window.draw) draw(d); }; } }, 5); });
  await p.goto(`http://localhost:${port}/?autostart&opening&q=${q}&gender=${g}`, { waitUntil: 'commit' }); await p.waitForFunction(() => window.game?.opening || window.game?.scene_, null, { timeout: 90000 }).catch(() => console.log('no opening field'));
  await p.evaluate(() => { const G = window.game; window.raw = G.frame.bind(G); G.frame = () => {}; window.snap = () => { window.draw = true; window.raw(0.001); window.raw(0.001); window.draw = false; return G.r.renderer.domElement.toDataURL('image/jpeg', .9); }; });
  let now = 0, i = 0; for (const t of JSON.parse(js)) { const url = await p.evaluate(async (dt) => { for (let s = 0; s < dt; s += 1 / 20) { window.raw(1 / 20); if (Math.random() < .3) await new Promise((r) => setTimeout(r, 1)); } return window.snap(); }, t - now); now = t; fs.writeFileSync(`shots/${prefix}${i++}.jpg`, Buffer.from(url.split(',')[1], 'base64')); }
  console.log('opening', Date.now() - T0);
  if (lec) { console.log(await p.evaluate(async () => { const G = window.game; G.opening?.skip?.(); for (let k = 0; k < 100 && G.flow !== 'play'; k++) { G.opening?.end?.(); window.raw(1 / 10); await new Promise((r) => setTimeout(r, 2)); } G.flow = 'play'; const slot = G.school.table?.[0] ?? G.school.slots?.[0]; return JSON.stringify({ flow: G.flow, keys: Object.keys(G.school).slice(0, 20), slot }); })); }
  if (logs.length) console.log([...new Set(logs)].slice(0, 6).join('\n')); await b.close(); process.exit(0);
})().catch((e) => { console.error(e.message.slice(0, 900)); process.exit(1); });
