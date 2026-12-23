// Usage: node drawprobe.cjs <port> <hour>. Main-gate stop (as peak.cjs). Max draw calls over 4 headings,
// measured with the sun's shadow pass on and then off, to separate shadow-pass draws from scene draws.
const { chromium } = require('playwright');
const [port = '4173', hour = '11'] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await p.goto(`http://localhost:${port}/?autostart&gender=male&q=medium`);
  for (let i = 0; i < 240; i++) { await p.waitForTimeout(1000); if (await p.evaluate(() => !!(window.game && window.game.frames > 60))) break; }
  await p.evaluate((h) => { const g = window.game; g.hud.helpVisible = false; g.env.secondsPerHour = 1e9; g.env.time = h;
    g.player.teleport(new window.THREE.Vector3(g.world.spawn.x, 0.3, g.world.spawn.z), 0); }, Number(hour));
  const t0 = Date.now();
  while (Date.now() - t0 < 90000) { await p.waitForTimeout(2000); if (await p.evaluate(() => { const g = window.game, pp = g.player.position; return g.npcs.filter(n => !n.post && !n.leaving && n.position.distanceTo(pp) < 140).length >= g.crowd.target(32, g.env.time); })) break; }
  const out = {};
  for (const sh of [true, false]) {
    await p.evaluate((sh) => { window.game.r.renderer.shadowMap.enabled = sh; }, sh);
    let maxD = 0, maxT = 0;
    for (let k = 0; k < 4; k++) {
      await p.evaluate((k) => { const g = window.game; g.cam.yaw = k * Math.PI / 2; g.cam.pitch = -0.08; }, k);
      await p.waitForTimeout(3500);
      const c = await p.evaluate(() => { const c = window.game.r.counters; return [c.calls, c.triangles]; });
      maxD = Math.max(maxD, c[0]); maxT = Math.max(maxT, c[1]);
    }
    out[sh ? 'shadowsOn' : 'shadowsOff'] = { maxDraws: maxD, maxTris: maxT };
  }
  console.log(JSON.stringify({ port, hour: Number(hour), ...out }));
  await b.close();
})();
