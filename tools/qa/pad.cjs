// A made-up gamepad in the real game, from the title page on: node pad.cjs PORT [ps|xbox] [car]. `car` goes straight to the car. Settings, lead, skip, walk, look, map, pause, drive.
const { chromium } = require('playwright'), assert = require('assert');
(async () => {
  setTimeout(() => { console.log('STOP'); process.exit(1); }, 170000); const [port, brand = 'ps', only] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 960, height: 540 } }); p.on('pageerror', (e) => console.log('ERR', e.message.slice(0, 300)));
  await p.addInitScript((id) => {
    const v = new Array(17).fill(0), axes = [0, 0, 0, 0]; window.P = { v, axes, rumbles: 0 };
    navigator.getGamepads = () => [{ id, index: 0, mapping: 'standard', connected: true, axes: [...axes], buttons: v.map((x) => ({ value: x, pressed: x > 0.5 })), vibrationActuator: { playEffect: async () => { window.P.rumbles++; } } }];
    localStorage.setItem('cta.settings', JSON.stringify({ quality: 'low' }));
  }, brand === 'ps' ? 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)' : 'Xbox 360 Controller (XInput STANDARD GAMEPAD)');
  await p.goto(`http://localhost:${port}/?hour=11&weather=clear${only ? '&autostart&q=low' : ''}`, { waitUntil: 'commit' });
  // while the pictures come slowly here, a button is held until two have gone by
  const pic = () => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))))), tap = async (i) => { await p.evaluate((i) => { P.v[i] = 1; }, i); await pic(); await p.evaluate((i) => { P.v[i] = 0; }, i); await pic(); };
  const focus = () => p.evaluate(() => document.activeElement?.textContent?.trim().slice(0, 30)), shot = (n) => p.screenshot({ path: `shots/pad-${brand}-${n}.jpg`, type: 'jpeg', quality: 84, timeout: 60000 });
  if (only) { await p.waitForFunction(() => window.game?.frames > 3 && game.story, null, { timeout: 90000 }); await tap(2); } else {
  await p.waitForTimeout(1500); await tap(0); await p.waitForSelector('.f-start:not([hidden])', { timeout: 90000 }); console.log('start:', await p.textContent('.f-start')); await tap(0);
  await p.waitForSelector('.f-menu'); console.log('title:', await focus()); await tap(13); console.log('down:', await focus()); await tap(0); await p.waitForSelector('.settings-panel', { timeout: 8000 });
  await tap(5); console.log('R1:', await p.getAttribute('[role=tab][aria-selected=true]', 'data-tab')); await tap(4); await shot('settings'); await tap(1); assert.equal(await p.locator('.settings-panel').count(), 0);
  await tap(12); await tap(0); await p.waitForSelector('.f-leads'); await tap(15); console.log('leads:', await focus()); await tap(14); await tap(0);
  await p.waitForFunction(() => window.game?.frames > 3 && !document.getElementById('front'), null, { timeout: 60000 }); console.log('in game, flow', await p.evaluate(() => game.flow), 'arrows', await p.evaluate(() => game.input.arrows));
  await tap(0); await p.waitForFunction(() => game.flow === 'play', null, { timeout: 30000 }); console.log('skipped the opening'); }
  // from here the pictures are left out and time is stepped by hand, or this takes for ever
  await p.evaluate(() => { const G = game, R = G.r.render.bind(G.r); window.draw = false; G.r.nextCheck = 1e9; G.r.render = (d) => { if (window.draw) R(d); }; G.traffic.enabled = false; G.manageSpawns = () => {}; window.run = async (n) => { for (let i = 0; i < n; i++) { pad.step(1 / 60); G.frame(1 / 60); if (i % 20 === 19) await new Promise((r) => setTimeout(r)); } }; });
  const go = (n) => p.evaluate((n) => run(n), n), set = (f) => p.evaluate(f), me = () => p.evaluate(() => ({ v: +game.player.speed.toFixed(1), yaw: +game.cam.yaw.toFixed(2), open: game.map.open, paused: game.paused, state: game.player.state, ring: !!game.tale.ringing, menu: !!game.roomMenu })), draw = async (n) => { await set(() => { window.draw = true; }); await go(2); await shot(n); await set(() => { window.draw = false; }); };
  const press = async (i, n = 3) => { await p.evaluate((i) => { P.v[i] = 1; }, i); await go(n); await p.evaluate((i) => { P.v[i] = 0; }, i); await go(3); };
  if (!only) {
  if ((await me()).ring) { await set(() => { P.v[1] = 1; }); await go(3); await set(() => { P.v[1] = 0; }); await go(3); }
  await set(() => { P.axes[1] = -0.45; }); await go(50); console.log('light push', await me()); await set(() => { P.axes[1] = -1; }); await go(50); console.log('full push', await me()); await set(() => { P.v[0] = 1; }); await go(50); console.log('with sprint', await me());
  await set(() => { P.v[0] = 0; P.axes[1] = 0; P.axes[2] = 1; }); await go(30); console.log('right stick', await me()); await set(() => { P.axes[2] = 0; }); await go(20);
  await press(12); console.log('map', await me()); await set(() => { P.axes[0] = 0.8; }); await go(20); await set(() => { P.axes[0] = 0; }); await press(0); console.log('target', await p.evaluate(() => game.own.to?.name)); await draw('map'); await press(1); console.log('map shut', await me());
  await press(9); console.log('pause', await me(), await focus()); await press(13); await draw('pause'); await press(9); console.log('resume', await me()); }
  await set(() => { const G = game; let best = null; for (const e of G.world.roads.edges) { const a = G.world.roads.nodes[e.a], c = G.world.roads.nodes[e.b], l = Math.hypot(a.x - c.x, a.z - c.z); if (e.width >= 7 && l > 120 && (!best || l > best.l)) best = { a, c, l }; }
    const yaw = Math.atan2(best.c.x - best.a.x, best.c.z - best.a.z), x = best.a.x + Math.sin(yaw) * 25, z = best.a.z + Math.cos(yaw) * 25; G.spawnVehicle('saloon', x, z, yaw); G.player.teleport(new THREE.Vector3(x + Math.cos(yaw) * 1.7, 0.2, z - Math.sin(yaw) * 1.7), yaw); }); await go(5);
  for (let k = 0; k < 40 && !/Enter/.test(await p.evaluate(() => { const e = document.getElementById('prompt'); return e.style.display === 'none' ? '' : e.textContent; })); k++) await go(20);
  await draw('prompt'); console.log('prompt:', await p.textContent('#prompt')); await press(3); for (let k = 0; k < 12 && (await me()).state !== 'driving'; k++) await go(30); await go(60); console.log('got in with the top button:', (await me()).state);
  await set(() => { P.v[7] = 0.5; }); await go(90); await set(() => { P.axes[0] = 0.35; }); await go(15); console.log('half gas', await p.evaluate(() => { const v = game.player.vehicle; return v && { gas: +v.input.throttle.toFixed(2), steer: +v.input.steer.toFixed(2), speed: +v.speed.toFixed(1) }; })); await set(() => { P.v[7] = 0; P.axes[0] = 0; }); await draw('drive');
  await set(() => { game.cam.shake = 0.5; }); await go(2); console.log('rumbles', await p.evaluate(() => P.rumbles));
  await p.keyboard.press('ArrowUp'); await go(2); console.log('keys again: pad', await p.evaluate(() => pad.on), 'arrows', await p.evaluate(() => game.input.arrows), 'left over', await p.evaluate(() => document.querySelectorAll('kbd[data-key]').length));
  await b.close(); process.exit(0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 700)); process.exit(1); });
