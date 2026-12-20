// A girl working on a quad at the bench, each frame (#1890, from game.ts; npc/girlBench.ts): whether she is at her spot in the bay, whether the
// quad is still there and off, and her watching it and down at the wheel, the carb or the plug while she works. The job's module, its tuning and
// acting on it stay on the game (game.girlBench, handleGirlBench), built after the feature list is set up, as it takes the bench's params, and
// started by the chooser, the panel and the console; so this asks for them each frame. Tested on a stand-in game in tests/foodFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { workSpot } from './girlBench.ts';
import { girlById, hasAll, type FoodGirl } from './foodGame.ts';

interface BenchUnit { id: string; quad: object; engine: { isRunning: boolean, state: string } }
interface BenchGirl extends FoodGirl {
  benchAt: { x: number, z: number } | null;
  workAtBench(session: object | null | undefined, quad: object): void;
}
interface Ref { unit: string }
interface BenchGame {
  girlBench: {
    active: boolean;
    pending: Ref | null | undefined;
    session: (Ref & { phase?: string }) | null | undefined;
    girl: string | null;
    update(dt: number, ctx: object): object[];
  };
  units: BenchUnit[];
  companions: BenchGirl[];
  world: { layout: { bay: Parameters<typeof workSpot>[0] } };
  bench: { isOpen: boolean, unitInBay(): BenchUnit | null | undefined };
  handleGirlBench(e: object): void;
}
const ASKS = ['girlBench', 'units', 'companions', 'world', 'bench', 'handleGirlBench'];
const isBenchGame = (g: object): g is BenchGame => hasAll(g, ASKS);

// On the feature list (src/features.ts): while the girls act on their own, or while a girl has a job on at the bench or one left to finish.
export const girlBenchFeature = defineFeature({
  name: 'updateGirlBench',
  stage: 'farm features: practising',
  tier: 'every',
  why: 'poses',
  when: (game, frame) => frame.auto || (isBenchGame(game) && (game.girlBench.active || !!game.girlBench.pending)),
  needs: ['bench', 'companions', 'girlBench', 'handleGirlBench', 'units', 'world'],
  setup: (game) => game,
  update: (game, frame) => {
    if (!isBenchGame(game)) throw new Error('updateGirlBench needs the bench, the quads and the girls');
    const gb = game.girlBench;
    const ref = gb.session ?? gb.pending;
    const unit = ref && game.units.find((u) => u.id === ref.unit);
    const c = girlById(game.companions, gb.girl);
    const spot = workSpot(game.world.layout.bay);
    const unitOk = !!unit && game.bench.unitInBay() === unit && !unit.engine.isRunning && unit.engine.state !== 'cranking';
    const ctx = {
      girl: c ? { there: c.fsm.is('idle') && Math.hypot(c.root.position.x - spot.x, c.root.position.z - spot.z) < 0.9 } : null,
      unitOk,
      benchOpen: game.bench.isOpen,
    };
    if (c && unit && gb.session?.phase !== 'going' && unitOk) {
      c.benchAt = spot;
      c.workAtBench(gb.session, unit.quad); // watching it, and down at the wheel, the carb or the plug for a step that has her there (#197)
    } else if (c) c.benchAt = null;
    for (const e of gb.update(frame.dt, ctx)) game.handleGirlBench(e);
  },
});
