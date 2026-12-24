/**
 * The school side of the game as pure rules: courses, the weekly timetable, attendance, notes and grades.
 * What a lecturer teaches is what the exam asks, so turning up and listening is worth something.
 *
 * Course codes and titles follow the national 100-level curriculum; the timetable, the lecturers and the
 * rooms are invented for the game.
 */
export type Lead = 'male' | 'female';

/** One thing taught in class, and the question it becomes. `wrong` are the other options on the screen. */
export interface Fact { teach: string; q: string; right: string; wrong: [string, string, string] }
export interface Course { code: string; title: string; units: number; lecturer: string; opener: string; facts: Fact[] }
/** day: 1 = Monday … 5 = Friday; `at` is a named building */
export interface Slot { day: number; hour: number; code: string; at: string }

export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const weekday = (day: number) => ((day % 7) + 7) % 7;

/** Doors open this long before the hour, and the lecturer locks them this long after it (hours). */
export const EARLY = 0.25, GRACE = 0.5, LENGTH = 1;
/** You can stand by the door and let the time pass if class starts within this many hours. */
export const WAIT = 4;
/** Facts covered in one lecture. */
export const PER_LECTURE = 3;
/** Lectures needed before the exam officer lets you write. */
export const NEEDED = 3;

const f = (teach: string, q: string, right: string, ...wrong: [string, string, string]): Fact => ({ teach, q, right, wrong });

const MTH: Course = {
  code: 'MTH 101', title: 'Elementary Mathematics I', units: 2, lecturer: 'Dr. Fashola', opener: 'If you came to sleep, sleep at the back. Algebra does not snore.',
  facts: [
    f('The roots of x² − 5x + 6 are 2 and 3. They add up to 5. Use your eyes.', 'The roots of x² − 5x + 6 = 0 are…', '2 and 3', '1 and 6', '−2 and −3', '5 and 6'),
    f('A set with n members has 2ⁿ subsets. The empty one is also a member of this class.', 'How many subsets does a set of 3 members have?', '8', '3', '6', '9'),
    f('sin²θ + cos²θ is 1. Always. Even during strike.', 'sin²θ + cos²θ = ?', '1', '0', '2', 'tan²θ'),
    f('In an arithmetic progression you add the same number each time: 4, 7, 10, 13.', 'What comes next: 4, 7, 10, 13…?', '16', '15', '17', '26'),
    f('log₁₀ of 1000 is 3, because ten times ten times ten is a thousand.', 'log₁₀ 1000 = ?', '3', '10', '100', '4'),
    f('i² is minus one. Do not ask me where to buy it.', 'If i is the imaginary unit, i² = ?', '−1', '1', 'i', '0'),
  ],
};
const PHY: Course = {
  code: 'PHY 101', title: 'General Physics I', units: 2, lecturer: 'Mr. Okon', opener: 'Physics is everywhere. Except in your last test scripts.',
  facts: [
    f('Force is mass times acceleration. That is why nobody argues with a danfo.', 'Force equals…', 'mass × acceleration', 'mass × velocity', 'mass ÷ time', 'work × time'),
    f('Velocity has a direction, speed does not. So velocity is a vector.', 'Which of these is a vector?', 'Velocity', 'Mass', 'Speed', 'Temperature'),
    f('Work is measured in joules. Power is the joules you do per second: watts.', 'The unit of power is the…', 'watt', 'joule', 'newton', 'pascal'),
    f('Every action has an equal and opposite reaction. That is Newton\'s third law, and your landlord\'s first.', 'Action and reaction being equal and opposite is Newton\'s…', 'third law', 'first law', 'second law', 'law of cooling'),
    f('Near the ground, things fall at about 9.8 metres per second, every second.', 'The acceleration due to gravity near the ground is about…', '9.8 m/s²', '98 m/s²', '0.98 m/s²', '8.9 km/s'),
    f('Momentum is mass times velocity, and in a collision the total does not change.', 'What stays the same in a collision with no outside force?', 'Total momentum', 'Each speed', 'Each direction', 'The paint'),
  ],
};
const GST: Course = {
  code: 'GST 111', title: 'Communication in English', units: 2, lecturer: 'Mrs. Balogun', opener: 'Phones away. "U" is not a word. "Pls" is not a word.',
  facts: [
    f('A noun names a person, a place or a thing. "Queue" is a noun. You will learn it well here.', 'Which word is a noun?', 'queue', 'quickly', 'very', 'because'),
    f('The plural of "criterion" is "criteria". Not "criterions". Not ever.', 'The plural of "criterion" is…', 'criteria', 'criterions', 'criterias', 'criterium'),
    f('A formal letter to someone you address as "Dear Sir" closes with "Yours faithfully".', 'A letter that opens "Dear Sir" closes with…', 'Yours faithfully', 'Yours sincerely', 'With love', 'Cheers'),
    f('A synonym means the same. An antonym means the opposite.', 'An antonym is a word that means…', 'the opposite', 'the same', 'nothing', 'two things'),
    f('Copy someone\'s words without saying so and it is plagiarism, even if you changed the font.', 'Using another person\'s words without credit is…', 'plagiarism', 'paraphrase', 'punctuation', 'proofreading'),
    f('"The committee is meeting": one committee, singular verb.', 'Choose the correct sentence.', 'The committee is meeting.', 'The committee are been meeting.', 'The committee were meets.', 'The committee am meeting.'),
  ],
};
const GET: Course = {
  code: 'GET 101', title: 'Engineer in Society', units: 3, lecturer: 'Engr. Bakare', opener: 'Late is late. An engineer who is late is a bridge that is not there.',
  facts: [
    f('Stress is force divided by area. Yes, there is another kind. You will meet it in 300 level.', 'Stress is…', 'force ÷ area', 'force × area', 'area ÷ force', 'force × time'),
    f('In Nigeria the body that registers engineers is COREN.', 'Which body registers engineers in Nigeria?', 'COREN', 'JAMB', 'NAFDAC', 'FRSC'),
    f('A factor of safety means we build it stronger than it needs to be. People will always overload it.', 'A factor of safety is there so that a structure is…', 'stronger than it needs to be', 'cheaper to build', 'faster to paint', 'lighter to carry'),
    f('A four-stroke engine goes: intake, compression, power, exhaust.', 'In a four-stroke engine, what follows compression?', 'Power', 'Intake', 'Exhaust', 'Cooling'),
    f('Before you repair any machine, switch it off first. I have nine fingers. Ask me why.', 'The first step before repairing a machine is to…', 'switch it off', 'open it', 'pour oil on it', 'call the owner'),
    f('A technologist applies it, a technician maintains it, an engineer signs for it.', 'Who signs for a design and carries the blame?', 'The engineer', 'The technician', 'The bricklayer', 'The client\'s cousin'),
  ],
};
const COS: Course = {
  code: 'COS 101', title: 'Introduction to Computing Sciences', units: 3, lecturer: 'Dr. Eze', opener: 'There are no computers in this lab. Imagine them. Good. Now log in.',
  facts: [
    f('Eight bits make one byte. Not seven. The eighth bit also paid fees.', 'How many bits are in one byte?', '8', '2', '10', '16'),
    f('RAM forgets everything when light goes. That is why we say volatile.', 'Memory that is lost when the power goes is called…', 'volatile', 'permanent', 'optical', 'virtual'),
    f('An algorithm is a finite list of steps. "Come back tomorrow" is not an algorithm: it never ends.', 'An algorithm must…', 'end after a finite number of steps', 'run for ever', 'be written in English', 'use the internet'),
    f('Binary 101 is five: one four, no two, one one.', 'Binary 101 in decimal is…', '5', '3', '101', '6'),
    f('The CPU carries out instructions. The monitor only shows you the shame.', 'Which part carries out instructions?', 'The CPU', 'The monitor', 'The keyboard', 'The printer'),
    f('Ada Lovelace wrote the first published program, for a machine that was never finished.', 'Who is credited with the first published computer program?', 'Ada Lovelace', 'Bill Gates', 'Alan Turing', 'Mark Zuckerberg'),
  ],
};

const ENG = 'COLLEGE OF ENGINEERING & TECHNOLOGY', SCI = 'COLLEGE OF BASIC SCIENCES', LT = 'LECTURE THEATRE';
/** Where everyone writes the exam. */
export const EXAM_HALL = LT;

export const COURSES: Record<Lead, Course[]> = { male: [GET, MTH, PHY, GST], female: [COS, MTH, PHY, GST] };
const own = (code: string, home: string): Slot[] => [
  { day: 1, hour: 8, code, at: home }, { day: 1, hour: 11, code: 'MTH 101', at: LT },
  { day: 2, hour: 9, code: 'PHY 101', at: SCI }, { day: 2, hour: 13, code: 'GST 111', at: LT },
  { day: 3, hour: 8, code: 'MTH 101', at: LT }, { day: 3, hour: 12, code, at: home },
  { day: 4, hour: 10, code: 'PHY 101', at: SCI }, { day: 4, hour: 14, code: 'GST 111', at: LT },
  { day: 5, hour: 9, code, at: home }, { day: 5, hour: 12, code: 'MTH 101', at: LT },
];
export const TIMETABLE: Record<Lead, Slot[]> = { male: own('GET 101', ENG), female: own('COS 101', SCI) };

/** What the door of a lecture building offers right now. */
export type Door =
  | { phase: 'open' | 'late'; slot: Slot; day: number }
  | { phase: 'soon'; slot: Slot; day: number; wait: number };

export interface Results { rows: { code: string; units: number; ca: number; exam: number; total: number; grade: string }[]; average: number; gpa: number }
export interface AcademicsSave { since: number | null; attended: Record<string, number>; bonus: Record<string, number>; notes: Record<string, number[]>; proxy: number; last: string; results?: Results }

/** The five-point scale: letter and points for a mark out of 100. */
export function grade(mark: number): { letter: string; points: number } {
  const [letter, points] = mark >= 70 ? ['A', 5] : mark >= 60 ? ['B', 4] : mark >= 50 ? ['C', 3] : mark >= 45 ? ['D', 2] : mark >= 40 ? ['E', 1] : ['F', 0];
  return { letter: letter as string, points: points as number };
}

export class Academics {
  readonly courses: Course[];
  readonly slots: Slot[];
  /** the day lectures began for this student; null until the story sends them to class */
  since: number | null = null;
  attended: Record<string, number> = {};
  /** marks for answering in class */
  bonus: Record<string, number> = {};
  /** facts written down, by course: indexes into its facts */
  notes: Record<string, number[]> = {};
  /** times someone else signed the register for them */
  proxy = 0;
  private last = '';
  results?: Results;

  constructor(lead: Lead, saved?: AcademicsSave) {
    this.courses = COURSES[lead]; this.slots = TIMETABLE[lead];
    if (saved) {
      this.since = saved.since ?? null; this.attended = { ...saved.attended }; this.bonus = { ...saved.bonus };
      this.notes = Object.fromEntries(Object.entries(saved.notes ?? {}).map(([k, v]) => [k, [...v]]));
      this.proxy = saved.proxy ?? 0; this.last = saved.last ?? ''; this.results = saved.results;
    }
  }
  toJSON(): AcademicsSave { return { since: this.since, attended: this.attended, bonus: this.bonus, notes: this.notes, proxy: this.proxy, last: this.last, results: this.results }; }

  course(code: string) { return this.courses.find((c) => c.code === code)!; }
  get total() { return Object.values(this.attended).reduce((a, b) => a + b, 0); }
  private key(day: number, s: Slot) { return `${day}@${s.hour}`; }

  /** Lectures of a course (or all) that have ended since this student started. */
  held(day: number, hour: number, code?: string) {
    if (this.since === null) return 0;
    let n = 0;
    for (let d = this.since; d <= day; d++) for (const s of this.slots)
      if (s.day === weekday(d) && (!code || s.code === code) && (d < day || hour >= s.hour + GRACE)) n++;
    return Math.max(n, code ? this.attended[code] ?? 0 : this.total); // signed in before the doors closed
  }

  /** The next lecture still possible to attend: which one, and on what day. */
  next(day: number, hour: number): { slot: Slot; day: number } {
    for (let d = day; ; d++) {
      const s = this.slots.filter((x) => x.day === weekday(d)).sort((a, b) => a.hour - b.hour)
        .find((x) => (d > day || hour < x.hour + GRACE) && this.last !== this.key(d, x));
      if (s) return { slot: s, day: d };
    }
  }

  /** Standing at `building`: is there a class to walk into, one to wait for, or a door just locked? */
  door(building: string, day: number, hour: number): Door | null {
    if (this.since === null || day < this.since) return null;
    const today = this.slots.filter((s) => s.day === weekday(day) && s.at === building && this.last !== this.key(day, s)).sort((a, b) => a.hour - b.hour);
    const now = today.find((s) => hour >= s.hour - EARLY && hour < s.hour + LENGTH);
    if (now) return { phase: hour < now.hour + GRACE ? 'open' : 'late', slot: now, day };
    const soon = today.find((s) => s.hour > hour && s.hour - hour <= WAIT);
    return soon ? { phase: 'soon', slot: soon, day, wait: soon.hour - EARLY - hour } : null;
  }

  /** The facts a class will cover: the ones not yet in the notes first, then revision. */
  lesson(code: string): number[] {
    const have = new Set(this.notes[code] ?? []), all = this.course(code).facts.map((_, i) => i);
    return [...all.filter((i) => !have.has(i)), ...all.filter((i) => have.has(i))].slice(0, PER_LECTURE);
  }

  /** Sat through a class: attendance, notes, and a mark if they answered the question. */
  attend(slot: Slot, day: number, facts: number[], answered: boolean) {
    this.last = this.key(day, slot);
    this.attended[slot.code] = (this.attended[slot.code] ?? 0) + 1;
    this.write(slot.code, facts);
    if (answered) this.bonus[slot.code] = (this.bonus[slot.code] ?? 0) + 1;
  }
  /** Someone else signed the register: present, but nothing learned. */
  signIn(slot: Slot, day: number) {
    this.last = this.key(day, slot); this.attended[slot.code] = (this.attended[slot.code] ?? 0) + 1; this.proxy++;
  }
  write(code: string, facts: number[]) { this.notes[code] = [...new Set([...(this.notes[code] ?? []), ...facts])].sort((a, b) => a - b); }

  /** Continuous assessment out of 30: ten for each class attended, five for each question answered in class. */
  ca(code: string) { return Math.min(30, (this.attended[code] ?? 0) * 10 + (this.bonus[code] ?? 0) * 5); }

  /** Turn exam scores (share right, 0..1, by course) into results: 30 marks of CA and 70 of exam. */
  finish(right: Record<string, number>): Results {
    const rows = this.courses.map((c) => {
      const ca = this.ca(c.code), exam = Math.round((right[c.code] ?? 0) * 70), total = ca + exam;
      return { code: c.code, units: c.units, ca, exam, total, grade: grade(total).letter };
    });
    const units = rows.reduce((a, r) => a + r.units, 0);
    this.results = {
      rows, average: Math.round(rows.reduce((a, r) => a + r.total, 0) / rows.length),
      gpa: Math.round((rows.reduce((a, r) => a + grade(r.total).points * r.units, 0) / units) * 100) / 100,
    };
    return this.results;
  }
}

/** "8:00" for 8, "13:30" for 13.5 */
export const clockText = (h: number) => `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
