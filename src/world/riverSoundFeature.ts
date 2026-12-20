// The river's water, willows and birds where you are (#999; #1890, from game.ts): the world says how much of each you hear, the sound hub
// plays it. Tested on a stand-in game in tests/weatherFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

interface RiverGame {
  audioHub: { setRiver(heard: unknown): void };
  world: { riverHeardFrom(at: object, darkness: number, wind: number): unknown };
  camera: { position: object };
  daylight?: { darkness: number };
  weather: { wind: number };
}
const isRiverGame = (g: object): g is RiverGame => ['audioHub', 'world', 'camera', 'weather'].every((n) => n in g);

// On the feature list (src/features.ts): every frame, after the weather.
export const riverSoundFeature = defineFeature({
  name: 'updateRiverSound',
  stage: 'world, weather and effects: weather',
  tier: 'tenth',
  why: 'sound',
  needs: ['audioHub', 'camera', 'daylight', 'weather', 'world'],
  setup: (game) => {
    if (!isRiverGame(game)) throw new Error('updateRiverSound needs the sound, the world, the camera and the weather');
    return game;
  },
  update: (game) => game.audioHub.setRiver(game.world.riverHeardFrom(game.camera.position, game.daylight?.darkness ?? 0, game.weather.wind)),
});
