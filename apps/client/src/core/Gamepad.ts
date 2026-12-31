/**
 * A real gamepad: PlayStation (DualShock 4, DualSense) and Xbox types, over USB or Bluetooth.
 *
 * It plays as the Joystick scheme does (see Controls.ts), with sticks and triggers that know how far they are pushed: each button stands for
 * one of that scheme's keys, by what the player is busy with. In menus it moves the focus and presses what has it. The layout
 * keeps to GTA V's where the game has the same thing to do. Whatever was touched last, pad or keys, is what the game listens to.
 *
 * Button numbers are the W3C "standard gamepad": 0 bottom, 1 right, 2 left, 3 top; 4 5 bumpers; 6 7 triggers; 8 9 the small ones; 10 11 sticks; 12 to 15
 * up, down, left, right; 16 the maker's; 17 the touchpad.
 */
export type Brand = 'ps' | 'xbox';
export type Where = 'foot' | 'drive' | 'menu' | 'map' | 'ring' | 'hall' | 'scene' | 'page';
export interface PadState { b: number[]; lx: number; ly: number; rx: number; ry: number }
export interface RawPad { id: string; mapping: string; connected?: boolean; buttons: readonly { value: number; pressed: boolean }[]; axes: readonly number[] }

export const PRESS = 0.45, LET_GO = 0.3;
/** Rest of a stick: worn ones do not come back to the middle. */
const DEAD = 0.16, FULL = 0.96;

/** A stick with its dead middle taken out, by direction and length, so that a diagonal is as good as any other. `bend` over 1 makes small pushes finer. */
export function stick(x: number, y: number, bend = 1): [number, number] {
  const l = Math.hypot(x, y); if (!(l > DEAD)) return [0, 0];
  const k = Math.min(1, (l - DEAD) / (FULL - DEAD)) ** bend / l; return [x * k, y * k];
}

export const brandOf = (id: string): Brand => (/054c|playstation|dualshock|dualsense|^(sony|wireless controller)/i.test(id) ? 'ps' : 'xbox');

/**
 * The pad as the standard has it. A browser that does not know a pad (mapping "") hands over the driver's own order; on Linux that is 8 axes with
 * the triggers on 2 and 5 and the cross on 6 and 7, and 11 buttons (Xbox) or 13 and more (PlayStation).
 */
export function read(p: RawPad, woken: Set<number>): PadState {
  const v = (i: number) => { const b = p.buttons[i]; return b ? Math.max(b.value, b.pressed ? 1 : 0) : 0; }, a = (i: number) => (Number.isFinite(p.axes[i]) ? p.axes[i] : 0);
  if (p.mapping === 'standard' || p.axes.length < 8) return { b: Array.from({ length: 18 }, (_, i) => v(i)), lx: a(0), ly: a(1), rx: a(2), ry: a(3) };
  const trigger = (i: number) => { if (a(i)) woken.add(i); return woken.has(i) ? (a(i) + 1) / 2 : 0; }; // reads 0, half way, until first touched
  const ps = p.buttons.length >= 13, b = new Array<number>(18).fill(0);
  const from = ps ? [0, 1, 3, 2, 4, 5, -1, -1, 8, 9, 11, 12] : [0, 1, 2, 3, 4, 5, -1, -1, 6, 7, 9, 10]; from.forEach((n, i) => { if (n >= 0) b[i] = v(n); });
  b[6] = trigger(2); b[7] = trigger(5); b[12] = a(7) < -0.5 ? 1 : 0; b[13] = a(7) > 0.5 ? 1 : 0; b[14] = a(6) < -0.5 ? 1 : 0; b[15] = a(6) > 0.5 ? 1 : 0;
  return { b, lx: a(0), ly: a(1), rx: a(3), ry: a(4) };
}

/** Which keys of the Joystick scheme each button holds down. */
export const KEYS: Record<Exclude<Where, 'page'>, Record<number, string[]>> = {
  foot: { 0: ['ShiftLeft'], 1: ['Insert'], 2: ['Space'], 3: ['Enter'], 4: ['Tab'], 5: ['KeyZ'], 6: ['Delete'], 7: ['ControlLeft'], 8: ['PageUp'], 9: ['Escape'], 10: ['KeyC'], 11: ['Comma', 'Period'], 12: ['KeyM'], 13: ['KeyJ'], 14: ['KeyG'], 15: ['KeyF'], 17: ['PageUp'] },
  drive: { 3: ['Enter'], 5: ['Space'], 8: ['PageUp'], 9: ['Escape'], 10: ['Insert'], 11: ['PageDown'], 12: ['KeyM'], 13: ['KeyJ'], 14: ['KeyR'], 17: ['PageUp'] },
  menu: { 0: ['Enter'], 1: ['Backspace'], 2: ['KeyX'], 4: ['ArrowLeft'], 5: ['ArrowRight'], 9: ['Escape'], 12: ['ArrowUp'], 13: ['ArrowDown'], 14: ['ArrowLeft'], 15: ['ArrowRight'] },
  map: { 0: ['Enter'], 1: ['Escape'], 2: ['Delete'], 3: ['Space'], 6: ['Minus'], 7: ['Equal'], 8: ['KeyL'], 9: ['Escape'], 12: ['KeyM'], 17: ['KeyL'] },
  ring: { 0: ['Enter'], 1: ['Backspace'], 3: ['Enter'], 9: ['Escape'] },
  hall: { 0: ['Enter'], 6: ['KeyQ'], 9: ['Escape'], 12: ['Digit1'], 15: ['Digit2'], 13: ['Digit3'], 14: ['Digit4'] },
  scene: { 0: ['Enter'], 9: ['Escape'] },
};
/** Keys that only count as struck in a menu, never as held: held arrows would walk the lead about behind it. */
const STRUCK = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

const NAMES: Record<Brand, string[]> = {
  ps: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', 'D-pad ↑', 'D-pad ↓', 'D-pad ←', 'D-pad →', 'PS', 'Touchpad'],
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS', 'D-pad ↑', 'D-pad ↓', 'D-pad ←', 'D-pad →', 'Xbox', 'Share'],
};
export const button = (brand: Brand, i: number) => NAMES[brand][i];
/** A key named on screen → the button that does it. `at`: which part of the screen it stands in. */
export function capOf(key: string, at: 'play' | 'map' | 'exam' | 'menu', brand: Brand): string | null {
  const n = (i: number) => button(brand, i);
  if (at === 'map') return ({ E: n(0), Click: n(0), 'Right click': n(2), Wheel: `${n(6)} ${n(7)}`, Space: n(3), L: n(8), M: n(1) } as Record<string, string>)[key] ?? null;
  if (at === 'exam') { const k = '1234'.indexOf(key); if (k >= 0 && key) return '↑→↓←'[k]; if (key === 'Q') return n(6); }
  if (at === 'play' && (key === 'E' || key === 'Enter')) return n(3);
  return ({ E: n(0), Enter: n(0), F: n(3), Q: n(1), '⌫': n(1), Esc: n(1), Del: n(6), Space: n(2), End: n(2), G: n(14), R: n(14), J: n(13), M: n(12), F1: n(9), Mouse: 'Right stick' } as Record<string, string>)[key] ?? null;
}

/** What each button does, for the controls screen. */
export function padHelp(brand: Brand): { title: string; rows: [string, string][] }[] {
  const n = (...i: number[]) => i.map((k) => button(brand, k)).join(' + ');
  return [
    { title: 'On foot', rows: [
      ['Left stick', 'Move; a light push walks'], ['Right stick', 'Look around'], [n(0), 'Hold: sprint'], [n(2), 'Jump; at a wall, a table or a bonnet: over it, or up onto it'], [n(3), 'Talk, buy, go to class; get into a vehicle; call a keke and ride in the back'],
      [n(7), 'Punch, three in a row, or shoot'], [n(1), 'Kick, or a heavy swing of the club; reload the pistol'], [n(6), 'Hold: square up to somebody; with the pistol: aim'], [n(6, 2), 'Tap: dodge. Hold: block'], [n(0, 7), 'Bare hands, sprinting: your own move'],
      [n(4), 'Hold: weapon wheel, choose with the right stick'], [n(5), 'Hold: zoom in on somebody\'s face'], [n(10), 'Crouch; out of a sprint: roll'], [n(11), 'Camera back behind you'], [n(14), 'Greet'], [n(15), 'Throw the driver out of a keke'], [n(6) + ', then ' + n(3), 'Carjack at gunpoint'],
    ] },
    { title: 'Driving', rows: [
      [n(7), 'Accelerate'], [n(6), 'Brake, reverse'], ['Left stick', 'Steer'], [n(5), 'Handbrake: pull it and steer to slide the tail out'], ['Right stick', 'Look around'], [n(11), 'Look behind'], [n(10), 'Horn'],
      [n(3), 'Get out: moving, you jump; with the brake held, it stops first'], [n(14), 'Radio: next station. Held: choose with the right stick. On its roof: turn the vehicle upright'],
    ] },
    { title: 'Everywhere', rows: [
      [n(8), 'Change the camera'], [n(12), 'Map: left stick moves it, ' + n(6) + ' and ' + n(7) + ' zoom, ' + n(0) + ' sets your target'], [n(13), 'Handbook: timetable, attendance, notes, results'], [n(9), 'Pause menu'], [n(0) + '  /  ' + n(1), 'In menus: choose, back'],
    ] },
  ];
}

/** What the game lets the pad do to it. */
export interface PadHost {
  where: () => Exclude<Where, 'page'>;
  input: { down: Set<string>; pressed: Set<string>; mouseDX: number; mouseDY: number; stick: { x: number; z: number }; pedals: { gas: number; brake: number; steer: number } };
  /** radians a pixel of the mouse turns the camera, which the right stick is worked out from */
  sensitivity: () => number;
  /** the pad was picked up (true) or put down for the keys (false) */
  onUse: (on: boolean) => void;
  /** it came unplugged, or ran flat, in the middle of a game */
  onLost: () => void;
}
interface Options { padSpeed: number; padNames: 'auto' | Brand; rumble: boolean }

/** How fast the right stick turns and tilts the camera at full push (rad/s), and how much finer it is while aiming. */
const LOOK = 3.3, LOOK_UP = 2, FINE = 0.4;
const FIRST = 0.38, NEXT = 0.11;

export class Pad {
  /** the last thing touched was the pad */
  on = false;
  host: PadHost | null = null;
  private brand: Brand = 'xbox'; private index = -1; private was: boolean[] = new Array(18).fill(false); private held = new Map<number, string[]>(); private woken = new Set<number>();
  private way = -1; private wait = 0; private last = 0; private shook = 0; private watch?: MutationObserver;

  constructor(private options: () => Options, private pads: () => (RawPad | null)[] = () => (typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()] : [])) {}

  /** The names on its buttons: as it says itself, or as the player says in Settings. */
  get names(): Brand { const n = this.options().padNames; return n === 'auto' ? this.brand : n; }

  /** Watches the pad for as long as the page is open. */
  start() {
    const loop = (t: number) => { requestAnimationFrame(loop); this.step(Math.min(0.1, (t - this.last) / 1000 || 0)); this.last = t; }; requestAnimationFrame(loop);
    // a real key or mouse button takes over; the ones this class sends are not trusted events
    for (const k of ['keydown', 'mousedown']) window.addEventListener(k, (e) => { if (e.isTrusted) this.use(false); }, true);
    window.addEventListener('blur', () => this.release());
  }

  private use(on: boolean) {
    if (on === this.on) return; this.on = on; if (!on) this.release();
    this.host?.onUse(on);
    if (typeof document !== 'undefined') { document.body.classList.toggle('pad', on); this.caps(); }
  }
  /** Lets go of everything it holds down. */
  private release() {
    const i = this.host?.input; if (i) { for (const codes of this.held.values()) for (const c of codes) i.down.delete(c); i.stick.x = i.stick.z = 0; i.pedals.gas = i.pedals.brake = i.pedals.steer = 0; }
    this.held.clear(); this.way = -1;
  }

  /** The pad in use: the one whose button was pressed last, or the first to have a stick moved. */
  private pick(): RawPad | null {
    const all = this.pads(), now = this.index >= 0 ? all[this.index] : null, live = (p: RawPad | null | undefined): p is RawPad => !!p && p.connected !== false;
    const other = all.findIndex((p, i) => i !== this.index && live(p) && (p.buttons.some((b) => b.pressed) || (this.index < 0 && p.mapping === 'standard' && p.axes.slice(0, 4).some((v) => Math.abs(v) > 0.4))));
    if (other >= 0) { this.release(); this.index = other; this.brand = brandOf(all[other]!.id); this.woken.clear(); return all[other]; }
    if (live(now)) return now;
    if (this.index >= 0) { this.index = -1; this.was.fill(false); this.release(); if (this.on) { this.host?.onLost(); this.use(false); } }
    return null;
  }

  /** One picture's worth. */
  step(dt: number) {
    const raw = this.pick(); if (!raw || (typeof document !== 'undefined' && document.hasFocus && !document.hasFocus())) return;
    const s = read(raw, this.woken), L = stick(s.lx, s.ly), R = stick(s.rx, s.ry, 1.7), down = s.b.map((v, i) => v > (this.was[i] ? LET_GO : PRESS)), struck = down.map((d, i) => d && !this.was[i]), let_go = this.was.map((w, i) => w && !down[i]); this.was = down;
    if (!this.on && (struck.some(Boolean) || Math.hypot(...L) > 0.35 || Math.hypot(...R) > 0.35)) this.use(true);
    if (!this.on) return;
    const page = this.page(), h = this.host; if (page) { this.release(); this.browse(page, struck, this.walk(dt, down, L)); return; } this.seen = null;
    if (!h) { if (struck[0] || struck[9]) key(document.body, 'Enter'); return; }
    const where = h.where(), i = h.input;
    let_go.forEach((g, k) => { if (g) { for (const c of this.held.get(k) ?? []) i.down.delete(c); this.held.delete(k); } });
    if (where === 'menu') { const w = this.walk(dt, down, L); if (w >= 0) i.pressed.add(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'][w]); } else this.way = -1;
    struck.forEach((x, k) => {
      const codes = x ? KEYS[where][k] : undefined; if (!codes || (where === 'menu' && k >= 12)) return; // the cross is walked with above
      for (const c of codes) { i.pressed.add(c); if (!STRUCK.has(c)) i.down.add(c); } this.held.set(k, codes);
    });
    const walks = where === 'foot' || where === 'map' || where === 'ring'; i.stick.x = walks ? L[0] : 0; i.stick.z = walks ? -L[1] : 0;
    const drives = where === 'drive', pull = (v: number) => Math.max(0, Math.min(1, (v - 0.06) / 0.9));
    i.pedals.gas = drives ? pull(s.b[7]) : 0; i.pedals.brake = drives ? pull(s.b[6]) : 0; i.pedals.steer = drives ? -Math.sign(L[0]) * Math.abs(L[0]) ** 1.4 : 0;
    if (where !== 'map') { const k = this.options().padSpeed * dt / h.sensitivity() * (this.held.get(6)?.includes('Delete') ? FINE : 1); i.mouseDX += R[0] * LOOK * k; i.mouseDY += R[1] * LOOK_UP * k; }
  }

  /** The cross or the left stick as steps: one at once, more while it is held. 0 up, 1 down, 2 left, 3 right, -1 none. */
  private walk(dt: number, down: boolean[], L: [number, number]): number {
    const cross = [12, 13, 14, 15].findIndex((k) => down[k]), far = Math.abs(L[0]) > Math.abs(L[1]) ? (L[0] < -0.5 ? 2 : L[0] > 0.5 ? 3 : -1) : L[1] < -0.5 ? 0 : L[1] > 0.5 ? 1 : -1, w = cross >= 0 ? cross : far;
    if (w !== this.way) { this.way = w; this.wait = FIRST; return w; }
    if (w < 0 || (this.wait -= dt) > 0) return -1; this.wait = NEXT; return w;
  }

  // ------------------------------------------------------------------ pages: loading, title, leads, pause, settings
  private page(): HTMLElement | null {
    if (typeof document === 'undefined') return null; const pause = document.getElementById('pause');
    return document.querySelector<HTMLElement>('.settings-panel') ?? (pause && pause.style.display === 'flex' ? pause : null) ?? document.querySelector<HTMLElement>('#front:not(.out)');
  }
  private seen: HTMLElement | null = null;
  private browse(page: HTMLElement, struck: boolean[], way: number) {
    if (page !== this.seen) { this.seen = page; if (!page.contains(document.activeElement)) reach(page)[0]?.focus(); } // so that there is something to press at once
    const at = document.activeElement as HTMLElement | null, here = at && page.contains(at) && at !== page ? at : null;
    if (struck[1] || (struck[9] && page.id === 'pause')) { key(here ?? page, 'Escape'); return; }
    if (struck[4] || struck[5]) { const tabs = [...page.querySelectorAll<HTMLElement>('[role=tab]')]; if (tabs.length) { const n = tabs[(tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true') + (struck[5] ? 1 : tabs.length - 1)) % tabs.length]; n.click(); n.focus(); } return; }
    if (struck[0] || struck[9]) { if (here) here.click(); else { const only = reach(page); if (only.length) only[0].focus(); else key(document.body, 'Enter'); } return; }
    if (way < 0) return;
    if (here && way > 1) { // left and right set the thing itself
      const d = way === 3 ? 1 : -1, told = (e: HTMLElement) => { e.dispatchEvent(new Event('input', { bubbles: true })); };
      if (here instanceof HTMLInputElement && here.type === 'range') { const span = (+here.max - +here.min) / 20, by = Math.max(+here.step, Math.round(span / +here.step) * +here.step); here.value = String(+here.value + d * by); told(here); return; }
      if (here instanceof HTMLSelectElement) { const n = here.selectedIndex + d; if (n >= 0 && n < here.options.length) { here.selectedIndex = n; told(here); } return; }
    }
    const all = reach(page); if (!here) { all[0]?.focus(); return; }
    const rest = all.filter((e) => e !== here), n = nearest(here.getBoundingClientRect(), rest.map((e) => e.getBoundingClientRect()), way);
    const to = n >= 0 ? rest[n] : way < 2 ? all[all.indexOf(here) + (way ? 1 : -1)] : undefined; // nothing above or below: the next one in a row will do
    if (to) { to.focus(); to.scrollIntoView({ block: 'nearest' }); }
  }

  // ------------------------------------------------------------------ the names of keys on screen
  /** While the pad is in use every key named on screen shows its button instead; the text comes back with the keys. */
  private caps() {
    this.watch ??= new MutationObserver(() => this.relabel()); this.watch.disconnect();
    if (this.on) { this.relabel(); this.watch.observe(document.body, { childList: true, subtree: true }); }
    else for (const k of document.querySelectorAll<HTMLElement>('kbd[data-key]')) { k.textContent = k.dataset.key!; delete k.dataset.key; delete k.dataset.cap; }
  }
  /** Again, after another kind of names was chosen. */
  rename() { if (this.on) this.relabel(true); }
  private relabel(again = false) {
    const brand = this.names;
    for (const k of document.querySelectorAll<HTMLElement>(again ? 'kbd' : 'kbd:not([data-key])')) {
      if (k.closest('.ctl-groups') || k.closest('.st-body')) continue;
      const key = k.dataset.key ?? k.textContent ?? '', own = k.classList.contains('own'), at = k.closest('#bigmap') ? 'map' : k.closest('#cbt, #ask') ? 'exam' : k.closest('#prompt, #feed, #objective') ? 'play' : 'menu';
      const cap = own ? button(brand, 15) : capOf(key, at, brand); k.dataset.key = key; if (cap) k.textContent = cap;
    }
    this.watch?.takeRecords();
  }

  // ------------------------------------------------------------------ what it feels like
  /** `shake`: how hard the picture shakes, 0 to 1. The pad shakes when that jumps up. */
  feel(shake: number) {
    if (this.on && this.options().rumble && shake > this.shook + 0.03) {
      const p = this.pads()[this.index] as unknown as Gamepad | null, k = Math.min(1, 0.2 + shake * 1.5);
      void p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: 70 + shake * 420, strongMagnitude: k, weakMagnitude: Math.min(1, k * 0.8) })?.catch(() => {});
    }
    this.shook = shake;
  }
}

/** A key struck on the page's behalf. */
function key(on: HTMLElement, code: string) { for (const t of ['keydown', 'keyup']) on.dispatchEvent(new KeyboardEvent(t, { key: code, code, bubbles: true, cancelable: true })); }
/** Everything on a page that can have the focus. */
const reach = (page: HTMLElement) => [...page.querySelectorAll<HTMLElement>('button, select, input:not([type=file])')].filter((e) => !(e as HTMLButtonElement).disabled && e.getClientRects().length > 0);

interface Box { left: number; right: number; top: number; bottom: number }
/** The box one comes to going up (0), down (1), left (2) or right (3): near, and as straight ahead as can be. -1: none that way. */
export function nearest(from: Box, all: Box[], way: number): number {
  const mid = (b: Box) => [(b.left + b.right) / 2, (b.top + b.bottom) / 2], [fx, fy] = mid(from); let best = -1, low = Infinity;
  all.forEach((b, i) => {
    const [x, y] = mid(b), up = way < 2, ahead = way === 0 ? fy - y : way === 1 ? y - fy : way === 2 ? fx - x : x - fx; if (ahead < 4) return;
    const aside = up ? Math.max(0, b.left - from.right, from.left - b.right) : Math.max(0, b.top - from.bottom, from.top - b.bottom); if (!up && aside > 0) return; // sideways only along the row
    const cost = ahead + aside * 1.2; if (cost < low) { low = cost; best = i; }
  });
  return best;
}
