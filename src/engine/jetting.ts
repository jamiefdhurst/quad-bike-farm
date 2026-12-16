// Jetting a two-stroke. Pure logic, no Three.js.
//
// The jet in a two-stroke's carb is sized for the air it breathes: cold air is dense, so it wants a bigger
// (richer) jet, and hot air thin, so a smaller (leaner) one. The jet kit in the toolbox changes the main jet
// in whole sizes either side of the one it came with. The right size for the day is a fraction, so a size
// is never quite perfect, but the closest one is near enough to be the cleanest power the engine makes.
// `error` is the jet size less the right size: negative is lean, positive rich.

import type { EngineParams } from './engineParams.ts';

type JetParams = Pick<EngineParams, 'airRefDamp' | 'jetRefCelsius' | 'jetPerDegree' | 'jetPerDamp'> & { boreJet?: number };

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** The jet size (in sizes from stock, fractional) the day wants: 0 at the reference temperature, bigger in the cold, smaller in the heat. */
export function idealJet(celsius: number, p: JetParams, bore = 0, damp = p.airRefDamp): number {
  // A big-bore barrel breathes more, so it wants a richer jet again (see bigBore.js). Damp air is thin, so it wants a smaller one.
  return (p.jetRefCelsius - celsius) * p.jetPerDegree + bore * (p.boreJet ?? 0) - (damp - p.airRefDamp) * p.jetPerDamp;
}

/** How far the fitted jet is from the right one for the day: negative lean, positive rich. */
export function jetError(jet: number, celsius: number, p: JetParams, bore = 0, damp = p.airRefDamp): number {
  return jet - idealJet(celsius, p, bore, damp);
}

/** 0..1 how lean it is enough to hurt: nothing inside `jetLeanSafe` sizes, full at `jetLeanFull`. */
export function leanStarve(error: number, p: Pick<EngineParams, 'jetLeanSafe' | 'jetLeanFull'>): number {
  return clamp01((-error - p.jetLeanSafe) / Math.max(0.01, p.jetLeanFull - p.jetLeanSafe));
}

/** 0..1 how well it's jetted: 1 on the nose (inside `jetTrueWithin`), fading to 0 at `jetTrueFade` sizes out either way. */
export function jetTrue(error: number, p: Pick<EngineParams, 'jetTrueWithin' | 'jetTrueFade'>): number {
  const off = Math.abs(error);
  return clamp01(1 - (off - p.jetTrueWithin) / Math.max(0.01, p.jetTrueFade - p.jetTrueWithin));
}

/** The mixture a jet error adds: richer or leaner in proportion. */
export function jetMixture(error: number, p: Pick<EngineParams, 'jetMixture'>): number {
  return error * p.jetMixture;
}

/** What the jet is called on the panel: "stock", "2 sizes bigger" and so on. */
export function jetText(jet: number): string {
  if (jet === 0) return 'Stock jet';
  return `${Math.abs(jet)} size${Math.abs(jet) === 1 ? '' : 's'} ${jet > 0 ? 'bigger' : 'smaller'}`;
}

/** What it says it needs for the day, the way the box on the kit would: "leaner" or "richer". */
export function adviceText(celsius: number, p: JetParams, bore = 0, damp = p.airRefDamp): string {
  const ideal = idealJet(celsius, p, bore, damp);
  if (Math.abs(ideal) < 0.5) return 'the stock jet suits this weather';
  const sizes = Math.round(Math.abs(ideal));
  return `${celsius} °C wants about ${sizes} size${sizes === 1 ? '' : 's'} ${ideal > 0 ? 'bigger' : 'smaller'}`;
}
