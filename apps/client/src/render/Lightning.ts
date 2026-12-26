import * as THREE from 'three';
import type { Air } from '../gameplay/Weather';
import type { Environment } from './Environment';

type Rnd = () => number;
/** One line of lightning and how strongly it burns, in metres in the world. */
export interface Channel { points: THREE.Vector3[]; power: number }

/** A jagged line: the middle of each piece is pushed aside, then the middles of the halves half as far, down to pieces of `finest` metres. */
export function jag(a: THREE.Vector3, b: THREE.Vector3, rough: number, finest: number, rnd: Rnd): THREE.Vector3[] {
  let line = [a, b];
  for (let len = a.distanceTo(b), push = len * rough; len > finest; len /= 2, push *= 0.53) {
    const next = [line[0]];
    for (let i = 1; i < line.length; i++) {
      const mid = line[i - 1].clone().lerp(line[i], 0.38 + 0.24 * rnd()); mid.x += (rnd() - 0.5) * push * 2; mid.y += (rnd() - 0.5) * push; mid.z += (rnd() - 0.5) * push * 2;
      next.push(mid, line[i]);
    }
    line = next;
  }
  return line;
}

/** Light comes in at most three pulses, and strikes are never closer together than this (s): safe limits for people whom flashing makes ill (WCAG 2.3.1). */
const APART = 6, PULSES = 3;

/**
 * Lightning over a storm: bolts to the ground, and more often a glow inside the clouds. It lights the clouds
 * and everything under them through `env.flash`, and hands its whole path to `onStrike`, which makes the
 * thunder out of it.
 */
export class Lightning {
  /** draw it as one slow, dim glow (for players who turned flashes off) */
  soft = false;
  /** how bright it is right now, 0..1 */
  glow = 0;
  onStrike: ((channels: Channel[]) => void) | null = null;
  private wait = 4;
  private t = 99;
  private pulses: [at: number, strength: number][] = [];
  private near = 1;
  private bolt: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

  constructor(scene: THREE.Scene, private rnd: Rnd = Math.random) {
    this.bolt = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, uniforms: { power: { value: 0 } },
      vertexShader: 'attribute vec2 across; varying vec2 vAt; void main() { vAt = across; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float power; varying vec2 vAt;
        void main() { float x = abs(vAt.x), core = exp(-x * x * 90.0), halo = pow(1.0 - x, 3.0) * 0.05; gl_FragColor = vec4((vec3(0.82, 0.88, 1.0) * core * 16.0 + vec3(0.5, 0.62, 1.0) * halo * 5.0) * vAt.y * power, 1.0); }`,
    }));
    this.bolt.name = 'lightning'; this.bolt.frustumCulled = false; this.bolt.visible = false; this.bolt.renderOrder = 12; scene.add(this.bolt);
  }

  update(dt: number, camera: THREE.Camera, env: Environment, air: Air, hidden: boolean) {
    this.t += dt;
    if (air.storm > 0.3) { this.wait -= dt; if (this.wait <= 0) { this.strike(camera, env); this.wait = APART + (3 + 11 * this.rnd()) * (1.7 - air.storm); } } else this.wait = Math.max(this.wait, 2);
    let p = 0;
    if (this.soft) p = this.t < 1.1 ? 0.28 * Math.sin((this.t / 1.1) * Math.PI) ** 2 : 0;
    else for (const [at, s] of this.pulses) if (this.t >= at) p = Math.max(p, s * Math.exp(-(this.t - at) / 0.085));
    this.glow = p < 0.004 ? 0 : p * this.near; env.flash = hidden ? 0 : this.glow;
    this.bolt.visible = !hidden && p > 0.02 && this.bolt.geometry.getAttribute('position') !== undefined; this.bolt.material.uniforms.power.value = this.soft ? p * 0.6 : Math.min(1, p * 1.3);
  }

  /** `ground` asks for a bolt or for a glow in the clouds; left out, it is chance. */
  strike(camera: THREE.Camera, env: Environment, ground = this.rnd() < 0.45) {
    const r = this.rnd, eye = camera.position, fwd = camera.getWorldDirection(new THREE.Vector3());
    // more often than not where the player is looking
    const way = r() < 0.65 ? Math.atan2(fwd.x, fwd.z) + (r() - 0.5) * 1.15 : r() * Math.PI * 2, far = ground ? 420 + 1900 * r() ** 1.4 : 900 + 3600 * r();
    const foot = new THREE.Vector3(eye.x + Math.sin(way) * far, 0, eye.z + Math.cos(way) * far), top = foot.clone().add(new THREE.Vector3((r() - 0.5) * 420, 620 + 260 * r(), (r() - 0.5) * 420));
    // most of its length runs level inside the cloud: that is the part that rolls on in the thunder
    const lead = r() * Math.PI * 2, reach = 1400 + 2200 * r(), end = top.clone().add(new THREE.Vector3(Math.sin(lead) * reach, 200 + 500 * r(), Math.cos(lead) * reach));
    const channels: Channel[] = [{ points: jag(top, end, 0.14, 9, r), power: 0.55 }], seen: Channel[] = [];
    if (ground) {
      const main = jag(top, foot, 0.13, 7, r); seen.push({ points: main, power: 1 });
      for (let i = 4; i < main.length * 0.8; i++) if (r() < 0.075) this.fork(main, i, 0.5, seen);
      channels.push(...seen);
    }
    this.t = 0; this.near = THREE.MathUtils.clamp(1.12 - far / 4600, 0.25, 1);
    // the strongest first, one or two more down the same path within half a second
    this.pulses = [[0, 1]]; for (let k = 1, at = 0; k < PULSES; k++) { if (r() < 0.35) break; at += 0.09 + 0.17 * r(); this.pulses.push([at, 0.45 + 0.45 * r()]); }
    env.bolt.copy(ground ? top : top.clone().lerp(end, 0.5)).sub(eye).normalize();
    this.draw(seen, eye); this.onStrike?.(channels);
  }

  /** A side branch: it leaves downwards at an angle, burns weaker and dies out in the air. */
  private fork(from: THREE.Vector3[], i: number, power: number, out: Channel[]) {
    const r = this.rnd, a = from[i], b = from[Math.min(from.length - 1, i + 6)], left = from.at(-1)!.distanceTo(a), turn = r() * Math.PI * 2, len = left * (0.16 + 0.4 * r());
    const d = b.clone().sub(a).normalize().add(new THREE.Vector3(Math.cos(turn) * 0.85, -0.25, Math.sin(turn) * 0.85)).normalize(), tip = a.clone().addScaledVector(d, len); tip.y = Math.max(tip.y, a.y * 0.12);
    const points = jag(a, tip, 0.15, 8, r); out.push({ points, power });
    if (power > 0.3) for (let k = 3; k < points.length - 3; k++) if (r() < 0.05) this.fork(points, k, power * 0.55, out);
  }

  /** Ribbons that face the camera: a white-hot thread with a soft glow round it. */
  private draw(channels: Channel[], eye: THREE.Vector3) {
    this.bolt.geometry.dispose(); const g = (this.bolt.geometry = new THREE.BufferGeometry()); if (!channels.length) return;
    const pos: number[] = [], across: number[] = [], index: number[] = [], t = new THREE.Vector3(), side = new THREE.Vector3(), v = new THREE.Vector3();
    channels.forEach(({ points: p, power }, c) => p.forEach((q, i) => {
      t.subVectors(p[Math.min(p.length - 1, i + 1)], p[Math.max(0, i - 1)]); v.subVectors(q, eye); side.crossVectors(t, v).normalize();
      const w = Math.max(0.5, v.length() * 0.0011) * 10 * (0.45 + 0.55 * power), along = i / (p.length - 1), n = pos.length / 3;
      // it comes out of the cloud, and branches fade to nothing
      const s = power * (c === 0 ? Math.min(1, along * 6) : 1 - along * 0.85);
      pos.push(q.x - side.x * w, q.y - side.y * w, q.z - side.z * w, q.x + side.x * w, q.y + side.y * w, q.z + side.z * w); across.push(-1, s, 1, s);
      if (i) index.push(n - 2, n - 1, n, n, n - 1, n + 1);
    }));
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('across', new THREE.Float32BufferAttribute(across, 2)); g.setIndex(index);
  }
}
