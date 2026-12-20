// Drowning her out (#1890, from game.ts's updateDrownOut): Jess sat on a running quad blips it over Amy mid-sentence; Amy cuts off and tells
// her to stop, and Jess does; the engine keeps running (drownOut.js). Every frame. Tested on a stand-in game in tests/feelingsFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { DrownOut, DROWNOUT_PARAM_RANGES } from './drownOut.ts';
import { girlOf, type FeelGirl, type Menu } from './feelingsGame.ts';
import { stream } from '../core/random.ts';

interface DrownQuad { helperThrottle: number }
interface DrownGirl extends FeelGirl {
  holdingIdle?: boolean;
  voice: FeelGirl['voice'] & { cut(): void, chatter: { speakingUntil: number, time: number } };
}
interface DrownGame {
  seed: number;
  companions: DrownGirl[];
  menu: Menu;
  revOff: { answering(id: string): boolean };
  rockPrank?: { quad: unknown } | null;
  revOffQuad(c: DrownGirl): DrownQuad | null;
}
const isDrownGame = (g: object): g is DrownGame => ['seed', 'companions', 'menu', 'revOff', 'revOffQuad'].every((n) => n in g);

export class DrownOutWatch {
  game: DrownGame;
  drownOut: DrownOut;

  constructor(game: DrownGame) {
    this.game = game;
    this.drownOut = new DrownOut(undefined, stream(game.seed, 'drownOut'));
  }

  update(dt: number): void {
    const g = this.game;
    const jess = girlOf(g.companions, 'jess');
    const amy = girlOf(g.companions, 'amy');
    if (!jess || !amy) return;
    const quad = g.revOffQuad(jess);
    const busy = g.revOff.answering('jess') || quad === g.rockPrank?.quad || jess.holdingIdle;
    const ch = amy.voice.chatter;
    const ctx = {
      jessCanRev: !!quad && !busy && !g.menu.isOpen,
      amyLeft: Math.max(0, ch.speakingUntil - ch.time),
      distance: jess.root.position.distanceTo(amy.root.position),
    };
    const events = this.drownOut.update(dt, ctx);
    if (quad && !busy) quad.helperThrottle = this.drownOut.throttleFor();
    for (const e of events) {
      if (e.type === 'rev') {
        amy.voice.cut();
        jess.voice.say('drownRev', { force: true });
      } else if (e.type === 'tellOff') {
        amy.voice.say('drownTellOff', { force: true });
        jess.voice.say('drownProtest', { force: true });
      }
    }
  }
}

// On the feature list (src/features.ts): every frame.
export const drownOutFeature = defineFeature({
  name: 'updateDrownOut',
  stage: 'farm features: air',
  tier: 'every',
  why: 'sound',
  needs: ['companions', 'menu', 'revOff', 'revOffQuad', 'rockPrank', 'seed'],
  setup: (game) => {
    if (!isDrownGame(game)) throw new Error('updateDrownOut needs the girls, the rev-offs and the wheel');
    return new DrownOutWatch(game);
  },
  tuning: (host) => [tuningGroup(TUNE.girlsAndYou, 'Drowning out', host.drownOut.p, DROWNOUT_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt),
});
