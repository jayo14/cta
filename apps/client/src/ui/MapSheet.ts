import type { OSMWorld } from '../world/OSMWorld';
import { heart, type NamedRoad, type Region } from '../world/Regions';
import { clamp, pointInPolygon } from '../core/math';

type V2 = [number, number];

/** Dark ground, plain grey roads and pale blocks. Colour is kept for the player, targets and the way to them. */
export const INK = {
  off: '#0c0f12', land: '#22272d', edge: '#525b65', shut: 'rgba(12, 15, 18, .4)', hot: 'rgba(255, 255, 255, .045)', pitch: '#2b3a31',
  block: '#363d46', named: '#56616e', track: '#4b525b', lane: '#6d757f', main: '#98a0aa', town: '#2c3239', townMain: '#464e57',
  own: '#b45cf5', job: '#f2c200', text: '#f4f1e8', rim: 'rgba(8, 10, 13, .85)',
};

/** What a map shows: the world point at its centre, and how many pixels a metre is. */
export interface View { x: number; z: number; s: number; w: number; h: number; /** where on the picture the centre is, if not in the middle */ cx?: number; cy?: number }
export const toScreen = (v: View, x: number, z: number): V2 => [(v.cx ?? v.w / 2) + (x - v.x) * v.s, (v.cy ?? v.h / 2) + (z - v.z) * v.s];
export const toWorld = (v: View, sx: number, sy: number) => ({ x: v.x + (sx - (v.cx ?? v.w / 2)) / v.s, z: v.z + (sy - (v.cy ?? v.h / 2)) / v.s });

export interface Box { x0: number; z0: number; x1: number; z1: number }
export const boxOf = (pts: V2[]): Box => ({ x0: Math.min(...pts.map((p) => p[0])), z0: Math.min(...pts.map((p) => p[1])), x1: Math.max(...pts.map((p) => p[0])), z1: Math.max(...pts.map((p) => p[1])) });

/** The view that shows all of `b` in the part of the picture that is left free by `pad` (left, top, right, bottom). */
export function fit(b: Box, w: number, h: number, [l, t, r, d]: [number, number, number, number]): View {
  const s = Math.min((w - l - r) / (b.x1 - b.x0), (h - t - d) / (b.z1 - b.z0));
  return { x: (b.x0 + b.x1) / 2 - (l - r) / 2 / s, z: (b.z0 + b.z1) / 2 - (t - d) / 2 / s, s, w, h };
}

/** Splits a long name into two lines of about the same length. */
export function wrap(name: string, longest = 16): string[] {
  if (name.length <= longest) return [name];
  const words = name.split(' '); let best = [name], width = name.length;
  for (let i = 1; i < words.length; i++) { const a = words.slice(0, i).join(' '), b = words.slice(i).join(' '), w = Math.max(a.length, b.length); if (w < width) { width = w; best = [a, b]; } }
  return best;
}

/** Keeps names and signs from covering each other: whoever comes first takes the room. */
export class Room {
  private taken: [number, number, number, number][] = [];
  /** takes a box round (x, y) if it is free */
  take(x: number, y: number, w: number, h: number, force = false) {
    const b: [number, number, number, number] = [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
    if (!force && this.taken.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1])) return false;
    this.taken.push(b); return true;
  }
}

/** Road classes, thinnest first: metres wide, and never thinner than so many pixels. */
const ROADS = { track: [3, 0.9], lane: [5, 1.4], main: [8, 2.4] } as const;
type RoadClass = keyof typeof ROADS;
const TILE = 200;
interface Tile { x: number; z: number; block: V2[][]; named: V2[][]; pitch: V2[][]; track: V2[][]; lane: V2[][]; main: V2[][]; town: V2[][]; townMain: V2[][] }
type Layer = Exclude<keyof Tile, 'x' | 'z'>;

/** The ground of the map and of the radar: the school and the student streets, cut out of the town round them. */
export class MapSheet {
  readonly land: V2[][];
  readonly box: Box;
  readonly names: { region: Region; at: V2; size: number }[];
  readonly roads: NamedRoad[];
  private tiles: Tile[] = [];
  private drawn = new Map<Tile, Partial<Record<Layer, Path2D>>>();
  private shape?: Path2D;
  private areas = new Map<string, Path2D>();

  constructor(readonly world: Pick<OSMWorld, 'campus' | 'buildings' | 'roads' | 'regions' | 'courts' | 'fields'>) {
    const turned = (r: V2[]) => (r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0) < 0 ? [...r].reverse() : r); // the same way round, or their overlap would be a hole
    this.land = [turned(world.campus), turned(world.regions.data.streets)]; this.box = boxOf(this.land.flat());
    this.roads = world.regions.data.roads.filter((r) => r.line);
    this.names = world.regions.data.regions.map((region) => { const b = boxOf(region.poly); return { region, at: heart(region.poly), size: (b.x1 - b.x0) * (b.z1 - b.z0) }; })
      .sort((a, b) => Number(!!b.region.big) - Number(!!a.region.big) || b.size - a.size);
    const grid = new Map<string, Tile>();
    const put = (layer: Layer, pts: V2[]) => {
      const b = boxOf(pts);
      for (let i = Math.floor(b.x0 / TILE); i <= Math.floor(b.x1 / TILE); i++) for (let j = Math.floor(b.z0 / TILE); j <= Math.floor(b.z1 / TILE); j++) {
        const k = `${i},${j}`; let t = grid.get(k); if (!t) grid.set(k, t = { x: (i + 0.5) * TILE, z: (j + 0.5) * TILE, block: [], named: [], pitch: [], track: [], lane: [], main: [], town: [], townMain: [] });
        t[layer].push(pts);
      }
    };
    for (const b of world.buildings) if (this.holds(...b.center)) put(b.name ? 'named' : 'block', b.pts);
    for (const p of [...world.fields, ...world.courts]) if (this.holds(...p.ring[0])) put('pitch', p.ring);
    const { nodes, edges } = world.roads;
    for (const e of edges) {
      const a = nodes[e.a], b = nodes[e.b], line: V2[] = [[a.x, a.z], [b.x, b.z]], big = e.width >= 7, ends = [this.holds(a.x, a.z), this.holds(b.x, b.z)];
      if (ends.some((q) => q)) put(e.dirt ? 'track' : big ? 'main' : 'lane', line);
      if (ends.some((q) => !q)) put(big ? 'townMain' : 'town', line);
    }
    this.tiles = [...grid.values()];
  }

  /** Is this point on the map? */
  holds(x: number, z: number) { return this.land.some((r) => pointInPolygon(x, z, r)); }

  private path(t: Tile, layer: Layer) {
    let d = this.drawn.get(t); if (!d) this.drawn.set(t, d = {});
    if (d[layer]) return d[layer]!;
    const p = d[layer] = new Path2D(), closed = layer === 'block' || layer === 'named' || layer === 'pitch';
    for (const line of t[layer]) { line.forEach(([x, z], i) => (i ? p.lineTo(x, z) : p.moveTo(x, z))); if (closed) p.closePath(); }
    return p;
  }
  private area(r: Region) {
    let p = this.areas.get(r.id); if (!p) { this.areas.set(r.id, p = new Path2D()); r.poly.forEach(([x, z], i) => (i ? p!.lineTo(x, z) : p!.moveTo(x, z))); p.closePath(); }
    return p;
  }

  /** Draws the ground. `turn`: which way is up; `town`: also the roads outside; `closed`: areas nobody has shown you yet; `hot`: the one under the pointer. */
  paint(g: CanvasRenderingContext2D, v: View, { turn = 0, town = false, closed = new Set<string>(), hot = '' } = {}) {
    if (!this.shape) { this.shape = new Path2D(); for (const r of this.land) { r.forEach(([x, z], i) => (i ? this.shape!.lineTo(x, z) : this.shape!.moveTo(x, z))); this.shape.closePath(); } }
    const u = 1 / v.s, cx = v.cx ?? v.w / 2, cy = v.cy ?? v.h / 2, reach = Math.hypot(Math.max(cx, v.w - cx), Math.max(cy, v.h - cy)) * u + TILE * 0.71;
    const near = this.tiles.filter((t) => (turn ? Math.hypot(t.x - v.x, t.z - v.z) < reach : Math.abs(t.x - v.x) < Math.max(cx, v.w - cx) * u + TILE / 2 && Math.abs(t.z - v.z) < Math.max(cy, v.h - cy) * u + TILE / 2));
    const lines = (layer: Layer, colour: string, [wide, least]: readonly [number, number]) => { g.strokeStyle = colour; g.lineWidth = Math.max(wide, least * u); for (const t of near) if (t[layer].length) g.stroke(this.path(t, layer)); };
    const fill = (layer: Layer, colour: string) => { g.fillStyle = colour; for (const t of near) if (t[layer].length) g.fill(this.path(t, layer)); };
    g.fillStyle = INK.off; g.fillRect(0, 0, v.w, v.h);
    g.save(); g.translate(cx, cy); g.rotate(turn); g.scale(v.s, v.s); g.translate(-v.x, -v.z); g.lineCap = g.lineJoin = 'round';
    if (town) { lines('town', INK.town, ROADS.lane); lines('townMain', INK.townMain, ROADS.main); }
    g.strokeStyle = INK.edge; g.lineWidth = 3 * u; g.stroke(this.shape); g.fillStyle = INK.land; g.fill(this.shape); g.clip(this.shape);
    fill('pitch', INK.pitch);
    for (const r of this.world.regions.data.regions) { if (closed.has(r.id)) { g.fillStyle = INK.shut; g.fill(this.area(r)); } if (r.id === hot) { g.fillStyle = INK.hot; g.fill(this.area(r)); } }
    fill('block', INK.block); fill('named', INK.named);
    for (const c of Object.keys(ROADS) as RoadClass[]) lines(c, INK[c], ROADS[c]);
    g.restore();
  }

  /** A way along the roads, over the ground and under the signs. */
  way(g: CanvasRenderingContext2D, v: View, path: V2[] | null, colour: string, width: number, turn = 0) {
    if (!path || path.length < 2) return;
    g.save(); g.translate(v.cx ?? v.w / 2, v.cy ?? v.h / 2); g.rotate(turn); g.scale(v.s, v.s); g.translate(-v.x, -v.z); g.lineCap = g.lineJoin = 'round';
    g.beginPath(); path.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
    g.strokeStyle = INK.rim; g.lineWidth = (width + 2.5) / v.s; g.stroke(); g.strokeStyle = colour; g.lineWidth = width / v.s; g.stroke(); g.restore();
  }

  /** The player: a white arrow. `turn`: how far it is turned from straight up, clockwise. */
  arrow(g: CanvasRenderingContext2D, x: number, y: number, turn: number, size: number) {
    g.save(); g.translate(x, y); g.rotate(turn); g.scale(size / 20, size / 20);
    g.beginPath(); g.moveTo(0, -11); g.lineTo(8, 9); g.lineTo(0, 4.5); g.lineTo(-8, 9); g.closePath();
    g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = INK.rim; g.stroke(); g.fillStyle = '#fff'; g.fill(); g.restore();
  }
}

/** Keeps the centre of a view on the map, and its scale within reason. */
export function hold(v: View, b: Box, least: number, most: number) {
  v.s = clamp(v.s, least, most); v.x = clamp(v.x, b.x0, b.x1); v.z = clamp(v.z, b.z0, b.z1); return v;
}
