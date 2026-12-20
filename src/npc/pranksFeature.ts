// Pranks (#1890, from game.ts's updatePranks): Jess meddling with a quad's tap or choke, Amy hiding the can or the toolbox, and being found
// out (pranks.js). Starting one is an offer the girls' chooser asks for, so what it reads and how an event is acted on stay on the game
// (prankContext, handlePrankEvent); this is the per-frame part, run while the girls act on their own. Tested on a stand-in game in
// tests/feelingsFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

interface PranksGame {
  pranks: { update(dt: number, ctx: object): object[] };
  prankContext(ridden: object | null): object;
  handlePrankEvent(e: object): void;
}
const isPranksGame = (g: object): g is PranksGame => ['pranks', 'prankContext', 'handlePrankEvent'].every((n) => n in g);

export class PrankWatch {
  game: PranksGame;

  constructor(game: PranksGame) {
    this.game = game;
  }

  update(dt: number, ridden: object | null): void {
    const g = this.game;
    for (const e of g.pranks.update(dt, g.prankContext(ridden))) g.handlePrankEvent(e);
  }
}

// On the feature list (src/features.ts): while the girls act on their own.
export const pranksFeature = defineFeature({
  name: 'updatePranks',
  stage: 'farm features: remarks and rides',
  tier: 'tenth',
  why: 'talk',
  when: (game, frame) => frame.auto,
  needs: ['handlePrankEvent', 'prankContext', 'pranks'],
  setup: (game) => {
    if (!isPranksGame(game)) throw new Error('updatePranks needs the pranks and what they read');
    return new PrankWatch(game);
  },
  update: (host, frame) => host.update(frame.dt, frame.ridden),
});
