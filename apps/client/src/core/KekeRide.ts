import * as THREE from 'three';
import { JUMP, type Boarding } from '../actors/Boarding';
import type { Player } from '../actors/Player';
import { KERB, type AIDriver } from '../vehicles/Traffic';
import { pick } from './math';
import type { Input } from './Input';

/** Somewhere to go. */
export interface Stop { x: number; z: number; name?: string }
export interface RideHost {
  player(): Player; boarding: Boarding; input(): Input;
  drivers(): readonly AIDriver[];
  /** security is after the lead: nobody stops for them */
  wanted(): boolean;
  money(): number; pay(n: number): void;
  /** what a seat costs from one place to another */
  fare(from: { x: number; z: number }, to: { x: number; z: number }): number;
  /** where the lead may want to go, the likeliest first */
  stops(): Stop[];
  ask(m: { title: string; sub: string; items: { label: string; right?: string; desc?: string; fn: () => void }[] } | null): void;
  says(who: string, what: string): void; notify(html: string, ms: number): void;
  fade(on: boolean): void; later(seconds: number, fn: () => void): void;
  /** the ride was skipped over this many metres: move the clock on, and let the camera catch up */
  skipped(metres: number): void;
  /** they are where they wanted to be */
  reached(to: Stop): void;
}
type Stage = 'in' | 'go' | 'out';

/** How far off (m) a keke can be called, and how near one has to stand to get into it. */
const CALL = 32, STEP = 4.4;

/** Kekes as they are really used: call one from the roadside, say where to, sit in the back, pay on the way out. */
export class KekeRide {
  private trip: { d: AIDriver; to: Stop; fare: number; stage: Stage; from: { x: number; z: number }; stopping: boolean; skipping: boolean; free: boolean } | null = null;
  constructor(private host: RideHost) {}
  /** The lead is on their way in, in the back, or on their way out. */
  get on() { return !!this.trip; }
  /** They sit there: the wheel is somebody else's. */
  get seated() { return this.trip?.stage === 'go'; }

  /** The keke that would hear the lead now; `here`: it stands beside them already. */
  near(): { d: AIDriver; here: boolean } | null {
    const p = this.host.player(); if (this.trip || !p.onFoot || p.busy || this.host.wanted()) return null; const at = p.position; let best: { d: AIDriver; here: boolean } | null = null, least = Infinity;
    for (const d of this.host.drivers()) {
      const v = d.vehicle; if (v.spec.kind !== 'keke' || d.mode !== 'cruise' || d.full || v.driver !== 'ai' || v.wrecked || v.burning) continue;
      const to = at.clone().sub(v.position).setY(0), far = to.length(); if (far > CALL || far >= least) continue; const here = far < STEP && Math.abs(v.speed) < (d.called ? 2.6 : 1.2), ahead = to.dot(v.forward), aside = Math.sqrt(Math.max(0, far * far - ahead * ahead));
      if (here || (!d.standing && ahead > 2 + Math.max(0, v.speed) ** 2 / 7 && aside < 9)) { best = { d, here }; least = far; } // it can still stop in time
    }
    return best;
  }
  prompt(arrows: boolean): string | null {
    const e = arrows ? 'Enter' : 'E'; if (this.trip) return this.trip.stage === 'go' && !this.trip.stopping ? `<kbd>${e}</kbd> Stop here &nbsp; <kbd>${arrows ? 'End' : 'Space'}</kbd> Skip the ride` : null;
    const n = this.near(); return n && (n.here ? `<kbd>${e}</kbd> Ride in the back &nbsp; <kbd class="own">F</kbd> Drag the driver out` : `<kbd>${e}</kbd> Stop the keke`);
  }
  /** The key for it was pressed. `here`: only if one stands beside the lead. */
  use(here: boolean): boolean {
    const n = this.near(); if (!n || (here && !n.here)) return false; const p = this.host.player();
    if (n.here) { this.where(n.d); return true; }
    n.d.hail(p.position); this.host.says('You', pick(['Keke!', 'Keke! Stop, please!', 'Hello! Keke!'])); p.play({ dur: 1.2, free: 0.35, clip: 'Wave', rate: 1.3 }); return true;
  }

  private where(d: AIDriver) {
    const v = d.vehicle; d.hail(v.position, 40); const me = this.host.player().position, items = this.host.stops().filter((s) => Math.hypot(s.x - me.x, s.z - me.z) > 60).slice(0, 9).filter((s) => d.quote(s.x, s.z) !== null).slice(0, 7); // nobody pays to go where they stand
    if (!items.length) { this.host.says('Keke driver', 'No road goes there, my friend.'); return; }
    this.host.ask({ title: 'Keke', sub: 'Where are you going?', items: items.map((s) => { const n = this.host.fare(me, s); return { label: s.name ?? 'Your target', right: `₦${n}`, fn: () => { this.host.ask(null); this.board(d, s, n); } }; }) });
  }
  private board(d: AIDriver, to: Stop, fare: number) {
    if (this.trip || d.vehicle.driver !== 'ai') return; if (this.host.money() < fare) { this.host.says('Keke driver', `It is ₦${fare}. Come back when you have it.`); return; }
    d.hail(d.vehicle.position, Infinity); const { x, z } = this.host.player().position; this.trip = { d, to, fare, stage: 'in', from: { x, z }, stopping: false, skipping: false, free: false }; this.host.boarding.enter(d.vehicle, KERB); this.host.says('Keke driver', pick(['Enter, let us go.', 'Move in well, please.', 'Hold on to the bar.']));
  }

  /** Once a step. */
  update() {
    const t = this.trip; if (!t) return; const { boarding } = this.host, input = this.host.input(), p = this.host.player(), v = t.d.vehicle, inside = p.vehicle === v;
    if (t.stage === 'in') {
      if (boarding.busy) return; if (!inside) { this.end(); return; } // changed their mind on the way
      t.stage = 'go'; if (t.d.carry(t.to.x, t.to.z) === null) { t.free = true; this.stop(); } else this.host.notify(`To <b>${t.to.name ?? 'your target'}</b> for ₦${t.fare}. You pay when you get down.`, 3500); return;
    }
    if (t.stage === 'out') { if (!inside && !boarding.busy) this.end(); return; }
    if (!inside) { this.end(); return; } // the story, or a fire, took them out of it
    if (boarding.busy || t.skipping) return;
    if (v.wrecked || v.burning || v.driver !== 'ai' || !this.host.drivers().includes(t.d)) { t.free = true; t.stage = 'out'; boarding.leave(v); return; }
    if (this.host.wanted() && !t.stopping) { t.free = true; this.host.says('Keke driver', 'Security? I don\'t want trouble. Get down!'); this.stop(); }
    if (input.wasPressed('KeyF') && Math.abs(v.speed) > JUMP) { input.consume('KeyF'); this.host.says('Keke driver', 'Hey! My money!'); t.stage = 'out'; boarding.leave(v); return; }
    if (!t.stopping && (input.interactPressed() || input.usePressed())) { this.host.says('You', pick(['Stop here, please.', 'I will get down here.'])); this.stop(); }
    for (const k of ['KeyE', 'KeyF', 'Enter', 'NumpadEnter']) input.consume(k);
    if (!t.stopping && input.jumpPressed()) { this.skip(); return; }
    if (t.d.standing) { this.pay(); t.stage = 'out'; boarding.leave(v); }
  }
  /** Pull in here and now. */
  private stop() { const t = this.trip!, v = t.d.vehicle; t.stopping = true; t.d.release(); t.d.hail(v.position.addScaledVector(v.forward, 2 + v.speed ** 2 / 5), Infinity); }
  private pay() {
    const t = this.trip!; if (t.free) return; const there = t.d.arrived, n = there ? t.fare : Math.min(t.fare, this.host.fare(t.from, t.d.vehicle.position)); this.host.pay(n);
    this.host.says('Keke driver', there ? pick(['Here we are.', 'This is your stop.']) : pick(['Okay. Mind the road.', 'No problem.'])); this.host.notify(`You paid <b>₦${n}</b>.`, 3000); if (there) this.host.reached(t.to);
  }
  private skip() {
    const t = this.trip!; t.skipping = true; this.host.fade(true);
    this.host.later(0.7, () => { if (this.trip !== t) { this.host.fade(false); return; } const far = t.d.quote(t.to.x, t.to.z) ?? 0; t.d.jumpAhead(); this.host.skipped(far); });
    this.host.later(1.3, () => { this.host.fade(false); t.skipping = false; });
  }
  /** It is over, however it ended: the driver goes back to work. */
  end() { this.trip?.d.release(); this.trip = null; }
}
