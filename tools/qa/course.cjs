// node course.cjs PORT PREFIX 'JSON [{name,sex,x,keys:[[t,key,on]…],times:[…],foes,angry,cam:[dx,y,dz,looky],fov}]' : each scene becomes one strip
const { chromium } = require('playwright'), fs = require('fs'), { execFileSync } = require('child_process');
(async () => {
  const [, , port, prefix, js] = process.argv, W = 420, H = 420; const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H } }), logs = []; p.on('console', (m) => { if (/error/i.test(m.type())) logs.push(m.text().slice(0, 900)); }); p.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message + (e.stack || '').slice(0, 300)));
  await p.goto(`http://localhost:${port}/zz-people.html?q=low`, { waitUntil: 'commit' }); await p.waitForFunction(() => window.ready, null, { timeout: 90000 });
  for (const [i, o] of JSON.parse(fs.readFileSync(js)).entries()) {
    await p.evaluate((o) => window.start(o), o); const files = [], where = [];
    for (const [k, t] of o.times.entries()) { const s = await p.evaluate(([keys, t]) => window.run(keys, t), [o.keys, t]); where.push(`${t}: z${s.z} y${s.y} v${s.v}${s.busy ? ' ' + s.busy : ''}${s.state !== 'foot' ? ' ' + s.state : ''}`); const url = await p.evaluate(([c, f, W, H]) => window.look(c, f, W, H), [o.cam ?? [4.2, 1.5, 0, 0.95], o.fov ?? 36, W, H]); const f = `shots/tmp_${prefix}${i}_${k}.jpg`; fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); files.push(f); }
    console.log(i, o.name, where.join(' | ')); console.log('   ', JSON.stringify(await p.evaluate(() => window.eval('0') || 0) && 0), (await p.evaluate(() => window.courseLog?.() ?? '')));
    execFileSync(process.env.HOME + '/.cache/luigi/venv/bin/python', ['-c', `import sys\nfrom PIL import Image\nf=sys.argv[2:]\ng=Image.new('RGB',(210*len(f),210))\nfor i,x in enumerate(f): g.paste(Image.open(x).resize((210,210)),(210*i,0))\ng.save(sys.argv[1],quality=88)`, `shots/${prefix}${i}.jpg`, ...files]); for (const f of files) fs.unlinkSync(f);
  }
  if (logs.length) console.log([...new Set(logs)].slice(0, 6).join('\n')); await b.close();
})().catch((e) => { console.error(e.message.slice(0, 1500)); process.exit(1); });
