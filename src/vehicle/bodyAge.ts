// A vehicle's body ageing with use (#123, was TODO 232). The wear layer (effects/wearLayer.ts) draws scuffs where hands and boots go,
// chipped edges, rust in the folds and faded plastics from one number, 0 new to 1 derelict; the spec deals it a starting `bodyWear`.
// Here that number grows: with the hours the engine runs (riding wears the edges and the places you sit, kick and load), with rain
// on it while it stands out in the open (the rust comes on), with sun on it out in the open (the plastics fade), and with each night
// it is left outside. It never goes below what was dealt and never past 1, and nothing takes it back off. Pure: no Three.js.

import { isFiniteNumber as num, prop } from '../core/saveData.ts';

export const DEFAULT_BODY_AGE_PARAMS = {
  perHour: 0.005, // wear for each hour the engine runs: about 0.1 over a fortnight's riding
  rainHour: 0.002, // wear for each game hour stood out in full rain
  sunHour: 0.0006, // wear for each game hour stood out in full sun
  nightOut: 0.004, // wear for a night left outside: the damp and the dew
};

export const BODY_AGE_PARAM_RANGES = {
  perHour: [0, 0.05, 0.001],
  rainHour: [0, 0.02, 0.0005],
  sunHour: [0, 0.01, 0.0001],
  nightOut: [0, 0.05, 0.001],
};

type BodyAgeParams = typeof DEFAULT_BODY_AGE_PARAMS;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/**
 * How much the body wears from `use`: { ridden: engine hours run, rain: game hours out in full rain, sun: game hours out in full
 * sun, nights: nights left outside }. Added to `wear`, never below `base` (what it was dealt) and never past 1.
 */
export function grow(
  wear: number, base: number, { ridden = 0, rain = 0, sun = 0, nights = 0 }: { ridden?: number; rain?: number; sun?: number; nights?: number } = {},
  p: BodyAgeParams = DEFAULT_BODY_AGE_PARAMS,
): number {
  const more = Math.max(0, ridden) * p.perHour + Math.max(0, rain) * p.rainHour + Math.max(0, sun) * p.sunHour + Math.max(0, nights) * p.nightOut;
  return clamp01(Math.max(base, wear + more));
}

/** One vehicle's body wear as it ages, and whether it is stood outside now (kept so the night can count). */
export class BodyAge {
  declare base: number;
  declare wear: number;
  declare outside: boolean;
  declare lastHours: number | null;

  constructor(base = 0) {
    this.base = clamp01(base);
    this.wear = this.base;
    this.outside = true;
    this.lastHours = null; // the hour meter when last looked at, so only the hours run since count
  }

  /**
   * One frame: `hours` is the engine's hour meter, `gameHours` the game time gone by, `rain` and `sun` 0..1 as the weather has
   * them, `covered` whether it is under a roof. Rain and sun only reach it out in the open.
   */
  update(
    { hours, gameHours = 0, rain = 0, sun = 0, covered = false }: { hours: unknown; gameHours?: number; rain?: number; sun?: number; covered?: boolean },
    p: BodyAgeParams = DEFAULT_BODY_AGE_PARAMS,
  ): void {
    const last = this.lastHours;
    const ridden = num(hours) && num(last) ? hours - last : 0;
    if (num(hours)) this.lastHours = hours;
    this.outside = !covered;
    const out = covered ? 0 : gameHours;
    this.wear = grow(this.wear, this.base, { ridden, rain: out * rain, sun: out * sun }, p);
  }

  /** Set from the debug panel or the console: anything 0..1. Set below what it was dealt, it grows on from there until the next load, which starts it again from what was dealt. */
  set(v: unknown): void {
    if (!num(v)) return;
    this.wear = clamp01(v);
    this.base = Math.min(this.base, this.wear);
  }

  capture(): { wear: number; outside: boolean } {
    return { wear: this.wear, outside: this.outside };
  }

  /** Puts back a saved body. A save without one keeps what was dealt; a saved wear is never taken below that. `s` is from the save, so checked. */
  restore(s: unknown): void {
    const wear = prop(s, 'wear');
    if (!s || !num(wear)) return;
    this.wear = clamp01(Math.max(this.base, wear));
    const outside = prop(s, 'outside');
    if (typeof outside === 'boolean') this.outside = outside;
  }
}

/** The body wear a buyer and the show's judge see: the grown value if the vehicle has one, otherwise what its spec dealt it. */
export function bodyWearOf(unit: { bodyAge?: { wear: number } | null; spec?: object | null }): number {
  const dealt = prop(unit.spec, 'bodyWear'); // every spec's is a number when it has one
  return unit.bodyAge?.wear ?? (typeof dealt === 'number' ? dealt : 0);
}
