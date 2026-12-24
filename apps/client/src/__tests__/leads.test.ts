import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Sway, SWAY, drapeSkirt } from '../anim/Sway';
import { solveLimb } from '../anim/Restyle';
import { MOVE_SETS } from '../anim/MoveSets';
import { WARDROBE, look } from '../gameplay/Wardrobe';

const rig = () => { const p = new THREE.Bone(), b = new THREE.Bone(); p.add(b); return { p, b }; };
const tilt = (b: THREE.Object3D) => THREE.MathUtils.radToDeg(b.quaternion.angleTo(new THREE.Quaternion()));

describe('loose cloth', () => {
  it('hangs still, lags a sudden start, never passes its limit and settles again', () => {
    for (const [name, t] of Object.entries(SWAY)) {
      const { p, b } = rig(), s = new Sway(b, t); let most = 0, x = 0, v = 0;
      for (let i = 0; i < 30; i++) s.update(1 / 60);
      expect(tilt(b)).toBeLessThan(0.01);
      for (let i = 0; i < 40; i++) { v = Math.min(8, v + 0.5); x += v / 60; p.position.z = x; s.update(1 / 60); if (i === 5) expect(s.off.z, name).toBeLessThan(0); most = Math.max(most, tilt(b)); }
      expect(most, name).toBeGreaterThan(1); expect(most, name).toBeLessThanOrEqual(t.max + 0.01);
      for (let i = 0; i < 240; i++) s.update(1 / 60);
      expect(tilt(b), name).toBeLessThan(0.3);
    }
  });
  it('survives a long frame and ignores a teleport', () => {
    const { p, b } = rig(), s = new Sway(b, SWAY.braids); s.update(1 / 60);
    p.position.x = 500; s.update(1 / 60); expect(tilt(b)).toBeLessThan(0.01);
    p.position.x = 501; s.update(0.5); expect(Number.isFinite(b.quaternion.w)).toBe(true);
  });
  it('a skirt opens with the stride: front panel forward, back panel back', () => {
    const f = rig(), k = rig(), front = new Sway(f.b, SWAY.skirt_front), back = new Sway(k.b, SWAY.skirt_back);
    const leg = (deg: number) => { const t = new THREE.Bone(), s = new THREE.Bone(); s.position.y = -0.4; t.rotation.x = -deg * Math.PI / 180; t.add(s); return [t, s] as [THREE.Object3D, THREE.Object3D]; };
    drapeSkirt(front, back, [leg(30), leg(-20)]);
    const down = (s: Sway) => new THREE.Vector3(0, -1, 0).applyQuaternion(s.hang).z;
    expect(down(front)).toBeCloseTo(Math.sin(Math.PI / 6), 2); expect(down(back)).toBeLessThan(-0.3);
  });
});

describe('move sets', () => {
  it('a limb reaches its target when it can', () => {
    const a = new THREE.Bone(), b = new THREE.Bone(), c = new THREE.Bone(); new THREE.Group().add(a); a.add(b); b.add(c); b.position.y = -0.3; c.position.y = -0.3; b.rotation.x = -0.4; a.updateMatrixWorld(true);
    const to = new THREE.Vector3(0.1, -0.2, 0.35); solveLimb(a, b, c, to, new THREE.Vector3(0, 0, -1)); a.updateMatrixWorld(true);
    expect(c.getWorldPosition(new THREE.Vector3()).distanceTo(to)).toBeLessThan(0.01);
  });
  it('the leads fight differently: he hits harder, she is quicker and cheaper to swing', () => {
    const { male, female } = MOVE_SETS;
    expect(male.melee.damage[1]).toBeGreaterThan(female.melee.damage[1]); expect(female.melee.swing).toBeLessThan(male.melee.swing);
    expect(female.signature.dodge).toBeGreaterThan(0); expect(male.signature.name).not.toBe(female.signature.name);
    for (const m of [male, female]) { expect(m.signature.hit[1]).toBeLessThan(m.signature.duration); expect(m.signature.path.at(-1)!.t).toBeLessThanOrEqual(m.signature.duration + 0.01); }
  });
});

describe('wardrobes', () => {
  it('each lead has their own seven, and old or broken saves still dress them', () => {
    for (const g of ['male', 'female'] as const) { expect(WARDROBE[g]).toHaveLength(7); expect(look(g, 6).name).toBeTruthy(); expect(look(g, 99)).toBe(WARDROBE[g][0]); expect(new Set(WARDROBE[g].map((o) => o.name)).size).toBe(7); }
    expect(WARDROBE.male.some((o) => o.bag?.kind === 'crossbody')).toBe(false);
  });
});
