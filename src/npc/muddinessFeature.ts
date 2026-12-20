// How muddy and dusty each girl is (#1890, from game.ts; muddiness.js): what her quad throws at her, the stubble dust, drying, brushing off and
// the hose; black hands wiped down her shorts; and her remark when she sees it. The tuning, game.muddyParams, stays where the load makes it, as
// the toolbox reads it too. Tested on a stand-in game in tests/weatherFeatures.test.js and tests/greaseHands.test.js.

import { defineFeature } from '../core/feature.ts';
import { updateMuddiness, noticing, markRemarked, type Muddiness, type DEFAULT_MUDDY_PARAMS } from './muddiness.ts';
import { mudRemark } from './accessories.ts';
import type { BottomStyle } from './bottoms.ts';
import type { AirGirl, AirUnit } from '../effects/airGame.ts';

interface MuddyGirl extends AirGirl {
  mucky: Muddiness;
  soaked: object;
  seatKind?: string;
  hosedNow?: boolean;
  outfit?: { style?: BottomStyle };
  voice: AirGirl['voice'] & { onMuddy(line: unknown): boolean };
  wipeIfGreasy(p: object): void;
  girlMud: { update(mucky: object, p: object, soaked: object): void };
}
interface MuddyGame {
  companions: MuddyGirl[];
  units: (AirUnit & { mud?: { state?: { wheels: number, body: number } } })[];
  muddyParams: typeof DEFAULT_MUDDY_PARAMS;
}
// The tuning is made later in the load than the list is set up (it is read only in update), so it isn't asked for.
const isMuddyGame = (g: object): g is MuddyGame => 'companions' in g && 'units' in g;

/** One frame of every girl's mud and dust. */
export function muddyGirls(game: MuddyGame, dt: number): void {
  const p = game.muddyParams;
  for (const c of game.companions) {
    const unit = c.quad && (c.isSeated || c.fsm.is('driving')) ? game.units.find((u) => u.quad === c.quad) : null;
    const mud = unit?.mud?.state;
    const ride = unit && mud
      ? {
          pillion: c.fsm.is('seated') && c.seatKind === 'pillion',
          wheels: mud.wheels,
          body: mud.body,
          speed: unit.quad.speed,
          puddle: Math.max(0, ...unit.quad.physics.wheelInfo.map((w) => w.puddle ?? 0)),
          dust: Math.max(unit.quad.dust, unit.quad.dustIn),
        }
      : null;
    updateMuddiness(c.mucky, dt, { ride, walking: c.fsm.is('walking'), hosed: c.hosedNow ? 1 : 0 }, p);
    c.wipeIfGreasy(p); // black hands wiped down her shorts (#187)
    c.girlMud.update(c.mucky, p, c.soaked);
    const kind = noticing(c.mucky, p);
    if (kind && c.voice.onMuddy(mudRemark(kind, c.outfit?.style))) markRemarked(c.mucky, kind, p); // in trainers, she notices them
  }
}

// On the feature list (src/features.ts): every frame, after the girls' minds.
export const muddinessFeature = defineFeature({
  name: 'updateMuddiness',
  stage: 'girls: village',
  tier: 'half',
  why: 'drift',
  needs: ['companions', 'muddyParams', 'units'],
  setup: (game) => {
    if (!isMuddyGame(game)) throw new Error('updateMuddiness needs the girls, the vehicles and the mud\'s tuning');
    return game;
  },
  update: (game, frame) => muddyGirls(game, frame.dt),
});
