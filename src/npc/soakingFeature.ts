// How soaked and cold the rain, the hose and the weather make each girl (#1890, from game.ts; soaking.js), and what she says about it. The
// tuning, game.soakParams, stays where the load makes it, as each girl's shiver reads it too. Tested on a stand-in game in
// tests/weatherFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { updateSoak, soakNoticing, soakRemarked, type Soak, type SoakParams } from './soaking.ts';
import type { AirGirl } from '../effects/airGame.ts';

interface SoakingGirl extends AirGirl {
  soaked: Soak;
  coveredNow?: boolean;
  warmedNow?: boolean;
  chillNow?: number;
  hosedNow?: boolean;
  voice: AirGirl['voice'] & { onSoaked(kind: string): boolean };
}
interface SoakingGame {
  companions: SoakingGirl[];
  weather: { rain: number };
  coats: { worn: Record<string, unknown> };
  jumpers: { worn: Record<string, unknown> };
  soakParams: SoakParams;
}
// The tuning is made later in the load than the list is set up (it is read only in update), so it isn't asked for.
const isSoakingGame = (g: object): g is SoakingGame => ['companions', 'weather', 'coats', 'jumpers'].every((n) => n in g);

/** One frame of every girl getting wet and drying off. */
export function soakGirls(game: SoakingGame, dt: number): void {
  const p = game.soakParams;
  for (const c of game.companions) {
    const id = c.character.id;
    const covered = !!c.coveredNow;
    updateSoak(c.soaked, dt, {
      rain: covered ? 0 : game.weather.rain,
      coat: !!game.coats.worn[id],
      jumper: !!game.jumpers.worn[id],
      covered,
      warmed: !!c.warmedNow,
      chill: c.chillNow ?? 0,
      hosed: c.hosedNow ? 1 : 0,
    }, p);
    const kind = soakNoticing(c.soaked, p);
    if (kind && c.voice.onSoaked(kind)) soakRemarked(c.soaked, kind);
  }
}

// On the feature list (src/features.ts): every frame, after the girls' mud.
export const soakingFeature = defineFeature({
  name: 'updateSoaking',
  stage: 'girls: village',
  tier: 'half',
  why: 'drift',
  needs: ['coats', 'companions', 'jumpers', 'soakParams', 'weather'],
  setup: (game) => {
    if (!isSoakingGame(game)) throw new Error('updateSoaking needs the girls, the weather and what they wear');
    return game;
  },
  update: (game, frame) => soakGirls(game, frame.dt),
});
