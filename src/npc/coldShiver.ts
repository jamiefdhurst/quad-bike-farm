// A soaked girl shivering on the move (#608): walking, sat on the back, on a bale or driving, so the cold reads from across the yard
// (principle 2). Pure: how much of it there is for how cold the rain has made her (soaking.js `cold`), and the turns for this moment.
// companionShiver.js lays them on her as a rig poser before anything that places her hands, so her hands stay where they were going.
// Stood about she has the `shiver` idle (poseMoves.js STANDING_IDLES) instead, arms wrapped round herself. The tremor is two sines
// rather than noise, so it draws on no random stream. Its tuning is in DEFAULT_SOAK_PARAMS (`shiver*`), the "Soaked girls" group.

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const TAU = Math.PI * 2;

/** The shiver's tuning (soaking.js DEFAULT_SOAK_PARAMS' `shiver*`). */
export interface ShiverParams {
  shiverFrom: number, shiverRate: number, shiverShake: number, shiverHunch: number, shiverShrug: number, shiverHead: number, shiverEase: number,
}

/** The turns for a moment of it: see shiverAmounts. */
export interface ShiverTurns { hunch: number, shrug: number, head: number, shakeX: number, shakeZ: number, shakeShrug: number }

/** How much she shivers, 0..1, for how cold she is: nothing below `shiverFrom`, all of it at her coldest. */
export function shiverShare(cold: number, p: Pick<ShiverParams, 'shiverFrom'>): number {
  return clamp01((cold - p.shiverFrom) / Math.max(1e-3, 1 - p.shiverFrom));
}

/**
 * The turns, in radians, at share `k` (0..1), `t` seconds in, offset by `phase` so the two girls don't shake in step: `hunch` her
 * upper back over, `shrug` her shoulders up, `head` down, and the tremor: `shakeX` forward and back, `shakeZ` side to side, `shakeShrug`
 * in her shoulders. Every one is in proportion to `k`. `out` is filled and returned, so a frame makes no garbage.
 */
export function shiverAmounts(
  k: number,
  t: number,
  phase: number,
  p: Pick<ShiverParams, 'shiverRate' | 'shiverShake' | 'shiverHunch' | 'shiverShrug' | 'shiverHead'>,
  out: Partial<ShiverTurns> = {},
): ShiverTurns {
  const a = TAU * p.shiverRate * t + phase;
  const s = p.shiverShake * k;
  // Filled in place, in this order: Object.assign hands back the same object.
  return Object.assign(out, {
    hunch: p.shiverHunch * k,
    shrug: p.shiverShrug * k,
    head: p.shiverHead * k,
    // Two tremors a little apart in speed, so it doesn't tick like a metronome.
    shakeX: s * (0.7 * Math.sin(a) + 0.3 * Math.sin(a * 1.37 + 1.3)),
    shakeZ: s * 0.7 * Math.sin(a * 0.83 + 2.1),
    shakeShrug: s * Math.sin(a * 1.13 + 0.6),
  });
}

/** Her shiver eased in and out as she gets colder or something else takes over, and its own clock. */
export class ColdShiver {
  declare k: number;
  declare t: number;

  constructor() {
    this.k = 0;
    this.t = 0;
  }

  /** Steps it toward `target` (0..1, shiverShare of her cold, or 0 when it mustn't show), `quick` times its usual rate. Returns the share now. */
  update(dt: number, target: number, p: Pick<ShiverParams, 'shiverEase'>, quick = 1): number {
    this.k += (target - this.k) * Math.min(1, dt * p.shiverEase * quick);
    if (this.k < 1e-4 && target === 0) this.k = 0;
    this.t = this.k > 0 ? (this.t + dt) % 1000 : 0;
    return this.k;
  }
}
