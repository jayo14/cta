import { dayOf } from '../core/Calendar';
import { title } from '../core/names';

/**
 * The story runner: missions are lists of steps (see Chapters.ts and People.ts), played one at a time. It never touches the
 * renderer; it asks a narrow host for places, people, menus and the phone, so a whole act can be played
 * through in a test. Every step can be saved at its start and none can be failed for good.
 */
export type Line = [speaker: string | null, text: string, /** 0 or none: as long as it takes to read */ ms?: number, /** the shot it is said in, while a set is open */ cue?: string];
export interface Spot { x: number; z: number; yaw: number }
export interface Place {
  x: number; z: number; name: string;
  /** how close to the middle counts as being there */
  r: number;
  /** where a person stands in front of it, and the nearest kerb */
  spot: Spot; road: { x: number; z: number };
}
export interface MenuItem { label: string; desc?: string; right?: string; fn: () => void }

export interface StoryHost {
  subtitle(speaker: string | null, text: string, ms?: number): void;
  objective(html: string | null): void;
  card(kicker: string, title: string, sub?: string): void;
  phone(call: { caller: string; initials: string; status: string; ringing: boolean } | null): void;
  /** where the mission wants you, and what is there; null: nowhere */
  waypoint(w: { x: number; z: number } | null, name?: string): void;
  /** money in (or out, if negative) */
  pay(naira: number): void;
  money(): number;
  notify(html: string): void;
  /** a named building or role, 'gate', or 'room' (the lead's own hostel) */
  place(ref: string): Place | null;
  /** put a story character at a place (`kerb`: by the road); null takes them away */
  cast(who: string, ref: string | null, kerb?: boolean): void;
  /** passenger in or out of what the player is driving */
  board(who: string | null): void;
  menu(m: { title: string; sub: string; items: MenuItem[] } | null): void;
  /** days since the game began, and the hour 0..24 */
  now(): { day: number; hour: number };
  /** black out while `hours` go by */
  pass(hours: number): void;
  /** black out and go on at this hour of a later day, at the lead's own door; false if it cannot be done just now */
  date(day: number, hour: number): boolean;
  ride(): { kind: string; speed: number } | null;
  inRoom(): boolean;
  /** the next class: words for the objective, and where */
  lecture(): { text: string; ref: string } | null;
  attended(): number;
  exam(): void;
  flag(f: string): void;
  /** start a character walking from one place to another (null: stop), then how the tail is going */
  walk(who: string, from: string, to: string): void;
  /** go into a built scene (or out of it, with null, to stand at `at` on a later day); `staged` says which one is open */
  set(scene: string | null, at?: string, when?: { day: number; hour: number }): void;
  staged(): string | null;
  /** cut to a shot of the open scene */
  cue(id: string): void;
  tail(): { dist: number; /** he is facing you with nothing in between */ seen: boolean; running: boolean; done: boolean } | null;
}

/** `needs`: flags that must all be raised first; `locked` says what is missing. */
export interface Option { label: string; desc: string; cost?: number; set?: string; hours?: number; lines?: Line[]; needs?: string[]; locked?: string }
export type Step = { /** a flag, or several that must all be up */ if?: string | string[]; unless?: string; /** flag raised when the step is done */ set?: string; /** who else is standing there to be seen: [who, place] */ with?: [string, string][]; /** cut to this shot when the step starts */ cue?: string } & (
  | { do: 'call'; who: string; initials: string; after?: number; lines: Line[] }
  | { do: 'title' }
  /** a title over the game: a new chapter, or a year gone by */
  | { do: 'card'; kicker: string; title: string; sub?: string }
  /** the story goes on at a later date, YYYY-MM-DD; one already gone by is let be */
  | { do: 'date'; on: string; hour: number }
  | { do: 'say'; lines: Line[]; after?: number }
  | { do: 'go'; at: string; text: string }
  | { do: 'talk'; who: string; at: string; text: string; lines: Line[] }
  | { do: 'use'; at: string; text: string; prompt: string; lines: Line[]; hours?: number }
  | { do: 'choose'; title: string; sub: string; options: Option[] }
  | { do: 'eat'; text: string }
  | { do: 'enter'; text: string }
  /** wait for this hour to come round (morning, unless said otherwise) */
  | { do: 'until'; hour: number; text: string }
  /** wait for office hours, if it isn't already */
  | { do: 'hours'; from: number; to: number; text: string }
  | { do: 'lectures'; count: number }
  | { do: 'drive'; ride: string; text: string; at: string }
  /** pick someone up at one kerb and drop them at another; quick enough earns the tip */
  | { do: 'drop'; who: string; name: string; from: string; to: string; tip: number; chat: Line[]; good: Line; late: Line }
  /** carry something to someone; quick enough earns the tip */
  | { do: 'hand'; who: string; name: string; at: string; item: string; tip: number; good: Line[]; late: Line[] }
  | { do: 'tail'; who: string; from: string; to: string; text: string; caught: Line[]; giveUp: Line[] }
  | { do: 'exam'; fail: Line[]; caught: Line[] }
  /** the steps from here to the next `set` play inside a built scene; null leaves it and stands the lead at `at` */
  | { do: 'set'; scene: string | null; at?: string; on?: string; hour?: number }
);
export interface Mission {
  id: string; title: string; brief: string; pay: number; outcome: string; steps: Step[]; end?: Line[];
  /** a long line of people stands at this place while the mission runs (from the moment the flag `after` is up) */
  queue?: { at: string; after?: string };
}
export interface StorySave { mission: string; step: number; flags: string[]; tips: number; due?: number }

/** How near you must be to talk, use or hand over (m). */
export const REACH = 2.8;
/** Metres a second a drop or a delivery allows for, and the slack on top (s). */
export const DROP_PACE = 6, HAND_PACE = 3, SLACK = 35;
/** How long a chapter's title stays before anything else happens, and how long the end of a mission is left to sink in before the date moves on (s). */
export const CARD_SECS = 4.5, DATE_WAIT = 6;
const say = (t: string) => Math.min(6500, Math.max(2300, 900 + t.replace(/<[^>]+>/g, '').length * 52));
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export class Story {
  mi: number;
  si = 0;
  flags = new Set<string>();
  tips = 0;
  /** what is under way inside the current step */
  phase: 'idle' | 'ringing' | 'lines' | 'ride' = 'idle';
  /** suspicion of someone being followed, 0..1 */
  suspicion = 0;
  private t = 0;
  private rings = 0;
  private lines: Line[] = [];
  private then: (() => void) | null = null;
  private due: number | undefined;
  private clock = 0;
  private shown = '';
  private tries = 0;
  private lost = 0;
  private near = false;
  /** the step is paid for or delivered and only its last lines are left: a save must not repeat it */
  private settled = false;

  constructor(private host: StoryHost, readonly missions: Mission[], saved?: { done: string[]; at?: StorySave }) {
    const at = saved?.at, i = at ? missions.findIndex((m) => m.id === at.mission) : -1;
    if (at && i >= 0) { this.mi = i; this.si = Math.min(Math.max(0, at.step | 0), missions[i].steps.length); this.tips = at.tips || 0; this.due = at.due; }
    else { const k = missions.findIndex((m) => !saved?.done.includes(m.id)); this.mi = k < 0 ? missions.length : k; }
    // an empty mission is a finished story; a mission nobody knows is a save from an older story, whose flags mean nothing here
    if (at && (i >= 0 || at.mission === '')) for (const f of at.flags) this.flags.add(f);
    this.rewind();
    this.enter();
  }

  /** A save cannot begin in the middle of a built scene: go back to its door, and forget what was chosen inside. */
  private rewind() {
    const steps = this.mission?.steps; if (!steps) return; let door = -1;
    for (let i = 0; i < this.si; i++) { const s = steps[i]; if (s.do === 'set') door = s.scene ? i : -1; }
    if (door < 0) return;
    for (const s of steps.slice(door)) if (s.do === 'choose') for (const o of s.options) if (o.set) this.flags.delete(o.set);
    this.si = door;
  }

  get mission(): Mission | undefined { return this.missions[this.mi]; }
  get step(): Step | undefined { return this.mission?.steps[this.si]; }
  /** where people are queueing now */
  get queue(): string | null { const q = this.mission?.queue; return q && (!q.after || this.flags.has(q.after)) ? q.at : null; }
  get done() { return this.missions.slice(0, this.mi).map((m) => m.id); }
  get finished() { return this.mi >= this.missions.length; }
  get ringing() { return this.phase === 'ringing'; }
  /** someone is speaking, or a scene is playing out */
  get talking() { return this.phase === 'lines'; }
  /** a mission is under way (the waypoint belongs to it) */
  get active() { const s = this.step; return !!s && s.do !== 'date' && !(s.do === 'call' && this.phase !== 'lines') && !(s.do === 'say' && this.mission!.steps.slice(0, this.si).every((x) => x.do === 'date')); }

  toJSON(): StorySave {
    // the flags are kept when the last mission is over: they are what the player did
    return { mission: this.mission?.id ?? '', step: this.mission ? this.si + (this.settled ? 1 : 0) : 0, flags: [...this.flags], tips: this.tips, due: this.due };
  }
  raise(f?: string) { if (f && !this.flags.has(f)) { this.flags.add(f); this.host.flag(f); } }

  // -------------------------------------------------------------- moving through the steps
  private next(skipped = false) {
    const m = this.mission; if (!m) return;
    if (!skipped) this.raise(this.step?.set);
    this.settled = false; this.due = undefined; this.tries = 0;
    this.si++;
    this.enter();
  }

  private complete(m: Mission) {
    const total = m.pay + this.tips;
    this.host.objective(null); this.host.waypoint(null);
    this.host.card('MISSION PASSED', m.title, [total ? `+₦${total.toLocaleString('en-US')}` : '', m.outcome].filter(Boolean).join(' · '));
    if (total) this.host.pay(total);
    this.mi++; this.si = 0; this.tips = 0; this.shown = '';
    if (m.end) { this.speak(m.end, () => this.enter()); return; }
    this.enter();
  }

  /** Start (or restart) the current step. */
  private enter() {
    const h = this.host, s = this.step;
    this.phase = 'idle'; this.t = 0; this.clock = 0; this.suspicion = 0; this.lost = 0; this.near = false; this.shown = '';
    h.menu(null);
    // past the last step: also where a save lands that was made during a mission's closing words
    if (this.mission && this.si >= this.mission.steps.length) { this.complete(this.mission); return; }
    if (!s) { h.objective(null); h.waypoint(null); return; }
    if ((s.if && ![s.if].flat().every((f) => this.flags.has(f))) || (s.unless && this.flags.has(s.unless))) { this.next(true); return; }
    for (const [who, at] of s.with ?? []) h.cast(who, at);
    if (s.cue) h.cue(s.cue);
    const go = (text: string, ref: string, kerb = false) => { const p = h.place(ref); this.show(text.replace('{place}', p ? title(p.name) : ref)); h.waypoint(p ? (kerb ? p.road : p.spot) : null, p?.name); };
    switch (s.do) {
      case 'call': this.t = s.after ?? 12; this.rings = 0; h.objective(null); h.waypoint(null); break;
      case 'title': h.card('NEW MISSION', this.mission!.title, this.mission!.brief); this.next(); break;
      case 'card': h.objective(null); h.waypoint(null); h.card(s.kicker, s.title, s.sub); this.t = CARD_SECS; break;
      case 'say': this.t = s.after ?? 0; h.objective(null); h.waypoint(null); break;
      case 'date': h.objective(null); h.waypoint(null); if (this.reached(s)) this.next(); else this.t = this.mi || this.si ? DATE_WAIT : 0; break;
      case 'talk': h.cast(s.who, s.at); go(s.text, s.at); break;
      case 'go': case 'use': go(s.text, s.at); break;
      case 'enter': go(s.text, 'room'); break;
      case 'choose': h.objective(null); h.waypoint(null); this.offer(s); break;
      case 'eat': go(s.text, 'cafeteria'); break;
      case 'until': {
        const { day, hour } = h.now();
        this.due ??= (hour < s.hour - 1 ? day : day + 1) * 24 + s.hour;
        go(s.text, 'room'); break;
      }
      case 'hours': case 'lectures': break; // decided in update
      case 'drive': go(s.text, s.at, true); break;
      case 'drop': h.board(null); h.cast(s.who, s.from, true); go(`Pick up <b>${s.name}</b> at the <b>{place}</b>.`, s.from, true); break;
      case 'hand': h.cast(s.who, s.at); this.clock = this.limit(null, s.at, HAND_PACE); go('', s.at); break;
      case 'tail': { const p = h.place(s.from); h.walk(s.who, s.from, s.to); h.waypoint(p?.spot ?? null, p?.name); this.show(s.text); break; }
      case 'exam': go('Write your exam at the <b>{place}</b>.', 'exam'); break;
      case 'set': h.objective(null); h.waypoint(null); h.set(s.scene, s.at, s.on ? { day: dayOf(s.on), hour: s.hour ?? 9 } : undefined); break;
    }
  }
  private reached(s: { on: string; hour: number }) { const { day, hour } = this.host.now(); return day * 24 + hour >= dayOf(s.on) * 24 + s.hour - 0.01; }
  /** Skip what is being said now. */
  hurry() { if (this.phase === 'lines') this.t = 0; }

  /** Something else had the screen for a while: put this step's words and marker back. */
  resume() {
    if (this.phase === 'ringing') this.host.phone(null);
    if (this.phase !== 'lines') this.enter();
  }
  /** Nothing under way that another job would break: no call, speech, ride, race against the clock or tail. */
  get free() { return this.phase === 'idle' && !['drop', 'hand', 'tail', 'choose'].includes(this.step?.do ?? ''); }

  /** The player was caught or fainted: anything with people in it starts again. */
  setback() {
    const s = this.step; if (!s) return;
    if (this.phase === 'ringing') { this.host.phone(null); this.enter(); return; }
    if (this.phase !== 'lines' && ['drop', 'hand', 'tail', 'drive'].includes(s.do)) this.enter();
  }

  private show(text: string, clock?: number) {
    const html = clock === undefined ? text : `${text} <em>${clock > 0 ? mmss(clock) : 'LATE'}</em>`;
    if (html === this.shown) return;
    this.shown = html; this.host.objective(html || null);
  }
  private limit(from: { x: number; z: number } | null, to: string, pace: number) {
    const a = from ?? this.at, b = this.host.place(to); if (!b) return SLACK;
    return SLACK + (Math.hypot(b.spot.x - a.x, b.spot.z - a.z) * 1.4) / pace;
  }
  private at = { x: 0, z: 0 };

  private speak(lines: Line[], then: () => void) {
    this.phase = 'lines'; this.lines = [...lines]; this.then = then; this.t = 0;
  }
  private offer(s: Extract<Step, { do: 'choose' }>) {
    const h = this.host;
    h.menu({ title: s.title, sub: s.sub, items: s.options.map((o) => ({
      label: o.label, desc: this.shut(o) ? o.locked ?? 'Not yet.' : o.desc, right: this.shut(o) ? 'Locked' : o.cost ? `₦${o.cost.toLocaleString('en-US')}` : '',
      fn: () => {
        if (this.shut(o)) { h.notify(o.locked ?? 'Not yet.'); return; }
        if (o.cost && h.money() < o.cost) { h.notify(`You need <b>₦${o.cost.toLocaleString('en-US')}</b> for that.`); return; }
        if (o.cost) h.pay(-o.cost);
        h.menu(null); this.raise(o.set); this.raise(s.set); this.settled = true;
        if (o.hours) h.pass(o.hours);
        this.speak(o.lines ?? [], () => this.next());
      },
    })) });
  }

  private shut(o: Option) { return !!o.needs?.some((f) => !this.flags.has(f)); }

  // -------------------------------------------------------------- what the player does
  answer() {
    const s = this.step; if (this.phase !== 'ringing' || s?.do !== 'call') return;
    const h = this.host, lines = s.lines;
    h.phone({ caller: s.who, initials: s.initials, status: 'Connected', ringing: false });
    this.speak(lines, () => { h.phone(null); this.next(); });
  }
  decline() {
    const s = this.step; if (this.phase !== 'ringing' || s?.do !== 'call') return;
    this.phase = 'idle'; this.t = 45; this.host.phone(null);
    this.host.notify(`Missed call: <b>${s.who}</b>. They will call back.`);
  }
  /** a plate of food was paid for */
  ate() { if (this.step?.do === 'eat' && this.phase === 'idle') this.next(); }

  examDone(passed: boolean, caught: boolean) {
    const s = this.step; if (s?.do !== 'exam') return;
    if (passed) { this.next(); return; }
    const h = this.host, fee = Math.min(2000, h.money());
    // settled at once, so leaving during the lines doesn't dodge it
    this.due = (h.now().day + 1) * 24 + 8;
    if (fee) { h.pay(-fee); h.notify(`Resit form: <b>−₦${fee.toLocaleString('en-US')}</b>.`); }
    this.speak(caught ? s.caught : s.fail, () => this.enter());
  }
  /** can the exam be written now? */
  /** hours until the moment the story is waiting for, if it is waiting for one */
  get alarm() { const { day, hour } = this.host.now(); return this.step?.do === 'until' && this.due !== undefined ? this.due - day * 24 - hour : Infinity; }
  get examOpen() { const { day, hour } = this.host.now(); return hour >= 8 && hour < 16 && day * 24 + hour >= (this.due ?? 0); }

  /** What E would do here, if the story has something to do here. */
  prompt(): string | null {
    const s = this.step; if (!s || this.phase !== 'idle' || !this.near) return null;
    if (s.do === 'talk') return `<kbd>E</kbd> Talk to ${s.who}`;
    if (s.do === 'use') return `<kbd>E</kbd> ${s.prompt}`;
    if (s.do === 'exam') return this.examOpen ? '<kbd>E</kbd> Enter the exam hall' : null;
    return null;
  }
  /** E pressed. True if the story used it. */
  interact(): boolean {
    const s = this.step; if (!this.prompt() || !s) return false;
    const h = this.host;
    if (s.do === 'talk') { this.show(''); this.speak(s.lines, () => this.next()); }
    if (s.do === 'use') { this.show(''); if (s.hours) h.pass(s.hours); this.speak(s.lines, () => this.next()); }
    if (s.do === 'exam') h.exam();
    return true;
  }

  // -------------------------------------------------------------- time passing
  update(dt: number, px: number, pz: number) {
    const h = this.host, s = this.step;
    this.at = { x: px, z: pz }; this.t -= dt;
    if (this.phase === 'lines') {
      if (this.t > 0) return;
      const l = this.lines.shift();
      if (l) { const ms = l[2] || say(l[1]); h.subtitle(l[0], l[1], ms); this.t = ms / 1000; if (l[3]) h.cue(l[3]); return; }
      const then = this.then; this.then = null; this.phase = 'idle'; then?.();
      return;
    }
    if (!s) return;
    const close = (ref: string, r = REACH) => { const p = h.place(ref); return !!p && Math.hypot(px - p.spot.x, pz - p.spot.z) < r; };
    switch (s.do) {
      case 'card': if (this.t <= 0) this.next(); break; // the chapter's name gets the screen to itself
      case 'call':
        if (this.t > 0) break;
        if (this.phase === 'ringing') { this.decline(); break; }
        this.phase = 'ringing'; this.t = 16; this.rings++;
        h.phone({ caller: s.who, initials: s.initials, status: 'Incoming call…', ringing: true });
        break;
      case 'say': if (this.t <= 0) this.speak(s.lines, () => this.next()); break;
      case 'date':
        if (this.reached(s)) this.next();
        else if (this.t <= 0 && h.date(dayOf(s.on), s.hour)) this.t = 5; // asked for: it comes about in the dark
        break;
      case 'talk': case 'exam': {
        this.near = close(s.do === 'exam' ? 'exam' : s.at, s.do === 'exam' ? 5 : REACH);
        if (s.do === 'exam') this.show(this.examOpen ? `Write your exam at the <b>${title(h.place('exam')?.name ?? 'hall')}</b>.` : 'The exam hall opens at <b>8:00</b> in the morning. Sleep, or read your notes (<kbd>J</kbd>).');
        break;
      }
      case 'use': this.near = s.at === 'room' ? h.inRoom() : close(s.at); break;
      case 'go': { const p = h.place(s.at); if (!p || Math.hypot(px - p.x, pz - p.z) < p.r || close(s.at, 8)) this.next(); break; }
      case 'enter': if (h.inRoom()) this.next(); break;
      case 'until': { const n = h.now(); if (n.day * 24 + n.hour >= this.due!) this.next(); break; }
      case 'hours': { const { hour } = h.now(); if (hour >= s.from && hour < s.to) this.next(); else this.show(s.text); break; }
      case 'lectures': {
        if (h.attended() >= s.count) { this.next(); break; }
        const l = h.lecture(); if (!l) break;
        this.show(`${s.count > 1 ? `Lectures <b>${h.attended()}/${s.count}</b> · ` : ''}${l.text}`);
        const p = h.place(l.ref); if (p && this.t <= 0) { this.t = 2; h.waypoint(p.spot, p.name); }
        break;
      }
      case 'drive': if (h.ride()?.kind === s.ride) this.next(); break;
      case 'drop': this.drop(dt, s, px, pz); break;
      case 'hand': {
        this.clock -= dt;
        this.show(`Take the ${s.item} to <b>${s.name}</b> at the <b>${title(h.place(s.at)?.name ?? s.at)}</b>.`, this.clock);
        if (close(s.at)) { const ok = this.clock > 0; if (ok) this.tips += s.tip; this.settled = true; this.show(''); this.speak(ok ? s.good : s.late, () => this.next()); }
        break;
      }
      case 'tail': this.follow(dt, s); break;
      case 'set': if (h.staged() === s.scene) this.next(); break;
    }
  }

  private drop(dt: number, s: Extract<Step, { do: 'drop' }>, px: number, pz: number) {
    const h = this.host, riding = h.ride(), ref = this.phase === 'ride' ? s.to : s.from, p = h.place(ref);
    if (!p) { this.next(); return; }
    const stopped = !!riding && Math.abs(riding.speed) < 1.6 && Math.hypot(px - p.road.x, pz - p.road.z) < 9;
    if (this.phase !== 'ride') {
      if (!stopped) return;
      this.phase = 'ride'; h.cast(s.who, null); h.board(s.who);
      this.clock = this.limit(p.road, s.to, DROP_PACE); this.lines = [...s.chat]; this.t = 1;
      const to = h.place(s.to); h.waypoint(to ? to.road : null, to?.name);
      return;
    }
    this.clock -= dt;
    if (this.t <= 0) { const l = this.lines.shift(); if (l) { const ms = l[2] || say(l[1]); h.subtitle(l[0], l[1], ms); this.t = ms / 1000 + 1.5; } }
    this.show(riding ? `Drop <b>${s.name}</b> at the <b>${title(p.name)}</b>.` : `Get back in the keke: <b>${s.name}</b> is waiting.`, this.clock);
    if (!stopped) return;
    const ok = this.clock > 0; if (ok) this.tips += s.tip;
    this.settled = true; h.board(null); h.cast(s.who, s.to, true); this.show(''); h.waypoint(null);
    this.speak([ok ? s.good : s.late], () => this.next());
  }

  private follow(dt: number, s: Extract<Step, { do: 'tail' }>) {
    const h = this.host, t = h.tail(); if (!t) return;
    if (t.done) { this.suspicion = 0; h.walk(s.who, '', ''); this.next(); return; } // let him go, or the marker stays hidden
    // he notices what is in front of him, footsteps right behind him, and anybody running
    const rate = t.seen && t.dist < 24 ? 0.75 - t.dist * 0.018 : t.dist < 5 ? 0.45 : t.running && t.dist < 13 ? 0.4 : -0.16;
    this.suspicion = Math.min(1, Math.max(0, this.suspicion + rate * dt));
    this.lost = t.dist > 65 ? this.lost + dt : 0;
    const warn = this.suspicion > 0.45 ? 'He suspects something. Hang back.' : this.lost > 0 ? 'You are losing him.' : '';
    this.show(`${s.text}${warn ? ` <em>${warn}</em>` : ''}<span class="sus"><i style="width:${Math.round(this.suspicion * 20) * 5}%"></i></span>`);
    if (this.suspicion < 1 && this.lost < 8) return;
    this.tries++;
    const lines = this.tries >= 3 ? s.giveUp : this.suspicion >= 1 ? s.caught : ([['You', 'He is gone. I will have to start again.']] as Line[]);
    const tries = this.tries; this.show('');
    this.speak(lines, () => { if (tries >= 3) { h.walk(s.who, '', ''); this.next(); } else { this.enter(); this.tries = tries; } });
  }
}
