import { expect, it } from 'vitest';
import * as THREE from 'three';
import { Surfaces } from '../world/Surfaces';

it('knows tarmac from laterite from grass, whatever drew them', () => {
  const s = new Surfaces({ x: 50, z: 50 }), world = new THREE.Group();
  const slab = (w: number, d: number, name: string, x: number, y: number, z: number, turn = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial()); (m.material as THREE.Material).name = name; m.position.set(x, y, z); m.rotation.y = turn; world.add(m); };
  slab(60, 4, 'surface:laterite', 0, 0.01, 0); slab(8, 60, 'surface:asphalt', 0, 0.02, 0, Math.PI / 6); slab(10, 10, 'surface:pavers', 30, 0.03, 30); slab(10, 10, 'surface:asphalt', -30, 6, -30);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(6, 0.2, 6), new THREE.MeshStandardMaterial()); wall.position.set(-30, 0, 30); world.add(wall);
  s.read(world);
  expect(s.at(0, 0)).toBe('asphalt'); expect(s.at(20, 0)).toBe('earth'); expect(s.at(10, 17.3)).toBe('asphalt'); expect(s.at(-10, 17.3)).toBe('grass');
  expect(s.at(30, 30)).toBe('paving'); expect(s.at(-30, -30), 'a flat roof overhead').toBe('grass'); expect(s.at(-30, 30), 'not a paving material').toBe('grass'); expect(s.at(500, 0)).toBe('grass');
  s.bare = (x) => (x > 40 ? 1 : 0); expect(s.at(45, -40)).toBe('earth'); expect(s.at(35, -40)).toBe('grass');
});
