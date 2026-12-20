// A hand on the throttle (#1890, from game.ts's updateThrottleGrab): a girl on the back of the quad you ride reaches round and opens it over
// your hand, says so, and apologises or doesn't when she lets go (throttleGrab.js). The grab stays on the game (game.throttleGrab), as the
// debug panel shows and starts it. Every frame. Tested on a stand-in game in tests/feelingsFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { createRandom } from '../core/random.ts';
import { girlOf, isRidden, type FeelGirl, type Menu, type Ridden } from './feelingsGame.ts';

interface GrabQuad { engine: { isRunning: boolean }; forwardSpeed: number; handThrottle: number }
interface GrabGirl extends FeelGirl {
  seatKind?: string | null;
  nap: { asleep: boolean };
  pillion: { throttleReach: number };
}
interface GrabGame {
  companions: GrabGirl[];
  menu: Menu;
  throttleGrab: { update(dt: number, ctx: object): { type: string, girl: string }[], grab: { girl: string } | null, reach: number, throttle: number };
  girlUnits: { quad: GrabQuad }[];
  seed: number;
}
const isGrabGame = (g: object): g is GrabGame => ['companions', 'menu', 'throttleGrab', 'girlUnits', 'seed'].every((n) => n in g);

export class ThrottleGrabber {
  game: GrabGame;
  /** whether Jess says sorry this time, from the day's seed (it was Math.random in game.ts) */
  random: () => number;

  constructor(game: GrabGame) {
    this.game = game;
    this.random = createRandom(game.seed ^ 0x7a6b);
  }

  update(dt: number, ridden: Ridden<GrabQuad> | null): void {
    const { companions, menu, throttleGrab: grab, girlUnits } = this.game;
    const q = ridden?.quad;
    const girls = companions.map((c) => ({ id: c.character.id, onBack: !!q && c.quad === q && c.fsm.is('seated') && c.seatKind === 'pillion' && !c.nap.asleep }));
    const riding = !!q && q.engine.isRunning && !menu.isOpen;
    for (const e of grab.update(dt, { riding, speed: Math.abs(q?.forwardSpeed ?? 0), girls })) {
      const c = girlOf(companions, e.girl);
      if (e.type === 'start') c?.voice.say('grabGo', { force: true });
      else if (e.type === 'end') {
        // Amy apologises (her one go); Jess is pleased with herself.
        if (e.girl === 'amy' || this.random() < 0.6) c?.voice.say('grabSorry', { force: true });
      }
    }
    for (const c of companions) {
      const mine = grab.grab?.girl === c.character.id;
      c.pillion.throttleReach = mine ? grab.reach : 0;
    }
    if (q) q.handThrottle = grab.throttle;
    for (const u of girlUnits) if (u.quad !== q && u.quad.handThrottle) u.quad.handThrottle = 0;
  }
}

// On the feature list (src/features.ts): every frame.
export const throttleGrabFeature = defineFeature({
  name: 'updateThrottleGrab',
  stage: 'farm features: air',
  tier: 'every',
  why: 'poses',
  needs: ['companions', 'girlUnits', 'menu', 'seed', 'throttleGrab'],
  setup: (game) => {
    if (!isGrabGame(game)) throw new Error('updateThrottleGrab needs the girls, their quads and the grab');
    return new ThrottleGrabber(game);
  },
  update: (host, frame) => host.update(frame.dt, isRidden<GrabQuad>(frame.ridden) ? frame.ridden : null),
});
