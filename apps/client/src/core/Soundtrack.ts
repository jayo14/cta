import type { Settings } from './Settings';

/**
 * The game's own music: "Golden Hour in the Courtyard", supplied by the owner.
 * `loading.ogg` is an 18.5 s seamless loop for the banners/title/lead choice;
 * `mission-passed.ogg` is a 7 s sting from the same track for the MISSION PASSED card.
 * Plain audio elements, not the Web Audio mixer: the front flow runs before the game
 * (and its AudioContext) exists, and a missing file must never break loading or a mission,
 * so every failure here is silent and final for the session.
 */
export const LOADING_SRC = '/assets/audio/loading.ogg';
export const STING_SRC = '/assets/audio/mission-passed.ogg';

/** The slice of HTMLAudioElement this needs, so tests can fake it. */
export interface MusicEl {
  src: string; loop: boolean; volume: number; currentTime: number; preload: string;
  play(): Promise<void>; pause(): void;
  addEventListener(type: 'error', fn: () => void): void;
}
export interface GestureTarget {
  addEventListener(type: string, fn: () => void): void;
  removeEventListener(type: string, fn: () => void): void;
}
interface Deps { make?: (src: string) => MusicEl; gestures?: GestureTarget }

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export class Soundtrack {
  private loading?: MusicEl;
  private sting?: MusicEl;
  private loadingBroken = false;
  private stingBroken = false;
  private wantLoading = false; // asked to play and not yet told to stop
  private playing = false;
  private fadeTimer?: ReturnType<typeof setInterval>;
  private delayTimer?: ReturnType<typeof setTimeout>;
  private level = 0; // 0..1 fade multiplier over the settings volume
  private unsub: () => void;
  private make: (src: string) => MusicEl;
  private gestures?: GestureTarget;

  constructor(private settings: Settings, deps: Deps = {}) {
    this.make = deps.make ?? ((src) => new Audio(src) as unknown as MusicEl);
    this.gestures = deps.gestures ?? (typeof window !== 'undefined' ? window : undefined);
    // live volume: a slider move in Settings is heard at once, sting included
    this.unsub = settings.subscribe((_s, changed) => {
      if (changed.includes('volMaster') || changed.includes('volUI')) this.applyVolume();
    });
  }

  /** Master × UI, the same pairing the studio ident uses. */
  private volume() { return clamp01(this.settings.get('volMaster') * this.settings.get('volUI')); }
  private applyVolume() {
    if (this.loading) this.loading.volume = clamp01(this.volume() * this.level);
    if (this.sting) this.sting.volume = this.volume();
  }

  private el(kind: 'loading' | 'sting'): MusicEl | undefined {
    if (kind === 'loading' ? this.loadingBroken : this.stingBroken) return undefined;
    let el = kind === 'loading' ? this.loading : this.sting;
    if (!el) {
      try { el = this.make(kind === 'loading' ? LOADING_SRC : STING_SRC); } catch { this.breakIt(kind); return undefined; }
      el.preload = 'auto';
      el.loop = kind === 'loading';
      el.addEventListener('error', () => this.breakIt(kind)); // 404/codec: stay silent, never retry-spam
      if (kind === 'loading') this.loading = el; else this.sting = el;
    }
    return el;
  }

  private breakIt(kind: 'loading' | 'sting') {
    if (kind === 'loading') { this.loadingBroken = true; this.playing = false; this.unarmGesture(); }
    else this.stingBroken = true;
  }

  // Browsers block audio before the first click or key: arm a one-shot retry on either.
  private gesture = () => { this.unarmGesture(); if (this.wantLoading) this.tryPlay(); };
  private armed = false;
  private armGesture() {
    if (this.armed || !this.gestures) return;
    this.armed = true;
    this.gestures.addEventListener('pointerdown', this.gesture);
    this.gestures.addEventListener('keydown', this.gesture);
  }
  private unarmGesture() {
    if (!this.armed || !this.gestures) return;
    this.armed = false;
    this.gestures.removeEventListener('pointerdown', this.gesture);
    this.gestures.removeEventListener('keydown', this.gesture);
  }

  private tryPlay() {
    const el = this.el('loading');
    if (!el || this.playing) return;
    el.volume = clamp01(this.volume() * this.level);
    el.play().then(() => { this.playing = true; this.unarmGesture(); },
      () => { if (this.wantLoading && !this.loadingBroken) this.armGesture(); });
  }

  /** Start (or keep) the loading loop, fading in, optionally after a delay (the studio
   * ident gets the first seconds to itself). Safe to call again: never double-starts. */
  startLoading(fadeMs = 1200, delayMs = 0) {
    if (this.loadingBroken) return;
    const was = this.wantLoading;
    this.wantLoading = true;
    if (delayMs > 0 && !this.playing && !this.delayTimer) {
      this.delayTimer = setTimeout(() => { this.delayTimer = undefined; if (this.wantLoading) this.startLoading(fadeMs); }, delayMs);
      return;
    }
    this.fadeTo(1, fadeMs);
    if (!was || !this.playing) this.tryPlay();
  }

  /** Fade the loading loop out and stop it. Also the autostart/failure path. */
  stopLoading(fadeMs = 900) {
    this.wantLoading = false;
    if (this.delayTimer) { clearTimeout(this.delayTimer); this.delayTimer = undefined; }
    this.unarmGesture();
    if (!this.loading || (!this.playing && this.level === 0)) { this.level = 0; return; }
    this.fadeTo(0, fadeMs, () => {
      this.playing = false;
      try { this.loading?.pause(); if (this.loading) this.loading.currentTime = 0; } catch { /* already gone */ }
    });
  }

  /** The mission-passed sting, once. A rapid second completion restarts it, never overlaps. */
  missionPassed() {
    const el = this.el('sting');
    if (!el) return;
    try { el.pause(); el.currentTime = 0; } catch { /* not started yet */ }
    el.volume = this.volume();
    el.play().catch(() => { /* blocked or missing: the card still shows */ });
  }

  private fadeTo(target: number, ms: number, done?: () => void) {
    if (this.fadeTimer) clearInterval(this.fadeTimer);
    if (ms <= 0 || this.level === target) { this.level = target; this.applyVolume(); done?.(); return; }
    const from = this.level, t0 = Date.now();
    this.fadeTimer = setInterval(() => {
      const k = Math.min(1, (Date.now() - t0) / ms);
      this.level = from + (target - from) * k;
      this.applyVolume();
      if (k >= 1) { clearInterval(this.fadeTimer); this.fadeTimer = undefined; done?.(); }
    }, 50);
  }

  dispose() {
    this.stopLoading(0);
    this.unsub();
    try { this.sting?.pause(); } catch { /* already gone */ }
  }
}
