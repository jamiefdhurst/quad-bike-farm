// A kickstart kicking back as a feature (#1890, from game.ts): when the old bike's kickstart kicks back on you, the girl nearest says so
// (oldBikeLines.js), once a kick. A girl's own kick-back is hers to say (startingAttempt.js). Tested on a stand-in game in tests/kitFeatures.test.js.

import type { Vector3 } from 'three';
import { defineFeature } from '../core/feature.ts';

interface KickQuad {
  engine: { params: { kickStart?: boolean } };
  kickBack: number;
  kickBackSaid?: boolean;
  helperPull?: unknown;
  driver?: unknown;
  position: Vector3;
}
interface KickGirl {
  root: { position: Vector3 };
  voice: { say(key: string, o?: object): unknown };
}
interface KickBackGame {
  units: { quad: KickQuad }[];
  companions: KickGirl[];
}
const isKickBackGame = (g: object): g is KickBackGame => 'units' in g && 'companions' in g;

const kickBack = (g: KickBackGame): void => {
  for (const u of g.units) {
    const q = u.quad;
    if (!q.engine.params.kickStart) continue;
    if (q.kickBack > 0 && !q.kickBackSaid) {
      q.kickBackSaid = true;
      if (q.helperPull || q.driver) continue; // she kicked it herself
      const near = g.companions.filter((c) => c.root.position.distanceTo(q.position) < 15).sort((a, b) => a.root.position.distanceTo(q.position) - b.root.position.distanceTo(q.position))[0];
      near?.voice.say('oldKick', { urgent: true });
    } else if (q.kickBack <= 0) q.kickBackSaid = false;
  }
};

// On the feature list (src/features.ts): every frame, after the barn finds.
export const kickBackFeature = defineFeature({
  name: 'updateKickBack',
  stage: 'player and items: power',
  tier: 'tenth',
  why: 'event',
  needs: ['companions', 'units'],
  setup: (game) => {
    if (!isKickBackGame(game)) throw new Error('updateKickBack needs the vehicles and the girls');
    return game;
  },
  update: (game) => kickBack(game),
});
