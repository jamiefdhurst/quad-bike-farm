// What happens a moment later, as a feature (#1890, from game.ts): the game's clock moved on and what is due run (core/later.ts), first of
// the frame's play, so it waits while the game is paused or held still in photo mode. Tested on a stand-in game in tests/kitFeatures.test.js.

import { defineFeature } from './feature.ts';

interface LaterGame {
  later: { update(dt: number): number };
}
const isLaterGame = (g: object): g is LaterGame => 'later' in g;

const later = (g: LaterGame, dt: number): void => {
  g.later.update(dt);
};

// On the feature list (src/features.ts): every played frame, after the farm's save and the end of the day.
export const laterFeature = defineFeature({
  name: 'updateLater',
  stage: 'input and prompts: later',
  tier: 'tenth',
  why: 'timer',
  needs: ['later'],
  setup: (game) => {
    if (!isLaterGame(game)) throw new Error('updateLater needs the game\'s clock');
    return game;
  },
  update: (game, frame) => later(game, frame.dt),
});
