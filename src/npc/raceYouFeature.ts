// Your part in a race (#1890, from game.ts's updateRaceYou): lined up on the grid, then your lap judged (race.js). It ran at the start of
// updateConvoy and under its condition, so it is listed just before follow the leader with the same one. Tested on a stand-in game in
// tests/contestFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { YouRun, youOnGrid, type RaceParams } from './race.ts';
import { nearestTrackFraction } from '../world/startLine.ts';
import type { ContestQuad, Hud } from './contestGame.ts';

interface TrackPoint { x: number; z: number; tx: number; tz: number }
interface RaceYouGame {
  race: {
    active: boolean;
    phase: string;
    picks?: Record<string, string> | null;
    ready: Set<string>;
    p: Pick<RaceParams, 'youGridRadius' | 'youGridYaw' | 'youOutAfter' | 'youCheckpoints' | 'youFinishRadius'>;
    grid(id: string): void;
    ungrid(id: string): void;
    finish(id: string): void;
    abort(id: string): void;
  };
  world: { track: { sample(u: number): TrackPoint } };
  raceStart: number;
  hud: Hud;
}
const isRaceYouGame = (g: object): g is RaceYouGame => ['race', 'world', 'raceStart', 'hud'].every((n) => n in g);
// game.recalling is set only once the bell has been rung, so it is not asked for.
interface ConvoyOn { recalling?: unknown; convoy: { active: boolean, forced: boolean } }
const isConvoyOn = (g: object): g is ConvoyOn => 'convoy' in g;
interface Ridden { id: string; quad: ContestQuad & { engine: { isRunning: boolean } } }
const isRidden = (r: object | null): r is Ridden => !!r && 'quad' in r && 'id' in r;

export class RaceYou {
  game: RaceYouGame;
  /** your lap, once the race is on */
  run: YouRun | null = null;
  /** seconds since your lap was last judged: it is judged five times a second */
  clock = 0;

  constructor(game: RaceYouGame) {
    this.game = game;
  }

  update(dt: number, ridden: Ridden | null): void {
    const { race, world, raceStart, hud } = this.game;
    if (!race.active || !race.picks?.you) return void (this.run = null);
    const q = ridden?.quad;
    const line = world.track.sample(raceStart);
    const dist = q ? Math.hypot(q.position.x - line.x, q.position.z - line.z) : Infinity;
    if (race.phase === 'gather' || race.phase === 'countdown') {
      // Once lined up you may roll a little on a slope; the count-down only drops you if you really move off.
      const speed = q ? (race.ready.has('you') && Math.abs(q.forwardSpeed) < 2 ? 0 : q.forwardSpeed) : 9;
      const on = !!q && ridden?.id === race.picks.you && youOnGrid({ dist, speed, yaw: q.yaw }, Math.atan2(line.tx, line.tz), race.p);
      if (on && !race.ready.has('you')) {
        race.grid('you');
        hud.toast('On the line. Waiting for the girls', 2);
      } else if (!on) race.ungrid('you');
    } else if (race.phase === 'race') {
      this.run ??= new YouRun(raceStart, race.p);
      this.clock += dt;
      if (this.clock < 0.2) return;
      const step = this.clock;
      this.clock = 0;
      const u = q ? nearestTrackFraction(world.track, q.position.x, q.position.z) : raceStart;
      const verdict = this.run.update(step, { riding: !!q && ridden?.id === race.picks.you, running: !!q && q.engine.isRunning, u, distToLine: dist });
      if (verdict === 'finish') race.finish('you');
      else if (verdict === 'out') race.abort('you');
    }
  }
}

// On the feature list (src/features.ts): when follow the leader runs.
export const raceYouFeature = defineFeature({
  name: 'updateRaceYou',
  stage: 'farm features: lane',
  tier: 'tenth',
  why: 'timer',
  when: (game, frame) => isConvoyOn(game) && !game.recalling && (frame.auto || game.convoy.active || game.convoy.forced),
  needs: ['convoy', 'hud', 'race', 'raceStart', 'recalling', 'world'],
  setup: (game) => {
    if (!isRaceYouGame(game)) throw new Error('updateRaceYou needs the race, the track and its start');
    return new RaceYou(game);
  },
  update: (host, frame) => host.update(frame.dt, isRidden(frame.ridden) ? frame.ridden : null),
});
