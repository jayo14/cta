/** What the player carries and which weapon is in hand. Pure logic, no rendering. */

export type WeaponId = 'fist' | 'club' | 'glock';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  /** melee: reach (m), damage range, shove strength */
  melee?: { reach: number; damage: [number, number]; force: number; swing: number; /** always puts them on the floor */ knock?: boolean };
  /** ranged weapon using the pistol magazine */
  gun?: boolean;
}

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  fist: { id: 'fist', name: 'Fist', melee: { reach: 1.7, damage: [18, 30], force: 1, swing: 0.55 } },
  club: { id: 'club', name: 'Club', melee: { reach: 2.25, damage: [38, 60], force: 1.8, swing: 0.75 } },
  glock: { id: 'glock', name: 'Glock 17', gun: true },
};

/** Wheel / number-key order */
export const ORDER: WeaponId[] = ['fist', 'club', 'glock'];

export class Inventory {
  owned = new Set<WeaponId>(['fist']);
  current: WeaponId = 'fist';

  constructor(owned: WeaponId[] = ['fist'], current: WeaponId = 'fist') {
    for (const w of owned) this.give(w);
    this.select(current);
  }

  get spec() { return WEAPONS[this.current]; }
  has(id: WeaponId) { return this.owned.has(id); }
  give(id: WeaponId) { if (id in WEAPONS) this.owned.add(id); }

  /** Equip `id` if owned. Returns true when the weapon in hand changed. */
  select(id: WeaponId) {
    if (!this.owned.has(id) || id === this.current) return false;
    this.current = id;
    return true;
  }

  /** Next / previous owned weapon in wheel order (dir = 1 or -1), wrapping around. */
  cycle(dir: 1 | -1) {
    const list = ORDER.filter((w) => this.owned.has(w));
    const i = list.indexOf(this.current);
    const next = list[(i + dir + list.length) % list.length];
    this.select(next);
    return next;
  }

  /** Which owned weapon a weapon-wheel direction points at (angle in radians, 0 = up, clockwise). */
  static wheelPick(angle: number, slots: WeaponId[] = ORDER): WeaponId {
    const a = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const step = (Math.PI * 2) / slots.length;
    return slots[Math.floor(((a + step / 2) % (Math.PI * 2)) / step)];
  }

  toJSON() { return { owned: [...this.owned], current: this.current }; }
}
