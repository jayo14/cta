import { describe, it, expect } from 'vitest';
import { RoadGraph } from '../world/RoadGraph';
import { walls, frontWall } from '../world/RoleProps';

describe('building walls', () => {
  const sq: [number, number][] = [[0, 0], [30, 0], [30, 10], [0, 10]];
  it('gives every wall an outward normal whatever the winding', () => {
    for (const pts of [sq, [...sq].reverse()]) {
      for (const w of walls(pts, [15, 5])) {
        expect(w.n[0] * (w.mid[0] - 15) + w.n[1] * (w.mid[1] - 5)).toBeGreaterThan(0);
      }
    }
  });
  it('picks the long wall that faces the road', () => {
    const g = new RoadGraph();
    g.addPolyline([[-20, 30], [50, 30]], 6, 'service', false); // road along z = 30, beyond the z = 10 wall
    g.finalize();
    const f = frontWall(sq, [15, 5], g);
    expect(f.mid[1]).toBeCloseTo(10);
    expect(f.n[1]).toBeCloseTo(1);
  });
});
