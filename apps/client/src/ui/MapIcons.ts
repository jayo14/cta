/** What the signs on the map mean. */
export type Kind = 'mission' | 'person' | 'class' | 'target' | 'home' | 'gate' | 'lectures' | 'library' | 'computers' | 'office' | 'union' | 'food' | 'health' | 'sport' | 'farm' | 'okada' | 'keke' | 'security' | 'building';

/** The order of the legend, and its words. */
export const KINDS: Record<Kind, string> = {
  mission: 'Mission', person: 'Someone to meet', class: 'Next class', target: 'Your target', home: 'Your room', gate: 'Gate', library: 'Library', lectures: 'Lectures and labs', computers: 'Computers',
  office: 'Offices', union: 'Students\' Union', food: 'Food and drink', health: 'Medical Centre', sport: 'Sport', farm: 'Farm', okada: 'Okada', keke: 'Keke park', security: 'Security', building: 'Building',
};

/** The few signs that have a colour of their own; all others are white. */
export const TINT: Partial<Record<Kind, string>> = { mission: '#f2c200', person: '#f2c200', class: '#8fd0ff', target: '#c67bff', home: '#5fd08a' };

/** Drawn for this game on a 24 by 24 sheet, filled by the even-odd rule. */
export const ICONS: Record<Kind, string> = {
  mission: 'M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19z',
  person: 'M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19z',
  class: 'M12 4.2.9 9.7 12 15.2l7.7-3.8v5.4h1.8v-6.3l1.6-.8zM5.4 13.5v4c1.7 1.6 4 2.5 6.6 2.5s4.9-.9 6.6-2.5v-4L12 16.8z',
  target: 'M12 1.8a7.9 7.9 0 0 0-7.9 7.9c0 5.6 7.9 12.5 7.9 12.5s7.9-6.9 7.9-12.5A7.9 7.9 0 0 0 12 1.8zm0 4.7a3.2 3.2 0 1 1 0 6.4 3.2 3.2 0 0 1 0-6.4z',
  home: 'M12 2.6 1.6 11.6h3V21h5.6v-5.8h3.6V21h5.6v-9.4h3z',
  gate: 'M2.2 21.3V6.6l1.1-3h2.6l1.1 3v1.2h10V6.6l1.1-3h2.6l1.1 3v14.7h-4.4v-5.6a5.4 5.4 0 0 0-10.8 0v5.6z',
  lectures: 'M12 4.2.9 9.7 12 15.2l7.7-3.8v5.4h1.8v-6.3l1.6-.8zM5.4 13.5v4c1.7 1.6 4 2.5 6.6 2.5s4.9-.9 6.6-2.5v-4L12 16.8z',
  library: 'M11.2 5.9C9 4.4 5.4 3.8 1.7 4.1v14.5c3.6-.3 7.1.2 9.5 1.9zM12.8 5.9c2.2-1.5 5.8-2.1 9.5-1.8v14.5c-3.6-.3-7.1.2-9.5 1.9z',
  computers: 'M1.9 3.6h20.2v13.2h-8v2.2h3.3v2.2H6.6V19h3.3v-2.2h-8zM4.3 6v8.4h15.4V6z',
  office: 'M12 2.3 1.9 7.5v2.2h20.2V7.5zM4 11.1h3v6.5H4zM10.5 11.1h3v6.5h-3zM17 11.1h3v6.5h-3zM1.9 19h20.2v2.6H1.9z',
  union: 'M8.3 3.4a3.7 3.7 0 1 1 0 7.4 3.7 3.7 0 0 1 0-7.4zM1 20.4c0-4.7 3-8 7.3-8s7.3 3.3 7.3 8zM16.7 5.2a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM17.3 20.4c0-3-.9-5.5-2.5-7.2.6-.2 1.2-.3 1.9-.3 3.7 0 6.3 2.9 6.3 7.5z',
  food: 'M4.5 1.9v7.1c0 1.5.9 2.7 2.2 3.2v9.9h2.8v-9.9c1.3-.5 2.2-1.7 2.2-3.2V1.9h-1.7v6h-1V1.9H7.2v6h-1v-6zM18.9 1.9c-2.9 1.2-4.5 4.4-4.5 8.3v4.2h2v7.7h2.9V1.9z',
  health: 'M8.6 2.4h6.8v6.2h6.2v6.8h-6.2v6.2H8.6v-6.2H2.4V8.6h6.2z',
  sport: 'M12 2.2a9.8 9.8 0 1 0 0 19.6 9.8 9.8 0 0 0 0-19.6zM12 7.7l4.1 3-1.6 4.8h-5l-1.6-4.8zM11.3 4.2l.7.5.7-.5v2.2l-.7.5-.7-.5zM5 9.2l2.1 1-.2.7-2.3.3zM19 9.2l-2.1 1 .2.7 2.3.3zM8.2 16.5l1 .8-1 2.1-1.3-1zM15.8 16.5l-1 .8 1 2.1 1.3-1z',
  farm: 'M12.9 22.2h-2.4c.1-3.6.2-6-.2-8.2C4.7 14.7 2.1 11.7 2 6.3c4.6-.1 7.7 1.5 9 5 .9-4.7 4.5-7.9 11-7.9-.2 6.8-3.3 10-9.3 9.8.3 2.7.3 5.6.2 9z',
  okada: 'M5 12.4a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zm0 2.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM19 12.4a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zm0 2.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM2.3 8.3h7l2 1.5h3.1l.9-2.6h-2.4V4.7h5.3l2.3 6.3c-3 .1-5.3 2.5-5.5 5.9H10.9c-.2-3.2-2.4-5.4-5.2-5.6z',
  keke: 'M2 4.8h14.3l3.9 6 2.1 1.3v5.7h-1.9a2.9 2.9 0 0 1-5.7 0H9.3a2.9 2.9 0 0 1-5.7 0H1.7v-8zM4.3 7.3 4 10.9h4.3V7.3zM10.7 7.3v3.6h6.6l-2.3-3.6z',
  security: 'M12 1.8 3.3 5v6.3c0 5.4 3.5 9 8.7 11 5.2-2 8.7-5.6 8.7-11V5z',
  building: 'M12 6.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11z',
};

/** The sign as part of a page (the legend, the card). */
export const iconSvg = (k: Kind, size = 18) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[k]}" fill="${TINT[k] ?? '#fff'}" fill-rule="evenodd"/></svg>`;

const paths = new Map<Kind, Path2D>();
/** The sign on a canvas, `size` pixels high round (x, y), with a dark rim so that it stands out on anything. `letter`: on the plain discs. */
export function drawIcon(g: CanvasRenderingContext2D, k: Kind, x: number, y: number, size: number, letter = '') {
  let p = paths.get(k); if (!p) paths.set(k, p = new Path2D(ICONS[k]));
  const u = size / 24;
  g.save(); g.translate(x - size / 2, k === 'target' ? y - size * 0.93 : y - size / 2); g.scale(u, u);
  g.lineJoin = 'round'; g.lineWidth = 3.2 / Math.max(u, 0.5); g.strokeStyle = 'rgba(6,8,11,.92)'; g.stroke(p);
  g.fillStyle = TINT[k] ?? '#fff'; g.fill(p, 'evenodd');
  if (letter) { g.fillStyle = '#14171b'; g.font = '800 14px "Barlow Condensed", Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(letter, 12, 12.8); }
  g.restore();
}
