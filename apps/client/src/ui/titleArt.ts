/**
 * The pictures of the loading screen and the title page. Every name is a file in public/assets/title/, as .webp.
 * To use your own art, save it over the file of the same name: a `back` is 1600×900 or larger, a `figure` is a
 * person cut out on a transparent background, cropped tight, with the legs running off the bottom edge.
 */
export interface Banner { back: string; figure: string; /** centre of the figure, % from the left */ x: number; name: string; line: string }

export const BANNERS: Banner[] = [
  { back: 'tobi-back', figure: 'tobi', x: 66, name: 'Tobi Adeyemi', line: '100 level, Mechanical Engineering' },
  { back: 'amaka-back', figure: 'amaka', x: 58, name: 'Amaka Okafor', line: '100 level, Computer Science' },
  { back: 'agent-back', figure: 'agent', x: 68, name: 'The Plug', line: '"My guy dey ICT"' },
  { back: 'bello-back', figure: 'bello', x: 60, name: 'Mr. Bello', line: 'Bursary. Not on seat' },
];

/** Title page tiles: `area` is column start / span and row start / span on a 24 × 12 grid; `pos` is where the back is cropped. */
export interface Tile { back: string; figure?: string; area: [col: number, cols: number, row: number, rows: number]; pos?: string; /** figure height in % of the tile, its centre in % and its foot below the tile's edge in % */ size?: number; x?: number; drop?: number; flip?: boolean }

export const TILES: Tile[] = [
  { back: 'air-back', area: [1, 6, 1, 5], pos: '60% 60%' },
  { back: 'amaka-back', figure: 'amaka', area: [7, 6, 1, 7], pos: '85% 40%', size: 150, x: 46, drop: 64 },
  { back: 'tobi-back', figure: 'tobi', area: [13, 6, 1, 7], pos: '20% 30%', size: 150, x: 54, drop: 64 },
  { back: 'agent-back', area: [19, 6, 1, 4], pos: '40% 70%' },
  { back: 'bello-back', figure: 'bello', area: [1, 6, 6, 7], pos: '100% 50%', size: 128, x: 50, drop: 42 },
  { back: 'tobi-back', area: [7, 6, 8, 5], pos: '48% 72%' },
  { back: 'gate-back', figure: 'run', area: [13, 6, 8, 5], pos: '10% 60%', size: 112, x: 62, drop: 16, flip: true },
  { back: 'agent-back', figure: 'agent', area: [19, 6, 5, 8], pos: '80% 60%', size: 124, x: 52, drop: 38 },
];

/** One finished picture for the whole title page in place of the tiles, e.g. 'cover'. */
export const COVER: string | null = null;

export const art = (name: string) => `/assets/title/${name}.webp`;
