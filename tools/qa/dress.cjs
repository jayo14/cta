// the wardrobe in the hostel room: node dress.cjs PORT PREFIX QUALITY GENDER 'JSON [["keys"...] , ...]' : each entry is a list of keys, then a picture
const { chromium } = require('playwright');
(async () => {
  const [, , port, prefix, q, g, js] = process.argv, steps = JSON.parse(js), W = +(process.env.W || 1280), H = +(process.env.H || 720);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: +(process.env.DPR || 1) }); const logs = [];
  p.on('console', (m) => { if (/error|warn/i.test(m.type())) logs.push(m.text().slice(0, 700)); }); p.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
  await p.goto(`http://localhost:${port}/?autostart&q=${q}&gender=${g}&hour=${process.env.HOUR || 10}`, { waitUntil: 'commit' });
  await p.waitForFunction(() => window.game?.frames > 3 && window.game.story, null, { timeout: 170000 });
  console.log(await p.evaluate(async (money) => {
    const G = window.game, T = window.THREE; document.querySelector('#clicktoplay')?.remove(); G.r.nextCheck = 1e9; const draw = G.r.render.bind(G.r); G.r.render = (d) => { if (window.draw) draw(d); };
    G.traffic.enabled = false; G.spawnNPC = async () => null; G.money = money; G.wanted.level = 0; const h = G.myHostel(); await G.enterRoom(new T.Vector3(h.center[0], 0, h.center[1])); await new Promise((r) => setTimeout(r, 600));
    window.steps = async (n) => { for (let k = 0; k < n; k++) { G.frame(1 / 30); await new Promise((r) => setTimeout(r, 4)); } };
    G.player.teleport(G.room.mirror.at, G.room.mirror.yaw); await window.steps(10); const prompt = document.querySelector('#prompt')?.textContent; return JSON.stringify({ inRoom: G.inRoom, prompt });
  }, +(process.env.MONEY || 90000)));
  for (const [i, keys] of steps.entries()) {
    for (const k of keys) { await p.keyboard.press(k); await p.evaluate(() => window.steps(4)); }
    console.log(i, await p.evaluate(async () => { const G = window.game; await window.steps(40); await new Promise((r) => setTimeout(r, 300)); await window.steps(10); window.draw = true; G.frame(1 / 60); G.frame(1 / 60); return JSON.stringify({ worn: G.worn, money: G.money, closet: G.closet, outfits: G.outfits.length, status: +G.status.toFixed(2), open: G.dressing?.open }); }));
    await p.waitForTimeout(120); await p.screenshot({ path: `shots/${prefix}${i}.jpg`, type: 'jpeg', quality: 92 }); await p.evaluate(() => { window.draw = false; });
  }
  if (logs.length) console.log([...new Set(logs)].slice(0, 8).join('\n')); await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
