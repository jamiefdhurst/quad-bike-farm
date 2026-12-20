// Comparing notes (#1890, from game.ts's updateComparing): the girls compare which quads shake them most, each line said in turn, Amy's note
// in her logbook and the swap to settle it (comparingNotes.js). Starting it is an offer the chooser asks for, and the debug panel runs its
// steps too, so what it reads and how a step is acted on stay on the game (comparingContext, runComparing). Run while the girls act on their
// own. Tested on a stand-in game in tests/feelingsFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

interface ComparingGame {
  comparing: { update(dt: number, ctx: object): object[] };
  comparingContext(): object;
  runComparing(steps: object[]): void;
}
const isComparingGame = (g: object): g is ComparingGame => ['comparing', 'comparingContext', 'runComparing'].every((n) => n in g);

export class ComparingWatch {
  game: ComparingGame;

  constructor(game: ComparingGame) {
    this.game = game;
  }

  update(dt: number): void {
    const g = this.game;
    g.runComparing(g.comparing.update(dt, g.comparingContext()));
  }
}

// On the feature list (src/features.ts): while the girls act on their own.
export const comparingFeature = defineFeature({
  name: 'updateComparing',
  stage: 'farm features: practising',
  tier: 'tenth',
  why: 'talk',
  when: (game, frame) => frame.auto,
  needs: ['comparing', 'comparingContext', 'runComparing'],
  setup: (game) => {
    if (!isComparingGame(game)) throw new Error('updateComparing needs comparing notes and what it reads');
    return new ComparingWatch(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
