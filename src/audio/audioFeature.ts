// The sound's own frame as a feature (#1890, from game.ts): the hub first, as it sets the listener where the camera is, then your steps and
// the girls', heard from there (audio/footsteps.ts). Tested on a stand-in game in tests/kitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

interface AudioGame {
  audioHub: { update(dt: number, camera: object): void };
  camera: object;
  footsteps: { update(dt: number): void };
}
const isAudioGame = (g: object): g is AudioGame => 'audioHub' in g && 'camera' in g && 'footsteps' in g;

const audio = (g: AudioGame, dt: number): void => {
  g.audioHub.update(dt, g.camera);
  g.footsteps.update(dt);
};

// On the feature list (src/features.ts): every frame, after a hold's sound is set (audio/holdSoundFeature.ts).
export const audioFeature = defineFeature({
  name: 'updateAudio',
  stage: 'audio: hub',
  tier: 'every',
  why: 'sound',
  needs: ['audioHub', 'camera', 'footsteps'],
  setup: (game) => {
    if (!isAudioGame(game)) throw new Error('updateAudio needs the sound hub, the camera and the footsteps');
    return game;
  },
  update: (game, frame) => audio(game, frame.dt),
});
