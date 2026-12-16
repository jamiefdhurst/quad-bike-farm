// A snow blade: fitted at the barn bench (the `snowBlade` job in workshop/benchJobs.ts) to the RB300 only, on a push frame under the quad
// with its lift strap up to the front winch. From the seat T winds it up or lets it down (snowBladeHost.js); on foot the angle pin sets it
// straight, or angled to throw the snow left or right. A badly fitted one has a sloppy pin, so the blade rattles on it at speed.
// Pure logic, no Three.js; the model is snowBladeModel.js. The snow it clears is world/snowClear.js (#1344).

import { prop } from '../core/saveData.ts';

export const DEFAULT_SNOW_BLADE_PARAMS = {
  liftSeconds: 1.8, // seconds the winch takes to wind it all the way up, or let it all the way down
  liftHeight: 0.25, // metres its foot comes off the ground when it is right up (the push frame passes under the quad's front cross tube up to about 0.26)
  angleDegrees: 25, // how far the pin lets it swing left or right
  sloppyDegrees: 3, // how far a sloppy pin lets it rattle either way at a good speed
};

export const SNOW_BLADE_PARAM_RANGES = {
  liftSeconds: [0.5, 5, 0.1],
  liftHeight: [0.05, 0.26, 0.01], // (higher and the push frame would run into the quad's front cross tube)
  angleDegrees: [10, 35, 1],
  sloppyDegrees: [0, 8, 0.5],
};

export const SNOW_BLADE_PARAMS = { ...DEFAULT_SNOW_BLADE_PARAMS }; // shared by every blade, registered once

/** Metres from the quad's middle forward to the blade's foot, and its width end to end (snowBladeModel.js's rig): where it scrapes. */
export const BLADE_REACH = 1.6;
export const BLADE_WIDTH = 1.3;

/** The angles in the order the pin steps through them: straight, then thrown to the left, then to the right. */
export const BLADE_ANGLES = [0, 1, -1];

/** What the girls and the prompts call an angle: 1 throws the snow to the rider's left, -1 to the right. */
export const angleName = (a: number): 'left' | 'right' | 'straight' => (a > 0 ? 'left' : a < 0 ? 'right' : 'straight');

/** And back again: each name to its angle (the debug panel and the console set it by name). */
export const BLADE_ANGLE_OF: Record<string, number> = { straight: 0, left: 1, right: -1 };

export class SnowBlade {
  declare p: typeof DEFAULT_SNOW_BLADE_PARAMS;
  declare canFit: boolean;
  declare fitted: boolean;
  declare lowered: boolean;
  declare lift: number;
  declare angle: number;
  declare sloppy: boolean;
  declare pack: number;

  /** `canFit`: whether this vehicle can have one (the RB300). */
  constructor(canFit: unknown = false, p: typeof DEFAULT_SNOW_BLADE_PARAMS = SNOW_BLADE_PARAMS) {
    this.p = p;
    this.canFit = !!canFit;
    this.fitted = false;
    this.lowered = false; // where the winch is taking it: down to the ground, or up
    this.lift = 1; // where it is: 0 on the ground, 1 right up
    this.angle = 0; // 1 thrown to the left, 0 straight, -1 to the right
    this.sloppy = false; // the pin's nut not done up right at the bench
    this.pack = 0; // snow packed on its face while it pushes, 0 clean to 1 full (snowClear.js packAfter; not kept)
  }

  fit(sloppy: unknown = false): boolean {
    if (!this.canFit) return false;
    this.fitted = true;
    this.sloppy = !!sloppy;
    this.lowered = false;
    this.lift = 1;
    return true;
  }

  /** Taken off at the bench (or the debug panel). */
  remove(): void {
    this.fitted = false;
    this.lowered = false;
    this.lift = 1;
    this.sloppy = false;
    this.pack = 0;
  }

  /** T from the seat: wind it up if it is going down, let it down if it is going up. False with none fitted. */
  toggleLift(): boolean {
    if (!this.fitted) return false;
    this.lowered = !this.lowered;
    return true;
  }

  /** The pin moved to the next angle (E on foot at the blade). Returns the new angle, or null with none fitted. */
  nextAngle(): number | null {
    if (!this.fitted) return null;
    this.angle = BLADE_ANGLES[(BLADE_ANGLES.indexOf(this.angle) + 1) % BLADE_ANGLES.length];
    return this.angle;
  }

  /** The winch working it towards where it is going. Returns true while it is still moving (the winch is heard). */
  update(dt: number): boolean {
    if (!this.fitted) return false;
    const target = this.lowered ? 0 : 1;
    if (this.lift === target) return false;
    const step = dt / Math.max(0.01, this.p.liftSeconds);
    this.lift = this.lift < target ? Math.min(target, this.lift + step) : Math.max(target, this.lift - step);
    return true;
  }

  /** How high its foot is off the ground, metres. */
  get footHeight(): number {
    return this.lift * this.p.liftHeight;
  }

  /** Whether it is right down on the ground, so it would push snow. */
  get down(): boolean {
    return this.fitted && this.lift <= 0.02;
  }

  /** The blade's swing on its pin in radians (positive turns its face to the left), with a sloppy pin's rattle at `speed` m/s and time `t` s. */
  yaw(t = 0, speed = 0): number {
    const set = (this.angle * this.p.angleDegrees * Math.PI) / 180;
    if (!this.sloppy) return set;
    const shake = Math.min(1, Math.abs(speed) / 6) * ((this.p.sloppyDegrees * Math.PI) / 180);
    return set + shake * Math.sin(t * 17) * Math.sin(t * 5.3 + 1);
  }

  /** What the farm keeps: null when it is not fitted. */
  capture(): { angle: number; sloppy: boolean } | null {
    return this.fitted ? { angle: this.angle, sloppy: this.sloppy } : null;
  }

  /** `s` is from the save, so checked before it is read. */
  restore(s: unknown): void {
    if (!s || !this.canFit) return;
    this.fit(!!prop(s, 'sloppy'));
    const angle = prop(s, 'angle');
    this.angle = typeof angle === 'number' && BLADE_ANGLES.includes(angle) ? angle : 0;
  }
}
