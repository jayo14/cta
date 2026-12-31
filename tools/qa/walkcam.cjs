// The camera on foot in the real game: node walkcam.cjs PORT PREFIX [CASE,CASE]
// Cases: start, sprint, turn, jump, leap, circle (joystick scheme), keys (its camera keys, and T held). Prints how far the camera stands from the lead, how far each of the
// two has moved, and where the lead's hips are in the picture (0 to 1 from the left and the top); saves one picture a case.
const { chromium } = require('playwright');
(async () => {
  setTimeout(() => { console.log('STOP'); process.exit(1); }, 110000);
  const [port, pre = 'walkcam', cases = 'start,sprint,turn,jump,leap,circle'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 960, height: 540 } });
  p.on('pageerror', (e) => console.log('ERR', e.message.slice(0, 400)));
  await p.goto(`http://localhost:${port}/?autostart&q=low&weather=clear&hour=15`); await p.waitForFunction(() => window.game?.frames > 3 && window.game.story, null, { timeout: 90000 });
  await p.evaluate(() => {
    const G = window.game, R = G.r.render.bind(G.r); window.draw = false; G.r.nextCheck = 1e9; G.r.render = (d) => { if (window.draw) R(d); };
    document.querySelector('#clicktoplay').style.visibility = 'hidden'; G.traffic.enabled = false; G.manageSpawns = () => {}; for (const v of [...G.vehicles]) if (!v.driver) G.removeVehicle(v);
    for (const n of [...G.npcs]) { n.body.setEnabled(false); n.humanoid.root.visible = false; }
    let best = null; for (const e of G.world.roads.edges) { const a = G.world.roads.nodes[e.a], c = G.world.roads.nodes[e.b], l = Math.hypot(a.x - c.x, a.z - c.z); if (e.width >= 7 && l > 120 && (!best || l > best.l)) best = { a, c, l }; }
    window.road = { ...best, yaw: Math.atan2(best.c.x - best.a.x, best.c.z - best.a.z) };
  });
  for (const [i, name] of cases.split(',').entries()) {
    const rows = await p.evaluate(async (name) => {
      const G = window.game, D = G.input.down, P = G.input.pressed, { a, yaw } = window.road, s = Math.sin(yaw), c = Math.cos(yaw), out = []; D.clear(); G.input.arrows = name === 'circle' || name === 'keys';
      G.player.teleport(new THREE.Vector3(a.x + s * 30, 0.3, a.z + c * 30), yaw); G.cam.yaw = yaw + Math.PI; G.cam.pitch = -0.18; const k = (code) => { D.add(code); P.add(code); };
      const frame = async (n, log) => { for (let j = 0; j < n; j++) { G.frame(1 / 60); if (log && j % log === log - 1) log && note(); if (j % 20 === 19) await new Promise((r) => setTimeout(r, 0)); } };
      let me0, cam0, t = 0; const note = () => {
        const me = G.player.humanoid.root.position, cam = G.r.camera; cam.updateMatrixWorld(); const h = me.clone().setY(me.y + 0.95).project(cam), flat = (q, w) => Math.hypot(q.x - w.x, q.z - w.z);
        out.push([(t += 1).toString().padStart(2), 'gap', flat(me, cam.position).toFixed(2), 'lead', flat(me, me0).toFixed(2), 'camera', flat(cam.position, cam0).toFixed(2), 'up', (me.y - me0.y).toFixed(2), (cam.position.y - cam0.y).toFixed(2), 'at', ((h.x + 1) / 2).toFixed(3), ((1 - h.y) / 2).toFixed(3), 'v', G.player.speed.toFixed(1), 'fov', cam.fov.toFixed(1)].join(' ')); };
      await frame(60); me0 = G.player.humanoid.root.position.clone(); cam0 = G.r.camera.position.clone();
      if (name === 'start') { k('KeyW'); await frame(36, 6); await frame(24); D.clear(); await frame(36, 9); }
      if (name === 'sprint') { k('KeyW'); k('ShiftLeft'); await frame(120, 24); }
      if (name === 'turn') { k('KeyW'); await frame(50); D.delete('KeyW'); k('KeyD'); await frame(48, 8); }
      if (name === 'jump' || name === 'leap') { if (name === 'leap') { k('KeyW'); await frame(50); } k('Space'); await frame(3); D.delete('Space'); await frame(42, 6); }
      if (name === 'circle') { k('ArrowLeft'); await frame(240, 40); }
      if (name === 'keys') {
        const say = (w) => out.push(`${w}: yaw ${G.cam.yaw.toFixed(2)} pitch ${G.cam.pitch.toFixed(2)} clock ${G.env.hourString}`), hold = async (n, ...c) => { c.forEach(k); await frame(n); c.forEach((x) => D.delete(x)); await frame(15); };
        say('start'); await hold(4, 'Period'); say('tap .'); await hold(36, 'Period'); say('hold .'); await hold(30, 'Slash'); say('hold /'); await hold(50, 'Comma', 'Period'); say(', and .'); await hold(20, 'KeyT'); say('tap T'); await hold(66, 'KeyT'); say('hold T'); k('ArrowUp'); await frame(30);
      }
      window.draw = true; G.frame(1 / 60); window.draw = false; D.clear(); return out;
    }, name);
    console.log(name); for (const r of rows) console.log('  ' + r); await p.screenshot({ path: `shots/${pre}-${name}.jpg`, type: 'jpeg', quality: 82, timeout: 60000 });
  }
  await b.close(); process.exit(0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 900)); process.exit(1); });
