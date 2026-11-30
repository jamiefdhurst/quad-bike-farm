// Automatic drivetrain: centrifugal clutch into a CVT. Turns engine state and
// rider inputs into a drive force at the wheels and a load back on the engine.
// Pure logic, no Rapier or Three.

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export class Drivetrain {
  constructor(params) {
    this.params = params;
    this.coupled = false; // clutch locked to a moving bike, so braking drags the engine
    this.clutch = 0;
    this.driveForce = 0;
    this.available = 0; // N the engine could give at this throttle with the clutch locked
    this.engineLoad = 0;
    this.range = 'high'; // 'low' on a CVT with low range (`lowRatio`): slower, stronger and holding back harder. Not kept: it starts in high
  }

  /** Whether this drive has a low range at all (the Bruin, the Ursa and the Yak). */
  get hasLow() {
    return this.params.lowRatio > 0 && this.params.lowRatio < 1;
  }

  /** What the range does: 1 in high, `lowRatio` in low. Top speed is multiplied by it, pull and engine braking divided by it. */
  get rangeFactor() {
    return this.range === 'low' && this.hasLow ? this.params.lowRatio : 1;
  }

  /**
   * Moves the range lever. On these automatics it only goes stopped (slower than `rangeSpeed`) with the brake held, as the real lever is
   * locked out otherwise; it doesn't crunch, it just won't go.
   * @returns {'ok'|'same'|'moving'|'brake'|'none'}
   */
  selectRange(range, speed = 0, braking = false) {
    if (!this.hasLow || (range !== 'high' && range !== 'low')) return 'none';
    if (range === this.range) return 'same';
    if (Math.abs(speed) > (this.params.rangeSpeed ?? 0.3)) return 'moving';
    if (!braking) return 'brake';
    this.range = range;
    return 'ok';
  }

  /**
   * @param {object} s
   * @param {number} s.rpm
   * @param {number} s.power         Engine power fraction 0..1.
   * @param {boolean} s.running
   * @param {number} s.throttle      0..1 as sent to the engine.
   * @param {number} s.brake         0..1
   * @param {number} s.forwardSpeed  m/s, signed.
   * @param {boolean} s.reverse
   * @param {number} s.maxRpm        The engine's full-throttle rpm.
   * @param {number} [s.lugDrop]     rpm the load is holding the engine below its free revs.
   */
  update({ rpm, power, running, throttle, brake, forwardSpeed, reverse, maxRpm = 8500, lugDrop = 0 }) {
    const p = this.params;
    const speed = Math.abs(forwardSpeed);

    // Drive comes from the revs the engine is trying for: labouring under load
    // is heard and felt, but the clutch doesn't slip and the bike still goes.
    const driveRpm = rpm + lugDrop;
    this.clutch = running ? smoothstep(p.clutchEngageRpm, p.clutchFullRpm, driveRpm) : 0;

    // Coupling has hysteresis: it locks once the clutch bites with the bike
    // moving and only lets go when the bike all but stops.
    if (!running || speed < p.coupledReleaseSpeed) this.coupled = false;
    else if (rpm > p.couplingRpm && speed > p.coupledReleaseSpeed * 2) this.coupled = true;

    let force = 0;
    if (running) {
      // Fairly flat torque, tailing off near the top.
      let torque;
      if (p.powerbandRpm > 0) {
        // On the pipe: weak low down, then it comes on hard.
        torque = p.torqueBelowBand + (1 - p.torqueBelowBand) * smoothstep(p.powerbandRpm - 1200, p.powerbandRpm + 600, driveRpm);
      } else {
        const rpmNorm = clamp(driveRpm / maxRpm, 0, 1);
        torque = 0.75 + 0.25 * Math.sin(Math.PI * Math.min(1, rpmNorm * 1.2));
      }
      const k = this.rangeFactor; // low range: slower, stronger and holding back harder
      const top = (reverse ? p.maxReverseSpeed : p.maxSpeed) * k;
      const speedFactor = clamp(1 - (speed / top) ** 2, 0, 1);
      const pedal = p.idleTorque + (1 - p.idleTorque) * throttle;
      const drivePower = p.drivePowerFloor + (1 - p.drivePowerFloor) * power;
      this.available = (pedal * torque * drivePower * p.maxDriveForce) / k;
      force = this.clutch * this.available * speedFactor;
      if (reverse) force = -force;

      // Light engine braking at a closed throttle with the clutch locked. Once
      // it's coupled to a rolling bike the wheels keep turning the engine over,
      // so some of it carries on after the revs drop.
      if (throttle < 0.05) {
        const engaged = Math.max(this.clutch > 0.5 ? this.clutch : 0, this.coupled ? p.overrunBrake : 0);
        force -= (Math.sign(forwardSpeed) * p.engineBrakeForce * engaged * Math.min(1, speed / 2)) / k;
      }
    } else {
      this.available = 0;
    }
    this.driveForce = force;

    this.engineLoad = this.coupled ? brake * Math.min(1, speed / p.brakeLoadSpeed) : 0;
    return this;
  }
}
