// The girls' changes of clothes as a feature (#1890, from game.ts): the shared queue's turns for this frame, a few milliseconds for both
// girls (npc/swapQueue.ts, #1642). It runs while paused too, once the first frame is done. Tested on a stand-in game in tests/kitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { runSwaps } from './swapQueue.ts';

// On the feature list (src/features.ts): behind the card and in play, once the first frame has placed everything.
export const swapClothesFeature = defineFeature({
  name: 'swapClothes',
  stage: 'building ahead: card',
  tier: 'every',
  why: 'stage',
  when: (g) => 'firstFrameDone' in g && g.firstFrameDone === true,
  needs: ['firstFrameDone'],
  update: () => {
    runSwaps();
  },
});
