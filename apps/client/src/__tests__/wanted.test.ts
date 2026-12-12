import { describe, expect, it } from 'vitest';
import { Wanted } from '../gameplay/Wanted';

describe('Wanted', () => {
  it('ignores unwitnessed crimes while clean', () => {
    const w = new Wanted();
    w.report('assault', false);
    expect(w.level).toBe(0);
  });
  it('raises level on witnessed crimes and caps at 5', () => {
    const w = new Wanted();
    w.report('knockout', true);
    expect(w.level).toBe(1);
    for (let i = 0; i < 10; i++) w.report('killPedestrian', true);
    expect(w.level).toBe(5);
  });
  it('clears after staying unseen long enough', () => {
    const w = new Wanted();
    let last = -1;
    w.onChange = (l) => (last = l);
    w.report('carjack', true);
    for (let t = 0; t < 30; t += 0.5) w.update(0.5, false);
    expect(w.level).toBe(0);
    expect(last).toBe(0);
  });
  it('does not clear while seen', () => {
    const w = new Wanted();
    w.report('carjack', true);
    for (let t = 0; t < 60; t += 0.5) w.update(0.5, true);
    expect(w.level).toBe(1);
  });
});
