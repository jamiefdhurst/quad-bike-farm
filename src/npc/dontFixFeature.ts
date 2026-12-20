// Minding a fix (#1890, from game.ts): a service or repair that takes the wear off a girl's favourite makes her mind (dontFixIt.js). The watch
// stays on the game (game.dontFix), as the panel forces it. Tested on a stand-in game in tests/habitFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { DONTFIX_PARAM_RANGES } from './dontFixIt.ts';
import { girlOf, type HabitGirl, type Point } from './habitGame.ts';

interface DontFixGirl extends HabitGirl {
  voice: HabitGirl['voice'] & { favourite?: string | null; onFixedFavourite(): void };
}
interface DontFixGame {
  companions: DontFixGirl[];
  girlUnits: { id: string, engine: { wear: number } }[];
  player: { position: Point };
  dontFix: { p: object; update(dt: number, ctx: object): { girl: string }[] };
}
const isDontFixGame = (g: object): g is DontFixGame => ['companions', 'girlUnits', 'player', 'dontFix'].every((n) => n in g);

export class DontFixWatch {
  game: DontFixGame;

  constructor(game: DontFixGame) {
    this.game = game;
  }

  update(dt: number): void {
    const { companions, girlUnits, player, dontFix } = this.game;
    const units = girlUnits.map((u) => ({ id: u.id, wear: u.engine.wear }));
    const girls = companions.map((c) => ({ id: c.character.id, favourite: c.voice.favourite, distance: c.root.position.distanceTo(player.position) }));
    for (const e of dontFix.update(dt, { units, girls })) girlOf(companions, e.girl)?.voice.onFixedFavourite();
  }
}

// On the feature list (src/features.ts): every frame.
export const dontFixFeature = defineFeature({
  name: 'updateDontFix',
  stage: 'farm features: practising',
  tier: 'tenth',
  why: 'notices',
  needs: ['companions', 'dontFix', 'girlUnits', 'player'],
  setup: (game) => {
    if (!isDontFixGame(game)) throw new Error('updateDontFix needs the girls, their quads and the watch on a fix');
    return new DontFixWatch(game);
  },
  tuning: (host) => [tuningGroup(TUNE.girlsAndYou, 'Minding a fix', host.game.dontFix.p, DONTFIX_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt),
});
