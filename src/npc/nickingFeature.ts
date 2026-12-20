// Nicking your quad (#1890, from game.ts's updateNicking): Jess takes the quad you left and tears about on it (nicking.js). Taking it is an
// offer the chooser asks for, so what it reads stays on the game (nickContext, handleNickEvent); this is the per-frame part: while she has it,
// the mud it comes back in, the fuel it burns and her laughing, and a job that has come to nothing dropped. Run while the girls act on their
// own. Tested on a stand-in game in tests/feelingsFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import type { FeelGirl } from './feelingsGame.ts';

interface NickJob {
  phase: string;
  quad: { churn: number, fuel: { litres: number } };
  laughed: number;
}
interface NickGirl extends FeelGirl { nickJob?: NickJob | null }
interface NickingGame {
  companions: NickGirl[];
  nicking: { p: { churn: number, extraBurn: number, laughGap: number }, update(dt: number, ctx: object): unknown };
  nickContext(ridden: object | null): object;
}
const isNickingGame = (g: object): g is NickingGame => ['companions', 'nicking', 'nickContext'].every((n) => n in g);

export class NickWatch {
  game: NickingGame;

  constructor(game: NickingGame) {
    this.game = game;
  }

  update(dt: number, ridden: object | null): void {
    const g = this.game;
    const np = g.nicking.p;
    g.nicking.update(dt, g.nickContext(ridden));
    // While she has it: tearing it up (the mud it comes back in), burning fuel, and laughing. A job that has come to nothing
    // (you got back on, or she gave up) is dropped.
    for (const c of g.companions) {
      const job = c.nickJob;
      if (!job) continue;
      if (c.fsm.is('idle', 'seated', 'resting')) {
        c.nickJob = null;
        continue;
      }
      if (job.phase !== 'away' || !c.fsm.is('driving')) continue;
      job.quad.churn = np.churn;
      job.quad.fuel.litres = Math.max(0, job.quad.fuel.litres - np.extraBurn * dt);
      job.laughed += dt;
      if (job.laughed > np.laughGap) {
        job.laughed = 0;
        c.voice.say('nickLaugh', { urgent: true, chance: 0.8 });
      }
    }
  }
}

// On the feature list (src/features.ts): while the girls act on their own.
export const nickingFeature = defineFeature({
  name: 'updateNicking',
  stage: 'farm features: practising',
  tier: 'tenth',
  why: 'timer',
  when: (game, frame) => frame.auto,
  needs: ['companions', 'nickContext', 'nicking'],
  setup: (game) => {
    if (!isNickingGame(game)) throw new Error('updateNicking needs the girls and the nicking');
    return new NickWatch(game);
  },
  update: (host, frame) => host.update(frame.dt, frame.ridden),
});
