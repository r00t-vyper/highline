/**
 * Centralized Zero-Allocation XInput / Standard Gamepad Input Manager
 *
 * - Seamless real-time auto-switching between 'keyboard_mouse' and 'controller'
 * - Radial deadzone left stick + dual-zone nonlinear right stick curve
 * - Disconnect/reconnect events for safe pause & toast handling
 * - Safe dual-rumble haptic actuator wrapper
 * - Frame-bleed / button-release consumption guards (`consumeButton`)
 */

export type InputDeviceMode = 'keyboard_mouse' | 'controller';
export type InputModeOverride = 'auto' | 'controller' | 'keyboard_mouse';
export type HoldToggleMode = 'toggle' | 'hold';

export interface ControllerSettings {
  inputModeOverride: InputModeOverride;
  leftDeadzone: number; // 0.05..0.35
  rightDeadzone: number; // 0.05..0.35
  lookSensX: number; // 0.3..3.0
  lookSensY: number; // 0.3..3.0
  adsSensMult: number; // 0.25..1.0
  invertY: boolean;
  sprintMode: HoldToggleMode;
  leanMode: HoldToggleMode;
  aimSlowdown: boolean;
  vibration: boolean;
}

export const DEFAULT_CONTROLLER_SETTINGS: ControllerSettings = {
  inputModeOverride: 'auto',
  leftDeadzone: 0.14,
  rightDeadzone: 0.12,
  lookSensX: 1.25,
  lookSensY: 1.0,
  adsSensMult: 0.52,
  invertY: false,
  sprintMode: 'toggle',
  leanMode: 'hold',
  aimSlowdown: true,
  vibration: true,
};

/** Standard W3C / XInput button indices */
export const XBOX_BTN = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  LB: 4,
  RB: 5,
  LT: 6,
  RT: 7,
  BACK: 8,
  START: 9,
  L3: 10,
  R3: 11,
  DPAD_UP: 12,
  DPAD_DOWN: 13,
  DPAD_LEFT: 14,
  DPAD_RIGHT: 15,
} as const;

export type XboxButtonIndex = (typeof XBOX_BTN)[keyof typeof XBOX_BTN];

export interface RadialStickOut {
  x: number;
  y: number;
  mag: number;
}

/**
 * Pure radial deadzone mapping with smooth 0..1 rescaling (zero allocations when `out` is reused).
 */
export function applyRadialDeadzone(
  rawX: number,
  rawY: number,
  deadzone: number,
  out: RadialStickOut = { x: 0, y: 0, mag: 0 },
): RadialStickOut {
  const dz = Math.max(0.02, Math.min(0.45, deadzone));
  const mag = Math.hypot(rawX, rawY);
  if (mag <= dz || !Number.isFinite(mag)) {
    out.x = 0;
    out.y = 0;
    out.mag = 0;
    return out;
  }
  const scaled = Math.min(1, (mag - dz) / (1 - dz));
  const inv = scaled / mag;
  out.x = rawX * inv;
  out.y = rawY * inv;
  out.mag = scaled;
  return out;
}

/**
 * Dual-zone nonlinear look response curve:
 * - Inner precision zone (0..0.78): gentle cubic-blend micro-aiming
 * - Outer turn-boost zone (0.78..1.0): crisp ramped turn acceleration for 180° turns
 */
export function applyDualZoneLookCurve(
  rawX: number,
  rawY: number,
  deadzone: number,
  sensX: number,
  sensY: number,
  adsMult: number,
  isAiming: boolean,
  invertY: boolean,
  out: RadialStickOut = { x: 0, y: 0, mag: 0 },
): RadialStickOut {
  applyRadialDeadzone(rawX, rawY, deadzone, out);
  if (out.mag <= 0) return out;
  const m = out.mag;
  let curved: number;
  if (m < 0.78) {
    const t = m / 0.78;
    curved = (0.38 * t + 0.62 * t * t) * 0.72;
  } else {
    const boost = (m - 0.78) / 0.22;
    curved = 0.72 + boost * boost * 0.92;
  }
  const mult = isAiming ? adsMult : 1.0;
  const ratio = curved / m;
  out.x = out.x * ratio * sensX * mult;
  out.y = out.y * ratio * sensY * mult * (invertY ? -1 : 1);
  out.mag = curved;
  return out;
}

/** Decides auto-switch mode cleanly without stick drift stealing focus. */
export function shouldSwitchToController(
  anyButtonPressed: boolean,
  ltValue: number,
  rtValue: number,
  lsMag: number,
  rsMag: number,
): boolean {
  return anyButtonPressed || ltValue > 0.15 || rtValue > 0.15 || lsMag > 0.20 || rsMag > 0.20;
}

const MAX_BTNS = 16;

export interface GamepadSnapshot {
  connected: boolean;
  activeMode: InputDeviceMode;
  gamepadName: string;
  lsX: number;
  lsY: number;
  rsX: number;
  rsY: number;
  lt: number;
  rt: number;
  /** 1 = just pressed, 0 = unchanged/held */
  buttons: Uint8Array;
  pressed: Uint8Array;
  released: Uint8Array;
  consumed: Uint8Array;
  inputConsumedThisFrame: boolean;
}

type ModeListener = (mode: InputDeviceMode, connected: boolean) => void;
type ConnectionListener = (connected: boolean, id: string) => void;

export class ControllerInputManager {
  private settings: ControllerSettings = { ...DEFAULT_CONTROLLER_SETTINGS };
  private activeMode: InputDeviceMode = 'keyboard_mouse';
  private activePadIndex = -1;
  private connected = false;
  private gamepadName = '';
  private lastMouseX = Number.NaN;
  private lastMouseY = Number.NaN;

  // Reusable zero-alloc buffers
  private readonly buttons = new Uint8Array(MAX_BTNS);
  private readonly prevButtons = new Uint8Array(MAX_BTNS);
  private readonly pressed = new Uint8Array(MAX_BTNS);
  private readonly released = new Uint8Array(MAX_BTNS);
  private readonly consumed = new Uint8Array(MAX_BTNS);
  private readonly lsTmp: RadialStickOut = { x: 0, y: 0, mag: 0 };
  private readonly rsTmp: RadialStickOut = { x: 0, y: 0, mag: 0 };
  private readonly lookTmp: RadialStickOut = { x: 0, y: 0, mag: 0 };

  // Repeat timers for menu navigation
  private navRepeatTimer = 0;
  private navLastDir = 0; // bitmask 1=U,2=D,4=L,8=R
  private navHeldSec = 0;

  private readonly modeListeners = new Set<ModeListener>();
  private readonly connListeners = new Set<ConnectionListener>();

  readonly snapshot: GamepadSnapshot = {
    connected: false,
    activeMode: 'keyboard_mouse',
    gamepadName: '',
    lsX: 0,
    lsY: 0,
    rsX: 0,
    rsY: 0,
    lt: 0,
    rt: 0,
    buttons: this.buttons,
    pressed: this.pressed,
    released: this.released,
    consumed: this.consumed,
    inputConsumedThisFrame: false,
  };

  private attached = false;
  private readonly onPadConnected = (e: GamepadEvent): void => {
    this.activePadIndex = e.gamepad.index;
    this.connected = true;
    this.gamepadName = e.gamepad.id || 'XInput Controller';
    this.snapshot.connected = true;
    this.snapshot.gamepadName = this.gamepadName;
    for (const cb of this.connListeners) cb(true, this.gamepadName);
    this.notifyMode();
  };

  private readonly onPadDisconnected = (e: GamepadEvent): void => {
    if (e.gamepad.index === this.activePadIndex || !this.findFirstGamepad()) {
      this.connected = false;
      this.activePadIndex = -1;
      this.buttons.fill(0);
      this.prevButtons.fill(0);
      this.pressed.fill(0);
      this.released.fill(0);
      this.consumed.fill(0);
      this.snapshot.connected = false;
      this.snapshot.lsX = 0;
      this.snapshot.lsY = 0;
      this.snapshot.rsX = 0;
      this.snapshot.rsY = 0;
      this.snapshot.lt = 0;
      this.snapshot.rt = 0;
      for (const cb of this.connListeners) cb(false, e.gamepad.id || 'Controller');
      if (this.settings.inputModeOverride === 'auto' && this.activeMode === 'controller') {
        this.setActiveMode('keyboard_mouse');
      } else {
        this.notifyMode();
      }
    }
  };

  private readonly onKeyInput = (): void => {
    if (this.settings.inputModeOverride === 'auto' && this.activeMode !== 'keyboard_mouse') {
      this.setActiveMode('keyboard_mouse');
    }
  };

  private readonly onMouseBtn = (): void => {
    if (this.settings.inputModeOverride === 'auto' && this.activeMode !== 'keyboard_mouse') {
      this.setActiveMode('keyboard_mouse');
    }
  };

  private readonly onMouseMove = (e: MouseEvent): void => {
    if (this.settings.inputModeOverride !== 'auto') return;
    const dx = Number.isFinite(this.lastMouseX) ? e.clientX - this.lastMouseX : 0;
    const dy = Number.isFinite(this.lastMouseY) ? e.clientY - this.lastMouseY : 0;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
    const moved = Math.hypot(e.movementX || dx, e.movementY || dy);
    if (moved > 6 && this.activeMode !== 'keyboard_mouse') {
      this.setActiveMode('keyboard_mouse');
    }
  };

  attach(): void {
    if (this.attached || typeof window === 'undefined') return;
    this.attached = true;
    window.addEventListener('gamepadconnected', this.onPadConnected);
    window.addEventListener('gamepaddisconnected', this.onPadDisconnected);
    window.addEventListener('keydown', this.onKeyInput, true);
    window.addEventListener('mousedown', this.onMouseBtn, true);
    window.addEventListener('wheel', this.onMouseBtn, { passive: true, capture: true });
    window.addEventListener('mousemove', this.onMouseMove, { passive: true, capture: true });
  }

  detach(): void {
    if (!this.attached || typeof window === 'undefined') return;
    this.attached = false;
    window.removeEventListener('gamepadconnected', this.onPadConnected);
    window.removeEventListener('gamepaddisconnected', this.onPadDisconnected);
    window.removeEventListener('keydown', this.onKeyInput, true);
    window.removeEventListener('mousedown', this.onMouseBtn, true);
    window.removeEventListener('wheel', this.onMouseBtn, true);
    window.removeEventListener('mousemove', this.onMouseMove, true);
  }

  setSettings(patch: Partial<ControllerSettings>): void {
    this.settings = { ...this.settings, ...patch };
    if (this.settings.inputModeOverride === 'controller') {
      this.setActiveMode('controller');
    } else if (this.settings.inputModeOverride === 'keyboard_mouse') {
      this.setActiveMode('keyboard_mouse');
    }
  }

  getSettings(): ControllerSettings {
    return this.settings;
  }

  getActiveMode(): InputDeviceMode {
    return this.activeMode;
  }

  isConnected(): boolean {
    return this.connected;
  }

  onModeChange(cb: ModeListener): () => void {
    this.modeListeners.add(cb);
    cb(this.activeMode, this.connected);
    return () => this.modeListeners.delete(cb);
  }

  onConnectionChange(cb: ConnectionListener): () => void {
    this.connListeners.add(cb);
    return () => this.connListeners.delete(cb);
  }

  private setActiveMode(mode: InputDeviceMode): void {
    if (this.activeMode === mode) return;
    this.activeMode = mode;
    this.snapshot.activeMode = mode;
    this.notifyMode();
  }

  private notifyMode(): void {
    for (const cb of this.modeListeners) cb(this.activeMode, this.connected);
  }

  private findFirstGamepad(): Gamepad | null {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return null;
    const pads = navigator.getGamepads();
    if (!pads) return null;
    if (this.activePadIndex >= 0 && pads[this.activePadIndex]?.connected) {
      return pads[this.activePadIndex];
    }
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (p && p.connected) {
        this.activePadIndex = p.index;
        return p;
      }
    }
    return null;
  }

  /** Zero-allocation per-frame poll. Call once per animation frame. */
  poll(): GamepadSnapshot {
    this.snapshot.inputConsumedThisFrame = false;
    this.prevButtons.set(this.buttons);
    this.pressed.fill(0);
    this.released.fill(0);

    const pad = this.findFirstGamepad();
    if (!pad) {
      if (this.connected) {
        this.connected = false;
        this.snapshot.connected = false;
        this.notifyMode();
      }
      this.buttons.fill(0);
      this.snapshot.lsX = 0;
      this.snapshot.lsY = 0;
      this.snapshot.rsX = 0;
      this.snapshot.rsY = 0;
      this.snapshot.lt = 0;
      this.snapshot.rt = 0;
      return this.snapshot;
    }

    if (!this.connected) {
      this.connected = true;
      this.gamepadName = pad.id || 'XInput Controller';
      this.snapshot.connected = true;
      this.snapshot.gamepadName = this.gamepadName;
      this.notifyMode();
    }

    const rawBtns = pad.buttons;
    let anyPressed = false;
    for (let i = 0; i < MAX_BTNS; i++) {
      const b = rawBtns[i];
      const down = b ? (b.pressed || b.value > 0.5 ? 1 : 0) : 0;
      this.buttons[i] = down;
      if (down && !this.prevButtons[i]) {
        this.pressed[i] = 1;
        anyPressed = true;
      } else if (!down && this.prevButtons[i]) {
        this.released[i] = 1;
        this.consumed[i] = 0;
      }
    }

    const lt = rawBtns[XBOX_BTN.LT] ? rawBtns[XBOX_BTN.LT].value : 0;
    const rt = rawBtns[XBOX_BTN.RT] ? rawBtns[XBOX_BTN.RT].value : 0;
    this.snapshot.lt = lt;
    this.snapshot.rt = rt;

    const rawLsX = pad.axes[0] ?? 0;
    const rawLsY = pad.axes[1] ?? 0;
    const rawRsX = pad.axes[2] ?? 0;
    const rawRsY = pad.axes[3] ?? 0;

    applyRadialDeadzone(rawLsX, rawLsY, this.settings.leftDeadzone, this.lsTmp);
    applyRadialDeadzone(rawRsX, rawRsY, this.settings.rightDeadzone, this.rsTmp);
    this.snapshot.lsX = this.lsTmp.x;
    this.snapshot.lsY = this.lsTmp.y;
    this.snapshot.rsX = this.rsTmp.x;
    this.snapshot.rsY = this.rsTmp.y;

    if (
      this.settings.inputModeOverride === 'auto' &&
      this.activeMode !== 'controller' &&
      shouldSwitchToController(anyPressed, lt, rt, Math.hypot(rawLsX, rawLsY), Math.hypot(rawRsX, rawRsY))
    ) {
      this.setActiveMode('controller');
    }

    return this.snapshot;
  }

  /** Computes scaled dual-zone look output reusing internal scratch object (zero alloc). */
  getLookDelta(isAiming: boolean): RadialStickOut {
    const pad = this.findFirstGamepad();
    if (!pad || this.activeMode !== 'controller') {
      this.lookTmp.x = 0;
      this.lookTmp.y = 0;
      this.lookTmp.mag = 0;
      return this.lookTmp;
    }
    return applyDualZoneLookCurve(
      pad.axes[2] ?? 0,
      pad.axes[3] ?? 0,
      this.settings.rightDeadzone,
      this.settings.lookSensX,
      this.settings.lookSensY,
      this.settings.adsSensMult,
      isAiming,
      this.settings.invertY,
      this.lookTmp,
    );
  }

  /** Marks a button consumed so closing a modal with B never leaks into crouching/shooting! */
  consumeButton(btn: XboxButtonIndex): void {
    this.consumed[btn] = 1;
    this.snapshot.inputConsumedThisFrame = true;
  }

  /** Consumes all currently held buttons (use on modal open/close transitions). */
  consumeAllHeld(): void {
    for (let i = 0; i < MAX_BTNS; i++) {
      if (this.buttons[i]) this.consumed[i] = 1;
    }
    this.snapshot.inputConsumedThisFrame = true;
  }

  isDown(btn: XboxButtonIndex): boolean {
    return this.buttons[btn] === 1 && this.consumed[btn] === 0;
  }

  justPressed(btn: XboxButtonIndex): boolean {
    return this.pressed[btn] === 1 && this.consumed[btn] === 0;
  }

  /** D-pad + Left-stick menu direction with repeat delay (returns 'up'|'down'|'left'|'right'|null). */
  pollMenuNavDirection(dt: number): 'up' | 'down' | 'left' | 'right' | null {
    const up = this.buttons[XBOX_BTN.DPAD_UP] === 1 || this.snapshot.lsY < -0.58;
    const down = this.buttons[XBOX_BTN.DPAD_DOWN] === 1 || this.snapshot.lsY > 0.58;
    const left = this.buttons[XBOX_BTN.DPAD_LEFT] === 1 || this.snapshot.lsX < -0.58;
    const right = this.buttons[XBOX_BTN.DPAD_RIGHT] === 1 || this.snapshot.lsX > 0.58;
    const mask = (up ? 1 : 0) | (down ? 2 : 0) | (left ? 4 : 0) | (right ? 8 : 0);
    if (mask === 0) {
      this.navLastDir = 0;
      this.navRepeatTimer = 0;
      this.navHeldSec = 0;
      return null;
    }
    const dirName = up ? 'up' : down ? 'down' : left ? 'left' : 'right';
    if (mask !== this.navLastDir) {
      this.navLastDir = mask;
      this.navHeldSec = 0;
      this.navRepeatTimer = 0.28;
      return dirName;
    }
    this.navHeldSec += dt;
    this.navRepeatTimer -= dt;
    if (this.navRepeatTimer <= 0) {
      this.navRepeatTimer = this.navHeldSec > 0.9 ? 0.065 : 0.11;
      return dirName;
    }
    return null;
  }

  /** Safe dual-rumble haptic cue gated by Vibration setting & active controller mode. */
  triggerRumble(strongMagnitude: number, weakMagnitude: number, durationMs: number): void {
    if (!this.settings.vibration || this.activeMode !== 'controller') return;
    const pad = this.findFirstGamepad() as
      | (Gamepad & {
          vibrationActuator?: {
            playEffect?: (type: string, params: Record<string, number>) => Promise<unknown>;
          };
        })
      | null;
    const act = pad?.vibrationActuator;
    if (!act || typeof act.playEffect !== 'function') return;
    try {
      void act.playEffect('dual-rumble', {
        startDelay: 0,
        duration: Math.max(20, Math.min(600, Math.round(durationMs))),
        weakMagnitude: Math.max(0, Math.min(1, weakMagnitude)),
        strongMagnitude: Math.max(0, Math.min(1, strongMagnitude)),
      });
    } catch {
      // Unsupported actuator in headless/browser environments
    }
  }
}

export const sharedControllerInput = new ControllerInputManager();
