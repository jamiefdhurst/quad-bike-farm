// When an old bike's centre stand is down and how it swings (#2340): down once nobody is on it and it has come to rest, up the moment it is ridden, wheeled
// along, towed, carried or on its side. Pure logic, no Three.js: quad.ts says what is being done to the bike, and the model poses the stand
// (`userData.stand`, ploverChassis.ts). It is only drawn: a parked bike is held up by the balance in bikeLean.ts, with its stand down or up.

// Fixed, not tuned in the panel: a foot's push and a spring's pull.
const SWING_SECONDS = 0.4; // from right up to right down
const STILL_SPEED = 0.25; // m/s: any faster and it is being moved
const STILL_SECONDS = 0.3; // how long it has been still before the stand goes down, so that it doesn't flap at a nudge

/** What is being done to the bike this frame. */
export interface StandState {
  /** someone is riding it, you or a girl, or it is carrying on without the rider it had */
  ridden: boolean;
  /** someone on foot is wheeling it along */
  pushed: boolean;
  /** it is being towed, or held on a trailer */
  carried: boolean;
  /** it is on its side */
  tipped: boolean;
  /** m/s along the ground, either way */
  speed: number;
}

export class CentreStand {
  /** 0 up to 1 down, evenly in time; null before the first frame, which puts it where it belongs without a swing */
  declare at: number | null;
  /** seconds since the bike was last moved or ridden */
  declare still: number;
  /** whether it swung this frame */
  declare moving: boolean;

  constructor() {
    this.at = null;
    this.still = 0;
    this.moving = false;
  }

  /** Moves it on by `dt` and returns how far down it is, 0 up to 1 down, easing at each end. */
  update(dt: number, { ridden, pushed, carried, tipped, speed }: StandState): number {
    const free = !ridden && !pushed && !carried && !tipped;
    this.still = free && speed < STILL_SPEED ? this.still + dt : 0;
    const to = free && (this.at === null || this.still >= STILL_SECONDS || (this.at === 1 && speed < STILL_SPEED)) ? 1 : 0;
    const was = this.at ?? to;
    this.at = to > was ? Math.min(to, was + dt / SWING_SECONDS) : Math.max(to, was - dt / SWING_SECONDS);
    this.moving = this.at !== was;
    return this.at * this.at * (3 - 2 * this.at);
  }
}
