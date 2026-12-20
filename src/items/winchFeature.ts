// The winch as a feature (#1890, from game.ts): the hook comes out of your hand past the cable's reach or when you get on something, and it
// winds in while X is held by the green or on it (items/towHost.ts). The tow host is built after the list is set up, so the game is checked
// on the first frame. Tested on a stand-in game in tests/kitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { LateGame } from '../core/lateGame.ts';

interface WinchGame {
  towing: { updateWinch(dt: number): void };
}
const isWinchGame = (g: object): g is WinchGame => 'towing' in g;

const winch = (g: WinchGame, dt: number): void => g.towing.updateWinch(dt);

// On the feature list (src/features.ts): every played frame, after the hose.
export const winchFeature = defineFeature({
  name: 'updateWinch',
  stage: 'player and items: tow',
  tier: 'every',
  why: 'key',
  needs: ['towing'],
  setup: (game) => new LateGame(game, isWinchGame, 'updateWinch needs the tow host'),
  update: (late, frame) => winch(late.get(), frame.dt),
});
