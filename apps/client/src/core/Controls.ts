/**
 * The two control schemes, as one mapping layer.
 *
 * Mouse scheme (default): WASD + pointer-lock mouse, exactly as before.
 * Joystick (`arrows` in the code and in saved settings): the San Andreas classic cluster for keyboard-only play —
 * arrows move, Ctrl attacks, Del aims, End jumps, PgDn crouches, right
 * Shift sprints, Enter interacts, PgUp changes camera, Home swaps weapon,
 * Insert is the Q action (kick / heavy / reload), and , . (or numpad 4/6)
 * turn the camera, ; / (or numpad 8/2) tilt it, , and . together put it
 * back behind you.
 *
 * The mouse bindings stay live in arrow mode (they cost nothing and a
 * stray click still works); the arrow bindings are inert in mouse mode,
 * so the default scheme behaves exactly as it always has.
 */
export interface KeyState {
  isDown(code: string): boolean;
  wasPressed(code: string): boolean;
  mouseDown: boolean[];
  mousePressed: boolean[];
}

const clampAxis = (v: number) => Math.max(-1, Math.min(1, v));
const axis = (s: KeyState, neg: string, pos: string) => (s.isDown(pos) ? 1 : 0) - (s.isDown(neg) ? 1 : 0);

/** Strafe axis: A/D, plus Left/Right arrows in arrow mode. */
export const moveX = (s: KeyState, arrows: boolean) =>
  clampAxis(axis(s, 'KeyA', 'KeyD') + (arrows ? axis(s, 'ArrowLeft', 'ArrowRight') : 0));
/** Forward axis: W/S, plus Up/Down arrows in arrow mode. */
export const moveZ = (s: KeyState, arrows: boolean) =>
  clampAxis(axis(s, 'KeyS', 'KeyW') + (arrows ? axis(s, 'ArrowDown', 'ArrowUp') : 0));

/** Attack/fire edge: left mouse, or Ctrl in arrow mode. */
export const attackPressed = (s: KeyState, arrows: boolean) =>
  !!s.mousePressed[0] || (arrows && (s.wasPressed('ControlLeft') || s.wasPressed('ControlRight')));
/** Aim / square-up held: right mouse or R; Del in arrow mode. */
/** Square-up held: right mouse; Del in arrow mode (R aims the pistol but does not square up). */
export const guardDown = (s: KeyState, arrows: boolean) =>
  !!s.mouseDown[2] || (arrows && s.isDown('Delete'));
export const aimDown = (s: KeyState, arrows: boolean) =>
  !!s.mouseDown[2] || s.isDown('KeyR') || (arrows && s.isDown('Delete'));
/** The Q action (kick, heavy swing, reload): Q, or Insert in arrow mode. */
export const qPressed = (s: KeyState, arrows: boolean) =>
  s.wasPressed('KeyQ') || (arrows && s.wasPressed('Insert'));
/** Jump/vault/dodge/block key edge: Space, or End in arrow mode. */
export const jumpPressed = (s: KeyState, arrows: boolean) =>
  s.wasPressed('Space') || (arrows && s.wasPressed('End'));
export const jumpDown = (s: KeyState, arrows: boolean) =>
  s.isDown('Space') || (arrows && s.isDown('End'));
/** Crouch/roll edge: C, or PgDn in arrow mode. */
export const crouchPressed = (s: KeyState, arrows: boolean) =>
  s.wasPressed('KeyC') || (arrows && s.wasPressed('PageDown'));
/** Sprint held: left Shift; right Shift too in arrow mode. */
export const sprintDown = (s: KeyState, arrows: boolean) =>
  s.isDown('ShiftLeft') || (arrows && s.isDown('ShiftRight'));
/** Interact edge: E, or Enter in arrow mode. */
export const interactPressed = (s: KeyState, arrows: boolean) =>
  s.wasPressed('KeyE') || (arrows && (s.wasPressed('Enter') || s.wasPressed('NumpadEnter')));
/** Use-vehicle edge (enter/leave): F, or Enter in arrow mode. */
export const usePressed = (s: KeyState, arrows: boolean) =>
  s.wasPressed('KeyF') || (arrows && (s.wasPressed('Enter') || s.wasPressed('NumpadEnter')));
/** Camera-distance/view edge: V, or PgUp in arrow mode. */
export const cameraPressed = (s: KeyState, arrows: boolean) =>
  s.wasPressed('KeyV') || (arrows && s.wasPressed('PageUp'));
/** Weapon-swap edge: Home, arrow mode only (digits/wheel cover mouse mode). */
export const weaponSwapPressed = (s: KeyState, arrows: boolean) =>
  arrows && s.wasPressed('Home');
/** Camera turn axis, -1 left .. 1 right: , . or numpad 4/6, arrow mode only. */
export const cameraTurn = (s: KeyState, arrows: boolean) =>
  arrows ? clampAxis(axis(s, 'Comma', 'Period') + axis(s, 'Numpad4', 'Numpad6')) : 0;
/** Camera tilt axis, -1 up .. 1 down: ; / or numpad 8/2, arrow mode only. */
export const cameraTilt = (s: KeyState, arrows: boolean) =>
  arrows ? clampAxis(axis(s, 'Semicolon', 'Slash') + axis(s, 'Numpad8', 'Numpad2')) : 0;
/** Camera back behind the player: both turn keys at once, arrow mode only. */
export const cameraBehind = (s: KeyState, arrows: boolean) =>
  arrows && s.isDown('Comma') && s.isDown('Period');

/** Keys whose browser default would scroll or jump the page while playing. */
export const PREVENT_DEFAULT = [
  'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'F1', 'F3',
  'Delete', 'PageUp', 'PageDown', 'Home', 'End', 'Insert',
  'Slash', // Firefox opens its search bar with it
];

/** A key that has to be held, so that a stray tap does nothing. Fires once for every `seconds` it stays down. */
export class Hold {
  private t = -1;
  constructor(readonly seconds = 1) {}
  /** `begin`: the key went down in this step. True in the step the time is up. */
  update(dt: number, begin: boolean, down: boolean): boolean {
    if (begin) this.t = 0; else if (!down) this.t = -1;
    if (this.t < 0 || !down) return false;
    this.t += dt; if (this.t < this.seconds - 1e-6) return false;
    this.t = 0; return true;
  }
}
