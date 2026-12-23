const { chromium } = require('playwright');
const PORT = process.env.PORT || '4173'; // set PORT to test another build
(async () => {
  const q = process.argv[2], hour = +(process.argv[3] || 11);
  const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(`http://localhost:${PORT}/?autostart&gender=male&q=${q}`);
  for (let i = 0; i < 180; i++) { await p.waitForTimeout(1000); if (await p.evaluate(() => !!(window.game && window.game.frames > 3))) break; }
  const stops = await p.evaluate((hour) => { const g = window.game; g.env.secondsPerHour = 1e9; g.env.time = hour; g.hud.helpVisible = false;
    const out = [{ x: g.world.spawn.x, z: g.world.spawn.z, label: 'main gate' }];
    for (const role of ['library', 'hostel', 'cafeteria']) { const bd = g.world.named.find(b => b.role === role); const rp = g.world.roads.nearestPoint(bd.center[0], bd.center[1]); out.push({ x: rp.p[0], z: rp.p[1], label: role }); }
    return out; }, hour);
  for (const s of stops) {
    await p.evaluate((s) => window.game.player.teleport(new window.THREE.Vector3(s.x, 0.3, s.z), 0), s);
    const t0 = Date.now();
    while (Date.now() - t0 < 90000) { await p.waitForTimeout(2000); if (await p.evaluate(() => { const g = window.game, pp = g.player.position; return g.npcs.filter(n => !n.post && !n.leaving && n.position.distanceTo(pp) < 140).length >= g.crowd.target(g.quality === 'low' ? 18 : g.quality === 'medium' ? 32 : 44, g.env.time); })) break; }
    let maxD = 0, maxT = 0;
    for (let k = 0; k < 4; k++) {
      await p.evaluate((k) => { const g = window.game; g.cam.yaw = k * Math.PI / 2; g.cam.pitch = -0.08; }, k);
      await p.waitForTimeout(q === 'low' ? 1500 : 3500);
      const c = await p.evaluate(() => { const c = window.game.r.counters; return [c.calls, c.triangles]; });
      maxD = Math.max(maxD, c[0]); maxT = Math.max(maxT, c[1]);
    }
    const st = await p.evaluate(() => { const g = window.game; const pp = g.player.position; return { peds: g.npcs.filter(n => !n.post && !n.leaving && n.position.distanceTo(pp) < 140).length, want: g.crowd.target(g.quality === 'low' ? 18 : g.quality === 'medium' ? 32 : 44, g.env.time), npcs: g.npcs.length, veh: g.vehicles.length }; });
    console.log(q, 'h' + hour, s.label.padEnd(10), 'maxDraws', maxD, 'maxTris', maxT, 'peds', st.peds + '/' + st.want, 'npcs', st.npcs, 'vehicles', st.veh, 'fill', ((Date.now() - t0) / 1000 | 0) + 's');
  }
  console.log(errs.join('|') || 'no errors');
  await b.close();
})();
