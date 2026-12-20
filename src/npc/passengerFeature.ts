// On the back (#1890, from game.ts's updatePassenger): what you asked her for from the back that waits until she has stopped, letting you off or
// swapping so you drive. The asking stays on the game (openPassengerMenu sets game.passengerPlan and game.passengerHer). Tested on a stand-in
// game in tests/carFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

interface Player { seat: string | null }
interface BackQuad { speed: number; passenger: unknown; setRider(rider: Player, input: unknown): void }
interface FrontGirl {
  quad?: unknown;
  fsm: { is(...states: string[]): boolean };
  stopDriving(why: string, then?: () => void): void;
  requestMount(quad: BackQuad): void;
}
interface PassengerGame {
  /** the vehicle you are on, or null */
  boardUnit: { quad: BackQuad } | null;
  player: Player;
  /** what you asked for from the back, 'off' or 'swap': set only once you ask, so not asked for at setup */
  passengerPlan?: string | null;
  /** who the plan is with, even once she's off the front */
  passengerHer?: FrontGirl | null;
  input: unknown;
  getOffBack(): boolean;
}
const isPassengerGame = (g: object): g is PassengerGame => ['boardUnit', 'player', 'input', 'getOffBack'].every((n) => n in g);

export function updatePassenger(game: PassengerGame): void {
  const unit = game.boardUnit;
  if (!unit || game.player.seat !== 'pillion' || !game.passengerPlan) return;
  const quad = unit.quad;
  if (quad.speed > 0.3) return;
  const c = game.passengerHer;
  if (game.passengerPlan === 'off') {
    if (game.getOffBack()) game.passengerPlan = null;
  } else if (game.passengerPlan === 'swap' && c) {
    // She gets off the front, then hops on the back once you've slid forward.
    if (c.fsm.is('driving')) {
      c.stopDriving('off', () => c.requestMount(quad));
      return;
    }
    if (c.quad === quad && c.fsm.is('dismounting')) return;
    quad.passenger = null;
    game.player.seat = 'rider';
    quad.setRider(game.player, game.input);
    game.passengerPlan = null;
  }
}

// On the feature list (src/features.ts): every frame, after the physics.
export const passengerFeature = defineFeature({
  name: 'updatePassenger',
  stage: 'vehicles: passenger',
  tier: 'tenth',
  why: 'notices',
  needs: ['boardUnit', 'getOffBack', 'input', 'passengerHer', 'passengerPlan', 'player'],
  setup: (game) => {
    if (!isPassengerGame(game)) throw new Error('updatePassenger needs you, what you asked for on the back and who of');
    return game;
  },
  update: (game) => updatePassenger(game),
});
