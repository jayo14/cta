import { describe, expect, it } from 'vitest';
import { act1, CAST } from '../gameplay/Act1';
import { Academics, TIMETABLE, type Lead } from '../gameplay/Academics';
import { Story, type MenuItem, type Place, type StoryHost, type StorySave } from '../gameplay/Story';

const AT: Record<string, [number, number]> = { library: [-204, -136], cafeteria: [286, 382], room: [274, 728], gate: [-700, 300], keke: [-705, 310], exam: [-473, -207] };
const place = (ref: string): Place => {
  const [x, z] = AT[ref] ?? [ref.length * 17 - 400, ref.charCodeAt(0) * 9 - 600];
  return { x, z, name: ref.toUpperCase(), r: 20, spot: { x: x + 15, z, yaw: 0 }, road: { x: x + 22, z } };
};

/** A host that remembers everything and lets a robot play. */
function world(lead: Lead, money = 2500) {
  const w = {
    money, day: 0, hour: 17.3, room: false, menu: null as { items: MenuItem[] } | null, log: [] as string[], cast: new Set<string>(), way: null as { x: number; z: number } | null,
    riding: null as { kind: string; speed: number } | null, board: null as string | null, tail: { dist: 15, seen: false, running: false, done: false }, exams: 0, flags: [] as string[], school: new Academics(lead), objective: null as string | null,
  };
  const host: StoryHost = {
    subtitle: (who, t) => w.log.push(`${who}: ${t}`), objective: (o) => { w.objective = o; }, card: (k, t) => w.log.push(`card:${k}:${t}`), phone: () => {},
    waypoint: (p) => { w.way = p; }, pay: (n) => { w.money += n; expect(w.money).toBeGreaterThanOrEqual(0); }, money: () => w.money, notify: (t) => w.log.push(t), place,
    cast: (who, ref) => { expect(CAST[who], who).toBeDefined(); if (ref) w.cast.add(who); else w.cast.delete(who); }, board: (b) => { w.board = b; },
    menu: (m) => { w.menu = m; }, now: () => ({ day: w.day, hour: w.hour }), pass: (h) => { w.hour += h; if (w.hour >= 24) { w.hour -= 24; w.day++; } },
    ride: () => w.riding, inRoom: () => w.room,
    lecture: () => { const n = w.school.next(w.day, w.hour); return { text: n.slot.code, ref: n.slot.at }; }, attended: () => w.school.total,
    exam: () => { w.exams++; }, flag: (f) => { w.flags.push(f); if (f === 'student') w.school.since = w.day; }, walk: () => {}, tail: () => w.tail,
  };
  return { w, host };
}

/** Plays to the end, always taking option `pick` (or the last one it can afford). */
function play(lead: Lead, pick: number, reload = false) {
  const { w, host } = world(lead); let s = new Story(host, act1(lead)), px = 0, pz = 0, passed = 0; const seen: string[] = [], quit = new Set<string>();
  const go = (ref: string, road = false) => { const p = place(ref); [px, pz] = road ? [p.road.x, p.road.z] : [p.spot.x, p.spot.z]; };
  for (let i = 0; i < 60000 && !s.finished; i++) {
    const m = s.mission!, st = s.step!;
    if (seen.at(-1) !== m.id) seen.push(m.id);
    const spot = `${m.id}/${s.si}/${s.phase}`;
    if (reload && !quit.has(spot)) { // quit and come back once in every state of every step
      quit.add(spot);
      const at = JSON.parse(JSON.stringify(s)) as StorySave; w.menu = null; w.board = null; s = new Story(host, act1(lead), { done: s.done, at });
    }
    if (s.ringing) s.answer();
    else if (w.menu) { const items = w.menu.items, before = w.menu; items[Math.min(pick, items.length - 1)].fn(); if (w.menu === before) items.at(-1)!.fn(); if (w.menu === before) items[1].fn(); }
    else if (s.phase !== 'lines') switch (st.do) {
      case 'go': go(st.at); break;
      case 'talk': go(st.at); s.interact(); break;
      case 'use': w.room = st.at === 'room'; go(st.at); if (s.interact()) w.room = false; break;
      case 'eat': w.money -= 500; s.ate(); break;
      case 'enter': w.room = true; break;
      case 'until': case 'hours': w.room = false; w.hour += 0.5; if (w.hour >= 24) { w.hour -= 24; w.day++; } break;
      case 'lectures': { const n = w.school.next(w.day, w.hour); w.day = n.day; w.hour = n.slot.hour + 1; w.school.attend(n.slot, n.day, w.school.lesson(n.slot.code), true); break; }
      case 'drive': w.riding = { kind: 'keke', speed: 0 }; break;
      case 'drop': go(s.phase === 'ride' ? st.to : st.from, true); break;
      case 'hand': go(st.at); break;
      case 'tail': w.tail.done = true; break;
      case 'exam': go('exam'); if (s.interact()) s.examDone(++passed > 1, passed === 1); else { w.hour += 0.5; if (w.hour >= 24) { w.hour -= 24; w.day++; } } break;
    }
    s.update(0.25, px, pz);
  }
  return { w, s, seen };
}

describe('Act 1', () => {
  for (const lead of ['male', 'female'] as const) for (const pick of [0, 1, 2]) it(`can be played start to finish by the ${lead} lead, always taking option ${pick + 1}`, () => {
    const { w, s, seen } = play(lead, pick);
    expect(s.finished).toBe(true);
    expect(seen).toEqual(['campus-life', 'squatter', 'eight-sharp', lead === 'male' ? 'keke-napep' : 'print-and-bind', 'no-record', 'first-semester']);
    expect(w.flags).toContain('housed'); expect(w.flags).toContain('act1');
    expect(w.exams).toBe(2); // the first one failed: the resit is always there
    expect(w.objective).toBeNull(); expect(w.way).toBeNull(); expect(w.money).toBeGreaterThan(0);
  });

  it('can be left and resumed at any moment without paying or earning twice', () => {
    for (const lead of ['male', 'female'] as const) { const a = play(lead, 1), b = play(lead, 1, true); expect(b.s.finished).toBe(true); expect(b.w.money).toBe(a.w.money); }
  });

  it('never asks for money without a free way, and never ends a mission on a paid step', () => {
    for (const lead of ['male', 'female'] as const) for (const m of act1(lead)) {
      for (const s of m.steps) if (s.do === 'choose') expect(s.options.some((o) => !o.cost)).toBe(true);
      expect(['choose', 'hand', 'drop'].includes(m.steps.at(-1)!.do)).toBe(false);
    }
  });

  it('continues an old save after its one mission', () => {
    const { host } = world('male'); const s = new Story(host, act1('male'), { done: ['campus-life'] });
    expect(s.mission!.id).toBe('squatter'); expect(s.done).toEqual(['campus-life']);
  });

  it('calls back after a missed call, and lateness costs only the tip', () => {
    const { w, host } = world('male'), s = new Story(host, act1('male'));
    for (let t = 0; t < 15; t += 0.25) s.update(0.25, 0, 0);
    expect(s.ringing).toBe(true); s.decline(); expect(s.ringing).toBe(false);
    for (let t = 0; t < 46; t += 0.25) s.update(0.25, 0, 0);
    expect(s.ringing).toBe(true);
    const steps = act1('male')[3].steps, si = steps.findIndex((x) => x.do === 'drop');
    const d = new Story(host, act1('male'), { done: [], at: { mission: 'keke-napep', step: si, flags: [], tips: 0 } }), a = place('gate').road, b = place('library').road;
    w.riding = { kind: 'keke', speed: 0 };
    d.update(0.25, a.x, a.z); expect(w.board).toBe('Student with a chicken');
    for (let t = 0; t < 400; t += 0.25) d.update(0.25, 0, 0);
    expect(w.objective).toContain('LATE');
    d.update(0.25, b.x, b.z); expect(w.board).toBeNull(); expect(d.tips).toBe(0);
  });

  it('lets you be spotted twice, then tells you where he went', () => {
    const steps = act1('female')[4].steps, si = steps.findIndex((x) => x.do === 'tail');
    const { w, host } = world('female'), s = new Story(host, act1('female'), { done: [], at: { mission: 'no-record', step: si, flags: [], tips: 0 } });
    w.tail = { dist: 8, seen: true, running: false, done: false };
    for (let t = 0; t < 60 && s.si === si; t += 0.25) s.update(0.25, 0, 0);
    expect(s.step!.do).toBe('use');
    expect(w.log.filter((l) => /autograph/.test(l))).toHaveLength(2);
  });

  it('only sends people to classes that exist', () => { for (const g of ['male', 'female'] as const) expect(TIMETABLE[g].length).toBe(10); });
});
