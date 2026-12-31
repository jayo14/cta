// A handbrake drift in the real game, dry and wet, with real keys: node drift.cjs PORT PREFIX [KIND] [WEATHER,WEATHER]
// Prints the angle of the tail (degrees) and the speed five times a second; one picture in the middle of each drift.
const { chromium } = require('playwright');
(async () => {
  const t0 = Date.now(), at = () => ((Date.now() - t0) / 1000).toFixed(0) + 's'; setTimeout(() => { console.log('STOP', at()); process.exit(1); }, 140000);
  const [port, pre = 'drift', kind = 'saloon', skies = 'clear,rain'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 800, height: 450 } });
  p.on('pageerror', (e) => console.log('ERR', e.message.slice(0, 400)));
  await p.goto(`http://localhost:${port}/?autostart&q=low&weather=clear&hour=15`); await p.waitForFunction(() => window.game?.frames > 3 && window.game.story, null, { timeout: 110000 }); console.log('loaded', at());
  await p.evaluate(() => {
    const G = window.game, R = G.r.render.bind(G.r); window.draw = false; G.r.nextCheck = 1e9; G.r.render = (d) => { if (window.draw) R(d); };
    document.querySelector('#clicktoplay').style.visibility = 'hidden'; G.traffic.enabled = false; G.manageSpawns = () => {}; for (const v of [...G.vehicles]) if (!v.driver) G.removeVehicle(v); for (const n of G.npcs) { n.body.setEnabled(false); n.humanoid.root.visible = false; }
    let best = null; for (const e of G.world.roads.edges) { const a = G.world.roads.nodes[e.a], c = G.world.roads.nodes[e.b], l = Math.hypot(a.x - c.x, a.z - c.z); if (e.width >= 7 && l > 120 && (!best || l > best.l)) best = { a, c, l }; }
    window.road = { ...best, yaw: Math.atan2(best.c.x - best.a.x, best.c.z - best.a.z) };
  });
  for (const sky of skies.split(',')) {
    const row = await p.evaluate(async ([kind, sky]) => {
      const G = window.game, D = G.input.down, { a, yaw } = window.road, s = Math.sin(yaw), c = Math.cos(yaw), out = []; D.clear(); G.tryWeather(sky);
      const run = async (sec, log) => { for (let i = 0; i < sec * 60; i++) { G.frame(1 / 60); if (log && i % 12 === 11) out.push((window.V.drive.tail * 57.3).toFixed(0) + '@' + window.V.velocity.length().toFixed(0)); if (i % 20 === 19) await new Promise((r) => setTimeout(r, 0)); } };
      if (!window.V) { G.player.teleport(new THREE.Vector3(a.x + s * 34 + 3, 0.3, a.z + c * 34), 0); await run(0.2); window.V = G.spawnVehicle(kind, a.x + s * 40, a.z + c * 40, yaw, 0x7a1f1f); await run(0.4); G.player.enterVehicle(window.V); }
      const v = window.V; v.body.setTranslation({ x: a.x + s * 40, y: 0.9, z: a.z + c * 40 }, true); v.body.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), true); v.body.setAngvel({ x: 0, y: 0, z: 0 }, true); v.body.setLinvel({ x: 0, y: 0, z: 0 }, true); G.cam.drive.set('middle'); await run(0.5);
      v.launch(16); D.add('KeyW'); await run(0.3); D.add('KeyA'); D.add('Space'); await run(0.5, 1); D.delete('Space'); await run(0.9, 1); window.draw = true; G.frame(1 / 60); window.draw = false; await run(0); return out;
    }, [kind, sky]);
    await p.screenshot({ path: `shots/${pre}-${sky}.jpg`, type: 'jpeg', quality: 82, timeout: 60000 }); console.log(sky, 'tail@speed', row.join(' '), at());
    console.log('  then', (await p.evaluate(async () => { const G = window.game, D = G.input.down, out = [], V = window.V; for (let i = 0; i < 72; i++) { G.frame(1 / 60); if (i % 12 === 11) out.push((V.drive.tail * 57.3).toFixed(0) + '@' + V.velocity.length().toFixed(0)); } D.delete('KeyA'); for (let i = 0; i < 60; i++) G.frame(1 / 60); out.push('let go: ' + (V.drive.tail * 57.3).toFixed(0)); D.clear(); return out; })).join(' '), at());
  }
  await b.close(); process.exit(0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 900)); process.exit(1); });
