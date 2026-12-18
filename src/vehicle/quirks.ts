// Quirks: each game every quad gets one to three small, permanent oddities from a pool (a fuel gauge that lies, a stiff fuel tap, a
// horn that works when it likes...). Nothing says which; you find out, or a girl who knows warns you. Unlike the faults that develop
// (faults.js) they are the quad's character and nobody fixes them, apart from the stiff tap, which frees up with use. Pure logic, no
// Three.js, so the effects are tested here and quad.js, game.ts and rideAudio.js only ask for the numbers.
import { hasChoke } from './controls.ts';
import { DASH_LAMPS, WARNING_LAMPS } from './dashState.ts';
import type { GaugeReading } from './tempGauge.ts';
import { isObjectLike, prop } from '../core/saveData.ts';

export type QuirkParams = typeof DEFAULT_QUIRK_PARAMS;

/** What of a spec decides which quirks could land on it (featuresOf reads these by name). */
interface QuirkSpec {
  id?: string;
  dashStyle?: string;
  tractor?: boolean;
  utv?: boolean;
  crag?: boolean;
  landRover?: boolean;
  car?: boolean;
  engine?: Parameters<typeof hasChoke>[0];
  fuel?: { noTap?: boolean };
}

/** What a quad has that a quirk could act on (featuresOf). */
export interface QuirkFeatures { fuelGauge: boolean; tempGauge: boolean; choke: boolean; tap: boolean; seat: boolean; horn: boolean; brakes: boolean; headlight: boolean }

export const QUIRK_KINDS = ['fuelHigh', 'fuelSticks', 'tempCold', 'chokeCreeps', 'tapStiff', 'seatSplit', 'hornFlaky', 'brakesPull', 'brakeSqueal', 'headlightFlicker'];

export const DEFAULT_QUIRK_PARAMS = {
  countTwo: 0.35, // chance a quad gets two quirks (one is the rest less the next)
  countThree: 0.15, // chance a quad gets three
  fuelHighPower: 0.6, // the fuel gauge shows level to this power, so below full it reads high (and empty still reads empty)
  fuelStickJump: 0.01, // per second moving that a sticking fuel needle gets a knock and jumps to the real level before sticking again
  tempColdCap: 0.12, // the temperature needle never gets past this share of the way from the air's temperature to warm
  chokeCreepRate: 0.25, // lever steps a second at full shake that the choke creeps back on, when running
  chokeCreepMax: 0.2, // the most the shake will pull the choke on to: two steps, a faster idle but under richTolerance on a warm engine
  tapStiffPresses: 3, // presses of F to get a fully stiff tap to move (they have to come within tapStiffWindow of each other)
  tapStiffWindow: 2, // seconds
  tapStiffFreed: 0.35, // how much of its stiffness each turn takes off, so a few turns and it's free
  seatWetRise: 0.08, // per second the split seat soaks up in rain out in the open
  seatWetDry: 0.0015, // per second it dries (about eleven minutes from soaked)
  seatWetFrom: 0.3, // how wet before sitting on it soaks you
  hornWorks: 0.55, // chance the flaky horn works when you press it
  hornCutOut: 0.7, // per second a working flaky horn dies mid-beep
  hornCutIn: 0.9, // per second a dead one splutters back while it's still held
  brakePull: 0.05, // radians the bars are pulled to the left under full braking
  squealSpeed: 1.5, // m/s above which a squealing brake squeals under braking
  flickerEvery: 2.5, // seconds between flickers on average (it is 0.4 to 1.6 times this)
  flickerDip: 0.12, // seconds a flicker lasts
  flickerDepth: 0.85, // how far the light drops in a flicker
};

export const QUIRK_PARAM_RANGES = {
  countTwo: [0, 1, 0.05],
  countThree: [0, 1, 0.05],
  fuelHighPower: [0.2, 1, 0.05],
  fuelStickJump: [0, 0.2, 0.005],
  tempColdCap: [0, 0.5, 0.01],
  chokeCreepRate: [0, 2, 0.05],
  chokeCreepMax: [0, 1, 0.1],
  tapStiffPresses: [1, 6, 1],
  tapStiffWindow: [0.5, 5, 0.1],
  tapStiffFreed: [0, 1, 0.05],
  seatWetRise: [0, 0.5, 0.01],
  seatWetDry: [0, 0.02, 0.0005],
  seatWetFrom: [0, 1, 0.05],
  hornWorks: [0, 1, 0.05],
  hornCutOut: [0, 5, 0.1],
  hornCutIn: [0, 5, 0.1],
  brakePull: [0, 0.2, 0.005],
  squealSpeed: [0, 6, 0.1],
  flickerEvery: [0.5, 15, 0.5],
  flickerDip: [0.02, 0.5, 0.01],
  flickerDepth: [0, 1, 0.05],
};

/** Dash styles that show a fuel level and an engine temperature themselves (the others need a pod fitted to show them). */
const GAUGE_DASHES = ['bruin', 'ursa', 'tor', 'crag', 'finch', 'griffin', 'vauclair'];

/**
 * What a quad has that a quirk could act on. `hasPod`: an accessory pod is fitted at the start, which reads the quad's fuel and
 * temperature senders. The gauge quirks only land where a gauge is there to show them.
 */
export function featuresOf(spec: object, hasPod = false): QuirkFeatures {
  const is = (key: keyof QuirkSpec): boolean => !!prop(spec, key); // read by name: every caller's spec is a different shape
  const dash = prop(spec, 'dashStyle');
  const engine = prop(spec, 'engine');
  const gauge = hasPod || (typeof dash === 'string' && GAUGE_DASHES.includes(dash));
  return {
    fuelGauge: gauge,
    tempGauge: gauge,
    choke: !is('tractor') && !is('utv') && !is('crag') && hasChoke(isObjectLike(engine) ? engine : undefined), // (Jess's Griffin is injected and your car a diesel: no choke)
    tap: !prop(prop(spec, 'fuel'), 'noTap'),
    seat: !is('tractor') && !is('utv') && !is('landRover') && !is('car') && prop(spec, 'id') !== 'asp' && prop(spec, 'id') !== 'tz65', // the Tor's or Crag's is a vinyl bench, the cars' are cloth
    horn: true,
    brakes: true,
    headlight: true,
  };
}

const NEEDS: Record<string, keyof QuirkFeatures> = {
  fuelHigh: 'fuelGauge',
  fuelSticks: 'fuelGauge',
  tempCold: 'tempGauge',
  chokeCreeps: 'choke',
  tapStiff: 'tap',
  seatSplit: 'seat',
  hornFlaky: 'horn',
  brakesPull: 'brakes',
  brakeSqueal: 'brakes',
  headlightFlicker: 'headlight',
};

/** The quirks a quad could have. */
export function applicableQuirks(features: Partial<QuirkFeatures>): string[] {
  return QUIRK_KINDS.filter((k) => features[NEEDS[k]]);
}

/** One to three quirks for a quad, never both of the fuel gauge ones. `random` is seeded, so `?seed=` repeats it. */
export function pickQuirks(features: Partial<QuirkFeatures>, random: () => number, P: QuirkParams = DEFAULT_QUIRK_PARAMS): string[] {
  const pool = applicableQuirks(features);
  const roll = random();
  const count = roll < P.countThree ? 3 : roll < P.countThree + P.countTwo ? 2 : 1;
  const picked: string[] = [];
  while (picked.length < count && pool.length) {
    const kind = pool.splice(Math.floor(random() * pool.length), 1)[0];
    picked.push(kind);
    const other = kind === 'fuelHigh' ? 'fuelSticks' : kind === 'fuelSticks' ? 'fuelHigh' : null;
    if (other && pool.includes(other)) pool.splice(pool.indexOf(other), 1);
  }
  return picked;
}

/**
 * What one girl believes a quad's quirks are: each real one she knows with probability `accuracy` (her diagnoseAccuracy),
 * and the less sure she is, the likelier she is to be convinced of one it hasn't got.
 */
export function girlKnowsQuirks(kinds: readonly string[], applicable: readonly string[], accuracy: number, random: () => number): string[] {
  const knows = kinds.filter(() => random() < accuracy);
  const spare = applicable.filter((k) => !kinds.includes(k));
  if (spare.length && random() < (1 - accuracy) * 0.5) knows.push(spare[Math.floor(random() * spare.length)]);
  return knows;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export class QuirkSet {
  declare kinds: string[];
  declare P: QuirkParams;
  declare random: () => number;
  declare stuckFuel: number;
  declare fuelKnocked: boolean;
  declare creep: number;
  declare tapStiff: number;
  declare tapPresses: number;
  declare tapWindow: number;
  declare seatWet: number;
  declare hornWorks: boolean;
  declare hornDown: boolean;
  declare hornSounding: boolean;
  declare flickerIn: number;
  declare flickerLeft: number;
  declare flickerLevel: number;
  declare blownLamp: string | null;

  constructor(kinds: readonly string[] = [], P: QuirkParams = DEFAULT_QUIRK_PARAMS, random: () => number = Math.random) {
    this.kinds = [...kinds];
    this.P = P;
    this.random = random;
    this.stuckFuel = lerp(0.2, 0.9, random()); // where a sticking needle is stuck
    this.fuelKnocked = false;
    this.creep = 0;
    this.tapStiff = 1; // 1 fully stiff, 0 free
    this.tapPresses = 0;
    this.tapWindow = 0;
    this.seatWet = 0;
    this.hornWorks = false;
    this.hornDown = false;
    this.hornSounding = false;
    this.flickerIn = lerp(0.4, 1.6, random()) * P.flickerEvery;
    this.flickerLeft = 0;
    this.flickerLevel = 1;
    this.blownLamp = null; // the farm's blown bulb (dealBlownBulb), by its lamp's name on this vehicle's dash, if it is this one
  }

  has(kind: string): boolean {
    return this.kinds.includes(kind);
  }

  /** The fuel level and engine temperature the dash shows, with this quad's lies in them. */
  dash<G extends GaugeReading>({ fuelLevel, gauge }: { fuelLevel: number; gauge: G }, dt: number, moving = false): { fuelLevel: number; gauge: G } {
    const P = this.P;
    let fuel = fuelLevel;
    if (this.has('fuelHigh')) fuel = Math.min(1, Math.max(0, fuelLevel)) ** P.fuelHighPower;
    if (this.has('fuelSticks')) {
      if (moving && this.random() < P.fuelStickJump * dt) this.stuckFuel = fuelLevel; // a knock frees it, then it sticks where it lands
      fuel = this.stuckFuel;
    }
    if (this.has('tempCold')) {
      // The needle never gets past this much of the way from the air to warm, whatever the engine is doing.
      const cap = gauge.air + P.tempColdCap * (gauge.warm - gauge.air);
      return { fuelLevel: fuel, gauge: { ...gauge, c: Math.min(gauge.c, cap) } };
    }
    return { fuelLevel: fuel, gauge };
  }

  /** How much the choke creeps on this frame (a `step` of the lever, or 0), shaken by a running engine. */
  chokeCreep(dt: number, { running, shake, choke }: { running: unknown; shake: number; choke: number }, step = 0.1): number {
    if (!this.has('chokeCreeps') || !running || choke >= this.P.chokeCreepMax - 1e-6) return 0;
    this.creep += dt * this.P.chokeCreepRate * Math.min(1, Math.max(0, shake));
    if (this.creep < 1) return 0;
    this.creep = 0;
    return step;
  }

  /** The player presses the fuel tap key: whether the tap actually turns this time. */
  pressTap(): boolean {
    if (!this.has('tapStiff') || this.tapStiff <= 0) return true;
    const needed = Math.max(1, Math.round(1 + this.tapStiff * (this.P.tapStiffPresses - 1)));
    this.tapPresses += 1;
    this.tapWindow = this.P.tapStiffWindow;
    if (this.tapPresses < needed) return false;
    this.tapPresses = 0;
    this.tapStiff = Math.max(0, this.tapStiff - this.P.tapStiffFreed);
    return true;
  }

  /** Bars pulled to the left (radians, positive is left) by braking. */
  brakePull(brake: number): number {
    return this.has('brakesPull') ? this.P.brakePull * Math.min(1, Math.max(0, brake)) : 0;
  }

  /** How hard a squealing brake squeals, 0..1. */
  squeal(brake: number, speed: number): number {
    if (!this.has('brakeSqueal') || speed < this.P.squealSpeed) return 0;
    return Math.min(1, Math.max(0, brake - 0.15)) * Math.min(1, speed / 5);
  }

  /** A split seat soaks up rain in the open and slowly dries. */
  seatStep(dt: number, { raining, covered }: { raining: unknown; covered: unknown }): void {
    if (!this.has('seatSplit')) return;
    const P = this.P;
    this.seatWet = Math.min(1, Math.max(0, this.seatWet + (raining && !covered ? P.seatWetRise : -P.seatWetDry) * dt));
  }

  get seatSoaks(): boolean {
    return this.has('seatSplit') && this.seatWet >= this.P.seatWetFrom;
  }

  /** Sitting down: soaks you if it's wet enough, and then it's soaked up less (your trousers have it now). */
  sitOn(): boolean {
    if (!this.seatSoaks) return false;
    this.seatWet = Math.max(0, this.seatWet - 0.3);
    return true;
  }

  /** Whether the horn sounds this frame, given whether it's held. A flaky one works when it likes and cuts in and out. */
  horn(dt: number, held: boolean): boolean {
    if (!this.has('hornFlaky')) return held;
    const P = this.P;
    if (held && !this.hornDown) this.hornWorks = this.random() < P.hornWorks;
    this.hornDown = held;
    if (!held) return (this.hornSounding = false);
    if (this.hornSounding) {
      if (this.random() < P.hornCutOut * dt) this.hornSounding = false;
    } else if (this.hornWorks) {
      this.hornSounding = true;
    } else if (this.random() < P.hornCutIn * dt) {
      this.hornSounding = true;
    }
    return this.hornSounding;
  }

  /** Per frame housekeeping: the tap's press window. */
  update(dt: number): void {
    if (this.tapWindow > 0 && (this.tapWindow -= dt) <= 0) this.tapPresses = 0;
  }

  /** The headlamp's brightness, 0..1 of normal: it dips for a moment every so often. */
  headlight(dt: number): number {
    if (!this.has('headlightFlicker')) return 1;
    const P = this.P;
    if (this.flickerLeft > 0) {
      this.flickerLeft -= dt;
      if (this.flickerLeft <= 0) {
        this.flickerLevel = 1;
        this.flickerIn = lerp(0.4, 1.6, this.random()) * P.flickerEvery;
      } else {
        this.flickerLevel = 1 - P.flickerDepth * (0.5 + 0.5 * this.random());
      }
    } else if ((this.flickerIn -= dt) <= 0) {
      this.flickerLeft = P.flickerDip * lerp(0.5, 1.5, this.random());
    }
    return this.flickerLevel;
  }
}

/** The warning lamps on a dash style that a blown bulb could be in (a lamp that warns of something; not R or N). */
export function bulbLamps(dashStyle: string | undefined): string[] {
  return (DASH_LAMPS[String(dashStyle)] ?? []).filter((k) => WARNING_LAMPS.includes(k)); // (a vehicle with no dash style has none)
}

/**
 * One blown bulb on the farm: one lamp on one vehicle that never lights, so the warning it would give is hidden. `candidates` are
 * { id, dashStyle }; from the farm's seed, so the same farm always has the same one. { id, lamp }, or null with no dash that has lamps.
 */
export function dealBlownBulb(candidates: readonly { id: string; dashStyle?: string }[], random: () => number): { id: string; lamp: string } | null {
  const withLamps = candidates.filter((c) => bulbLamps(c.dashStyle).length);
  if (!withLamps.length) return null;
  const pick = withLamps[Math.floor(random() * withLamps.length)];
  const lamps = bulbLamps(pick.dashStyle);
  return { id: pick.id, lamp: lamps[Math.floor(random() * lamps.length)] };
}
