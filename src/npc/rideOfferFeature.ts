// Sat on the back waiting (#1890, from game.ts's updateRideOffer): on the back of a parked quad with nobody at the front, after a while a free
// girl comes over and takes you for a ride (and gets off when she's bored, unasked); afterwards nobody offers again for a good while
// (rideOffer.js). Tested on a stand-in game in tests/carFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { RideOffer, pickOfferer } from './rideOffer.ts';
import type { Point } from './carGame.ts';
import type { CompanionParams } from './companionParams.ts';
import { stream } from '../core/random.ts';

interface WaitQuad { position: Point; speed: number; hasBench?: boolean }
interface OfferGirl {
  character: { id: string };
  params: Pick<CompanionParams, 'offerRideWaitMin' | 'offerRideWaitMax' | 'offerRideRestMin' | 'offerRideRestMax'>;
  fsm: { is(...states: string[]): boolean };
  root: { position: Point };
  canOfferRide(quad: WaitQuad): boolean;
  offerRide(quad: WaitQuad): void;
}
interface RideOfferGame {
  seed: number;
  companions: OfferGirl[];
  boardUnit: { quad: WaitQuad } | null;
  player: { seat: string | null };
  menu: { isOpen: boolean };
  /** what you asked for from the back: set only once you ask (passengerFeature.ts), so not asked for at setup */
  passengerPlan?: string | null;
  favour: { offerWeight(id: string): number };
  herOn(quad: WaitQuad): unknown;
}
const isRideOfferGame = (g: object): g is RideOfferGame => ['seed', 'companions', 'boardUnit', 'player', 'menu', 'favour', 'herOn'].every((n) => n in g);

export class RideOfferWatch {
  game: RideOfferGame;
  /** made with the first girl's numbers the first time it is asked, as the girls are */
  offer: RideOffer | null = null;
  /** the girl who offered, until her ride is over */
  offeredBy: OfferGirl | null = null;

  /** when one offers and which of them does, from the day's seed */
  random: () => number;

  constructor(game: RideOfferGame) {
    this.game = game;
    this.random = stream(game.seed, 'rideOffer');
  }

  update(dt: number): void {
    const g = this.game;
    if (!g.companions.length) return;
    this.offer ??= new RideOffer(g.companions[0].params, this.random);
    const offer = this.offer;
    if (this.offeredBy) {
      // Wait for the ride to be over (she's off, or given up) before the rest period starts.
      if (this.offeredBy.fsm.is('walking', 'mounting', 'driving', 'shuffling')) return;
      offer.rest(this.offeredBy.params);
      this.offeredBy = null;
    }
    const unit = g.boardUnit;
    const waiting = !!unit && g.player.seat === 'pillion' && !unit.quad.hasBench && unit.quad.speed < 0.5 && !g.menu.isOpen && !g.passengerPlan && !g.herOn(unit.quad);
    if (!offer.update(dt, waiting) || !unit) return;
    const girls = g.companions
      .filter((c) => c.canOfferRide(unit.quad))
      .map((c) => ({ c, distance: c.root.position.distanceTo(unit.quad.position), favour: g.favour.offerWeight(c.character.id) }));
    const pick = pickOfferer(girls, this.random);
    if (!pick) return offer.rest(); // nobody free: try again later
    pick.c.offerRide(unit.quad);
    this.offeredBy = pick.c;
  }
}

// On the feature list (src/features.ts): every frame, after the physics.
export const rideOfferFeature = defineFeature({
  name: 'updateRideOffer',
  stage: 'vehicles: passenger',
  tier: 'tenth',
  why: 'talk',
  needs: ['boardUnit', 'companions', 'favour', 'herOn', 'menu', 'passengerPlan', 'player', 'seed'],
  setup: (game) => {
    if (!isRideOfferGame(game)) throw new Error('updateRideOffer needs the girls, you on the back and their favour');
    return new RideOfferWatch(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
