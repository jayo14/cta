import type * as THREE from 'three';

/** Rolling frame statistics, independent of the DOM so the benchmark can read them too. */
export class FrameStats {
  private times: number[] = [];
  private cap: number;
  constructor(cap = 240) { this.cap = cap; }
  push(ms: number) { this.times.push(ms); if (this.times.length > this.cap) this.times.shift(); }
  reset() { this.times = []; }
  get count() { return this.times.length; }
  /** average frame time (ms) */
  get avg() { return this.times.length ? this.times.reduce((a, b) => a + b, 0) / this.times.length : 0; }
  get fps() { const a = this.avg; return a ? 1000 / a : 0; }
  /** frame time at a percentile (0..1), e.g. 0.99 for the slowest 1% */
  pct(p: number) {
    if (!this.times.length) return 0;
    const s = [...this.times].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.floor(p * s.length))];
  }
}

export interface RenderCounters { calls: number; triangles: number; points: number; lines: number; geometries: number; textures: number; programs: number }

/** Developer overlay (F3 or ?dev): frame rate, frame time, draw calls, triangles, memory and world counts. */
export class PerfOverlay {
  el: HTMLDivElement;
  visible: boolean;
  private t = 0;
  constructor(visible: boolean) {
    this.visible = visible;
    this.el = document.createElement('div');
    this.el.id = 'perf';
    Object.assign(this.el.style, {
      position: 'fixed', left: '8px', top: '50%', transform: 'translateY(-50%)', zIndex: '30', pointerEvents: 'none',
      font: '12px/1.45 ui-monospace, Menlo, Consolas, monospace', color: '#d8ffd8', background: 'rgba(0,0,0,.62)',
      padding: '8px 10px', borderRadius: '6px', whiteSpace: 'pre', display: visible ? 'block' : 'none',
    } as CSSStyleDeclaration);
    document.body.appendChild(this.el);
  }
  toggle() { this.visible = !this.visible; this.el.style.display = this.visible ? 'block' : 'none'; }

  update(dt: number, s: { frame: FrameStats; sim: FrameStats; render: RenderCounters; quality: string; pixelRatio: number; npcs: number; vehicles: number; extra?: string }) {
    if (!this.visible) return;
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 0.25;
    const f = s.frame, r = s.render;
    const mem = (performance as any).memory ? `${((performance as any).memory.usedJSHeapSize / 1048576).toFixed(0)} MB` : 'n/a';
    const k = (n: number) => (n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(n));
    this.el.textContent =
      `FPS      ${f.fps.toFixed(0).padStart(4)}   (${s.quality}, px ${s.pixelRatio.toFixed(2)})\n` +
      `frame    ${f.avg.toFixed(1)} ms  p95 ${f.pct(0.95).toFixed(1)}  p99 ${f.pct(0.99).toFixed(1)}\n` +
      `sim      ${s.sim.avg.toFixed(2)} ms\n` +
      `draws    ${r.calls}\n` +
      `tris     ${k(r.triangles)}\n` +
      `geo/tex  ${r.geometries} / ${r.textures}   progs ${r.programs}\n` +
      `heap     ${mem}\n` +
      `npcs     ${s.npcs}   vehicles ${s.vehicles}` + (s.extra ? '\n' + s.extra : '');
  }
}

/** Sum renderer.info across every pass of a post-processed frame. */
export function readCounters(r: THREE.WebGLRenderer): RenderCounters {
  const i = r.info;
  return { calls: i.render.calls, triangles: i.render.triangles, points: i.render.points, lines: i.render.lines,
    geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs?.length ?? 0 };
}
