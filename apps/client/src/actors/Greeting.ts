import * as THREE from 'three';
import { clamp, wrapAngle } from '../core/math';
import { solveLimb } from '../anim/Restyle';
import type { Humanoid } from './Humanoid';

export type GreetingKind = 'dap' | 'hug';
/** What can be heard: palms meeting, a pat on the back, fingers snapping. */
export type GreetingSound = 'slap' | 'pat' | 'snap';
type K = [t: number, v: number];

/**
 * Two people greeting each other. A dap: eyes meet, the right hands swing back, slap and clasp, they pull each other in for a
 * short half hug with a pat on the back, and the hands part with a snap of the fingers. A hug between friends: arms open,
 * one arm over and one under, hands on the upper back, a little sway and a pat, and a step back; never longer than about a
 * second and a half (docs/MOVEMENT.md has the sources). Both are played on the two bodies at once, so the hands really meet.
 */
const SCORE: Record<GreetingKind, { dur: number; /** metres between them */ gap: K[]; /** the right hand's part: 0 at rest, 1 where it belongs */ right: K[]; left: K[]; /** chest towards chest: 0 upright, 1 meeting */ lean: K[]; /** spine to spine, then (m) */ chest: number; turn: K[]; sounds: [number, GreetingSound][] }> = {
  dap: { dur: 2.45, chest: 0.43, gap: [[0, 1.1], [0.5, 0.94], [0.72, 0.92], [1.05, 0.33], [1.42, 0.33], [1.8, 0.86], [2.45, 1.0]], right: [[0.05, 0], [0.3, 1], [2.02, 1], [2.38, 0]], left: [[0.82, 0], [1.08, 1], [1.42, 1], [1.72, 0]], lean: [[0.7, 0], [1.05, 1], [1.42, 1], [1.75, 0]], turn: [[0.05, 0], [0.32, -0.32], [0.6, 0.16], [1.05, 0.34], [1.42, 0.34], [1.8, 0.05], [2.3, 0]], sounds: [[0.6, 'slap'], [1.16, 'pat'], [1.34, 'pat'], [1.98, 'snap']] },
  hug: { dur: 2.9, chest: 0.3, gap: [[0, 1.15], [0.5, 1.0], [1.0, 0.36], [2.0, 0.36], [2.5, 0.88], [2.9, 1.0]], right: [[0.12, 0], [0.45, 1], [2.2, 1], [2.62, 0]], left: [[0.15, 0], [0.48, 1], [2.2, 1], [2.62, 0]], lean: [[0.6, 0], [1.0, 1], [2.0, 1], [2.4, 0]], turn: [[0, 0]], sounds: [[1.35, 'pat'], [1.58, 'pat']] },
};
/** The value of a line of points at time t, eased in and out of each. */
export function line(k: K[], t: number) { if (t <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (t < k[i][0]) { const u = (t - k[i - 1][0]) / (k[i][0] - k[i - 1][0]); return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * u * u * (3 - 2 * u); } return k[k.length - 1][1]; }

const UP = new THREE.Vector3(0, 1, 0);
/** from how far apart (m) a greeting can begin */
const NEAR = 1.3;
export class Greeting {
  t = 0; done = false; private up = 0;
  readonly dur: number;
  private from: [THREE.Vector3, THREE.Vector3]; private yaws: [number, number]; private start: number; private heard = 0;
  private spots: [THREE.Vector3, THREE.Vector3] = [new THREE.Vector3(), new THREE.Vector3()]; private last = 0;

  /** `share`: how much of the way the first one walks (1: the second keeps their place). */
  constructor(readonly a: Humanoid, readonly b: Humanoid, readonly kind: GreetingKind, private share = 0.5, private sound?: (s: GreetingSound, at: THREE.Vector3) => void) {
    this.dur = SCORE[kind].dur; this.from = [a.root.position.clone(), b.root.position.clone()]; this.yaws = [a.yaw, b.yaw]; this.start = Math.max(0.4, Math.hypot(this.from[0].x - this.from[1].x, this.from[0].z - this.from[1].z)); this.last = this.start; this.step(0);
  }
  /** Where each of them stands now, and which way they face. */
  spot(i: 0 | 1) { return this.spots[i]; }
  yaw(i: 0 | 1) { const to = Math.atan2(this.from[1 - i].x - this.from[i].x, this.from[1 - i].z - this.from[i].z), k = clamp((this.t + this.up) / 0.35, 0, 1); return this.yaws[i] + wrapAngle(to - this.yaws[i]) * k * k * (3 - 2 * k); }

  /** Too far apart for it yet: they walk up to each other first. */
  private come(dt: number) {
    const way = this.from[1].clone().sub(this.from[0]).setY(0).normalize(), go = Math.min(this.start - NEAR + 1e-4, 1.7 * dt); this.start -= go; this.last = this.start; this.up += dt;
    this.from[0].addScaledVector(way, go * this.share); this.from[1].addScaledVector(way, -go * (1 - this.share)); this.spots[0].copy(this.from[0]); this.spots[1].copy(this.from[1]);
    for (const [i, h] of [this.a, this.b].entries()) { h.yaw = this.yaw(i as 0 | 1); h.gaze.to = (i ? this.a : this.b).root.position.clone().setY(this.from[i].y + 1.55); h.move({ ahead: 1.7 * (i ? 1 - this.share : this.share), left: 0 }, 0.2); }
  }
  /** Before the bodies are posed: time goes on, they step in or back. Returns false once it is over. */
  step(dt: number) {
    const s = SCORE[this.kind]; if (this.start > NEAR) { this.come(dt); return true; }
    this.t += dt; const t = this.t; if (t >= this.dur) this.done = true;
    const k = clamp(t / 0.5, 0, 1), gap = this.start + (line(s.gap, t) - this.start) * k * k * (3 - 2 * k), way = this.from[1].clone().sub(this.from[0]).setY(0).normalize(), side = new THREE.Vector3(way.z, 0, -way.x), close = clamp((0.95 - gap) / 0.5, 0, 1) * (this.kind === 'hug' ? 0.075 : 0.13), moved = this.start - gap;
    this.spots[0].copy(this.from[0]).addScaledVector(way, moved * this.share).addScaledVector(side, close * 1); this.spots[1].copy(this.from[1]).addScaledVector(way, -moved * (1 - this.share)).addScaledVector(side, -close); // each a little to one side, so that the heads pass
    if (dt > 0) { const v = (this.last - gap) / dt; for (const [i, h] of [this.a, this.b].entries()) { const share = i ? 1 - this.share : this.share; h.yaw = this.yaw(i as 0 | 1); h.move({ ahead: v * share, left: 0, strafe: true }, 0.2); } } this.last = gap;
    while (this.heard < s.sounds.length && t >= s.sounds[this.heard][0]) { this.sound?.(s.sounds[this.heard][1], this.spots[0].clone().lerp(this.spots[1], 0.5).setY(this.spots[0].y + 1.2)); this.heard++; }
    return !this.done;
  }

  /** After both bodies are posed: the arms. */
  pose() {
    const s = SCORE[this.kind], t = this.t, right = line(s.right, t), left = line(s.left, t), lean = line(s.lean, t), turn = line(s.turn, t);
    for (const [h, o] of [[this.a, this.b], [this.b, this.a]] as const) { // eyes on each other, until they are close: then they look past the other's shoulder
      const past = clamp((0.72 - this.last) / 0.22, 0, 1), side = new THREE.Vector3(Math.cos(h.yaw), 0, -Math.sin(h.yaw)), on = new THREE.Vector3(Math.sin(h.yaw), 0, Math.cos(h.yaw));
      h.gaze.to = (o.map.head ?? o.root).getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.05, 0)).addScaledVector(side, 0.5 * past).addScaledVector(on, 0.9 * past); this.bend(h, 0, turn); }
    // they lean in from the hips until the chests are as close as they should be: people stand and are built differently
    if (lean > 0.001) for (let k = 0; k < 2; k++) { const [p, q] = [this.a, this.b].map((h) => (h.map.spine3 ?? h.root).getWorldPosition(new THREE.Vector3())), way = this.from[1].clone().sub(this.from[0]).setY(0).normalize(), over = q.sub(p).dot(way) - s.chest * (this.a.model.scale.y + this.b.model.scale.y) / 2; const each = clamp(over / 2 / 0.4, -0.1, 0.34) * lean; for (const h of [this.a, this.b]) this.bend(h, each, 0); if (lean < 0.999) break; }
    const at = (h: Humanoid, x: number, y: number, z: number) => { const k = h.model.scale.y, c = Math.cos(h.yaw), n = Math.sin(h.yaw); return new THREE.Vector3(h.root.position.x + c * x + n * z, h.root.position.y + y * k, h.root.position.z - n * x + c * z); }, dir = (h: Humanoid, x: number, y: number, z: number) => new THREE.Vector3(Math.cos(h.yaw) * x + Math.sin(h.yaw) * z, y, Math.cos(h.yaw) * z - Math.sin(h.yaw) * x);
    const { a, b } = this;
    /** A place on somebody's back as they stand now: `x` to their left, `u` of the way from hips to neck, `off` clear of the cloth. */
    const back = (h: Humanoid, x: number, u: number, off = 0) => { const k = h.model.scale.y, p = (h.map.hips ?? h.root).getWorldPosition(new THREE.Vector3()).lerp((h.map.neck ?? h.root).getWorldPosition(new THREE.Vector3()), u); return p.add(dir(h, x * k, 0, -(0.147 + off) * k)); };
    if (this.kind === 'dap') {
      // the two right hands: back and up, then together in the middle, up between the chests, and apart with a snap
      const mid = at(a, 0, 1, 0).lerp(at(b, 0, 1, 0), 0.5); mid.y = a.root.position.y + (t < 0.6 ? 1.16 : t < 1.05 ? 1.16 + 0.14 * (t - 0.6) / 0.45 : t < 1.45 ? 1.3 : 1.3 - 0.16 * clamp((t - 1.45) / 0.45, 0, 1)) * (a.model.scale.y + b.model.scale.y) / 2;
      const swing = clamp((t - 0.34) / 0.26, 0, 1), met = swing * swing * (3 - 2 * swing), part = clamp((t - 1.96) / 0.22, 0, 1);
      for (const [h, o] of [[a, b], [b, a]] as const) {
        const own = h.build?.handR?.length ?? 0.17, wound = at(h, -0.36, 1.32, 0.06), palm = mid.clone().addScaledVector(dir(h, 0, 0, 1), -own * 0.52 - part * 0.12 + (t < 0.72 ? 0 : 0.012)).add(dir(h, -0.012, t < 0.72 ? 0 : -0.01, 0));
        const to = wound.lerp(palm, met); this.arm(h, 'R', to, dir(h, -0.8, -0.9, -0.25), right); this.hand(h, 'R', dir(h, 0.12, t < 0.72 ? 0.15 : 0.45 * (1 - part), 1), dir(h, 1, 0.1, 0.05), right * met);
        if (left > 0.01) { const pat = Math.max(0, Math.sin((t - 1.02) * Math.PI / 0.18)) * 0.05 * (t < 1.42 ? 1 : 0); this.arm(h, 'L', back(o, -0.09, 0.68, pat), dir(h, 1, -0.1, 0.1), left); this.hand(h, 'L', dir(h, -0.95, 0.3, 0.12), dir(h, -0.1, 0, -1), left); }
      }
    } else {
      const shut = clamp((t - 0.55) / 0.42, 0, 1), k = shut * shut * (3 - 2 * shut), sway = Math.sin((t - 1) * 3.2) * 0.02 * k * (t < 2.1 ? 1 : 0);
      for (const [h, o] of [[a, b], [b, a]] as const) { // the right arm over the other's shoulder, the left one under their arm; both hands high on the back
        const pat = Math.max(0, Math.sin((t - 1.26) * Math.PI / 0.23)) * 0.045 * (t > 1.26 && t < 1.72 ? 1 : 0), open = (x: number, y: number) => at(h, x, y, 0.36);
        this.arm(h, 'R', open(-0.4, 1.28).lerp(back(o, 0.085 + sway, 0.8, pat), k), dir(h, -0.9, 0.5, 0.1), right); this.arm(h, 'L', open(0.4, 1.12).lerp(back(o, -0.085 + sway, 0.5), k), dir(h, 1, -0.25, 0.1), left);
        this.hand(h, 'R', dir(h, 0.85, -0.45, 0.1).lerp(dir(h, 0.1, 0.1, 1), 1 - k), dir(h, 0.1, -0.1, -1).lerp(dir(h, 0.8, 0, 0.4), 1 - k), right); this.hand(h, 'L', dir(h, -0.95, 0.15, 0.1).lerp(dir(h, -0.1, 0.1, 1), 1 - k), dir(h, -0.1, 0, -1).lerp(dir(h, -0.8, 0, 0.4), 1 - k), left);
      }
    }
  }

  private bend(h: Humanoid, lean: number, turn: number) {
    const q = new THREE.Quaternion(), root = h.root.getWorldQuaternion(new THREE.Quaternion());
    for (const [s, k] of [['spine1', 0.6], ['spine2', 0.3], ['spine3', 0.1]] as const) { const b = h.map[s]; if (!b) continue; b.updateWorldMatrix(true, false); const p = b.parent!.getWorldQuaternion(q).invert().multiply(root); b.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0).applyQuaternion(p), lean * k)).premultiply(new THREE.Quaternion().setFromAxisAngle(UP.clone().applyQuaternion(p), turn * k)); }
    h.root.updateMatrixWorld(true);
  }
  private arm(h: Humanoid, s: 'L' | 'R', to: THREE.Vector3, elbow: THREE.Vector3, k: number) {
    const up = h.map[`upperarm${s}`], fore = h.map[`forearm${s}`], hand = h.map[`hand${s}`]; if (!up || !fore || !hand || k < 0.01) return; const was = [up.quaternion.clone(), fore.quaternion.clone()]; solveLimb(up, fore, hand, to, elbow);
    up.quaternion.copy(was[0].slerp(up.quaternion, k)); fore.quaternion.copy(was[1].slerp(fore.quaternion, k)); up.updateMatrixWorld(true);
  }
  /** Turns a hand so that its fingers and its palm point the ways given. */
  private hand(h: Humanoid, s: 'L' | 'R', finger: THREE.Vector3, palm: THREE.Vector3, k: number) {
    const b = h.map[`hand${s}`], m = h.build?.[`hand${s}`]; if (!b || !m || k < 0.01) return; const basis = (f: THREE.Vector3, p: THREE.Vector3) => { const z = f.clone().normalize(), y = p.clone().addScaledVector(z, -p.dot(z)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z)); };
    const want = basis(finger, palm).multiply(basis(m.finger, m.palm).invert()), own = b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(want); b.quaternion.slerp(own, k); b.updateMatrixWorld(true);
  }
}
