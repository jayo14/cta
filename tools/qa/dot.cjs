// is the centre dot on screen? on foot, aiming, entering, driving each kind, as a passenger, on an okada, with the map open and so on
const { chromium } = require('playwright');
(async () => {
  const port = process.argv[2] || 5173, out = process.argv[3] || 'shots/dot';
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); const err = []; p.on('pageerror', (e) => err.push(e.message));
  await p.goto(`http://localhost:${port}/?autostart&q=low&gender=male`); await p.waitForFunction(() => window.game?.frames > 3 && window.game.story, null, { timeout: 90000 });
  await p.evaluate(() => { const G = window.game; G.r.nextCheck = 1e9; const R = G.r.render.bind(G.r); window.draw = false; G.r.render = (...a) => { if (window.draw) R(...a); }; });
  const dot = () => p.evaluate(() => { const c = document.querySelector('#crosshair'), s = getComputedStyle(c); return { display: s.display, visibility: s.visibility, cls: c.className, state: window.game.player.state, foot: window.game.player.onFoot, aiming: window.game.player.aiming, flow: window.game.flow, veh: window.game.player.vehicle?.spec.label ?? null }; });
  const step = (n = 30) => p.evaluate((n) => { for (let i = 0; i < n; i++) window.game.frame(1 / 60); }, n);
  const say = async (w) => console.log(w.padEnd(34), JSON.stringify(await dot()));
  await step(); await say('on foot');
  for (const kind of ['keke', 'saloon', 'suv', 'korope', 'danfo']) {
    const ok = await p.evaluate((kind) => { const G = window.game, sp = G.world.spawn; const T = window.THREE; G.player.teleport(new T.Vector3(sp.x + 9, 0.3, sp.z - 9), 0); const q = G.player.position; for (const v of [...G.vehicles]) if (v.position.distanceTo(q) < 30) { v.body.setTranslation({ x: q.x + 60, y: 1, z: q.z + 60 }, true); }
      G.spawnVehicle(kind, q.x + 1.9, q.z, 0); window.V = G.vehicles[G.vehicles.length - 1]; return window.V?.spec.kind + ' ' + window.V?.position.distanceTo(q).toFixed(1);  }, kind);
    await step(20);
    await p.evaluate(() => { window.game.input.pressed.add('KeyF'); }); await step(1); await say(kind + ' just after F (' + ok + ')');
    await step(3); await say(kind + ' 3 frames later'); await step(40); await say(kind + ' driving');
    await p.evaluate(() => { window.game.input.down.add('KeyR'); window.game.input.mouseDown[2] = true; }); await step(10); await say(kind + ' holding aim');
    await p.evaluate(() => { window.game.input.down.delete('KeyR'); window.game.input.mouseDown[2] = false; });
    await p.evaluate(() => { window.draw = true; }); await step(1); if (kind === 'keke') await p.screenshot({ path: out + '-keke.png' }); await p.evaluate(() => { window.draw = false; });
    await p.evaluate(() => { window.game.input.pressed.add('KeyF'); }); await step(60); await say('out again');
  }
  if (err.length) console.log('errors', err.slice(0, 5)); await b.close();
})();
