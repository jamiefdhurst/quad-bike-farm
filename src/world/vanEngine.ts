// How the post van's driver works its engine (#122): from the speed the traffic's `Drive` gives it, the gear she is in, the revs the road turns the engine
// at in that gear, how far the clutch is up and how much throttle she gives, for the real engine model (engine/engineModel.js) to run on, as a manual car's
// would. Pure: no sound, no Three.js. audio/vanAudio.ts feeds it to the engine and the engine's sound.

/** The van's five gears, overall (gearbox times final drive), and its tyre's rolling radius: a small diesel van's. */
export const VAN_GEARS = [14.6, 8.2, 5.4, 4.0, 3.2];
export const VAN_TYRE_R = 0.315;

export const DEFAULT_VAN_DRIVE = {
  upAt: 2600, // rpm she changes up at
  downAt: 1250, // and down at
  shiftSeconds: 0.45, // the clutch in, the throttle off, for a change
  pullAwaySpeed: 2.2, // m/s by which the clutch is all the way up from a stop
  towThrottle: 0.25, // more throttle she gives pulling away and picking up speed with a trailer on (the tuner's, #1507)
};

/** The engine's revs at `speed` m/s in `gear` (1..5). */
export type VanDriveParams = typeof DEFAULT_VAN_DRIVE;

/** What the van's driver gives the engine: see `VanDriver.update`. */
export interface VanControls { throttle: number; gearRpm: number; gearLock: number; driveLoad: number }

export const gearRpm = (speed: number, gear: number): number => (speed / (2 * Math.PI * VAN_TYRE_R)) * 60 * VAN_GEARS[gear - 1];

export class VanDriver {
  declare p: VanDriveParams;
  declare gear: number;
  declare shifting: number;
  declare speed: number;
  declare accel: number;

  constructor(p: VanDriveParams = DEFAULT_VAN_DRIVE) {
    this.p = p;
    this.gear = 1;
    this.shifting = 0; // s left of a change
    this.speed = 0;
    this.accel = 0; // m/s², smoothed
  }

  /** Steps her on: `speed` the van's now, `towing` with a trailer behind. Returns the engine's controls: { throttle, gearRpm, gearLock, driveLoad }. */
  update(dt: number, speed: number, towing = false): VanControls {
    const p = this.p;
    const raw = dt > 0 ? (speed - this.speed) / dt : 0;
    this.accel += (raw - this.accel) * Math.min(1, dt * 4);
    this.speed = speed;
    if (speed < 0.3) {
      // Stood: in first with the clutch down, idling.
      this.gear = 1;
      this.shifting = 0;
      return { throttle: 0, gearRpm: 0, gearLock: 0, driveLoad: 0 };
    }
    if (this.shifting > 0) {
      this.shifting -= dt;
      return { throttle: 0, gearRpm: gearRpm(speed, this.gear), gearLock: 0, driveLoad: 0 };
    }
    const rpm = gearRpm(speed, this.gear);
    if (rpm > p.upAt && this.gear < VAN_GEARS.length && this.accel > -0.5) {
      this.gear++;
      this.shifting = p.shiftSeconds;
    } else if (rpm < p.downAt && this.gear > 1) {
      this.gear--;
      this.shifting = p.shiftSeconds * 0.8;
    }
    const pullingAway = this.gear === 1 && speed < p.pullAwaySpeed;
    // A trailer behind: harder on the throttle to get it moving and up to speed, and more of a load on the engine all the time.
    const tow = towing ? p.towThrottle : 0;
    const throttle = this.accel > 0.15 ? Math.min(0.75 + tow, 0.3 + tow + this.accel * 0.18) : this.accel < -0.4 ? 0 : 0.1 + tow * 0.3 + speed * 0.007;
    return {
      throttle,
      gearRpm: gearRpm(speed, this.gear),
      gearLock: pullingAway ? Math.min(1, speed / p.pullAwaySpeed) : 1, // letting the clutch up as she pulls away
      driveLoad: (throttle > 0.2 ? 0.45 : 0.15) + (towing ? 0.2 : 0),
    };
  }
}

/**
 * When each axle of a van crosses a line (the cattle grid's): `along` the van's signed distance along its heading to the grid, last frame and now; axles at
 * `axles` metres ahead of the van's middle. Returns how many axles crossed it between the two.
 */
export function axlesCrossed(alongBefore: number, alongNow: number, axles: readonly number[] = [1.33, -1.33]): number {
  let n = 0;
  for (const a of axles) if (Math.sign(alongBefore - a) !== Math.sign(alongNow - a) && alongBefore - a !== 0) n++;
  return n;
}
