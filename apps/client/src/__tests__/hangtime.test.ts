import { describe, expect, it } from 'vitest';
import { gravityFor } from '../actors/CharacterBody';
import { setAnimFlag } from '../anim/Flags';

function jump(hung: boolean) {
  let vy = 5.2, y = 0, top = 0, air = 0; const dt = 1 / 240;
  while (air < 3) { vy -= gravityFor(vy, hung) * dt; y += vy * dt; top = Math.max(top, y); air += dt; if (y <= 0 && air > 0.1) break; }
  return { top, air };
}
describe('hang time', () => {
  it('eases gravity only near the top of a real jump', () => {
    expect(gravityFor(0, true)).toBeLessThan(gravityFor(0, false));
    expect(gravityFor(-6, true)).toBe(22); // falling fast is falling fast
    expect(gravityFor(4, true)).toBe(22);
    const plain = jump(false), hung = jump(true);
    expect(hung.air).toBeGreaterThan(plain.air + 0.03); // a beat longer in the air
    expect(hung.top).toBeLessThan(plain.top + 0.06); // without jumping meaningfully higher
    setAnimFlag('hangTime', false);
    expect(jump(true).air).toBeCloseTo(plain.air, 2);
    setAnimFlag('hangTime', true);
  });
});
