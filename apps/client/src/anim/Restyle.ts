import * as THREE from 'three';
import type { Slot, SlotMap } from './Retarget';
import type { Step } from './Gait';

/**
 * Gives a character their own body language from the shared animation library.
 *
 * A Pose starts from a library clip and adjusts it: turn a bone, swing it more or less, shift the hips, put a
 * hand somewhere. Feet stay where the clip put them (the legs are solved to reach), so a hip sway or a
 * weight shift does not make anyone skate. A Move strings poses together into a new one-shot clip.
 *
 * Axes are the character's own, facing +Z: x+ leans forward (and swings a hanging arm back), y+ turns to
 * their left, z+ tips toward their right (and lifts the left arm outwards).
 */
export type V3 = [number, number, number];
export interface Reach {
  /** wrist position in metres from the `from` bone; turns with that bone but stays upright (only the head's also tips) */
  to: V3; from: Slot;
  /** measure `to` from the way the character faces, however far the body is twisted */
  ahead?: boolean;
  /** which way the elbow points */
  elbow: V3;
  /** extra turn of the hand, degrees */
  hand?: V3;
}
export interface Pose {
  from: string;
  /** degrees to add to a bone */
  turn?: Partial<Record<Slot, V3>>;
  /** how much of the clip's own motion a bone keeps: 1 = as is, 0 = still, 1.5 = half as much again */
  swing?: Partial<Record<Slot, number>>;
  /** metres to move the hips */
  shift?: V3;
  /** metres (x, z) to move a planted foot, and degrees to turn it out */
  step?: { L?: V3; R?: V3 };
  reach?: { L?: Reach; R?: Reach };
  /** For gaits. Pelvis motion in time with the steps: degrees it tips up over, and turns with, the standing leg; metres it moves over it. */
  sway?: { roll: number; yaw: number; side: number };
  /** For gaits. Step length and the width between the feet, as a share of the clip's own. */
  stride?: number; width?: number;
}
export interface Key extends Pose {
  /** seconds into the move */
  t: number;
  /** time in the source clip; `run` keeps that clip playing instead of holding one frame */
  at?: number; run?: boolean;
}
export interface Move { keys: Key[] }

const RAD = Math.PI / 180, FPS = 30;
const LEG = /^(thigh|shin|foot|toe)/;
const wp = (o: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
const wq = (o: THREE.Object3D) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(o.matrixWorld));
const euler = (v: V3) => new THREE.Quaternion().setFromEuler(new THREE.Euler(v[0] * RAD, v[1] * RAD, v[2] * RAD, 'YXZ'));

function turnWorld(b: THREE.Object3D, by: THREE.Quaternion) {
  const p = wq(b.parent!);
  b.quaternion.premultiply(p.clone().invert().multiply(by).multiply(p));
  b.updateMatrixWorld(true);
}

/** Bend root–mid–tip so the tip lands on `target`, with the middle joint pointing toward `pole`. */
export function solveLimb(root: THREE.Object3D, mid: THREE.Object3D, tip: THREE.Object3D, target: THREE.Vector3, pole: THREE.Vector3) {
  const a = wp(root), l1 = a.distanceTo(wp(mid)), l2 = wp(mid).distanceTo(wp(tip));
  const to = target.clone().sub(a), d = THREE.MathUtils.clamp(to.length(), Math.abs(l1 - l2) + 1e-4, (l1 + l2) * 0.9995);
  const dir = to.normalize(), side = pole.clone().addScaledVector(dir, -pole.dot(dir));
  if (side.lengthSq() < 1e-8) return;
  side.normalize();
  const cos = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), along = l1 * cos, out = l1 * Math.sqrt(Math.max(0, 1 - cos * cos));
  const knee = a.clone().addScaledVector(dir, along).addScaledVector(side, out);
  const aim = (b: THREE.Object3D, child: THREE.Object3D, at: THREE.Vector3) => {
    const o = wp(b); turnWorld(b, new THREE.Quaternion().setFromUnitVectors(wp(child).sub(o).normalize(), at.clone().sub(o).normalize()));
  };
  aim(root, mid, knee);
  aim(mid, tip, a.clone().addScaledVector(dir, d));
}

interface Frame { q: THREE.Quaternion[]; hips: THREE.Vector3 }

export class Restyler {
  private slots: Slot[];
  private bones: THREE.Bone[];
  private rest = new Map<THREE.Object3D, THREE.Quaternion>();
  private start: Frame;
  private clips: Map<string, THREE.AnimationClip>;
  private phases = new Map<string, number>();
  private means = new Map<string, THREE.Quaternion[]>();

  /** `model` must be in its bind pose; it is returned to it by done(). */
  constructor(private model: THREE.Object3D, private map: SlotMap, clips: THREE.AnimationClip[]) {
    this.clips = new Map(clips.map((c) => [c.name, c]));
    model.updateMatrixWorld(true);
    // parents before children, so each turn is made in an already-posed parent
    const depth = (o: THREE.Object3D) => { let n = 0; for (let p = o.parent; p; p = p.parent) n++; return n; };
    this.slots = (Object.keys(map) as Slot[]).sort((a, b) => depth(map[a]!) - depth(map[b]!));
    this.bones = this.slots.map((s) => map[s]!);
    for (const b of this.bones) { this.rest.set(b, wq(b)); if (!this.rest.has(b.parent!)) this.rest.set(b.parent!, wq(b.parent!)); }
    this.start = { q: this.bones.map((b) => b.quaternion.clone()), hips: map.hips!.position.clone() };
  }

  done() { this.set(this.start); }

  private set(f: Frame) {
    this.bones.forEach((b, i) => b.quaternion.copy(f.q[i]));
    this.map.hips!.position.copy(f.hips);
    this.model.updateMatrixWorld(true);
  }

  private sample(name: string, t: number): Frame {
    const c = this.clips.get(name); if (!c) throw new Error(`no clip ${name}`);
    const time = c.duration ? ((t % c.duration) + c.duration) % c.duration : 0;
    const at = (track: string) => {
      const k = c.tracks.find((x) => x.name === track); if (!k) return null;
      const n = k.getValueSize(), i = (k as any).createInterpolant(new Float32Array(n));
      return Array.from(i.evaluate(time) as ArrayLike<number>);
    };
    return {
      q: this.bones.map((b, i) => { const v = at(`${b.name}.quaternion`); return v ? new THREE.Quaternion().fromArray(v).normalize() : this.start.q[i].clone(); }),
      hips: new THREE.Vector3().fromArray(at(`${this.map.hips!.name}.position`) ?? this.start.hips.toArray()),
    };
  }

  /** Average rotation of every bone over a clip: the pose its motion swings around. */
  private mean(name: string) {
    let m = this.means.get(name);
    if (!m) {
      const sum = this.bones.map(() => new THREE.Vector4()), n = 24, d = this.clips.get(name)!.duration;
      let first: Frame | undefined;
      for (let k = 0; k < n; k++) {
        const f = this.sample(name, (k / n) * d); first ??= f;
        f.q.forEach((q, i) => { const s = q.dot(first!.q[i]) < 0 ? -1 : 1; sum[i].add(new THREE.Vector4(q.x * s, q.y * s, q.z * s, q.w * s)); });
      }
      m = sum.map((v) => new THREE.Quaternion(v.x, v.y, v.z, v.w).normalize());
      this.means.set(name, m);
    }
    return m;
  }

  /** Where in the cycle the left foot is furthest ahead of the right (radians, first harmonic). */
  private phase(name: string) {
    let v = this.phases.get(name);
    if (v === undefined) {
      const L = this.map.footL, R = this.map.footR, d = this.clips.get(name)!.duration; let c = 0, s = 0;
      if (L && R) for (let k = 0; k < 24; k++) { this.set(this.sample(name, (k / 24) * d)); const a = (k / 24) * 2 * Math.PI, z = wp(L).z - wp(R).z; c += z * Math.cos(a); s += z * Math.sin(a); }
      this.phases.set(name, v = Math.atan2(s, c));
    }
    return v;
  }

  private frame(p: Pose, t: number): Frame {
    const { map } = this, base = this.sample(p.from, t);
    this.set(base);
    const feet = (['L', 'R'] as const).map((s) => {
      const thigh = map[`thigh${s}`], shin = map[`shin${s}`], foot = map[`foot${s}`]; if (!thigh || !shin || !foot) return null;
      const knee = wp(shin).sub(wp(thigh).add(wp(foot)).multiplyScalar(0.5)), ahead = new THREE.Vector3(0, 0, 0.08).applyQuaternion(wq(thigh).multiply(this.rest.get(thigh)!.clone().invert()));
      return { thigh, shin, foot, at: wp(foot), rot: wq(foot), knee: knee.add(ahead), step: p.step?.[s] };
    });
    const mean = p.swing ? this.mean(p.from) : null;
    const add = (s: Slot) => {
      const v = p.turn?.[s], b = map[s]!; if (!v) return;
      const pr = this.rest.get(b.parent!)!;
      b.quaternion.premultiply(pr.clone().invert().multiply(euler(v)).multiply(pr));
    };
    this.slots.forEach((s, i) => {
      const k = p.swing?.[s];
      if (k !== undefined && mean) {
        const d = mean[i].clone().invert().multiply(this.bones[i].quaternion); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w);
        const half = Math.acos(Math.min(1, d.w)), sin = Math.sin(half);
        if (sin > 1e-5) { const f = Math.sin(half * k) / sin; d.set(d.x * f, d.y * f, d.z * f, Math.cos(half * k)); }
        this.bones[i].quaternion.copy(mean[i]).multiply(d);
      }
      if (!LEG.test(s)) add(s);
    });
    const move = new THREE.Vector3(...(p.shift ?? [0, 0, 0]));
    if (p.sway) {
      // +1 in the middle of the left leg's stance, -1 in the middle of the right's; `lead` is +1 with the left foot forward
      const w = (2 * Math.PI * t) / this.clips.get(p.from)!.duration - this.phase(p.from), stance = Math.sin(w), lead = Math.cos(w);
      const tip = p.sway.roll * stance, turn = -p.sway.yaw * lead, hr = this.rest.get(map.hips!.parent!)!, sr = this.rest.get(map.hips!)!;
      map.hips!.quaternion.premultiply(hr.clone().invert().multiply(euler([0, turn, tip])).multiply(hr));
      // the chest stays level and faces ahead, turning a little against the hips
      map.spine1?.quaternion.premultiply(sr.clone().invert().multiply(euler([0, -turn * 1.4, -tip * 1.1])).multiply(sr));
      move.x += p.sway.side * stance;
    }
    if (p.shift || p.sway) { const h = map.hips!; h.parent!.worldToLocal(h.position.copy(h.parent!.localToWorld(h.position.clone())).add(move)); }
    this.model.updateMatrixWorld(true);
    if (p.shift || p.step || p.sway || p.stride || p.width || p.turn?.hips || p.swing?.hips !== undefined) {
      for (const f of feet) {
        if (!f) continue;
        const mid = wp(map.hips!); f.at.z = mid.z + (f.at.z - mid.z) * (p.stride ?? 1); f.at.x *= p.width ?? 1;
        if (f.step) f.at.add(new THREE.Vector3(f.step[0], 0, f.step[1]));
        solveLimb(f.thigh, f.shin, f.foot, f.at, f.knee);
        const rot = f.rot; if (f.step) rot.premultiply(euler([0, f.step[2], 0]));
        f.foot.quaternion.copy(wq(f.foot.parent!).invert().multiply(rot));
      }
    }
    for (const s of this.slots) if (LEG.test(s)) add(s);
    this.model.updateMatrixWorld(true);
    for (const s of ['L', 'R'] as const) {
      const r = p.reach?.[s], up = map[`upperarm${s}`], fore = map[`forearm${s}`], hand = map[`hand${s}`], from = r && map[r.from];
      if (!r || !up || !fore || !hand || !from) continue;
      const axes = wq(from).multiply(this.rest.get(from)!.clone().invert());
      if (r.ahead) axes.identity();
      else if (r.from !== 'head') { const f = new THREE.Vector3(0, 0, 1).applyQuaternion(axes); axes.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(f.x, f.z)); }
      const target = new THREE.Vector3(...r.to).applyQuaternion(axes).add(wp(from));
      solveLimb(up, fore, hand, target, new THREE.Vector3(...r.elbow).applyQuaternion(axes));
      if (r.hand) { const pr = this.rest.get(hand.parent!)!; hand.quaternion.premultiply(pr.clone().invert().multiply(euler(r.hand)).multiply(pr)); }
    }
    return { q: this.bones.map((b) => b.quaternion.clone()), hips: map.hips!.position.clone() };
  }

  private bake(name: string, duration: number, at: (t: number) => Frame) {
    const n = Math.max(2, Math.round(duration * FPS) + 1), times = new Float32Array(n), hips = new Float32Array(n * 3);
    const q = this.bones.map(() => new Float32Array(n * 4)), last = this.bones.map(() => null as THREE.Quaternion | null);
    for (let f = 0; f < n; f++) {
      const t = times[f] = (f / (n - 1)) * duration, fr = at(Math.min(t, duration - 1e-4));
      fr.q.forEach((v, i) => { if (last[i] && last[i]!.dot(v) < 0) v.set(-v.x, -v.y, -v.z, -v.w); last[i] = v; v.toArray(q[i], f * 4); });
      fr.hips.toArray(hips, f * 3);
    }
    const tracks: THREE.KeyframeTrack[] = this.bones.map((b, i) => new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, times as any, q[i] as any));
    tracks.push(new THREE.VectorKeyframeTrack(`${this.map.hips!.name}.position`, times as any, hips as any));
    const c = new THREE.AnimationClip(name, duration, tracks);
    this.clips.set(name, c); this.means.delete(name); this.phases.delete(name);
    return c;
  }

  /** The whole of a library clip, in this character's manner. Later poses and moves build on the result. */
  restyle(name: string, pose: Pose) { return this.bake(name, this.clips.get(pose.from)!.duration, (t) => this.frame(pose, t)); }

  move(name: string, m: Move) {
    const ks = m.keys;
    return this.bake(name, ks[ks.length - 1].t, (t) => {
      let i = 0; while (i < ks.length - 2 && t >= ks[i + 1].t) i++;
      const a = ks[i], b = ks[i + 1], u = THREE.MathUtils.smoothstep(t, a.t, b.t);
      const at = (k: Key) => this.frame(k, (k.at ?? 0) + (k.run ? t - k.t : 0));
      const fa = at(a), fb = at(b);
      return { q: fa.q.map((q, j) => q.clone().slerp(fb.q[j], u)), hips: fa.hips.clone().lerp(fb.hips, u) };
    });
  }

  /**
   * How a gait covers the ground, at the model's present size: the velocity (to the left, ahead; m/s) at which the planted
   * foot does not slide, and where in the cycle the left foot is furthest along the way (radians).
   */
  measure(name: string): Step {
    const c = this.clips.get(name)!, dt = 1 / 60, L = this.map.toeL ?? this.map.footL, R = this.map.toeR ?? this.map.footR, step: { y: number; x: number; z: number }[] = []; if (!L || !R) return { name, dur: c.duration, v: [0, 0], phase: 0 };
    for (let t = 0; t < c.duration; t += dt) {
      this.set(this.sample(name, t)); const a = [wp(L), wp(R)];
      this.set(this.sample(name, t + dt)); const b = [wp(L), wp(R)];
      for (const k of [0, 1]) step.push({ y: (a[k].y + b[k].y) / 2, x: -(b[k].x - a[k].x) / dt, z: -(b[k].z - a[k].z) / dt });
    }
    const low = [0, 1].map((k) => Math.min(...step.filter((_, i) => i % 2 === k).map((s) => s.y))), on = step.filter((s, i) => s.y < low[i % 2] + 0.02), // each foot against its own lowest: some clips stand on one heel
      mid = (f: (s: { x: number; z: number }) => number) => { const v = on.map(f).sort((p, q) => p - q); return v[Math.floor(v.length / 2)]; };
    const v: [number, number] = [mid((s) => s.x), mid((s) => s.z)], n = Math.hypot(...v) || 1; let co = 0, si = 0;
    for (let k = 0; k < 24; k++) { this.set(this.sample(name, (k / 24) * c.duration)); const a = (k / 24) * 2 * Math.PI, d = wp(L).sub(wp(R)), z = (d.x * v[0] + d.z * v[1]) / n; co += z * Math.cos(a); si += z * Math.sin(a); }
    return { name, dur: c.duration, v, phase: Math.atan2(si, co) };
  }
}
