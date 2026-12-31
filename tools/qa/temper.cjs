// What people do who are hit by the lead, in the real game: node temper.cjs PORT male|female CASE[,CASE], a case being man|woman:nerve. A strip of pictures each.
const { chromium } = require('playwright');
(async () => {
  setTimeout(() => { console.log('STOP'); process.exit(1); }, 100000); const [port, gender = 'male', cases = 'man:0'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 640, height: 400 } }); p.on('pageerror', (e) => console.log('ERR', e.message.slice(0, 400)));
  await p.goto(`http://localhost:${port}/?autostart&q=low&weather=clear&hour=11&gender=${gender}`); await p.waitForFunction(() => window.game?.frames > 3 && window.game.story && game.npcs.some((n) => n.ready && !n.female && n.role === 'student') && game.npcs.some((n) => n.ready && n.female && n.role === 'student'), null, { timeout: 90000 });
  await p.evaluate(() => {
    const G = game, R = G.r.render.bind(G.r), F = G.frame.bind(G); window.draw = false; G.r.nextCheck = 1e9; G.r.render = (d) => { if (window.draw) R(d); }; G.frame = () => {}; window.F = F; G.traffic.enabled = false; G.manageSpawns = () => {}; document.getElementById('hud').style.visibility = 'hidden';
    window.run = async (n) => { for (let i = 0; i < n; i++) { F(1 / 60); if (i % 20 === 19) await new Promise((r) => setTimeout(r)); } };
  });
  for (const c of cases.split(',')) {
    const [who, nerve] = c.split(':');
    await p.evaluate(async ([who, nerve]) => {
      const G = game, sp = G.world.spawn, n = window.N = G.npcs.find((q) => q.ready && q.upright && !q.post && q.female === (who === 'woman') && q.role === 'student' && q !== window.N); n.crew?.drop(n); n.nerve = nerve; n.health = 100;
      G.player.health = 100; G.player.teleport(new THREE.Vector3(sp.x - 6, 0.2, sp.z), 0); n.body.teleport(new THREE.Vector3(sp.x - 6, 0.2, sp.z + 1.15)); n.state = 'idle'; n.timer = 9; n.humanoid.yaw = Math.PI; G.cam.yaw = Math.PI; await run(12); G.input.mousePressed[0] = true;
      window.watch = () => { const a = G.player.position, q = n.position, m = a.clone().add(q).multiplyScalar(0.5); G.cam.photo = { pos: new THREE.Vector3(m.x - 4.6, 1.75, m.z + 0.6), look: m.setY(0.95), fov: 50 }; };
    }, [who, +nerve]); console.log(`== ${gender} hits a ${c}`);
    for (let i = 0; i < 6; i++) { console.log('  ' + await p.evaluate(async (n) => { await run(n); watch(); window.draw = true; F(1 / 60); window.draw = false; return [N.state, N.humanoid.currentName, 'apart ' + N.position.distanceTo(game.player.position).toFixed(1), 'pace ' + N.pace.length().toFixed(1), 'lead ' + game.player.health.toFixed(0), 'says ' + (document.querySelector('#subtitle, #subtitles')?.textContent ?? '')].join(' | '); }, [26, 40, 45, 45, 60, 90][i])); await p.screenshot({ path: `shots/temper-${gender}-${who}-${i}.jpg`, type: 'jpeg', quality: 80, timeout: 60000 }); }
  }
  await b.close(); process.exit(0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 700)); process.exit(1); });
