import * as C from './Controls';

/** Keyboard + mouse input with pointer lock. Query per frame; call endFrame() after update. */
export class Input {
  readonly down = new Set<string>();
  readonly pressed = new Set<string>();
  private released = new Set<string>();
  mouseDX = 0;
  mouseDY = 0;
  wheel = 0;
  mouseDown = [false, false, false];
  mousePressed = [false, false, false];
  locked = false;
  /** arrow-key scheme: no pointer lock, cluster keys act (see Controls.ts) */
  arrows = false;
  /** a gamepad's left stick (x right, z ahead, 0 to 1 long) and, at the wheel, its triggers and steering (left is positive). See Gamepad.ts */
  readonly stick = { x: 0, z: 0 };
  readonly pedals = { gas: 0, brake: 0, steer: 0 };
  /** the stick is only pushed a little: walk */
  get strolling() { const l = Math.hypot(this.stick.x, this.stick.z); return l > 0 && l < 0.6; }

  constructor(private el: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (C.PREVENT_DEFAULT.includes(e.code)) e.preventDefault();
      if (!this.down.has(e.code)) this.pressed.add(e.code);
      this.down.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.down.delete(e.code);
      this.released.add(e.code);
    });
    window.addEventListener('blur', () => this.down.clear());
    el.addEventListener('click', () => {
      if (!this.locked && !this.arrows) el.requestPointerLock?.();
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === el;
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.mouseDX += e.movementX;
      this.mouseDY += e.movementY;
    });
    window.addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      this.mouseDown[e.button] = true;
      this.mousePressed[e.button] = true;
    });
    window.addEventListener('mouseup', (e) => (this.mouseDown[e.button] = false));
    window.addEventListener('wheel', (e) => (this.wheel += Math.sign(e.deltaY)), { passive: true });
  }

  isDown(code: string) { return this.down.has(code); }
  wasPressed(code: string) { return this.pressed.has(code); }
  wasReleased(code: string) { return this.released.has(code); }
  /** Mark a press as handled so nothing else this step reacts to it. */
  consume(code: string) { this.pressed.delete(code); }
  axis(neg: string, pos: string) { return (this.isDown(pos) ? 1 : 0) - (this.isDown(neg) ? 1 : 0); }

  // scheme-aware actions (Controls.ts); mouse mode is unchanged behaviour
  moveX() { return Math.max(-1, Math.min(1, C.moveX(this, this.arrows) + this.stick.x)); }
  moveZ() { return Math.max(-1, Math.min(1, C.moveZ(this, this.arrows) + this.stick.z)); }
  attackPressed() { return C.attackPressed(this, this.arrows); }
  aimDown() { return C.aimDown(this, this.arrows); }
  guardDown() { return C.guardDown(this, this.arrows); }
  qPressed() { return C.qPressed(this, this.arrows); }
  jumpPressed() { return C.jumpPressed(this, this.arrows); }
  jumpDown() { return C.jumpDown(this, this.arrows); }
  crouchPressed() { return C.crouchPressed(this, this.arrows); }
  sprintDown() { return C.sprintDown(this, this.arrows); }
  interactPressed() { return C.interactPressed(this, this.arrows); }
  usePressed() { return C.usePressed(this, this.arrows); }
  cameraPressed() { return C.cameraPressed(this, this.arrows); }
  weaponSwapPressed() { return C.weaponSwapPressed(this, this.arrows); }
  cameraTurn() { return C.cameraTurn(this, this.arrows); }
  cameraBehind() { return C.cameraBehind(this, this.arrows); }
  cameraTilt() { return C.cameraTilt(this, this.arrows); }

  /** Clears one-shot key/mouse presses. Called after each fixed simulation step that consumed them. */
  endFrame() {
    this.pressed.clear();
    this.released.clear();
    this.mousePressed = [false, false, false];
  }

  /** Mouse movement is consumed by the camera once per rendered frame. */
  endRender() {
    this.mouseDX = this.mouseDY = this.wheel = 0;
  }
}
