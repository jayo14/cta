import type { Settings, SettingsData } from '../core/Settings';

type Row =
  | { kind: 'range'; key: keyof SettingsData; label: string; min: number; max: number; step: number; fmt: (v: number) => string }
  | { kind: 'select'; key: keyof SettingsData; label: string; options: [string, string][] }
  | { kind: 'toggle'; key: keyof SettingsData; label: string };

const pct = (v: number) => `${Math.round(v * 100)}%`;
const SECTIONS: [string, Row[]][] = [
  ['Graphics', [
    { kind: 'select', key: 'quality', label: 'Quality', options: [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']] },
    { kind: 'range', key: 'renderScale', label: 'Render scale', min: 0.5, max: 1, step: 0.05, fmt: pct },
    { kind: 'range', key: 'fov', label: 'Field of view', min: 50, max: 90, step: 1, fmt: (v) => `${v}°` },
    { kind: 'toggle', key: 'showFps', label: 'Show FPS' },
  ]],
  ['Controls', [
    { kind: 'range', key: 'mouse', label: 'Mouse sensitivity', min: 0.25, max: 3, step: 0.05, fmt: (v) => `${v.toFixed(2)}×` },
    { kind: 'toggle', key: 'invertY', label: 'Invert mouse Y' },
  ]],
  ['Driving', [
    { kind: 'select', key: 'view', label: 'Camera', options: [['near', 'Near'], ['middle', 'Middle'], ['far', 'Far'], ['bonnet', 'On the bonnet'], ['driver', 'Driver\'s seat'], ['film', 'Film']] },
    { kind: 'toggle', key: 'sway', label: 'Head movement in the driver\'s seat' },
  ]],
  ['Audio', [
    { kind: 'range', key: 'volMaster', label: 'Master', min: 0, max: 1, step: 0.01, fmt: pct },
    { kind: 'range', key: 'volSfx', label: 'Effects', min: 0, max: 1, step: 0.01, fmt: pct },
    { kind: 'range', key: 'volVehicles', label: 'Vehicles', min: 0, max: 1, step: 0.01, fmt: pct },
    { kind: 'range', key: 'volAmbience', label: 'Ambience', min: 0, max: 1, step: 0.01, fmt: pct },
    { kind: 'range', key: 'volUI', label: 'Menus', min: 0, max: 1, step: 0.01, fmt: pct },
  ]],
  ['Interface', [
    { kind: 'toggle', key: 'subtitles', label: 'Subtitles' },
    { kind: 'toggle', key: 'flashes', label: 'Lightning flashes' },
  ]],
];

/**
 * Settings screen. Every control writes to Settings as it moves, so changes apply live; the store
 * persists them. `onTick` plays a menu sound.
 */
export class SettingsPanel {
  readonly el = document.createElement('div');
  private unsub?: () => void;

  constructor(private settings: Settings, private onClose: () => void, private onTick: (high?: boolean) => void = () => {}) {
    this.el.className = 'settings-panel';
    this.el.innerHTML = `<div class="st-title">SETTINGS</div><div class="st-body">${SECTIONS.map(([name, rows]) => `
      <section><h3>${name}</h3>${rows.map((r) => this.rowHtml(r)).join('')}</section>`).join('')}</div>
      <div class="st-foot"><button data-st="reset">Reset to defaults</button><button data-st="back" class="primary">Back</button></div>`;
    this.el.addEventListener('input', (e) => this.onInput(e.target as HTMLInputElement));
    this.el.addEventListener('change', (e) => this.onInput(e.target as HTMLInputElement));
    this.el.querySelector('[data-st="reset"]')!.addEventListener('click', () => { this.settings.reset(); this.onTick(true); });
    this.el.querySelector('[data-st="back"]')!.addEventListener('click', () => this.close());
    this.el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); this.close(); } });
  }

  private rowHtml(r: Row) {
    const id = `st-${r.key}`;
    if (r.kind === 'range') return `<label class="st-row" for="${id}"><span>${r.label}</span>
      <input id="${id}" type="range" data-key="${r.key}" min="${r.min}" max="${r.max}" step="${r.step}"><output data-out="${r.key}"></output></label>`;
    if (r.kind === 'select') return `<label class="st-row" for="${id}"><span>${r.label}</span>
      <select id="${id}" data-key="${r.key}">${r.options.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select><output></output></label>`;
    return `<label class="st-row" for="${id}"><span>${r.label}</span><input id="${id}" type="checkbox" data-key="${r.key}"><output></output></label>`;
  }

  private onInput(t: HTMLInputElement) {
    const key = t.dataset.key as keyof SettingsData | undefined; if (!key) return;
    const v = t.type === 'checkbox' ? t.checked : t.type === 'range' ? parseFloat(t.value) : t.value;
    if (this.settings.set({ [key]: v } as Partial<SettingsData>).length && t.type !== 'range') this.onTick();
  }

  /** Reflect current values in the controls (also after Reset). */
  private sync(s: SettingsData) {
    for (const [, rows] of SECTIONS) for (const r of rows) {
      const input = this.el.querySelector(`[data-key="${r.key}"]`) as HTMLInputElement;
      const v = s[r.key];
      if (r.kind === 'toggle') input.checked = !!v;
      else if (document.activeElement !== input || r.kind === 'select') input.value = String(v);
      if (r.kind === 'range') (this.el.querySelector(`[data-out="${r.key}"]`) as HTMLElement).textContent = r.fmt(v as number);
    }
  }

  open(parent: HTMLElement) {
    parent.appendChild(this.el);
    this.unsub = this.settings.subscribe((s) => this.sync(s));
    (this.el.querySelector('select, input') as HTMLElement | null)?.focus();
  }

  close() {
    this.unsub?.(); this.unsub = undefined;
    this.el.remove();
    this.onTick(true);
    this.onClose();
  }
}
