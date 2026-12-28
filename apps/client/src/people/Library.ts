/**
 * The wardrobe on disk (made by tools/people): one small file per garment, hairstyle, shoe or accessory, one per body,
 * and people.json, which says what there is. Files are fetched when somebody first needs them and kept.
 */
export type Sex = 'male' | 'female';
export type Slot = 'top' | 'bottom' | 'dress' | 'jacket' | 'over' | 'neck' | 'rain' | 'veil' | 'hair' | 'shoes' | 'socks' | 'hat' | 'eyes' | 'ears' | 'wrist' | 'hip';
export interface Item {
  slot: Slot; sex: Sex;
  /** heights of its lower and upper edge on the standard figure, metres */
  low?: number; high?: number; sleeve?: boolean; tuck?: boolean; waist?: boolean; belt?: boolean; whole?: boolean; robe?: boolean;
  thin?: boolean; hood?: boolean; hair?: string; empty?: boolean; long?: boolean; bare?: boolean; over?: string;
  /** how far a shoe lifts the foot off the ground, metres */
  lift?: number; slots?: number;
  /** where a picture goes on the chest (print) and the back: middle x, y and size on the flat cloth, metres */
  print?: { print?: [number, number, number]; back_print?: [number, number, number] };
}
export interface Manifest {
  items: Record<string, Item>;
  body: Record<Sex, { faces: number; young: number; moves: string[]; axes: string[]; tall: number; brows: number; /** the women's faces: two of the pictures her_0 … her_4 and how much of the second */ mixes?: [number, number, number][] }>;
  prints: { names: string[]; size: number[]; tiles: string[] };
}
type Arr = Int16Array | Int8Array | Uint8Array | Uint16Array | Uint32Array;
export interface Box { head: any; a: Record<string, Arr> }
/** metres: places, shape changes, and on the women's heads the same but finer: shape changes and movements, and the small parts of the face */
export const MM = 1e-4, DELTA = 1 / 2500, FINE = 1 / 50000, TINY = 1e-5, UV = 1 / 8192, HAIR_UV = 1 / 512;
const DIR = '/assets/people/';
const TYPES: Record<string, any> = { i2: Int16Array, i1: Int8Array, u1: Uint8Array, u2: Uint16Array, u4: Uint32Array };

/** Reads one file made by `box` in tools/people/pack.py. */
export async function openBox(gz: ArrayBuffer): Promise<Box> {
  const b = await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(b).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), a: Record<string, Arr> = {};
  for (const [k, [type, shape, at]] of Object.entries(head.arrays as Record<string, [string, number[], number]>)) a[k] = new TYPES[type](b, 4 + n + at, shape.reduce((p, q) => p * q, 1));
  return { head, a };
}

async function get(url: string) {
  for (let k = 0; ; k++) {
    try { const r = await fetch(url); if (r.ok) return r; if (k || r.status === 404) return null; } catch { if (k) return null; }
    await new Promise((r) => setTimeout(r, 400)); // on a poor line one file in many may drop out
  }
}

let manifest: Promise<Manifest | null> | null = null, known: Manifest | null = null;
export function loadManifest(): Promise<Manifest | null> { return (manifest ??= get(DIR + 'people.json').then(async (r) => (known = r ? await r.json() : null))); }
/** What there is to wear; null until loadManifest has finished. */
export function wardrobe() { return known; }

const boxes = new Map<string, Promise<Box | null>>(), open = new Map<string, Box>();
export function loadItem(name: string): Promise<Box | null> {
  let p = boxes.get(name);
  if (!p) boxes.set(name, (p = get(`${DIR}${name}.bin`).then(async (r) => { if (!r) { console.warn('[people] missing', name); return null; } const b = await openBox(await r.arrayBuffer()); open.set(name, b); return b; })));
  return p;
}
export function item(name: string) { return open.get(name); }

/** A picture whose four grey quarters are the four channels: read back as RGBA, at half the file's size or smaller. */
export async function loadLayers(name: string, size: number, cols = 1, rows = 1): Promise<Uint8Array[] | null> {
  const r = await get(`${DIR}${name}.webp`); if (!r) return null;
  const S = size * 2, bmp = await createImageBitmap(await r.blob(), { resizeWidth: S * cols, resizeHeight: S * rows, resizeQuality: 'high' });
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(S, S) : Object.assign(document.createElement('canvas'), { width: S, height: S }), g = c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D, out: Uint8Array[] = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    g.drawImage(bmp, i * S, j * S, S, S, 0, 0, S, S);
    const d = new Uint32Array(g.getImageData(0, 0, S, S).data.buffer), o = new Uint8Array(size * size * 4);
    for (let y = 0, k = 0; y < size; y++) for (let x = 0, a = y * S, b = a + size, e = a + size * S, f = e + size; x < size; x++) { o[k++] = d[a + x] & 255; o[k++] = d[b + x] & 255; o[k++] = d[e + x] & 255; o[k++] = d[f + x] & 255; }
    out.push(o);
  }
  bmp.close(); return out;
}
