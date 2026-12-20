// The head start (#1890, from game.ts): which quad you ride most is counted, and the favoured girl may start it for you, or the neglected one
// start her own (headStart.js). What it is told and what it does stay on the game (headStartContext, handleHeadStartEvent), as the girls'
// chooser starts one too. Tested on a stand-in game in tests/habitFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { HEADSTART_PARAM_RANGES } from './headStart.ts';
import { isRiddenUnit } from './habitGame.ts';

interface HeadStartGame {
  headStart: { p: object; ride(id: string, dt: number): void; update(dt: number, ctx: object): unknown };
  headStartContext(): object;
}
const isHeadStartGame = (g: object): g is HeadStartGame => ['headStart', 'headStartContext'].every((n) => n in g);

export class HeadStartWatch {
  game: HeadStartGame;

  constructor(game: HeadStartGame) {
    this.game = game;
  }

  update(dt: number, ridden: { id: string } | null): void {
    const { headStart } = this.game;
    if (ridden) headStart.ride(ridden.id, dt);
    headStart.update(dt, this.game.headStartContext());
  }
}

// On the feature list (src/features.ts): while the girls act on their own.
export const headStartFeature = defineFeature({
  name: 'updateHeadStart',
  stage: 'farm features: practising',
  tier: 'tenth',
  why: 'notices',
  when: (_game, frame) => frame.auto,
  needs: ['headStart', 'headStartContext'],
  setup: (game) => {
    if (!isHeadStartGame(game)) throw new Error('updateHeadStart needs the head start');
    return new HeadStartWatch(game);
  },
  tuning: (host) => [tuningGroup(TUNE.girlsAndYou, 'Head start', host.game.headStart.p, HEADSTART_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt, isRiddenUnit(frame.ridden) ? frame.ridden : null),
});
