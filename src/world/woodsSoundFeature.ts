// Hollow Wood's birds, canopy, leaves, pond and owl where you are (#980; #1890, from game.ts): the world says how much of each you hear, the
// sound hub plays it. Tested on a stand-in game in tests/weatherFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

interface WoodsGame {
  audioHub: { setWoods(heard: unknown): void };
  world: { woodsHeardFrom(at: object, dt: number, date: object, darkness: number, wind: number): unknown };
  camera: { position: object };
  date: object;
  daylight?: { darkness: number };
  weather: { wind: number };
}
const isWoodsGame = (g: object): g is WoodsGame => ['audioHub', 'world', 'camera', 'date', 'weather'].every((n) => n in g);

// On the feature list (src/features.ts): every frame, after the gravel pit's sound.
export const woodsSoundFeature = defineFeature({
  name: 'updateWoodsSound',
  stage: 'world, weather and effects: weather',
  tier: 'every',
  why: 'sound',
  needs: ['audioHub', 'camera', 'date', 'daylight', 'weather', 'world'],
  setup: (game) => {
    if (!isWoodsGame(game)) throw new Error('updateWoodsSound needs the sound, the world, the camera, the date and the weather');
    return game;
  },
  update: (game, frame) => game.audioHub.setWoods(game.world.woodsHeardFrom(game.camera.position, frame.dt, game.date, game.daylight?.darkness ?? 0, game.weather.wind)),
});
