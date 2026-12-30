// the convocation hall, shot by shot, without the story: node hall.cjs PORT PREFIX QUALITY GENDER 'JSON ["wide","aisle",…]'
const { chromium } = require('playwright');
(async () => {
  const [, , port, prefix, q, g, js] = process.argv; const T0 = Date.now(); setTimeout(() => { console.log('STOP'); process.exit(1); }, 112000);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1100, height: 620 } }); const logs = [];
  p.on('console', (m) => { if (m.type() === 'error') logs.push(m.text().slice(0, 900)); }); p.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message + (e.stack || '').slice(0, 400)));
  await p.goto(`http://localhost:${port}/?autostart&q=${q}&gender=${g}`, { waitUntil: 'commit' });
  await p.waitForFunction(() => window.game?.frames > 3 && window.game.story, null, { timeout: 90000 });
  console.log('loaded', Date.now() - T0, await p.evaluate(async (g) => {
    const G = window.game, T = window.THREE, H = await import('/src/world/ConvocationHall.ts'), C = await import('/src/core/Convocation.ts'); document.querySelector('#clicktoplay')?.remove(); document.querySelector('#hud').style.display = 'none'; G.r.nextCheck = 1e9; window.R = G.r.render.bind(G.r); G.r.render = () => {};
    G.save = () => {}; const t0 = performance.now(); await G.enterSet(); const c = window.C = G.convocation, hall = c.hall; for (let k = 0; k < 6; k++) G.r.render(0); G.oldFrame = G.frame.bind(G);
    return JSON.stringify({ build: Math.round(performance.now() - t0), people: hall.audience.people.length, kinds: hall.audience.kinds.length });
  }, g));
  for (const [i, id] of JSON.parse(js).entries()) {
    const o = JSON.parse(await p.evaluate(async (id) => {
      const G = window.game, P = await import('/src/people/People.ts'); window.C.cut(id); let worst = 0; for (let k = 0; k < 22; k++) { const t0 = performance.now(); window.C.update(1 / 12); G.cam.update(1 / 12, G.input, G.player.position); P.updatePeople(1 / 12, G.r.camera, 1); worst = Math.max(worst, performance.now() - t0); await new Promise((r) => setTimeout(r, 2)); }
      G.scene.updateMatrixWorld(true); G.convocation.update = () => {}; G.tale.update = () => {}; G.updateSet = () => {}; G.oldFrame(0.001); window.R(0.016); window.R(0.016); const url = G.r.renderer.domElement.toDataURL('image/jpeg', 0.92); delete G.convocation.update; const m = []; window.C.hall.audience.group.traverse((o) => { if (o.isInstancedMesh && o.visible && o.count) m.push(o); }); return JSON.stringify({ url, worst: Math.round(worst), meshes: m.length, tris: Math.round(m.reduce((a, o) => a + o.geometry.index.count / 3 * o.count, 0)) });
    }, id)); require('fs').writeFileSync(`shots/${prefix}${i}.jpg`, Buffer.from(o.url.split(',')[1], 'base64')); delete o.url; console.log(id, JSON.stringify(o));
  }
  if (logs.length) console.log([...new Set(logs)].slice(0, 6).join('\n')); await b.close(); process.exit(0);
})().catch((e) => { console.error(e.message.slice(0, 900)); process.exit(1); });
