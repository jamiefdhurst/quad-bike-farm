// Warming their hands (#1890, from game.ts's updateWarming): on a cold day a girl goes to an idling engine, puts her hands out over it and
// leaves when it stops or she is warm (warming.js). Its context and its events stay on the game (warmingContext, handleWarmingEvent), as the
// chooser sends her too. Tested on a stand-in game in tests/talkFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

interface WarmingGame {
  warming: { update(dt: number, ctx: object): object[] };
  warmingContext(): object;
  handleWarmingEvent(e: object): void;
}
const isWarmingGame = (g: object): g is WarmingGame => ['warming', 'warmingContext', 'handleWarmingEvent'].every((n) => n in g);

// On the feature list (src/features.ts): every frame.
export const warmingFeature = defineFeature({
  name: 'updateWarming',
  stage: 'farm features: practising',
  tier: 'tenth',
  why: 'notices',
  needs: ['handleWarmingEvent', 'warming', 'warmingContext'],
  setup: (game) => {
    if (!isWarmingGame(game)) throw new Error('updateWarming needs the warming hands');
    return game;
  },
  update: (game, frame) => {
    for (const e of game.warming.update(frame.dt, game.warmingContext())) game.handleWarmingEvent(e);
  },
});
