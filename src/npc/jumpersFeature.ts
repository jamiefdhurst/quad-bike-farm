// Jumpers from the barn rail, each frame (#1890, from game.ts): fetching and hanging one up, and one tied round her waist put back on
// (npc/jumpers.ts, through the girls' layers in npc/layersHost.ts, game.layers). Tested on a stand-in game in tests/foodFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { JUMPER_PARAM_RANGES } from './jumpers.ts';

interface JumpersGame { layers: { updateJumpers(dt: number): void }; jumpers: { p: object } }
const isJumpersGame = (g: object): g is JumpersGame => 'layers' in g && 'jumpers' in g;

// On the feature list (src/features.ts): while the girls act on their own.
export const jumpersFeature = defineFeature({
  name: 'updateJumpers',
  stage: 'farm features: practising',
  tier: 'half',
  why: 'drift',
  when: (_game, frame) => frame.auto,
  needs: ['jumpers', 'layers'],
  setup: (game) => {
    if (!isJumpersGame(game)) throw new Error('updateJumpers needs the girls\' layers and the jumpers');
    return game;
  },
  tuning: (game) => [tuningGroup(TUNE.girlsMoving, 'Jumpers', game.jumpers.p, JUMPER_PARAM_RANGES)],
  update: (game, frame) => game.layers.updateJumpers(frame.dt),
});
