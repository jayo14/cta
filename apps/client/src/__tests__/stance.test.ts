import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Stance } from '../anim/Stance';
import { solveLimb } from '../anim/Restyle';
import { setAnimFlag } from '../anim/Flags';
import type { SlotMap } from '../anim/Retarget';

/** A bare leg pair: hips, thighs, shins, feet, toes. Enough for Stance to work on. */
function rig() {
  const root = new THREE.Group(), model = new THREE.Group(); root.add(model);
  const hips = new THREE.Object3D(); hips.position.y = 0.95; model.add(hips);
  const map: SlotMap = { hips } as SlotMap;
  for (const s of ['L', 'R'] as const) {
    const thigh = new THREE.Object3D(); thigh.position.set(s === 'L' ? 0.1 : -0.1, -0.05, 0); hips.add(thigh);
    const shin = new THREE.Object3D(); shin.position.y = -0.45; thigh.add(shin);
    const foot = new THREE.Object3D(); foot.position.y = -0.42; shin.add(foot);
    const toe = new THREE.Object3D(); toe.position.set(0, -0.03, 0.14); foot.add(toe);
    (map as any)[`thigh${s}`] = thigh; (map as any)[`shin${s}`] = shin; (map as any)[`foot${s}`] = foot; (map as any)[`toe${s}`] = toe;
  }
  root.updateMatrixWorld(true);
  return { root, model, map, stance: new Stance(root, model, map) };
}

/**
 * Walk the rig forward at `v` while the "clip" swings each ankle sinusoidally, faster than the
 * ground at mid-stance (as a mismatched clip does). Returns the worst drift (m) of a planted
 * ball from where it was put down, and the hips' height range.
 */
function walk(v: number, secs = 6) {
  const { root, model, map, stance } = rig(), dt = 1 / 60;
  let worst = 0, hipLo = 9, hipHi = -9;
  const plantedAt: (number | null)[] = [null, null];
  for (let t = 0; t < secs; t += dt) {
    root.position.z = v * t;
    // the clip poses the legs anew each frame, as the mixer would
    model.quaternion.identity(); model.position.y = 0;
    (['L', 'R'] as const).forEach((s, i) => {
      const th = 2 * Math.PI * (t / 1.0) + i * Math.PI; // one cycle a second
      const rel = 0.35 * Math.cos(th), lift = Math.max(0, -Math.sin(th)) * 0.14; // stance while sin > 0
      const ankle = new THREE.Vector3(s === 'L' ? 0.1 : -0.1, 0.06 + lift, root.position.z + rel);
      root.updateMatrixWorld(true);
      solveLimb(map[`thigh${s}`]!, map[`shin${s}`]!, map[`foot${s}`]!, ankle, new THREE.Vector3(0, 0, 1));
      map[`foot${s}`]!.quaternion.identity();
    });
    stance.update(dt, 1, 0);
    if (t > 1) {
      (['L', 'R'] as const).forEach((s, i) => {
        const ball = map[`toe${s}`]!.getWorldPosition(new THREE.Vector3());
        if (ball.y < 0.045) { if (plantedAt[i] === null) plantedAt[i] = ball.z; worst = Math.max(worst, Math.abs(ball.z - plantedAt[i]!)); }
        else plantedAt[i] = null;
      });
      const hipY = map.hips!.getWorldPosition(new THREE.Vector3()).y;
      hipLo = Math.min(hipLo, hipY); hipHi = Math.max(hipHi, hipY);
    }
  }
  return { worst, hipLo, hipHi };
}

describe('planted feet', () => {
  it('a planted ball stays where it was put, within 3 cm, at walk and jog', () => {
    for (const v of [1.4, 2.6]) {
      const on = walk(v);
      console.log(`foot slide at ${v} m/s: ${(on.worst * 100).toFixed(1)} cm, hips ${on.hipLo.toFixed(3)}..${on.hipHi.toFixed(3)} m`);
      expect(on.worst, `${v} m/s`).toBeLessThan(0.03);
      expect(on.hipHi - on.hipLo).toBeLessThan(0.12);
    }
  });
  it('the switch brings the old locking back', () => {
    setAnimFlag('footLock', false);
    const off = walk(1.4);
    setAnimFlag('footLock', true);
    console.log(`foot slide with the switch off: ${(off.worst * 100).toFixed(1)} cm`);
    expect(off.worst).toBeGreaterThan(walk(1.4).worst);
  });
});

import { leanFor } from '../anim/Stance';
describe('additive lean', () => {
  it('leans forward at a sprint and into a turn, and the switch restores the old figures', () => {
    expect(leanFor(0, 0, 7, 1, { pitch: 0, roll: 0 }).pitch).toBeGreaterThan(0.04);
    expect(leanFor(0, 0, 1.4, 1, { pitch: 0, roll: 0 }).pitch).toBe(0);
    expect(leanFor(0, 10, 4, 1, { pitch: 0, roll: 0 }).roll).toBeLessThan(-0.1);
    expect(leanFor(5, 0, 1.4, 1, { pitch: 0, roll: 0 }).pitch).toBeGreaterThan(leanFor(-5, 0, 1.4, 1, { pitch: 0, roll: 0 }).pitch);
    setAnimFlag('additiveLean', false);
    expect(leanFor(9, 9, 7, 1, { pitch: 0.03, roll: -0.02 })).toEqual({ pitch: 0.03, roll: -0.02 });
    setAnimFlag('additiveLean', true);
  });
});

describe('landing and anticipation', () => {
  it('knees give more from a bigger drop and recover to level', () => {
    const dipOf = (drop: number) => { const { stance } = rig(); stance.land(drop); return (stance as any).giveV as number; };
    expect(dipOf(1.5)).toBeLessThan(dipOf(0.3));
    const { root, map, stance } = rig();
    stance.land(1.2);
    let lowest = 9;
    for (let t = 0; t < 1.2; t += 1 / 60) { stance.update(1 / 60, 1, 0); lowest = Math.min(lowest, map.hips!.getWorldPosition(new THREE.Vector3()).y); }
    expect(lowest).toBeLessThan(0.9); // the knees really give
    expect(map.hips!.getWorldPosition(new THREE.Vector3()).y).toBeCloseTo(0.95, 1); // and recover
    expect(root.position.y).toBe(0);
  });
  it('anticipation crouches only with its switch on', () => {
    const { stance } = rig(); stance.anticipate(false);
    expect((stance as any).giveV).toBeLessThan(0);
    setAnimFlag('anticipation', false);
    const { stance: off } = rig(); off.anticipate(false);
    expect((off as any).giveV).toBe(0);
    setAnimFlag('anticipation', true);
  });
});
