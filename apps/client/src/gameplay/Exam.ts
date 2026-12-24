import type { Course } from './Academics';

/**
 * The computer-based exam as a small state machine: twelve questions against the clock, notes that cross
 * out wrong options, and a neighbour's screen to peek at while the invigilator is looking away.
 */
export interface Question { code: string; q: string; options: string[]; a: number; /** options your notes rule out */ out: number[] }

export const EXAM_SECS = 150, PER_COURSE = 3;
/** seconds of looking it takes to read the neighbour's answer */
export const PEEK_SECS = 1.3;
/** how often the neighbour is right */
export const NEIGHBOUR = 0.75;

const shuffle = <T>(a: T[], rnd: () => number) => { const o = [...a]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };

export function setPaper(courses: Course[], notes: Record<string, number[]>, rnd: () => number = Math.random): Question[] {
  return courses.flatMap((c) => shuffle(c.facts.map((_, i) => i), rnd).slice(0, PER_COURSE).map((i) => {
    const f = c.facts[i], options = shuffle([f.right, ...f.wrong], rnd), a = options.indexOf(f.right);
    // what you wrote down rules out two of the three wrong options
    const out = (notes[c.code] ?? []).includes(i) ? shuffle([0, 1, 2, 3].filter((k) => k !== a), rnd).slice(0, 2) : [];
    return { code: c.code, q: f.q, options, a, out };
  }));
}

export type Gaze = 'away' | 'turning' | 'looking';

export class Exam {
  i = 0;
  time = EXAM_SECS;
  answers: (number | null)[];
  gaze: Gaze = 'away';
  private gazeT = 4;
  warnings = 0;
  /** 0..1: how much of the neighbour's answer you have read */
  peek = 0;
  /** the option the neighbour picked, once read */
  seen: number | null = null;
  over = false;
  caught = false;
  private guesses: number[];
  /** a moment's grace after a warning, so one long look isn't two offences */
  private calm = 0;

  /** `watched`: this student is already on the invigilator's list, so the looks last longer. */
  constructor(readonly paper: Question[], private watched = false, private rnd: () => number = Math.random) {
    this.answers = paper.map(() => null);
    this.guesses = paper.map((q) => (rnd() < NEIGHBOUR ? q.a : (q.a + 1 + Math.floor(rnd() * 3)) % 4));
  }

  get question() { return this.paper[this.i]; }

  update(dt: number, peeking: boolean): 'warned' | 'caught' | 'timeup' | null {
    if (this.over) return null;
    this.time -= dt; this.calm = Math.max(0, this.calm - dt); this.gazeT -= dt;
    if (this.time <= 0) { this.time = 0; this.over = true; return 'timeup'; }
    if (this.gazeT <= 0) {
      const r = this.rnd();
      if (this.gaze === 'away') { this.gaze = 'turning'; this.gazeT = 0.8; }
      else if (this.gaze === 'turning') { this.gaze = 'looking'; this.gazeT = (this.watched ? 3 : 2) + r * 1.5; }
      else { this.gaze = 'away'; this.gazeT = (this.watched ? 2.5 : 3.5) + r * 3; }
    }
    if (!peeking) { if (this.seen === null) this.peek = Math.max(0, this.peek - dt * 0.5); return null; }
    if (this.gaze === 'looking' && this.calm <= 0) {
      this.warnings++; this.calm = 2.5; this.peek = 0;
      if (this.warnings >= 2) { this.over = this.caught = true; return 'caught'; }
      return 'warned';
    }
    if (this.seen === null && this.gaze !== 'looking') {
      this.peek = Math.min(1, this.peek + dt / PEEK_SECS);
      if (this.peek >= 1) this.seen = this.guesses[this.i];
    }
    return null;
  }

  /** Choose option k and go to the next question. */
  answer(k: number) {
    if (this.over || k < 0 || k > 3) return;
    this.answers[this.i] = k; this.i++; this.peek = 0; this.seen = null;
    if (this.i >= this.paper.length) { this.i = this.paper.length - 1; this.over = true; }
  }

  /** Share of each course's questions right. Malpractice cancels every paper. */
  score(): Record<string, number> {
    const right: Record<string, number> = {}, of: Record<string, number> = {};
    this.paper.forEach((q, i) => { of[q.code] = (of[q.code] ?? 0) + 1; if (!this.caught && this.answers[i] === q.a) right[q.code] = (right[q.code] ?? 0) + 1; });
    return Object.fromEntries(Object.keys(of).map((c) => [c, (right[c] ?? 0) / of[c]]));
  }
}
