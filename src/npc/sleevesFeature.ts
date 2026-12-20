// Her sleeves pushed or rolled up when she's working or hot, each frame (#1890, from game.ts; #186): npc/sleeves.ts, through the girls' layers
// in npc/layersHost.ts (game.layers), which registers its own tuning. Tested on a stand-in game in tests/foodFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

interface SleevesGame { layers: { updateSleeves(dt: number): void } }
const isSleevesGame = (g: object): g is SleevesGame => 'layers' in g;

// On the feature list (src/features.ts): every frame.
export const sleevesFeature = defineFeature({
  name: 'updateSleeves',
  stage: 'farm features: practising',
  tier: 'half',
  why: 'drift',
  needs: ['layers'],
  setup: (game) => {
    if (!isSleevesGame(game)) throw new Error('updateSleeves needs the girls\' layers');
    return game;
  },
  update: (game, frame) => game.layers.updateSleeves(frame.dt),
});
