// A previous owner's bodges (#165): one quad on each farm has been modified by someone before you. It has all three: a loud
// aftermarket exhaust (louder, and a little more drive), a light bar on the front rack with a toggle on the bars, wired to the battery
// past the key so it only lights with the key off, and a wrong-size tyre on one back corner, smaller than the rest, which pulls the
// quad to its side. Like the blown bulb it is dealt each load from the farm's seed, so the same farm always has it on the same quad and
// nothing about it goes in the save. Pure logic, no Three.js: the model is bodgeModel.js, the light is effects/vehicleLights.ts.

export const BODGE_KINDS = ['exhaust', 'lightBar', 'oddTyre'];

export const DEFAULT_BODGE_PARAMS = {
  exhaustLoud: 0.45, // how loud the aftermarket can is, as a share of a silencer taken right off (engine exhaustLoud)
  exhaustDrive: 0.06, // extra drive it gives, as a share of the engine's
  tyreScale: 0.9, // the odd tyre's radius against the others'
  tyrePull: 0.035, // radians the bars are pulled to the odd tyre's side once moving
  tyrePullSpeed: 4, // m/s by which the pull is full (it grows from nothing at a standstill)
  barCandela: 380, // the light bar at full, a wide flood beside the spotlamps' pencil
  barReach: 55, // metres: its light is gone by here
  barAngle: 0.5, // radians: half its spread
  barPenumbra: 0.55, // how soft its edge is
  barDip: 0.08, // radians it is aimed down
  barDrain: 0.0012, // battery per second it takes at full with the key off (about fourteen minutes from full to flat)
  barEase: 12, // how fast it comes up and goes out, per second
};

export const BODGE_PARAM_RANGES = {
  exhaustLoud: [0, 1, 0.05],
  exhaustDrive: [0, 0.3, 0.01],
  tyreScale: [0.7, 1, 0.01],
  tyrePull: [0, 0.15, 0.005],
  tyrePullSpeed: [0.5, 15, 0.5],
  barCandela: [0, 2000, 10],
  barReach: [10, 150, 1],
  barAngle: [0.1, 1, 0.01],
  barPenumbra: [0, 1, 0.01],
  barDip: [-0.2, 0.4, 0.01],
  barDrain: [0, 0.01, 0.0001],
  barEase: [1, 30, 0.5],
};

export const BODGE_PARAMS = { ...DEFAULT_BODGE_PARAMS }; // shared by every vehicle, registered once

/** The back wheels the odd tyre can be on, by index in the quad layout (wheel_rl, wheel_rr), with their side (1 left, -1 right). */
export const ODD_TYRE_WHEELS = [
  { index: 2, side: 1, name: 'rear left' },
  { index: 3, side: -1, name: 'rear right' },
];

/** Whether a vehicle could have been bodged: a four-wheeled quad with a front rack to bolt the light bar to. */
export function canBodge(
  spec: { tractor?: unknown; utv?: unknown; landRover?: unknown; car?: unknown }, { rack = false, wheels = 0 }: { rack?: unknown; wheels?: number } = {},
): boolean {
  return !!rack && wheels === 4 && !spec.tractor && !spec.utv && !spec.landRover && !spec.car;
}

/** The farm's bodged quad, from its seed: { id, tyre } with `tyre` the odd tyre's wheel index, or null if no vehicle could be. */
export function dealBodges(ids: readonly string[], random: () => number): { id: string; tyre: number } | null {
  if (!ids.length) return null;
  const id = ids[Math.floor(random() * ids.length)];
  const tyre = ODD_TYRE_WHEELS[Math.floor(random() * ODD_TYRE_WHEELS.length)].index;
  return { id, tyre };
}

export class Bodges {
  declare P: typeof DEFAULT_BODGE_PARAMS;
  declare kinds: string[];
  declare tyre: number;
  declare barOn: boolean;
  declare barLevel: number;

  constructor(P: typeof DEFAULT_BODGE_PARAMS = BODGE_PARAMS) {
    this.P = P;
    this.kinds = [];
    this.tyre = -1; // the odd tyre's wheel index, or -1
    this.barOn = false; // the toggle
    this.barLevel = 0;
  }

  has(kind: string): boolean {
    return this.kinds.includes(kind);
  }

  /** Gives it bodges (the deal, or the debug panel): a list of kinds, and the odd tyre's wheel if it has one. */
  set(kinds: readonly string[], tyre: number = ODD_TYRE_WHEELS[0].index): void {
    this.kinds = BODGE_KINDS.filter((k) => kinds.includes(k));
    this.tyre = this.has('oddTyre') ? tyre : -1;
    if (!this.has('lightBar')) {
      this.barOn = false;
      this.barLevel = 0;
    }
  }

  /** 0..1 how loud its exhaust is on its own (the engine takes the louder of this and its silencer's state). */
  get exhaustLoud(): number {
    return this.has('exhaust') ? this.P.exhaustLoud : 0;
  }

  /** Multiplier on the drive. */
  get driveFactor(): number {
    return this.has('exhaust') ? 1 + this.P.exhaustDrive : 1;
  }

  /** Wheel i's radius against the others' (the odd tyre is smaller). */
  tyreScale(i: number): number {
    return i === this.tyre ? this.P.tyreScale : 1;
  }

  /** Radians the bars are pulled (positive is left) at this speed, towards the odd tyre's side. */
  tyrePull(speed: number): number {
    const w = ODD_TYRE_WHEELS.find((x) => x.index === this.tyre);
    if (!w) return 0;
    return w.side * this.P.tyrePull * Math.min(1, Math.abs(speed) / Math.max(0.1, this.P.tyrePullSpeed));
  }

  /** The light bar's toggle (9). Returns the new state, or null with no light bar. */
  toggleBar(): boolean | null {
    if (!this.has('lightBar')) return null;
    this.barOn = !this.barOn;
    return this.barOn;
  }

  /**
   * Each step: the bar lights only with its toggle on and the key off (it is wired past the key), and with a battery to feed it.
   * Returns how much battery it took this step.
   */
  updateBar(dt: number, { keyOn, battery }: { keyOn: unknown; battery: number }): number {
    const target = this.has('lightBar') && this.barOn && !keyOn && battery > 0.02 ? 1 : 0;
    this.barLevel += (target - this.barLevel) * Math.min(1, this.P.barEase * dt);
    if (Math.abs(target - this.barLevel) < 0.005) this.barLevel = target;
    return this.barLevel > 0.02 ? this.P.barDrain * this.barLevel * dt : 0;
  }
}
