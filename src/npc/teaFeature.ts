// Tea on the rack (#1890, from game.ts): the rules' own events (npc/tea.ts), and the mugs. What tea offers and how its events are acted on stay
// on the game (game.tea, teaContext, handleTeaEvent), as the girls' chooser asks them too. Tested on a stand-in game in tests/foodFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { TEA_PARAM_RANGES } from './tea.ts';
import { hasAll } from './foodGame.ts';

interface TeaGame {
  tea: { forced: boolean, p: Record<string, number>, update(dt: number, ctx: object): object[] };
  mugs: { update(dt: number): void };
  teaContext(ridden: object | null): object;
  handleTeaEvent(e: object): void;
}
const isTeaGame = (g: object): g is TeaGame => hasAll(g, ['tea', 'mugs', 'teaContext', 'handleTeaEvent']);

// On the feature list (src/features.ts): while the girls act on their own, or when the panel has forced a mug.
export const teaFeature = defineFeature({
  name: 'updateTea',
  stage: 'farm features: practising',
  tier: 'every',
  why: 'moves',
  when: (game, frame) => frame.auto || (isTeaGame(game) && game.tea.forced),
  needs: ['handleTeaEvent', 'mugs', 'tea', 'teaContext'],
  setup: (game) => {
    if (!isTeaGame(game)) throw new Error('updateTea needs the tea and the mugs');
    return game;
  },
  tuning: (game) => [tuningGroup(TUNE.girlsMoving, 'Tea on the rack', game.tea.p, TEA_PARAM_RANGES)],
  update: (game, frame) => {
    for (const e of game.tea.update(frame.dt, game.teaContext(frame.ridden))) game.handleTeaEvent(e);
    game.mugs.update(frame.dt);
  },
});
