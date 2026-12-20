// The money tin (#1890, from game.ts): its lid coming up or going down each frame (moneyTinView.ts). The tin is made in Game.load after the
// feature list is set up, as its coin chink and its prompt are built on it there, so it is read from the game each frame rather than at setup.
// Tested on a stand-in game in tests/habitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

interface TinGame {
  /** made later in the load than the list is set up */
  moneyTin?: { update(dt: number): void } | null;
}
const isTinGame = (g: object): g is TinGame => !('moneyTin' in g) || g.moneyTin == null || (typeof g.moneyTin === 'object' && 'update' in g.moneyTin);

export class MoneyTinLid {
  game: TinGame;

  constructor(game: TinGame) {
    this.game = game;
  }

  update(dt: number): void {
    this.game.moneyTin?.update(dt);
  }
}

// On the feature list (src/features.ts): every frame.
export const moneyTinFeature = defineFeature({
  name: 'updateMoneyTin',
  stage: 'girls: village',
  tier: 'every',
  why: 'moves',
  needs: ['moneyTin'],
  setup: (game) => {
    if (!isTinGame(game)) throw new Error('updateMoneyTin needs the money tin');
    return new MoneyTinLid(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
