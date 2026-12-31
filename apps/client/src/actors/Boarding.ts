import * as THREE from 'three';
import { armTo, bend, handTo } from '../anim/Pose';
import { clamp, damp, wrapAngle } from '../core/math';
import type { Vehicle } from '../vehicles/Vehicle';
import type { Humanoid } from './Humanoid';
import type { NPC } from './NPC';
import type { Player } from './Player';

export type DoorSound = 'latch' | 'thud';
export interface BoardingHost {
  player: () => Player; scene: () => THREE.Scene;
  sound: (s: DoorSound, at: THREE.Vector3) => void;
  /** is there something solid between two places (other than `v` itself)? */
  blocked: (a: THREE.Vector3, b: THREE.Vector3, v: Vehicle) => boolean;
  /** an AI driver is asked to stop, or told that nobody wants the vehicle after all */
  halt: (v: Vehicle, on: boolean) => void;
  /** the hand is on the door (nobody at the wheel), or on the driver */
  taking: (v: Vehicle, driven: boolean) => void;
  /** takes the driver from the wheel and makes them one of the people on foot, still sitting where they sat */
  driverOf: (v: Vehicle) => NPC | null;
  seated: (v: Vehicle) => void; left: (v: Vehicle) => void;
  /** on the ground after a jump from something at this speed (m/s) */
  landed?: (speed: number) => void;
}
type Stage = 'walk' | 'open' | 'pull' | 'in' | 'stop' | 'out' | 'leap';
const soft = (x: number) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); }, pulse = (t: number, a: number, b: number, c: number, d: number) => soft((t - a) / (b - a)) * soft((d - t) / (d - c));
/** Faster than this (m/s) nobody waits for it to stop: they jump, unless they are braking. Up to `RUN` they land on their feet and run on, up to `ROLL` they roll, and beyond that they tumble. */
export const JUMP = 2.5, RUN = 6, ROLL = 14.5;
/** health lost by jumping out of something at this speed (m/s) */
export const scrape = (v: number) => (v <= RUN ? 0 : v <= ROLL ? (v - RUN) * 1.4 : Math.min(55, 12 + (v - ROLL) * 2.4));
/** Is the driver slowing it down? Going backwards the pedals change places. */
export const braking = (i: { throttle: number; brake: number; handbrake: boolean }, speed: number) => i.handbrake || (speed >= 0 ? i.brake : i.throttle) > 0.15;
/** seconds from the seat to thin air: through a door, or straight out of a keke */
const LEAP = 0.46, LEAP_OPEN = 0.34;

/** Round a vehicle on foot: the next place to walk to, and how far it still is. All in the vehicle's frame, [x, z]. */
export function around(p: [number, number], goal: [number, number], half: [number, number]): { next: [number, number]; left: number } {
  const hx = half[0] + 0.33, hz = half[1] + 0.3, clear = (a: [number, number], b: [number, number]) => { let lo = 0, hi = 1; for (const [s, d, h] of [[a[0], b[0] - a[0], hx - 0.02], [a[1], b[1] - a[1], hz - 0.02]] as const) { if (Math.abs(d) < 1e-9) { if (Math.abs(s) >= h) return true; continue; } const u = (-h - s) / d, v = (h - s) / d; lo = Math.max(lo, Math.min(u, v)); hi = Math.min(hi, Math.max(u, v)); } return lo >= hi - 1e-3; };
  const len = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]); if (clear(p, goal)) return { next: goal, left: len(p, goal) };
  const C: [number, number][] = [[hx + 0.12, hz + 0.12], [-hx - 0.12, hz + 0.12], [-hx - 0.12, -hz - 0.12], [hx + 0.12, -hz - 0.12]], rest = C.map((c, i) => (clear(c, goal) ? len(c, goal) : Math.min(...[1, 3].map((k) => { const n = C[(i + k) % 4]; return clear(n, goal) ? len(c, n) + len(n, goal) : 99; }))));
  let best = 0, b = Infinity; C.forEach((c, i) => { const inside = Math.abs(p[0]) < hx && Math.abs(p[1]) < hz, w = len(p, c) + rest[i] + (clear(p, c) || inside ? 0 : 50); if (w < b) { b = w; best = i; } }); return { next: C[best], left: b };
}

/** Getting into and out of vehicles: to the door, the driver out if there is one, in, and the door shut; or out again, in a hurry if need be. */
export class Boarding {
  stage: Stage | null = null; v: Vehicle | null = null;
  private t = 0; private side = 1; private from = new THREE.Vector3(); private turn = 0; private ground = 0; private victim: NPC | null = null;
  /** doors nobody is holding: they shut by themselves after a moment */
  private doors = new Map<Vehicle, { wait: number; fast: number }>();
  /** people getting out by themselves */
  private leaving: { n: NPC; v: Vehicle; t: number; dur: number; side: number; hands: boolean; then: () => void; from: THREE.Vector3; /** nobody makes them: no hands in the air */ calm?: boolean; /** the other way: from the ground to the seat */ back?: boolean }[] = [];
  /** which passenger seat the lead is getting into or sits in; below 0 it is the driver's */
  private seat = -1;
  constructor(private host: BoardingHost) {}

  /** The lead is between ground and seat, so that nobody drives and the camera stays outside. */
  get moving() { return this.stage === 'in' || this.stage === 'out' || this.stage === 'leap'; }
  /** Braking to a halt, to get out: they may still change their mind and jump. */
  get stopping() { return this.stage === 'stop'; }
  get busy() { return this.stage !== null; }

  private local(v: Vehicle, p: THREE.Vector3) { return p.clone().sub(v.position).applyQuaternion(v.quaternion.invert()); }
  private world(v: Vehicle, p: THREE.Vector3) { return p.clone().applyQuaternion(v.quaternion).add(v.position); }
  /** Beside the seat on one side: where to stand, in the vehicle's frame. */
  private spot(v: Vehicle, side: number, off = 0.44) { const s = v.spec; return new THREE.Vector3(side * (s.half[0] + off), 0, this.place(v).z + (v.door && side === s.exitSide && this.seat < 0 ? -0.36 : 0)); }
  /** The seat it is about, in the vehicle's frame. */
  private place(v: Vehicle) { return v.spec.passengerSeats[this.seat] ?? v.spec.seat; }
  /** The door side, unless a wall is in the way; on a keke the nearer one. */
  private pick(v: Vehicle, from?: THREE.Vector3) {
    const at = this.place(v), own = this.seat < 0 ? v.spec.exitSide : Math.sign(at.x) || v.spec.exitSide, free = (s: number) => !this.host.blocked(v.seatWorld(new THREE.Vector3(0, at.y + 0.3, at.z)), this.world(v, this.spot(v, s, 0.75).setY(at.y + 0.3)), v);
    const first = !v.door && from && this.seat < 0 ? Math.sign(this.local(v, from).x) || own : own; return free(first) || !free(-first) ? first : -first;
  }

  // ---------------------------------------------------------------- in
  /** `seat`: a passenger's, behind whoever drives; nobody is thrown out for it. */
  enter(v: Vehicle, seat = -1) {
    if (this.stage || v.wrecked) return; const p = this.host.player(); this.v = v; this.seat = seat; this.side = this.pick(v, p.position); this.stage = 'walk'; this.t = 0; if (v.driver === 'ai' && seat < 0) this.host.halt(v, true);
    p.errand = { t: 0, cancel: () => this.off(), arrive: () => this.atDoor(), to: () => {
      const q = this.local(v, p.body.feet), g = this.spot(v, this.side), { next, left } = around([q.x, q.z], [g.x, g.z], [v.spec.half[0], v.spec.half[2]]); return { at: this.world(v, new THREE.Vector3(next[0], q.y, next[1])).setY(p.body.feet.y), yaw: v.yaw - (this.side * Math.PI) / 2, left };
    } };
  }
  private off() { const v = this.v; this.stage = null; this.v = null; this.host.player().posed = null; if (v) { if (v.driver === 'ai' && this.seat < 0) this.host.halt(v, false); if (v.door?.open) this.doors.set(v, { wait: 0.4, fast: 1 }); else v.door?.forget(); } }
  private atDoor() { const v = this.v!, own = this.side === v.spec.exitSide; if (v.speed > 3 || v.wrecked) { this.off(); return; } if (this.seat >= 0) this.climb(v); else if (v.door && own) this.open(v); else this.inside(v); }
  private open(v: Vehicle) {
    const p = this.host.player(), h = p.humanoid, door = v.door!, start = this.local(v, p.body.feet), y0 = v.yaw; this.stage = 'open'; let heard = false; this.host.taking(v, v.driver === 'ai'); const yaw0 = p.stride.yaw;
    h.move({ ahead: 0, left: 0 }, 0.2);
    p.play({ name: 'other', dur: 0.66, path: (u) => this.world(v, start.clone().add(new THREE.Vector3(this.side * 0.13 * soft((u - 0.4) / 0.5), 0, -0.1 * soft((u - 0.4) / 0.5)))),
      each: (t) => { const to = v.yaw - (this.side * Math.PI) / 2; p.stride.stop(yaw0 + (v.yaw - y0) + wrapAngle(to - yaw0 - (v.yaw - y0)) * soft(t / 0.22)); door.swing(Math.max(door.open, soft((t - 0.24) / 0.42))); if (!heard && t > 0.24) { heard = true; this.host.sound('latch', this.world(v, door.handle())); } this.t = t; },
      end: () => { p.posed = null; if (this.stage === 'open') this.inside(v); } });
    const s = this.side > 0 ? 'L' : 'R'; p.posed = () => { const k = pulse(this.t, 0, 0.2, 0.52, 0.66), at = this.world(v, door.handle()), out = new THREE.Vector3(this.side, 0, 0).applyQuaternion(v.quaternion); bend(h, 0.1 * k); armTo(h, s, at.addScaledVector(out, 0.06), out.clone().multiplyScalar(0.3).add(new THREE.Vector3(0, -1, 0)), k); handTo(h, s, new THREE.Vector3(0, 0.25, 0).addScaledVector(out, -1), new THREE.Vector3(0, 1, 0), k * 0.8); };
  }
  private inside(v: Vehicle) {
    if (v.driver !== 'ai') { if (!v.door || this.side !== v.spec.exitSide) this.host.taking(v, false); this.climb(v); return; }
    const p = this.host.player(), h = p.humanoid, n = this.host.driverOf(v); if (!v.door) this.host.taking(v, true); if (!n) { this.climb(v); return; }
    // hands on the driver, a step back, and out they come
    this.stage = 'pull'; this.t = 0; const start = this.local(v, p.body.feet), back = new THREE.Vector3(this.side * (v.spec.half[0] + 0.62), start.y, v.spec.seat.z - 0.78), out = new THREE.Vector3(), dur = 0.95; let thrown = false; h.move({ ahead: 0, left: 0 }, 0.2);
    this.step(n, v, dur * 0.92, this.side, false, () => { const q = out.set(this.side, 0, -0.35).normalize().applyQuaternion(v.quaternion); n.threat.copy(p.position); n.ragdoll(q.clone().multiplyScalar(2.6), q.multiplyScalar(45).setY(8)); }, 0.62);
    p.play({ name: 'other', dur, path: (u) => this.world(v, start.clone().lerp(back, soft((u - 0.32) / 0.5))), each: (t, dt) => { this.t = t; const to = Math.atan2(this.eyes(n.humanoid).x - p.body.feet.x, this.eyes(n.humanoid).z - p.body.feet.z); if (n.state === 'held') p.stride.stop(p.stride.yaw + wrapAngle(to - p.stride.yaw) * damp(14, dt)); h.move({ ahead: t > 0.35 && t < 0.8 ? -1.3 : 0, left: 0, strafe: true }, 0.15); if (!thrown && t > 0.6) { thrown = true; this.host.sound('thud', p.position); } }, end: () => { p.posed = null; if (this.stage === 'pull') this.climb(v); } });
    p.posed = () => { const k = pulse(this.t, 0, 0.24, 0.62, 0.86), c = n.humanoid.map.spine3; if (!c) return; const a = c.getWorldPosition(new THREE.Vector3()), me = p.body.feet, w = new THREE.Vector3(a.x - me.x, 0, a.z - me.z).normalize(), l = new THREE.Vector3(w.z, 0, -w.x); bend(h, 0.3 * pulse(this.t, 0, 0.25, 0.4, 0.7)); for (const [s, q] of [['L', 1], ['R', -1]] as const) { armTo(h, s, a.clone().addScaledVector(l, q * 0.13).addScaledVector(w, -0.16).add(new THREE.Vector3(0, 0.05, 0)), l.clone().multiplyScalar(q).add(new THREE.Vector3(0, -0.8, 0)), k); handTo(h, s, w.clone().add(new THREE.Vector3(0, 0.2, 0)), l.clone().multiplyScalar(-q), k); } };
  }
  private eyes(h: Humanoid) { return (h.map.spine3 ?? h.root).getWorldPosition(new THREE.Vector3()); }

  /** Where the feet are and which way they face, between the ground beside the door (0) and the seat (1). */
  private way(v: Vehicle, side: number, u: number, from: THREE.Vector3, yaw0: number, out: THREE.Vector3) {
    const s = v.spec, mid = new THREE.Vector3(side * (s.half[0] + 0.06), (from.y + this.place(v).y - 0.55) / 2, this.place(v).z + 0.04), q = this.place(v), end = new THREE.Vector3(q.x, q.y - 0.55, q.z), a = 0.45; if (u < a) out.lerpVectors(from, mid, soft(u / a) * 0.5 + (u / a) * 0.5); else out.lerpVectors(mid, end, soft((u - a) / (1 - a)) * 0.5 + ((u - a) / (1 - a)) * 0.5);
    const half = -side * 0.75; return u < a ? yaw0 + wrapAngle(half - yaw0) * soft(u / a) : half * (1 - soft((u - a) / (1 - a)));
  }
  private stoop(v: Vehicle) { return v.door ? (v.spec.kind === 'saloon' ? 0.95 : v.spec.kind === 'korope' ? 0.55 : 0.7) : 0.4; }
  private climb(v: Vehicle) {
    const p = this.host.player(), h = p.humanoid; if (v.wrecked) { this.off(); return; } this.stage = 'in'; this.t = 0; this.from.copy(this.local(v, p.body.feet)); this.turn = wrapAngle(h.yaw - v.yaw);
    p.boards(v); p.riding = this.seat >= 0; v.root.add(h.root); h.root.position.copy(this.from); h.yaw = this.turn; h.grounded = false; h.play(this.seat < 0 ? 'Driving_Loop' : 'Sitting_Idle_Loop', 0.5); const s = this.side > 0 ? 'L' : 'R';
    p.posed = () => { const u = this.t / this.dur(v); bend(h, this.stoop(v) * pulse(u, 0.05, 0.42, 0.5, 1)); const k = pulse(u, 0, 0.25, 0.4, 0.75), at = this.world(v, new THREE.Vector3(this.side * (v.spec.half[0] - 0.22), v.spec.roof - 0.12, this.place(v).z - 0.18)); armTo(h, s, at, new THREE.Vector3(0, -1, -0.4).applyQuaternion(v.quaternion), k * (v.door ? 0.7 : 0.9)); }; // a hand on the door frame
  }
  private dur(v: Vehicle) { return v.door ? 0.86 : 0.66; }
  private sit(v: Vehicle) {
    const p = this.host.player(), h = p.humanoid; this.stage = null; this.v = null; h.unseat(); v.sit(h, this.seat, 0); h.melt(0.28); if (this.seat < 0) v.driver = 'player'; this.host.seated(v); p.posed = null;
    if (v.door?.open && this.seat < 0) { // the door is pulled shut from inside
      this.doors.set(v, { wait: 0.16, fast: 1.25 }); let t = 0; const s = this.side > 0 ? 'L' : 'R'; p.posed = (dt) => { t += dt; const d = v.door; if (p.vehicle !== v || !d || t > 0.85) { p.posed = null; return; } armTo(h, s, this.world(v, d.handle(true)), new THREE.Vector3(0, -1, -0.3).applyQuaternion(v.quaternion), pulse(t, 0, 0.14, 0.34, 0.56)); };
    }
  }

  // ---------------------------------------------------------------- out
  /** The lead wants out. A moving vehicle is left at a jump and rolls on by itself; only with a foot on the brake (`slowing`) is it brought to a halt first. */
  leave(v: Vehicle, slowing = false) {
    if (this.stage === 'stop' && this.v === v) { this.stage = null; slowing = false; } // asked twice: no more waiting
    if (this.stage) return; const s = Math.abs(v.speed); if (s > JUMP && !slowing) { this.jump(v); return; }
    this.v = v; this.t = 0; this.side = this.pick(v); if (v.door && this.side === v.spec.exitSide) { while (!v.door.prepare()) { /* a few small steps */ } } this.stage = s > 1.1 ? 'stop' : 'out'; if (this.stage === 'out') this.step1(v);
  }
  private step1(v: Vehicle) {
    const p = this.host.player(), h = p.humanoid; this.stage = 'out'; this.t = 0; if (this.seat < 0) { v.driver = null; v.horn = false; } p.posed = null; this.host.left(v); const q = this.spot(v, this.side, 0.5); this.from.copy(this.local(v, this.world(v, q).setY(this.floor(v, q)))); h.unseat(); h.play('Idle_Loop', 0.62); h.melt(0.25); this.doors.delete(v); const s = this.side > 0 ? 'L' : 'R', door = this.side === v.spec.exitSide ? v.door : null; if (door) this.host.sound('latch', this.world(v, door.handle()));
    p.posed = () => { const u = this.t / (this.dur(v) + 0.12); bend(h, this.stoop(v) * pulse(1 - u, 0.05, 0.42, 0.5, 0.95)); if (door) armTo(h, s, this.world(v, door.handle(true)), new THREE.Vector3(0, -1, -0.3).applyQuaternion(v.quaternion), pulse(this.t, 0, 0.12, 0.3, 0.5)); };
  }
  /** Height of the ground beside the vehicle, from its wheels. */
  private floor(v: Vehicle, at: THREE.Vector3) { const s = v.spec, w = this.world(v, new THREE.Vector3(at.x, s.wheelY - s.suspRest * 0.6 - s.wheels[0].radius, at.z)); return w.y + 0.03; }
  /** Out of a moving vehicle: nobody drives it from now on, and it is not braked. */
  private jump(v: Vehicle, rough = false) {
    this.rough = rough;
    const p = this.host.player(), h = p.humanoid; this.v = v; this.t = 0; this.side = this.pick(v); this.stage = 'leap'; this.sprung = false; if (this.seat < 0) { v.driver = null; v.horn = false; v.coasts = true; } this.host.left(v);
    const door = this.side === v.spec.exitSide ? v.door : null; if (door) { while (!door.prepare()) { /* a few small steps */ } this.doors.delete(v); this.host.sound('latch', this.world(v, door.handle())); }
    h.unseat(); v.root.add(h.root); h.grounded = false; h.play(this.seat < 0 ? 'Driving_Loop' : 'Sitting_Idle_Loop', 0); this.leap(v, 0); // still folded up as on the seat until they are out from under the roof
     const s = this.side > 0 ? 'L' : 'R', far = this.side > 0 ? 'R' : 'L';
    p.posed = () => { // a shoulder and a hand to the door, the other hand pushing off the seat, head down under the roof
      const u = this.t / this.leapTime(v); bend(h, this.stoop(v) * pulse(u, 0, 0.35, 0.62, 1) + 0.35 * soft((u - 0.5) / 0.4));
      if (door) armTo(h, s, this.world(v, door.handle(true)), new THREE.Vector3(0, -1, -0.3).applyQuaternion(v.quaternion), pulse(u, 0, 0.18, 0.45, 0.7));
      armTo(h, far, this.world(v, this.place(v).clone().add(new THREE.Vector3(this.side * 0.12, -0.12, 0.05))), new THREE.Vector3(-this.side, 0.2, -0.5).applyQuaternion(v.quaternion), pulse(u, 0.05, 0.25, 0.42, 0.62));
    };
  }
  /** Somebody has the lead by the collar: out of the seat and onto the road. */
  hauled(v: Vehicle): boolean {
    const p = this.host.player(); if (this.stage || p.vehicle !== v || p.riding || v.wrecked) return false; this.jump(v, true); return true;
  }
  private rough = false;
  private sprung = false;
  private leapTime(v: Vehicle) { return this.rough ? 0.75 : v.door && this.side === v.spec.exitSide ? LEAP : LEAP_OPEN; }
  /** From the seat over the sill and off it, carried along by the vehicle until they let go. */
  private leap(v: Vehicle, dt: number) {
    this.t += dt; const p = this.host.player(), h = p.humanoid, u = clamp(this.t / this.leapTime(v), 0, 1), s = v.spec, side = this.side, q = this.place(v), door = side === s.exitSide ? v.door : null;
    if (door) door.swing(Math.max(door.open, 0.85 * soft(u / 0.45)));
    const off = this.spot(v, side, 0.75), low = this.local(v, this.world(v, off).setY(this.floor(v, off))).y, seat = new THREE.Vector3(q.x, q.y - 0.55, q.z), sill = new THREE.Vector3(side * (s.half[0] + 0.02), Math.max(low + 0.3, q.y - 0.6), q.z + 0.05), end = new THREE.Vector3(off.x, low + 0.24, off.z - 0.1), a = 0.55;
    if (u < a) h.root.position.lerpVectors(seat, sill, soft(u / a)); else { const w = (u - a) / (1 - a); h.root.position.lerpVectors(sill, end, w); h.root.position.y += 0.2 * Math.sin(Math.PI * w); }
    h.yaw = side * (0.95 * soft(u / 0.5) - 0.45 * soft((u - 0.6) / 0.4)); if (u > a && !this.sprung) { this.sprung = true; h.play('Jump_Run', 0.16, { once: true, restart: true, speed: 1.2 }); }
    if (u >= 1) this.letGo(v, this.world(v, end));
  }
  /** In the air, as fast as the vehicle was going: what becomes of them depends on that. */
  private letGo(v: Vehicle, at: THREE.Vector3) {
    const p = this.host.player(), h = p.humanoid, out = new THREE.Vector3(this.side, 0, 0).applyQuaternion(v.quaternion), go = v.velocity.setY(0), speed = go.length(); // nobody is left to shut the door: it stays open until somebody gets in again
    go.multiplyScalar(0.94).addScaledVector(out, 2.4); p.posed = null; this.stage = null; this.v = null; this.seat = -1; p.alights(at, Math.atan2(go.x, go.z), this.host.scene(), go); p.takeDamage(scrape(speed)); h.melt(0.14);
    if (this.rough) { this.rough = false; p.takeDamage(4); h.update(0); p.ragdoll(out.clone().multiplyScalar(2.2), new THREE.Vector3(out.x * 40, 8, out.z * 40)); this.host.landed?.(4); return; }
    if (p.health <= 0 || speed > ROLL) { h.update(0); p.ragdoll(go, new THREE.Vector3(out.x * 30, 60, out.z * 30)); } else if (speed > RUN) p.dive(go); else h.move({ ahead: go.length(), left: 0 }, 0.14);
    this.host.landed?.(speed);
  }

  /** Somebody else gets out: pulled, or by themselves with their hands up. */
  private step(n: NPC, v: Vehicle, dur: number, side: number, hands: boolean, then: () => void, wait = 0) {
    const h = n.humanoid; n.state = 'held'; n.body.setEnabled(false); if (h.root.parent !== v.root) { v.root.add(h.root); h.root.position.copy(v.spec.seat).y -= 0.55; h.yaw = 0; } const q = this.spot(v, side, 0.85); q.z = v.spec.seat.z + (hands ? -0.3 : -0.1); q.y = this.local(v, this.world(v, q).setY(this.floor(v, q))).y; this.leaving.push({ n, v, t: -wait * 0.35, dur, side, hands, then, from: q });
  }
  /** Gets out unasked, or (`back`) in again; `then` when they stand, or sit. */
  alights(n: NPC, v: Vehicle, then: () => void, back = false) {
    const side = v.spec.exitSide; if (v.door) { while (!v.door.prepare()) { /* in small steps */ } this.host.sound('latch', this.world(v, v.door.handle())); this.doors.set(v, { wait: back ? 1.0 : 1.5, fast: 1 }); }
    if (back) { n.state = 'held'; n.body.setEnabled(false); n.humanoid.root.updateMatrixWorld(true); const at = this.local(v, n.body.feet), yaw = wrapAngle(n.humanoid.yaw - v.yaw); v.root.add(n.humanoid.root); n.humanoid.root.position.copy(at); n.humanoid.yaw = yaw; this.leaving.push({ n, v, t: 0, dur: 0.95, side, hands: true, calm: true, back: true, then, from: at }); return; }
    this.step(n, v, 1.05, side, true, then); this.leaving[this.leaving.length - 1].calm = true;
  }
  /** Held up: out with the hands in the air. */
  surrender(n: NPC, v: Vehicle, then: () => void) { const side = this.pick(v); if (side === v.spec.exitSide && v.door) { while (!v.door.prepare()) { /* in small steps */ } this.host.sound('latch', this.world(v, v.door.handle())); this.doors.set(v, { wait: 3, fast: 0.7 }); } this.step(n, v, 1.05, side, true, then); }

  // ---------------------------------------------------------------- every step
  update(dt: number, brake: (v: Vehicle) => void) {
    const p = this.host.player(), v = this.v;
    if (v && this.stage) {
      if (this.stage === 'walk') { if (v.wrecked || !p.onFoot || !p.errand) { if (this.stage === 'walk') this.off(); } else if (this.side === v.spec.exitSide && ((this.t += dt) * 30) % 1 < 0.5) v.door?.prepare(); }
      else if (this.stage === 'open' || this.stage === 'pull') { if (p.busy !== 'other' || !p.onFoot) { p.posed = null; this.off(); } }
      else if (p.vehicle !== v) { p.posed = null; this.stage = null; this.v = null; } // blown up, or carried off by the story
      else if (this.stage === 'in') { this.t += dt; const h = p.humanoid, u = clamp(this.t / this.dur(v), 0, 1); h.yaw = this.way(v, this.side, u, this.from, this.turn, h.root.position); if (u >= 1) this.sit(v); }
      else if (this.stage === 'stop') { this.t += dt; brake(v); if (Math.abs(v.speed) < 1.1) this.step1(v); else if (this.t > 7) { this.stage = null; this.leave(v); } }
      else if (this.stage === 'leap') this.leap(v, dt);
      else if (this.stage === 'out') {
        this.t += dt; const h = p.humanoid, d = this.dur(v) + 0.12, u = clamp((this.t - 0.16) / (d - 0.16), 0, 1), door = this.side === v.spec.exitSide ? v.door : null, face = this.side * 1.15; if (door) door.swing(Math.max(door.open, soft(this.t / 0.34)));
        h.yaw = this.way(v, this.side, 1 - u, this.from, face, h.root.position); if (this.t >= d) { p.posed = null; const at = this.world(v, this.from); p.alights(at, v.yaw + face, this.host.scene()); h.move({ ahead: 0, left: 0 }, 0.2); this.stage = null; this.v = null; this.seat = -1; if (door) { this.doors.set(v, { wait: 0.22, fast: 1 }); this.pushShut(v); } }
      }
    }
    for (const [car, d] of this.doors) { const door = car.door; if (!door || !door.open) { this.doors.delete(car); continue; } if (this.v === car && this.stage && this.stage !== 'walk') continue; if ((d.wait -= dt) > 0) continue; const to = door.open - dt * 2.6 * d.fast * (0.45 + 0.9 * (1 - door.open)); door.swing(to); if (door.open === 0) { this.host.sound('thud', this.world(car, door.handle())); this.doors.delete(car); } }
    for (const l of [...this.leaving]) this.goes(l, dt);
  }
  /** Out and standing: a hand gives the door a push, if the lead stays for it. */
  private pushShut(v: Vehicle) {
    const p = this.host.player(), h = p.humanoid, s = this.side > 0 ? 'L' : 'R'; let t = 0; p.posed = (dt) => { t += dt; const d = v.door; if (!d || t > 0.75 || !p.onFoot || p.speed > 0.6 || p.busy) { p.posed = null; return; } const out = new THREE.Vector3(this.side, 0, 0).applyQuaternion(v.quaternion); armTo(h, s, this.world(v, d.handle()).addScaledVector(out, 0.05), new THREE.Vector3(0, -1, 0).addScaledVector(out, 0.4), pulse(t, 0.02, 0.22, 0.42, 0.7) * 0.85); };
  }
  private goes(l: (typeof this.leaving)[number], dt: number) {
    const { n, v } = l, h = n.humanoid, end = () => { this.leaving.splice(this.leaving.indexOf(l), 1); }; if (n.state !== 'held') { end(); return; } const was = l.t; l.t += dt;
    if (was < 0.0 && l.t < 0) { h.update(dt); return; } if (h.seated) { h.unseat(); h.play('Idle_Loop', l.dur * 0.6); h.melt(0.2); }
    const u = clamp(l.t / l.dur, 0, 1), door = l.side === v.spec.exitSide ? v.door : null; if (l.hands && door) door.swing(Math.max(door.open, soft(l.t / 0.35)));
    h.yaw = this.way(v, l.side, l.back ? u : 1 - u, l.from, l.side * (l.back ? -1.4 : l.hands ? 1.3 : 1.7), h.root.position); h.update(dt); bend(h, l.hands ? this.stoop(v) * 0.9 * pulse(1 - u, 0.05, 0.42, 0.5, 0.95) : 0.75 * soft(u / 0.35));
    if (l.hands && !l.calm) { const head = (h.map.head ?? h.root).getWorldPosition(new THREE.Vector3()), k = pulse(u, 0.35, 0.8, 2, 3), x = new THREE.Vector3(1, 0, 0).applyQuaternion(h.root.getWorldQuaternion(new THREE.Quaternion())); for (const [s, q] of [['L', 1], ['R', -1]] as const) armTo(h, s, head.clone().addScaledVector(x, q * 0.27).add(new THREE.Vector3(0, 0.16, 0)), x.clone().multiplyScalar(q).add(new THREE.Vector3(0, -0.4, 0)), k); }
    if (u < 1) return; end(); if (l.back) { l.then(); return; } const at = this.world(v, l.from), yaw = v.yaw + h.yaw; h.root.updateMatrixWorld(true); this.host.scene().add(h.root); h.yaw = yaw; h.root.rotation.set(0, yaw, 0); h.root.position.copy(at); n.body.setEnabled(true); n.body.teleport(at); n.state = 'idle'; l.then();
  }
  /** Forget everything (a scene begins, or the game is loaded). */
  clear() { this.stage = null; this.v = null; this.seat = -1; const p = this.host.player(); if (p) { p.posed = null; p.errand = null; } for (const v of this.doors.keys()) v.door?.shut(); this.doors.clear(); for (const l of [...this.leaving]) l.t = l.dur; }
}
