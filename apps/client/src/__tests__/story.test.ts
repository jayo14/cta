import { describe, expect, it } from 'vitest';
import { CAST, levelOf, story } from '../gameplay/Chapters';
import { people, waiting } from '../gameplay/People';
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

interface How {
  /** which option to take when no title below says otherwise (or the last one it can afford) */
  pick?: number;
  /** choice by menu title */
  choose?: Record<string, number>;
  /** quit and come back once in every state of every step */
  reload?: boolean;
  /** do every side job as soon as it is waiting */
  friends?: boolean;
}

/** Plays to the end. */
function play(lead: Lead, how: How = {}) {
  const { w, host } = world(lead); let s = new Story(host, story(lead)), px = 0, pz = 0, passed = 0;
  const seen: string[] = [], quit = new Set<string>(), sides: string[] = [], all = people(lead);
  let side: { s: Story; id: string } | null = null;
  const go = (ref: string, road = false) => { const p = place(ref); [px, pz] = road ? [p.road.x, p.road.z] : [p.spot.x, p.spot.z]; };
  /** one move by the robot, on whichever story has the screen */
  const move = (t: Story) => {
    const st = t.step!;
    if (t.ringing) t.answer();
    else if (w.menu) {
      const before = w.menu, items = before.items, want = st.do === 'choose' ? how.choose?.[st.title] : undefined;
      items[Math.min(want ?? how.pick ?? 0, items.length - 1)].fn();
      for (let k = items.length - 1; k >= 0 && w.menu === before; k--) items[k].fn();
    } else if (t.phase !== 'lines') switch (st.do) {
      case 'go': go(st.at); break;
      case 'talk': go(st.at); t.update(0, px, pz); t.interact(); break;
      case 'use': w.room = st.at === 'room'; go(st.at); t.update(0, px, pz); if (t.interact()) w.room = false; break;
      case 'eat': w.money -= 500; t.ate(); break;
      case 'enter': w.room = true; break;
      case 'until': case 'hours': w.room = false; w.hour += 0.5; if (w.hour >= 24) { w.hour -= 24; w.day++; } break;
      case 'lectures': { const n = w.school.next(w.day, w.hour); w.day = n.day; w.hour = n.slot.hour + 1; w.school.attend(n.slot, n.day, w.school.lesson(n.slot.code), true); break; }
      case 'drive': w.riding = { kind: 'keke', speed: 0 }; break;
      case 'drop': go(t.phase === 'ride' ? st.to : st.from, true); break;
      case 'hand': go(st.at); break;
      case 'tail': w.tail.done = true; break;
      case 'exam': go('exam'); t.update(0, px, pz); if (t.interact()) t.examDone(++passed > 1, passed === 1); else { w.hour += 0.5; if (w.hour >= 24) { w.hour -= 24; w.day++; } } break;
    }
    t.update(0.25, px, pz);
  };
  for (let i = 0; i < 90000 && !s.finished; i++) {
    if (side) {
      move(side.s);
      if (side.s.finished && !side.s.talking) { sides.push(side.id); s.raise(`ally-${side.id}`); side = null; s.resume(); }
      continue;
    }
    const m = s.mission!;
    if (seen.at(-1) !== m.id) seen.push(m.id);
    const spot = `${m.id}/${s.si}/${s.phase}`;
    if (how.reload && !quit.has(spot)) {
      quit.add(spot);
      const at = JSON.parse(JSON.stringify(s)) as StorySave; w.menu = null; w.board = null; s = new Story(host, story(lead), { done: s.done, at });
      if (s.finished) break;
    }
    if (how.friends && s.free) {
      const st = s.step, p = waiting(all, s.flags, st && 'who' in st ? st.who : null)[0];
      if (p) { side = { s: new Story(host, [p.mission]), id: p.id }; continue; }
    }
    move(s);
  }
  return { w, s, seen, sides };
}

const ORDER = (lead: Lead) => ['clearance', 'first-gate', 'first-bag', 'the-note', lead === 'male' ? 'almost-even' : 'come-alone', 'man-by-the-library',
  'seven-hundred-seats', 'you-owe-me', 'old-forms', 'one-name', 'three-corners', 'the-drawer', 'the-stitch', 'convocation'];
const LEADS = ['male', 'female'] as const;

describe('the story', () => {
  for (const lead of LEADS) for (const pick of [0, 1, 2]) it(`can be played start to finish by the ${lead} lead, always taking option ${pick + 1}`, () => {
    const { w, s, seen } = play(lead, { pick });
    expect(s.finished).toBe(true);
    expect(seen).toEqual(ORDER(lead));
    expect(w.flags).toContain('housed'); expect(w.flags).toContain('student');
    expect(w.exams).toBe(2); // the first one failed: the resit is always there
    expect(w.objective).toBeNull(); expect(w.way).toBeNull(); expect(w.money).toBeGreaterThan(0);
  });

  it('reaches each of the three endings, and the last one only with friends who trust you', () => {
    for (const lead of LEADS) {
      const end = (how: How) => [...play(lead, how).s.flags].filter((f) => f.startsWith('end-'));
      expect(end({ choose: { 'What Do You Do?': 0 } })).toEqual(['end-deal']);
      expect(end({ choose: { 'What Do You Do?': 1 } })).toEqual(['end-revenge']);
      const good = { 'What Do You Do?': 2, 'The Money': 0, Backstage: 0, 'Mr. Lucas': 0, 'One Name': 0 };
      expect(end({ friends: true, choose: good })).toEqual(['end-together']);
      expect(end({ choose: good })).not.toContain('end-together'); // nobody did Muna's job
      expect(end({ friends: true, choose: { ...good, 'Mr. Lucas': 1 } })).not.toContain('end-together');
    }
  });

  it('lets all eight people be helped, and each gets a part', () => {
    for (const lead of LEADS) {
      const { sides, w } = play(lead, { friends: true });
      expect(sides.sort()).toEqual(people(lead).map((p) => p.id).sort());
      for (const who of ['Chidi', 'Halima', 'Tega', 'Captain', 'Aisha']) expect(w.log.filter((l) => l.startsWith(`${who}:`)).length, who).toBeGreaterThan(1);
    }
  });

  it('can be left and resumed at any moment without paying or earning twice', () => {
    for (const lead of LEADS) for (const pick of [0, 1]) {
      const a = play(lead, { pick }), b = play(lead, { pick, reload: true });
      expect(b.s.finished).toBe(true); expect(b.w.money).toBe(a.w.money); expect([...b.s.flags].sort()).toEqual([...a.s.flags].sort());
    }
  });

  it('remembers what you did after it is over', () => {
    const { s } = play('male', { pick: 0 }), { host } = world('male');
    const again = new Story(host, story('male'), { done: s.done, at: s.toJSON() });
    expect(again.finished).toBe(true); expect(again.flags.has('end-deal')).toBe(true);
  });

  it('never asks for money without a free way', () => {
    for (const lead of LEADS) for (const m of [...story(lead), ...people(lead).map((p) => p.mission)]) for (const s of m.steps)
      if (s.do === 'choose') expect(s.options.some((o) => !o.cost && !o.needs)).toBe(true);
  });

  it('starts a save from the old story afresh', () => {
    const { host } = world('male');
    const s = new Story(host, story('male'), { done: ['campus-life', 'squatter'], at: { mission: 'eight-sharp', step: 2, flags: ['housed', 'student'], tips: 0 } });
    expect(s.mission!.id).toBe('clearance'); expect(s.si).toBeLessThan(3); expect(s.flags.size).toBe(0);
  });

  it('calls back after a missed call, and lateness costs only the tip', () => {
    const { w, host } = world('male'), steps = story('male')[4].steps, ci = steps.findIndex((x) => x.do === 'call'), si = steps.findIndex((x) => x.do === 'drop');
    const s = new Story(host, story('male'), { done: [], at: { mission: 'almost-even', step: ci, flags: [], tips: 0 } });
    for (let t = 0; t < 10; t += 0.25) s.update(0.25, 0, 0);
    expect(s.ringing).toBe(true); s.decline(); expect(s.ringing).toBe(false);
    for (let t = 0; t < 46; t += 0.25) s.update(0.25, 0, 0);
    expect(s.ringing).toBe(true);
    const d = new Story(host, story('male'), { done: [], at: { mission: 'almost-even', step: si, flags: [], tips: 0 } }), a = place('gate').road, b = place('LECTURE THEATRE').road;
    w.riding = { kind: 'keke', speed: 0 };
    d.update(0.25, a.x, a.z); expect(w.board).toBe('Dr. Cole');
    for (let t = 0; t < 400; t += 0.25) d.update(0.25, 0, 0);
    expect(w.objective).toContain('LATE');
    d.update(0.25, b.x, b.z); expect(w.board).toBeNull(); expect(d.tips).toBe(0);
  });

  it('lets you be spotted twice, then moves on', () => {
    const at = story('female').findIndex((m) => m.id === 'you-owe-me'), steps = story('female')[at].steps, si = steps.findIndex((x) => x.do === 'tail');
    const { w, host } = world('female'), s = new Story(host, story('female'), { done: [], at: { mission: 'you-owe-me', step: si, flags: [], tips: 0 } });
    w.tail = { dist: 8, seen: true, running: false, done: false };
    for (let t = 0; t < 60 && s.si === si; t += 0.25) s.update(0.25, 0, 0);
    expect(s.step!.do).toBe('use');
    expect(w.log.filter((l) => /borrow money/.test(l))).toHaveLength(2);
  });

  it('lets go of whoever was followed, however the tail ends', () => {
    const at = story('male').find((m) => m.id === 'you-owe-me')!, si = at.steps.findIndex((x) => x.do === 'tail');
    const { w, host } = world('male'), walks: string[] = [];
    const s = new Story({ ...host, walk: (who, from) => { walks.push(from ? who : `stop ${who}`); } }, story('male'), { done: [], at: { mission: 'you-owe-me', step: si, flags: [], tips: 0 } });
    w.tail.done = true; s.update(0.25, 0, 0);
    expect(walks).toEqual(['Jide', 'stop Jide']);
  });

  it('leaves a chapter title up before the mission starts', () => {
    const { w, host } = world('female'), s = new Story(host, story('female'), { done: [], at: { mission: 'come-alone', step: 0, flags: [], tips: 0 } });
    const cards = () => w.log.filter((l) => l.startsWith('card:')).length;
    for (let t = 0; t < 4; t += 0.25) s.update(0.25, 0, 0);
    expect(cards()).toBe(1);
    for (let t = 0; t < 1; t += 0.25) s.update(0.25, 0, 0);
    expect(w.log).toContain('card:NEW MISSION:SAY IT HERE'); expect(s.flags.has('saw-ch2')).toBe(true);
  });

  it('counts the level up as the chapters pass', () => {
    const ids = ORDER('male');
    expect([0, 4, 7, 11].map((n) => levelOf(ids.slice(0, n)))).toEqual([100, 200, 300, 400]);
  });

  it('only sends people to classes that exist', () => { for (const g of LEADS) expect(TIMETABLE[g].length).toBe(10); });
});
