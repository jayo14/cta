// how long it takes to build each cabin, and how many triangles it adds
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 640, height: 360 } });
  await p.goto(`http://localhost:${process.argv[2]}/?autostart&q=low&gender=male`); await p.waitForFunction(() => window.game?.frames > 3 && window.game.story, null, { timeout: 120000 });
  console.log(JSON.stringify(await p.evaluate(() => {
    const G = window.game, out = {}; G.r.render = () => {}; G.traffic.enabled = false; G.player.teleport(new THREE.Vector3(G.world.spawn.x + 9, 0.3, G.world.spawn.z + 3), 0);
    let i = 0; for (const k of ['saloon', 'suv', 'suv08', 'korope', 'danfo', 'keke']) { const v = G.spawnVehicle(k, G.world.spawn.x + 20 + 6 * i++, G.world.spawn.z + 3, 0); const t = performance.now(); v.lookInside(true); const ms = performance.now() - t; let tri = 0, meshes = 0; v.cabin.group.traverse((o) => { if (o.isMesh) { meshes++; tri += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } }); out[k] = { ms: Math.round(ms), tri: Math.round(tri), meshes }; }
    return out;
  })));
  await b.close();
})();
