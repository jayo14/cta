import * as THREE from 'three';

/** What a needle shows. Speeds are read in km/h, engine speed in thousands of turns a minute, fuel and heat from 0 to 1. */
export type Reading = 'speed' | 'rpm' | 'fuel' | 'heat';
export interface Dial {
  read: Reading;
  /** centre and radius on the panel, in metres (x to the driver's right) */
  x: number; y: number; r: number;
  /** top of the scale, a number every `step`, `minor` marks between two numbers; the needle sweeps from `a0` to `a1`, radians clockwise from straight up */
  max: number; step: number; minor: number; a0: number; a1: number;
  /** from here up the scale is red */
  red?: number; label?: string;
}
export interface Cluster { w: number; h: number; dials: Dial[]; back: string; face: string; ink: string; ring: string; needle: number; glow: string }

const PX = 3600; // pixels per metre
const canvas = (w: number, h: number) => { if (typeof document === 'undefined') return null; const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); return g && { c, g }; };
const texture = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const FONT = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif';

/** The printed part of the instruments: by day, and as it glows with the lamps on. */
export function clusterFaces(k: Cluster): { day: THREE.Texture; night: THREE.Texture } | null {
  const make = (lit: boolean) => {
    const a = canvas(Math.round(k.w * PX), Math.round(k.h * PX)); if (!a) return null; const g = a.g;
    g.fillStyle = lit ? '#000' : k.back; g.fillRect(0, 0, a.c.width, a.c.height); g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const d of k.dials) {
      const cx = (k.w / 2 + d.x) * PX, cy = (k.h / 2 - d.y) * PX, r = d.r * PX, small = d.r < 0.03;
      if (!lit) {
        const s = g.createRadialGradient(cx, cy - r * 0.3, r * 0.2, cx, cy, r); s.addColorStop(0, k.face); s.addColorStop(1, k.back);
        g.fillStyle = k.face; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); g.globalAlpha = 0.35; g.fillStyle = s; g.fill(); g.globalAlpha = 1;
        g.strokeStyle = k.ring; g.lineWidth = r * 0.045; g.beginPath(); g.arc(cx, cy, r * 0.985, 0, 7); g.stroke();
      }
      const ink = lit ? k.glow : k.ink, at = (v: number) => d.a0 + (v / d.max) * (d.a1 - d.a0) - Math.PI / 2, mark = (v: number, from: number, to: number, w: number) => {
        const t = at(v); g.strokeStyle = d.red !== undefined && v >= d.red ? (lit ? '#c01a10' : '#c8281c') : ink; g.lineWidth = w; g.beginPath();
        g.moveTo(cx + Math.cos(t) * r * from, cy + Math.sin(t) * r * from); g.lineTo(cx + Math.cos(t) * r * to, cy + Math.sin(t) * r * to); g.stroke();
      };
      const n = Math.round(d.max / d.step);
      for (let i = 0; i <= n; i++) {
        mark(i * d.step, 0.8, 0.93, r * 0.03); if (i < n) for (let j = 1; j < d.minor; j++) mark((i + j / d.minor) * d.step, 0.87, 0.93, r * 0.014);
        const t = at(i * d.step); g.fillStyle = d.red !== undefined && i * d.step >= d.red ? (lit ? '#c01a10' : '#c8281c') : ink;
        const text = d.read === 'fuel' ? ['E', '', 'F'][i] ?? '' : d.read === 'heat' ? ['C', '', 'H'][i] ?? '' : String(Math.round(i * d.step));
        g.font = `600 ${Math.round(r * (small ? 0.34 : n > 9 ? 0.18 : 0.23))}px ${FONT}`; g.fillText(text, cx + Math.cos(t) * r * 0.64, cy + Math.sin(t) * r * 0.64);
      }
      g.fillStyle = ink; g.font = `500 ${Math.round(r * (small ? 0.24 : 0.13))}px ${FONT}`; if (d.label) g.fillText(d.label, cx, cy + r * 0.42);
    }
    return texture(a.c);
  };
  const day = make(false), night = make(true); return day && night && { day, night };
}

/** A small lit display: the clock, and later the station. Draws only when its words change. */
export class Display {
  readonly texture: THREE.Texture | null = null;
  private a = canvas(384, 96); private said = '';
  constructor(private colour: string, private back = '#0c100d') { if (this.a) { this.texture = texture(this.a.c); this.say(''); } }
  say(text: string, small = '') {
    if (!this.a || this.said === text + '\n' + small) return; this.said = text + '\n' + small;
    const { g, c } = this.a; g.fillStyle = this.back; g.fillRect(0, 0, c.width, c.height); g.fillStyle = this.colour; g.textAlign = 'center'; g.textBaseline = 'middle';
    const line = (s: string, y: number, size: number) => { g.font = `600 ${size}px ${FONT}`; const w = g.measureText(s).width, room = c.width - 24; if (w > room) g.font = `600 ${Math.floor((size * room) / w)}px ${FONT}`; g.fillText(s, c.width / 2, y); };
    if (small) { line(text, 34, 52); line(small, 76, 30); } else line(text, 50, 72);
    this.texture!.needsUpdate = true;
  }
}
