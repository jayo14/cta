import { dateOf, dayOf, monthOf } from '../core/Calendar';
import { clamp, lerp, rng } from '../core/math';

/**
 * The weather over Ikorodu, worked out from the date and the hour alone: a day always has the same weather,
 * so nothing has to be saved, and any jump in time lands under the right sky.
 *
 * How often it rains is measured: days of rain in each month in Lagos (Weather Atlas; February and April from
 * Weather2Travel). Storms gather on the coast from April to June and again in September and October (Ochei,
 * Orisakwe and Oluleye, 2015). Harmattan dust comes between late November and February, worst in the early
 * morning and towards evening, and it does not rain through it. How many days of dust and of great heat a
 * month has, and at what hour a storm comes, are estimates.
 */
const RAIN_DAYS = [1.5, 3, 6.4, 9, 12.4, 16.2, 13.2, 11.6, 12.7, 10.9, 4.9, 1.4];
const THUNDER = [0.2, 0.35, 0.5, 0.65, 0.65, 0.5, 0.25, 0.15, 0.5, 0.6, 0.4, 0.2];
const DUST_DAYS = [0.6, 0.35, 0, 0, 0, 0, 0, 0, 0, 0, 0.35, 0.5]; // in November only from the 20th
const HOT_DAYS = [0.35, 0.6, 0.6, 0.45, 0.25, 0.05, 0, 0, 0.05, 0.2, 0.4, 0.35];

/** Rain from one hour to another (past 24 is the next morning). `force` 1 is a downpour. */
interface Spell { from: number; to: number; force: number; thunder: boolean }
interface Day { rain: Spell[]; heat: number; /** dust at dawn, in the afternoon and in the evening */ dust: [number, number, number] }

/** What the air is like at one moment. Everything is 0 to 1. */
export interface Air {
  /** how much of the sky has fair-weather cloud in it */
  cloud: number;
  /** the low grey deck that rain falls from: hides the sun */
  gloom: number;
  rain: number;
  /** how much of that is a thunderstorm: a darker deck, lightning, gusts */
  storm: number;
  dust: number; heat: number;
  wind: number;
  /** water on the ground, and how far the low places have filled */
  wet: number; pools: number;
  /** degrees Celsius */
  temp: number;
}

/** Days of the story have the weather their scenes were written for. */
const fair: Day = { rain: [], heat: 0, dust: [0, 0, 0] };
const PINNED = new Map<number, Day>(([
  ['2026-10-19', { rain: [{ from: 20.6, to: 23.4, force: 0.75, thunder: false }] }], // the first evening is golden; the night is wet
  ['2026-10-20', {}],
  ['2026-11-02', { rain: [{ from: 13.6, to: 16.2, force: 0.9, thunder: true }] }],
  ['2027-02-14', { heat: 0.8 }], ['2027-02-15', { heat: 1 }], ['2027-02-16', { heat: 0.9 }], // the exam
  ['2027-12-05', { dust: [0.6, 0.4, 0.8] }], ['2027-12-06', { dust: [1, 0.72, 0.85] }], ['2027-12-07', { dust: [0.9, 0.35, 0.5] }], // everybody forgets how the sun looked
  ['2028-05-12', { rain: [{ from: 14.5, to: 17.6, force: 1, thunder: true }] }], // the contest
  ['2029-03-26', { rain: [{ from: 7, to: 11.2, force: 0.7, thunder: false }] }], // the call from the library
  ['2029-05-11', {}],
  ['2029-08-06', { rain: [{ from: 8.2, to: 18, force: 0.35, thunder: false }] }], // August drizzle on bad results
  ['2030-04-26', { rain: [{ from: 20.2, to: 25.6, force: 1, thunder: true }] }], // the night of the drawer
  ['2030-04-29', {}],
  ['2031-01-29', { dust: [0.4, 0.2, 0.4] }], ['2031-01-30', { dust: [0.6, 0.25, 0.3] }], ['2031-01-31', { dust: [0.3, 0, 0] }], // convocation
  ['2031-10-20', {}],
] as [string, Partial<Day>][]).map(([date, d]) => [dayOf(date), { ...fair, ...d }]));

const chance = (day: number, salt: number) => { const r = rng((day * 7919 + salt * 104729) >>> 0); r(); return r; };
const LENGTH = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const made = new Map<number, Day>();
/** The plan for one day. */
export function dayPlan(day: number): Day {
  let d = made.get(day); if (d) return d;
  d = PINNED.get(day) ?? plan(day); if (made.size > 400) made.clear(); made.set(day, d); return d;
}
function plan(day: number): Day {
  const m = monthOf(day), r = chance(day, 1);
  if (r() < RAIN_DAYS[m] / LENGTH[m]) {
    const spell = (after: number): Spell => {
      const thunder = r() < THUNDER[m], force = thunder ? 0.8 + 0.2 * r() : 0.3 + 0.5 * r();
      const from = after + (thunder ? 13 + 9 * r() * r() + 2 * r() : 18 * r()) * (after ? 0.25 : 1);
      return { from, to: from + (thunder ? 1.6 + 1.8 * r() : 2 + 4 * r()), force, thunder };
    };
    const one = spell(0), rain = [one]; if (one.to < 17 && r() < 0.35) rain.push(spell(one.to + 2));
    return { ...fair, rain };
  }
  const dust = r() < DUST_DAYS[m] && (m !== 10 || dateOf(day).getUTCDate() >= 20) ? 0.45 + 0.55 * r() : 0, stays = r() < 0.3;
  if (dust) return { ...fair, dust: [dust, dust * (stays ? 0.8 : 0.3), dust * (0.45 + 0.4 * r())] };
  return { ...fair, heat: r() < HOT_DAYS[m] ? 0.55 + 0.45 * r() : 0 };
}
const clamp01 = (v: number) => clamp(v, 0, 1);
const ease = (v: number, a: number, b: number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** 0 before `from`, 1 inside, 0 after `to`, over so many hours at either end. */
const inside = (h: number, from: number, to: number, rise: number, fall: number) => Math.min(ease(h, from, from + rise), 1 - ease(h, to - fall, to));

/** Smooth noise through time, 0..1, one new value every `step` hours. */
function wander(t: number, step: number, salt: number) {
  const k = Math.floor(t / step), at = (n: number) => chance(n, salt)(); return lerp(at(k), at(k + 1), ease(t / step - k, 0, 1));
}

/** Highs and lows of an ordinary day by month. March is hottest at 33 °C, the coolest nights are 24 °C in August (WeatherSpark's year for Lagos); the months between are drawn through those. */
const HIGH = [32, 33, 33, 32, 31, 29.5, 28.5, 28, 29, 30, 31.5, 32], LOW = [24.5, 25.5, 26, 26, 25.5, 25, 24.5, 24, 24, 24.5, 25, 24.5];

/** The air at an hour of a day. */
export function airAt(day: number, hour: number): Air {
  const t = day * 24 + hour; let gloom = 0, rain = 0, storm = 0, wet = 0, pools = 0, gust = 0;
  for (let d = day - 1; d <= day + 1; d++) for (const s of dayPlan(d).rain) {
    const h = t - d * 24;
    // the deck comes over first; the wind drops the first heavy drops, then it falls in earnest
    gloom = Math.max(gloom, inside(h, s.from - 0.75, s.to + 0.9, 0.7, 0.9) * (0.62 + 0.38 * Math.min(1, s.force * 1.3)));
    const heavy = 0.72 + 0.28 * wander(t, 0.22, 5), fall = inside(h, s.from, s.to, s.thunder ? 0.22 : 0.5, 0.6) * s.force * heavy;
    rain = Math.max(rain, fall);
    if (s.thunder) { storm = Math.max(storm, inside(h, s.from - 0.6, s.to + 0.2, 0.6, 0.8)); gust = Math.max(gust, inside(h, s.from - 0.35, s.to, 0.25, 1.2)); }
    // a road is wet minutes after it starts, and dries by the sun in an hour or two, by night in three
    const end = s.to % 24, dry = end > 16.5 || end < 7 ? 3 : 1.5, since = h - s.to;
    const got = ease(h, s.from, s.from + 0.18 / Math.max(0.35, s.force)); wet = Math.max(wet, got * (since <= 0 ? 1 : clamp01(1 - since / dry)));
    pools = Math.max(pools, ease(h, s.from + 0.1, s.from + 0.9 / s.force) * Math.min(1, 0.35 + s.force * 0.7) * (since <= 0 ? 1 : clamp01(1 - since / (dry * 2.6))));
  }
  const dust = dustAt(day, hour), heat = clamp01(dayPlan(day).heat * inside(hour, 9.5, 18, 3, 2.6));
  const m = monthOf(day), swing = hour < 6 ? 0.18 * (1 - hour / 6) : hour < 14.5 ? ease(hour, 6, 14.5) : 1 - 0.82 * ease(hour, 14.5, 24);
  const temp = LOW[m] + (HIGH[m] - LOW[m]) * swing + heat * 2.8 - gloom * 2.2 - rain * 1.8 - dust * 3.2 * (1 - 0.7 * swing);
  const breeze = 0.12 + 0.22 * wander(t, 3, 3);
  return {
    cloud: clamp01(0.38 + 0.36 * wander(t, 4, 2) - heat * 0.22 - (m === 11 || m === 0 ? 0.1 : 0) + (m > 3 && m < 9 ? 0.08 : 0)),
    gloom, rain, storm, dust, heat, wet, pools, temp, wind: clamp01(Math.max(breeze, gust, gloom * 0.4, dust * 0.38)),
  };
}

/** Dust hangs over day after day, so it runs through the dawn, afternoon and evening of each day in turn. */
function dustAt(day: number, hour: number) {
  const now = dayPlan(day).dust, knots: [number, number][] = [[-4, dayPlan(day - 1).dust[2]], [5, now[0]], [8, now[0]], [13, now[1]], [16, now[1]], [20, now[2]], [29, dayPlan(day + 1).dust[0]]];
  let i = 0; while (i < knots.length - 2 && hour > knots[i + 1][0]) i++;
  const [h0, a] = knots[i], [h1, b] = knots[i + 1]; return lerp(a, b, ease(hour, h0, h1));
}

export const SKIES = ['clear', 'cloudy', 'drizzle', 'rain', 'storm', 'after', 'heat', 'haze'];
/** Holds the sky to one kind, for looking at it (?weather=storm). */
export function hold(kind: string): ((a: Air) => Air) | null {
  const base = { gloom: 0, rain: 0, storm: 0, dust: 0, heat: 0, wet: 0, pools: 0 };
  const kinds: Record<string, Partial<Air>> = {
    clear: { cloud: 0.35 }, cloudy: { cloud: 0.8 }, drizzle: { gloom: 0.75, rain: 0.25, wet: 1, pools: 0.4 }, rain: { gloom: 0.95, rain: 0.65, wet: 1, pools: 0.8, wind: 0.35 },
    storm: { gloom: 1, rain: 1, storm: 1, wet: 1, pools: 1, wind: 1 }, after: { cloud: 0.5, wet: 0.9, pools: 1 }, heat: { cloud: 0.25, heat: 1, temp: 36.5 }, haze: { cloud: 0.4, dust: 1, wind: 0.35 },
  };
  const k = kinds[kind]; return k ? (a) => ({ ...a, ...base, temp: a.temp + (a.gloom - (k.gloom ?? 0)) * 2.2 + (a.rain - (k.rain ?? 0)) * 1.8, ...k }) : null; // rain cools the air here too
}

/** Where the wind blows to, as a direction on the map: storms come from the east, the monsoon from the south-west, harmattan from the north-east. */
export function windTo(a: Air): [number, number] {
  const x = lerp(lerp(0.75, -0.95, a.storm), -0.7, a.dust), z = lerp(lerp(-0.6, 0.2, a.storm), 0.7, a.dust), l = Math.hypot(x, z) || 1;
  return [x / l, z / l];
}
/** How many of the people who would be outside still are: few in a downpour, and in great heat they keep to the shade. */
export const outdoors = (a: Air) => clamp01(1 - 0.6 * a.rain - 0.15 * a.storm - 0.25 * a.heat);
/**
 * How much of their usual speed drivers keep. The American road office measures 10 to 25% off on wet city roads, and
 * 10 to 12% off where visibility is low.
 */
export const driverSpeed = (a: Air) => 1 - Math.max(0.1 * a.wet + 0.15 * a.rain, 0.12 * a.dust);

/** What a person would call it, for the screen. */
export function describe(a: Air, night: boolean): { icon: 'sun' | 'moon' | 'cloud' | 'rain' | 'storm' | 'haze' | 'heat'; word: string } {
  if (a.rain > 0.06) return a.storm > 0.4 ? { icon: 'storm', word: 'Storm' } : { icon: 'rain', word: a.rain > 0.45 ? 'Heavy rain' : 'Rain' };
  if (a.dust > 0.3) return { icon: 'haze', word: 'Harmattan haze' };
  if (a.heat > 0.5) return { icon: 'heat', word: 'Very hot' };
  if (a.gloom > 0.45 || a.cloud > 0.72) return { icon: 'cloud', word: 'Cloudy' };
  return night ? { icon: 'moon', word: 'Clear' } : { icon: 'sun', word: 'Sunny' };
}
