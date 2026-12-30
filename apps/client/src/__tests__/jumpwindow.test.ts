import { describe, expect, it } from 'vitest';
import { mayJump } from '../actors/JumpWindow';

describe('jump window', () => {
  it('forgives a press a little early or a little late, and never jumps twice', () => {
    expect(mayJump(0, 0, 0)).toBe(true);
    expect(mayJump(0.1, 0, 0)).toBe(true); // pressed before landing
    expect(mayJump(0, 0.08, -1.5)).toBe(true); // just walked off an edge
    expect(mayJump(0.2, 0, 0)).toBe(false);
    expect(mayJump(0, 0.3, -4)).toBe(false);
    expect(mayJump(0, 0.05, 5.2)).toBe(false); // already on the way up
    expect(mayJump(-1, 0, 0)).toBe(false);
  });
});
