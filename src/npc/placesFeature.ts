// Places to be (#1890, from game.ts's updatePlaces): running for the barn doorway out of the rain, dozing in the sun, coming out once it's dry
// (places.js). Its context and its actions stay on the game (placesContext, handlePlaceAction), as the chooser and the panel send her too.
// Tested on a stand-in game in tests/talkFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

interface PlacesGame {
  places: { update(dt: number, ctx: object): object[] };
  placesContext(): object;
  handlePlaceAction(a: object): void;
}
const isPlacesGame = (g: object): g is PlacesGame => ['places', 'placesContext', 'handlePlaceAction'].every((n) => n in g);

// On the feature list (src/features.ts): while the girls act on their own.
export const placesFeature = defineFeature({
  name: 'updatePlaces',
  stage: 'farm features: remarks and rides',
  tier: 'tenth',
  why: 'notices',
  when: (_game, frame) => frame.auto,
  needs: ['handlePlaceAction', 'placesContext', 'places'],
  setup: (game) => {
    if (!isPlacesGame(game)) throw new Error('updatePlaces needs the places to be');
    return game;
  },
  update: (game, frame) => {
    for (const a of game.places.update(frame.dt, game.placesContext())) game.handlePlaceAction(a);
  },
});
