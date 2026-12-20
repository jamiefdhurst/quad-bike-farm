// Each tractor's tow chain as a feature (#1890, from game.ts): it comes out of your hand past its length or when you get on something
// (items/towHost.ts). The tow host is built after the list is set up, so the game is checked on the first frame. Tested on a stand-in game in
// tests/kitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { LateGame } from '../core/lateGame.ts';

interface ChainGame {
  towing: { updateChain(): void };
}
const isChainGame = (g: object): g is ChainGame => 'towing' in g;

const chain = (g: ChainGame): void => g.towing.updateChain();

// On the feature list (src/features.ts): every played frame, after the winch.
export const chainFeature = defineFeature({
  name: 'updateChain',
  stage: 'player and items: tow',
  tier: 'every',
  why: 'moves',
  needs: ['towing'],
  setup: (game) => new LateGame(game, isChainGame, 'updateChain needs the tow host'),
  update: (late) => chain(late.get()),
});
