import { describe, it, expect } from 'vitest';
import { applyOverrides } from '../ui/PlaceEditor';

describe('applyOverrides', () => {
  it('adds, edits and removes labels', () => {
    const base: Record<string, { name: string; role: string; floors?: number; style?: string }> = { '1': { name: 'OLD', role: 'faculty', floors: 2 }, '2': { name: 'GONE', role: 'hall' } };
    const out = applyOverrides(base, {
      '1': { name: 'COLLEGE OF ENGINEERING', floors: undefined },
      '2': { delete: true },
      'ob:6FR': { name: 'ICT CENTRE', role: 'faculty', style: 'campusWhite' },
    });
    expect(out['1']).toEqual({ name: 'COLLEGE OF ENGINEERING', role: 'faculty', floors: 2 });
    expect(out['2']).toBeUndefined();
    expect(out['ob:6FR'].style).toBe('campusWhite');
    expect(base['1'].name).toBe('OLD'); // input untouched
  });
});
