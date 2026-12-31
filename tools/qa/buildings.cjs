// Every building the game puts on campus, as it is after all data has been laid over each other: node buildings.cjs PORT OUT.json
const { chromium } = require('playwright'), fs = require('fs');
(async () => {
  setTimeout(() => { console.log('STOP'); process.exit(1); }, 100000); const [port, out = 'shots/buildings.json'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 320, height: 180 } });
  await p.goto(`http://localhost:${port}/zz-campus.html?q=low`, { waitUntil: 'commit' }); await p.waitForFunction(() => window.ready, null, { timeout: 90000 });
  const d = await p.evaluate(() => { const W = window.world; return { campus: W.campus, gates: W.gatePoints, buildings: W.buildings.map((b) => ({ id: String(b.id), name: b.name, role: b.role, pts: b.pts, center: b.center, area: Math.round(b.area), on: W.isInCampus(b.center[0], b.center[1]) })), roads: W.roads.edges.map((e) => [W.roads.nodes[e.a].x, W.roads.nodes[e.a].z, W.roads.nodes[e.b].x, W.roads.nodes[e.b].z, e.width]) }; });
  fs.writeFileSync(out, JSON.stringify(d)); console.log(d.buildings.length, 'buildings,', d.buildings.filter((q) => q.on).length, 'on campus,', d.buildings.filter((q) => q.on && q.name).length, 'named'); await b.close(); process.exit(0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 700)); process.exit(1); });
