import type { Settings, SettingsData } from '../core/Settings';
import { addMusic, clearMusic, myStation } from '../core/MyMusic';
import type { Station } from '../core/Radio';

interface Base { key: keyof SettingsData; label: string; /** a line under the label */ note?: string; /** shown only then */ when?: (s: SettingsData) => boolean }
type Row =
  | Base & { kind: 'range'; min: number; max: number; step: number; fmt: (v: number) => string }
  | Base & { kind: 'select'; options: [string, string][] }
  | Base & { kind: 'choice'; /** value, label; a toggle's values are 'true' and 'false' */ options: [string, string][] }
  | Base & { kind: 'toggle' }
  | { kind: 'music'; key: 'music'; label: string; note?: string; when?: undefined };
interface Tab { id: string; name: string; groups: [string, Row[]][] }

const pct = (v: number) => `${Math.round(v * 100)}%`, times = (v: number) => `${v.toFixed(2)}×`;
const vol = (key: keyof SettingsData, label: string): Row => ({ kind: 'range', key, label, min: 0, max: 1, step: 0.01, fmt: pct });
export const TABS: Tab[] = [
  { id: 'controls', name: 'Controls', groups: [
    ['Play with', [
      { kind: 'choice', key: 'arrows', label: 'Scheme', note: 'Joystick needs no mouse: the arrow keys move you.', options: [['false', 'Mouse'], ['true', 'Joystick']] },
    ]],
    ['Camera', [
      { kind: 'range', key: 'mouse', label: 'Mouse speed', min: 0.25, max: 3, step: 0.05, fmt: times, when: (s) => !s.arrows },
      { kind: 'range', key: 'keySpeed', label: 'Turning speed', note: '<kbd>,</kbd> <kbd>.</kbd> turn, <kbd>;</kbd> <kbd>/</kbd> tilt. <kbd>,</kbd> and <kbd>.</kbd> together: back behind you.', min: 0.4, max: 2, step: 0.05, fmt: times, when: (s) => s.arrows },
      { kind: 'toggle', key: 'follow', label: 'Follow by itself', note: 'Joystick and gamepad: the camera comes round behind you as you run.' },
      { kind: 'toggle', key: 'invertY', label: 'Invert up and down' },
    ]],
    ['Gamepad', [
      { kind: 'range', key: 'padSpeed', label: 'Camera speed', note: 'PlayStation or Xbox type: plug it in or pair it, then press any button.', min: 0.4, max: 2, step: 0.05, fmt: times },
      { kind: 'choice', key: 'padNames', label: 'Button names', options: [['auto', 'Auto'], ['ps', 'PlayStation'], ['xbox', 'Xbox']] },
      { kind: 'toggle', key: 'rumble', label: 'Vibration' },
    ]],
  ] },
  { id: 'driving', name: 'Driving', groups: [
    ['Camera', [
      { kind: 'select', key: 'view', label: 'View', options: [['near', 'Near'], ['middle', 'Middle'], ['far', 'Far'], ['bonnet', 'On the bonnet'], ['driver', 'Driver\'s seat'], ['film', 'Film']] },
      { kind: 'toggle', key: 'sway', label: 'Head movement', note: 'In the driver\'s seat, with braking, bends and bumps.' },
    ]],
  ] },
  { id: 'graphics', name: 'Graphics', groups: [
    ['Picture', [
      { kind: 'choice', key: 'quality', label: 'Quality', note: 'Lower it if the game is slow.', options: [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']] },
      { kind: 'range', key: 'renderScale', label: 'Sharpness', note: 'Lower is faster and softer.', min: 0.5, max: 1, step: 0.05, fmt: pct },
      { kind: 'range', key: 'fov', label: 'Field of view', min: 50, max: 90, step: 1, fmt: (v) => `${v}°` },
    ]],
    ['Comfort', [
      { kind: 'toggle', key: 'flashes', label: 'Lightning flashes', note: 'Off: one slow, dim glow instead.' },
      { kind: 'toggle', key: 'showFps', label: 'Show frame rate' },
    ]],
  ] },
  { id: 'sound', name: 'Sound', groups: [
    ['Volume', [vol('volMaster', 'Everything'), vol('volSfx', 'Effects'), vol('volVehicles', 'Vehicles'), vol('volAmbience', 'Surroundings'), vol('volRadio', 'Car radio'), vol('volUI', 'Menus')]],
    ['Extras', [
      { kind: 'toggle', key: 'subtitles', label: 'Subtitles' },
      { kind: 'music', key: 'music', label: 'Your own songs', note: 'Played on the car radio.' },
    ]],
  ] },
];
const ROWS = TABS.flatMap((t) => t.groups.flatMap(([, rows]) => rows));

/**
 * Settings screen. Every control writes to Settings as it moves, so changes apply live; the store
 * persists them. One tab at a time; the last one is remembered while the page is open. `onTick` plays a menu sound.
 */
export class SettingsPanel {
  readonly el = document.createElement('div');
  private unsub?: () => void;
  private static tab = TABS[0].id;

  constructor(private settings: Settings, private onClose: () => void, private onTick: (high?: boolean) => void = () => {}) {
    this.el.className = 'settings-panel';
    this.el.setAttribute('role', 'dialog'); this.el.setAttribute('aria-label', 'Settings');
    this.el.innerHTML = `<div class="st-box"><header class="st-title">Settings</header>
      <nav class="st-tabs" role="tablist" aria-label="Settings">${TABS.map((t) => `<button role="tab" id="st-tab-${t.id}" data-tab="${t.id}" aria-controls="st-${t.id}">${t.name}</button>`).join('')}</nav>
      <div class="st-body">${TABS.map((t) => `<div role="tabpanel" id="st-${t.id}" aria-labelledby="st-tab-${t.id}">${t.groups.map(([name, rows]) => `<section><h3>${name}</h3>${rows.map((q) => this.rowHtml(q)).join('')}</section>`).join('')}</div>`).join('')}</div>
      <footer class="st-foot"><button data-st="reset">Reset all</button><button data-st="back" class="primary">Done <kbd>Esc</kbd></button></footer></div>`;
    const tabs = [...this.el.querySelectorAll<HTMLButtonElement>('[data-tab]')];
    tabs.forEach((b, i) => {
      b.addEventListener('click', () => { this.show(b.dataset.tab!); this.onTick(); });
      b.addEventListener('keydown', (e) => { const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); const n = tabs[(i + d + tabs.length) % tabs.length]; this.show(n.dataset.tab!); n.focus(); this.onTick(); });
    });
    this.el.addEventListener('input', (e) => this.onInput(e.target as HTMLInputElement));
    this.el.addEventListener('change', (e) => this.onInput(e.target as HTMLInputElement));
    this.el.querySelector('[data-st="reset"]')!.addEventListener('click', () => { this.settings.reset(); this.onTick(true); });
    const file = this.el.querySelector('#st-music') as HTMLInputElement; file.addEventListener('change', async () => { this.say('Adding…'); const n = await addMusic([...(file.files ?? [])]); file.value = ''; await this.count(n ? '' : 'These could not be read. '); this.onTick(true); });
    this.el.querySelector('[data-st="clear"]')!.addEventListener('click', async () => { await clearMusic(); await this.count(); this.onTick(); });
    this.el.querySelector('[data-st="back"]')!.addEventListener('click', () => this.close());
    this.el.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') this.close(); }); // the game takes arrows and Space for itself: here they move sliders and flip switches
  }

  private show(id: string) {
    SettingsPanel.tab = id;
    for (const t of TABS) { const b = this.el.querySelector<HTMLElement>(`#st-tab-${t.id}`)!, on = t.id === id; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; this.el.querySelector<HTMLElement>(`#st-${t.id}`)!.hidden = !on; }
    this.el.querySelector('.st-body')!.scrollTop = 0;
  }

  /** told when the player's own songs have changed */
  static onMusic?: (s: Station) => void;
  private say(t: string) { (this.el.querySelector('[data-out="music"]') as HTMLElement).textContent = t; }
  private async count(first = '') { const s = await myStation(); this.say(`${first}${s.songs.length}`); SettingsPanel.onMusic?.(s); }

  private rowHtml(r: Row) {
    const id = `st-${r.key}`, name = `<span class="st-name" id="${id}-name">${r.label}${r.note ? `<small>${r.note}</small>` : ''}</span>`, row = `class="st-row" data-row="${r.key}"`;
    if (r.kind === 'music') return `<div ${row}>${name}<span class="st-music"><output data-out="music"></output><label class="st-file" for="${id}">Add</label><input id="${id}" type="file" accept="audio/*" multiple hidden><button data-st="clear">Remove all</button></span></div>`;
    if (r.kind === 'range') return `<label ${row} for="${id}">${name}<span class="st-range"><input id="${id}" type="range" data-key="${r.key}" min="${r.min}" max="${r.max}" step="${r.step}"><output data-out="${r.key}"></output></span></label>`;
    if (r.kind === 'select') return `<label ${row} for="${id}">${name}<select id="${id}" data-key="${r.key}">${r.options.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>`;
    if (r.kind === 'choice') return `<div ${row} role="radiogroup" aria-labelledby="${id}-name">${name}<span class="st-choice">${r.options.map(([v, l]) => `<label><input type="radio" name="${id}" value="${v}" data-key="${r.key}"><span>${l}</span></label>`).join('')}</span></div>`;
    return `<label ${row} for="${id}">${name}<input id="${id}" class="st-switch" type="checkbox" role="switch" data-key="${r.key}"></label>`;
  }

  private onInput(t: HTMLInputElement) {
    const key = t.dataset.key as keyof SettingsData | undefined; if (!key) return;
    const v = t.type === 'checkbox' ? t.checked : t.type === 'range' ? parseFloat(t.value) : t.value === 'true' ? true : t.value === 'false' ? false : t.value;
    if (this.settings.set({ [key]: v } as Partial<SettingsData>).length && t.type !== 'range') this.onTick();
  }

  /** Reflect current values in the controls (also after Reset). */
  private sync(s: SettingsData) {
    for (const r of ROWS) {
      if (r.kind === 'music') continue;
      if (r.when) this.el.querySelector<HTMLElement>(`[data-row="${r.key}"]`)!.hidden = !r.when(s);
      const v = s[r.key];
      if (r.kind === 'choice') { for (const o of this.el.querySelectorAll<HTMLInputElement>(`[data-key="${r.key}"]`)) o.checked = o.value === String(v); continue; }
      const input = this.el.querySelector(`[data-key="${r.key}"]`) as HTMLInputElement;
      if (r.kind === 'toggle') input.checked = !!v;
      else if (document.activeElement !== input || r.kind === 'select' || parseFloat(input.value) !== v) input.value = String(v);
      if (r.kind === 'range') { input.style.setProperty('--at', `${((v as number) - r.min) / (r.max - r.min) * 100}%`); (this.el.querySelector(`[data-out="${r.key}"]`) as HTMLElement).textContent = r.fmt(v as number); }
    }
  }

  open(parent: HTMLElement) {
    parent.appendChild(this.el); if (typeof indexedDB !== 'undefined') void this.count();
    this.unsub = this.settings.subscribe((s) => this.sync(s));
    this.show(SettingsPanel.tab); this.el.querySelector<HTMLElement>(`#st-tab-${SettingsPanel.tab}`)?.focus();
  }

  close() {
    this.unsub?.(); this.unsub = undefined;
    this.el.remove();
    this.onTick(true);
    this.onClose();
  }
}
