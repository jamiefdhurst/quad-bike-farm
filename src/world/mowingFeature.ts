// Mowing the lawns (#1890, from game.ts's updateMowing): world/mowHost.ts does it, while the farm has lawns. The host is made after the feature
// list is set up (it restores the stripes from the save), so the feature finds it on the game each frame. Tested on a stand-in game in
// tests/animalFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

interface Mow { update(dt: number, ridden: object | null, input: object): void }
const isMow = (x: unknown): x is Mow => typeof x === 'object' && x !== null && 'update' in x;

// On the feature list (src/features.ts): while there are lawns to cut.
export const mowingFeature = defineFeature({
  name: 'updateMowing',
  stage: 'farm features: remarks and rides',
  tier: 'every',
  why: 'key',
  when: (g) => 'mowGrid' in g && !!g.mowGrid,
  needs: ['mow', 'mowGrid'],
  setup: (game) => game,
  update: (game, frame) => {
    if (!('mow' in game) || !isMow(game.mow)) throw new Error('updateMowing needs the mower');
    game.mow.update(frame.dt, frame.ridden, frame.input);
  },
});
