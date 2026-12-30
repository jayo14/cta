import { describe, expect, it } from 'vitest';
import { sprintBend } from '../anim/Stance';

describe('sprint posture', () => {
  it('walkers and joggers stay upright, a sprinter tips forward', () => {
    expect(sprintBend(1.4)).toBe(0);
    expect(sprintBend(4)).toBe(0);
    expect(sprintBend(7)).toBeGreaterThan(0.2);
    expect(sprintBend(12)).toBe(sprintBend(7));
  });
});
