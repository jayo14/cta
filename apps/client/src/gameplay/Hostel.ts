/** Hostel-room rules: sleeping, outfits and the wardrobe stash. Pure logic, no rendering. */

export interface Outfit { name: string; color: number | null }
export const OUTFITS: Outfit[] = [
  { name: 'Campus Casual', color: null },
  { name: 'Ankara Blue', color: 0x1f5fa8 },
  { name: 'Super Eagles Green', color: 0x0b7a3e },
  { name: 'Owambe Gold', color: 0xd4a017 },
  { name: 'All Black Everything', color: 0x18181b },
  { name: 'Sunday White', color: 0xf2f2ee },
  { name: 'Lagos Red', color: 0xb3202a },
];

/**
 * Sleep until 7am if it is evening or night, otherwise nap for 4 hours.
 * Returns the hour you wake (0..24) and how long you slept.
 */
export function sleepUntil(hour: number): { wake: number; slept: number } {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 19 || h < 5) {
    const slept = h >= 19 ? 24 - h + 7 : 7 - h;
    return { wake: 7, slept };
  }
  return { wake: (h + 4) % 24, slept: 4 };
}

/** Sleeping makes you hungrier: sapa (food) drops a little per hour slept, but never below a floor. */
export function sapaAfterSleep(sapa: number, slept: number) {
  return Math.max(0.1, sapa - slept * 0.02);
}

/** Wardrobe stash: money hidden in the wardrobe is safe when you get wasted or busted. */
export function deposit(money: number, stash: number) { return { money: 0, stash: stash + Math.max(0, money) }; }
export function withdraw(money: number, stash: number) { return { money: money + stash, stash: 0 }; }

/** The spare-ammo box in the wardrobe refills once per in-game day. */
export function canTakeAmmo(day: number, lastDay: number | undefined) { return lastDay === undefined || day > lastDay; }
