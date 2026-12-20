// A quad in another's dust cloud breathes it (#1890, from game.ts): how thick, for its air filter (dust.js). Tested on a stand-in game in
// tests/weatherFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { dustExposure } from './dust.ts';
import type { DustParams } from './dust.ts';
import type { AirUnit } from '../effects/airGame.ts';

interface DustGame {
  units: AirUnit[];
  world: { dustParams: DustParams };
}
const isDustGame = (g: object): g is DustGame => 'units' in g && 'world' in g;

/** Sets each quad's `dustIn` from the clouds of the others. */
export function breatheDust(game: DustGame): void {
  const { units } = game;
  const clouds = units.map((u) => ({ x: u.quad.position.x, z: u.quad.position.z, yaw: u.quad.yaw, dust: u.quad.dust }));
  if (!clouds.some((c) => c.dust > 0)) {
    for (const u of units) u.quad.dustIn = 0;
    return;
  }
  units.forEach((u, i) => {
    u.quad.dustIn = dustExposure(u.quad.position, clouds, game.world.dustParams, clouds[i]);
  });
}

// On the feature list (src/features.ts): every frame, after the girls' noses for two-stroke smoke.
export const dustCloudsFeature = defineFeature({
  name: 'updateDustClouds',
  stage: 'farm features: air',
  tier: 'tenth',
  why: 'drift',
  needs: ['units', 'world'],
  setup: (game) => {
    if (!isDustGame(game)) throw new Error('updateDustClouds needs the units and the world');
    return game;
  },
  update: (game) => breatheDust(game),
});
