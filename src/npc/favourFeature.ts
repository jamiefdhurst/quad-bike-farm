// The girls' favour (#1890, from game.ts's updateFavour): each girl's score with you fades, and the girl giving you a ride earns it while her
// friend, left on foot, notices (favour.js). It runs first of the farm's features, before the faults. Tested on a stand-in game in
// tests/feelingsFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { isRidden, type FeelGirl, type Ridden } from './feelingsGame.ts';

interface FavourGame {
  favour: { update(dt: number): void; add(id: string, n: number): void; p: { ridePerSecond: number, ignoredPerSecond: number } };
  player: { seat: string | null };
  companions: FeelGirl[];
}
const isFavourGame = (g: object): g is FavourGame => ['favour', 'player', 'companions'].every((n) => n in g);

export class FavourRide {
  game: FavourGame;

  constructor(game: FavourGame) {
    this.game = game;
  }

  /** Scores fade, and the girl giving you a ride earns it while her friend, left on foot, notices. */
  update(dt: number, ridden: Ridden<unknown> | null): void {
    const { favour, player, companions } = this.game;
    favour.update(dt);
    const driver = ridden && player.seat === 'pillion' ? companions.find((c) => c.fsm.is('driving') && c.quad === ridden.quad) : null;
    if (!driver) return;
    favour.add(driver.character.id, favour.p.ridePerSecond * dt);
    for (const c of companions) if (c !== driver && c.fsm.is('idle', 'walking')) favour.add(c.character.id, -favour.p.ignoredPerSecond * dt);
  }
}

// On the feature list (src/features.ts): every frame, first of the farm's features.
export const favourFeature = defineFeature({
  name: 'updateFavour',
  stage: 'farm features: faults',
  tier: 'half',
  why: 'drift',
  needs: ['companions', 'favour', 'player'],
  setup: (game) => {
    if (!isFavourGame(game)) throw new Error('updateFavour needs the girls, you and their favour');
    return new FavourRide(game);
  },
  update: (host, frame) => host.update(frame.dt, isRidden<unknown>(frame.ridden) ? frame.ridden : null),
});
