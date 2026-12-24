// Keyboard and mouse state with per-frame edge detection.
// Keys are tracked by KeyboardEvent.code so the layout doesn't matter. A gamepad (input/gamepad.js) is polled each frame and counts as
// keys held and tapped in the same sets, plus analogue amounts for the stick and triggers, so the rest of the game reads one thing.

import { KEYS_EVENT, isBindings, keyStorage, loadBindings, makeKeyMap, translate } from '../input/keyMap.ts';
import { PadController, padStatus, DEFAULT_PAD_PARAMS } from '../input/gamepad.ts';

/** What the pad asks the game to do this frame. */
export interface PadState {
  start: boolean;
  select: boolean;
  radial: unknown;
}

const NO_PAD: PadState = { start: false, select: false, radial: null };

/** What the game is doing, which decides what the pad's buttons mean (input/gamepad.js). */
export interface PadContext {
  mode: 'foot' | 'ride' | 'menu' | 'paused';
  menu?: string;
  seat?: unknown;
  gear?: number | null;
  gears?: number;
  bucketOpen?: boolean;
}

type InputEvent = 'lockchange' | 'firstinteraction' | 'padchange';
type Listener = (value?: unknown) => void;

export class Input {
  element: HTMLElement;
  down: Set<string>;
  pressed: Set<string>;
  released: Set<string>;
  mouseDX: number;
  mouseDY: number;
  wheelSteps: number;
  mouseButtonsPressed: Set<number>;
  mouseButtonsDown: Set<number>;
  pointerLocked: boolean;
  listeners: Record<InputEvent, Listener[]>;
  lockWaiters: Array<(locked: boolean) => void>;
  hadInteraction: boolean;
  padParams: typeof DEFAULT_PAD_PARAMS;
  pad: PadController;
  padDown: Set<string>;
  padTaps: Set<string>;
  padMove: { x: number, y: number, mag: number };
  padSteer: number;
  padTrigger: { throttle: number, brake: number };
  padState: PadState;
  usingPad: boolean;
  padPlaying: boolean;
  keyMap: ReturnType<typeof makeKeyMap>;

  constructor(element: HTMLElement) {
    this.element = element;
    this.down = new Set();
    this.pressed = new Set();
    this.released = new Set();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.wheelSteps = 0;
    this.mouseButtonsPressed = new Set();
    this.mouseButtonsDown = new Set();
    this.pointerLocked = false;
    this.listeners = { lockchange: [], firstinteraction: [], padchange: [] };
    this.lockWaiters = []; // each asking for the pointer, told when the browser has given it or not (requestPointerLock)
    this.hadInteraction = false;

    // The gamepad: its keys are in `down` too, and `padDown` says which of them came from it (a trigger is an amount, not a key).
    this.padParams = { ...DEFAULT_PAD_PARAMS };
    this.pad = new PadController(this.padParams);
    this.padDown = new Set();
    this.padTaps = new Set();
    this.padMove = { x: 0, y: 0, mag: 0 };
    this.padSteer = 0;
    this.padTrigger = { throttle: 0, brake: 0 };
    this.padState = NO_PAD;
    this.usingPad = false; // the pad was the last thing touched, so prompts name its buttons
    this.padPlaying = false; // started from the pad: no pointer lock to say the game has the mouse
    window.addEventListener?.('gamepadconnected', () => this.listeners.padchange.forEach((fn) => fn(this.padNames())));
    window.addEventListener?.('gamepaddisconnected', () => this.listeners.padchange.forEach((fn) => fn(this.padNames())));

    // Remapped keys (input/keyMap.js): the player's own keys stand in for the game's codes, read from the browser's storage and
    // changed from the key editor on the pause card, which says so with an event.
    this.keyMap = makeKeyMap(loadBindings(keyStorage()));
    window.addEventListener?.(KEYS_EVENT, (e: Event) => {
      const detail = 'detail' in e ? e.detail : null; // the editor's bindings (start/keyEditor.ts), always from rebind
      this.keyMap = makeKeyMap(isBindings(detail) ? detail : {});
      this.down.clear();
    });
    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => this.onKeyUp(e));
    window.addEventListener('blur', () => {
      for (const code of [...this.down]) if (!this.padDown.has(code)) this.down.delete(code);
      this.mouseButtonsDown.clear();
    });
    document.addEventListener('mousemove', (e) => {
      if (!this.pointerLocked) return;
      if (e.movementX || e.movementY) this.usingPad = false;
      this.mouseDX += e.movementX;
      this.mouseDY += e.movementY;
    });
    document.addEventListener('mousedown', (e) => {
      this.noteInteraction();
      this.usingPad = false;
      if (!this.pointerLocked) return;
      this.mouseButtonsPressed.add(e.button);
      this.mouseButtonsDown.add(e.button);
      // Middle-click would otherwise start autoscroll in some browsers.
      if (e.button === 1) e.preventDefault();
    });
    document.addEventListener('mouseup', (e) => this.mouseButtonsDown.delete(e.button));
    document.addEventListener(
      'wheel',
      (e) => {
        if (!this.pointerLocked) return;
        e.preventDefault();
        // One notch is one step regardless of the device's delta scale.
        this.wheelSteps += Math.sign(e.deltaY);
      },
      { passive: false },
    );
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.element;
      this.listeners.lockchange.forEach((fn) => fn(this.pointerLocked));
      this.lockSettled(this.pointerLocked);
    });
    document.addEventListener('pointerlockerror', () => this.lockSettled(false));
  }

  /** The ids of the gamepads the browser can see (it only lists one once a button has been pressed on it). */
  padNames(): string[] {
    const list = (typeof navigator !== 'undefined' && navigator.getGamepads?.()) || [];
    return [...list].filter((g): g is Gamepad => !!g && g.connected).map((g) => g.id);
  }

  padStatus(): ReturnType<typeof padStatus> {
    return padStatus(this.padNames());
  }

  /**
   * Reads the pad once a frame, before anything asks for a key. ctx = { mode: 'foot' | 'ride' | 'menu' | 'paused', menu, seat, gear, gears, bucketOpen }.
   * Returns { start, select, radial } for the game to act on.
   */
  poll(dt: number, ctx: PadContext): PadState {
    const list = (typeof navigator !== 'undefined' && navigator.getGamepads?.()) || [];
    const raw = [...list].find((g) => g && g.connected && g.buttons?.length >= 12) ?? null;
    const s = this.pad.update(raw, dt, ctx);
    // Keys the pad lets go of are released, keys it takes up are pressed, and its taps are down for this frame only.
    for (const code of this.padDown) {
      if (!s.held.has(code)) {
        this.padDown.delete(code);
        this.down.delete(code);
        this.released.add(code);
      }
    }
    for (const code of s.held) {
      if (this.padDown.has(code)) continue;
      this.padDown.add(code);
      if (!this.down.has(code)) this.pressed.add(code);
      this.down.add(code);
    }
    for (const code of this.padTaps) if (!this.padDown.has(code)) this.down.delete(code);
    this.padTaps.clear();
    for (const code of s.taps) {
      if (!this.down.has(code) || !this.padDown.has(code)) this.pressed.add(code);
      if (!this.down.has(code)) this.padTaps.add(code);
      this.down.add(code);
    }
    this.mouseDX += s.look.x;
    this.mouseDY += s.look.y;
    this.padMove = s.move;
    this.padSteer = s.steer;
    this.padTrigger = { throttle: s.throttle, brake: s.brake };
    this.padState = s.connected ? s : NO_PAD;
    const leaned = s.move.mag > 0 || s.steer !== 0 || s.look.x !== 0 || s.look.y !== 0;
    if (s.connected && (s.start || s.held.size || s.taps.length || leaned)) {
      this.noteInteraction();
      this.usingPad = true;
    }
    if (!s.connected) this.usingPad = false;
    return this.padState;
  }

  /** How far a pedal key is in: a trigger's amount if the pad is holding it, otherwise all the way or not at all. */
  amount(code: string): number {
    if (this.padDown.has(code)) {
      if (code === 'KeyW') return this.padTrigger.throttle;
      if (code === 'KeyS') return this.padTrigger.brake;
    }
    return this.down.has(code) ? 1 : 0;
  }

  /** Whether the pad, not the keyboard, is holding this key. */
  fromPad(code: string): boolean {
    return this.padDown.has(code);
  }

  /** -1 to 1, left positive: the stick if it is leaned, otherwise A and D. */
  steerAxis(): number {
    if (this.padSteer) return this.padSteer;
    return (this.down.has('KeyA') ? 1 : 0) - (this.down.has('KeyD') ? 1 : 0);
  }

  on(event: InputEvent, fn: Listener): void {
    this.listeners[event].push(fn);
  }

  noteInteraction(): void {
    if (this.hadInteraction) return;
    this.hadInteraction = true;
    this.listeners.firstinteraction.forEach((fn) => fn());
  }

  onKeyDown(e: KeyboardEvent): void {
    this.noteInteraction();
    this.usingPad = false;
    if (e.code === 'Tab' || e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    const code = translate(this.keyMap, e.code);
    if (!code) return;
    this.down.add(code);
    this.pressed.add(code);
  }

  onKeyUp(e: KeyboardEvent): void {
    const code = translate(this.keyMap, e.code);
    if (!code) return;
    this.down.delete(code);
    this.released.add(code);
  }

  /**
   * Asks for the pointer. Resolves true once the browser has given it (or it was already held) and false when it is refused or let go
   * first, so whoever asked can keep the card away until then: the browser takes a frame or two over it (#2185). Never rejects.
   */
  requestPointerLock(): Promise<boolean> {
    if (this.pointerLocked) return Promise.resolve(true);
    if (!this.element.requestPointerLock) return Promise.resolve(false);
    return new Promise((done) => {
      this.lockWaiters.push(done);
      // From the pad there is no click to allow it, so it may well be refused; the game plays on without it.
      this.element.requestPointerLock()?.catch?.(() => this.lockSettled(false));
    });
  }

  /** The browser has given the pointer or not: everyone waiting on requestPointerLock is told. */
  lockSettled(locked: boolean): void {
    const waiting = this.lockWaiters;
    this.lockWaiters = [];
    for (const done of waiting) done(locked);
  }

  exitPointerLock(): void {
    if (this.pointerLocked) document.exitPointerLock();
  }

  isDown(code: string): boolean {
    return this.down.has(code);
  }

  wasPressed(code: string): boolean {
    return this.pressed.has(code);
  }

  isMouseDown(button: number): boolean {
    return this.mouseButtonsDown.has(button);
  }

  wasClicked(button = 0): boolean {
    return this.mouseButtonsPressed.has(button);
  }

  /** Returns and clears the accumulated mouse movement. */
  takeMouseDelta(): { x: number, y: number } {
    const d = { x: this.mouseDX, y: this.mouseDY };
    this.mouseDX = 0;
    this.mouseDY = 0;
    return d;
  }

  /** Returns and clears the accumulated wheel notches (positive = scrolled down). */
  takeWheelSteps(): number {
    const s = this.wheelSteps;
    this.wheelSteps = 0;
    return s;
  }

  endFrame(): void {
    this.pressed.clear();
    this.released.clear();
    this.mouseButtonsPressed.clear();
  }
}
