import { describe, expect, it } from 'vitest';
import { LETTERS } from '../ui/identLetters';
import { STUDIO } from '../gameplay/Openings';

describe('studio logo', () => {
  it('has an outline for every letter it writes', () => {
    for (const c of `${STUDIO}PRESENTS`) expect(LETTERS[c]?.[1], c).toMatch(/^M/);
  });
});
