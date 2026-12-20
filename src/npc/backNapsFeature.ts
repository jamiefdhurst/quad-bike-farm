// Asleep on the back (#1890, from game.ts's updateBackNaps): a girl on the pillion seat of the quad you ride drifts off on a smooth ride and
// wakes with a start on a rough one (backNap.js). How she wakes stays on the game (napWoke), as the debug panel wakes her too. Every frame.
// Tested on a stand-in game in tests/feelingsFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { createRandom } from '../core/random.ts';
import { isRidden, type FeelGirl, type Menu, type Ridden } from './feelingsGame.ts';

interface NapQuad { engine: { isRunning: boolean }; forwardSpeed: number }
interface NapGirl extends FeelGirl {
  seatKind?: string | null;
  nap: { update(dt: number, ctx: object): { type: string, how?: string }[], side: number, depth: number };
  pillion: { dynamics: { accel: { forward: number, up: number } }, nap: number, napSide: number };
  voice: FeelGirl['voice'] & { level: number };
  needs: { sleep: number };
  params: { napProne: number };
}
interface NapGame {
  companions: NapGirl[];
  menu: Menu;
  seed: number;
  napWoke(c: NapGirl, how?: string): void;
}
const isNapGame = (g: object): g is NapGame => ['companions', 'menu', 'seed', 'napWoke'].every((n) => n in g);

export class BackNaps {
  game: NapGame;
  /** which way she leans when she drops off, from the day's seed (it was Math.random in game.ts) */
  random: () => number;

  constructor(game: NapGame) {
    this.game = game;
    this.random = createRandom(game.seed ^ 0x6e2f);
  }

  update(dt: number, ridden: Ridden<NapQuad> | null): void {
    const g = this.game;
    const q = ridden?.quad;
    const riding = !!q && q.engine.isRunning && !g.menu.isOpen;
    for (const c of g.companions) {
      const onBack = !!q && c.quad === q && c.fsm.is('seated') && c.seatKind === 'pillion';
      const a = c.pillion.dynamics.accel;
      const events = c.nap.update(dt, {
        onBack,
        riding,
        speed: Math.abs(q?.forwardSpeed ?? 0),
        accel: a.forward,
        jolt: Math.abs(a.up),
        shake: c.voice.level,
        sleepy: c.needs.sleep,
        prone: c.params.napProne,
      });
      for (const e of events) {
        if (e.type === 'asleep') c.nap.side = this.random() < 0.5 ? -1 : 1;
        else if (e.type === 'wake') g.napWoke(c, e.how);
      }
      c.pillion.nap = c.nap.depth;
      c.pillion.napSide = c.nap.side;
    }
  }
}

// On the feature list (src/features.ts): every frame.
export const backNapsFeature = defineFeature({
  name: 'updateBackNaps',
  stage: 'farm features: air',
  tier: 'every',
  why: 'poses',
  needs: ['companions', 'menu', 'napWoke', 'seed'],
  setup: (game) => {
    if (!isNapGame(game)) throw new Error('updateBackNaps needs the girls and the wheel');
    return new BackNaps(game);
  },
  update: (host, frame) => host.update(frame.dt, isRidden<NapQuad>(frame.ridden) ? frame.ridden : null),
});
