import { describe, it, expect } from 'vitest';
import { sleepUntil, sapaAfterSleep, deposit, withdraw, canTakeAmmo } from '../gameplay/Hostel';

describe('hostel', () => {
  it('sleeps through the night to 7am', () => {
    expect(sleepUntil(22)).toEqual({ wake: 7, slept: 9 });
    expect(sleepUntil(2)).toEqual({ wake: 7, slept: 5 });
  });
  it('naps 4 hours in the day', () => {
    expect(sleepUntil(13)).toEqual({ wake: 17, slept: 4 });
    expect(sleepUntil(22 + 24).wake).toBe(7);
  });
  it('wakes for the hour the story waits for, and not for one that is further off', () => {
    const w = sleepUntil(20.25, 0.75); expect(w.wake).toBeCloseTo(21); expect(w.slept).toBeCloseTo(0.75);
    expect(sleepUntil(22, 8.5)).toEqual({ wake: 6.5, slept: 8.5 }); expect(sleepUntil(13, 8)).toEqual({ wake: 17, slept: 4 }); expect(sleepUntil(22, -1)).toEqual({ wake: 7, slept: 9 });
  });
  it('gets hungrier while sleeping but not to zero', () => {
    expect(sapaAfterSleep(0.8, 9)).toBeCloseTo(0.62);
    expect(sapaAfterSleep(0.12, 9)).toBe(0.1);
  });
  it('stashes and withdraws money', () => {
    const a = deposit(1500, 200);
    expect(a).toEqual({ money: 0, stash: 1700 });
    expect(withdraw(50, a.stash)).toEqual({ money: 1750, stash: 0 });
  });
  it('ammo box refills once a day', () => {
    expect(canTakeAmmo(3, undefined)).toBe(true);
    expect(canTakeAmmo(3, 3)).toBe(false);
    expect(canTakeAmmo(4, 3)).toBe(true);
  });
});
