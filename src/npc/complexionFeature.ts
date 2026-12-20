// The colour the cold, the heat, the wind and a fast ride on an open vehicle bring to each girl's face, and her freckles (#1890, from game.ts;
// complexion.js). The tuning, game.complexionParams, stays where the load makes it, as the faces' scene reads it too. Tested on a stand-in game
// in tests/weatherFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { updateComplexion, type Complexion, type DEFAULT_COMPLEXION_PARAMS } from './complexion.ts';
import { isOpenVehicle } from '../effects/lensMud.ts';
import type { AirGirl, AirUnit } from '../effects/airGame.ts';

interface FaceGirl extends AirGirl {
  complexion: Complexion;
  girlMud: { complexion(c: object): void };
}
interface ComplexionGame {
  companions: FaceGirl[];
  units: AirUnit[];
  weather: { temperature: number, wind: number };
  season: string;
  complexionParams: typeof DEFAULT_COMPLEXION_PARAMS;
}
// The tuning is made later in the load than the list is set up (it is read only in update), so it isn't asked for.
const isComplexionGame = (g: object): g is ComplexionGame => ['companions', 'units', 'weather', 'season'].every((n) => n in g);

/** One frame of the colour in every girl's face. */
export function colourFaces(game: ComplexionGame, dt: number): void {
  for (const c of game.companions) {
    const unit = c.quad && (c.isSeated || c.fsm.is('driving')) ? game.units.find((u) => u.quad === c.quad) : null;
    const speed = unit && isOpenVehicle(unit.model) ? unit.quad.speed : 0;
    updateComplexion(c.complexion, dt, { temperature: game.weather.temperature, wind: game.weather.wind, speed }, game.complexionParams, game.season);
    c.girlMud.complexion(c.complexion);
  }
}

// On the feature list (src/features.ts): every frame, after the girls getting wet.
export const complexionFeature = defineFeature({
  name: 'updateComplexion',
  stage: 'girls: village',
  tier: 'half',
  why: 'drift',
  needs: ['companions', 'complexionParams', 'season', 'units', 'weather'],
  setup: (game) => {
    if (!isComplexionGame(game)) throw new Error('updateComplexion needs the girls, the vehicles, the weather and the season');
    return game;
  },
  update: (game, frame) => colourFaces(game, frame.dt),
});
