// getting in and out in the real game: node board.cjs PORT PREFIX Q GENDER 'JSON [{kind, at:[dx,dz], driver, leave:t, speed, secs, step, cam:[side,up,back]}]'
const { chromium } = require('playwright'), fs = require('fs'), { execFileSync } = require('child_process');
(async () => {
  const [, , port, prefix, q, g, js] = process.argv; setTimeout(() => { console.log('STOP'); process.exit(1); }, 118000);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 640, height: 480 } }), logs = []; p.on('console', (m) => { if (m.type() === 'error') logs.push(m.text().slice(0, 700)); }); p.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message + (e.stack || '').slice(0, 500)));
  await p.goto(`http://localhost:${port}/?autostart&q=${q}&gender=${g}&hour=10&date=2026-10-27`, { waitUntil: 'commit' }); await p.waitForFunction(() => window.game?.frames > 3 && window.game.story, null, { timeout: 90000 });
  await p.evaluate(() => { const G = window.game; document.querySelector('#clicktoplay')?.remove(); G.r.nextCheck = 1e9; const draw = G.r.render.bind(G.r); G.r.render = (d) => { if (window.draw) draw(d); }; G.input.locked = true; const fr = G.frame.bind(G); window.F = fr; G.frame = () => {}; window.go = async (n) => { for (let i = 0; i < n; i++) { const a = performance.now(); fr(1 / 60); window.T += 1 / 60; const d = performance.now() - a; if (d > window.worst) window.worst = d; if (i % 8 === 0) await new Promise((r) => setTimeout(r, 1)); } }; });
  for (const [k, o] of JSON.parse(js).entries()) {
    console.log(k, await p.evaluate(async (o) => {
      const G = window.game, T = window.THREE, V = G.vehicles[0].constructor, A = o.where ?? [-180, 262]; window.T = 0; window.worst = 0; G.input.down.clear(); if (G.player.vehicle) G.player.exitVehicle(G.scene); G.player.teleport(new T.Vector3(A[0] + 3, .1, A[1]), 0); if (window.car) { const i = G.vehicles.indexOf(window.car); if (i >= 0) { G.vehicles.splice(i, 1); window.car.dispose(); } }
      G.player.health = 100; G.wanted.clear(); const v = new V(G.physics, o.kind, new T.Vector3(A[0], .8, A[1]), o.yaw ?? 0, 0x5e6a71, 3); G.scene.add(v.root); G.vehicles.push(v); window.car = v; await window.go(40);
      if (o.driver) { const D = G.traffic.drivers[0]?.constructor; if (!D) return 'no drivers'; const roads = G.world.roads, d = new D(v, G.physics, roads); await d.seat(G.scene); d.mode = 'parked'; v.driver = 'ai'; G.traffic.drivers.push(d); await window.go(5); }
      const q = new T.Vector3(...[o.at[0], 0, o.at[1]]); G.player.teleport(new T.Vector3(v.position.x + q.x, v.position.y - 0.5, v.position.z + q.z), o.face ?? 0); await window.go(12); window.T = 0; window.worst = 0;
      if (o.speed) { G.player.enterVehicle(v); v.launch(o.speed); await window.go(3); G.input.pressed.add('KeyF'); window.T = 0; } else G.input.pressed.add('KeyF'); return v.position.toArray().map((x) => +x.toFixed(2)).join();
    }, o));
    const files = [], n = Math.round(o.secs / o.step); let line = [];
    if (o.skip) await p.evaluate((t) => window.go(Math.round(t * 60)), o.skip);
    for (let i = 0; i < n; i++) {
      const s = await p.evaluate(async ([o, step]) => { const G = window.game, T = window.THREE, P = G.player, v = window.car; if (o.leave && window.T >= o.leave && !window.left) { window.left = 1; G.input.pressed.add('KeyF'); } if (window.T < 0.02) window.left = 0; await window.go(Math.round(step * 60)); const w = P.position, c = o.cam ?? [3.4, 1.5, -1.6], at = o.track ? w : v.position, y = v.yaw, off = new T.Vector3(c[0], c[1], c[2]).applyAxisAngle(new T.Vector3(0, 1, 0), o.track ? 0 : y); G.cam.photo = { pos: at.clone().add(off), look: at.clone().add(new T.Vector3(o.track ? 0 : 0.5, 0.35, 0).applyAxisAngle(new T.Vector3(0, 1, 0), o.track ? 0 : y)), fov: o.fov ?? 46 }; window.draw = true; const t0 = window.T; window.F(0.0001); window.draw = false; G.cam.photo = null; return { url: G.r.renderer.domElement.toDataURL('image/jpeg', .88), t: +t0.toFixed(2), st: P.state, stage: G.boarding.stage, d: +(v.door?.open ?? 0).toFixed(2), clip: P.humanoid.currentName, sp: +v.speed.toFixed(1), hp: Math.round(P.health), drv: v.driver, w: Math.round(window.worst) }; }, [o, o.step]);
      const f = `shots/tmp_${prefix}${k}_${i}.jpg`; fs.writeFileSync(f, Buffer.from(s.url.split(',')[1], 'base64')); files.push(f); line.push(`${s.t}:${s.st}/${s.stage ?? '-'} d${s.d} ${s.clip} v${s.sp} hp${s.hp} ${s.drv ?? ''} ${s.w}ms`);
    }
    console.log(line.join(' | '));
    execFileSync(process.env.HOME + '/.cache/luigi/venv/bin/python', ['-c', `import sys\nfrom PIL import Image\nf=sys.argv[2:]\nc=6\nr=-(-len(f)//c)\ng=Image.new('RGB',(400*c,300*r))\nfor i,x in enumerate(f): g.paste(Image.open(x).resize((400,300)),(400*(i%c),300*(i//c)))\ng.save(sys.argv[1],quality=88)`, `shots/${prefix}${k}.jpg`, ...files]); for (const f of files) fs.unlinkSync(f);
  }
  if (logs.length) console.log([...new Set(logs)].slice(0, 6).join('\n')); await b.close(); process.exit(0);
})().catch((e) => { console.error(e.message.slice(0, 1500)); process.exit(1); });
