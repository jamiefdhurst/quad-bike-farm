// Tyre grip on grass, mud and puddles, and wheelspin. Pure logic, no Rapier.
//
// The driven wheels are locked together (a solid rear axle, and a front diff
// that's as good as locked on a farm quad), so they share one drive force in
// proportion to the grip each has. If the drive asks for more than all of them
// can take, they spin up together: less of the force gets through, and spinning
// tyres hold less sideways, so the back steps out when you power through mud.

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/** The vehicle params the grip reads. */
export interface GripParams { grassFrictionSlip: number; mudFrictionSlip: number; puddleFrictionSlip: number }

/** The vehicle params the wheelspin reads. */
export interface SpinParams { driveGrip: number; spinRange: number; spinRiseRate: number; spinFallRate: number; spinDriveLoss: number; spinSideLoss: number }

/** One wheel as the drive sees it: driven or not, its load (N), its grip (friction slip) and whether it touches the ground. */
export interface TractionWheel { driven: boolean; load: number; grip: number; contact: unknown }

/**
 * Grip coefficient (Rapier friction slip) for a mix of grass, mud and puddle, each 0..1. `firm` scales the grip of the ground under the mud:
 * more on tarmac, less on wet stubble (world/surfaces.js).
 */
export function surfaceGrip(p: GripParams, mud: number, puddle: number, firm = 1): number {
  const firmGrip = p.grassFrictionSlip * firm;
  const ground = firmGrip + (p.mudFrictionSlip - firmGrip) * clamp(mud, 0, 1);
  return ground + (p.puddleFrictionSlip - ground) * clamp(puddle, 0, 1);
}

/** Whether wheel `front` is driven, from the fourWheelDrive setting. */
export function isDriven(p: { fourWheelDrive: number }, front: unknown): boolean {
  return !front || p.fourWheelDrive > 0.5;
}

export class Traction {
  declare spin: number;
  declare demand: number;
  declare putDown: number;
  declare gripScale: number;
  declare forces: Float32Array;
  declare grips: Float32Array;

  constructor(wheelCount = 4) {
    this.spin = 0; // 0..1, how hard the driven wheels are spinning
    this.demand = 0; // drive force asked for over the grip available (1 = on the limit)
    this.putDown = 1; // fraction of the drive force that got through to the ground
    this.gripScale = 1; // the diff lock's extra bite on the drive (driveMode.js), set by the quad
    this.forces = new Float32Array(wheelCount);
    this.grips = new Float32Array(wheelCount);
  }

  /** `driveForce` is the total newtons at the wheels, signed. Afterwards forces[i] is the drive force for wheel i, grips[i] its friction slip. */
  update(dt: number, driveForce: number, wheels: readonly TractionWheel[], p: SpinParams): this {
    let capacity = 0;
    let driven = 0;
    for (const w of wheels) {
      if (!w.driven) continue;
      driven++;
      if (w.contact) capacity += w.grip * w.load;
    }
    const driveGrip = p.driveGrip * this.gripScale;
    capacity *= driveGrip;
    const want = Math.abs(driveForce);
    // Airborne, the wheels spin freely with any throttle.
    this.demand = capacity > 1 ? want / capacity : want > 1 ? 10 : 0;
    const target = clamp((this.demand - 1) / p.spinRange, 0, 1);
    const rate = target > this.spin ? p.spinRiseRate : p.spinFallRate;
    this.spin += (target - this.spin) * Math.min(1, rate * dt);

    // What gets through: up to the grip, less once the tyres are spinning.
    const through = Math.min(want, capacity * (1 - p.spinDriveLoss * this.spin));
    this.putDown = want > 1 ? through / want : 1;
    const sign = Math.sign(driveForce);
    for (let i = 0; i < wheels.length; i++) {
      const w = wheels[i];
      let f = 0;
      if (w.driven) {
        if (capacity > 1) f = w.contact ? (through * w.grip * w.load * driveGrip) / capacity : 0;
        else f = want / driven;
      }
      this.forces[i] = sign * f;
      this.grips[i] = w.grip * (w.driven ? 1 - p.spinSideLoss * this.spin : 1);
    }
    return this;
  }

  /** Extra tyre surface speed over the ground from wheelspin, m/s, for the visual wheels and mud. */
  spinSlip(p: { spinSlipSpeed: number }): number {
    return this.spin * p.spinSlipSpeed;
  }
}
