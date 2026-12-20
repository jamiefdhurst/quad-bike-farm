// The gravel pit's wind, birds, tin, door, pond and lane where you are (#1005; #1890, from game.ts): the world says how much of each you hear,
// the sound hub plays it. Tested on a stand-in game in tests/weatherFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

interface PitGame {
  audioHub: { setPit(heard: unknown): void };
  world: { pitHeardFrom(at: object, date: object, darkness: number, wind: number): unknown };
  camera: { position: object };
  date: object;
  daylight?: { darkness: number };
  weather: { wind: number };
}
const isPitGame = (g: object): g is PitGame => ['audioHub', 'world', 'camera', 'date', 'weather'].every((n) => n in g);

// On the feature list (src/features.ts): every frame, after the river's sound.
export const pitSoundFeature = defineFeature({
  name: 'updatePitSound',
  stage: 'world, weather and effects: weather',
  tier: 'tenth',
  why: 'sound',
  needs: ['audioHub', 'camera', 'date', 'daylight', 'weather', 'world'],
  setup: (game) => {
    if (!isPitGame(game)) throw new Error('updatePitSound needs the sound, the world, the camera, the date and the weather');
    return game;
  },
  update: (game) => game.audioHub.setPit(game.world.pitHeardFrom(game.camera.position, game.date, game.daylight?.darkness ?? 0, game.weather.wind)),
});
