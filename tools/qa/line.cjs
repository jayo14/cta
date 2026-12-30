// a row of people in the game: node line.cjs PORT PREFIX QUALITY HOUR 'JSON {roles:[["student","male",seed]...], day, strict, x,z,yaw, cam:[[dx,dy,dz,lookx,looky,lookz,fov]...], pose}'
const { chromium } = require('playwright');
(async () => {
  const [, , port, prefix, q, hour, js] = process.argv, o = JSON.parse(js), W = +(process.env.W || 1280), H = +(process.env.H || 720);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H } }); const logs = [];
  p.on('console', (m) => { if (/error|warn/i.test(m.type())) logs.push(m.text().slice(0, 700)); }); p.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
  await p.goto(`http://localhost:${port}/?autostart&q=${q}&gender=${o.gender || 'male'}&hour=${hour}`, { waitUntil: 'commit' });
  await p.waitForFunction(() => window.game?.frames > 3 && window.game.story, null, { timeout: 170000 });
  const out = await p.evaluate(async (o) => {
    const G = window.game, T = window.THREE, L = await import('/src/people/Looks.ts'), C = await import('/src/people/Cast.ts'), { Humanoid } = await import('/src/actors/Humanoid.ts');
    document.querySelector('#clicktoplay')?.remove(); G.r.nextCheck = 1e9; const draw = G.r.render.bind(G.r); G.r.render = (d) => { if (window.draw) draw(d); };
    G.traffic.enabled = false; const x = o.x ?? -180, z = o.z ?? 262, yaw = o.yaw ?? 0; G.player.teleport(new T.Vector3(x + (o.px ?? 30), .2, z + (o.pz ?? 30)), 0); for (const n of [...G.npcs]) { n.dispose(); } G.npcs.length = 0; G.spawnNPC = async () => null;
    window.line = []; const t0 = performance.now();
    for (const [i, r] of o.roles.entries()) { const h = new Humanoid(G.physics), s = r[0] === 'cast' ? C.LOOKS[r[1]] : L.cast(r[0], r[1], r[2], { day: o.day ?? 2, strict: o.strict ?? true, rain: o.rain ?? 0 }); Object.assign(s, r[3] || {}); const ok = await h.dress(s); if (!ok) { console.warn('no', r); continue; }
      const gap = o.gap ?? .75, per = o.per ?? 99, row = Math.floor(i / per), k = i % per; const lx = (k - (Math.min(per, o.roles.length - row * per) - 1) / 2) * gap, lz = -row * 1.1; h.root.position.set(x + Math.cos(yaw) * lx + Math.sin(yaw) * lz, 0.02 + (G.world.surfaces?.height?.(x, z) ?? 0), z - Math.sin(yaw) * lx + Math.cos(yaw) * lz); h.yaw = yaw + (o.turn ?? 0); h.person.hold = !!o.hold; G.scene.add(h.root); h.play(o.pose || 'Idle_Loop', 0); h.mixer.setTime((o.time ?? 0) + i * .4); h.update(.016); window.line.push(h); }
    window.took = performance.now() - t0; return { took: window.took, tris: window.line.map((h) => h.person.geometry.index.count / 3) };
  }, o);
  console.log(JSON.stringify(out).slice(0, 400));
  for (const [i, c] of o.cam.entries()) {
    await p.evaluate(async ([c, o]) => { const G = window.game, T = window.THREE, x = o.x ?? -180, z = o.z ?? 262, yaw = o.yaw ?? 0, R = (a, b, d) => new T.Vector3(x + Math.cos(yaw) * a + Math.sin(yaw) * d, b, z - Math.sin(yaw) * a + Math.cos(yaw) * d); G.cam.photo = { pos: R(c[0], c[1], c[2]), look: R(c[3], c[4], c[5]), fov: c[6] }; for (let k = 0; k < 12; k++) { G.frame(1 / 30); for (const h of window.line) h.update(1 / 30); await new Promise((r) => setTimeout(r, 5)); } window.draw = true; G.frame(1 / 60); G.frame(1 / 60); }, [c, o]);
    await p.waitForTimeout(150); await p.screenshot({ path: `shots/${prefix}${i}.jpg`, type: 'jpeg', quality: 92 }); await p.evaluate(() => { window.draw = false; });
  }
  if (logs.length) console.log([...new Set(logs)].slice(0, 8).join('\n')); await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
