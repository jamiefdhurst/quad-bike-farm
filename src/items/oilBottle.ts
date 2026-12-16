import { CarriedBottle } from './bottle.ts';
import type { OwnBottleOptions } from './bottle.ts';

// A bottle of two-stroke oil, which starts on the bottle shelf in the barn. Hold E on it with a jerry can in your hands to add oil to the can (see
// jerryCan.addOil); the same bottle tops up a four-stroke's sump (Y at the quad, near it). Carried as the other bottles are (bottle.ts), and it has a
// place on the workbench too.

export const DEFAULT_OIL_BOTTLE_PARAMS = {
  pourRate: 0.04, // litres of oil per second into a can (0.4 L makes 20 L of 50:1 pre-mix: ten seconds)
};

export const OIL_BOTTLE_PARAM_RANGES = {
  pourRate: [0.005, 1, 0.005],
};

export class OilBottle extends CarriedBottle<typeof DEFAULT_OIL_BOTTLE_PARAMS> {
  constructor({ params = { ...DEFAULT_OIL_BOTTLE_PARAMS }, ...rest }: OwnBottleOptions<typeof DEFAULT_OIL_BOTTLE_PARAMS>) {
    super({ name: 'oilBottle', params, ...rest });
  }
}
