// Harrowing the field (#1890, from game.ts's updateHarrows): world/fieldWorkHost.ts does it, while the farm has the harrows. The host is made after
// the feature list is set up (with the farm's jobs), so the feature finds it on the game each frame. Tested on a stand-in game in
// tests/animalFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

interface HarrowWork { updateHarrows(dt: number, ridden: object | null, input: object): void }
const isHarrowWork = (x: unknown): x is HarrowWork => typeof x === 'object' && x !== null && 'updateHarrows' in x;

// On the feature list (src/features.ts): while there are harrows.
export const harrowsFeature = defineFeature({
  name: 'updateHarrows',
  stage: 'farm features: remarks and rides',
  tier: 'every',
  why: 'key',
  when: (g) => 'harrow' in g && !!g.harrow,
  needs: ['fieldWork', 'harrow'],
  setup: (game) => game,
  update: (game, frame) => {
    if (!('fieldWork' in game) || !isHarrowWork(game.fieldWork)) throw new Error('updateHarrows needs the field work');
    game.fieldWork.updateHarrows(frame.dt, frame.ridden, frame.input);
  },
});
