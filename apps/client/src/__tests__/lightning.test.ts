import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { jag, Lightning } from '../render/Lightning';
import { rng } from '../core/math';
import { airAt, type Air } from '../gameplay/Weather';
import type { Environment } from '../render/Environment';

const fine = airAt(1, 12), storm: Air = { ...fine, gloom: 1, rain: 1, storm: 1 };

describe('lightning', () => {
  it('runs from the cloud to the ground in short crooked pieces', () => {
    const a = new THREE.Vector3(0, 700, 0), b = new THREE.Vector3(120, 0, 60), line = jag(a, b, 0.13, 7, rng(3));
    expect(line[0]).toBe(a); expect(line.at(-1)).toBe(b); expect(line.length).toBeGreaterThan(60);
    let long = 0, run = 0; for (let i = 1; i < line.length; i++) { const d = line[i].distanceTo(line[i - 1]); long = Math.max(long, d); run += d; }
    expect(long).toBeLessThan(40); expect(run).toBeGreaterThan(a.distanceTo(b) * 1.05);
  });

  it('strikes in a storm only, and never flashes fast enough to hurt anybody', () => {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), env = { flash: 0, bolt: new THREE.Vector3() } as unknown as Environment, l = new Lightning(scene, rng(5)); camera.position.set(0, 1.7, 0); camera.updateMatrixWorld();
    const struck: number[] = []; let t = 0; l.onStrike = (c) => { struck.push(t); for (const { points } of c) for (const p of points) expect(Number.isFinite(p.x + p.y + p.z)).toBe(true); };
    for (; t < 120; t += 1 / 60) l.update(1 / 60, camera, env, fine, false);
    expect(struck).toHaveLength(0); expect(env.flash).toBe(0);
    // a flash is the light going up by a tenth or more: no more than three in any second
    const ups: number[] = []; let last = 0, low = 0;
    for (; t < 720; t += 1 / 60) { l.update(1 / 60, camera, env, storm, false); if (env.flash > last && env.flash - low > 0.1) { ups.push(t); low = env.flash; } if (env.flash < last) low = env.flash; last = env.flash; }
    expect(struck.length).toBeGreaterThan(30); let apart = Infinity; for (let i = 1; i < struck.length; i++) apart = Math.min(apart, struck[i] - struck[i - 1]); expect(apart).toBeGreaterThanOrEqual(5.9);
    let most = 0; for (const u of ups) most = Math.max(most, ups.filter((v) => v >= u && v < u + 1).length); expect(ups.length).toBeGreaterThan(30); expect(most).toBeLessThanOrEqual(3);
  });

  it('is one slow glow when flashes are turned off, and dark indoors', () => {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), env = { flash: 0, bolt: new THREE.Vector3() } as unknown as Environment, l = new Lightning(scene, rng(9)); l.soft = true;
    l.strike(camera, env, true); let peak = 0, jump = 0, last = 0; for (let i = 0; i < 120; i++) { l.update(1 / 60, camera, env, fine, false); peak = Math.max(peak, env.flash); jump = Math.max(jump, Math.abs(env.flash - last)); last = env.flash; }
    expect(peak).toBeGreaterThan(0.05); expect(peak).toBeLessThan(0.3); expect(jump).toBeLessThan(0.02);
    l.soft = false; l.strike(camera, env, true); l.update(1 / 60, camera, env, fine, true); expect(env.flash).toBe(0); expect(l.glow).toBeGreaterThan(0.2);
  });
});
