import type { Post, PostKind } from '../world/GateLife';
import type { NPC } from '../actors/NPC';

/** What each kind of post sells. Prices in naira; `sapa` is how much hunger it fills (0..1). */
export const WARES: Record<Exclude<PostKind, 'okada'>, { seller: string; items: { name: string; price: number; sapa: number }[] }> = {
  food: { seller: 'Kiosk', items: [{ name: 'meat pie', price: 300, sapa: 0.25 }, { name: 'puff-puff', price: 200, sapa: 0.18 }, { name: 'suya', price: 500, sapa: 0.35 }] },
  water: { seller: 'Water seller', items: [{ name: 'sachet of pure water', price: 50, sapa: 0.04 }, { name: 'bottle of orange drink', price: 300, sapa: 0.1 }] },
  snacks: { seller: 'Snack seller', items: [{ name: 'sausage roll', price: 200, sapa: 0.15 }, { name: 'plantain chips', price: 150, sapa: 0.12 }, { name: 'pack of groundnuts', price: 100, sapa: 0.08 }] },
};

type Spot = { x: number; z: number };
/** What a seat in a shared keke is measured by: the two gates it runs between, and the places in the middle where the cheap half ends. */
export interface KekeLine { first: Spot; third: Spot; middle: Spot[] }
/**
 * One seat in a shared keke, as the owner says it is on campus: N200 from either gate as far as the ICT Centre or the Activities
 * Centre, N300 beyond them, so also from gate to gate. A ride that starts between the two costs N200 whichever way it goes.
 */
export function kekeFare(from: Spot, to: Spot, line: KekeLine) {
  const dx = line.third.x - line.first.x, dz = line.third.z - line.first.z, along = (p: Spot) => ((p.x - line.first.x) * dx + (p.z - line.first.z) * dz) / Math.hypot(dx, dz), ROOM = 60; // (m) the stop is on the road, not in the building
  const mid = line.middle.map(along), near = Math.min(...mid) - ROOM, far = Math.max(...mid) + ROOM, a = along(from), b = along(to);
  return (a < near && b > far) || (a > far && b < near) ? 300 : 200;
}
/** Okada fare: a flat base plus distance, rounded to ₦50 as riders quote it. */
export function okadaFare(metres: number) { return Math.max(200, Math.round((150 + metres * 0.5) / 50) * 50); }

export const OKADA_LINES = ['Where are you going? Get on!', 'I can take you anywhere on campus.', 'Okada! Do you need a ride?', 'I am going your way.'];

/** Keeps a person at every post near the player; posts far away are left empty (the game frees them). */
export class Vendors {
  private slots: { post: Post; npc: NPC | null; pending: boolean }[];

  constructor(posts: Post[], private spawn: (post: Post) => Promise<NPC | null>) {
    this.slots = posts.map((post) => ({ post, npc: null, pending: false }));
  }

  get count() { return this.slots.length; }

  /** Fill posts within `near` metres of (x, z). NPCs disposed elsewhere (despawned, killed) free their post. */
  update(x: number, z: number, near = 110) {
    for (const s of this.slots) {
      if (s.npc && s.npc.state === 'gone') s.npc = null;
      if (s.npc || s.pending) continue;
      if ((s.post.x - x) ** 2 + (s.post.z - z) ** 2 > near * near) continue;
      s.pending = true;
      this.spawn(s.post).then((n) => { s.npc = n; s.pending = false; });
    }
  }

  /** The post whose person is standing within `r` of (x, z), if they are calm and at their post. */
  nearby(x: number, z: number, r = 2.4) {
    for (const s of this.slots) {
      const n = s.npc;
      if (!n || !n.upright || n.state !== 'idle') continue;
      const p = n.position;
      if ((p.x - x) ** 2 + (p.z - z) ** 2 < r * r) return { post: s.post, npc: n };
    }
    return null;
  }

  /** Vendors who are seated or standing at their post right now. */
  get staffed() { return this.slots.filter((s) => s.npc && s.npc.state === 'idle').length; }
}
