import type { VehicleKind } from '../vehicles/Vehicle';
import type { Audio } from './Audio';

/** Something a station plays. Its own songs come from tools/radio; whatever people bring (talk, songs, podcasts) is listed under `extra`. */
export interface Item { title: string; artist?: string; file: string; secs: number; kind?: 'song' | 'talk' | 'podcast' }
export interface Station { id: string; name: string; freq: string; about: string; ident?: Item; songs: Item[]; extra: Item[]; /** address of a live stream, played instead when it answers */ stream?: string }

/** What a station plays, round and round: its name every other song, and something people brought after each. */
export function programme(s: Station): Item[] {
  const out: Item[] = []; let e = 0; s.songs.forEach((song, i) => { if (s.ident && i % 2 === 0) out.push(s.ident); out.push(song); if (s.extra.length) out.push(s.extra[e++ % s.extra.length]); });
  while (e < s.extra.length) { if (s.ident && e % 3 === 0) out.push(s.ident); out.push(s.extra[e++]); } return out;
}
/** Which item is on after `t` seconds, and how far into it. */
export function onAir(items: Item[], t: number): { i: number; at: number } {
  const all = items.reduce((n, x) => n + x.secs, 0); if (!all) return { i: 0, at: 0 }; t = ((t % all) + all) % all; let i = 0; while (i < items.length - 1 && t >= items[i].secs) t -= items[i++].secs; return { i, at: t };
}

/** How each vehicle's loudspeakers sound: nothing below, nothing above (Hz), and what sticks out in the middle (dB). */
export const SPEAKERS: Record<VehicleKind, [low: number, high: number, middle: number]> = { saloon: [55, 13000, 1], suv: [42, 15000, 0], suv08: [42, 15000, 0], korope: [120, 7500, 3], danfo: [90, 8000, 4], keke: [190, 5600, 6] };
/** What their drivers like. */
const LIKES: Record<'keke' | 'bus' | 'car', string[]> = { keke: ['laststop', 'party', 'lagoon', 'laststop', 'sunday'], bus: ['veranda', 'sunday', 'party', 'longsong'], car: ['lagoon', 'nightclass', 'veranda', 'linkroad', 'sunday', 'longsong', 'off'] };
/** The station a vehicle is on before anybody has touched the radio. */
export function firstStation(kind: VehicleKind, id: number) { const l = LIKES[kind === 'keke' ? 'keke' : kind === 'korope' || kind === 'danfo' ? 'bus' : 'car']; return l[(Math.imul(id + 11, 2654435761) >>> 16) % l.length]; }

/** Which slot of the wheel lies in the direction of the mouse. The first is on top, then clockwise. */
export function slotAt(x: number, y: number, n: number) { const a = Math.atan2(x, -y); return ((Math.round((a / (Math.PI * 2)) * n) % n) + n) % n; }

const FROM = Math.random() * 5000;
/** The car radio. The stations go on whether anybody listens or not. */
export class Radio {
  stations: Station[] = [];
  /** the station that is on, or null */
  on: Station | null = null;
  private lists = new Map<string, Item[]>(); private offs = new Map<string, number>(); private kept = new WeakMap<object, string>(); private car: object | null = null;
  private el: HTMLAudioElement | null = null; private gain?: GainNode; private tone?: { low: BiquadFilterNode; mid: BiquadFilterNode; high: BiquadFilterNode }; private hiss?: AudioBuffer; private item: Item | null = null; private live = false; private fails = 0; private waitT = 0; private quietT = 0;
  /** told when the station or the song changes */
  onChange?: (s: Station | null, item: Item | null, tuned: boolean) => void;

  constructor(private audio: Audio, private base = '/') {}
  async load(url = 'data/radio.json') { try { const d = (await (await fetch(this.base + url)).json()) as { stations: Station[] }; this.stations = d.stations; } catch { this.stations = []; } for (const s of this.stations) this.ready(s); }
  private ready(s: Station) { this.lists.set(s.id, programme(s)); if (!this.offs.has(s.id)) this.offs.set(s.id, FROM + Math.random() * 3000); }
  /** Puts a station on the dial, or takes it off when it has nothing to play. */
  put(s: Station) { const i = this.stations.findIndex((x) => x.id === s.id); if (!s.songs.length && !s.stream) { if (i >= 0) this.stations.splice(i, 1); return; } if (i >= 0) this.stations[i] = s; else this.stations.push(s); this.ready(s); }

  /** What a station is playing just now. */
  now(s: Station) { const l = this.lists.get(s.id) ?? [], { i, at } = onAir(l, performance.now() / 1000 + (this.offs.get(s.id) ?? 0)); return { item: l[i] as Item | undefined, at }; }

  private wire() {
    if (this.el) return; const c = this.audio.ctx, el = (this.el = new window.Audio()); el.crossOrigin = 'anonymous'; el.preload = 'auto';
    const low = c.createBiquadFilter(), mid = c.createBiquadFilter(), high = c.createBiquadFilter(); low.type = 'highpass'; mid.type = 'peaking'; mid.frequency.value = 1700; mid.Q.value = 0.8; high.type = 'lowpass'; this.tone = { low, mid, high }; this.gain = c.createGain(); this.gain.gain.value = 0;
    c.createMediaElementSource(el).connect(low).connect(mid).connect(high).connect(this.gain).connect(this.audio.bus.radio);
    el.addEventListener('ended', () => { if (this.on) this.start(); }); el.addEventListener('playing', () => { this.fails = 0; this.waitT = 0; });
    el.addEventListener('error', () => { if (!this.on || !el.src) return; if (this.live) { this.live = false; this.start(true); return; } if (++this.fails < 4) setTimeout(() => this.on && this.start(), 1500); });
    const n = Math.floor(c.sampleRate * 0.5), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); let y = 0; for (let i = 0; i < n; i++) { const t = i / n, w = Math.random() * 2 - 1; y += (0.25 + 0.5 * Math.abs(Math.sin(t * 9))) * (w - y); d[i] = (y + 0.25 * Math.sin(i * (0.12 + 0.1 * t) + 6 * Math.sin(t * 20))) * Math.sin(Math.PI * t) ** 0.5 * 0.5; } this.hiss = b; // the noise between two stations
  }
  /** Starts what the station is playing now, where it is by now. `list`: not the live stream. */
  private start(list = false) {
    const s = this.on, el = this.el; if (!s || !el) return; if (s.stream && !list && !this.live) { this.live = true; this.item = { title: 'Live', artist: s.name, file: s.stream, secs: 0 }; el.src = s.stream; this.waitT = 9; void el.play().catch(() => {}); this.onChange?.(s, this.item, false); return; }
    this.live = false; const { item, at } = this.now(s); if (!item) return; this.item = item; el.src = /^(blob:|https?:)/.test(item.file) ? item.file : this.base + item.file;
    const go = () => { if (at > 1.5 && Math.abs(el.currentTime - at) > 1) el.currentTime = Math.min(at, Math.max(0, (el.duration || at + 1) - 0.5)); }; if (el.readyState >= 1) go(); else el.addEventListener('loadedmetadata', go, { once: true }); void el.play().catch(() => {}); this.onChange?.(s, item, false);
  }
  /** Turns the dial to a station (null: off). */
  tune(id: string | null, quietly = false) {
    this.wire(); const s = this.stations.find((x) => x.id === id) ?? null; if (this.car) this.kept.set(this.car, s?.id ?? 'off'); if (s === this.on && this.item) return; this.on = s; this.live = false; this.item = null; this.fails = 0; const c = this.audio.ctx, g = this.gain!.gain;
    g.cancelScheduledValues(c.currentTime); g.setTargetAtTime(0, c.currentTime, 0.03); this.quietT = quietly ? 0.12 : 0.34; if (!quietly && c.state === 'running') { const n = c.createBufferSource(), v = c.createGain(); n.buffer = this.hiss!; v.gain.value = 0.16; n.connect(v).connect(this.tone!.low); v.connect(this.audio.bus.radio); n.start(); }
    if (s) this.start(); else { this.el!.pause(); this.el!.removeAttribute('src'); } this.onChange?.(s, this.item, true);
  }
  /** One station on (1) or back (-1); past the last one it is off, and then the first again. */
  next(way = 1) { const l: (string | null)[] = [...this.stations.map((s) => s.id), null], i = l.indexOf(this.on?.id ?? null); this.tune(l[(i + way + l.length) % l.length]); }

  /** Once a frame. `car`: what the lead is sitting in (null on foot); `loud`: 0 to 1, lower while somebody talks. */
  update(dt: number, car: { id: number; spec: { kind: VehicleKind }; wrecked: boolean } | null, loud = 1) {
    if (car?.wrecked) car = null;
    if (car !== this.car) {
      this.car = car; if (car) { this.wire(); const [low, high, mid] = SPEAKERS[car.spec.kind], t = this.audio.ctx.currentTime; this.tone!.low.frequency.setValueAtTime(low, t); this.tone!.high.frequency.setValueAtTime(high, t); this.tone!.mid.gain.setValueAtTime(mid, t); const id = this.kept.get(car) ?? firstStation(car.spec.kind, car.id); this.on = null; this.item = null; this.tune(id === 'off' ? null : id, true); }
      else if (this.el) { this.gain!.gain.setTargetAtTime(0, this.audio.ctx.currentTime, 0.18); this.on = null; this.item = null; this.quietT = 0; const el = this.el; setTimeout(() => { if (!this.on) el.pause(); }, 900); this.onChange?.(null, null, false); }
    }
    if (!this.on || !this.gain) return; if (this.waitT > 0 && (this.waitT -= dt) <= 0 && this.live) { this.live = false; this.start(true); } // the live stream does not answer
    if (this.quietT > 0) { this.quietT -= dt; return; } this.gain.gain.setTargetAtTime(loud, this.audio.ctx.currentTime, 0.12);
  }
  get playing() { return this.item; }
}
