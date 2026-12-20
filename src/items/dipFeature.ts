// The dipstick or tank check you have going, as a feature (#1890, from game.ts): moved on and shown each frame after the keys; riding or a
// close-up screen puts it back (items/toolsHost.ts, #224). The tools host is built after the list is set up, so the game is checked on the
// first frame. Tested on a stand-in game in tests/kitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { LateGame } from '../core/lateGame.ts';

interface DipGame {
  tools: { updateDip(dt: number): void };
}
const isDipGame = (g: object): g is DipGame => 'tools' in g;

const dip = (g: DipGame, dt: number): void => g.tools.updateDip(dt);

// On the feature list (src/features.ts): every played frame, after the keys.
export const dipFeature = defineFeature({
  name: 'updateDip',
  stage: 'input and prompts: dip',
  tier: 'every',
  why: 'poses',
  needs: ['tools'],
  setup: (game) => new LateGame(game, isDipGame, 'updateDip needs the tools'),
  update: (late, frame) => dip(late.get(), frame.dt),
});
