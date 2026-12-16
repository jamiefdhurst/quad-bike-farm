// How hard the wheels are holding the engine back. A CVT quad on the flat
// spins up to its working revs and stays there; pulling away, climbing or
// ploughing through mud it labours lower; spinning its wheels or in the air
// the load drops away and the revs flare. This works out that load, 0..1, for
// the engine model, plus how fast the wheels turn the engine over on a closed
// throttle. Pure logic, no Rapier or Three.

import type { DEFAULT_VEHICLE_PARAMS } from './vehicleParams.ts';

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** A wheel as the load sees it: its suspension force (N), the mud under it (0..1) and whether it touches the ground. */
export interface LoadWheel { force: number; mud: number; contact: unknown }

/** The vehicle params the load reads. */
export type LoadParams = Pick<typeof DEFAULT_VEHICLE_PARAMS,
  'loadSmoothing' | 'cvtShiftSpeed' | 'cruiseAccelLoad' | 'launchLoad' | 'mudLoad' | 'overrunMaxRpm' | 'overrunRpmPerMs' | 'tyreGrip' | 'mudGrip'>;

/**
 * One step's load. `driveForce` is N at the wheels from the drivetrain this step, signed; `available` N the engine could give at this
 * throttle with the clutch locked; `clutch` 0..1 bite; `coupled` the clutch locked onto a moving bike; `mass` kg. `grip` is the fraction of
 * the drive the tyres put down, from the physics (traction.js), and without it worked out from tyreGrip and mudGrip. `ratio` is the range:
 * 1 in high, an automatic's `lowRatio` in low, where the CVT shifts up and the wheels turn the engine over as if it were going that much faster.
 */
export interface LoadStep {
  throttle: number;
  brake: number;
  forwardSpeed: number;
  reverse: boolean;
  driveForce: number;
  available: number;
  clutch: number;
  coupled: boolean;
  mass: number;
  wheels: readonly LoadWheel[];
  grip?: number | null;
  ratio?: number;
}

/**
 * Fraction of the drive force the tyres can put down, from how hard each one is
 * pressed into the ground and how muddy it is there. The physics never spins a
 * wheel, so this is only heard and felt through the engine. `request` is the drive force asked for, N, split evenly across the wheels;
 * `tyreGrip` and `mudGrip` the grip per newton of wheel load on grass and in mud.
 */
export function tractionFraction(wheels: readonly LoadWheel[], request: number, { tyreGrip, mudGrip }: { tyreGrip: number; mudGrip: number }): number {
  if (!wheels.length) return 0;
  if (request <= 0) return 1;
  const each = request / wheels.length;
  let put = 0;
  for (const w of wheels) {
    if (!w.contact) continue;
    const grip = tyreGrip + (mudGrip - tyreGrip) * clamp(w.mud, 0, 1);
    put += Math.min(each, Math.max(0, w.force) * grip);
  }
  return put / request;
}

export class EngineLoad {
  declare params: LoadParams;
  declare put: number;
  declare accelForce: number;
  declare prevSpeed: number | null;
  declare grip: number;
  declare driveLoad: number;
  declare resistLoad: number;
  declare overrunRpm: number;

  constructor(params: LoadParams) {
    this.params = params;
    this.put = 0; // smoothed drive force the tyres put down, N
    this.accelForce = 0; // smoothed mass x forward acceleration, N
    this.prevSpeed = null;
    this.grip = 1; // fraction of the drive force the tyres put down
    this.driveLoad = 0; // how hard the wheels hold the engine back, 0..1
    this.resistLoad = 0; // the part of that from climbing, mud or being blocked, 0..1
    this.overrunRpm = 0; // rpm above idle the wheels turn the engine at, throttle shut
  }

  update(dt: number, { throttle, brake, forwardSpeed, reverse, driveForce, available, clutch, coupled, mass, wheels, grip, ratio = 1 }: LoadStep): this {
    const p = this.params;
    const prev = this.prevSpeed;
    const a = prev !== null && dt > 0 ? (forwardSpeed - prev) / dt : 0;
    this.prevSpeed = forwardSpeed;
    // The drive force and the acceleration it makes are smoothed alike, so
    // the difference between them (the resistance) doesn't lag behind either.
    const k = dt > 0 ? Math.min(1, dt / p.loadSmoothing) : 0;

    const dir = reverse ? -1 : 1;
    const speed = Math.abs(forwardSpeed);
    let contact = 0;
    let mud = 0;
    for (const w of wheels) {
      if (!w.contact) continue;
      contact++;
      mud += w.mud;
    }
    mud = contact ? mud / contact : 0;
    contact /= wheels.length || 1;

    // Of the force the tyres put down, whatever isn't speeding the bike up is
    // going into the hill, the mud or whatever's in the way.
    const push = Math.max(0, driveForce * dir);
    this.grip = push <= 0 ? 1 : (grip ?? tractionFraction(wheels, push, p));
    this.put += (push * this.grip - this.put) * k;
    this.accelForce += (mass * a * dir - this.accelForce) * k;
    const put = this.put;
    const resisting = Math.max(0, put - this.accelForce) * contact;
    const accelerating = clamp(this.accelForce, 0, put);
    // Pulling away the CVT sits in its lowest ratio with the clutch slipping, so
    // the engine feels the whole job of getting the bike moving. Once it's
    // shifting up it holds the revs and only the resistance really counts.
    const launch = 1 - smoothstep(0, p.cvtShiftSpeed, speed / ratio);
    const accelWeight = p.cruiseAccelLoad + (p.launchLoad - p.cruiseAccelLoad) * launch;
    // Churning through mud takes effort the physics doesn't charge for.
    const resistShare = (available > 0 ? resisting / available : 0) + p.mudLoad * mud * contact * this.grip;
    const accelShare = available > 0 ? (accelWeight * accelerating) / available : 0;

    const driving = throttle > 0 && push > 0;
    const engaged = driving ? (coupled ? 1 : clutch) : 0;
    this.driveLoad = clamp((accelShare + resistShare) * engaged, 0, 1);
    this.resistLoad = clamp(resistShare * engaged, 0, 1);

    // Throttle shut with the clutch locked, the wheels turn the engine over a
    // little faster than idle, more so the faster it rolls. Braking keeps the
    // existing braking drag instead.
    this.overrunRpm =
      coupled && throttle < 0.05 && brake === 0 && contact > 0
        ? Math.min(p.overrunMaxRpm, (speed / ratio) * p.overrunRpmPerMs)
        : 0;
    return this;
  }
}
