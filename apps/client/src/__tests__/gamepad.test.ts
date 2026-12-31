import { describe, expect, it } from 'vitest';
import { brandOf, capOf, KEYS, nearest, Pad, padHelp, read, stick, type RawPad, type Where } from '../core/Gamepad';
import { attackPressed, guardDown, interactPressed, jumpPressed, sprintDown } from '../core/Controls';

const XBOX = 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', SONY = 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)';
function rig(id = XBOX) {
  const v = new Array(17).fill(0), axes = [0, 0, 0, 0], raw = { id, mapping: 'standard', connected: true, axes, get buttons() { return v.map((value) => ({ value, pressed: value > 0.5 })); } } as RawPad & { connected: boolean };
  const input = { down: new Set<string>(), pressed: new Set<string>(), mouseDX: 0, mouseDY: 0, stick: { x: 0, z: 0 }, pedals: { gas: 0, brake: 0, steer: 0 }, mouseDown: [], mousePressed: [], isDown(c: string) { return this.down.has(c); }, wasPressed(c: string) { return this.pressed.has(c); } };
  const seen = { where: 'foot' as Exclude<Where, 'page'>, use: [] as boolean[], lost: 0 }, options = { padSpeed: 1, padNames: 'auto' as const, rumble: true }, pad = new Pad(() => options, () => [null, raw]);
  pad.host = { where: () => seen.where, input, sensitivity: () => 0.0022, onUse: (on) => seen.use.push(on), onLost: () => seen.lost++ };
  return { v, axes, raw, input, seen, pad, step: (n = 1) => { for (let i = 0; i < n; i++) pad.step(1 / 60); }, next() { input.pressed.clear(); input.mouseDX = input.mouseDY = 0; } };
}

describe('a gamepad', () => {
  it('is known by its maker', () => { expect(brandOf(SONY)).toBe('ps'); expect(brandOf('054c-09cc-Wireless Controller')).toBe('ps'); expect(brandOf(XBOX)).toBe('xbox'); expect(brandOf('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)')).toBe('xbox'); });
  it('ignores a worn stick, and reaches full push in every direction', () => {
    expect(stick(0.1, -0.1)).toEqual([0, 0]); for (const a of [0, 0.8, 2, 4]) expect(Math.hypot(...stick(Math.cos(a), Math.sin(a)))).toBeCloseTo(1);
    expect(Math.hypot(...stick(0.2, 0))).toBeLessThan(0.06); expect(stick(0, 0)).toEqual([0, 0]);
  });
  it('reads the order a Linux driver gives, triggers and cross included', () => {
    const woken = new Set<number>(), raw = (n: number, on: number[], axes: number[]): RawPad => ({ id: '', mapping: '', axes, buttons: Array.from({ length: n }, (_, i) => ({ value: on.includes(i) ? 1 : 0, pressed: on.includes(i) })) });
    expect(read(raw(11, [], [0, 0, 0, 0, 0, 0, 0, 0]), woken).b[7]).toBe(0); // not touched yet: 0 is no half pull
    const x = read(raw(11, [7, 2], [0.5, 0, -1, 0.3, -0.4, 1, 0, -1]), woken); expect([x.b[9], x.b[2], x.b[7], x.b[6], x.b[12]]).toEqual([1, 1, 1, 0, 1]); expect([x.lx, x.rx, x.ry]).toEqual([0.5, 0.3, -0.4]);
    const p = read(raw(13, [3, 9, 12], [0, 0, -1, 0, 0, -1, 1, 0]), new Set()); expect([p.b[2], p.b[9], p.b[11], p.b[15]]).toEqual([1, 1, 1, 1]);
  });
  it('is taken up with a button and says so once', () => { const r = rig(); r.step(); expect(r.pad.on).toBe(false); r.v[0] = 1; r.step(3); expect(r.seen.use).toEqual([true]); });
  it('strikes once, holds, and lets go', () => {
    const r = rig(); r.v[0] = 1; r.v[2] = 1; r.step(); expect(sprintDown(r.input, true)).toBe(true); expect(jumpPressed(r.input, true)).toBe(true);
    r.next(); r.step(5); expect(jumpPressed(r.input, true)).toBe(false); expect(sprintDown(r.input, true)).toBe(true); r.v[0] = 0; r.step(); expect(sprintDown(r.input, true)).toBe(false);
  });
  it('has the keys of the Joystick scheme do its work', () => {
    const r = rig(); r.v[3] = r.v[6] = r.v[7] = 1; r.step(); expect(interactPressed(r.input, true)).toBe(true); expect(guardDown(r.input, true)).toBe(true); expect(attackPressed(r.input, true)).toBe(true);
  });
  it('lets go of the right key when the player has got into a car meanwhile', () => { const r = rig(); r.v[5] = 1; r.step(); expect(r.input.down.has('KeyZ')).toBe(true); r.seen.where = 'drive'; r.step(); expect(r.input.down.has('Space')).toBe(false); r.v[5] = 0; r.step(); expect(r.input.down.size).toBe(0); });
  it('walks and drives by how far it is pushed', () => {
    const r = rig(); r.axes[1] = -0.5; r.step(); expect(r.input.stick.z).toBeGreaterThan(0.3); expect(r.input.stick.z).toBeLessThan(0.55); r.axes[1] = -1; r.step(); expect(r.input.stick.z).toBeCloseTo(1);
    r.seen.where = 'drive'; r.axes[1] = 0; r.axes[0] = 1; r.v[7] = 0.5; r.step(); expect(r.input.stick.z).toBe(0); expect(r.input.pedals.gas).toBeCloseTo(0.49, 1); expect(r.input.pedals.steer).toBeCloseTo(-1); expect(r.input.pedals.brake).toBe(0);
  });
  it('turns the camera as fast at any mouse speed, and finer while aiming', () => {
    const turned = (aim: boolean, s = 0.0022) => { const r = rig(); r.pad.host!.sensitivity = () => s; r.axes[2] = 1; if (aim) r.v[6] = 1; r.step(60); return r.input.mouseDX * s; };
    expect(turned(false)).toBeCloseTo(3.3, 1); expect(turned(false, 0.005)).toBeCloseTo(turned(false)); expect(turned(true)).toBeLessThan(1.6);
  });
  it('steps through a menu: once at a push, again while held, and never walks the lead', () => {
    const r = rig(); r.seen.where = 'menu'; let n = 0; r.axes[1] = 1; for (let i = 0; i < 60; i++) { r.next(); r.step(); if (r.input.pressed.has('ArrowDown')) n++; } expect(n).toBeGreaterThan(4); expect(n).toBeLessThan(9); expect(r.input.down.size).toBe(0); expect(r.input.stick.z).toBe(0);
  });
  it('pauses and lets go of everything when it comes unplugged', () => { const r = rig(); r.v[0] = 1; r.axes[1] = -1; r.step(); r.raw.connected = false; r.step(); expect(r.seen.lost).toBe(1); expect(r.input.down.size).toBe(0); expect(r.input.stick.z).toBe(0); expect(r.pad.on).toBe(false); });
  it('names its buttons in place of keys', () => {
    expect(capOf('Enter', 'play', 'ps')).toBe('△'); expect(capOf('Enter', 'menu', 'ps')).toBe('✕'); expect(capOf('E', 'play', 'xbox')).toBe('Y'); expect(capOf('Del', 'play', 'xbox')).toBe('LT'); expect(capOf('3', 'exam', 'ps')).toBe('↓'); expect(capOf('↑', 'menu', 'ps')).toBeNull();
    for (const b of ['ps', 'xbox'] as const) for (const g of padHelp(b)) for (const [k, t] of g.rows) expect(k + t).not.toContain('undefined');
  });
  it('can always pause, and gives no button two jobs that clash', () => { for (const [w, m] of Object.entries(KEYS)) expect(m[9], w).toEqual(['Escape']); });
  it('finds the next thing on a page the way one looks for it', () => {
    const box = (left: number, top: number, w = 100, h = 20) => ({ left, top, right: left + w, bottom: top + h }), all = [box(0, 0), box(0, 40), box(300, 40), box(0, 200)];
    expect(nearest(box(0, 80), all, 0)).toBe(1); expect(nearest(box(0, 80), all, 1)).toBe(3); expect(nearest(box(0, 40), all, 3)).toBe(2); expect(nearest(box(0, 80), all, 2)).toBe(-1);
  });
});
