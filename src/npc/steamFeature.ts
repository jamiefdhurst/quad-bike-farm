// Steam off the tea on the racks, in the girl's hands and at the flask, thinner as it cools and bent by the wind (#1890, from game.ts;
// npc/steam.ts). Tested on a stand-in game in tests/foodFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { steamParams, STEAM_PARAM_RANGES, teaTemperature, steamAmount } from './steam.ts';
import { hasAll } from './foodGame.ts';

interface FlaskSet { userData: { age: number, mugs: object[], hers?: object } }
interface SteamGame {
  weather: { temperature: number };
  teaMugs: Record<string, object>;
  tea: { ageOf(girl: string): number | null | undefined };
  flaskSet: FlaskSet | null;
  mugs: { setSteam(mug: object | undefined, amount: number): void, updateSteam(dt: number, wind: object): void };
  wind: object;
}
const isSteamGame = (g: object): g is SteamGame => hasAll(g, ['weather', 'teaMugs', 'tea', 'flaskSet', 'mugs', 'wind']);

// On the feature list (src/features.ts): every frame.
export const steamFeature = defineFeature({
  name: 'updateSteam',
  stage: 'farm features: practising',
  tier: 'every',
  why: 'moves',
  needs: ['flaskSet', 'mugs', 'tea', 'teaMugs', 'weather', 'wind'],
  setup: (game) => {
    if (!isSteamGame(game)) throw new Error('updateSteam needs the weather, the tea and the mugs');
    return game;
  },
  tuning: () => [tuningGroup(TUNE.girlsMoving, 'Steam and mugs in the hand', steamParams, STEAM_PARAM_RANGES)],
  update: (game, frame) => {
    const air = game.weather.temperature;
    const amount = (age: number): number => steamAmount(teaTemperature(age, air, steamParams), air, steamParams);
    for (const [girl, mug] of Object.entries(game.teaMugs)) {
      const age = game.tea.ageOf(girl);
      if (age != null) game.mugs.setSteam(mug, amount(age));
    }
    const set = game.flaskSet;
    if (set) {
      set.userData.age += frame.dt;
      for (const m of [...set.userData.mugs, set.userData.hers]) game.mugs.setSteam(m, amount(set.userData.age));
    }
    game.mugs.updateSteam(frame.dt, game.wind);
  },
});
