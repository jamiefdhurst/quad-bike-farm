// The registration each road vehicle carries unless it is dealt one of its own (#2301): the farm's own, the girls', yours, and the scenery's that go on
// the road. Pure, so what must never be dealt again (farm/registrations.ts) can be read without a model.

import { FINCH_BODY } from './finchBody.ts';
import { GRIFFIN_BODY } from './griffinBody.ts';
import { VAUCLAIR_BODY } from './vauclairBody.ts';

export const OWN_PLATES = {
  tor: 'FRM 88L', // an L, 1972, so silver on black
  crag: 'H471 DKP', // an H, 1990
  finch: FINCH_BODY.plate, // Amy's
  griffin: GRIFFIN_BODY.plate, // Jess's
  vauclair: VAUCLAIR_BODY.plate, // yours
  plover: 'JNP 386', // 1949, from before a plate said its year
  pickup: 'DV19 KXW', // the vehicle mover's, and her trailer's behind it
  loaderTractor: 'MK55 WRN', // the neighbour's
} as const;

/** What a vehicle's plates say: the registration it was dealt, or its model's own, or null for one that has no plate. */
export function plateOf(spec: { id?: string, reg?: string }): string | null {
  if (spec.reg) return spec.reg;
  return Object.entries(OWN_PLATES).find(([id]) => id === spec.id)?.[1] ?? null;
}
