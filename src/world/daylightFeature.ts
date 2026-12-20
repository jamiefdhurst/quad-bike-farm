// The time of day moving on (#1890, from game.ts): the sun, the light, the temperature and the forecast turning the day, which the weather's
// host does (weatherHost.ts). The host stays where the load makes it, as the load, the console and the panel use it before and besides this.
// Tested on a stand-in game in tests/weatherFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

interface DaylightHost { updateDaylight(dt: number): void }
interface DaylightGame { weatherHost: DaylightHost }
const isDaylightGame = (g: object): g is DaylightGame => 'weatherHost' in g;

// On the feature list (src/features.ts): every frame, after the boards in the barn and before the world's own update.
export const daylightFeature = defineFeature({
  name: 'updateDaylight',
  stage: 'world, weather and effects: boards',
  tier: 'every',
  why: 'moves',
  needs: ['weatherHost'],
  setup: (game) => {
    if (!isDaylightGame(game)) throw new Error('updateDaylight needs the weather\'s host');
    return game.weatherHost;
  },
  update: (host, frame) => host.updateDaylight(frame.dt),
});
