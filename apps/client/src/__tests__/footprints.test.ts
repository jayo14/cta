import { describe, it, expect } from 'vitest';
import { gapFill } from '../world/Footprints';

const sq = (x: number, z: number, s: number): [number, number][] => [[x, z], [x + s, z], [x + s, z + s], [x, z + s]];

describe('gapFill', () => {
  it('keeps new footprints and drops ones OSM already has', () => {
    const osm = [{ id: 1, pts: sq(0, 0, 10) }];
    const extra = [
      { id: 'dup', pts: sq(0.5, 0.2, 10) },     // same building, slightly offset
      { id: 'new', pts: sq(30, 0, 8) },         // missing from OSM
      { id: 'touch', pts: sq(9, 0, 10) },       // overlaps by 10%: a separate neighbour
    ];
    expect(gapFill(osm, extra).map((f) => f.id)).toEqual(['new', 'touch']);
  });
});
