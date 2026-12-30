import { clamp } from '../core/math';

/**
 * Counter-rotation: as the left leg swings forward the pelvis turns with it and the shoulders
 * turn against it, about 14 degrees between them at a walk. The clips already carry some of
 * this for the leads (their baked sway), so they get a top-up rather than the whole amount;
 * the crowd's generic clips carry almost none. Pure arithmetic, so it can be tested.
 */
export function counterRotation(speed: number, phase: number, lead: boolean): { hips: number; chest: number } {
  const v = Math.abs(speed);
  // in by walking pace, easing off as the run takes over: sprinters twist less, not more
  const up = clamp((v - 0.25) / 1.1, 0, 1), down = 1 - 0.45 * clamp((v - 3.6) / 3.4, 0, 1);
  const total = (14 * Math.PI / 180) * up * down * (lead ? 0.4 : 1);
  const leadLeg = Math.cos(phase); // +1 with the left foot furthest forward (see Gait phase)
  return { hips: -0.4 * total * leadLeg, chest: 0.6 * total * leadLeg };
}
