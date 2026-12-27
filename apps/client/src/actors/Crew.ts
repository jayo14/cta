import * as THREE from 'three';
import type { NPC } from './NPC';

/** Side by side in rows of two behind whoever leads: across and back, in metres. */
const WALK: [number, number][] = [[0, 0], [0.82, 0.05], [0.05, 1.0], [0.86, 1.05], [0, 1.98], [0.84, 2.02], [0.02, 2.95]];

/** Friends who go the same way: they keep together, stop together and take turns talking. The first one knows the way. */
export class Crew {
  /** who is talking, and for how much longer */
  private word = 0; private t = 2 + Math.random() * 3;
  readonly members: NPC[];
  constructor(people: NPC[]) { this.members = [...people]; for (const m of people) m.crew = this; }
  get lead() { return this.members[0]; }
  get speaker(): NPC | undefined { return this.t > 0.4 ? this.members[this.word % this.members.length] : undefined; }

  /** Once a step, by whoever leads. */
  update(dt: number) {
    if ((this.t -= dt) > 0) return; const n = this.members.length; if (n < 2) return;
    this.word = (this.word + 1 + Math.floor(Math.random() * (n - 1))) % n; this.t = 1.8 + Math.random() * 4.2;
  }
  /** Where a member belongs just now. Standing, they make a ring and face its middle. */
  slot(m: NPC, out: THREE.Vector3) {
    const i = this.members.indexOf(m), l = this.lead, p = l.position, yaw = l.humanoid.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw);
    if (l.state === 'idle') { const n = this.members.length, r = 0.5 + n * 0.09, a = (i / n) * Math.PI * 2; return out.set(p.x + fx * r - fx * Math.cos(a) * r - fz * Math.sin(a) * r, 0, p.z + fz * r - fz * Math.cos(a) * r + fx * Math.sin(a) * r); }
    const [side, back] = WALK[i] ?? [((i % 2) || -1) * 0.4, i * 0.5]; return out.set(p.x + fz * side - fx * back, 0, p.z - fx * side - fz * back);
  }
  /** the middle of the ring */
  middle(out: THREE.Vector3) { const l = this.lead, p = l.position, r = 0.5 + this.members.length * 0.09; return out.set(p.x + Math.sin(l.humanoid.yaw) * r, 0, p.z + Math.cos(l.humanoid.yaw) * r); }
  drop(m: NPC) { const i = this.members.indexOf(m); if (i >= 0) this.members.splice(i, 1); m.crew = null; if (this.members.length < 2) for (const x of [...this.members]) { x.crew = null; this.members.length = 0; } }
}
