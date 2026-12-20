// The start card finishing what it waits for, as a feature (#1890, from game.ts): a paused frame at a time behind the card until "Ready"
// (start/startCardHost.ts, #1429). If it throws, the card lets you play rather than stick, and the frame guard still counts the error.
// Tested on a stand-in game in tests/kitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

interface CardGame {
  card: { playable: boolean, update(baked: boolean): boolean, letPlay(why?: string): void };
}
const isCardGame = (g: object): g is CardGame => 'card' in g;

const finishCard = (g: CardGame, baked: boolean): void => {
  try {
    g.card.update(baked);
  } catch (e) {
    g.card.letPlay('it threw');
    throw e;
  }
};

// On the feature list (src/features.ts): behind the card, once the first frame is done, until it is playable.
export const startCardFeature = defineFeature({
  name: 'startCard',
  stage: 'building ahead: card',
  tier: 'every',
  why: 'stage',
  when: (g) => 'paused' in g && g.paused === true && 'firstFrameDone' in g && g.firstFrameDone === true && isCardGame(g) && !g.card.playable,
  needs: ['card', 'firstFrameDone', 'paused'],
  setup: (game) => {
    if (!isCardGame(game)) throw new Error('startCard needs the start card');
    return game;
  },
  update: (game, frame) => finishCard(game, frame.baked),
});
