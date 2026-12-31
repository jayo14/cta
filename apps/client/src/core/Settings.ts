import type { Quality } from '../render/Renderer';
import { VIEWS, type View } from '../render/DriveCamera';

/**
 * Player settings, persisted in localStorage. Everything here applies live: subscribers are told
 * which keys changed and react without a reload.
 */
export interface SettingsData {
  quality: Quality;
  /** multiplies the profile's pixel ratio (0.5–1) */
  renderScale: number;
  fov: number;
  /** 0.25–3, multiplies the default mouse sensitivity */
  mouse: number;
  invertY: boolean;
  /** "Joystick": the keyboard-only arrow cluster instead of WASD + mouse */
  arrows: boolean;
  /** joystick: 0.4–2, multiplies how fast the camera keys turn it */
  keySpeed: number;
  /** joystick: the camera comes round behind the lead by itself */
  follow: boolean;
  /** gamepad: 0.4–2, how fast the right stick turns the camera; whose names its buttons go by; whether it shakes */
  padSpeed: number;
  padNames: 'auto' | 'ps' | 'xbox';
  rumble: boolean;
  /** the camera to drive with; V changes it on the road */
  view: View;
  /** in the driver's seat, the head moves with braking, bends and bumps */
  sway: boolean;
  /** 0–1 */
  volMaster: number;
  volSfx: number;
  volVehicles: number;
  volAmbience: number;
  volRadio: number;
  volUI: number;
  subtitles: boolean;
  /** lightning flickers; off, it is one slow, dim glow */
  flashes: boolean;
  showFps: boolean;
}

export const SETTINGS_KEY = 'cta.settings';

export const DEFAULTS: SettingsData = {
  quality: 'medium', renderScale: 1, fov: 60, mouse: 1, invertY: false, arrows: false, keySpeed: 1, follow: true, padSpeed: 1, padNames: 'auto', rumble: true, view: 'middle', sway: true,
  volMaster: 0.8, volSfx: 0.9, volVehicles: 0.8, volAmbience: 0.7, volRadio: 0.65, volUI: 0.8,
  subtitles: true, flashes: true, showFps: false,
};

const LIMITS: Partial<Record<keyof SettingsData, [number, number]>> = {
  renderScale: [0.5, 1], fov: [50, 90], mouse: [0.25, 3], keySpeed: [0.4, 2], padSpeed: [0.4, 2],
  volMaster: [0, 1], volSfx: [0, 1], volVehicles: [0, 1], volAmbience: [0, 1], volRadio: [0, 1], volUI: [0, 1],
};

/** Coerce untrusted (stored or edited) values to valid settings; unknown keys are dropped. */
export function sanitize(raw: unknown): SettingsData {
  const out: SettingsData = { ...DEFAULTS };
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  for (const k of Object.keys(DEFAULTS) as (keyof SettingsData)[]) {
    const v = r[k], d = DEFAULTS[k];
    if (typeof d === 'number' && typeof v === 'number' && Number.isFinite(v)) {
      const [lo, hi] = LIMITS[k] ?? [-Infinity, Infinity];
      (out[k] as number) = Math.min(hi, Math.max(lo, v));
    } else if (typeof d === 'boolean' && typeof v === 'boolean') (out[k] as boolean) = v;
    else if (k === 'quality' && (v === 'low' || v === 'medium' || v === 'high')) out.quality = v;
    else if (k === 'padNames' && (v === 'auto' || v === 'ps' || v === 'xbox')) out.padNames = v;
    else if (k === 'view' && VIEWS.includes(v as View)) out.view = v as View;
  }
  return out;
}

type Listener = (s: SettingsData, changed: (keyof SettingsData)[]) => void;

export class Settings {
  private data: SettingsData;
  private listeners: Listener[] = [];

  constructor(private storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null) {
    let raw: unknown = null;
    try { raw = JSON.parse(this.storage?.getItem(SETTINGS_KEY) ?? 'null'); } catch { /* corrupt: use defaults */ }
    this.data = sanitize(raw);
  }

  get values(): Readonly<SettingsData> { return this.data; }
  get<K extends keyof SettingsData>(k: K): SettingsData[K] { return this.data[k]; }

  /** Change one or more settings; persists and notifies only if something actually changed. */
  set(patch: Partial<SettingsData>) {
    const next = sanitize({ ...this.data, ...patch });
    const changed = (Object.keys(next) as (keyof SettingsData)[]).filter((k) => next[k] !== this.data[k]);
    if (!changed.length) return changed;
    this.data = next;
    try { this.storage?.setItem(SETTINGS_KEY, JSON.stringify(next)); } catch { /* private mode or full: keep in memory */ }
    for (const l of this.listeners) l(next, changed);
    return changed;
  }

  reset() { return this.set({ ...DEFAULTS }); }

  /** Calls `fn` now with every key, then on each change. Returns an unsubscribe function. */
  subscribe(fn: Listener) {
    this.listeners.push(fn);
    fn(this.data, Object.keys(this.data) as (keyof SettingsData)[]);
    return () => { this.listeners = this.listeners.filter((l) => l !== fn); };
  }
}
