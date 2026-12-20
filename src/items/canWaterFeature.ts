// Water in the fuel cans as a feature (#1890, from game.ts): a can left out in the rain, not in your hand or on a rack and not under cover,
// collects water (vehicle/fuelWater.ts). Tested on a stand-in game in tests/kitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { stepCanWater, type DEFAULT_FUEL_WATER_PARAMS } from '../vehicle/fuelWater.ts';

interface FuelCan {
  model: { position: { x: number, z: number } };
  held: boolean;
  carried?: unknown;
  water: number;
}
interface CanWaterGame {
  petrolCan: FuelCan;
  premixCan: FuelCan;
  dieselCan: FuelCan;
  world: { covered?: (x: number, z: number) => boolean };
  weather: { rain: number };
  fuelWaterParams: typeof DEFAULT_FUEL_WATER_PARAMS;
}
const NEEDS = ['dieselCan', 'fuelWaterParams', 'petrolCan', 'premixCan', 'weather', 'world'];
const isCanWaterGame = (g: object): g is CanWaterGame => NEEDS.every((n) => n in g);

const canWater = (g: CanWaterGame, dt: number): void => {
  for (const can of [g.petrolCan, g.premixCan, g.dieselCan]) {
    const at = can.model.position;
    const exposed = !can.held && !can.carried && !g.world.covered?.(at.x, at.z);
    can.water = stepCanWater(can.water, dt, { rain: g.weather.rain, exposed }, g.fuelWaterParams);
  }
};

// On the feature list (src/features.ts): every frame, after the cans pour.
export const canWaterFeature = defineFeature({
  name: 'updateCanWater',
  stage: 'player and items: tow',
  tier: 'half',
  why: 'drift',
  needs: NEEDS,
  setup: (game) => {
    if (!isCanWaterGame(game)) throw new Error('updateCanWater needs the fuel cans, the world and the weather');
    return game;
  },
  update: (game, frame) => canWater(game, frame.dt),
});
