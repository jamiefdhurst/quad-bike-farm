// Wax jackets, each frame (#1890, from game.ts): fetching and hanging one up while the girls are left to themselves, a coat left on a rack or a
// gate, and her hood up or down with the rain (npc/coats.ts, through the girls' layers in npc/layersHost.ts, game.layers). Tested on a stand-in
// game in tests/foodFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { COAT_PARAM_RANGES } from './coats.ts';

interface CoatsGame { layers: { updateCoats(dt: number, auto: boolean): void }; coats: { p: object } }
const isCoatsGame = (g: object): g is CoatsGame => 'layers' in g && 'coats' in g;

// On the feature list (src/features.ts): every frame, told whether the girls act on their own.
export const coatsFeature = defineFeature({
  name: 'updateCoats',
  stage: 'farm features: practising',
  tier: 'half',
  why: 'drift',
  needs: ['coats', 'layers'],
  setup: (game) => {
    if (!isCoatsGame(game)) throw new Error('updateCoats needs the girls\' layers and the coats');
    return game;
  },
  tuning: (game) => [tuningGroup(TUNE.girlsMoving, 'Wax jackets', game.coats.p, COAT_PARAM_RANGES)],
  update: (game, frame) => game.layers.updateCoats(frame.dt, frame.auto),
});
