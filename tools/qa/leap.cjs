// Jumping out of something that moves, in the real game: node leap.cjs PORT CASE[,CASE], a case being kind:speed[:brake]. A strip of pictures each.
const { chromium } = require('playwright');
(async () => {
  setTimeout(() => { console.log('STOP'); process.exit(1); }, 110000); const [port, cases = 'saloon:20,saloon:11,keke:9,saloon:5,saloon:15:brake'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 640, height: 400 } }); p.on('pageerror', (e) => console.log('ERR', e.message.slice(0, 400)));
  await p.goto(`http://localhost:${port}/?autostart&q=low&weather=clear&hour=15`); await p.waitForFunction(() => window.game?.frames > 3 && window.game.story, null, { timeout: 90000 });
  await p.evaluate(() => {
    const G = game, R = G.r.render.bind(G.r); window.draw = false; G.r.nextCheck = 1e9; G.r.render = (d) => { if (window.draw) R(d); }; document.getElementById('hud').style.visibility = 'hidden'; G.traffic.enabled = false; G.manageSpawns = () => {}; for (const n of [...G.npcs]) { n.body.setEnabled(false); n.humanoid.root.visible = false; } // the pictures are of one person
    let best = null; for (const e of G.world.roads.edges) { const a = G.world.roads.nodes[e.a], c = G.world.roads.nodes[e.b], l = Math.hypot(a.x - c.x, a.z - c.z); if (e.width >= 7 && l > 120 && (!best || l > best.l)) best = { a, c, l }; } window.road = { ...best, yaw: Math.atan2(best.c.x - best.a.x, best.c.z - best.a.z) };
    const F = G.frame.bind(G); G.frame = () => {}; window.F = F; // time only goes on when this script says so
    window.run = async (n) => { for (let i = 0; i < n; i++) { F(1 / 60); if (i % 20 === 19) await new Promise((r) => setTimeout(r)); } };
  });
  for (const c of cases.split(',')) {
    const [kind, speed, brake] = c.split(':'), say = await p.evaluate(async ([kind, speed, brake]) => {
      const G = game, { a, yaw } = road, s = Math.sin(yaw), k = Math.cos(yaw); for (const v of [...G.vehicles]) if (!v.driver && v !== G.player.vehicle) G.removeVehicle(v); G.player.respawn(new THREE.Vector3(a.x + s * 20, 0.3, a.z + k * 20), G.scene); G.input.down.clear();
      const v = window.V = G.spawnVehicle(kind, a.x + s * 24, a.z + k * 24, yaw, 0xb8bcc0) ?? G.vehicles[G.vehicles.length - 1]; await run(20); G.player.enterVehicle(v); v.driver = 'player'; await run(10); G.input.down.add('KeyW'); v.body.setLinvel({ x: s * speed, y: 0, z: k * speed }, true); await run(12); if (brake) { G.input.down.delete('KeyW'); G.input.down.add('KeyS'); await run(2); }
      G.input.pressed.add('KeyF'); G.input.down.delete('KeyW'); window.watch = () => { const at = G.player.humanoid.root.getWorldPosition(new THREE.Vector3()), side = V.door || true ? V.spec.exitSide : 1, x = new THREE.Vector3(side, 0, 0).applyQuaternion(V.quaternion), f = V.forward; G.cam.photo = { pos: at.clone().addScaledVector(x, 4.2).addScaledVector(f, 2.6).setY(1.7), look: at.clone().setY(0.9), fov: 52 }; };
      return `${kind} ${speed} ${brake ?? ''}: driving ${V.speed.toFixed(1)}`;
    }, [kind, +speed, brake]); console.log('== ' + say);
    for (let i = 0; i < 8; i++) { const r = await p.evaluate(async (n) => { await run(n); watch(); window.draw = true; F(1 / 60); window.draw = false; const P = game.player; return [game.boarding.stage ?? '-', P.state, P.busy ?? '', 'clip ' + P.humanoid.currentName, 'v ' + V.velocity.length().toFixed(1), 'driver ' + V.driver, 'health ' + P.health.toFixed(0), 'door ' + (V.door ? V.door.open.toFixed(2) : 'none'), 'line ' + V.yaw.toFixed(2), 'up ' + new THREE.Vector3(0, 1, 0).applyQuaternion(V.quaternion).y.toFixed(2), 'apart ' + P.position.distanceTo(V.position).toFixed(1)].join(' | '); }, [7, 7, 6, 6, 7, 12, 30, 90][i]); console.log('  ' + r); await p.screenshot({ path: `shots/leap-${kind}-${speed}-${i}.jpg`, type: 'jpeg', quality: 80, timeout: 60000 }); }
    await p.evaluate(() => { game.cam.photo = null; });
  }
  await b.close(); process.exit(0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 700)); process.exit(1); });
