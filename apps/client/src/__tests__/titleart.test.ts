import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BANNERS, COVER, TILES, art } from '../ui/titleArt';

describe('title art', () => {
  it('every picture named is in public/', () => {
    const names = [...BANNERS, ...TILES].flatMap((b) => [b.back, b.figure]).concat(COVER ?? undefined).filter((n): n is string => !!n);
    for (const n of new Set(names)) expect(existsSync(`public${art(n)}`), n).toBe(true);
  });
  it('the tiles cover the whole page without overlapping', () => {
    const seen = new Set<string>();
    for (const { area: [c, cs, r, rs] } of TILES) for (let x = c; x < c + cs; x++) for (let y = r; y < r + rs; y++) { expect(seen.has(`${x},${y}`)).toBe(false); seen.add(`${x},${y}`); }
    expect(seen.size).toBe(24 * 12);
  });
});
