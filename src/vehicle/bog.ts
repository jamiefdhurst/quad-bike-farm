// Getting stuck in a bog. In deep mud a quad loses most of its grip and sinks:
// slowly sitting there, quickly with its wheels spinning. Sunk in, the mud's
// suction holds it against anything the tyres can push, so past `stuckAt` it
// won't drive out. Rocking it (forwards, backwards, forwards...) works it loose
// a little each time, but only while it isn't in too deep; deeper than that it
// needs pulling out (the green quad's winch). Moving through or out of the mud
// at a decent pace, it rides back up. Pure logic.

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export const DEFAULT_BOG_PARAMS = {
  gripLoss: 0.7, // grip lost in the middle of a bog (0..1)
  digRate: 0.1, // sink per second per m/s of wheelspin (churning in it is about 4.5 m/s)
  settleRate: 0.012, // sink per second just sitting in it
  climbRate: 0.05, // rise per second per m/s of real movement
  outRate: 0.5, // rise per second once clear of the bog
  suction: 1.1, // holding force at full sink, as a fraction of the quad's weight
  stuckAt: 0.55, // sunk this far, it won't drive out by itself
  rockRelief: 0.07, // loosened each time the drive changes direction in it...
  rockLimit: 0.85, // ...but only while it's sunk less than this
  sinkDepth: 0.16, // metres the quad sits lower when fully sunk
  drag: 1.0, // mud dragging at the tyres: newtons per kg per m/s in the middle of a bog
  deepAt: 0.8, // sunk this far the mud's grip climbs past what the green's winch can pull (the tractor's chain can)
  deepSuction: 2.8, // extra holding force at full sink, as a fraction of the quad's weight
  pushRelief: 0.12, // sunk less than `pushLimit`, someone shoving while she works the throttle loosens it this much a second
  pushLimit: 0.6, // sunk further than this a shove does nothing: it wants the winch or the chain
};

export const BOG_PARAM_RANGES = {
  gripLoss: [0, 1, 0.01],
  digRate: [0, 1, 0.005],
  settleRate: [0, 0.2, 0.001],
  climbRate: [0, 1, 0.005],
  outRate: [0, 3, 0.05],
  suction: [0, 3, 0.05],
  stuckAt: [0.1, 1, 0.01],
  rockRelief: [0, 0.3, 0.005],
  rockLimit: [0.1, 1, 0.01],
  sinkDepth: [0, 0.5, 0.01],
  drag: [0, 3, 0.05],
  deepAt: [0.5, 1, 0.01],
  deepSuction: [0, 6, 0.1],
  pushRelief: [0, 0.5, 0.01],
  pushLimit: [0.3, 1, 0.01],
};

/** Grip multiplier for a wheel in a bog this deep (0 none, 1 the middle). */
export function bogGrip(bog: number, p: typeof DEFAULT_BOG_PARAMS = DEFAULT_BOG_PARAMS): number {
  return 1 - p.gripLoss * clamp(bog, 0, 1);
}

/**
 * One step's bog: `bog` 0..1 how deep a bog it's sitting in, `spin` m/s the driven wheels are turning over the ground beyond rolling,
 * `speed` m/s it's actually moving over the ground, `drive` the signed drive force asked for (only its sign and whether it's pushing matter).
 */
export interface BogStep { bog?: number; spin?: number; speed?: number; drive?: number }

export class Bog {
  declare p: typeof DEFAULT_BOG_PARAMS;
  declare sink: number;
  declare lastDrive: number;
  declare rocks: number;
  declare fake: boolean;

  constructor(params: typeof DEFAULT_BOG_PARAMS = { ...DEFAULT_BOG_PARAMS }) {
    this.p = params;
    this.sink = 0; // 0 free .. 1 sunk to the axles
    this.lastDrive = 0; // direction of the last real push, for rocking
    this.rocks = 0; // times it's been rocked this time in
    this.fake = false; // the debug panel's "bog her where she is": treats the ground as a bog until it is out of it
  }

  /** Sunk too far to drive out by itself. */
  get stuck(): boolean {
    return this.sink >= this.p.stuckAt;
  }

  /** Returns how far it has sunk. */
  update(dt: number, { bog = 0, spin = 0, speed = 0, drive = 0 }: BogStep): number {
    const p = this.p;
    if (this.fake) bog = 1;
    if (bog <= 0.02) {
      this.sink = Math.max(0, this.sink - p.outRate * dt);
      this.rocks = 0;
      this.lastDrive = 0;
      return this.sink;
    }
    const down = bog * (p.digRate * Math.abs(spin) + p.settleRate);
    const up = p.climbRate * Math.max(0, speed - 0.3);
    this.sink = clamp(this.sink + (down - up) * dt, 0, bog);
    // Rocking: each change of direction while pushing works it loose a bit.
    const dir = Math.abs(drive) > 1 ? Math.sign(drive) : 0;
    if (dir && this.lastDrive && dir !== this.lastDrive && this.sink < p.rockLimit) {
      this.sink = Math.max(0, this.sink - p.rockRelief);
      this.rocks++;
    }
    if (dir) this.lastDrive = dir;
    if (this.fake && this.sink < 0.15) this.fake = false;
    return this.sink;
  }

  /** Someone on foot shoving a quad whose driver is working the throttle: it loosens a little each second, but only while it isn't in too deep. */
  shove(dt: number): void {
    if (this.sink < this.p.pushLimit) this.sink = Math.max(0, this.sink - this.p.pushRelief * dt);
  }

  /** Newtons of mud dragging at it going through a bog this deep at `speed` m/s. */
  dragForce(bog: number, mass: number, speed: number): number {
    return this.p.drag * Math.max(0, bog) * mass * speed;
  }

  /** Newtons of suction holding it in, for a quad of `mass` kg. */
  holdForce(mass: number): number {
    const s = this.sink / this.p.stuckAt;
    const deep = clamp((this.sink - this.p.deepAt) / Math.max(0.01, 1 - this.p.deepAt), 0, 1);
    return mass * 9.81 * (this.p.suction * Math.min(1, s * s) + this.p.deepSuction * deep);
  }
}
