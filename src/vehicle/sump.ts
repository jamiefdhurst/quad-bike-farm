// The engine oil in a four-stroke's sump. Each game one quad burns oil (blue smoke on the overrun), the rest lose a trickle, and a
// low sump ticks, then knocks, then seizes: the engine's own scuffing (see engine/lubrication.js) does the knocking and seizing, this
// is the level it reads. A dipstick tells you where it is; a bottle tops it up. Pure logic, no Three.js.

import type { Random } from '../core/saveData.ts';

export const DEFAULT_SUMP_PARAMS = {
  burnerLow: 0.45, // the oil burner starts the game with its sump somewhere in this range (1 is the top mark)...
  burnerHigh: 0.8,
  normalLow: 0.55, // ...and the others from this range, so now and then one is low without being the burner
  normalHigh: 1,
  burnPerWork: 0.00003, // level the burner loses a second at full work (half the sump in about four hours flat out, #1168; the others trickle at a fifth of that)
  trickle: 0.000006, // and the others (about ten hours of riding to go from the top mark to the bottom one)
  minMark: 0.3, // the bottom mark on the dipstick
  lampFrom: 0.18, // the OIL lamp lights while it's running under this level (it flickers at idle, where the pressure is lowest)
  burnSmokeFrom: 0.02, // overrun throttle at which a burner's blue smoke shows
  pourRate: 0.06, // level a second added from a bottle (about fifteen seconds from the bottom mark to the top)
  readNoise: 0.04, // how closely you can read a stick: it reads to about this much either way, never more than the real level
  bottleRange: 8, // metres a quad can be from the oil bottle for you to top it up from it
  amyTopUpMargin: 0.15, // Amy tops it up if it's under the bottom mark by this much or less above it (she likes it well up)
  maxLevel: 1.4, // the most the sump will hold: past the top mark it is overfilled, and the pour carries on if you hold the key
  overFrom: 1.04, // over the top mark by this much it starts to hurt (blue smoke, oil into the air box)...
  overFull: 1.25, // ...and is as bad as it gets here
  airboxRate: 0.012, // oil into the air box a second at full overfill and full work (about a minute and a half to soak it)
  airboxDry: 0.004, // and out of it a second once the sump is back to the line (about four minutes to dry)
  airboxClog: 0.6, // how much a soaked air box chokes the engine, as dirt in the filter would (sluggish, rich, darker smoke)
  overSmoke: 0.5, // blue smoke from a full overfill, and a soaked air box adds to it
  drainRate: 0.1, // level a second let out at the drain plug (about four seconds from a good overfill to the line)
  amyChecks: 0.9, // chance Amy checks the dipstick before she rides a quad (Jess never does)
};

export const SUMP_PARAM_RANGES = {
  burnerLow: [0.1, 1, 0.05],
  burnerHigh: [0.1, 1, 0.05],
  normalLow: [0.1, 1, 0.05],
  normalHigh: [0.1, 1, 0.05],
  burnPerWork: [0, 0.01, 0.0001],
  trickle: [0, 0.001, 0.00001],
  minMark: [0.05, 0.6, 0.01],
  lampFrom: [0.02, 0.5, 0.01],
  burnSmokeFrom: [0, 0.3, 0.01],
  pourRate: [0.005, 0.5, 0.005],
  readNoise: [0, 0.2, 0.01],
  bottleRange: [1, 30, 0.5],
  amyTopUpMargin: [0, 0.5, 0.01],
  maxLevel: [1, 2, 0.05],
  overFrom: [1, 1.5, 0.01],
  overFull: [1.01, 2, 0.01],
  airboxRate: [0, 0.1, 0.001],
  airboxDry: [0, 0.05, 0.001],
  airboxClog: [0, 1, 0.05],
  overSmoke: [0, 1, 0.05],
  drainRate: [0.01, 1, 0.01],
  amyChecks: [0, 1, 0.05],
};

/** How overfilled a sump is, 0 (at or near the line) to 1 (as bad as it gets): too much oil blows past the rings and up the breather. */
export function overfill(level: number, P: Pick<SumpParams, 'overFrom' | 'overFull'> = DEFAULT_SUMP_PARAMS): number {
  return clamp((level - P.overFrom) / Math.max(0.01, P.overFull - P.overFrom), 0, 1);
}

type SumpParams = typeof DEFAULT_SUMP_PARAMS;

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Whether a vehicle has a sump to speak of: every four-stroke, petrol or diesel (the two-strokes mix theirs in the petrol). */
export function hasSump({ strokes = 4 }: { strokes?: number }): boolean {
  return strokes !== 2;
}

/** Which of the quads with a sump burns oil this game: one, picked from the seed's random. Returns the id, or null if there are none. */
export function pickBurner<T>(ids: readonly T[], random: Random): T | null {
  return ids.length ? ids[Math.floor(random() * ids.length)] : null;
}

/** One sump's starting level. */
export function startLevel(burner: unknown, random: Random, P: SumpParams = DEFAULT_SUMP_PARAMS): number {
  return burner ? lerp(P.burnerLow, P.burnerHigh, random()) : lerp(P.normalLow, P.normalHigh, random());
}

export class Sump {
  declare level: number;
  declare airbox: number;
  declare burner: boolean;
  declare params: SumpParams;
  declare checked: boolean;

  /** `burner`: this is the quad that burns oil. */
  constructor({ level = 1, burner = false, params = DEFAULT_SUMP_PARAMS }: { level?: number; burner?: boolean; params?: SumpParams } = {}) {
    this.level = clamp(level, 0, params.maxLevel ?? 1);
    this.airbox = 0; // 0..1 oil that has been blown into the air box, until it dries out
    this.burner = burner;
    this.params = params;
    this.checked = false; // somebody has had the stick out since the engine last ran
  }

  /** Burns oil for a step. `work` is how hard the engine's going, 0..1, as the engine's lubrication reckons it. */
  step(dt: number, { running, work }: { running: unknown; work: number }): void {
    if (!running) {
      this.airbox = Math.max(0, this.airbox - dt * this.params.airboxDry * 0.5); // it dries a little even when stood
      return;
    }
    const P = this.params;
    // Overfilled and working, oil goes up the breather into the air box; with the sump at the line it slowly dries.
    const over = this.over;
    this.airbox = clamp(this.airbox + dt * (P.airboxRate * over * (0.3 + work) - (over > 0 ? 0 : P.airboxDry)), 0, 1);
    this.level = Math.max(0, this.level - dt * (this.burner ? P.burnPerWork * work : P.trickle * (0.3 + work)));
    this.checked = false;
  }

  /** Oil from a bottle. Returns the level taken (0 when it's already at the top mark). */
  pour(dt: number): number {
    const added = Math.min(this.params.maxLevel - this.level, this.params.pourRate * dt);
    this.level += added;
    return added;
  }

  /** Lets oil out at the drain plug, down to the top mark and no further. Returns the level let out. */
  drain(dt: number): number {
    const out = Math.min(Math.max(0, this.level - 1), this.params.drainRate * dt);
    this.level -= out;
    return out;
  }

  /** How overfilled it is, 0..1. */
  get over(): number {
    return overfill(this.level, this.params);
  }

  /** Whether it is past the top mark enough to matter (Amy drains it, the dipstick says so). */
  get tooMuch(): boolean {
    return this.level > this.params.overFrom;
  }

  /** Straight to the top mark: Amy topping it up, or a finished bench job. */
  fill(): void {
    this.level = 1;
  }

  /** Below the bottom mark, where Amy would top it up. */
  get low(): boolean {
    return this.level < this.params.minMark;
  }

  /** The blue smoke from too much oil, any throttle: the overfill itself and the oil soaked into the air box. 0..1. */
  overSmoke(): number {
    return clamp(this.over * this.params.overSmoke + this.airbox * 0.3, 0, 1);
  }

  /** How much a soaked air box chokes the engine, 0..1, to add to the filter's clog. */
  get airboxChoke(): number {
    return this.airbox * this.params.airboxClog;
  }

  /** The blue smoke on the overrun: only the burner's, with the throttle shut and the wheels turning the engine over, and more as it gets low. */
  burnSmoke(throttle: number, rpmAboveIdle: number): number {
    if (!this.burner || this.level <= 0.02 || throttle > this.params.burnSmokeFrom) return 0;
    return clamp(rpmAboveIdle / 2000, 0, 1) * clamp(0.4 + (1 - this.level), 0, 1);
  }
}

/**
 * The oil pressure lamp: lit with the ignition on and the engine not running (no pressure yet), and while it's running with the sump
 * low. Pressure is lowest at idle, so there it flickers, and once it's revved the lamp goes out unless the sump is very low.
 * `t` is the time in seconds, for the flicker. The dash adds the ignition: it's dark with the key off.
 */
export function oilPressureLamp(
  { running, level, rpm, idleRpm, t }: { running: unknown; level: number; rpm: number; idleRpm: number; t: number },
  P: Pick<SumpParams, 'lampFrom'> = DEFAULT_SUMP_PARAMS,
): boolean {
  if (!running) return true;
  if (level >= P.lampFrom) return false;
  if (rpm > idleRpm * 1.6) return level < P.lampFrom * 0.6;
  return Math.sin(t * 9) + Math.sin(t * 5.3) > -0.6;
}

/**
 * What the dipstick shows, from the real level and a little noise (`noise` is -1..1, so a reading is never a lie by more than readNoise).
 * Returns { reading: 0..1 (what you make of it), text }.
 */
export function readStick(level: number, noise = 0, P: SumpParams = DEFAULT_SUMP_PARAMS): { reading: number; text: string } {
  const reading = clamp(level + noise * P.readNoise, 0, P.maxLevel);
  let text: string;
  if (reading < 0.03) text = 'Nothing on the stick at all';
  else if (reading < P.minMark - 0.08) text = 'Well below the bottom mark';
  else if (reading < P.minMark) text = 'Just below the bottom mark';
  else if (reading < P.minMark + 0.15) text = 'On the bottom mark: it wants some';
  else if (reading < 0.85) text = 'Between the marks';
  else if (reading < P.overFrom) text = 'Up to the top mark';
  else if (reading < P.overFull) text = 'Over the top mark';
  else text = 'Right over the top mark: far too much';
  return { reading, text };
}
