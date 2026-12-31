import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Physics } from '../physics/Physics';
import { FollowCamera } from '../render/FollowCamera';
import { PACE } from '../actors/Stride';
import { wrapAngle } from '../core/math';
import type { Input } from '../core/Input';

let physics: Physics;
beforeAll(async () => { physics = new Physics(); await physics.init(); });

const keys = (o: { arrows?: boolean; turn?: number; dx?: number } = {}) => ({ mouseDX: o.dx ?? 0, mouseDY: 0, wheel: 0, arrows: !!o.arrows, cameraTurn: () => o.turn ?? 0, cameraTilt: () => 0, isDown: () => false }) as unknown as Input;

/** Somebody running about in front of the camera. */
class Shot {
  camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.2, 3500); cam = new FollowCamera(this.camera, physics);
  feet = new THREE.Vector3(0, 5, 0); vel = new THREE.Vector3(); air = false;
  constructor(public fps = 60) { this.run(1); }
  run(seconds: number, input = keys(), each?: (t: number) => void) {
    for (let i = 0, n = Math.round(seconds * this.fps); i < n; i++) { each?.((i + 1) / this.fps); this.feet.addScaledVector(this.vel, 1 / this.fps); this.cam.update(1 / this.fps, input, this.feet, { moveVel: this.vel, air: this.air }); }
    this.camera.updateMatrixWorld(); return this;
  }
  /** straight ahead, away from the camera */
  get ahead() { return this.cam.basis().forward; }
  get gap() { return Math.hypot(this.camera.position.x - this.feet.x, this.camera.position.z - this.feet.z); }
}

describe('the camera on foot', () => {
  it('trails the runner: the faster they go, the further they pull away from it', () => {
    const s = new Shot(), still = s.gap; s.vel.copy(s.ahead).multiplyScalar(PACE.jog); s.run(2); const jog = s.gap; s.vel.setLength(PACE.sprint); s.run(2); const sprint = s.gap;
    expect(jog).toBeGreaterThan(still + 0.2); expect(sprint).toBeGreaterThan(jog + 0.15); expect(sprint).toBeLessThan(still + 1.1);
  });
  it('is moved by the body, not with it: it sets off later and never overshoots a stop', () => {
    const s = new Shot(), from = s.camera.position.clone(), start = s.feet.clone(), dir = s.ahead.clone(); s.vel.copy(dir).multiplyScalar(PACE.jog); s.run(0.1);
    expect(s.camera.position.clone().sub(from).dot(dir)).toBeLessThan(0.4 * PACE.jog * 0.1);
    s.run(1.5); s.vel.set(0, 0, 0); const rest = s.feet.clone().sub(start).dot(dir); let most = 0; s.run(1.5, keys(), () => (most = Math.max(most, s.camera.position.clone().sub(from).dot(dir))));
    expect(most).toBeLessThan(rest + 0.02); expect(Math.abs(most - rest)).toBeLessThan(0.03);
  });
  it('stays down when they jump, so that the jump can be seen, and goes down with a fall', () => {
    const s = new Shot(), y = s.camera.position.y; let moved = 0; s.air = true; const at = s.feet.y;
    s.run(0.5, keys(), (t) => { s.feet.y = at + 0.7 * Math.sin(Math.PI * t / 0.5); moved = Math.max(moved, Math.abs(s.camera.position.y - y)); }); s.feet.y = at; s.air = false; s.run(0.5);
    expect(moved).toBeLessThan(0.04); expect(s.camera.position.y).toBeCloseTo(y, 2);
    s.air = true; s.run(0.8, keys(), () => { s.feet.y -= 4 / 60; }); expect(s.camera.position.y).toBeLessThan(y - 2.4);
  });
  it('comes up after them once they stand on something higher', () => {
    const s = new Shot(), y = s.camera.position.y; s.feet.y += 1; s.run(0.05); expect(s.camera.position.y - y).toBeLessThan(0.5); s.run(1); expect(s.camera.position.y - y).toBeCloseTo(1, 1);
  });
  it('does the same at any frame rate', () => {
    const at = [30, 60, 144].map((fps) => { const s = new Shot(fps); s.vel.copy(s.ahead).multiplyScalar(PACE.sprint); s.run(1); return s.gap; });
    expect(Math.max(...at) - Math.min(...at)).toBeLessThan(0.02);
  });
});

describe('arrow keys alone', () => {
  /** how far off the camera's line somebody going sideways still is after `seconds` */
  const off = (input: Input, seconds: number, side = 1) => { const s = new Shot(); s.vel.copy(s.cam.basis().right).multiplyScalar(PACE.jog * side); s.run(seconds, input); return Math.abs(wrapAngle(Math.atan2(-s.vel.x, -s.vel.z) - s.cam.yaw)); };
  it('swing the camera round behind whoever is running, either way', () => {
    for (const side of [1, -1]) { expect(off(keys({ arrows: true }), 0.4, side)).toBeGreaterThan(0.9); expect(off(keys({ arrows: true }), 3, side)).toBeLessThan(0.12); }
  });
  it('leave it to the mouse when there is one', () => { expect(off(keys(), 3)).toBeCloseTo(Math.PI / 2, 2); });
  it('let somebody run towards the camera without spinning it round', () => {
    const s = new Shot(), yaw = s.cam.yaw; s.vel.copy(s.ahead).multiplyScalar(-PACE.jog); s.run(1.5, keys({ arrows: true })); expect(Math.abs(wrapAngle(s.cam.yaw - yaw))).toBeLessThan(0.05);
  });
  it('do not fight a turn made by hand', () => {
    const s = new Shot(), input = keys({ arrows: true, turn: 1 }); s.vel.copy(s.ahead).multiplyScalar(PACE.jog); const yaw = s.cam.yaw; s.run(0.6, input); const turned = Math.abs(wrapAngle(s.cam.yaw - yaw)); expect(turned).toBeGreaterThan(1);
    const held = s.cam.yaw; s.run(0.4, keys({ arrows: true })); expect(Math.abs(wrapAngle(s.cam.yaw - held))).toBeLessThan(0.25);
  });
  it('stand still when nobody is moving', () => { const s = new Shot(), yaw = s.cam.yaw; s.run(3, keys({ arrows: true })); expect(s.cam.yaw).toBe(yaw); });
});
