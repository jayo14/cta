import { describe, it, expect } from 'vitest';
import { classChange, crowdDensity, goalWeights, originWeights, pickWeighted } from '../gameplay/CampusSchedule';

describe('campus schedule', () => {
  it('surges on the hour during lectures only', () => {
    expect(classChange(10)).toBe(1);
    expect(classChange(10.5)).toBe(0);
    expect(classChange(9 + 55 / 60)).toBeGreaterThan(0.2);
    expect(classChange(7)).toBe(0);
    expect(classChange(20)).toBe(0);
  });

  it('density follows the clock: night < mid-lecture < class change', () => {
    const night = crowdDensity(2), lecture = crowdDensity(10.5), change = crowdDensity(11);
    expect(night).toBeLessThan(0.25);
    expect(lecture).toBeGreaterThan(0.6);
    expect(change).toBe(1);
    expect(crowdDensity(21)).toBeLessThan(lecture);
  });

  it('people head to lectures in the morning, eat at lunch, go home in the evening', () => {
    const top = (h: number) => Object.entries(goalWeights(h)).sort((a, b) => b[1] - a[1])[0][0];
    expect(top(8)).toBe('lecture');
    expect(top(12.8)).toBe('cafeteria');
    expect(top(19)).toBe('hostel');
    expect(top(1)).toBe('hostel');
    expect(Object.entries(originWeights(10)).sort((a, b) => b[1] - a[1])[0][0]).toBe('lecture');
    expect(Object.entries(originWeights(7.5)).sort((a, b) => b[1] - a[1])[0][0]).toBe('hostel');
  });

  it('pickWeighted respects weights and filters', () => {
    expect(pickWeighted({ a: 1, b: 0 }, () => 0.99)).toBe('a');
    expect(pickWeighted({ a: 1, b: 1 }, () => 0.1, (k) => k !== 'a')).toBe('b');
    expect(pickWeighted({ a: 1 }, Math.random, () => false)).toBeNull();
  });
});
