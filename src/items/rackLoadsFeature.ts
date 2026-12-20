// The loads on the rear racks, each frame (#1890, from game.ts): a press of E on a strapped can or the toolbox, and a loose one sliding off
// (items/rackHost.ts). The host itself stays game.rackLoads, built in Game.load after the feature list is set up, as the cans, the toolbox and
// the save reach it while the farm loads; so this asks for it each frame. Tested on a stand-in game in tests/foodFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

interface RackGame { rackLoads: { updateRackLoads(dt: number, input: object): void } }
const isRackGame = (g: object): g is RackGame => 'rackLoads' in g;

// On the feature list (src/features.ts): every frame.
export const rackLoadsFeature = defineFeature({
  name: 'updateRackLoads',
  stage: 'farm features: practising',
  tier: 'every',
  why: 'key',
  needs: ['rackLoads'],
  setup: (game) => game,
  update: (game, frame) => {
    if (!isRackGame(game)) throw new Error('updateRackLoads needs the loads on the racks');
    game.rackLoads.updateRackLoads(frame.dt, frame.input);
  },
});
