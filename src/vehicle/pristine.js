// A brand-new vehicle bought off the cork board (#1694, farm/classifieds.js): nothing wrong with it, nothing worn, nothing a previous owner left.
// The panel's "Put it right" (debug/vehicleDebug.js fixEverything) does most of it; on top of that it has matched new tyres at the right pressure,
// no quirks, no tinkering left in and no MOT wear. The game runs it on every load, before the farm puts back what it remembers of the vehicle, so
// the wear it has had since is kept and only what is dealt fresh each load (quirks, a binding brake, a coolant leak, a sticky starter) stays away.
// Pure: no Three.js. Tested in tests/pristine.test.js.

import { fixEverything } from '../debug/vehicleDebug.js';
import { QuirkSet } from './quirks.js';
import { newTyres } from './tyres.js';

/** Puts `unit` as it left the factory. `quirkParams` are the game's, for its empty quirk set. Returns the history it has: none. */
export function makePristine(unit, quirkParams) {
  fixEverything(unit);
  const q = unit.quad;
  if (q.tyres) {
    const fresh = newTyres(q.tyres.tune?.stockPsi ?? 4);
    const brand = q.tyres.brand.front; // whatever it was dealt, on all four
    q.tyres.psi = fresh.psi;
    q.tyres.brand = { front: brand, rear: brand };
    q.tyres.tread = fresh.tread;
  }
  q.quirks = new QuirkSet([], quirkParams);
  q.quirks.tapStiff = 0;
  q.motWear?.renew();
  unit.leftovers = null; // nobody has been at the stop screw or the mixture
  return { wear: 0, faults: [], tinker: null, lastRider: null };
}

/** Whether a unit is a brand-new one, which the per-farm character deals (the blown bulb, the bodges, the sticky starter, the dripping carb) pass by. */
export const isBrandNew = (unit) => !!unit.spec?.brandNew;
