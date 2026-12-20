// The rock prank (#1890, from game.ts's updateRockPrank): a girl free beside a quad her friend is sat on, running, reaches over and blips it
// so it rocks (Jess does; Amy doesn't). Doing it is an offer the chooser asks for (game.rockPrankOffers), and Jess drowning Amy out leaves her
// friend's quad alone while it rocks, so the prank's state stays on the game (game.rockPrank, made the first time this runs, as it was); this
// counts down to the next one and lets go of the throttle once the blip is over. Run while the girls act on their own. Tested on a stand-in
// game in tests/feelingsFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

export interface RockPrank { until: number; quad: { helperThrottle: number } | null; next: number }
interface RockPrankGame {
  rockPrank?: RockPrank;
  revOff: { clock: number };
}
const isRockPrankGame = (g: object): g is RockPrankGame => 'revOff' in g;

export class RockPrankClock {
  game: RockPrankGame;

  constructor(game: RockPrankGame) {
    this.game = game;
  }

  update(dt: number): void {
    const g = this.game;
    g.rockPrank ??= { until: 0, quad: null, next: 0 };
    const r = g.rockPrank;
    r.next -= dt;
    if (r.quad) {
      if (g.revOff.clock < r.until) return;
      r.quad.helperThrottle = 0;
      r.quad = null;
    }
  }
}

// On the feature list (src/features.ts): while the girls act on their own.
export const rockPrankFeature = defineFeature({
  name: 'updateRockPrank',
  stage: 'farm features: air',
  tier: 'tenth',
  why: 'timer',
  when: (game, frame) => frame.auto,
  needs: ['revOff', 'rockPrank'],
  setup: (game) => {
    if (!isRockPrankGame(game)) throw new Error('updateRockPrank needs the rev-offs');
    return new RockPrankClock(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
