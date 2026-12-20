// Making hay (#1890, from game.ts's updateHay): world/fieldWorkHost.ts does it, while the farm has the hay to make. The host is made after the
// feature list is set up (with the farm's jobs), so the feature finds it on the game each frame. Tested on a stand-in game in
// tests/animalFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

interface HayWork { updateHay(dt: number): void }
const isHayWork = (x: unknown): x is HayWork => typeof x === 'object' && x !== null && 'updateHay' in x;

// On the feature list (src/features.ts): while there is hay.
export const hayFeature = defineFeature({
  name: 'updateHay',
  stage: 'farm features: remarks and rides',
  tier: 'every',
  why: 'moves',
  when: (g) => 'hay' in g && !!g.hay,
  needs: ['fieldWork', 'hay'],
  setup: (game) => game,
  update: (game, frame) => {
    if (!('fieldWork' in game) || !isHayWork(game.fieldWork)) throw new Error('updateHay needs the field work');
    game.fieldWork.updateHay(frame.dt);
  },
});
