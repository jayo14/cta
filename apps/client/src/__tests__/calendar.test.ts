import { describe, expect, it } from 'vitest';
import { DAY_MINUTES, dateOf, dayOf, epochDays, FIRST_DAY, longDate, monthOf, moonAt, moonLit, moonPosition, shortDate, starFrame, sunAt, sunLongitude } from '../core/Calendar';
import { DAYS, weekday } from '../gameplay/Academics';

const DEG = 180 / Math.PI, v = () => ({ x: 0, y: 0, z: 0 });
const altitude = (day: number, hour: number) => Math.asin(sunAt(day, hour, v()).y) * DEG;
/** the hour the sun's middle crosses the horizon between two hours */
const crossing = (day: number, a: number, b: number) => { for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (altitude(day, a) * altitude(day, m) <= 0) b = m; else a = m; } return a; };
/** a moment in UTC as the game counts it */
const at = (iso: string) => { const t = new Date(iso), day = dayOf(iso.slice(0, 10)); return [day, t.getUTCHours() + t.getUTCMinutes() / 60 + 1] as const; };
const apart = (iso: string) => { const n = epochDays(...at(iso)), d = (moonPosition(n)[0] - sunLongitude(n)) * DEG; return ((d % 360) + 360) % 360; };

describe('dates', () => {
  it('gives a player over twenty minutes of daylight', () => {
    const day = dayOf('2026-10-19'), light = crossing(day, 17, 20) - crossing(day, 5, 8);
    expect(light * DAY_MINUTES / 24).toBeGreaterThan(20); expect(light * DAY_MINUTES / 24).toBeLessThan(30);
  });
  it('starts on the first day of clearance, a Monday', () => {
    expect(longDate(FIRST_DAY)).toBe('Monday 19 October 2026');
    expect(shortDate(FIRST_DAY)).toBe('Mon 19 Oct');
    expect(dayOf('2026-10-19')).toBe(FIRST_DAY);
    expect(monthOf(FIRST_DAY)).toBe(9);
  });
  it('keeps the weekday the timetable uses, through years and leap days', () => {
    for (const iso of ['2026-11-02', '2027-02-15', '2028-02-29', '2028-03-01', '2031-01-27']) {
      const day = dayOf(iso);
      expect(dateOf(day).toISOString().slice(0, 10)).toBe(iso);
      expect(longDate(day).startsWith(DAYS[weekday(day)])).toBe(true);
    }
  });
});

describe('the sun over Ikorodu', () => {
  it('rises and sets when it does in Lagos', () => {
    // published times are for the sun's upper edge seen through the air, about 3.5 minutes outside these
    const oct = dayOf('2026-10-19'), jun = dayOf('2027-06-21'), jan = dayOf('2027-02-01');
    expect(crossing(oct, 5, 8)).toBeCloseTo(6.6, 1); expect(crossing(oct, 17, 20)).toBeCloseTo(18.43, 1);
    expect(crossing(jun, 5, 8)).toBeGreaterThan(6.5); expect(crossing(jun, 17, 20)).toBeGreaterThan(18.95);
    expect(crossing(jan, 5, 8)).toBeGreaterThan(7); // the latest sunrises of the year
  });
  it('stands due south at noon in December, due north in June, and never lower than 60° at noon', () => {
    const noon = (iso: string) => { let best = v(); for (let h = 11; h < 14; h += 0.01) { const s = sunAt(dayOf(iso), h, v()); if (s.y > best.y) best = s; } return best; };
    expect(noon('2026-12-21').z).toBeGreaterThan(0.45); expect(noon('2027-06-21').z).toBeLessThan(-0.25);
    expect(Math.asin(noon('2026-12-21').y) * DEG).toBeCloseTo(60, 0); expect(Math.asin(noon('2027-06-21').y) * DEG).toBeCloseTo(73.2, 0);
  });
  it('rises in the east, sets in the west, and moves little by little even across midnight', () => {
    expect(sunAt(1, 7, v()).x).toBeGreaterThan(0.9); expect(sunAt(1, 18, v()).x).toBeLessThan(-0.9);
    let last = sunAt(1, 0, v());
    for (let k = 1; k < 60 * 72; k++) { const s = sunAt(1 + Math.floor(k / 1440), (k % 1440) / 60, v()), step = Math.hypot(s.x - last.x, s.y - last.y, s.z - last.z); expect(step).toBeLessThan(0.0045); last = s; }
  });
});

describe('the moon', () => {
  it('meets the sun at solar eclipses and stands opposite at lunar ones', () => {
    for (const iso of ['2026-08-12T17:37:00Z', '2027-08-02T10:05:00Z', '2027-02-06T15:56:00Z']) { const d = apart(iso); expect(Math.min(d, 360 - d)).toBeLessThan(0.6); expect(moonLit(...at(iso))).toBeLessThan(0.001); }
    for (const iso of ['2026-03-03T11:38:00Z', '2028-12-31T16:48:00Z']) { expect(Math.abs(apart(iso) - 180)).toBeLessThan(0.6); expect(moonLit(...at(iso))).toBeGreaterThan(0.999); }
  });
  it('is up in the evening at first quarter and all night when full', () => {
    expect(moonLit(1, 19)).toBeGreaterThan(0.5); expect(moonLit(1, 19)).toBeLessThan(0.75);
    expect(moonAt(1, 19, v()).y).toBeGreaterThan(0.6);
    const full = dayOf('2026-10-26'); expect(moonLit(full, 5)).toBeGreaterThan(0.99); expect(moonAt(full, 0.5, v()).y).toBeGreaterThan(0.8);
  });
});

it('turns the stars round the pole, low in the north, once in just under a day', () => {
  const f = starFrame(1, 0), g = starFrame(1, 23 + 56 / 60 + 4 / 3600);
  expect(Math.asin(f[7]) * DEG).toBeCloseTo(6.6, 5); expect(f[8]).toBeLessThan(-0.99);
  f.forEach((x, i) => expect(g[i]).toBeCloseTo(x, 3));
  const dot = (a: number, b: number) => f[a] * f[b] + f[a + 1] * f[b + 1] + f[a + 2] * f[b + 2];
  expect(dot(0, 0)).toBeCloseTo(1, 6); expect(dot(0, 3)).toBeCloseTo(0, 6); expect(dot(3, 6)).toBeCloseTo(0, 6);
});
