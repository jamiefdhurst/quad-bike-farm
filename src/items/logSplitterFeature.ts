// The log splitter (#1890, from game.ts's updateLogSplitter): items/tractorWorkHost.ts moves its ram and splits the round on it, while the farm
// has the log stack. The host is made after the feature list is set up (with the farm's jobs), so the feature
// finds it on the game each frame. Tested on a stand-in game in tests/animalFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

interface SplitWork { updateLogSplitter(dt: number): void }
const isSplitWork = (x: unknown): x is SplitWork => typeof x === 'object' && x !== null && 'updateLogSplitter' in x;

// On the feature list (src/features.ts): while there is a log stack.
export const logSplitterFeature = defineFeature({
  name: 'updateLogSplitter',
  stage: 'farm features: remarks and rides',
  tier: 'every',
  why: 'poses',
  when: (g) => 'logStack' in g && !!g.logStack,
  needs: ['logStack', 'tractorWork'],
  setup: (game) => game,
  update: (game, frame) => {
    if (!('tractorWork' in game) || !isSplitWork(game.tractorWork)) throw new Error('updateLogSplitter needs the tractor work');
    game.tractorWork.updateLogSplitter(frame.dt);
  },
});
