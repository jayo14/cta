/**
 * The game's days as real dates, and where the sun, the moon and the stars stand over Ikorodu on them.
 *
 * Day 0 is Sunday 18 October 2026. A new game starts on day 1, Monday 19 October 2026: the first day of
 * freshers' registration and clearance on the school's own calendar (docs/reference/lasustech-today.md).
 */
const DAY = 86_400_000, DAY0 = Date.UTC(2026, 9, 18), J2000 = Date.UTC(2000, 0, 1, 12);
export const FIRST_DAY = 1;
/** Real minutes in one game day: two to the hour, as in GTA V. It was 24, and night came too soon. */
export const DAY_MINUTES = 48;

const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const dateOf = (day: number) => new Date(DAY0 + Math.floor(day) * DAY);
/** The game day of a date written YYYY-MM-DD. */
export const dayOf = (iso: string) => Math.round((Date.parse(iso) - DAY0) / DAY);
/** 0 = January */
export const monthOf = (day: number) => dateOf(day).getUTCMonth();
/** "Mon 19 Oct" */
export const shortDate = (day: number) => { const d = dateOf(day); return `${WEEK[d.getUTCDay()].slice(0, 3)} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()].slice(0, 3)}`; };
/** "Monday 19 October 2026" */
export const longDate = (day: number) => { const d = dateOf(day); return `${WEEK[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };

const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
/** "Two weeks later", for so many days gone by. */
export function later(days: number) {
  const say = (n: number, unit: string) => `${COUNT[n] ?? n} ${unit}${n === 1 ? '' : 's'} later`;
  if (days <= 1) return days < 1 ? 'Later that day' : 'The next day';
  return days < 12 ? say(days, 'day') : days < 45 ? say(Math.round(days / 7), 'week') : days < 340 ? say(Math.round(days / 30.44), 'month') : say(Math.round(days / 365.25), 'year');
}

// ------------------------------------------------------------------ the sky over 6.6° N, 3.5° E, an hour ahead of UTC
const RAD = Math.PI / 180, LAT = 6.6 * RAD, LON = 3.5, ZONE = 1, SIN = Math.sin(LAT), COS = Math.cos(LAT);
export interface Vec { x: number; y: number; z: number }
/** Days since the astronomers' epoch, noon on 1 January 2000 UTC. */
export const epochDays = (day: number, hour: number) => (DAY0 - J2000) / DAY + day + (hour - ZONE) / 24;
/** Local sidereal time as an angle: how far the star sphere has turned. */
export const sidereal = (n: number) => (((280.46061837 + 360.98564736629 * n + LON) % 360) + 360) % 360 * RAD;

/** Unit vector to a point of the sky in the game's axes (+x east, +y up, +z south), from its hour angle and declination. */
function toward(H: number, dec: number, out: Vec) {
  const c = Math.cos(dec), s = Math.sin(dec);
  out.x = -c * Math.sin(H); out.y = SIN * s + COS * c * Math.cos(H); out.z = SIN * c * Math.cos(H) - COS * s;
  return out;
}
function fromEcliptic(lon: number, lat: number, n: number, out: Vec) {
  const e = (23.439 - 4e-7 * n) * RAD, sl = Math.sin(lon), cl = Math.cos(lon), sb = Math.sin(lat), cb = Math.cos(lat);
  const ra = Math.atan2(sl * Math.cos(e) - (sb / cb) * Math.sin(e), cl), dec = Math.asin(sb * Math.cos(e) + cb * Math.sin(e) * sl);
  return toward(sidereal(n) - ra, dec, out);
}

/** Ecliptic longitude of the sun (radians), by the Astronomical Almanac's short formula: good to 0.01°. */
export function sunLongitude(n: number) {
  const g = (357.528 + 0.9856003 * n) * RAD;
  return (280.46 + 0.9856474 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
}
/** Ecliptic longitude and latitude of the moon (radians), by the same book's short formula: good to about 0.3°. */
export function moonPosition(n: number): [lon: number, lat: number] {
  const T = n / 36525, s = (a: number, b: number) => Math.sin((a + b * T) * RAD);
  return [
    (218.32 + 481267.881 * T + 6.29 * s(135, 477198.87) - 1.27 * s(259.3, -413335.36) + 0.66 * s(235.7, 890534.22)
      + 0.21 * s(269.9, 954397.74) - 0.19 * s(357.5, 35999.05) - 0.11 * s(186.5, 966404.03)) * RAD,
    (5.13 * s(93.3, 483202.02) + 0.28 * s(228.2, 960400.89) - 0.28 * s(318.3, 6003.15) - 0.17 * s(217.6, -407332.21)) * RAD,
  ];
}

export const sunAt = <T extends Vec>(day: number, hour: number, out: T): T => { const n = epochDays(day, hour); fromEcliptic(sunLongitude(n), 0, n, out); return out; };
export const moonAt = <T extends Vec>(day: number, hour: number, out: T): T => { const n = epochDays(day, hour), [lon, lat] = moonPosition(n); fromEcliptic(lon, lat, n, out); return out; };
/** How much of the moon's face is lit, 0 (new) to 1 (full). */
export function moonLit(day: number, hour: number) {
  const n = epochDays(day, hour), [lon, lat] = moonPosition(n);
  return (1 - Math.cos(lat) * Math.cos(lon - sunLongitude(n))) / 2;
}
/** The star sphere's own axes seen from the ground, as three rows: a direction times this is fixed among the stars. */
export function starFrame(day: number, hour: number): number[] {
  const t = sidereal(epochDays(day, hour)), s = Math.sin(t), c = Math.cos(t);
  return [-s, COS * c, SIN * c, c, COS * s, SIN * s, 0, SIN, -COS];
}
