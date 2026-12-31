const CAPS = /^(ICT|PTDF|UTILEX|LASUSTECH|LASPOTECH|SUG|CBT|SMBS)$/i, SMALL = /^(of|and|the|at|for|in|on|to)$/i;

/** A name from the map data, which is in capitals, as one would write it: "COLLEGE OF BASIC SCIENCES" → "College of Basic Sciences". */
export const title = (s: string) => s.replace(/\s*\(.*\)/, '').split(' ')
  .map((w, i) => (CAPS.test(w) ? w.toUpperCase() : i && SMALL.test(w) ? w.toLowerCase() : w.toLowerCase().replace(/(^|[-/])\p{L}/gu, (c) => c.toUpperCase()))).join(' ');

/** A distance as a phone would give it: "85 m", "340 m", "1.2 km". */
export const metres = (d: number) => (d >= 995 ? `${(d / 1000).toFixed(1)} km` : `${d < 100 ? Math.max(5, Math.round(d / 5) * 5) : Math.round(d / 10) * 10} m`);
