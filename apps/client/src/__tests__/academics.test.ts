import { describe, expect, it } from 'vitest';
import { Academics, COURSES, TIMETABLE, grade, weekday } from '../gameplay/Academics';
import { Exam, EXAM_SECS, setPaper } from '../gameplay/Exam';

const rng = (seed = 1) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const ENG = 'COLLEGE OF ENGINEERING & TECHNOLOGY';

describe('timetable and attendance', () => {
  it('has a sound week for both leads: known courses, weekdays, no clashes, four options each', () => {
    for (const g of ['male', 'female'] as const) {
      const seen = new Set<string>();
      for (const s of TIMETABLE[g]) {
        expect(COURSES[g].some((c) => c.code === s.code)).toBe(true);
        expect(s.day).toBeGreaterThan(0); expect(s.day).toBeLessThan(6);
        expect(seen.has(s.day + '-' + s.hour)).toBe(false); seen.add(s.day + '-' + s.hour);
      }
      for (const c of COURSES[g]) for (const f of c.facts) expect(new Set([f.right, ...f.wrong]).size).toBe(4);
    }
    expect(weekday(8)).toBe(1);
  });

  it('opens, locks and closes the door around the hour', () => {
    const a = new Academics('male');
    expect(a.door(ENG, 1, 8)).toBeNull(); // not a student yet
    a.since = 1;
    expect(a.door(ENG, 1, 7)?.phase).toBe('soon');
    expect(a.door(ENG, 1, 3)).toBeNull();
    expect(a.door(ENG, 1, 7.8)?.phase).toBe('open');
    expect(a.door(ENG, 1, 8.4)?.phase).toBe('open');
    expect(a.door(ENG, 1, 8.6)?.phase).toBe('late');
    expect(a.door(ENG, 1, 9.1)).toBeNull();
    expect(a.door('LIBRARY COMPLEX', 1, 8)).toBeNull();
  });

  it('counts a class once, teaches new facts first and finds the next class over a weekend', () => {
    const a = new Academics('male'); a.since = 1;
    const d = a.door(ENG, 1, 8)!; const facts = a.lesson('GET 101');
    a.attend(d.slot, 1, facts, true);
    expect(a.door(ENG, 1, 8.2)).toBeNull();
    expect(a.lesson('GET 101').some((i) => facts.includes(i))).toBe(false);
    expect(a.ca('GET 101')).toBe(15);
    expect(a.next(1, 8.2).slot.code).toBe('MTH 101');
    expect(a.next(5, 20)).toMatchObject({ day: 8, slot: { day: 1, hour: 8 } });
    expect(a.held(2, 10)).toBe(3);
    const b = new Academics('male', JSON.parse(JSON.stringify(a)));
    expect(b.total).toBe(1); expect(b.door(ENG, 1, 8.2)).toBeNull(); expect(b.notes['GET 101']).toEqual(facts);
  });

  it('grades on the five-point scale', () => {
    expect([70, 60, 50, 45, 40, 39].map((m) => grade(m).points)).toEqual([5, 4, 3, 2, 1, 0]);
    const a = new Academics('female');
    const r = a.finish({ 'COS 101': 1, 'MTH 101': 1, 'PHY 101': 0, 'GST 111': 0 });
    expect(r.rows[0]).toMatchObject({ total: 70, grade: 'A' });
    expect(r.gpa).toBe(2.78); // (5×3 + 5×2) / 9
  });
});

describe('exam', () => {
  const notes = { 'GET 101': [0, 1, 2, 3, 4, 5] };
  it('asks three of each course and lets notes rule out two wrong answers, never the right one', () => {
    const p = setPaper(COURSES.male, notes, rng());
    expect(p).toHaveLength(12);
    for (const q of p) { expect(q.out).toHaveLength(q.code === 'GET 101' ? 2 : 0); expect(q.out).not.toContain(q.a); }
  });
  it('scores by course, and runs out of time', () => {
    const p = setPaper(COURSES.male, notes, rng()), e = new Exam(p, false, rng());
    for (const q of p) e.answer(q.code === 'PHY 101' ? (q.a + 1) % 4 : q.a);
    expect(e.over).toBe(true); expect(e.score()).toEqual({ 'GET 101': 1, 'MTH 101': 1, 'PHY 101': 0, 'GST 111': 1 });
    const late = new Exam(p, false, rng());
    let end: string | null = null; for (let t = 0; t < EXAM_SECS + 1 && !end; t += 0.1) end = late.update(0.1, false);
    expect(end).toBe('timeup');
  });
  it('lets you read the neighbour while the invigilator looks away; two bad looks cancel everything', () => {
    const p = setPaper(COURSES.male, {}, rng()), e = new Exam(p, false, rng());
    for (let t = 0; t < 1.5; t += 0.05) expect(e.update(0.05, true)).toBeNull();
    expect(e.seen).not.toBeNull();
    e.answer(e.paper[0].a);
    const got: string[] = []; for (let t = 0; t < 40 && !e.over; t += 0.05) { const r = e.update(0.05, true); if (r) got.push(r); }
    expect(got).toEqual(['warned', 'caught']);
    expect(Object.values(e.score()).every((v) => v === 0)).toBe(true);
  });
});
