import { describe, it, expect } from 'vitest';
import { Vendors, WARES, okadaFare } from '../gameplay/Vendors';
import type { NPC } from '../actors/NPC';

describe('vendors', () => {
  it('okada fares start at ₦200 and rise with distance in ₦50 steps', () => {
    expect(okadaFare(0)).toBe(200);
    expect(okadaFare(1000)).toBe(650);
    expect(okadaFare(1234) % 50).toBe(0);
    expect(okadaFare(2000)).toBeGreaterThan(okadaFare(1000));
  });
  it('every ware has a price and fills some hunger', () => {
    for (const w of Object.values(WARES)) for (const it of w.items) { expect(it.price).toBeGreaterThan(0); expect(it.sapa).toBeGreaterThan(0); }
  });
  it('staffs posts near the player only, and refills a post whose vendor is gone', async () => {
    const made: { state: string; upright: boolean; position: { x: number; z: number } }[] = [];
    const v = new Vendors([{ x: 0, z: 0, yaw: 0, kind: 'water' }, { x: 500, z: 0, yaw: 0, kind: 'okada' }], async (post) => {
      const n = { state: 'idle', upright: true, position: { x: post.x, z: post.z } }; made.push(n); return n as unknown as NPC;
    });
    v.update(10, 0); await Promise.resolve();
    expect(made.length).toBe(1);
    expect(v.nearby(1, 0)?.post.kind).toBe('water');
    expect(v.nearby(10, 0)).toBeNull();
    made[0].state = 'gone';
    v.update(10, 0); await Promise.resolve();
    expect(made.length).toBe(2);
  });
});
