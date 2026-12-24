// Usage: node qa-shots2.cjs <outdir> <quality> <hour,hour,...>
// Per hour: "lib" = photo-mode camera 16 m from the library (HUD hidden, for lighting stats),
//           "player" = the real follow camera at the spawn point with the HUD visible.
const { chromium } = require('playwright');
const PORT = process.env.PORT || '4173'; // set PORT to test another build
const fs = require('fs');
const [outDir, quality = 'medium', hours = '7.5,10.5,13,16.5,18,19.2,21.5'] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); });
  await p.goto(`http://localhost:${PORT}/?autostart&gender=male&q=${quality}`);
  for (let i = 0; i < 240; i++) { await p.waitForTimeout(1000); if (await p.evaluate(() => !!(window.game && window.game.frames > 60))) break; }
  await p.waitForTimeout(4000); // warm-up: the first frames after load can be black while post-processing settles
  await p.evaluate(() => { const g = window.game; g.hud && (g.hud.helpVisible = false); });
  for (const h of hours.split(',').map(Number)) {
    await p.evaluate((h) => { const g = window.game; g.env.secondsPerHour = 1e9; g.env.time = h; }, h);
    const tag = String(h).replace('.', 'p');
    // (1) lighting view: fixed camera, HUD hidden
    await p.evaluate(() => {
      const g = window.game, T = window.THREE;
      document.getElementById('hud').style.display = 'none';
      const lib = new T.Vector3().setFromMatrixPosition(g.world.library.root.matrixWorld);
      g.cam.photo = { pos: new T.Vector3(lib.x + 15, 2.2, lib.z + 15), look: new T.Vector3(lib.x - 4, 6, lib.z - 4), fov: 60 };
    });
    await p.waitForTimeout(3500);
    await p.screenshot({ path: `${outDir}/lib-${tag}.png` });
    // (2) gameplay view: real follow camera, HUD hidden so the stats compare with the baseline
    await p.evaluate(() => { const g = window.game; g.cam.photo = null; document.getElementById('hud').style.display = 'none'; });
    await p.waitForTimeout(3000);
    await p.screenshot({ path: `${outDir}/player-${tag}.png` });
    // (3) product view: same camera with the HUD visible
    await p.evaluate(() => { document.getElementById('hud').style.display = ''; });
    await p.waitForTimeout(1500);
    await p.screenshot({ path: `${outDir}/hud-${tag}.png` });
    console.log('shot', h);
  }
  console.log(errs.length ? 'messages: ' + [...new Set(errs)].slice(0, 6).join(' | ') : 'no errors');
  await b.close();
})();
