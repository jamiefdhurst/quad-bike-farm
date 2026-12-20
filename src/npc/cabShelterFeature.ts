// Shelter in a cab (#1890, from game.ts's updateCabShelter): a girl gets into a Tor or Crag out of the rain or the cold, and out again when it
// clears, and the sulker sits in one (cabShelter.js). Sending her there is an offer the chooser asks for, and the sulking acts on her cab too,
// so what it reads and how an event is acted on stay on the game (cabShelterContext, handleCabEvent). It runs while the girls act on their own
// or one is sulking; with their autonomy off only the sulk carries on, so no weather sends anyone. Tested on a stand-in game in
// tests/feelingsFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

interface CabShelterGame {
  sulking: { who: string | null };
  cabShelter: { update(dt: number, ctx: object): object[] };
  cabShelterContext(): object;
  handleCabEvent(e: object): void;
}
const isCabShelterGame = (g: object): g is CabShelterGame => ['sulking', 'cabShelter', 'cabShelterContext', 'handleCabEvent'].every((n) => n in g);

export class CabShelterWatch {
  game: CabShelterGame;

  constructor(game: CabShelterGame) {
    this.game = game;
  }

  /** `quiet`: autonomy is off, so only a sulk (sent by the button) carries on; no weather sends anyone to a cab. */
  update(dt: number, quiet: boolean): void {
    const g = this.game;
    const ctx = g.cabShelterContext();
    if (quiet) Object.assign(ctx, { rain: 0, warmth: 1 });
    for (const e of g.cabShelter.update(dt, ctx)) g.handleCabEvent(e);
  }
}

// On the feature list (src/features.ts): while the girls act on their own, or one is sulking.
export const cabShelterFeature = defineFeature({
  name: 'updateCabShelter',
  stage: 'farm features: practising',
  tier: 'tenth',
  why: 'notices',
  when: (game, frame) => frame.auto || (isCabShelterGame(game) && !!game.sulking.who),
  needs: ['cabShelter', 'cabShelterContext', 'handleCabEvent', 'sulking'],
  setup: (game) => {
    if (!isCabShelterGame(game)) throw new Error('updateCabShelter needs the cab shelter and what it reads');
    return new CabShelterWatch(game);
  },
  update: (host, frame) => host.update(frame.dt, !frame.auto),
});
