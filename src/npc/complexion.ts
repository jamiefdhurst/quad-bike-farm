// The colour in a girl's face from the weather and the ride. Pure logic, no Three.js. On a frosty morning her cheeks go pink high up, her
// nose and ears pinker, and the rest of her face paler; wind and a fast ride on an open vehicle bring up the same pink on her cheeks and
// nose whatever the temperature; on a hot afternoon an even warm flush comes up across her face and the back of her neck. Each builds over
// about a minute and fades over a few, so the colour is still there after the ride. Jess has freckles, more in summer. The look is
// effects/girlMud.ts, on her skin.

export const DEFAULT_COMPLEXION_PARAMS = {
  coldFrom: 9, // °C below which the cold starts to colour her
  coldFull: -3, // °C at which it is at its fullest
  windShare: 0.25, // how much a full gale (the weather's wind 1.9) adds to the pink on her cheeks and nose
  rideFrom: 4, // m/s on an open vehicle before the wind of the ride colours her
  rideFull: 16, // m/s (about 36 mph) at which it is at its fullest
  rideShare: 0.7, // how much a fast ride adds to the pink, at its fullest
  paleShare: 0.8, // how pale the rest of her face goes at the fullest cold
  warmFrom: 21, // °C above which the heat flushes her
  warmFull: 29, // °C at which it is at its fullest
  rise: 0.025, // how fast the colour comes up, a second (about a minute to full)
  fall: 0.007, // and how fast it goes (about three minutes)
};

export const COMPLEXION_PARAM_RANGES = {
  coldFrom: [-10, 20, 0.5],
  coldFull: [-20, 10, 0.5],
  windShare: [0, 1, 0.05],
  rideFrom: [0, 15, 0.5],
  rideFull: [2, 30, 0.5],
  rideShare: [0, 1, 0.05],
  paleShare: [0, 1, 0.05],
  warmFrom: [10, 35, 0.5],
  warmFull: [15, 40, 0.5],
  rise: [0.001, 0.2, 0.001],
  fall: [0.001, 0.2, 0.001],
};

/** How many freckles a girl with `base` (characters.js, 0 for none) has in each season: fullest in summer, about half in winter. */
export const FRECKLE_SEASON: Record<string, number | undefined> & { spring: number } = { summer: 1, spring: 0.75, autumn: 0.7, winter: 0.5 };

type ComplexionParams = typeof DEFAULT_COMPLEXION_PARAMS;

/** The colour in her face now (0..1 each), and her freckles, this season's and her own. */
export interface Complexion { flush: number, pale: number, warm: number, freckles: number, base: number }

/** What colours her: temperature (°C), the weather's wind, her vehicle's speed (m/s). */
export interface ComplexionCtx { temperature: number, wind?: number | null, speed?: number | null }

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ramp = (from: number, full: number, v: number) => (from === full ? (v >= full ? 1 : 0) : clamp01((v - from) / (full - from)));

export function freckleAmount(base: number | null | undefined, season: string): number {
  return clamp01((base ?? 0) * (FRECKLE_SEASON[season] ?? FRECKLE_SEASON.spring));
}

/** `freckles`: her base amount (0..1). */
export function createComplexion(freckles = 0): Complexion {
  return { flush: 0, pale: 0, warm: 0, freckles: clamp01(freckles), base: clamp01(freckles) };
}

/**
 * What the colour heads towards now. `ctx`: temperature (°C, as it is now), wind (the weather's, about 0.3 to 1.9), speed (m/s, her
 * vehicle's, 0 on foot or in a closed cab).
 */
export function complexionTarget(ctx: ComplexionCtx, p: ComplexionParams): { flush: number, pale: number, warm: number } {
  const cold = ramp(p.coldFrom, p.coldFull, ctx.temperature);
  const wind = clamp01((ctx.wind ?? 0) / 1.9) * p.windShare;
  const ride = ramp(p.rideFrom, p.rideFull, Math.abs(ctx.speed ?? 0)) * p.rideShare;
  return {
    flush: clamp01(cold + (wind + ride) * (1 - cold * 0.5)),
    pale: cold * p.paleShare,
    warm: ramp(p.warmFrom, p.warmFull, ctx.temperature),
  };
}

/** One step: `s` eased towards the target, coming up at `rise` and going at `fall`. `season` sets her freckles. */
export function updateComplexion(s: Complexion, dt: number, ctx: ComplexionCtx, p: ComplexionParams, season: string): Complexion {
  const t = complexionTarget(ctx, p);
  const colours: ('flush' | 'pale' | 'warm')[] = ['flush', 'pale', 'warm'];
  for (const k of colours) {
    const rate = (t[k] > s[k] ? p.rise : p.fall) * dt;
    s[k] = t[k] > s[k] ? Math.min(t[k], s[k] + rate) : Math.max(t[k], s[k] - rate);
  }
  s.freckles = freckleAmount(s.base, season);
  return s;
}
