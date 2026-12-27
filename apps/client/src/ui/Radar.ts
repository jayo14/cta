import type { Guide } from '../core/Guide';
import { metres } from '../core/names';
import { clamp, damp } from '../core/math';
import { drawIcon } from './MapIcons';
import type { MapState } from './BigMap';
import { INK, type MapSheet, type View } from './MapSheet';

type V2 = [number, number];
/** Size on the screen, and how far from its edge things are kept (px). */
const W = 264, H = 160, RIM = 13;
/** Pixels a metre: standing still, and at speed. */
const NEAR = 1.35, FAR = 0.72;

/** Where (dx, dy) from the point (cx, cy) shows: there, or on the rim in that direction. */
export function pin(dx: number, dy: number, cx: number, cy: number, w = W, h = H, rim = RIM): { x: number; y: number; off: boolean } {
  const k = Math.min(1, ...[[dx, cx], [dy, cy]].map(([d, c], i) => (d ? ((d > 0 ? (i ? h : w) - rim - c : c - rim) / Math.abs(d)) : 1)));
  return { x: cx + dx * k, y: cy + dy * k, off: k < 1 };
}

/**
 * The small map in the corner: the same drawing as the big one, turned so that up is where you look. It opens out as you
 * go faster. Your target and your mission stay on its rim while they are further away.
 */
export class Radar {
  private g: CanvasRenderingContext2D;
  private s = NEAR;
  private shown = '';

  constructor(private canvas: HTMLCanvasElement, private ways: HTMLElement, private sheet: MapSheet) { this.g = canvas.getContext('2d')!; }

  draw(dt: number, s: MapState, turn: number, speed: number) {
    const r = Math.min(devicePixelRatio || 1, 2), { g, sheet, canvas } = this, { me } = s;
    if (canvas.width !== Math.round(W * r)) { canvas.width = Math.round(W * r); canvas.height = Math.round(H * r); }
    this.s += (NEAR + (FAR - NEAR) * clamp((speed - 4) / 22, 0, 1) - this.s) * damp(1.6, dt);
    const cx = W / 2, cy = H * 0.6, v: View = { x: me.x, z: me.z, s: this.s, w: W, h: H, cx, cy }, c = Math.cos(turn), q = Math.sin(turn);
    /** from the player to a place, on the screen */
    const from = (x: number, z: number): V2 => { const a = (x - me.x) * this.s, b = (z - me.z) * this.s; return [a * c - b * q, a * q + b * c]; };
    g.setTransform(r, 0, 0, r, 0, 0);
    sheet.paint(g, v, { turn, town: true });
    sheet.way(g, v, s.job.path, INK.job, 5, turn); sheet.way(g, v, s.own.path, INK.own, 3.5, turn);
    for (const p of s.places) {
      if (p.kind === 'building' || p.kind === 'mission' || p.kind === 'target' || s.closed.has(sheet.world.regions.at(p.x, p.z).id) && !['person', 'class', 'home', 'gate'].includes(p.kind)) continue;
      const [x, y] = from(p.x, p.z); if (Math.abs(x) < cx + 8 && y > -cy - 8 && y < H - cy + 8) drawIcon(g, p.kind, cx + x, cy + y, 16, p.letter);
    }
    for (const d of s.dots) { const [x, y] = from(d.x, d.z); g.fillStyle = INK.rim; g.beginPath(); g.arc(cx + x, cy + y, 4.5, 0, 7); g.fill(); g.fillStyle = d.color; g.beginPath(); g.arc(cx + x, cy + y, 3, 0, 7); g.fill(); }
    for (const p of s.places) if (p.kind === 'mission' || p.kind === 'target') { const at = pin(...from(p.x, p.z), cx, cy); drawIcon(g, p.kind, at.x, at.y + (p.kind === 'target' ? at.off ? 9 : 0 : 0), p.kind === 'mission' ? 13 : 19); }
    sheet.arrow(g, cx, cy, Math.PI - me.yaw + turn, 17);
    // north
    const n = pin(q * 400, -c * 400, cx, cy, W, H, 9); g.font = '700 12px "Barlow Condensed", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3; g.lineJoin = 'round';
    g.strokeStyle = INK.rim; g.strokeText('N', n.x, n.y); g.fillStyle = '#fff'; g.fillText('N', n.x, n.y);
    this.name(s);
  }

  /** What the two targets are, and how far it still is. */
  private name(s: MapState) {
    const line = (w: Guide, kind: string) => (w.to?.name ? `<div class="${kind}"><span>${w.to.name}</span><b>${metres(w.left(s.me.x, s.me.z))}</b></div>` : ''), all = line(s.job, 'job') + line(s.own, 'own');
    if (all !== this.shown) this.ways.innerHTML = this.shown = all;
  }
}
