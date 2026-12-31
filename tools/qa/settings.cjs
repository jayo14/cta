// The settings screen alone, without the game: node settings.cjs PORT. Every tab, the joystick rows, the keyboard, a narrow window.
const { chromium } = require('playwright'), assert = require('assert');
(async () => {
  setTimeout(() => { console.log('STOP'); process.exit(1); }, 55000); const port = process.argv[2], b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 720 } }), errs = []; p.on('pageerror', (e) => { errs.push(e.message); console.log('ERR', e.message); }); p.on('console', (m) => m.type() === 'error' && !/WebSocket|vite/i.test(m.text()) && console.log('CON', m.text().slice(0, 200)));
  const base = `http://localhost:${port}`; await p.route('**/zz-settings', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><body style="background:#6d8a5a"><script type="module">
    import '${base}/node_modules/@fontsource/barlow-condensed/600.css'; import '${base}/node_modules/@fontsource/barlow-condensed/800.css'; import '${base}/node_modules/@fontsource/inter/400.css'; import '${base}/node_modules/@fontsource/inter/600.css'; import '${base}/src/ui/style.css'; import { Settings } from '${base}/src/core/Settings.ts'; import { Input } from '${base}/src/core/Input.ts'; import { SettingsPanel } from '${base}/src/ui/SettingsPanel.ts';
    window.input = new Input(document.createElement('div')); window.s = new Settings(); window.shut = 0; new SettingsPanel(window.s, () => window.shut++).open(document.body); window.ready = 1;</script>` }));
  await p.goto(base + '/zz-settings'); await p.waitForFunction(() => window.ready, null, { timeout: 15000 }); const get = (k) => p.evaluate((k) => window.s.get(k), k), shot = (n) => p.screenshot({ path: `shots/settings-${n}.png` });
  assert(await p.isVisible('#st-mouse')); assert(await p.isHidden('#st-keySpeed'));
  await p.getByRole('radio', { name: 'Joystick' }).click(); assert.equal(await get('arrows'), true); assert(await p.isHidden('#st-mouse')); assert(await p.isVisible('#st-keySpeed')); await shot('controls');
  await p.focus('#st-keySpeed'); await p.keyboard.press('ArrowRight'); assert.equal(await get('keySpeed'), 1.05); // the game must not swallow it
  await p.focus('#st-follow'); await p.keyboard.press('Space'); assert.equal(await get('follow'), false);
  await p.focus('#st-tab-controls'); for (const n of ['driving', 'graphics', 'sound']) { await p.keyboard.press('ArrowDown'); assert(await p.isVisible('#st-' + n)); await shot(n); }
  const wide = await p.evaluate(() => { const e = document.querySelector('.st-body'); return e.scrollWidth <= e.clientWidth; }); assert(wide);
  await p.setViewportSize({ width: 420, height: 720 }); await p.waitForTimeout(200); await shot('narrow'); await p.click('#st-tab-controls', { timeout: 4000 }); await shot('narrow'); assert(await p.evaluate(() => { const e = document.querySelector('.st-body'); return e.scrollWidth <= e.clientWidth; }));
  await p.click('[data-st="reset"]'); assert.equal(await get('arrows'), false); assert.equal(await get('follow'), true);
  await p.keyboard.press('Escape'); assert.equal(await p.evaluate(() => window.shut), 1); assert.deepEqual(errs, []); console.log('settings ok'); await b.close(); process.exit(0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 600)); process.exit(1); });
