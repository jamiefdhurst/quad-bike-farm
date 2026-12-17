// You sitting on the back of a parked quad with nobody driving it: after a
// while a girl wanders over, gets on the front and takes you for a ride.
// Pure timing and choosing; the game decides who's free and tells her.

import type { CompanionParams } from './companionParams.ts';

const between = (random: () => number, lo: number, hi: number) => lo + random() * (hi - lo);

type OfferParams = Pick<CompanionParams, 'offerRideWaitMin' | 'offerRideWaitMax' | 'offerRideRestMin' | 'offerRideRestMax'>;

/** Counts how long you've been sat waiting, and says when it's time for someone to offer. */
export class RideOffer {
  declare p: OfferParams;
  declare random: () => number;
  declare left: number | null;
  declare resting: number;

  constructor(params: OfferParams, random: () => number = Math.random) {
    this.p = params;
    this.random = random;
    this.left = null;
    this.resting = 0;
  }

  /** @param waiting you're on the back of a parked quad and nobody's at the front. Returns true when she should offer. */
  update(dt: number, waiting: unknown): boolean {
    // The rest after a ride runs on whatever you're doing.
    if (this.resting > 0) {
      this.resting -= dt;
      return false;
    }
    if (!waiting) {
      this.left = null;
      return false;
    }
    this.left ??= between(this.random, this.p.offerRideWaitMin, this.p.offerRideWaitMax);
    this.left -= dt;
    if (this.left > 0) return false;
    this.left = null;
    return true;
  }

  /** After a ride: nobody offers again for a good while, however long you sit. Her own params say how long (she's the one who got bored). */
  rest(params: Pick<OfferParams, 'offerRideRestMin' | 'offerRideRestMax'> = this.p): void {
    this.left = null;
    this.resting = between(this.random, params.offerRideRestMin, params.offerRideRestMax);
  }
}

/** Which free girl offers: usually the nearer one, but not always, and the one you favour more often. `girls` are { distance, favour = 1 } objects. */
export function pickOfferer<G extends { distance: number, favour?: number }>(girls: G[], random: () => number = Math.random): G | null {
  if (!girls.length) return null;
  const weights = girls.map((g) => (g.favour ?? 1) / (1 + g.distance / 10));
  let r = random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < girls.length; i++) {
    r -= weights[i];
    if (r <= 0) return girls[i];
  }
  return girls[girls.length - 1];
}
