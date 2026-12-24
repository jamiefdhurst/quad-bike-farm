// The sound of holding E on a thing, as a feature (#2230): what the interaction says was held and worked this frame, played by its named sound
// through the workshop's voices (audio/holdSounds.ts). The bench, whose voices they are, is built after the list is set up, so the game is
// checked on the first frame. Tested on a stand-in game in tests/holdSounds.test.js.

import * as THREE from 'three';
import { defineFeature } from '../core/feature.ts';
import { LateGame, hasAll } from '../core/lateGame.ts';
import { HoldSounds, type HeldThing, type HoldVoices } from './holdSounds.ts';

interface HoldSoundGame {
  /** what E was held on and worked this frame (Interaction.hold), cleared here once read */
  interaction: { holding: HeldThing<THREE.Vector3> | null };
  bench: { hand: { sounds: HoldVoices } };
}
const NEEDS = ['bench', 'interaction'];
const isHoldSoundGame = (g: object): g is HoldSoundGame => hasAll(g, NEEDS);

interface Host { late: LateGame<HoldSoundGame>; sounds: HoldSounds<THREE.Vector3> }

const holdFrame = (g: HoldSoundGame, sounds: HoldSounds<THREE.Vector3>, dt: number): void => {
  sounds.frame(g.bench.hand.sounds, g.interaction.holding, dt);
  g.interaction.holding = null;
};

// On the feature list (src/features.ts): every frame, after you and what you hold, before the hub sets the listener.
export const holdSoundFeature = defineFeature({
  name: 'holdSounds',
  stage: 'audio: hub',
  tier: 'every',
  why: 'sound',
  needs: NEEDS,
  setup: (game): Host => ({ late: new LateGame(game, isHoldSoundGame, 'holdSounds needs the interaction and the bench'), sounds: new HoldSounds(new THREE.Vector3()) }),
  update: (host, frame) => holdFrame(host.late.get(), host.sounds, frame.dt),
});
