// Amy's driving test (#1890, from game.ts's updateDrivingTest): her practices in the Finch with you beside her, the booking, the nerves, the
// morning away and the result (drivingTest.js), and the L plates off the Finch once she has passed. What each event means stays on the game
// (handleDrivingTestEvent), as the morning of her test and the panel act on them too. Tested on a stand-in game in tests/carFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { DrivingTest, DRIVING_TEST_PARAM_RANGES } from './drivingTest.ts';
import { meanSkill } from './lPlates.ts';
import { girlById, type CarGirl } from './carGame.ts';

interface Part { name?: string; visible: boolean }
interface Finch { passenger?: unknown; bodyRoot: { traverse(fn: (o: Part) => void): void } }
interface DrivingTestGame {
  companions: CarGirl[];
  farm: { day: number };
  daylight: { hour: number };
  bigs: { first(kind: string): { unit?: { quad: Finch } | null } | undefined };
  player: { isRiding: boolean, vehicle?: unknown };
  skills: { levels: Record<string, Record<string, number>> };
  drivingTest: DrivingTest;
  handleDrivingTestEvent(ev: object): void;
}
const ASKS = ['companions', 'farm', 'daylight', 'bigs', 'player', 'skills', 'drivingTest', 'handleDrivingTestEvent'];
const isDrivingTestGame = (g: object): g is DrivingTestGame => ASKS.every((n) => n in g);

export class DrivingTestWatch {
  game: DrivingTestGame;
  /** the L plates have come off the Finch (after she passes) */
  platesOff = false;

  constructor(game: DrivingTestGame) {
    this.game = game;
  }

  /** The Finch's driver is Amy and you are sat beside her. */
  besideAmy(amy: CarGirl): boolean {
    const { bigs, player } = this.game;
    const q = bigs.first('finch')?.unit?.quad;
    return !!q && amy.fsm.is('driving') && amy.quad === q && player.isRiding && player.vehicle === q && !!q.passenger;
  }

  update(dt: number): void {
    const g = this.game;
    const amy = girlById(g.companions, 'amy');
    if (!amy) return;
    const ctx = { day: g.farm.day, hour: g.daylight.hour, besideHer: this.besideAmy(amy), skill: meanSkill(g.skills.levels.amy) };
    for (const ev of g.drivingTest.update(dt, ctx)) g.handleDrivingTestEvent(ev);
    const finch = g.bigs.first('finch')?.unit;
    if (g.drivingTest.passed && !this.platesOff && finch) {
      finch.quad.bodyRoot.traverse((o) => {
        if (o.name === 'finchLPlate') o.visible = false;
      });
      this.platesOff = true;
    }
  }
}

// On the feature list (src/features.ts): every frame.
export const drivingTestFeature = defineFeature({
  name: 'updateDrivingTest',
  stage: 'farm features: remarks and rides',
  tier: 'half',
  why: 'story',
  needs: ['bigs', 'companions', 'daylight', 'drivingTest', 'farm', 'handleDrivingTestEvent', 'player', 'skills'],
  setup: (game) => {
    if (!isDrivingTestGame(game)) throw new Error('updateDrivingTest needs Amy, her test, the Finch and the day');
    return new DrivingTestWatch(game);
  },
  tuning: (host) => [tuningGroup(TUNE.girlsMoving, 'Amy driving test', host.game.drivingTest.p, DRIVING_TEST_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt),
});
