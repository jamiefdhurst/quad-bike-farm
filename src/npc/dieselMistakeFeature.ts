// Red diesel by mistake, each frame (#1890, from game.ts; npc/dieselMistake.ts): Jess going to pour, and the pour itself, a litre at a time into
// the quad's tank while she is still beside it and nobody has taken it. What the mistake offers, acting on it and the pour under way stay on the
// game (game.dieselMistake, dieselContext, handleDieselEvent, game.dieselJob), as the chooser starts it and the pour holds both girls (worldHold).
// Tested on a stand-in game in tests/foodFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { DIESEL_MISTAKE_PARAM_RANGES } from './dieselMistake.ts';
import { girlById, hasAll, type FoodGirl, type Point } from './foodGame.ts';

interface DieselUnit {
  id: string;
  quad: { position: Point, rider?: unknown, driver?: unknown, speed: number, fuel: { add(litres: number, a: number, b: number): void } };
}
export interface DieselJob { spec: string; left: number; rate: number; girl: string }
interface DieselGame {
  companions: FoodGirl[];
  dieselMistake: { forced: boolean, p: object, update(dt: number, ctx: object): object[], finished(): void };
  girlUnits: DieselUnit[];
  dieselJob: DieselJob | null;
  dieselContext(ridden: object | null): object;
  handleDieselEvent(e: object): void;
}
const isDieselGame = (g: object): g is DieselGame => hasAll(g, ['companions', 'dieselMistake', 'girlUnits', 'dieselJob', 'dieselContext', 'handleDieselEvent']);

// On the feature list (src/features.ts): while the girls act on their own, or when the panel has forced it.
export const dieselMistakeFeature = defineFeature({
  name: 'updateDieselMistake',
  stage: 'farm features: practising',
  tier: 'tenth',
  why: 'timer',
  when: (game, frame) => frame.auto || (isDieselGame(game) && game.dieselMistake.forced),
  needs: ['companions', 'dieselContext', 'dieselJob', 'dieselMistake', 'girlUnits', 'handleDieselEvent'],
  setup: (game) => {
    if (!isDieselGame(game)) throw new Error('updateDieselMistake needs the red diesel, the girls and their quads');
    return game;
  },
  tuning: (game) => [tuningGroup(TUNE.engines, 'Red diesel mistake', game.dieselMistake.p, DIESEL_MISTAKE_PARAM_RANGES)],
  update: (game, frame) => {
    const m = game.dieselMistake;
    for (const e of m.update(frame.dt, game.dieselContext(frame.ridden))) game.handleDieselEvent(e);
    const job = game.dieselJob;
    if (!job) return;
    const u = game.girlUnits.find((x) => x.id === job.spec);
    const c = girlById(game.companions, job.girl);
    const q = u?.quad;
    const stillThere = !!q && !!c && c.root.position.distanceTo(q.position) < 3.5 && !q.rider && !q.driver && Math.abs(q.speed) < 0.3;
    if (q && stillThere && job.left > 0) {
      job.left -= frame.dt;
      q.fuel.add(job.rate * frame.dt, 0, 1);
    } else {
      game.dieselJob = null;
      m.finished();
    }
  },
});
