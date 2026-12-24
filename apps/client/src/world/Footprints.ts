import { pointInPolygon } from '../core/math';

type V2 = [number, number];
export interface Footprint { id: number | string; pts: V2[] }

function bbox(pts: V2[]) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of pts) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
  return { x0, z0, x1, z1 };
}

/**
 * Fill gaps in an old OSM building layer with newer machine-detected footprints (Google Open Buildings).
 * OSM wins wherever the two overlap: a detected footprint is dropped when more than `maxOverlap` of its
 * area (estimated on a ~1 m sample grid) lies inside any OSM building. Returns the footprints to add.
 */
export function gapFill(base: Footprint[], extra: Footprint[], maxOverlap = 0.3, cell = 40): Footprint[] {
  const hash = new Map<string, { pts: V2[]; b: ReturnType<typeof bbox> }[]>();
  for (const f of base) {
    const b = bbox(f.pts);
    for (let i = Math.floor(b.x0 / cell); i <= Math.floor(b.x1 / cell); i++)
      for (let j = Math.floor(b.z0 / cell); j <= Math.floor(b.z1 / cell); j++) {
        const k = `${i},${j}`; let l = hash.get(k); if (!l) hash.set(k, (l = [])); l.push({ pts: f.pts, b });
      }
  }
  const out: Footprint[] = [];
  for (const f of extra) {
    const b = bbox(f.pts);
    const near = new Set<{ pts: V2[]; b: ReturnType<typeof bbox> }>();
    for (let i = Math.floor(b.x0 / cell); i <= Math.floor(b.x1 / cell); i++)
      for (let j = Math.floor(b.z0 / cell); j <= Math.floor(b.z1 / cell); j++)
        for (const o of hash.get(`${i},${j}`) ?? []) if (o.b.x1 >= b.x0 && o.b.x0 <= b.x1 && o.b.z1 >= b.z0 && o.b.z0 <= b.z1) near.add(o);
    if (!near.size) { out.push(f); continue; }
    const step = Math.max(0.5, Math.min(b.x1 - b.x0, b.z1 - b.z0) / 8);
    let inside = 0, covered = 0;
    for (let x = b.x0 + step / 2; x < b.x1; x += step) for (let z = b.z0 + step / 2; z < b.z1; z += step) {
      if (!pointInPolygon(x, z, f.pts)) continue;
      inside++;
      for (const o of near) if (pointInPolygon(x, z, o.pts)) { covered++; break; }
    }
    if (inside === 0 || covered / inside <= maxOverlap) out.push(f);
  }
  return out;
}
