// The bench charger as a feature (#1890, from game.ts): its needle and lamps follow the battery on it, off the generator (items/powerHost.ts).
// The power host is built after the list is set up, so the game is checked on the first frame. Tested on a stand-in game in
// tests/kitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { LateGame } from '../core/lateGame.ts';

interface ChargerGame {
  power: { updateCharger(dt: number): void };
}
const isChargerGame = (g: object): g is ChargerGame => 'power' in g;

const charger = (g: ChargerGame, dt: number): void => g.power.updateCharger(dt);

// On the feature list (src/features.ts): every played frame, after the bench.
export const chargerFeature = defineFeature({
  name: 'updateCharger',
  stage: 'player and items: power',
  tier: 'tenth',
  why: 'timer',
  needs: ['power'],
  setup: (game) => new LateGame(game, isChargerGame, 'updateCharger needs the power host'),
  update: (late, frame) => charger(late.get(), frame.dt),
});
