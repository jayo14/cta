import { describe, it, expect } from 'vitest';
import { RoadGraph } from '../world/RoadGraph';
import { planFingerposts, shortName } from '../world/Signage';

describe('fingerposts', () => {
  it('points each arm down the road that leads to the destination', () => {
    // a plus-shaped junction at the origin with 200 m arms
    const g = new RoadGraph();
    g.addPolyline([[-200, 0], [0, 0], [200, 0]], 6, 'service', false);
    g.addPolyline([[0, -200], [0, 0], [0, 200]], 6, 'service', false);
    g.finalize();
    const t = (name: string, x: number, z: number) => ({ id: name, name, center: [x, z] as [number, number], pts: [] });
    const posts = planFingerposts(g, [t('EAST HALL', 205, 10), t('NORTH LIBRARY', 8, -205), t('WEST HOSTEL', -190, 12)], () => true);
    expect(posts.length).toBe(1);
    const byName = Object.fromEntries(posts[0].arms.flatMap((a) => a.targets.map((tt) => [tt.name, a.dir])));
    expect(byName['EAST HALL'][0]).toBeCloseTo(1);
    expect(byName['NORTH LIBRARY'][1]).toBeCloseTo(-1);
    expect(byName['WEST HOSTEL'][0]).toBeCloseTo(-1);
  });
  it('shortens long names for the arms', () => {
    expect(shortName('COLLEGE OF ENVIRONMENTAL DESIGN & TECH').length).toBeLessThanOrEqual(30);
    expect(shortName('MALE HOSTEL')).toBe('MALE HOSTEL');
    expect(shortName('NEW HOSTEL (UNDER CONSTRUCTION)')).toBe('NEW HOSTEL');
  });
});
