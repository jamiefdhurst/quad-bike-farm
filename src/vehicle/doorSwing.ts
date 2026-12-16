// When a vehicle's doors swing out (the UTV's nets now; the cars' and the Tor's and Crag's doors when they are made to move): each side's
// own door opens for a few seconds when somebody gets on or off at that side, and while a girl is stepping in or climbing down there, only
// while the vehicle is nearly stopped, and shuts again; the other side's stays shut. Pure logic, tested in tests/doorSwing.test.js.

export const DEFAULT_DOOR_PARAMS = {
  seconds: 2.4, // how long a door stays out after you get on or off at its side
  stopSpeed: 0.5, // m/s: it will not open (and it shuts) above this
  rate: 4, // how fast it swings, a fraction of the way a second
};

export const DOOR_PARAM_RANGES = { seconds: [0, 10, 0.1], stopSpeed: [0, 3, 0.1], rate: [1, 12, 0.5] };

// How far open (0 to 1) a door must be before a girl steps in through it or climbs out, and how long she waits for it at most, in seconds
// (#309: utvMount.js doorReady, companionHayRide.js doorOpenFor).
export const DOOR_READY = 0.85;
export const DOOR_WAIT = 1.5;
/** What a girl driving it herself asks utvMount.js `doorReady` about: the driver's door (#309). */
export const DRIVER = Object.freeze({ name: 'driver', door: 'driver' });

/** A door side. */
export type Side = 'left' | 'right';
const SIDES: Side[] = ['left', 'right'];

/** Something said of each side, either or both left out. */
export type BySide = Partial<Record<Side, unknown>>;

export class DoorSwing {
  declare p: typeof DEFAULT_DOOR_PARAMS;
  declare open: Record<Side, number>;
  declare timer: Record<Side, number>;
  declare was: Record<Side, boolean> | null;

  constructor(p: typeof DEFAULT_DOOR_PARAMS = DEFAULT_DOOR_PARAMS) {
    this.p = p;
    this.open = { left: 0, right: 0 }; // 0 shut to 1 swung out
    this.timer = { left: 0, right: 0 };
    this.was = null;
  }

  /**
   * One step. `aboard` says whether somebody is on at each side (you, as the driver on the right or a passenger on the left), `boarding`
   * whether a girl is stepping in or climbing down at each side just now. Returns { left, right }, each 0..1.
   */
  update(dt: number, { speed = 0, aboard = {}, boarding = {} }: { speed?: number; aboard?: BySide; boarding?: BySide } = {}): Record<Side, number> {
    const p = this.p;
    const was = (this.was ??= { left: !!aboard.left, right: !!aboard.right });
    for (const side of SIDES) {
      const now = !!aboard[side];
      if (now !== was[side]) this.timer[side] = p.seconds;
      was[side] = now;
      this.timer[side] = Math.max(0, this.timer[side] - dt);
      const want = Math.abs(speed) < p.stopSpeed && (this.timer[side] > 0 || !!boarding[side]) ? 1 : 0;
      this.open[side] += (want - this.open[side]) * Math.min(1, p.rate * dt);
    }
    return this.open;
  }
}
