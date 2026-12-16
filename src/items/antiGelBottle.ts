import { pourAntiGel } from '../vehicle/dieselWax.ts';
import { CarriedBottle } from './bottle.ts';
import type { OwnBottleOptions } from './bottle.ts';

// A bottle of diesel anti-gel, which starts on the bottle shelf in the barn. Pick it up with E, carry it to a diesel (the tractor, the UTV, a Tor or Crag) and
// hold Y beside it to dose the tank. Treated fuel stops waxing in a hard frost and dissolves what has already waxed (vehicle/dieselWax.ts);
// topping up with untreated diesel thins it out. G puts it down.

export const DEFAULT_ANTI_GEL_BOTTLE_PARAMS = {
  pourRate: 0.25, // share of the tank treated a second while you hold Y (about four seconds for a full dose)
};

export const ANTI_GEL_BOTTLE_PARAM_RANGES = {
  pourRate: [0.02, 2, 0.01],
};

/** A tank's fuel, as the anti-gel doses it. */
export interface DosedFuel {
  litres: number;
  antiGel: number;
}

/** One step of holding Y at a vehicle with the bottle: 'petrol' (it doesn't wax), 'empty' (nothing in the tank to treat), 'pouring' or 'full'. */
export function doseStep(fuel: DosedFuel, engine: { params: { compressionIgnition?: boolean } }, h: number, P = DEFAULT_ANTI_GEL_BOTTLE_PARAMS): string {
  if (!engine.params.compressionIgnition) return 'petrol';
  if (fuel.litres < 0.05) return 'empty';
  if (fuel.antiGel > 0.999) return 'full';
  fuel.antiGel = pourAntiGel(fuel.antiGel, h, P.pourRate);
  return 'pouring';
}

export class AntiGelBottle extends CarriedBottle<typeof DEFAULT_ANTI_GEL_BOTTLE_PARAMS> {
  constructor({ params = { ...DEFAULT_ANTI_GEL_BOTTLE_PARAMS }, ...rest }: OwnBottleOptions<typeof DEFAULT_ANTI_GEL_BOTTLE_PARAMS>) {
    super({ name: 'antiGelBottle', params, ...rest });
  }
}
