import { describe, expect, it } from 'vitest';
import people from '../../public/assets/people/people.json';
import { cast, type Role } from '../people/Looks';
import { LOOKS } from '../people/Cast';
import type { Item, Sex } from '../people/Library';
import type { Spec } from '../people/Spec';
import { records } from '../people/Assemble';

const items = people.items as unknown as Record<string, Item>, ROLES: Role[] = ['student', 'lecturer', 'staff', 'driver', 'rider', 'trader', 'guard', 'cleaner', 'elder', 'press'];
const files = Object.keys(import.meta.glob('../../public/assets/people/*')).map((p) => p.split('/').pop()!);
const at = (s: Spec, id: string) => items[`${s.sex[0]}_${id}`];

/** What is wrong with how somebody is dressed. */
function faults(s: Spec) {
  const out: string[] = [], it = s.wear.map((w) => at(s, w.id)), n = (slot: string) => it.filter((i) => i?.slot === slot).length;
  s.wear.forEach((w, i) => { if (!it[i]) out.push(`no ${w.id} for ${s.sex}`); for (const p of [w.print, w.chest, w.back]) if (p && !people.prints.names.includes(p)) out.push(`no print ${p}`); });
  if (!at(s, s.hair.id)) out.push(`no hair ${s.hair.id}`); const whole = it.some((i) => i?.slot === 'dress' || i?.whole);
  if (!whole && !n('top')) out.push('no top'); if (!whole && !n('bottom')) out.push('nothing below the waist'); if (n('top') > 1 || n('bottom') > 1 || n('dress') > 1 || n('shoes') !== 1 || n('hat') > 1 || n('eyes') > 1 || n('jacket') > 1) out.push('two of a kind, or no shoes');
  if (s.build.some((b) => b < 0 || b > 1) || s.face[0] >= people.body[s.sex].faces || s.face[1] >= people.body[s.sex].faces) out.push('body or face out of range');
  return out;
}

describe('people', () => {
  it('everybody the game can make up is fully dressed in things that exist', () => {
    const bad = new Map<string, number>(); for (const role of ROLES) for (const sex of ['male', 'female'] as Sex[]) for (let i = 0; i < 700; i++) { const s = cast(role, sex, i * 7 + 1, { day: i % 7, strict: i % 2 === 0, rain: i % 5 ? 0 : 1 }); for (const f of faults(s)) bad.set(`${role} ${sex}: ${f}`, (bad.get(`${role} ${sex}: ${f}`) ?? 0) + 1); }
    expect([...bad]).toEqual([]);
  });
  it('the story\'s people too, and always the same way', () => { for (const [n, s] of Object.entries(LOOKS)) expect([n, faults(s)]).toEqual([n, []]); expect(cast('student', 'female', 77)).toEqual(cast('student', 'female', 77)); });
  it('a crowd is not a uniform', () => {
    const crowd = Array.from({ length: 60 }, (_, i) => cast('student', i % 2 ? 'male' : 'female', 900 + i, { day: 2, strict: true })), key = (s: Spec) => s.wear.filter((w) => ['top', 'bottom', 'dress'].includes(at(s, w.id)?.slot)).map((w) => `${w.id}${w.a}${w.print ?? ''}`).join();
    expect(new Set(crowd.map(key)).size).toBeGreaterThan(54); expect(new Set(crowd.map((s) => s.face.slice(0, 2).join())).size).toBeGreaterThan(40); expect(new Set(crowd.filter((s) => s.sex === 'female').map((s) => s.hair.id)).size).toBeGreaterThan(10);
  });
  it('grown-ups do not pass for students', () => {
    const jeans = (r: Role) => Array.from({ length: 200 }, (_, i) => cast(r, i % 2 ? 'male' : 'female', i, { day: 2 })).filter((s) => s.wear.some((w) => /baggy|jorts|baby|sneaker/.test(w.id))).length; for (const r of ['lecturer', 'staff', 'elder', 'guard'] as Role[]) expect([r, jeans(r)]).toEqual([r, 0]);
  });
  it('every file is there, and everybody\'s things fit into the colour table', () => {
    for (const [n, i] of Object.entries(items)) { if (!i.empty) expect(files).toContain(`${n}.bin`); if (!i.slots) expect(files).toContain(`${n}.webp`); }
    for (let i = 0; i < 400; i++) { const s = cast(ROLES[i % 10], i % 3 ? 'female' : 'male', i, { day: i % 7 }), list = s.wear.map((wear) => ({ wear, item: at(s, wear.id), box: null as any })); expect(records(list).length).toBe(list.length); }
  });
});
