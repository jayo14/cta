// A keke ride as a passenger, with real keys: node keke.cjs PORT PREFIX [male|female] [arrows]
// Calls one from the roadside, picks where to go, rides, skips the rest and pays. Prints every stage; pictures of the wait, the ride and the arrival.
const { chromium } = require('playwright');
(async () => {
  const t0 = Date.now(), at = () => ((Date.now() - t0) / 1000).toFixed(0) + 's'; setTimeout(() => { console.log('STOP', at()); process.exit(1); }, 140000);
  const [port, pre = 'keke', who = 'female', scheme = ''] = process.argv.slice(2), arrows = scheme === 'arrows', USE = arrows ? 'Enter' : 'KeyE';
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: +(process.env.W || 800), height: +(process.env.H || 450) } });
  p.on('pageerror', (e) => console.log('ERR', e.message.slice(0, 400))); p.on('crash', () => { console.log('PAGE CRASHED (out of memory?)', at()); process.exit(1); });
  await p.goto(`http://localhost:${port}/?autostart&q=low&weather=clear&hour=15&gender=${who}`); await p.waitForFunction(() => window.game?.frames > 3 && window.game.story, null, { timeout: 110000 }); console.log('loaded', at());
  const shot = async (n) => { await p.evaluate(() => { window.draw = true; window.game.frame(1 / 60); window.draw = false; }); await p.screenshot({ path: `shots/${pre}-${n}.jpg`, type: 'jpeg', quality: 82, timeout: 60000 }); };
  const say = (what, o) => console.log(what.padEnd(10), JSON.stringify(o), at());
  const run = (seconds, until) => p.evaluate(async ([seconds, until]) => { const G = window.game, ok = until ? new Function('G', 'd', 'return ' + until) : () => false; let i = 0; for (; i < seconds * 60 && !ok(G, window.d); i++) { G.frame(1 / 60); if (i % 20 === 19) await new Promise((r) => setTimeout(r, 0)); } return +(i / 60).toFixed(1); }, [seconds, until]);
  const press = async (k) => { await p.evaluate((k) => { window.game.input.down.add(k); window.game.input.pressed.add(k); }, k); await run(0.1); await p.evaluate((k) => window.game.input.down.delete(k), k); };
  const state = () => p.evaluate(() => { const G = window.game, v = window.d.vehicle, q = G.player.position; return { on: G.rides.on, seated: G.rides.seated, state: G.player.state, riding: G.player.riding, driver: v.driver, speed: +v.speed.toFixed(1), far: +v.position.distanceTo(q).toFixed(1), money: G.money, prompt: document.querySelector('#prompt')?.textContent, stars: G.wanted.level }; });
  await p.evaluate(async (arrows) => {
    const G = window.game, R = G.r.render.bind(G.r); window.draw = false; G.r.nextCheck = 1e9; G.r.render = (d) => { if (window.draw) R(d); }; document.querySelector('#clicktoplay').style.visibility = 'hidden'; G.settings.set({ arrows });
    G.traffic.spawnNear = ((f) => (window.free = f.bind(G.traffic), async () => null))(G.traffic.spawnNear); G.manageSpawns = () => {}; for (const v of [...G.vehicles]) if (!v.driver) G.removeVehicle(v); for (const n of G.npcs) { n.body.setEnabled(false); n.humanoid.root.visible = false; }
    let best = null; const N = G.world.roads.nodes; G.world.roads.edges.forEach((e, i) => { const a = N[e.a], c = N[e.b]; if (e.width >= 6 && e.len > 90 && G.world.isInCampus((a.x + c.x) / 2, (a.z + c.z) / 2) && (!best || e.len > best.e.len)) best = { e, i, a, c }; });
    const { e, i, a, c } = best, ux = (c.x - a.x) / e.len, uz = (c.z - a.z) / e.len, s = Math.min(70, e.len - 25), off = e.width / 2 + 0.6; G.player.teleport(new THREE.Vector3(a.x + ux * s - uz * off, 0.3, a.z + uz * s + ux * off), Math.atan2(-ux, -uz)); G.cam.yaw = Math.atan2(ux, uz) + 0.5;
    for (const d of G.traffic.drivers) d.mode = 'parked'; let d = null; for (let k = 0; k < 20 && !d; k++) d = await window.free(G.player.position, 60, 250, 'keke'); d.fill = async () => {}; d.place(i, (s - 45) / e.len, true); window.d = d;
  }, arrows);
  const need = (ok, what) => { if (!ok) { console.log('FAILED at', what, at()); process.exit(1); } };
  await run(6, 'G.rides.near()'); say('coming', await state()); await press(USE); const t1 = await run(15, 'd.standing'); say('stands', { after: t1, ...(await state()) }); need(await p.evaluate(() => window.d.standing), 'stopping'); await shot('wait');
  const near = await p.evaluate(() => { const G = window.game, v = window.d.vehicle.position, q = G.player.position; if (v.distanceTo(q) > 4) { const u = v.clone().sub(q).setY(0); G.player.teleport(q.add(u.setLength(u.length() - 3)).setY(0.3), 0); } return v.distanceTo(G.player.position); }); await run(0.6);
  await press(USE); await run(0.2); say('menu', await p.evaluate(() => window.game.roomMenu && { sub: window.game.roomMenu.sub, items: window.game.roomMenu.items.map((i) => i.label + ' ' + i.right) })); need(await p.evaluate(() => !!window.game.roomMenu), 'the menu'); await press(USE);
  const t2 = await run(8, 'G.rides.seated'); say('in', { near, after: t2, ...(await state()) }); need(await p.evaluate(() => window.game.rides.seated), 'getting in'); await run(3.5); say('riding', await state()); await shot('ride');
  await press(arrows ? 'End' : 'Space'); await run(1.5); const t3 = await run(20, '!G.rides.on'); say('out', { after: t3, ...(await state()) }); await run(0.8); await shot('there'); await run(4); say('driven on', await state());
  await b.close(); process.exit(0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 900)); process.exit(1); });
