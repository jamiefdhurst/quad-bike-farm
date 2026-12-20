// The bale spike (#1890, from game.ts's updateBaleSpike): items/tractorWorkHost.ts moves it to whichever tractor you drive and works it, while
// the farm has a tractor. The host is made after the feature list is set up (with the farm's jobs), so the
// feature finds it on the game each frame. Tested on a stand-in game in tests/animalFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

interface SpikeWork { updateBaleSpike(dt: number, ridden: object | null, input: object): void }
const isSpikeWork = (x: unknown): x is SpikeWork => typeof x === 'object' && x !== null && 'updateBaleSpike' in x;
interface Bigs { unitOf(kind: string): unknown }
const isBigs = (x: unknown): x is Bigs => typeof x === 'object' && x !== null && 'unitOf' in x;

// On the feature list (src/features.ts): while there is a tractor.
export const baleSpikeFeature = defineFeature({
  name: 'updateBaleSpike',
  stage: 'farm features: remarks and rides',
  tier: 'every',
  why: 'key',
  when: (g) => 'bigs' in g && isBigs(g.bigs) && !!g.bigs.unitOf('tractor'),
  needs: ['bigs', 'tractorWork'],
  setup: (game) => game,
  update: (game, frame) => {
    if (!('tractorWork' in game) || !isSpikeWork(game.tractorWork)) throw new Error('updateBaleSpike needs the tractor work');
    game.tractorWork.updateBaleSpike(frame.dt, frame.ridden, frame.input);
  },
});
