const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 640, height: 360 } });
  await p.goto('http://localhost:5173/?autostart&q=low', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.game?.world?.buildings?.length > 0 && window.game.player, null, { timeout: 120000 });
  console.log(await p.evaluate(() => {
    const W = window.game.world, B = W.buildings, out = { n: B.length, camp: 0, len: 0, modules: 0, campModules: 0, walls: 0, shortWalls: 0, corners: {}, floors: {}, near: 0 };
    for (const x of B) {
      if (x.inCampus) out.camp++;
      const f = Math.max(1, Math.round((x.height - 0.4) / 3.3)); out.floors[f] = (out.floors[f] || 0) + 1;
      out.corners[x.pts.length] = (out.corners[x.pts.length] || 0) + 1;
      for (let i = 0; i < x.pts.length; i++) { const a = x.pts[i], c = x.pts[(i + 1) % x.pts.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); out.len += l; out.walls++; if (l < 2.2) out.shortWalls++; const m = Math.round(l / 4) * f; out.modules += m; if (x.inCampus) out.campModules += m; }
    }
    const P = window.game.player.position; out.near = B.filter((x) => Math.hypot(x.center[0] - P.x, x.center[1] - P.z) < 150).length;
    out.len = Math.round(out.len);
    const areas = B.map((x) => x.area).sort((a, c) => a - c); out.area = [0.05, 0.25, 0.5, 0.75, 0.95].map((q) => Math.round(areas[Math.floor(q * areas.length)]));
    const mats = {}; let tris = 0; W.group.traverse((o) => { if (o.isMesh && o.geometry?.index && o.material?.isMeshStandardMaterial && !o.isInstancedMesh) tris += o.geometry.index.count / 3; });
    out.tris = tris; out.tiles = W.buildingLOD.tileCount;
    out.dense = Math.max(...B.map((x) => B.filter((y) => Math.hypot(x.center[0] - y.center[0], x.center[1] - y.center[1]) < 120).length));
    return JSON.stringify(out);
  }));
  await b.close();
})();
