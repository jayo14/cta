import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Cabin } from '../vehicles/Cabin';
import { backing, CabinKit, outline, read, through } from '../vehicles/CabinKit';
import { STEERING, handsTurn, held, wheelTurn } from '../vehicles/Steering';
import { SPECS, type Vehicle, type VehicleKind } from '../vehicles/Vehicle';

const KINDS = Object.keys(STEERING) as (keyof typeof STEERING)[];
/** A box of a car: a shell, two side windows and a windscreen, and one simple seat of its own. */
function fake(kind: VehicleKind) {
  const s = SPECS[kind], [w, , l] = s.half, body = new THREE.Group(), mesh = (g: THREE.BufferGeometry, name: string) => { const h = g.toNonIndexed(), m = new THREE.Mesh(h, new THREE.MeshStandardMaterial({ name, transparent: name === 'glass' })); body.add(m); return m; };
  mesh(new THREE.BoxGeometry(w * 2, s.roof + 0.3, l * 2).translate(0, (s.roof - 0.3) / 2, 0), 'paint');
  const side = (x: number) => new THREE.PlaneGeometry(0.8, 0.35).rotateY(x > 0 ? Math.PI / 2 : -Math.PI / 2).translate(x, s.eye.y, s.eye.z); mesh(side(w), 'glass'); mesh(side(-w), 'glass');
  const seat = mesh(new THREE.BoxGeometry(0.4, 0.1, 0.4).translate(s.eye.x, s.eye.y - 0.5, s.eye.z - 0.1), 'cloth'); (seat.material as THREE.MeshStandardMaterial).vertexColors = true;
  const v = { spec: s, mesh: { body }, steer: 0, speed: 0, health: 1000, wrecked: false, lightsOn: false, drive: { train: { rpm: 800 } } } as unknown as Vehicle; return { v, body, seat };
}

describe('cabins', () => {
  it('turn the steering wheel further than the hands can follow, and never past a half turn or so', () => {
    expect(wheelTurn(0)).toBe(0); expect(wheelTurn(0.1)).toBeCloseTo(0.34); expect(wheelTurn(1)).toBe(2); expect(handsTurn(1)).toBe(0.8); expect(handsTurn(-1)).toBe(-0.8);
  });
  it('put the driver in reach of the wheel, in front of the seat back and below the roof', () => {
    for (const k of KINDS) {
      const s = SPECS[k], w = STEERING[k], h = held(w), hub = new THREE.Vector3(...w.at), grip = h.grip.clone().setX(hub.x + h.grip.x);
      expect(grip.distanceTo(hub), k).toBeCloseTo(w.r, 3); expect(Math.abs(s.eye.x - w.at[0]), k).toBeLessThan(0.02); // straight behind it
      const reach = w.at[2] - s.eye.z; expect(reach, k).toBeGreaterThan(0.3); expect(reach, k).toBeLessThan(0.6); expect(s.eye.y, k).toBeLessThan(s.roof - 0.08); expect(s.eye.y - w.at[1], k).toBeGreaterThan(0.24);
    }
  });
  it('are built for every closed vehicle, turn with it, and give the car its own interior back', () => {
    for (const k of [...KINDS, 'keke'] as VehicleKind[]) {
      const { v, seat } = fake(k), before = seat.geometry.index, c = new Cabin(v); expect(c.group.visible, k).toBe(false);
      c.show(true); c.update(0.1, v, 14.5); expect(c.group.visible, k).toBe(true); expect(c.group.children.length, k).toBeGreaterThan(4);
      const wheel = c.group.children.find((o) => o.userData.rest); if (k !== 'keke' && k !== 'danfo') expect(seat.geometry.index!.count, k).toBe(0); // its own seat makes way for the real one
      if (wheel) { const was = wheel.quaternion.clone(); (v as { steer: number }).steer = 0.3; c.update(0.1, v, 14.5); expect(was.angleTo(wheel.quaternion), k).toBeCloseTo(1.02, 2); }
      c.show(false); expect(seat.geometry.index, k).toBe(before); c.dispose(); expect(v.mesh.body.children, k).not.toContain(c.group);
    }
  });
  it('have surfaces that face the people inside, and seams that let no light in', () => {
    const k = new CabinKit(), root = new THREE.Group(); k.heart = new THREE.Vector3(0, 0, 0);
    for (const s of [1, -1]) k.skin([[[s, 0, 0], [s, 1, 0]], [[s, 0, 1], [s, 1, 1]]], 'felt');
    k.into(root, { felt: new THREE.MeshBasicMaterial() } as never); const g = (root.children[0] as THREE.Mesh).geometry, P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) expect(P.getX(i) * N.getX(i)).toBeLessThan(-0.9);
    const t = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3)), wide = backing(t, () => true).attributes.position;
    expect(wide.getX(0)).toBeCloseTo(-0.01, 3); expect(wide.getY(0)).toBeCloseTo(-0.01, 3); expect(wide.getZ(0)).toBeCloseTo(0.002, 4); expect(backing(t, () => false).attributes.position.count).toBe(0);
  });
  it('are drawn with lines that pass through their points', () => {
    const p = [[0, 0], [1, 2], [3, 1]], q = through(p, 4); expect(q[4]).toEqual([1, 2]); expect(q[q.length - 1]).toEqual([3, 1]);
    expect(read([[0, 1], [2, 3]], 1)).toEqual([2]); expect(read([[0, 1], [2, 3]], 9)).toEqual([3]); expect(outline(0.2, 0.1, 0.02).every(([x, y]) => Math.abs(x) <= 0.1001 && Math.abs(y) <= 0.0501)).toBe(true);
  });
});
