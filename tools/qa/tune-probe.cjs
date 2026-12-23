// Usage: node tune.cjs <outDir> <hours> '<json list of env.tune overrides>'
// Sets the Environment tune multipliers at runtime (no rebuild). HUD hidden; follow camera at the spawn point.
const { chromium } = require('playwright');
const fs = require('fs');
const [outDir, hours = '7.5,13,18,19.2', cfgJson = '[{}]', port = '4173'] = process.argv.slice(2);
const configs = JSON.parse(cfgJson);
fs.mkdirSync(outDir, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await p.goto(`http://localhost:${port}/?autostart&gender=male&q=medium`);
  for (let i = 0; i < 240; i++) { await p.waitForTimeout(1000); if (await p.evaluate(() => !!(window.game && window.game.frames > 60))) break; }
  await p.waitForTimeout(4000);
  await p.evaluate(() => { const g = window.game; g.hud.helpVisible = false; document.getElementById('hud').style.display = 'none'; g.env.secondsPerHour = 1e9; });
  for (let ci = 0; ci < configs.length; ci++) {
    for (const h of hours.split(',').map(Number)) {
      await p.evaluate(([h, cfg]) => { const g = window.game; g.env.time = h; Object.assign(g.env.tune, { sun: 1, hemi: 1, ibl: 1, sky: 1, exp: 1 }, cfg); }, [h, configs[ci]]);
      await p.waitForTimeout(3000);
      await p.screenshot({ path: `${outDir}/c${ci}-${String(h).replace('.', 'p')}.png` });
    }
    console.log('config', ci, JSON.stringify(configs[ci]));
  }
  await b.close();
})();
