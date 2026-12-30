import { describe, expect, it } from 'vitest';
import { counterRotation } from '../anim/Counter';
const deg = (r: number) => r * 180 / Math.PI;
describe('counter-rotation', () => {
  it('hips and shoulders turn against each other, about 14 degrees apart at a walk', () => {
    const c = counterRotation(1.4, 0, false);
    expect(deg(c.chest - c.hips)).toBeCloseTo(14, 0);
    expect(Math.sign(c.hips)).not.toBe(Math.sign(c.chest));
    const other = counterRotation(1.4, Math.PI, false); // right foot forward: everything reverses
    expect(other.hips).toBeCloseTo(-c.hips); expect(other.chest).toBeCloseTo(-c.chest);
  });
  it('standing still is still, sprint twists less than a jog, leads get a top-up only', () => {
    expect(Math.abs(counterRotation(0, 0, false).chest)).toBe(0);
    const jog = counterRotation(4, 0, false), sprint = counterRotation(7, 0, false);
    expect(Math.abs(sprint.chest)).toBeLessThan(Math.abs(jog.chest));
    expect(Math.abs(counterRotation(1.4, 0, true).chest)).toBeLessThan(Math.abs(counterRotation(1.4, 0, false).chest) * 0.5);
  });
});
