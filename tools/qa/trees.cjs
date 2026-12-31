// The planting where the owner's drone video shows it, on the campus alone (zz-campus.html): node trees.cjs PORT PREFIX [library,ict,avenue,art] ; Q=low|medium
const { chromium } = require('playwright');
(async () => {
  const t0 = Date.now(), at = () => ((Date.now() - t0) / 1000).toFixed(0) + 's'; setTimeout(() => { console.log('STOP', at()); process.exit(1); }, 150000);
  const [port, pre = 'trees', which = 'library,ict,avenue,art'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 960, height: 540 } }); p.on('pageerror', (e) => console.log('ERR', e.message.slice(0, 400))); p.on('crash', () => { console.log('PAGE CRASHED (out of memory?)', at()); process.exit(1); });
  await p.goto(`http://localhost:${port}/zz-campus.html?q=${process.env.Q || 'low'}`, { waitUntil: 'commit' }); await p.waitForFunction(() => window.ready, null, { timeout: 130000 }); console.log('loaded', at());
  for (const w of which.split(',')) {
    const o = await p.evaluate((w) => {
      const W = window.world, V = (x, y, z) => new THREE.Vector3(x, y, z), by = (f) => W.named.find(f), g = W.mainGate; let pos, look;
      if (w === 'library') { const i = W.named.filter((q) => ['library'].includes(q.role))[0], d = W.landmarks.map((l) => l.door).sort((a, c) => Math.hypot(a.x - i.center[0], a.z - i.center[1]) - Math.hypot(c.x - i.center[0], c.z - i.center[1]))[0], fx = Math.sin(d.yaw), fz = Math.cos(d.yaw); pos = V(d.x + fx * 62, 13, d.z + fz * 62); look = V(d.x - fz * -6, 5, d.z + fx * -6); }
      if (w === 'ict' || w === 'avenue') { const c = w === 'ict' ? by((q) => q.role === 'ict').center : [g[0] + 120, g[1] + 60], r = W.roads.nearestPoint(c[0], c[1]), u = r.dir; pos = V(r.p[0] - u[0] * 38, w === 'ict' ? 5 : 2.2, r.p[1] - u[1] * 38); look = V(r.p[0] + u[0] * 25, 4.5, r.p[1] + u[1] * 25); }
      if (w === 'art') { const c = by((q) => /ART & INDUSTRIAL/.test(q.name)).center; pos = V(c[0] + 62, 20, c[1] + 62); look = V(c[0], 3, c[1]); }
      window.env.time = +new URLSearchParams(location.search).get('hour') || 10; const n = window.shot(pos.toArray(), look.toArray(), 55, 960, 540); let tris = 0; W.foliage.group.traverse((m) => { if (m.isMesh && m.visible) tris += ((m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3) * (m.isInstancedMesh ? m.count : 1); });
      return { plantTrisInReach: Math.round(tris), ...n };
    }, w);
    await p.screenshot({ path: `shots/${pre}-${w}.jpg`, type: 'jpeg', quality: 86, timeout: 90000 }); console.log(w, JSON.stringify(o), at());
  }
  await b.close(); process.exit(0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 900)); process.exit(1); });
