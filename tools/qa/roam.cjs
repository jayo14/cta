// the lead with real keys in the real game: node roam.cjs PORT PREFIX QUALITY GENDER 'JSON {at:[x,z,yaw], hour, keys:[[t,key,on]…], shots:[t…], eval}'
const { chromium } = require('playwright'), fs = require('fs');
(async () => {
  const [, , port, prefix, q, g, js] = process.argv, o = JSON.parse(js); setTimeout(() => { console.log('STOP'); process.exit(1); }, 114000);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1000, height: 563 } }), logs = []; p.on('console', (m) => { if (m.type() === 'error') logs.push(m.text().slice(0, 700)); }); p.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message + (e.stack || '').slice(0, 400)));
  await p.goto(`http://localhost:${port}/?autostart&q=${q}&gender=${g}&hour=${o.hour ?? 10}&date=2026-10-27`, { waitUntil: 'commit' }); await p.waitForFunction(() => window.game?.frames > 3 && window.game.story, null, { timeout: 90000 });
  await p.evaluate(async (o) => {
    const G = window.game, T = window.THREE; document.querySelector('#clicktoplay')?.remove(); G.r.nextCheck = 1e9; const draw = G.r.render.bind(G.r); G.r.render = (d) => { if (window.draw) draw(d); }; G.input.locked = true; window.T0 = 0; window.log = []; window.F = [];
    if (o.at) { G.player.teleport(new T.Vector3(o.at[0], o.at[3] ?? 0.1, o.at[1]), o.at[2]); G.cam.yaw = o.at[2] + Math.PI; G.cam.pitch = -0.12; } if (o.pre) await eval(o.pre);
    for (let i = 0; i < 20; i++) { G.frame(1 / 30); await new Promise((r) => setTimeout(r, 2)); }
    window.until = async (t) => { const i = G.input; let was = ''; while (window.T0 < t) { for (const [a, k, on, y] of o.keys) if (a >= window.T0 && a < window.T0 + 1 / 60) { if (k === 'mouse') { i.mouseDX += on; i.mouseDY += y ?? 0; } else if (k[0] === 'M' && k.length === 2) { i.mouseDown[+k[1]] = on; if (on) i.mousePressed[+k[1]] = true; } else if (on) { if (!i.down.has(k)) i.pressed.add(k); i.down.add(k); } else i.down.delete(k); } const a = performance.now(); G.frame(1 / 60); window.F.push(performance.now() - a); window.T0 += 1 / 60; const n = G.player.humanoid.currentName + '|' + (G.player.busy ?? '') + '|' + G.player.state; if (n !== was) { window.log.push(window.T0.toFixed(2) + ' ' + n); was = n; } if (Math.random() < 0.15) await new Promise((r) => setTimeout(r, 1)); } };
    window.snap = () => { window.draw = true; G.frame(1 / 1000); window.draw = false; return G.r.renderer.domElement.toDataURL('image/jpeg', .9); };
  }, o);
  for (const [i, t] of o.shots.entries()) { const s = await p.evaluate(async (t) => { await window.until(t); const P = window.game.player, q = P.position; return { url: window.snap(), q: q.toArray().map((v) => +v.toFixed(2)), v: +P.speed.toFixed(1), n: P.humanoid.currentName, busy: P.busy, st: P.state, hp: Math.round(P.health) }; }, t); fs.writeFileSync(`shots/${prefix}${i}.jpg`, Buffer.from(s.url.split(',')[1], 'base64')); delete s.url; console.log(t, JSON.stringify(s)); }
  console.log(await p.evaluate((e) => { const F = window.F.slice().sort((a, b) => a - b); return JSON.stringify({ log: window.log.slice(0, 60), median: +F[F.length >> 1].toFixed(1), p95: +F[Math.floor(F.length * .95)].toFixed(1), max: +F.at(-1).toFixed(0), extra: e ? eval(e) : undefined }); }, o.eval));
  if (logs.length) console.log([...new Set(logs)].slice(0, 6).join('\n')); await b.close(); process.exit(0);
})().catch((e) => { console.error(e.message.slice(0, 1200)); process.exit(1); });
