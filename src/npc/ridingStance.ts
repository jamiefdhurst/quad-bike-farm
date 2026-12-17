// Riding a quad properly while she drives it (#189, was TODO 298): leaning into the turns, standing on the footboards over rough ground,
// sitting back going downhill, and Jess standing up now and then just for the fun of it. Pure: it takes the quad's motion in its own frame
// and gives three numbers for ridingPose.js to put on her body. The lean is a damped spring on the sideways acceleration, as the pillion's
// is (pillionDynamics.js), so she lags the quad a little and settles; standing and sitting back ease in and out at a rate, with a hold so
// one smooth stretch in a rough field doesn't sit her down and stand her up again.

import type { CompanionParams } from './companionParams.ts';

/** Her params the stance reads: the `ride*` keys. */
export type StanceParams = Pick<CompanionParams, 'rideAccelSmoothing' | 'rideRoughSmoothing' | 'rideLeanPerAccel' | 'rideLeanMax' | 'rideBodyFreq'
  | 'rideBodyDamping' | 'rideDownhillFrom' | 'rideDownhillFull' | 'rideStandMinSpeed' | 'rideRoughFrom' | 'rideStandHold' | 'rideFunSpeed'
  | 'rideStandForFun' | 'rideFunMin' | 'rideFunMax' | 'rideStandRate'>;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

export class RidingStance {
  declare params: StanceParams;
  declare lean: number;
  declare leanV: number;
  declare stand: number;
  declare sitBack: number;
  declare rough: number;
  declare why: string;
  declare standHeld: number;
  declare funLeft: number;
  declare forced: number;
  declare hasPrev: boolean;
  declare prev: { forward: number, up: number };
  declare accel: { forward: number, left: number, up: number };
  declare live: boolean;

  /** @param params her params (the `ride*` keys) */
  constructor(params: StanceParams) {
    this.params = params;
    this.reset();
  }

  reset(): void {
    /** Radians, positive leans to her left: into a left-hand turn. */
    this.lean = 0;
    this.leanV = 0;
    /** 0 sat down to 1 stood on the footboards. */
    this.stand = 0;
    /** 0 upright to 1 sat right back, going downhill. */
    this.sitBack = 0;
    /** How rough the going is: the seat's vertical jolting, m/s^2, smoothed. */
    this.rough = 0;
    /** Why she's standing: 'rough', 'fun' or '' (for the panel). */
    this.why = '';
    this.standHeld = 0; // seconds she has been stood for the rough
    this.funLeft = 0; // seconds left of standing up for fun
    this.forced = 0; // seconds left of a stand the debug panel asked for
    this.hasPrev = false;
    this.prev = { forward: 0, up: 0 };
    this.accel = { forward: 0, left: 0, up: 0 };
    this.live = false;
  }

  /** The debug panel's "Stand up on the footboards": for `seconds`, whatever the going. */
  forceStand(seconds = 4): void {
    this.forced = seconds;
  }

  /**
   * @param dt
   * @param m  the quad's motion in its own frame
   * @param m.forward  m/s along its nose
   * @param m.up       m/s along its up axis
   * @param m.yawRate  rad/s, positive turning left
   * @param m.slope    radians its nose is up from level (negative pointing downhill)
   * @param random
   */
  update(dt: number, { forward, up, yawRate, slope }: { forward: number, up: number, yawRate: number, slope: number }, random: () => number = Math.random): this {
    if (dt <= 0) return this;
    const p = this.params;
    const a = this.accel;
    const k = Math.min(1, dt / Math.max(1e-3, p.rideAccelSmoothing));
    let jolt = 0;
    this.live = true;
    if (this.hasPrev) {
      a.forward += ((forward - this.prev.forward) / dt - a.forward) * k;
      jolt = Math.abs((up - this.prev.up) / dt);
    }
    a.left += (forward * yawRate - a.left) * k;
    this.prev.forward = forward;
    this.prev.up = up;
    this.hasPrev = true;
    this.rough += (Math.min(jolt, 60) - this.rough) * Math.min(1, dt / Math.max(1e-3, p.rideRoughSmoothing));

    // Into the turn: the inside of it is where the sideways acceleration points.
    const want = clamp(a.left * p.rideLeanPerAccel, -p.rideLeanMax, p.rideLeanMax);
    const w = 2 * Math.PI * p.rideBodyFreq;
    const n = Math.max(1, Math.ceil(dt / (1 / 240)));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.leanV += (w * w * (want - this.lean) - 2 * p.rideBodyDamping * w * this.leanV) * h;
      this.lean += this.leanV * h;
    }

    // Downhill, nose first: weight back off the front.
    const down = forward > 0.5 ? -slope : 0;
    const sitWant = clamp((down - p.rideDownhillFrom) / Math.max(1e-3, p.rideDownhillFull - p.rideDownhillFrom), 0, 1);

    // Up off the seat over the rough, and down again once it has been smooth a while.
    const moving = Math.abs(forward) > p.rideStandMinSpeed;
    if (this.why === 'rough') {
      this.standHeld += dt;
      if (!moving || (this.rough < p.rideRoughFrom * 0.6 && this.standHeld > p.rideStandHold)) this.why = '';
    } else if (moving && this.rough > p.rideRoughFrom) {
      this.why = 'rough';
      this.standHeld = 0;
      this.funLeft = 0;
    }
    // Up for the fun of it, on a good straight run (Jess): not in a corner, and not going down a steep bank.
    if (this.funLeft > 0) {
      this.funLeft -= dt;
      if (forward < p.rideFunSpeed * 0.6 || sitWant > 0.3) this.funLeft = 0;
      if (this.funLeft <= 0 && this.why === 'fun') this.why = '';
    } else if (!this.why && p.rideStandForFun > 0 && forward > p.rideFunSpeed && Math.abs(a.left) < 1.5 && Math.abs(forward * yawRate) < 1.5 && sitWant < 0.1
      && random() < p.rideStandForFun * dt) {
      this.funLeft = p.rideFunMin + random() * Math.max(0, p.rideFunMax - p.rideFunMin);
      this.why = 'fun';
    }
    if (this.forced > 0) this.forced -= dt;
    const standWant = this.why || this.forced > 0 ? 1 : 0;

    const step = p.rideStandRate * dt;
    this.stand += clamp(standWant - this.stand, -step, step);
    this.sitBack += clamp(sitWant - this.sitBack, -step, step);
    return this;
  }
}

const WHY: Record<string, string | undefined> = { rough: 'for the rough', fun: 'for the fun of it' };

/** What the panel and the console show of her stance: how she's sitting on the quad she's driving, or that she isn't. */
export function describeStance(s: Pick<RidingStance, 'lean' | 'stand' | 'why' | 'sitBack'> | null | undefined, riding: unknown): string {
  if (!s || !riding) return 'not driving a quad';
  const parts: string[] = [];
  if (Math.abs(s.lean) > 0.02) parts.push(`leaning ${s.lean > 0 ? 'left' : 'right'} ${Math.round((Math.abs(s.lean) * 180) / Math.PI)}°`);
  if (s.stand > 0.02) parts.push(`${s.stand > 0.98 ? 'stood up' : `${Math.round(s.stand * 100)}% up`} ${WHY[s.why] ?? 'because you asked'}`);
  if (s.sitBack > 0.02) parts.push(`sat back ${Math.round(s.sitBack * 100)}% for the hill`);
  return parts.join(', ') || 'sat upright';
}
