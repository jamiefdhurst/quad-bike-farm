// The tractor walking off on its own (#1890, from game.ts): the girls remark on it, one runs after it and stops it, or it reaches the hedge
// (tractorRunaway.js, vehicle/creep.ts). Tested on a stand-in game in tests/bigVehicleFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { createRandom } from '../core/random.ts';
import { TractorRunaway, TRACTOR_RUNAWAY_PARAM_RANGES } from './tractorRunaway.ts';
import { girlOf, type LaterLine, type Point, type RideGirl } from './rideGame.ts';

interface CreepingTractor {
  creeping: boolean;
  creepStalled: boolean;
  handSetting: number;
  drivetrain: { setGear(g: number): void };
  engine: { stopKnob(): void };
  position: Point;
  yaw: number;
}
interface RunawayUnit { quad: CreepingTractor }
interface ChasingGirl extends RideGirl {
  paceBoost: number;
  standPoint(side: undefined, quad: CreepingTractor): unknown;
}
interface RunawayGame {
  bigs: { all(kind: string): { unit: RunawayUnit }[], unitOf(x: string): RunawayUnit | null };
  companions: ChasingGirl[];
  world: { fields: { hedgeAhead(x: number, z: number, yaw: number): number }, layout: { hedgeThickness: number } };
  trailer: { hitched: boolean, tractor: unknown };
  hayLater: LaterLine[];
  seed: number;
}
const ASKS = ['bigs', 'companions', 'world', 'trailer', 'hayLater', 'seed']; // one list, as `when` asks it every frame
const isRunawayGame = (g: object): g is RunawayGame => ASKS.every((n) => n in g);

export class RunawayWatch {
  game: RunawayGame;
  runaway: TractorRunaway;
  /** she's running after that tractor, or null */
  job: { girl: ChasingGirl, time: number, unit: RunawayUnit } | null = null;

  constructor(game: RunawayGame) {
    this.game = game;
    this.runaway = new TractorRunaway(undefined, createRandom(game.seed ^ 0x7c4e));
  }

  update(dt: number, ridden: object | null): void {
    const { bigs, companions, world, trailer } = this.game;
    const tractors = bigs.all('tractor').map((b) => b.unit);
    const unit = this.job?.unit ?? tractors.find((u) => u.quad.creeping || u.quad.creepStalled) ?? tractors[0]; // the one walking off
    if (!unit) return;
    const q = unit.quad;
    const stalled = q.creepStalled;
    for (const t of tractors) t.quad.creepStalled = false; // read once, from the one walking off
    const job = this.job;
    if (job) {
      const c = job.girl;
      job.time += dt;
      const caught = c.root.position.distanceTo(q.position) < 2.4;
      if (caught && q.creeping) {
        // Up beside the seat: the hand throttle shut, out of gear and the stop knob pulled.
        q.handSetting = 0;
        q.drivetrain.setGear(0);
        q.engine.stopKnob();
        c.voice.say('tractorRunawayStopped', { urgent: true });
      }
      if (caught || !q.creeping || ridden === unit || job.time > 40) {
        c.paceBoost = 1;
        this.job = null;
      } else if (c.fsm.is('idle')) c.fsm.transition('walking', { goal: 'stand', target: () => c.standPoint(undefined, q) });
    }
    const girls = companions.map((c) => ({ id: c.character.id, free: c.availability().free, dist: c.root.position.distanceTo(q.position) }));
    // The first hedge it's heading for, through the gateways (world/fields.js), less the hedge's thickness.
    const hedge = Math.max(0, world.fields.hedgeAhead(q.position.x, q.position.z, q.yaw) - world.layout.hedgeThickness);
    const ctx = { creeping: q.creeping, stalled, trailer: trailer.hitched && trailer.tractor === q, hedge, girls };
    for (const ev of this.runaway.update(dt, ctx)) {
      const c = girlOf(companions, ev.girl);
      if (!c) continue;
      if (ev.type === 'note') c.voice.say(ev.trailer ? 'tractorCreepTrailer' : 'tractorCreepNote', { urgent: true });
      else if (ev.type === 'chase' && !this.job) {
        c.paceBoost = 2.4; // running, not walking
        this.job = { girl: c, time: 0, unit };
        c.fsm.transition('walking', { goal: 'stand', target: () => c.standPoint(undefined, q) });
        c.voice.say('tractorRunaway', { urgent: true });
      } else if (ev.type === 'hedge') {
        c.voice.say('tractorHedge', { urgent: true });
        this.game.hayLater.push({ left: 2, girl: c.others()[0], key: 'tractorHedgeBlame' });
      }
    }
  }
}

// On the feature list (src/features.ts): while there is a tractor on the farm.
export const tractorRunawayFeature = defineFeature({
  name: 'updateTractorRunaway',
  stage: 'farm features: remarks and rides',
  tier: 'tenth',
  why: 'notices',
  when: (game) => isRunawayGame(game) && !!game.bigs.unitOf('tractor'),
  needs: ['bigs', 'companions', 'hayLater', 'seed', 'trailer', 'world'],
  setup: (game) => {
    if (!isRunawayGame(game)) throw new Error('updateTractorRunaway needs the tractors, the girls, the trailer and the hedges');
    return new RunawayWatch(game);
  },
  tuning: (host) => [tuningGroup(TUNE.driving, 'Tractor runaway', host.runaway.p, TRACTOR_RUNAWAY_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt, frame.ridden),
});
