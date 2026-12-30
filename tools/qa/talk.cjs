// conversation and zoom cameras in the game: node talk.cjs PORT PREFIX QUALITY GENDER
const { chromium } = require('playwright'), fs = require('fs');
(async () => {
  const [, , port, prefix, q, g] = process.argv; setTimeout(() => { console.log('STOP'); process.exit(1); }, 112000);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1200, height: 675 } }), logs = []; p.on('console', (m) => { if (m.type() === 'error') logs.push(m.text().slice(0, 500)); }); p.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message + e.stack?.slice(0, 300)));
  await p.goto(`http://localhost:${port}/?autostart&q=${q}&gender=${g}&hour=10&date=2026-10-27`, { waitUntil: 'commit' }); await p.waitForFunction(() => window.game?.frames > 3 && window.game.story, null, { timeout: 90000 });
  await p.evaluate(async () => {
    const G = window.game, T = window.THREE; document.querySelector('#clicktoplay')?.remove(); G.r.nextCheck = 1e9; const draw = G.r.render.bind(G.r); G.r.render = (d) => { if (window.draw) draw(d); }; G.traffic.enabled = false;
    G.tale.update = () => {}; G.player.teleport(new T.Vector3(-180, .1, 262), 0.4); G.cam.yaw = 0.4 + Math.PI; const a = await G.stage.make('Bright'); a.ref = 'x'; a.at.set(-180 + Math.sin(.4) * 1.5, 0, 262 + Math.cos(.4) * 1.5); a.yaw = .4 + Math.PI; G.stage.put(a);
    window.go = async (n) => { for (let k = 0; k < n; k++) { G.frame(1 / 30); await new Promise((r) => setTimeout(r, 2)); } }; await window.go(20);
    window.snap = () => { window.draw = true; G.frame(1 / 60); G.frame(1 / 60); window.draw = false; return G.r.renderer.domElement.toDataURL('image/jpeg', .92); };
  });
  const save = async (i, code) => { const o = await p.evaluate(code); fs.writeFileSync(`shots/${prefix}${i}.jpg`, Buffer.from(o.url.split(',')[1], 'base64')); console.log(i, JSON.stringify(o.say)); };
  await save(0, async () => { await window.go(4); return { url: window.snap(), say: { d: G = window.game.cam.distance } }; });
  await save(1, async () => { const G = window.game; G.hud.subtitle('Bright', 'You came. I was not sure you would. Did you bring the photocopies, or shall I start worrying now? There is a queue already.', 9000); await window.go(45); return { url: window.snap(), say: { talk: !!G.cam.talk, fov: G.r.camera.fov } }; });
  await save(2, async () => { const G = window.game; const me = G.gender === 'male' ? 'Dare' : 'Favour'; G.hud.subtitle(me, 'Relax. Originals, photocopies, five passport photographs. I have everything. I think I have everything, anyway.', 9000); await window.go(55); return { url: window.snap(), say: { talk: G.cam.talk?.who } }; });
  await save(3, async () => { const G = window.game; G.hud.voice.until = 0; await window.go(60); const n = G.npcs.filter((x) => x.ready).sort((a, b) => a.position.distanceTo(G.player.position) - b.position.distanceTo(G.player.position))[0]; const at = n.position; G.cam.yaw = Math.atan2(G.player.position.x - at.x, G.player.position.z - at.z); G.cam.pitch = -.02; await window.go(20); const u = window.snap(); return { url: u, say: { d: at.distanceTo(G.player.position), talk: !!G.cam.talk } }; });
  await save(4, async () => { const G = window.game; G.input.down.add('KeyZ'); await window.go(40); const u = window.snap(); return { url: u, say: { face: !!G.faceOf, fov: G.r.camera.fov, zoom: G.cam.zoomed } }; });
  await save(5, async () => { const G = window.game; G.input.down.delete('KeyZ'); G.input.pressed.add('KeyV'); G.fixed(1 / 60); await window.go(40); const u = window.snap(); return { url: u, say: { d: G.cam.distance, fov: G.r.camera.fov } }; });
  if (logs.length) console.log([...new Set(logs)].slice(0, 6).join('\n')); await b.close(); process.exit(0);
})().catch((e) => { console.error(e.message.slice(0, 900)); process.exit(1); });
