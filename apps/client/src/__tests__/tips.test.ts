import { describe, it, expect } from 'vitest';
import { TIPS } from '../ui/LoadingTips';

describe('loading tips', () => {
  it('are short, unique and close their tags', () => {
    expect(new Set(TIPS).size).toBe(TIPS.length);
    for (const t of TIPS) {
      expect(t.replace(/<[^>]+>/g, '').length).toBeLessThanOrEqual(110);
      expect((t.match(/<b>/g) ?? []).length).toBe((t.match(/<\/b>/g) ?? []).length);
    }
  });
});
