// A brand-new vehicle bought off the cork board (#1694, farm/classifieds.ts): nothing wrong with it, nothing worn, nothing a previous owner left.
// The panel's "Put it right" (debug/vehicleDebug.ts fixEverything) does most of it; on top of that it has matched new tyres at the right pressure,
// no quirks, no tinkering left in and no MOT wear. The game runs it on every load, before the farm puts back what it remembers of the vehicle, so
// the wear it has had since is kept and only what is dealt fresh each load (quirks, a binding brake, a coolant leak, a sticky starter) stays away.
// Pure: no Three.js. Tested in tests/pristine.test.js.

import { fixEverything, isFixUnit } from '../debug/vehicleDebug.ts';
import type { QuadHistory } from './history.ts';
import { QuirkSet } from './quirks.ts';
import type { QuirkParams } from './quirks.ts';
import { newTyres } from './tyres.ts';
import type { TyreSet } from './tyres.ts';
import { prop } from '../core/saveData.ts';

/** What of a unit is made new: its quad's tyres, quirks and MOT wear, and what a previous owner left. */
export interface PristineUnit {
  // its faults are put right too (debug/vehicleDebug.ts fixEverything), and its quirks are replaced, so neither is read here
  quad: { faults?: unknown; tyres?: TyreSet | null; quirks?: unknown; motWear?: { renew(): void } | null };
  leftovers?: unknown;
}

/**
 * Puts `unit` as it left the factory. `quirkParams` are the game's, for its empty quirk set (the defaults if it has none). Returns the
 * history it has: none.
 */
export function makePristine(unit: PristineUnit, quirkParams: QuirkParams | undefined): QuadHistory {
  if (!isFixUnit(unit)) throw new TypeError('A vehicle bought new has no engine or no quad to put right'); // as putting them right did
  fixEverything(unit);
  const q = unit.quad;
  if (q.tyres) {
    const fresh = newTyres(q.tyres.tune?.stockPsi ?? 4);
    const brand = q.tyres.brand.front; // whatever it was dealt, on all four
    q.tyres.psi = fresh.psi;
    q.tyres.brand = { front: brand, rear: brand };
    q.tyres.tread = fresh.tread;
  }
  const quirks = new QuirkSet([], quirkParams, q.quirks.random); // none to have, on the luck the old set drew from
  q.quirks = quirks;
  quirks.tapStiff = 0;
  q.motWear?.renew();
  unit.leftovers = null; // nobody has been at the stop screw or the mixture
  return { wear: 0, faults: [], tinker: null, lastRider: null };
}

/** Whether a unit is a brand-new one, which the per-farm character deals (the blown bulb, the bodges, the sticky starter, the dripping carb) pass by. */
export const isBrandNew = (unit: { spec?: object | null }): boolean => !!prop(unit.spec, 'brandNew');
