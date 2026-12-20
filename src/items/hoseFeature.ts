// The yard hose as a feature (#1890, from game.ts): it comes out of your hand past its reach or when you get on something, sprays while E is
// held, washes a quad, and says so when it is a girl you are spraying. Game.load builds the hose after the list is set up, so the game is
// checked on the first frame. Tested on a stand-in game in tests/kitFeatures.test.js.

import type { Vector3 } from 'three';
import { defineFeature } from '../core/feature.ts';
import { LateGame, hasAll } from '../core/lateGame.ts';

interface HoseGirl {
  voice: { head: Vector3, onWash?: (what: string) => void };
  hosedNow: boolean;
}
interface HoseGame {
  hose: {
    held: boolean,
    spraying: boolean,
    params: { reach: number },
    putBack(): void,
    distanceFrom(p: Vector3): number,
    update(dt: number): void,
  };
  player: { isRiding: boolean, position: Vector3 };
  hud: { toast(text: string): void };
  menu: { isOpen: boolean };
  input: { isDown(key: string): boolean };
  audioHub: { setSpraying(on: boolean, washing: boolean): void };
  /** the quad being washed this frame, or null */
  washing: object | null;
  companions: HoseGirl[];
  camera: { position: Vector3, getWorldDirection(v: Vector3): Vector3 };
}
const NEEDS = ['audioHub', 'camera', 'companions', 'hose', 'hud', 'input', 'menu', 'player', 'washing'];
const isHoseGame = (g: object): g is HoseGame => hasAll(g, NEEDS);

const hoseFrame = (g: HoseGame, dt: number): void => {
  const hose = g.hose;
  if (hose.held && g.player.isRiding) hose.putBack();
  if (hose.held && hose.distanceFrom(g.player.position) > hose.params.reach) {
    hose.putBack();
    g.hud.toast('The hose won\'t reach any further: it pulled out of your hand');
  }
  hose.spraying = hose.held && !g.menu.isOpen && g.input.isDown('KeyE');
  hose.update(dt);
  g.audioHub.setSpraying(hose.spraying, !!g.washing);
  for (const c of g.companions) {
    if (g.washing) c.voice.onWash?.('quad');
    // Spraying her: she's in front of you and close.
    c.hosedNow = false;
    if (hose.spraying) {
      const to = c.voice.head.clone().sub(g.camera.position);
      const dist = to.length();
      const ahead = g.camera.getWorldDirection(to.clone()).dot(to.normalize());
      if (dist < 7 && ahead > 0.96) {
        c.voice.onWash?.('her');
        c.hosedNow = true; // it takes the mud off her (muddiness.js)
      }
    }
  }
};

// On the feature list (src/features.ts): every frame, after the cans' water.
export const hoseFeature = defineFeature({
  name: 'updateHose',
  stage: 'player and items: tow',
  tier: 'every',
  why: 'key',
  needs: NEEDS,
  setup: (game) => new LateGame(game, isHoseGame, 'updateHose needs the hose, you and the girls'),
  update: (late, frame) => hoseFrame(late.get(), frame.dt),
});
