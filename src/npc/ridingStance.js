// Riding a quad properly while she drives it (#189, was TODO 298): leaning into the turns, standing on the footboards over rough ground,
// sitting back going downhill, and Jess standing up now and then just for the fun of it. Pure: it takes the quad's motion in its own frame
// and gives three numbers for ridingPose.js to put on her body. The lean is a damped spring on the sideways acceleration, as the pillion's
// is (pillionDynamics.js), so she lags the quad a little and settles; standing and sitting back ease in and out at a rate, with a hold so
// one smooth stretch in a rough field doesn't sit her down and stand her up again.

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** The params it reads, on the girl's own params (companionParams.js, with Jess's in characters.js). */
export const RIDING_KEYS = [
  'rideLeanPerAccel', 'rideLeanMax', 'rideBodyFreq', 'rideBodyDamping', 'rideAccelSmoothing', 'rideRoughFrom', 'rideRoughSmoothing',
  'rideStandMinSpeed', 'rideStandHold', 'rideStandRate', 'rideDownhillFrom', 'rideDownhillFull', 'rideStandForFun', 'rideFunMin', 'rideFunMax',
  'rideFunSpeed',
];

export class RidingStance {
  /** @param {object} params her params (the `ride*` keys) */
  constructor(params) {
    this.params = params;
    this.reset();
  }

  reset() {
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
    this.prev = null;
    this.accel = { forward: 0, left: 0, up: 0 };
  }

  /** The debug panel's "Stand up on the footboards": for `seconds`, whatever the going. */
  forceStand(seconds = 4) {
    this.forced = seconds;
  }

  /**
   * @param {number} dt
   * @param {object} m  the quad's motion in its own frame
   * @param {number} m.forward  m/s along its nose
   * @param {number} m.up       m/s along its up axis
   * @param {number} m.yawRate  rad/s, positive turning left
   * @param {number} m.slope    radians its nose is up from level (negative pointing downhill)
   * @param {() => number} [random]
   */
  update(dt, { forward, up, yawRate, slope }, random = Math.random) {
    if (dt <= 0) return this;
    const p = this.params;
    const a = this.accel;
    const k = Math.min(1, dt / Math.max(1e-3, p.rideAccelSmoothing));
    let jolt = 0;
    if (this.prev) {
      a.forward += ((forward - this.prev.forward) / dt - a.forward) * k;
      jolt = Math.abs((up - this.prev.up) / dt);
    }
    a.left += (forward * yawRate - a.left) * k;
    this.prev = { forward, up };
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

const WHY = { rough: 'for the rough', fun: 'for the fun of it' };

/** What the panel and the console show of her stance: how she's sitting on the quad she's driving, or that she isn't. */
export function describeStance(s, riding) {
  if (!s || !riding) return 'not driving a quad';
  const parts = [];
  if (Math.abs(s.lean) > 0.02) parts.push(`leaning ${s.lean > 0 ? 'left' : 'right'} ${Math.round((Math.abs(s.lean) * 180) / Math.PI)}°`);
  if (s.stand > 0.02) parts.push(`${s.stand > 0.98 ? 'stood up' : `${Math.round(s.stand * 100)}% up`} ${WHY[s.why] ?? 'because you asked'}`);
  if (s.sitBack > 0.02) parts.push(`sat back ${Math.round(s.sitBack * 100)}% for the hill`);
  return parts.join(', ') || 'sat upright';
}
