// The girls' checks before they ride, as a feature (#1890, from game.ts): Amy's walk-round and dipstick, Jess rocking a quad with no gauge, and
// what each found said once she is on (items/toolsHost.ts, #224). The tools host is built after the list is set up, so the game is checked on
// the first frame. Tested on a stand-in game in tests/kitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { LateGame } from '../core/lateGame.ts';

interface OilCheckGame {
  tools: { updateOilChecks(dt: number): void };
}
const isOilCheckGame = (g: object): g is OilCheckGame => 'tools' in g;

const oilChecks = (g: OilCheckGame, dt: number): void => g.tools.updateOilChecks(dt);

// On the feature list (src/features.ts): every played frame, after the faults and before the handbrake.
export const oilChecksFeature = defineFeature({
  name: 'updateOilChecks',
  stage: 'farm features: faults',
  tier: 'every',
  why: 'physics',
  needs: ['tools'],
  setup: (game) => new LateGame(game, isOilCheckGame, 'updateOilChecks needs the tools'),
  update: (late, frame) => oilChecks(late.get(), frame.dt),
});
