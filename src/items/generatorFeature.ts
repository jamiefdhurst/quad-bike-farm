// The generator as a feature (#1890, from game.ts): the set running, burning fuel (more with the charger on), its sound and shake, and the
// dial on its panel (items/powerHost.ts). The power host is built after the list is set up, so the game is checked on the first frame. Tested
// on a stand-in game in tests/kitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { LateGame } from '../core/lateGame.ts';

interface GeneratorGame {
  power: { updateGenerator(dt: number): void };
}
const isGeneratorGame = (g: object): g is GeneratorGame => 'power' in g;

const generator = (g: GeneratorGame, dt: number): void => g.power.updateGenerator(dt);

// On the feature list (src/features.ts): every played frame, after the charger.
export const generatorFeature = defineFeature({
  name: 'updateGenerator',
  stage: 'player and items: power',
  tier: 'every',
  why: 'sound',
  needs: ['power'],
  setup: (game) => new LateGame(game, isGeneratorGame, 'updateGenerator needs the power host'),
  update: (late, frame) => generator(late.get(), frame.dt),
});
