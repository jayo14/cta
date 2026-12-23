/**
 * The campus day, as data. Pure functions of the in-game hour, so they are easy to test and tune.
 *
 * - Lectures run on the hour from 08:00 to 17:00. Around each change (±10 min) students pour out of
 *   lecture buildings and the crowd surges.
 * - Morning: hostels empty toward lectures. Lunch (12–14): the cafeteria pulls people in.
 *   Evening: everyone drifts back to the hostels. Night: a few stragglers.
 */

export type Goal = 'lecture' | 'hostel' | 'cafeteria' | 'library' | 'admin';
export const GOALS: Goal[] = ['lecture', 'hostel', 'cafeteria', 'library', 'admin'];

/** Building roles that count as each goal. */
export const GOAL_ROLES: Record<Goal, string[]> = {
  lecture: ['faculty', 'lecture', 'hall', 'ict'],
  hostel: ['hostel'],
  cafeteria: ['cafeteria'],
  library: ['library'],
  admin: ['admin', 'senate', 'health', 'staff'],
};

const smooth = (e0: number, e1: number, x: number) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const wrap24 = (h: number) => ((h % 24) + 24) % 24;

/** 0..1: how strongly a class change is happening now (1 exactly on the hour, 0 beyond ±10 min). */
export function classChange(hour: number) {
  const h = wrap24(hour);
  const nearest = Math.round(h);
  if (nearest < 8 || nearest > 17) return 0;
  const minutes = Math.abs(h - nearest) * 60;
  return 1 - smooth(0, 10, minutes);
}

/** Baseline share of the peak crowd out of doors at this hour, before class-change surges. */
export function baseDensity(hour: number) {
  const h = wrap24(hour);
  const rise = smooth(5.5, 8, h);       // campus wakes up
  const fall = 1 - smooth(18, 22.5, h); // and empties after dark
  return 0.2 + 0.48 * rise * fall;      // 0.2 at night (readers, night owls), 0.68 by day
}

/** Share (0..1) of the peak pedestrian count to keep alive at this hour. Peak = 1 at a class change. */
export function crowdDensity(hour: number) {
  const b = baseDensity(hour);
  return Math.min(1, b + (1 - b) * classChange(hour));
}

/** Where people are heading at this hour: weights over GOALS (not normalised). */
export function goalWeights(hour: number): Record<Goal, number> {
  const h = wrap24(hour), cc = classChange(hour);
  const lunch = smooth(11.5, 12.5, h) * (1 - smooth(13.5, 14.5, h));
  const evening = smooth(16, 19, h);
  const morning = smooth(6, 7.5, h) * (1 - smooth(10, 12, h));
  const night = h < 6 || h > 21;
  return {
    lecture: night ? 0.05 : (1.2 + morning * 1.5 + cc * 1.6) * (1 - evening * 0.85),
    hostel: night ? 3 : 0.3 + evening * 2.6,
    cafeteria: 0.25 + lunch * 2.4 + (night ? 0 : 0.15),
    library: night ? 0.1 : 0.35 + evening * 0.2,
    admin: night ? 0 : 0.35 * (1 - evening),
  };
}

/** Where new people come out of: at a class change mostly lecture halls; in the morning the hostels. */
export function originWeights(hour: number): Record<Goal, number> {
  const h = wrap24(hour), cc = classChange(hour);
  const morning = smooth(6, 7.5, h) * (1 - smooth(8.5, 9.5, h)); // hostels empty before the 8:00 lectures
  const lunchEnd = smooth(13, 14, h) * (1 - smooth(14.5, 15.5, h));
  return {
    lecture: 0.8 + cc * 4 + smooth(16, 17.5, h) * 1.5,
    hostel: 0.5 + morning * 3,
    cafeteria: 0.3 + lunchEnd * 1.5,
    library: 0.3,
    admin: 0.3,
  };
}

/** Pick a key from a weight table, skipping keys `allowed` rejects. */
export function pickWeighted<K extends string>(w: Record<K, number>, rand = Math.random, allowed: (k: K) => boolean = () => true): K | null {
  const keys = (Object.keys(w) as K[]).filter((k) => w[k] > 0 && allowed(k));
  const total = keys.reduce((s, k) => s + w[k], 0);
  if (total <= 0) return null;
  let r = rand() * total;
  for (const k of keys) { r -= w[k]; if (r <= 0) return k; }
  return keys[keys.length - 1];
}
