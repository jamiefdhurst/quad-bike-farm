import { CarriedBottle } from './bottle.ts';
import type { OwnBottleOptions } from './bottle.ts';
import type { ItemPrompt, KeyChip } from './itemShapes.ts';

// A bottle of plug-saver, which starts on the bottle shelf in the barn and is carried as the other bottles are (bottle.ts). Hold E on it with the
// pre-mix can in your hands, or hold it and hold E on the pre-mix can wherever that stands, to treat what is in the can (#246): the treated share
// carries into a quad's tank when you fill it, and the engine then loads its plug up much less at idle (engine `additiveFoulCut`). It lasts as long
// as the treated fuel does: top up with untreated fuel and it thins out, burn it and it is gone.

export const DEFAULT_PLUG_ADDITIVE_PARAMS = {
  treatRate: 2, // litres of fuel treated per second while you hold E (five seconds for a full 10 L can)
};

export const PLUG_ADDITIVE_PARAM_RANGES = {
  treatRate: [0.1, 20, 0.1],
};

/** A jerry can, as the plug-saver treats it. */
export interface TreatedCan {
  oil: number;
  litres: number;
  additive: number;
  treat(litres: number): number;
}

/** Why `can` can't be treated ('empty': no oil in it, or nothing; 'treated': it already is), or null when it can. */
export function treatRefusal(can: Pick<TreatedCan, 'oil' | 'litres' | 'additive'>): 'empty' | 'treated' | null {
  if (can.oil <= 0 || can.litres < 0.01) return 'empty';
  if (can.additive > 0.99) return 'treated';
  return null;
}

/** The prompt for treating `can` with the plug-saver, whichever of the two you are holding: a hold action, or the reason you can't. */
export function treatPrompt(can: Pick<TreatedCan, 'oil' | 'litres' | 'additive'>, { holdingBottle = false } = {}): ItemPrompt {
  const why = treatRefusal(can);
  if (why === 'empty') return { text: 'Plug-saver is for pre-mix: this can has no oil in it, or nothing' };
  if (why === 'treated') return { text: 'The pre-mix is already treated' };
  const put: KeyChip[] = holdingBottle ? [['G', 'Put the plug-saver down']] : [];
  return { action: `Treat the pre-mix with plug-saver (${Math.round(can.additive * 100)}% treated)`, hold: true, keys: put };
}

/** One step of holding E to treat `can`: the litres treated (none once it is all treated, or with no oil in it). */
export function treatStep(can: TreatedCan, dt: number, P = DEFAULT_PLUG_ADDITIVE_PARAMS): number {
  if (treatRefusal(can) === 'empty') return 0;
  return can.treat(P.treatRate * dt);
}

export class PlugAdditive extends CarriedBottle<typeof DEFAULT_PLUG_ADDITIVE_PARAMS> {
  constructor({ params = { ...DEFAULT_PLUG_ADDITIVE_PARAMS }, ...rest }: OwnBottleOptions<typeof DEFAULT_PLUG_ADDITIVE_PARAMS>) {
    super({ name: 'plugAdditive', params, ...rest });
  }
}
