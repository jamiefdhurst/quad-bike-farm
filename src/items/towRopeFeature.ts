// The tow rope as a feature (#1890, from game.ts): it comes out of your hand past its reach or when you get on something, and a snatch makes
// her on the dead quad shout (items/towHost.ts). The tow host is built after the list is set up, so the game is checked on the first frame.
// Tested on a stand-in game in tests/kitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { LateGame } from '../core/lateGame.ts';

interface TowRopeGame {
  towing: { updateTowRope(): void };
}
const isTowRopeGame = (g: object): g is TowRopeGame => 'towing' in g;

const towRope = (g: TowRopeGame): void => g.towing.updateTowRope();

// On the feature list (src/features.ts): every played frame, after the chain.
export const towRopeFeature = defineFeature({
  name: 'updateTowRope',
  stage: 'player and items: tow',
  tier: 'every',
  why: 'moves',
  needs: ['towing'],
  setup: (game) => new LateGame(game, isTowRopeGame, 'updateTowRope needs the tow host'),
  update: (late) => towRope(late.get()),
});
