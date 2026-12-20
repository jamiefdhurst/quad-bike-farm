// What each quad is good at, as the girls learn it (#1890, from game.ts's updateStrengthOpinions): a girl riding a quad (driving it, or sat
// behind) up a hill, through mud or along tarmac learns a little of what that one is good at (quadOpinion.js, vehicle/strength.ts). Every
// frame. Tested on a stand-in game in tests/feelingsFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { strengthOf, groundKind } from '../vehicle/strength.ts';
import type { FeelGirl } from './feelingsGame.ts';

interface OpinionQuad {
  unit?: { id: string, spec?: object } | null;
  groundUnder(): { climb: number, mud: number, tarmac: number, speed: number };
}
interface OpinionGirl extends FeelGirl {
  quad: OpinionQuad | null;
  opinion: { ride(dt: number, specId: string, kind: string): void };
}
interface OpinionGame { companions: OpinionGirl[] }
const isOpinionGame = (g: object): g is OpinionGame => 'companions' in g;

export class StrengthOpinions {
  game: OpinionGame;

  constructor(game: OpinionGame) {
    this.game = game;
  }

  update(dt: number): void {
    for (const c of this.game.companions) {
      const q = c.quad;
      const unit = q?.unit;
      if (!q || !unit?.spec || !strengthOf(unit.spec) || !(c.fsm.is('driving') || c.fsm.is('seated'))) continue;
      const kind = groundKind(q.groundUnder());
      if (kind) c.opinion.ride(dt, unit.id, kind); // her opinion is of this one, not the model (#1340)
    }
  }
}

// On the feature list (src/features.ts): every frame.
export const strengthOpinionsFeature = defineFeature({
  name: 'updateStrengthOpinions',
  stage: 'farm features: practising',
  tier: 'half',
  why: 'mood',
  needs: ['companions'],
  setup: (game) => {
    if (!isOpinionGame(game)) throw new Error('updateStrengthOpinions needs the girls');
    return new StrengthOpinions(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
