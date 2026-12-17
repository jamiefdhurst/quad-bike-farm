// Snow chains for the Tor and the Crag (#142, was TODO 251): a set for each wheel, carried in a canvas bag in the back and fitted or taken
// off at the wheel by holding E, slower the colder your hands are. In snow a chained wheel grips nearly as well as on bare ground (the
// `chains` share in world/surfaces.ts surfaceFeel); off the snow it grips a little less, clanks, and the chain and the tyre under it wear.
// Pure logic, no Three.js: the model is snowChainsModel.js, the prompts and the sound snowChainsHost.js.

import { isFiniteNumber, prop } from '../core/saveData.ts';

export const DEFAULT_SNOW_CHAIN_PARAMS = {
  fitSeconds: 14, // seconds of holding E to fit a chain to one wheel with warm hands: laid over the tyre, hooked, tensioned
  offSeconds: 6, // and to take one off again
  coldFrom: 6, // degrees C: colder than this and your fingers slow the job down...
  coldAt: -4, // ...to the slowest at this
  coldSlow: 1.8, // times as long at the slowest
  wearPerMetre: 0.00008, // a chain's wear (0 new, 1 worn through) a metre driven off the snow: about 12 km of tarmac wears a set out
  tyreWear: 2.5, // times as fast a chained tyre's tread wears off the snow
  wornGain: 0.5, // share of a chain's grip in snow still there when it is worn right through
  snowFrom: 0.15, // snow cover (0..1) under which a chain counts as off the snow: it wears, and clanks
};

export const SNOW_CHAIN_PARAM_RANGES = {
  fitSeconds: [2, 60, 1],
  offSeconds: [1, 30, 1],
  coldFrom: [-5, 15, 0.5],
  coldAt: [-15, 5, 0.5],
  coldSlow: [1, 4, 0.1],
  wearPerMetre: [0, 0.001, 0.00001],
  tyreWear: [1, 6, 0.1],
  wornGain: [0, 1, 0.05],
  snowFrom: [0, 0.6, 0.01],
};

export const SNOW_CHAIN_PARAMS = { ...DEFAULT_SNOW_CHAIN_PARAMS }; // shared by every set, registered once

/** The wheels in the order the layouts list them, as a player reads them. */
export const WHEEL_NAMES = ['front left', 'front right', 'rear left', 'rear right'];

/** Which wheels have a chain on, as a player would say it: 'none', 'all four', or 'front left, rear right'. */
export function chainWheels(c: { count: number; fitted: readonly boolean[] }): string {
  if (!c.count) return 'none';
  if (c.count === c.fitted.length) return 'all four';
  return c.fitted.map((on, i) => (on ? WHEEL_NAMES[i] : null)).filter(Boolean).join(', ');
}

type ChainParams = typeof DEFAULT_SNOW_CHAIN_PARAMS;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** How many times as long the job takes at `celsius`: 1 with warm hands, `coldSlow` at `coldAt` and below. */
export function coldFactor(celsius: number, p: ChainParams = SNOW_CHAIN_PARAMS): number {
  if (!Number.isFinite(celsius) || celsius >= p.coldFrom) return 1;
  const span = Math.max(0.01, p.coldFrom - p.coldAt);
  return 1 + (p.coldSlow - 1) * clamp01((p.coldFrom - celsius) / span);
}

export class SnowChains {
  declare p: ChainParams;
  declare canFit: boolean;
  declare fitted: boolean[];
  declare wear: number[];
  declare progress: number[];

  /** `canFit`: whether this vehicle can have them (the Tor and the Crag). */
  constructor(canFit: unknown = false, wheels = 4, p: ChainParams = SNOW_CHAIN_PARAMS) {
    this.p = p;
    this.canFit = !!canFit;
    this.fitted = Array(wheels).fill(false);
    this.wear = Array(wheels).fill(0);
    this.progress = Array(wheels).fill(0); // how far through fitting or taking off each wheel's chain is, 0..1 (not kept)
  }

  /** How many are on. */
  get count(): number {
    return this.fitted.filter(Boolean).length;
  }

  /** How many sets are still in the bag (four in all). */
  get inBag(): number {
    return this.fitted.length - this.count;
  }

  fit(i: number): boolean {
    if (!this.canFit || i < 0 || i >= this.fitted.length) return false;
    this.fitted[i] = true;
    this.progress[i] = 0;
    return true;
  }

  remove(i: number): boolean {
    if (i < 0 || i >= this.fitted.length) return false;
    this.fitted[i] = false;
    this.progress[i] = 0;
    return true;
  }

  /** All four on, or all off (the debug panel and the console). */
  setAll(on: unknown): void {
    for (let i = 0; i < this.fitted.length; i++) (on ? this.fit(i) : this.remove(i));
  }

  /** Seconds the job on wheel `i` takes now: fitting or taking off, at `celsius`. */
  jobSeconds(i: number, celsius: number): number {
    return (this.fitted[i] ? this.p.offSeconds : this.p.fitSeconds) * coldFactor(celsius, this.p);
  }

  /**
   * One frame of holding E at wheel `i`: the job gets on. Returns 'done' when the chain has gone on or come off, true while it is under way,
   * and false when there is nothing to do (it can't have them).
   */
  work(i: number, dt: number, celsius: number): boolean | 'done' {
    if (!this.canFit || i < 0 || i >= this.fitted.length) return false;
    this.progress[i] = Math.min(1, this.progress[i] + dt / Math.max(0.1, this.jobSeconds(i, celsius)));
    if (this.progress[i] < 1) return true;
    if (this.fitted[i]) this.remove(i);
    else this.fit(i);
    return 'done';
  }

  /** A job left half done is lost once the vehicle moves off (the chain falls off the tyre, or is taken up again). */
  drop(): void {
    this.progress.fill(0);
  }

  /** How much of a chain's gain wheel `i` has, 0 (none on) to 1 (a new one on): what surfaceFeel takes as `chains`. */
  share(i: number): number {
    if (!this.fitted[i]) return 0;
    return 1 - (1 - this.p.wornGain) * clamp01(this.wear[i]);
  }

  /** Whether wheel `i` is off the snow with a chain on: it wears and clanks. */
  offSnow(i: number, snow: number): boolean {
    return !!this.fitted[i] && snow < this.p.snowFrom;
  }

  /**
   * Wheel `i` rolled `metres` over ground under `snow` cover (0..1): a chain on it wears while it is off the snow. Returns what the tyre's
   * own wear is multiplied by (1 without a chain, or on the snow).
   */
  roll(i: number, metres: number, snow: number): number {
    if (!this.offSnow(i, snow)) return 1;
    this.wear[i] = clamp01(this.wear[i] + Math.max(0, metres) * this.p.wearPerMetre);
    return this.p.tyreWear;
  }

  /** The metres wheel `i`'s tyre wears as, having rolled `metres` over `snow` cover: its chain wears, and a chained tyre off the snow wears faster. */
  tyreMetres(i: number, metres: number, snow: number): number {
    return metres * this.roll(i, metres, snow);
  }

  /** New chains, still where they were ("Put it right"). */
  renew(): void {
    this.wear.fill(0);
  }

  capture(): { fitted: boolean[]; wear: number[] } | null {
    return this.canFit ? { fitted: [...this.fitted], wear: [...this.wear] } : null;
  }

  /** `s` is from the save, so each wheel's value is checked before it is taken. */
  restore(s: unknown): void {
    if (!s || !this.canFit) return;
    const fitted: unknown = prop(s, 'fitted');
    const wear: unknown = prop(s, 'wear');
    if (Array.isArray(fitted)) fitted.slice(0, this.fitted.length).forEach((v: unknown, i) => (this.fitted[i] = v === true));
    if (Array.isArray(wear)) wear.slice(0, this.wear.length).forEach((v: unknown, i) => (this.wear[i] = isFiniteNumber(v) ? clamp01(v) : 0));
  }
}
