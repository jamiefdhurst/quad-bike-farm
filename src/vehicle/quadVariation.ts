// Each game, every quad's warm idle, roughness and starting fuel are picked at
// random within the ranges in its spec (quadSpecs.js), so the bikes feel a bit
// different every time. Pure logic.

export const CLUTCH_MARGIN_RPM = 400; // the clutch must bite this far above idle, or the bike creeps

/** A value within [min, max], evenly spread, rounded to `step`. */
export function pickInRange([min, max]: readonly number[], random: () => number, step = 1): number {
  return Math.round((min + random() * (max - min)) / step) * step;
}

/** A warm idle within [min, max], evenly spread. */
export function pickIdle(range: readonly number[], random: () => number): number {
  return pickInRange(range, random);
}

/**
 * Sets the warm idle and scales what depends on it, so a low idler isn't
 * stall-prone and a high idler doesn't creep. Changes the params objects in
 * place and returns the idle used.
 *
 * Safe ranges, from simulating warm and cold braking at the extremes: down to
 * about 650 (red), 950 (blue) and 900 (yellow). Below that a warm engine can
 * occasionally stall under hard braking.
 */
export function applyIdle(
  engineParams: { idleRpmWarm: number; stallRpm: number; loadDragRpm: number },
  vehicleParams: { clutchEngageRpm: number; clutchFullRpm: number; couplingRpm: number }, idle: number,
): number {
  const f = idle / engineParams.idleRpmWarm;
  engineParams.idleRpmWarm = Math.round(idle);
  // The stall point and the braking drag scale with the idle, which keeps the
  // margins the same: warm never stalls from braking, cold still can.
  engineParams.stallRpm = Math.round(engineParams.stallRpm * f);
  engineParams.loadDragRpm = Math.round(engineParams.loadDragRpm * f);
  const shortfall = Math.round(idle + CLUTCH_MARGIN_RPM - vehicleParams.clutchEngageRpm);
  if (shortfall > 0) {
    vehicleParams.clutchEngageRpm += shortfall;
    vehicleParams.clutchFullRpm += shortfall;
    vehicleParams.couplingRpm += shortfall;
  }
  return engineParams.idleRpmWarm;
}

/**
 * Picks this game's full-throttle revs from the spec's topRpmRange, if it has
 * one, and applies them. The redline keeps its gap below the top, so the dash
 * and the engine agree. Changes the params in place and returns the top rpm.
 */
export function applyTopRpm(
  spec: { topRpmRange?: readonly number[] }, engineParams: { maxRpm: number; redlineRpm: number; designRpm: number }, random: () => number,
): number {
  if (!spec.topRpmRange) {
    engineParams.designRpm = engineParams.maxRpm;
    return engineParams.maxRpm;
  }
  const gap = engineParams.maxRpm - engineParams.redlineRpm;
  engineParams.maxRpm = pickInRange(spec.topRpmRange, random, 50);
  engineParams.redlineRpm = engineParams.maxRpm - gap;
  engineParams.designRpm = engineParams.maxRpm; // what it was built for: revving past it later (the rev limiter) wears it
  return engineParams.maxRpm;
}

/**
 * Picks this game's roughness and starting fuel from the spec's ranges, if it
 * has them, and applies them. Returns what was picked.
 */
export function applyVariation(
  spec: { roughnessRange?: readonly number[]; fuelRange?: readonly number[] }, engineParams: { baseRoughness: number },
  fuel: { setLitres(litres: number): void; litres: number }, random: () => number,
): { roughness: number; litres: number } {
  if (spec.roughnessRange) engineParams.baseRoughness = pickInRange(spec.roughnessRange, random, 0.01);
  if (spec.fuelRange) fuel.setLitres(pickInRange(spec.fuelRange, random, 0.1));
  return { roughness: engineParams.baseRoughness, litres: fuel.litres };
}
