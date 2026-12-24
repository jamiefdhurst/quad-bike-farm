// A brand-new vehicle bought off the cork board (#1694, farm/classifieds.ts): nothing wrong with it, nothing worn, nothing a previous owner left.
// The panel's "Put it right" (debug/vehicleDebug.ts fixEverything) does most of it; on top of that it has matched new tyres at the right pressure,
// no quirks, no tinkering left in and no MOT wear, and it runs sweetly: its model's beat without a used one's lumpiness (#2124). The game runs it
// on every load, before the farm puts back what it remembers of the vehicle, so the wear it has had since is kept and only what is dealt fresh each
// load (quirks, a binding brake, a coolant leak, a sticky starter, its roughness) stays away.
// Pure: no Three.js. Tested in tests/pristine.test.js.

import { fixEverything, isFixUnit } from '../debug/vehicleDebug.ts';
import type { QuadHistory } from './history.ts';
import { QuirkSet } from './quirks.ts';
import type { QuirkParams } from './quirks.ts';
import { newTyres } from './tyres.ts';
import type { TyreSet } from './tyres.ts';
import { prop } from '../core/saveData.ts';
import { DEFAULT_ENGINE_PARAMS } from '../engine/engineParams.ts';

/** How a brand-new one runs (#2124): its model's beat, without the lumpiness a used one has. */
export const DEFAULT_PRISTINE_PARAMS = {
  newRoughness: 0.3, // its build roughness, cold roughness and looseness, as a fraction of its model's least (a used one's lowest)
};

export const PRISTINE_PARAM_RANGES = {
  newRoughness: [0, 1, 0.05],
};

export type PristineParams = typeof DEFAULT_PRISTINE_PARAMS;

/** What a brand-new one's engine and shake are eased from: its model's roughness range and the part of its wheels' shake that is looseness. */
interface PristineSpec { roughnessRange?: readonly number[]; looseShake?: number; wheelShake?: number; engine?: object | null }

/** What of a unit is made new: its quad's tyres, quirks and MOT wear, what a previous owner left, and how rough it runs and shakes. */
export interface PristineUnit {
  // its faults are put right too (debug/vehicleDebug.ts fixEverything), and its quirks are replaced, so neither is read here
  quad: { faults?: unknown; tyres?: TyreSet | null; quirks?: unknown; motWear?: { renew(): void } | null; wheelShake?: number };
  engine?: { params?: { baseRoughness: number; coldRoughness: number } };
  spec?: PristineSpec | null;
  variation?: { roughness: number };
  leftovers?: unknown;
}

/** A brand-new one's build roughness: a fraction of the least its model is dealt used, or what it has if its model has no range. */
export const newRoughness = (range: readonly number[] | undefined, now: number, P: PristineParams = DEFAULT_PRISTINE_PARAMS): number =>
  (range ? Math.round(P.newRoughness * range[0] * 1000) / 1000 : now);

/**
 * Eases how a brand-new one runs and shakes (#2124): its build roughness to a fraction of its model's least, its cold roughness by the same
 * fraction (it still wants its choke, as that is the mixture), and any looseness its model's wheels have of their own. Worked out from the spec
 * each time, so running it again changes nothing; it takes no draw, so nothing dealt after it moves.
 */
function easeAsNew(unit: PristineUnit, P: PristineParams): void {
  const spec = unit.spec ?? {};
  const e = unit.engine?.params;
  if (e) {
    e.baseRoughness = newRoughness(spec.roughnessRange, e.baseRoughness, P);
    const cold = prop(spec.engine, 'coldRoughness'); // its model's own, or the engines' default
    e.coldRoughness = (typeof cold === 'number' ? cold : DEFAULT_ENGINE_PARAMS.coldRoughness) * P.newRoughness;
    if (unit.variation) unit.variation.roughness = e.baseRoughness; // what the start log shows it was dealt
  }
  if (spec.looseShake && unit.quad.wheelShake !== undefined) unit.quad.wheelShake = (spec.wheelShake ?? unit.quad.wheelShake) - (1 - P.newRoughness) * spec.looseShake;
}

/**
 * Puts `unit` as it left the factory. `quirkParams` are the game's, for its empty quirk set (the defaults if it has none). Returns the
 * history it has: none.
 */
export function makePristine(unit: PristineUnit, quirkParams: QuirkParams | undefined, P: PristineParams = DEFAULT_PRISTINE_PARAMS): QuadHistory {
  if (!isFixUnit(unit)) throw new TypeError('A vehicle bought new has no engine or no quad to put right'); // as putting them right did
  fixEverything(unit);
  const q = unit.quad;
  if (q.tyres) {
    const fresh = newTyres(q.tyres.tune?.stockPsi ?? 4);
    const brand = q.tyres.brand.front; // whatever it was dealt, on all four
    q.tyres.toStock(); // each wheel at its own, front and rear (#2183)
    q.tyres.brand = { front: brand, rear: brand };
    q.tyres.tread = fresh.tread;
  }
  const quirks = new QuirkSet([], quirkParams, q.quirks.random); // none to have, on the luck the old set drew from
  q.quirks = quirks;
  quirks.tapStiff = 0;
  q.motWear?.renew();
  unit.leftovers = null; // nobody has been at the stop screw or the mixture
  easeAsNew(unit, P);
  return { wear: 0, faults: [], tinker: null, lastRider: null };
}

/** Whether a unit is a brand-new one, which the per-farm character deals (the blown bulb, the bodges, the sticky starter, the dripping carb) pass by. */
export const isBrandNew = (unit: { spec?: object | null }): boolean => !!prop(unit.spec, 'brandNew');
