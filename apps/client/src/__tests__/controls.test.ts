import { describe, it, expect } from 'vitest';
import * as C from '../core/Controls';
import { Settings, sanitize, DEFAULTS } from '../core/Settings';

const state = (down: string[] = [], pressed: string[] = [], mouseDown = [false, false, false], mousePressed = [false, false, false]) => ({
  isDown: (k: string) => down.includes(k),
  wasPressed: (k: string) => pressed.includes(k),
  mouseDown, mousePressed,
});

describe('arrow-key scheme mapping', () => {
  it('is off by default and persists like other settings', () => {
    expect(DEFAULTS.arrows).toBe(false);
    expect(sanitize({ arrows: 'yes' }).arrows).toBe(false);
    const m = new Map<string, string>(), st = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    new Settings(st).set({ arrows: true });
    expect(new Settings(st).get('arrows')).toBe(true);
  });

  it('leaves the mouse scheme exactly as it was', () => {
    const s = state(['ArrowUp', 'ArrowRight', 'Delete', 'ShiftRight'], ['ControlLeft', 'End', 'PageDown', 'Enter', 'PageUp', 'Home', 'Insert']);
    expect(C.moveX(s, false)).toBe(0); expect(C.moveZ(s, false)).toBe(0);
    expect(C.attackPressed(s, false)).toBe(false);
    expect(C.aimDown(s, false)).toBe(false); expect(C.guardDown(s, false)).toBe(false);
    expect(C.jumpPressed(s, false)).toBe(false); expect(C.crouchPressed(s, false)).toBe(false);
    expect(C.sprintDown(s, false)).toBe(false);
    expect(C.interactPressed(s, false)).toBe(false); expect(C.usePressed(s, false)).toBe(false);
    expect(C.cameraPressed(s, false)).toBe(false); expect(C.weaponSwapPressed(s, false)).toBe(false);
    expect(C.qPressed(s, false)).toBe(false);
    expect(C.cameraTurn(state(['Period']), false)).toBe(0);
    // and the old bindings still work in mouse mode
    expect(C.moveZ(state(['KeyW']), false)).toBe(1);
    expect(C.attackPressed(state([], [], [false], [true]), false)).toBe(true);
    expect(C.aimDown(state(['KeyR']), false)).toBe(true);
    expect(C.guardDown(state(['KeyR']), false)).toBe(false); // R aims, it does not square up
    expect(C.sprintDown(state(['ShiftLeft']), false)).toBe(true);
  });

  it('moves with the arrows and clamps combined axes', () => {
    expect(C.moveZ(state(['ArrowUp']), true)).toBe(1);
    expect(C.moveZ(state(['ArrowDown']), true)).toBe(-1);
    expect(C.moveX(state(['ArrowLeft']), true)).toBe(-1);
    expect(C.moveX(state(['ArrowRight', 'KeyD']), true)).toBe(1);
    expect(C.moveZ(state(['ArrowUp', 'KeyS']), true)).toBe(0);
  });

  it('attacks with Ctrl and aims with Del', () => {
    expect(C.attackPressed(state([], ['ControlLeft']), true)).toBe(true);
    expect(C.attackPressed(state([], ['ControlRight']), true)).toBe(true);
    expect(C.attackPressed(state(['ControlLeft']), true)).toBe(false); // edge, not held
    expect(C.aimDown(state(['Delete']), true)).toBe(true);
    expect(C.guardDown(state(['Delete']), true)).toBe(true);
  });

  it('maps the rest of the cluster', () => {
    expect(C.jumpPressed(state([], ['End']), true)).toBe(true);
    expect(C.jumpDown(state(['End']), true)).toBe(true);
    expect(C.crouchPressed(state([], ['PageDown']), true)).toBe(true);
    expect(C.sprintDown(state(['ShiftRight']), true)).toBe(true);
    expect(C.interactPressed(state([], ['Enter']), true)).toBe(true);
    expect(C.usePressed(state([], ['NumpadEnter']), true)).toBe(true);
    expect(C.cameraPressed(state([], ['PageUp']), true)).toBe(true);
    expect(C.weaponSwapPressed(state([], ['Home']), true)).toBe(true);
    expect(C.qPressed(state([], ['Insert']), true)).toBe(true);
  });

  it('turns and tilts the camera from the keyboard', () => {
    expect(C.cameraTurn(state(['Comma']), true)).toBe(-1);
    expect(C.cameraTurn(state(['Period']), true)).toBe(1);
    expect(C.cameraTurn(state(['Numpad4']), true)).toBe(-1);
    expect(C.cameraTurn(state(['Numpad6', 'Period']), true)).toBe(1);
    expect(C.cameraTilt(state(['Numpad8']), true)).toBe(-1);
    expect(C.cameraTilt(state(['Numpad2']), true)).toBe(1);
    expect(C.cameraTilt(state(['Semicolon']), true)).toBe(-1); expect(C.cameraTilt(state(['Slash']), true)).toBe(1); expect(C.cameraTilt(state(['Slash']), false)).toBe(0);
    expect(C.cameraBehind(state(['Comma', 'Period']), true)).toBe(true); expect(C.cameraBehind(state(['Comma']), true)).toBe(false); expect(C.cameraBehind(state(['Comma', 'Period']), false)).toBe(false);
  });

  it('prevents browser defaults for the cluster keys, but never Ctrl', () => {
    for (const k of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Delete', 'PageUp', 'PageDown', 'Home', 'End', 'Insert', 'Space'])
      expect(C.PREVENT_DEFAULT).toContain(k);
    expect(C.PREVENT_DEFAULT).not.toContain('ControlLeft');
    expect(C.PREVENT_DEFAULT).not.toContain('ControlRight');
  });
});

describe('a key that has to be held', () => {
  const run = (steps: number, h = new C.Hold(1), begin = true) => { let n = 0; for (let i = 0; i < steps; i++) if (h.update(1 / 60, begin && i === 0, true)) n++; return n; };
  it('does nothing for a tap, however often', () => {
    const h = new C.Hold(1); let n = 0;
    for (let k = 0; k < 10; k++) { n += run(20, h); if (h.update(1 / 60, false, false)) n++; }
    expect(n).toBe(0);
  });
  it('fires once a second while it stays down', () => { expect(run(59)).toBe(0); expect(run(60)).toBe(1); expect(run(185)).toBe(3); });
  it('needs a fresh press', () => { expect(run(200, new C.Hold(1), false)).toBe(0); });
});
