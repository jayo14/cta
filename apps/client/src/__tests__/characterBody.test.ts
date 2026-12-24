import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Physics } from '../physics/Physics';
import { CharacterBody } from '../actors/CharacterBody';

describe('CharacterBody', () => {
  it('survives being disposed twice, and the world goes on', async () => {
    const p = new Physics(); await p.init();
    const a = new CharacterBody(p, new THREE.Vector3()), b = new CharacterBody(p, new THREE.Vector3(3, 0, 0));
    p.world.step(); a.dispose(); a.dispose();
    expect(p.world.bodies.len()).toBe(1);
    expect(() => { b.move(1, 0, 1 / 60); p.world.step(); }).not.toThrow();
  });
});
