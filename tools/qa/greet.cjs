// node greet.cjs PORT PREFIX 'JSON [{kind,sex,times,cam}]'
const { chromium } = require('playwright'), fs = require('fs'), { execFileSync } = require('child_process');
(async () => {
  const [, , port, prefix, js] = process.argv, W = 640, H = 640, b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H } }), logs = []; p.on('console', (m) => { if (/error/i.test(m.type())) logs.push(m.text().slice(0, 900)); }); p.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message + (e.stack || '').slice(0, 300)));
  await p.goto(`http://localhost:${port}/zz-people.html?q=medium`, { waitUntil: 'commit' }); await p.waitForFunction(() => window.ready, null, { timeout: 90000 });
  for (const [i, o] of JSON.parse(js).entries()) { await p.evaluate((o) => window.greet(o), o); const files = []; for (const [k, t] of o.times.entries()) { console.log(JSON.stringify(await p.evaluate((t) => window.greetTo(t), t))); await p.evaluate(([c, W, H]) => window.shot(c, W, H), [o.cam ?? [0.9, 1.5, 2.6, 0, 1.12, 0, 36], W, H]); const f = `shots/tmp_${prefix}${i}_${k}.jpg`; await p.screenshot({ path: f, type: 'jpeg', quality: 88 }); files.push(f); }
    execFileSync(process.env.HOME + '/.cache/luigi/venv/bin/python', ['-c', `import sys\nfrom PIL import Image\nf=sys.argv[2:]\nc=5\nr=-(-len(f)//c)\ng=Image.new('RGB',(380*c,380*r))\nfor i,x in enumerate(f): g.paste(Image.open(x).resize((380,380)),(380*(i%c),380*(i//c)))\ng.save(sys.argv[1],quality=88)`, `shots/${prefix}${i}.jpg`, ...files]); for (const f of files) fs.unlinkSync(f); }
  if (logs.length) console.log([...new Set(logs)].slice(0, 5).join('\n')); await b.close();
})().catch((e) => { console.error(e.message.slice(0, 900)); process.exit(1); });
