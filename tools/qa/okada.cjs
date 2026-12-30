// the okada trip: is the dot off for the whole ride, is the fare taken once, and is everything given back at the end?
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto(`http://localhost:${process.argv[2] || 5173}/?autostart&q=low&gender=male`); await p.waitForFunction(() => window.game?.frames > 3 && window.game.story, null, { timeout: 90000 });
  const r = await p.evaluate(() => {
    const G = window.game, T = window.THREE, R = G.r.render.bind(G.r); G.r.render = () => {}; G.r.nextCheck = 1e9;
    const sp = G.world.spawn; G.player.teleport(new T.Vector3(sp.x + 9, 0.3, sp.z - 9), 0); G.money = 5000;
    const cap = G.world.named.find((b) => b.role === 'cafeteria'); G.waypoint = { x: cap.center[0], z: cap.center[1] };
    const npc = { humanoid: { play() {} } }, out = [], look = (w) => out.push([w, document.querySelector('#crosshair').style.display, G.money, G.player.riding, G.player.scripted, G.passing]);
    for (let i = 0; i < 20; i++) G.frame(1 / 60); look('before');
    G.serveAtPost({ kind: 'okada' }, npc); for (let i = 0; i < 3; i++) G.frame(1 / 60); look('just paid');
    G.input.down.add('KeyR'); G.input.pressed.add('KeyE'); for (let i = 0; i < 20; i++) G.frame(1 / 60); look('halfway, holding aim, E again'); G.input.down.delete('KeyR');
    for (let i = 0; i < 60; i++) G.frame(1 / 60); look('dropped off');
    const q = G.player.position; out.push(['metres from the place', Math.round(Math.hypot(q.x - cap.center[0], q.z - cap.center[1]))]); return out;
  });
  for (const x of r) console.log(x.join(' | ')); await b.close();
})();
