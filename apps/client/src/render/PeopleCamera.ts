import * as THREE from 'three';
import { clamp } from '../core/math';

/** Two people talking: where their eyes are, and who has the word (0 the lead, 1 the other one). */
export interface Talk { me: THREE.Vector3; them: THREE.Vector3; who: 0 | 1 }
export interface Shot { pos: THREE.Vector3; look: THREE.Vector3; fov: number }
/** `clear(from, to)`: how much of the way from one point to another is open, 0..1 */
type Clear = (from: THREE.Vector3, to: THREE.Vector3) => number;

/** no quicker cut than this from one face to the other (s) */
const HOLD = 1.5;

/**
 * The picture while two people talk: over the shoulder of the one who listens, on the face of the one who speaks,
 * always from the same side of the line between them, creeping in a little while the shot lasts.
 */
export class TalkShots {
  private side: 1 | -1 = 1; private who: 0 | 1 = 1; private t = 0; private begun = false;
  private a = new THREE.Vector3(); private s = new THREE.Vector3(); readonly shot: Shot = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 34 };

  start(k: Talk, clear: Clear, eye: THREE.Vector3) {
    if (this.begun) return; this.begun = true; this.t = 0; this.who = k.who; const near = (s: 1 | -1) => { this.side = s; this.frame(k); return clear(this.subject(k), this.shot.pos) - this.shot.pos.distanceTo(eye) * 0.02; };
    const right = near(1), left = near(-1); this.side = right >= left ? 1 : -1; // the side with more room, and the nearer one if both are open
  }
  stop() { this.begun = false; }
  private subject(k: Talk) { return this.who ? k.them : k.me; }
  private frame(k: Talk) {
    const to = this.subject(k), from = this.who ? k.me : k.them, d = this.a.subVectors(to, from).setY(0), gap = Math.max(0.5, d.length()); d.divideScalar(gap || 1);
    const s = this.s.set(-d.z, 0, d.x).multiplyScalar(this.who ? this.side : -this.side), near = 1 - Math.min(this.t, 7) * 0.012; // one side of the line, whoever is in the picture
    const { pos, look } = this.shot; pos.copy(from).addScaledVector(d, -0.62 * near).addScaledVector(s, 0.46); pos.y = from.y + 0.10 + (from.y - to.y) * 0.1;
    look.copy(to).addScaledVector(s, -0.10); look.y -= 0.10; this.shot.fov = clamp(THREE.MathUtils.radToDeg(2 * Math.atan(0.46 / pos.distanceTo(to))), 14, 40) * near;
  }
  update(dt: number, k: Talk, clear: Clear) {
    this.t += dt; if (k.who !== this.who && this.t > HOLD) { this.who = k.who; this.t = 0; } this.frame(k);
    const to = this.subject(k), open = clear(to, this.shot.pos); if (open < 1) this.shot.pos.lerpVectors(to, this.shot.pos, Math.max(0.25, open * 0.94)); return this.shot;
  }
}

/** The lens that brings somebody's head and shoulders up to a fair part of the picture, from however far. */
export function portrait(dist: number) { return clamp(THREE.MathUtils.radToDeg(2 * Math.atan(0.62 / Math.max(0.5, dist))), 3.2, 34); }
