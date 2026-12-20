// Spraying the field (#1890, from game.ts's updateSprayer): world/fieldWorkHost.ts does it, while the farm has a sprayer. The host is made after
// the feature list is set up (with the farm's jobs), so the feature finds it on the game each frame. Tested on a stand-in game in
// tests/animalFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

interface SprayWork { updateSprayer(dt: number, ridden: object | null, input: object): void }
const isSprayWork = (x: unknown): x is SprayWork => typeof x === 'object' && x !== null && 'updateSprayer' in x;

// On the feature list (src/features.ts): while there is a sprayer.
export const sprayerFeature = defineFeature({
  name: 'updateSprayer',
  stage: 'farm features: remarks and rides',
  tier: 'every',
  why: 'key',
  when: (g) => 'spray' in g && !!g.spray,
  needs: ['fieldWork', 'spray'],
  setup: (game) => game,
  update: (game, frame) => {
    if (!('fieldWork' in game) || !isSprayWork(game.fieldWork)) throw new Error('updateSprayer needs the field work');
    game.fieldWork.updateSprayer(frame.dt, frame.ridden, frame.input);
  },
});
