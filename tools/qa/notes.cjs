// The page for marking what is missing (docs/reference/campus-check.html): keeps, changes, moves, deletes and brings back a note. node notes.cjs
const { chromium } = require('playwright'), path = require('path'), assert = require('assert');
(async () => {
  setTimeout(() => { console.log('STOP'); process.exit(1); }, 50000);
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 760 } }), errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const old = [{ what: 'name', x: -490.8, z: -771.6, building: 'SENIOR STAFF QUARTERS', id: '1101224477', name: 'Computer Science Department', about: '' }, { what: 'missing', x: -34.4, z: 12.5, building: '', id: '', name: 'Hub', about: '' }, { what: 'looks', x: -380.7, z: 11.2, building: 'SCIENCE LABORATORIES', id: 'ob:6FR5JGRF+5JQP', name: 'Third', about: '' }];
  const url = 'file://' + path.resolve(__dirname, '../../docs/reference/campus-check.html'); await p.goto(url); await p.evaluate((o) => { localStorage.campusCheck = JSON.stringify(o); }, old); await p.reload();
  const notes = () => p.evaluate(() => JSON.parse(localStorage.campusCheck)), btn = (n) => p.getByRole('button', { name: n, exact: true }), spot = (x, z) => p.evaluate(([x, z]) => T([x, z]), [x, z]);
  assert.deepEqual(await notes(), old); const count = await p.evaluate(() => D.b.length);
  await btn('Edit note 1').click(); assert.equal(await p.inputValue('#n'), 'Computer Science Department'); await p.fill('#n', 'Computer Science'); await p.selectOption('#k', 'looks'); await btn('Save changes').click();
  let n = await notes(); assert.deepEqual(n[0], { ...old[0], name: 'Computer Science', what: 'looks' }); assert.equal(n.length, 3);
  await btn('Edit note 2').click(); await p.screenshot({ path: path.join(__dirname, 'shots/notes-edit.png') }); await btn('Cancel').click(); assert.deepEqual((await notes())[1], old[1]);
  let q = await spot(-34.4, 12.5); await p.mouse.click(...q); assert.equal(await p.inputValue('#n'), 'Hub'); // its number on the map opens it
  await p.click('#v'); q = await spot(79.1, 91.7); await p.mouse.click(...q); await btn('Save changes').click(); n = await notes(); assert.equal(n[1].id, '793629089'); assert(Math.abs(n[1].x - 79.1) < 1.5);
  await btn('Delete note 2').click(); assert.deepEqual((await notes()).map((o) => o.name), ['Computer Science', 'Third']); await btn('Undo').click(); assert.equal((await notes())[1].name, 'Hub');
  await btn('Edit note 3').click(); await p.click('#x'); assert.equal((await notes()).length, 2);
  await p.evaluate(() => { ox = 0; oz = 400; draw(); }); q = await spot(30, 420); await p.mouse.click(...q); assert(await p.isHidden('#x')); await p.fill('#n', 'New'); await btn('Keep this note').click(); assert.equal((await notes())[2].name, 'New');
  await p.reload(); assert.equal((await notes()).length, 3); assert.equal(await p.evaluate(() => D.b.length), count); assert.deepEqual(errs, []); console.log('notes ok,', count, 'buildings untouched'); await b.close(); process.exit(0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 600)); process.exit(1); });
