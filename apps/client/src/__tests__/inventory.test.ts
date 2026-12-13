import { describe, it, expect } from 'vitest';
import { Inventory, WEAPONS } from '../gameplay/Inventory';

describe('inventory', () => {
  it('always has fists and starts with them', () => {
    const inv = new Inventory();
    expect(inv.current).toBe('fist');
    expect(inv.has('fist')).toBe(true);
  });
  it('only selects owned weapons', () => {
    const inv = new Inventory();
    expect(inv.select('glock')).toBe(false);
    inv.give('glock');
    expect(inv.select('glock')).toBe(true);
    expect(inv.spec.gun).toBe(true);
  });
  it('cycles through owned weapons in order, wrapping', () => {
    const inv = new Inventory(['fist', 'club', 'glock']);
    expect(inv.cycle(1)).toBe('club');
    expect(inv.cycle(1)).toBe('glock');
    expect(inv.cycle(1)).toBe('fist');
    expect(inv.cycle(-1)).toBe('glock');
  });
  it('skips weapons you do not own', () => {
    const inv = new Inventory(['fist', 'glock']);
    expect(inv.cycle(1)).toBe('glock');
  });
  it('picks wheel slots by direction', () => {
    expect(Inventory.wheelPick(0)).toBe('fist');
    expect(Inventory.wheelPick((Math.PI * 2) / 3)).toBe('club');
    expect(Inventory.wheelPick(-(Math.PI * 2) / 3)).toBe('glock');
    expect(Inventory.wheelPick(0.4)).toBe('fist');
  });
  it('club hits harder and further than fists', () => {
    expect(WEAPONS.club.melee!.reach).toBeGreaterThan(WEAPONS.fist.melee!.reach);
    expect(WEAPONS.club.melee!.damage[0]).toBeGreaterThan(WEAPONS.fist.melee!.damage[1]);
  });
  it('restores from a save', () => {
    const inv = new Inventory(['fist', 'club'], 'club');
    expect(inv.toJSON()).toEqual({ owned: ['fist', 'club'], current: 'club' });
  });
});
