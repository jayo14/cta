import * as THREE from 'three';
import { Greeting, type GreetingKind, type GreetingSound } from '../actors/Greeting';
import type { NPC } from '../actors/NPC';
import type { Player } from '../actors/Player';
import type { Role } from '../people/Looks';
import { damp, pick, wrapAngle } from './math';

/** How the lead greets somebody: friends' ways for students of their own sex, a wave for the others, respect for their elders. */
export type Way = GreetingKind | 'wave' | 'respect';
/** Who gets which greeting. Students greet each other; anybody older or at work is greeted with respect, as is expected of a student. */
export function way(me: 'male' | 'female', them: { female: boolean; role: Role }, free = true): Way {
  if (them.role !== 'student' && them.role !== 'press') return 'respect';
  return free && them.female === (me === 'female') ? (them.female ? 'hug' : 'dap') : 'wave';
}
export const WAY_LABEL: Record<Way, string> = { dap: 'Dap', hug: 'Hug', wave: 'Wave', respect: 'Greet' };

/** What they say. {n} is the lead's name; {t} the time of day; {s} sir or ma. */
export const GREETING_LINES: Record<Way, { them: string[]; Dare: string[]; Favour: string[] }> = {
  dap: { them: ['My man! How are you?', '{n}! Good to see you.', 'There he is! How was the lecture?', 'Long time! Where have you been?', 'You look sharp today, man.', 'See you in class, {n}.'], Dare: ['I\'m good, man. You?', 'Good to see you too.', 'Can\'t complain. We move.', 'Later, man.'], Favour: [] },
  hug: { them: ['{n}! I have missed you.', 'Look at you! How was your weekend?', 'Come here, you!', 'I was just talking about you.', 'You look lovely today.', 'We need to catch up, {n}.'], Dare: [], Favour: ['It is good to see you.', 'I have missed you too.', 'I am well. And you?', 'We will talk after class.'] },
  wave: { them: ['Hi, {n}!', 'Hello!', 'Hey, {n}. See you around.', 'Hi! I am late, sorry!'], Dare: ['Hey!', 'Hi there.'], Favour: ['Hello.', 'Hi. How are you?'] },
  respect: { them: ['Good {t}. How are your studies?', 'Good {t}. God bless you.', 'Good {t}, my dear.', '{T}. Well done.'], Dare: ['Good {t}, {s}.'], Favour: ['Good {t}, {s}.'] },
};
/** Favour from the third year on, once she has learnt to sit down. */
const LOOSER: Partial<Record<Way, string[]>> = { hug: ['I\'ve missed you too. Come here.', 'I\'m well! Tired, but well.', 'It\'s good to see you. Sit with me later?', 'Slow down, I\'m not going anywhere.'], wave: ['Hey! I like that shirt.', 'Hi. Don\'t run, you\'ll make it.'] };
export const partOfDay = (hour: number) => (hour >= 4 && hour < 12 ? 'morning' : hour < 16 && hour >= 12 ? 'afternoon' : 'evening');

export interface GreetingHost {
  player: () => Player; npcs: () => NPC[]; gender: () => 'male' | 'female'; hour: () => number;
  sound: (s: GreetingSound, at: THREE.Vector3) => void; say: (who: string, text: string, ms: number) => void; later: (s: number, f: () => void) => void;
  /** how far Favour has come (docs/story/11-full-plot.md) */
  looser?: () => boolean;
}
interface One { g: Greeting | null; a: NPC | null; b: NPC; was: 'walk' | 'idle'; wasA: 'walk' | 'idle'; t: number; dur: number; way: Way }

/** Everybody who is greeting somebody just now: the lead (G), and students who run into each other. */
export class Greetings {
  private on: One[] = []; private look = 3; private met = new WeakMap<NPC, number>(); private clock = 0;
  constructor(private host: GreetingHost) {}

  /** Who the lead could greet now: near, in front, and with a moment to spare. */
  near(): { npc: NPC; way: Way } | null {
    const p = this.host.player(), me = this.host.gender(); if (!p.onFoot || p.busy || p.aiming || p.foe || !p.body.grounded) return null; const at = p.body.feet, yaw = p.humanoid.yaw; let best: NPC | null = null, s0 = 0.1;
    for (const n of this.host.npcs()) {
      if (!this.free(n)) continue; const dx = n.body.feet.x - at.x, dz = n.body.feet.z - at.z, d = Math.hypot(dx, dz); if (d > 3 || d < 0.05 || Math.abs(n.body.feet.y - at.y) > 0.5) continue;
      const s = (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d - d * 0.2 + 0.4; if (s > s0) { s0 = s; best = n; }
    }
    return best && { npc: best, way: way(me, best, !best.sheltering && !best.post) };
  }
  private free(n: NPC) { return n.ready && n.upright && (n.state === 'walk' || n.state === 'idle') && this.clock - (this.met.get(n) ?? -99) > 12; }

  /** The lead greets whoever is there. */
  start(): boolean {
    const o = this.near(); if (!o) return false; const p = this.host.player(), n = o.npc, was = n.state as 'walk' | 'idle'; this.met.set(n, this.clock); this.talk(o.way, n);
    if (o.way === 'dap' || o.way === 'hug') {
      p.crouched = false; p.body.crouch(false); const g = new Greeting(p.humanoid, n.humanoid, o.way, 0.5, this.host.sound), one: One = { g, a: null, b: n, was, wasA: 'idle', t: 0, dur: 9, way: o.way }; n.state = 'greet'; this.on.push(one);
      p.play({ dur: 9, path: () => g.spot(0).clone(), each: () => p.stride.stop(g.yaw(0)), end: () => { if (!g.done) g.done = true; } });
    } else {
      const to = Math.atan2(n.body.feet.x - p.body.feet.x, n.body.feet.z - p.body.feet.z), one: One = { g: null, a: null, b: n, was, wasA: 'idle', t: 0, dur: 1.7, way: o.way }; n.state = 'greet'; this.on.push(one); const from = p.body.feet.clone();
      p.play({ dur: o.way === 'wave' ? 1.5 : 1.3, free: 0.9, clip: o.way === 'wave' ? 'Wave' : 'Nod', rate: o.way === 'wave' ? 1.25 : 1, path: () => from, each: (_t, dt) => { p.stride.stop(p.stride.yaw + wrapAngle(to - p.stride.yaw) * damp(10, dt)); } });
    }
    return true;
  }
  private talk(w: Way, n: NPC) {
    const h = this.host, me = h.gender() === 'male' ? 'Dare' : 'Favour', t = partOfDay(h.hour()), fill = (s: string) => s.replace('{n}', me).replace('{t}', t).replace('{T}', `Good ${t}`).replace('{s}', n.female ? 'ma' : 'sir'), L = GREETING_LINES[w], mine = fill(pick(me === 'Favour' && h.looser?.() && Math.random() < 0.7 ? LOOSER[w] ?? L[me] : L[me])), theirs = fill(pick(L.them)), who = LABEL[n.role];
    if (w === 'respect') { h.say(me, mine, 1600); h.later(1.5, () => { if (n.upright) { n.says(2); h.say(who, theirs, 2200); } }); } else { n.says(2); h.say(who, theirs, 2000); h.later(2.1, () => { if (h.player().onFoot) h.say(me, mine, 1800); }); }
  }

  /** Before anybody moves in a step: the greetings go on, and everybody in one stands where it puts them. */
  before(dt: number) {
    this.clock += dt; const p = this.host.player();
    for (const o of this.on) {
      o.t += dt; if (!o.g) { if (o.t > o.dur || o.b.state !== 'greet') this.end(o); else { const q = p.body.feet, h = o.b.humanoid; h.yaw += wrapAngle(Math.atan2(q.x - o.b.body.feet.x, q.z - o.b.body.feet.z) - h.yaw) * damp(8, dt); h.gaze.to = q.clone().setY(q.y + 1.5); if (o.t - dt <= 0.25 && o.t > 0.25) h.play(o.way === 'wave' ? 'Wave' : 'Nod', 0.18, { once: true, restart: true, speed: 1.2 }); else if (o.t > 1.45) h.move({ ahead: 0, left: 0 }, 0.25); } continue; }
      const broken = o.b.state !== 'greet' || (o.a ? o.a.state !== 'greet' : p.busy !== 'greet'); if (broken || o.g.done || !o.g.step(dt)) { this.end(o); continue; }
      this.put(o.b, o.g.spot(1)); if (o.a) this.put(o.a, o.g.spot(0));
    }
    this.on = this.on.filter((o) => !(o as { over?: boolean }).over); if ((this.look -= dt) <= 0) { this.look = 1.1; this.passing(); }
  }
  private put(n: NPC, at: THREE.Vector3) { n.body.teleport(at); n.humanoid.root.position.copy(at); }
  /** After everybody has been posed: the arms of those who are greeting. */
  after() { for (const o of this.on) if (o.g && !o.g.done) o.g.pose(); }
  private end(o: One) {
    (o as { over?: boolean }).over = true; if (o.g) { o.g.done = true; for (const h of [o.g.a, o.g.b]) h.gaze.to = null; }
    for (const [n, was] of [[o.b, o.was], [o.a, o.wasA]] as const) if (n?.state === 'greet') { n.state = was; if (was === 'idle') n.waits(1.2 + Math.random() * 2); n.humanoid.move({ ahead: 0, left: 0 }, 0.25); }
    if (!o.a && o.g) this.host.player().stop('greet');
  }
  /** Two students who walk towards each other sometimes know each other. */
  private passing() {
    const at = this.host.player().position, l = this.host.npcs().filter((n) => n.role === 'student' && !n.post && !n.sheltering && !n.crew && this.free(n) && n.position.distanceToSquared(at) < 34 * 34); if (this.on.length > 2) return;
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
      const a = l[i], b = l[j]; if (a.female !== b.female) continue; const dx = b.body.feet.x - a.body.feet.x, dz = b.body.feet.z - a.body.feet.z, d = Math.hypot(dx, dz); if (d > 3.4 || d < 0.5 || Math.abs(a.body.feet.y - b.body.feet.y) > 0.3) continue;
      const fa = (dx * Math.sin(a.humanoid.yaw) + dz * Math.cos(a.humanoid.yaw)) / d, fb = -(dx * Math.sin(b.humanoid.yaw) + dz * Math.cos(b.humanoid.yaw)) / d; if (fa < 0.4 || fb < 0.4) continue;
      this.met.set(a, this.clock); this.met.set(b, this.clock); if (Math.random() > 0.55) continue; // strangers
      this.greet(a, b); return;
    }
  }
  /** Two people of the crowd greet each other. */
  greet(a: NPC, b: NPC) { const was = b.state as 'walk' | 'idle', wasA = a.state as 'walk' | 'idle'; a.state = b.state = 'greet'; a.says(1.5); b.says(2.5); this.met.set(a, this.clock); this.met.set(b, this.clock); this.on.push({ g: new Greeting(a.humanoid, b.humanoid, a.female ? 'hug' : 'dap', 0.5, this.host.sound), a, b, was, wasA, t: 0, dur: 9, way: a.female ? 'hug' : 'dap' }); }
  get busy() { return this.on.length; }
}
const LABEL: Record<Role, string> = { student: 'Student', press: 'Student', lecturer: 'Lecturer', staff: 'Staff', driver: 'Driver', rider: 'Okada rider', trader: 'Trader', guard: 'Security', cleaner: 'Cleaner', elder: 'Elder' };
