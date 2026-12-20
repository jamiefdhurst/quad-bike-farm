// The two stood together (#1890, from game.ts's updatePair): each faces the other, and opens up to you when you come over on foot; fallen out,
// or with either busy, neither is turned (pair.js). Going over to her friend and tagging along are offers the chooser asks for, so the pair
// stays on the game (game.pair). Every frame. Tested on a stand-in game in tests/feelingsFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { pairFacing, DEFAULT_PAIR_PARAMS } from './pair.ts';
import type { FeelGirl, Point } from './feelingsGame.ts';

interface PairGirl extends FeelGirl {
  pairFacing: number | null;
  freeToTurn(): boolean;
}
interface PairGame {
  companions: PairGirl[];
  pair: { p: typeof DEFAULT_PAIR_PARAMS, update(dt: number): void, together(a: Point, b: Point): boolean };
  camera: { position: Point };
  player: { isRiding: boolean };
  fallingOut: { active: boolean };
}
const isPairGame = (g: object): g is PairGame => ['companions', 'pair', 'camera', 'player', 'fallingOut'].every((n) => n in g);

export class PairWatch {
  game: PairGame;

  constructor(game: PairGame) {
    this.game = game;
  }

  update(dt: number): void {
    const g = this.game;
    g.pair.update(dt);
    const [a, b] = g.companions;
    const eye = g.camera.position;
    const you = g.player.isRiding ? null : { x: eye.x, z: eye.z };
    const standing = (c: PairGirl): boolean => c.freeToTurn() && c.availability().free;
    const paired = !!a && !!b && !g.fallingOut.active && standing(a) && standing(b) && g.pair.together(a.root.position, b.root.position);
    for (const [c, f] of [[a, b], [b, a]]) {
      if (!c) continue;
      c.pairFacing = paired ? pairFacing(c.root.position, f.root.position, you, g.pair.p) : null;
    }
  }
}

// On the feature list (src/features.ts): every frame.
export const pairFeature = defineFeature({
  name: 'updatePair',
  stage: 'girls: village',
  tier: 'tenth',
  why: 'notices',
  needs: ['camera', 'companions', 'fallingOut', 'pair', 'player'],
  setup: (game) => {
    if (!isPairGame(game)) throw new Error('updatePair needs the girls and the pair');
    return new PairWatch(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
