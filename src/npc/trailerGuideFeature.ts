// A girl seeing you back onto a trailer as a feature (#1890, from game.ts): she comes over and waves you back (npc/trailerGuide.ts). What
// she is asked and what she does stay on the game, as her chooser and the debug panel start the same job (npc/mindsHost.ts,
// debug/girlActions.ts). Tested on a stand-in game in tests/kitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

interface TrailerGuideGame {
  companions: object[];
  trailerGuide: { update(dt: number, ctx: object): object[] };
  trailerGuideContext(ridden: object | null): object;
  handleTrailerGuide(e: object): void;
  /** the vehicle you are at the controls of */
  riddenUnit: object | null;
}
const NEEDS = ['companions', 'handleTrailerGuide', 'riddenUnit', 'trailerGuide', 'trailerGuideContext'];
const isTrailerGuideGame = (g: object): g is TrailerGuideGame => NEEDS.every((n) => n in g);

const trailerGuide = (g: TrailerGuideGame, dt: number): void => {
  if (!g.companions.length) return;
  const ctx = g.trailerGuideContext(g.riddenUnit);
  for (const e of g.trailerGuide.update(dt, ctx)) g.handleTrailerGuide(e);
};

// On the feature list (src/features.ts): every frame, after the work light.
export const trailerGuideFeature = defineFeature({
  name: 'updateTrailerGuide',
  stage: 'world, weather and effects: lights',
  tier: 'tenth',
  why: 'talk',
  needs: NEEDS,
  setup: (game) => {
    if (!isTrailerGuideGame(game)) throw new Error('updateTrailerGuide needs the girls and the trailer guide');
    return game;
  },
  update: (game, frame) => trailerGuide(game, frame.dt),
});
