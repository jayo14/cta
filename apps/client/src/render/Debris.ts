import * as THREE from 'three';

type Rnd = () => number;
interface Bit { p: THREE.Vector3; v: THREE.Vector3; turn: THREE.Vector3; q: THREE.Quaternion; size: THREE.Vector3; age: number; life: number; still: boolean; low: number }
interface Part { o: THREE.Object3D; half: THREE.Vector3; mid: THREE.Vector3; p: THREE.Vector3; v: THREE.Vector3; turn: THREE.Vector3; age: number; life: number; flat: THREE.Quaternion | null; own: boolean }

/** What small bits look like: toughened glass goes to grains, lamp covers to splinters, bodywork to scraps. */
export const BITS = {
  glass: { size: [0.016, 0.014, 0.01], tint: [[0.62, 0.76, 0.74], [0.8, 0.88, 0.87]] },
  lamp: { size: [0.045, 0.028, 0.004], tint: [[0.85, 0.88, 0.9], [0.95, 0.96, 0.97]] },
  tail: { size: [0.045, 0.028, 0.004], tint: [[0.55, 0.03, 0.02], [0.8, 0.22, 0.03]] },
  scrap: { size: [0.1, 0.07, 0.006], tint: [[0.05, 0.045, 0.04], [0.2, 0.18, 0.16]] },
} as const;
export type BitKind = keyof typeof BITS;

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/** Broken glass, scraps, and whole parts knocked off a vehicle. They fly, bounce, lie about for a while and are gone. */
export class Debris {
  readonly mesh: THREE.InstancedMesh;
  private bits: Bit[] = []; private next = 0;
  readonly parts: Part[] = [];

  constructor(private scene: THREE.Object3D, private most = 320, private rnd: Rnd = Math.random) {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.22, metalness: 0.05 }), most);
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1)); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.name = 'debris'; scene.add(this.mesh);
  }

  /** Throw `many` bits from a place, spreading by `about` m, at `fling` m/s in all directions on top of `along`. */
  scatter(kind: BitKind, at: THREE.Vector3, many: number, along: THREE.Vector3, fling = 2, about = 0.2) {
    const k = BITS[kind], r = this.rnd, s = () => r() + r() - 1, c = new THREE.Color();
    for (let n = 0; n < many; n++) {
      const i = this.bits.length < this.most ? this.bits.length : (this.next = (this.next + 1) % this.most), big = 0.6 + r() * 0.9, t = r();
      this.bits[i] = { p: new THREE.Vector3(at.x + s() * about, Math.max(0.03, at.y + s() * about * 0.6), at.z + s() * about), v: new THREE.Vector3(along.x + s() * fling, along.y + Math.abs(s()) * fling * 0.9, along.z + s() * fling), turn: new THREE.Vector3(s(), s(), s()).multiplyScalar(18), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)),
        size: new THREE.Vector3(k.size[0] * big, k.size[1] * big, k.size[2] * big), age: 0, life: 16 + r() * 14, still: false, low: Math.max(k.size[2] * big * 0.5, 0.003) };
      const [a, b] = k.tint; this.mesh.setColorAt(i, c.setRGB(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t));
    }
    this.mesh.count = this.bits.length; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  /** Let a whole part go; it is taken over from here on. `own`: its geometry belongs to nobody else. */
  drop(o: THREE.Object3D, at: THREE.Vector3, turned: THREE.Quaternion, v: THREE.Vector3, turn: THREE.Vector3, own = true, life = 40) {
    o.position.set(0, 0, 0); o.quaternion.identity(); o.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(o), half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5), mid = box.getCenter(new THREE.Vector3());
    o.quaternion.copy(turned); this.scene.add(o); this.parts.push({ o, half, mid, p: at.clone().add(mid.clone().applyQuaternion(turned)), v: v.clone(), turn: turn.clone(), age: 0, life, flat: null, own });
    if (this.parts.length > 24) this.lose(this.parts.shift()!);
  }
  private lose(p: Part) { p.o.removeFromParent(); if (p.own) p.o.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); }

  update(dt: number) {
    if (dt <= 0) return;
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i]; if ((p.age += dt) > p.life) { this.lose(p); this.parts.splice(i, 1); continue; }
      const e = p.o.quaternion;
      if (p.flat) e.slerp(p.flat, 1 - Math.exp(-dt * 9)); else { const w = p.turn.length(); if (w > 1e-3) e.premultiply(_q.setFromAxisAngle(_v.copy(p.turn).divideScalar(w), w * dt)); p.v.y -= 9.81 * dt; p.v.multiplyScalar(Math.exp(-0.25 * dt)); p.p.addScaledVector(p.v, dt); }
      // how far its lowest corner reaches down as it is turned now
      _m.makeRotationFromQuaternion(e); const m = _m.elements, down = Math.abs(m[1]) * p.half.x + Math.abs(m[5]) * p.half.y + Math.abs(m[9]) * p.half.z;
      if (p.flat) p.p.y = down + 0.004;
      else if (p.p.y < down) {
        p.p.y = down; const hard = -p.v.y; if (p.v.y < 0) p.v.y *= -0.32; p.v.x *= 0.62; p.v.z *= 0.62; p.turn.multiplyScalar(0.55);
        if (hard < 1.1) { // it comes to lie on its broadest side
          const { x, y, z } = p.half, thin = x <= y && x <= z ? _s.set(1, 0, 0) : y <= z ? _s.set(0, 1, 0) : _s.set(0, 0, 1); thin.applyQuaternion(e); if (thin.y < 0) thin.negate();
          p.flat = new THREE.Quaternion().setFromUnitVectors(thin, UP).multiply(e);
        }
      }
      p.o.position.copy(p.p).sub(_v.copy(p.mid).applyQuaternion(e)); const left = p.life - p.age; if (left < 1) p.o.scale.setScalar(Math.max(0.01, left));
    }

    let live = 0, changed = false;
    this.bits.forEach((b, i) => {
      if (b.age >= b.life) return; b.age += dt; live++; const end = b.life - b.age; if (b.still && end > 1) return; changed = true;
      if (!b.still) {
        b.v.y -= 9.81 * dt; b.v.multiplyScalar(Math.exp(-0.5 * dt)); b.p.addScaledVector(b.v, dt); const w = b.turn.length(); if (w > 0.01) b.q.premultiply(_q.setFromAxisAngle(_v.copy(b.turn).divideScalar(w), w * dt));
        if (b.p.y < b.low) { b.p.y = b.low; b.v.y *= -0.3; b.v.x *= 0.55; b.v.z *= 0.55; b.turn.multiplyScalar(0.5); if (b.v.lengthSq() < 0.12) { b.still = true; b.p.y = b.low; b.q.setFromAxisAngle(UP, b.age * 40).multiply(_q.setFromAxisAngle(_v.set(1, 0, 0), Math.PI / 2)); } }
      }
      this.mesh.setMatrixAt(i, _m.compose(b.p, b.q, _s.copy(b.size).multiplyScalar(THREE.MathUtils.clamp(end, 0, 1))));
    });
    if (!live) { this.bits.length = 0; this.mesh.count = this.next = 0; } if (changed) this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear() { for (const p of this.parts) this.lose(p); this.parts.length = 0; this.bits.length = this.mesh.count = this.next = 0; }
}
