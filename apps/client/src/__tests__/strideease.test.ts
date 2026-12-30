import { describe, expect, it } from 'vitest';
import { Stride } from '../actors/Stride';

const after = (ease: number, t: number) => { const s = new Stride(); for (let i = 0; i < t * 60; i++) s.update(1 / 60, { x: 0, z: 1, speed: 1.4, grounded: true, ease }); return s.speed; };

describe('stride ease', () => {
  it('a stroller takes longer to get going than a lead, and still gets there', () => {
    expect(after(0.4, 0.1)).toBeLessThan(after(1, 0.1) * 0.5);
    expect(after(0.4, 1)).toBeCloseTo(1.4, 2);
  });
});
