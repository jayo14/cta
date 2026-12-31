import * as THREE from 'three';
import { clamp, pick, rand } from './math';
import { around } from '../actors/Boarding';
import type { NPC } from '../actors/NPC';
import type { AIDriver } from '../vehicles/Traffic';
import type { Vehicle } from '../vehicles/Vehicle';
import type { Role } from '../people/Looks';

/**
 * The player drives into somebody, and that somebody has something to say about it.
 *
 * One quarrel for each vehicle that was hit: its driver sits stunned for a moment, then does what is in them to do. They shout from the window and drive on, get
 * out and ask for money, drag the player out from behind the wheel, telephone security, or have had enough for one day. Whoever drives off without a word has them behind him,
 * or is reported. It ends with money, with an apology, with a fight, or with the player out of sight; then they get back in and the road is free again.
 */
export type Plan = 'window' | 'shout' | 'drag' | 'report' | 'leave';
type Stage = 'stun' | 'out' | 'walk' | 'shout' | 'haul' | 'fight' | 'home' | 'in' | 'chase';

/** Changes of speed (m/s): below TAP nobody gets out for it; from SMASH on they need a while to come to themselves. */
export const TAP = 3.4, SMASH = 9;
/** This far (m) from where it happened, with nothing settled, is a hit and run. */
export const GONE = 24;
/** A chase ends when they are this far behind (m), or after this long (s). */
export const LOST = 90, CHASE = 40;

/** Shares of plans, bold to timid; what is left over drives on. Men do not drag a woman out of a car (see Temper.ts). The numbers are ours. */
const SHARES: Record<'same' | 'manToHer' | 'womanToHim', [Plan, number][]> = {
  same: [['drag', 0.32], ['shout', 0.42], ['report', 0.14]], manToHer: [['shout', 0.62], ['report', 0.2]], womanToHim: [['drag', 0.08], ['shout', 0.5], ['report', 0.26]],
};
export function planFor(me: { female: boolean; nerve: number; role: Role; hired: boolean }, leadFemale: boolean, hard: number): Plan {
  if (hard < TAP) return 'window';
  const table = SHARES[me.female === leadFemale ? 'same' : leadFemale ? 'manToHer' : 'womanToHim']; let n = me.nerve * (me.hired ? 0.8 : 1); // who drives for a living pays for the dents
  for (const [plan, share] of table) { if (n < share) return plan === 'drag' && (me.role === 'elder' || me.role === 'lecturer') ? 'shout' : plan; n -= share; }
  return 'leave';
}
/** Whose fault: the one who was closing in faster along the line between them. */
export function playersFault(from: THREE.Vector3, his: THREE.Vector3, to: THREE.Vector3, theirs: THREE.Vector3): boolean {
  const d = to.clone().sub(from).setY(0).normalize(), mine = his.x * d.x + his.z * d.z, other = -(theirs.x * d.x + theirs.z * d.z); return mine > 1 && mine >= other;
}
/** What they want for it, in round figures. */
export const bill = (hard: number, kind: string) => clamp(Math.round((hard * (kind === 'keke' ? 220 : 380)) / 500) * 500, 500, 10000);

export interface Lead { at: THREE.Vector3; vel: THREE.Vector3; vehicle: Vehicle | null; female: boolean; money: number; /** on his feet, or at the wheel: not in a scene, not on the ground */ fit: boolean }
export interface RageHost {
  lead: () => Lead;
  /** still on the road, with this driver? */
  stands: (d: AIDriver) => boolean;
  /** out of the vehicle on foot; back in at the wheel */
  stepOut: (d: AIDriver, then: () => void) => NPC | null; stepIn: (d: AIDriver, n: NPC, then: () => void) => void;
  /** pulls the player out of his seat; false if that cannot be done now */
  haul: (n: NPC) => boolean;
  says: (who: string, text: string) => void; ask: (m: { title: string; sub: string; items: { label: string; desc?: string; right?: string; fn: () => void }[] } | null) => void;
  pay: (n: number) => void; report: (at: THREE.Vector3) => void; notify: (t: string) => void;
  /** nothing else has the player's ear just now */
  free: () => boolean;
}

const LINES = {
  window: ['Watch where you are going!', 'Are you blind?', 'Who gave you a licence?', 'My bumper!'],
  out: ['Look at what you have done!', 'Come down! Come and see my car!', 'You will pay for this!', 'What is wrong with you? Did you not see me?'],
  more: ['Do you know what a new bumper costs?', 'I only bought it last year!', 'Don\'t just sit there. Say something!', 'You drive like this inside a school?'],
  drag: ['Get out of that car!', 'Come out here, now!', 'You think you can sit there and look at me?'],
  phone: ['I am calling security. Don\'t move.', 'Security will settle this. Stay where you are.'],
  leave: ['Just go. Please.', 'It is only metal. Drive carefully!', 'I am late already. Forget it.'],
  sorry: ['Sorry! My brakes!', 'I am so sorry. I did not see you stop!', 'My fault. Sorry!'],
  blame: ['Why did you stop there?!', 'You came out of nowhere!'],
  run: ['Hey! Come back here!', 'You hit me and you are running?!', 'I have seen your number!'],
  after: ['You are not going anywhere!', 'Stop that car!'],
  paid: ['Good. Next time, use your brakes.', 'All right. We are even.', 'At least you are honest.'],
  forgiven: ['Hm. All right. Be careful.', 'You said sorry. Many people don\'t. Go.'],
  notEnough: ['Sorry does not fix a bumper!', 'Sorry for yourself! Pay me.'],
  refused: ['Oh, is that so?', 'So that is how you want it.'],
  won: ['Next time, watch the road!', 'Let that be a lesson.'],
  gone: ['Security will find you!', 'I have your number. You will see.'],
};
export const RAGE_LINES = LINES;

export class Quarrel {
  stage: Stage = 'stun'; n: NPC | null = null; plan: Plan; done = false; settled = false;
  private t = 0; private wait: number; private talk = 0; private asked = false; private place: THREE.Vector3; private slow = 0; private turns = 0; private wasIn: Vehicle | null = null;
  constructor(readonly d: AIDriver, public hard: number, readonly mine: boolean, private host: RageHost) {
    const v = d.vehicle, l = host.lead(); this.place = v.position.clone(); this.wasIn = l.vehicle; this.wait = 0.7 + Math.min(hard, 12) * 0.09 + (hard > SMASH ? 1.6 : 0);
    this.plan = mine ? planFor({ female: d.female, nerve: d.nerve, role: d.role, hired: this.hired }, l.female, hard) : 'leave'; d.mode = 'parked';
  }
  private get hired() { return ['keke', 'korope', 'danfo'].includes(this.d.vehicle.spec.kind); }
  get name() { return this.d.vehicle.spec.kind === 'keke' ? 'Keke driver' : this.d.vehicle.spec.kind === 'danfo' ? 'Danfo driver' : 'Driver'; }
  private say(l: string[]) { this.host.says(this.name, pick(l)); this.n?.says(2); this.talk = rand(2.8, 4); }
  /** Hit again before it was over. */
  again(hard: number) { this.hard += hard * 0.6; if (this.plan === 'window' || this.plan === 'leave') this.plan = planFor({ female: this.d.female, nerve: this.d.nerve * 0.7, role: this.d.role, hired: this.hired }, this.host.lead().female, this.hard); }

  /** Everybody goes on with their day. */
  private over() { this.done = true; this.close(); if (this.stage === 'stun' || this.stage === 'chase' || this.stage === 'in') { this.d.rage = false; this.d.rejoin(); } }
  private close() { if (this.asked) { this.asked = false; this.host.ask(null); } }
  /** It is dropped where it is: the vehicle burns, or is not there any more. */
  drop() { this.done = true; this.close(); this.d.rage = false; if (this.n?.state === 'angry') this.n.resumes(); }

  update(dt: number) {
    const h = this.host, l = h.lead(), v = this.d.vehicle, far = l.at.distanceTo(this.place), n = this.n; this.t += dt; this.talk -= dt;
    if (v.wrecked || v.burning > 0 || !h.stands(this.d)) { this.drop(); return; }
    if (n && !['angry', 'held'].includes(n.state) && this.stage !== 'fight') { this.close(); this.stage = 'fight'; this.t = 0; } // hit, knocked down or frightened: that comes first
    if (n && l.vehicle === v) { this.close(); this.say(['Hey! That is my car!', 'Thief! Thief!']); n.answers(n.reply, l.at); this.done = true; return; }
    const off = this.mine && !this.settled && far > GONE && this.stage !== 'chase' && this.stage !== 'home' && this.stage !== 'in' && this.stage !== 'out';
    if (off && (this.stage !== 'fight' || n?.state === 'walk')) { this.runs(); return; }

    switch (this.stage) {
      case 'stun': {
        this.d.blare = this.t > 0.35 && this.t < 1.2 && this.mine; if (this.t < this.wait) return; this.d.blare = false;
        if (!this.mine) { this.say(this.d.nerve < 0.35 ? LINES.blame : LINES.sorry); this.over(); return; }
        if (this.plan === 'window') { this.say(LINES.window); this.over(); return; } if (this.plan === 'leave') { this.say(LINES.leave); this.over(); return; }
        this.n = h.stepOut(this.d, () => { if (this.stage === 'out' && this.n) { this.stage = 'walk'; this.t = 0; this.n.storms(this.n.body.feet, h.lead().at, false); this.say(this.plan === 'report' ? LINES.phone : LINES.out); } }); this.stage = 'out'; if (!this.n) { this.stage = 'stun'; this.over(); } return;
      }
      case 'out': case 'in': return;
      case 'walk': {
        if (this.plan === 'report' && this.t > 0.2) { this.stage = 'shout'; this.t = 0; return; } // rings from beside his own car
        if (this.near(n!, l) || this.t > 12) { this.stage = 'shout'; this.t = 0; } else if (this.talk < 0) this.say(LINES.out); return;
      }
      case 'shout': {
        if (this.plan !== 'report') this.near(n!, l); else n!.storms(n!.body.feet, l.at, false);
        const still = l.vel.length() < 1.2; if (this.plan === 'drag' && this.t > (this.refused ? 1 : 5) && still && l.vehicle && (this.asked || h.free()) && this.close2(n!, l)) { /* a moment to put it right, and no more */ this.close(); this.say(LINES.drag); this.stage = 'haul'; this.t = 0; return; }
        if (this.plan === 'drag' && !l.vehicle && l.fit && this.t > (this.refused ? 1.2 : 5)) { this.fights(n!, l); return; } // already on his feet: no dragging needed
        if (!this.asked && !this.refused && this.t > (this.plan === 'report' ? 0.8 : 1.4) && still && l.fit && h.free()) this.demand(l);
        if (this.talk < 0) this.say(this.plan === 'report' ? LINES.phone : LINES.more);
        if (this.t > (this.plan === 'report' ? 14 : 18)) { this.close(); if (this.plan === 'report') { h.report(v.position); this.say(LINES.gone); } this.goHome(); } return;
      }
      case 'haul': {
        if (!l.vehicle) { this.fights(n!, l); return; } if (l.vel.length() > 2.2 || this.t > 4) { this.stage = 'shout'; this.plan = 'shout'; this.t = 0; return; }
        this.near(n!, l); if (this.t > 0.7 && this.close2(n!, l)) { n!.grab = l.at.clone().setY(l.at.y + 0.5); if (h.haul(n!)) { this.stage = 'fight'; this.t = 0; n!.answers('fight', l.at); } } return;
      }
      case 'fight': {
        if (!n!.upright || ['fight', 'hit', 'getup', 'back', 'held'].includes(n!.state)) { if (this.t > 60) this.drop(); return; }
        if (!n!.alive || n!.position.distanceTo(v.position) > 60) { this.drop(); return; } if (n!.state === 'flee' && this.t < 6) return;
        if (!l.fit) this.say(LINES.won); this.goHome(); return;
      }
      case 'home': {
        const side = v.spec.exitSide, q = v.seatWorld(new THREE.Vector3(side * (v.spec.half[0] + 0.5), 0, v.spec.seat.z)); n!.storms(this.round(n!, v, q), v.position, false); const left = Math.hypot(q.x - n!.body.feet.x, q.z - n!.body.feet.z);
        if (v.driver) { this.drop(); return; } if (left < 0.6 || (this.t > 14 && left < 3)) { this.stage = 'in'; h.stepIn(this.d, n!, () => { this.n = null; this.over(); }); } else if (this.t > 25) this.drop(); return;
      }
      case 'chase': {
        this.d.chaseTarget.copy(l.at); this.d.quarry = l.vel.length(); this.d.blare = this.t % 2.4 < 0.5; const gap = v.position.distanceTo(l.at); if (this.talk < 0 && gap < 25) this.say(LINES.after);
        if (gap > LOST || this.t > CHASE || !l.fit) { this.say(LINES.gone); h.report(l.at); this.d.blare = false; this.over(); return; }
        this.slow = gap < 11 && l.vel.length() < 1.5 && Math.abs(v.speed) < 3 ? this.slow + dt : 0; if (this.slow > 0.5) { this.d.rage = this.d.blare = false; this.d.mode = 'parked'; this.place.copy(l.at); this.stage = 'stun'; this.wait = 0; this.t = 0; if (this.plan === 'report' || this.plan === 'leave') this.plan = 'shout'; }
      }
    }
  }

  /** He has driven off, or run. */
  private runs() {
    const n = this.n, h = this.host; this.close(); if (this.stage === 'stun') { // still at the wheel: after him, if it is in them
      if (this.d.nerve < 0.6 && this.plan !== 'leave' && this.plan !== 'window' && this.turns++ < 2) { this.stage = 'chase'; this.t = 0; this.d.rage = true; this.d.mode = 'chase'; this.say(LINES.after); return; }
      if (this.plan !== 'leave' && this.plan !== 'window') h.report(this.place); this.say(LINES.gone); this.over(); return;
    }
    this.say(LINES.run); if (n && this.d.nerve < 0.42 && this.turns < 1) { this.turns++; this.stage = 'home'; this.t = 0; this.after = true; return; } h.report(this.place); this.settled = true; this.goHome();
  }
  private after = false; private refused = false;
  private goHome() { this.close(); this.n?.storms(this.n.body.feet, this.d.vehicle.position, false); this.settled = true; this.stage = 'home'; this.t = 0; }
  private fights(n: NPC, l: Lead) { this.close(); this.stage = 'fight'; this.t = 0; n.answers('fight', l.at); }
  /** Back in the seat with a score to settle. */
  resume(): boolean { if (!this.after) return false; this.after = false; this.done = false; this.n = null; this.stage = 'chase'; this.t = 0; this.d.rage = true; this.d.mode = 'chase'; return true; }

  /** To the player's door, or in front of him. True when there. */
  private near(n: NPC, l: Lead) {
    let q: THREE.Vector3; if (l.vehicle) { const s = l.vehicle.spec; q = l.vehicle.seatWorld(new THREE.Vector3(s.exitSide * (s.half[0] + 0.55), 0, s.seat.z - 0.1)); } else { const w = n.body.feet.clone().sub(l.at).setY(0); q = l.at.clone().addScaledVector(w.normalize(), 1.15); }
    const left = Math.hypot(q.x - n.body.feet.x, q.z - n.body.feet.z); n.storms(l.vehicle ? this.round(n, l.vehicle, q) : q, l.at, left > 5); return left < 0.75;
  }
  private close2(n: NPC, l: Lead) { return Math.hypot(l.at.x - n.body.feet.x, l.at.z - n.body.feet.z) < 1.9; }
  /** The next place to walk to on the way round a vehicle. */
  private round(n: NPC, v: Vehicle, to: THREE.Vector3) {
    const back = v.quaternion.invert(), p = n.body.feet.clone().sub(v.position).applyQuaternion(back), g = to.clone().sub(v.position).applyQuaternion(back), { next } = around([p.x, p.z], [g.x, g.z], [v.spec.half[0], v.spec.half[2]]);
    return new THREE.Vector3(next[0], 0, next[1]).applyQuaternion(v.quaternion).add(v.position);
  }

  private demand(l: Lead) {
    const cost = bill(this.hard, this.d.vehicle.spec.kind), can = Math.min(cost, l.money), naira = (n: number) => `₦${n.toLocaleString()}`; this.asked = true;
    const settle = (lines: string[]) => { this.settled = true; this.say(lines); this.goHome(); };
    this.host.ask({ title: this.name, sub: this.plan === 'report' ? 'Has security on the phone' : `Wants ${naira(cost)} for the damage`, items: [
      { label: can < cost ? 'Pay what you have' : 'Pay for the damage', right: naira(can), desc: can < cost ? 'It is not all of it, but it may do.' : 'You hit them. It is fair.', fn: () => { this.close(); if (can > 0) this.host.pay(can); if (can >= cost * 0.5) settle(LINES.paid); else this.refuse(LINES.notEnough); } },
      { label: 'Say sorry', desc: 'It may be enough. It may not.', fn: () => { this.close(); if (Math.random() < clamp(0.75 - this.hard * 0.05 + (this.d.nerve - 0.4) * 0.5, 0.1, 0.8)) settle(LINES.forgiven); else { this.say(LINES.notEnough); this.hard += 0.5; if (++this.turns > 2) this.refuse(LINES.refused); else { this.asked = false; this.t = 0; } } } },
      { label: 'Refuse', desc: 'It was only a scratch. They may not agree.', fn: () => { this.close(); this.refuse(LINES.refused); } },
    ] });
  }
  private refuse(lines: string[]) {
    const l = this.host.lead(); this.say(lines); this.t = 0; this.refused = true; // now they act
    if (this.plan === 'report' || (this.n && this.n.reply !== 'fight')) { this.host.report(this.place); this.goHome(); return; } this.plan = 'drag'; if (!l.vehicle && this.n) this.fights(this.n, l);
  }
}

/** All the quarrels there are: never more than two at once, so that one bad corner does not fill the road. */
export class RoadRage {
  readonly all: Quarrel[] = []; private calm = new WeakMap<AIDriver, number>(); private now = 0;
  constructor(private host: RageHost) {}
  /** The player's vehicle and an AI driver's have met. `his`, `theirs`: how each was moving before. */
  met(d: AIDriver, hard: number, from: THREE.Vector3, his: THREE.Vector3, theirs: THREE.Vector3) {
    const q = this.all.find((x) => x.d === d); if (q) { if (this.now - (this.calm.get(d) ?? 0) > 0.8) { q.again(hard); this.calm.set(d, this.now); } return; }
    if (this.all.length > 1 || d.mode !== 'cruise' || this.now < (this.calm.get(d) ?? -9)) return;
    this.calm.set(d, this.now); this.all.push(new Quarrel(d, hard, playersFault(from, his, d.vehicle.position, theirs), this.host));
  }
  update(dt: number) {
    this.now += dt; for (const q of [...this.all]) { q.update(dt); if (q.done && !q.resume()) { this.calm.set(q.d, this.now + 6); this.all.splice(this.all.indexOf(q), 1); } }
  }
  clear() { for (const q of this.all.splice(0)) q.drop(); }
}
