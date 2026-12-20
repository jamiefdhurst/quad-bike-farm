// What the girls say about the tractor (#1890, from game.ts): the key that doesn't stop it, waiting for the glow plugs, it catching
// (tractorWatch.js), about the one you're on or else the farm's own. Tested on a stand-in game in tests/bigVehicleFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { createRandom } from '../core/random.ts';
import { TractorWatch, TRACTOR_WATCH_PARAM_RANGES } from './tractorWatch.ts';
import { girlOf, type RideGirl } from './rideGame.ts';

interface WatchedUnit {
  quad: {
    position: { x: number, z: number };
    engine: { isRunning: boolean, ignitionOn: boolean, glowHot: boolean, temperature: number, params: { glowWarmAbove: number }, events: { type: string }[] };
  };
}
interface TractorWatchGame {
  bigs: { of(x: unknown): { kind: string } | null, unitOf(x: string): WatchedUnit | null };
  companions: RideGirl[];
  riddenUnit: WatchedUnit | null;
  seed: number;
}
const ASKS = ['bigs', 'companions', 'riddenUnit', 'seed']; // one list, as `when` asks it every frame
const isTractorWatchGame = (g: object): g is TractorWatchGame => ASKS.every((n) => n in g);

export class TractorRemarks {
  game: TractorWatchGame;
  watch: TractorWatch;

  constructor(game: TractorWatchGame) {
    this.game = game;
    this.watch = new TractorWatch(undefined, createRandom(game.seed ^ 0x7a7c));
  }

  update(dt: number): void {
    const { bigs, companions, riddenUnit } = this.game;
    const unit = riddenUnit && bigs.of(riddenUnit)?.kind === 'tractor' ? riddenUnit : bigs.unitOf('tractor'); // the one you're on, or the farm's own
    if (!unit) return;
    const e = unit.quad.engine;
    const girls = companions.map((c) => ({ id: c.character.id, free: c.availability().free, x: c.root.position.x, z: c.root.position.z }));
    const tractor = {
      x: unit.quad.position.x,
      z: unit.quad.position.z,
      running: e.isRunning,
      keyOn: e.ignitionOn,
      glowWaiting: riddenUnit === unit && e.ignitionOn && !e.isRunning && !e.glowHot && e.temperature < e.params.glowWarmAbove,
      caught: e.events.some((ev) => ev.type === 'caught'),
    };
    for (const ev of this.watch.update(dt, { tractor, girls })) {
      girlOf(companions, ev.girl)?.voice.say(`tractor${ev.type[0].toUpperCase()}${ev.type.slice(1)}`, { urgent: true });
    }
  }
}

// On the feature list (src/features.ts): while there is a tractor on the farm.
export const tractorWatchFeature = defineFeature({
  name: 'updateTractorWatch',
  stage: 'farm features: remarks and rides',
  tier: 'every',
  why: 'event',
  when: (game) => isTractorWatchGame(game) && !!game.bigs.unitOf('tractor'),
  needs: ['bigs', 'companions', 'riddenUnit', 'seed'],
  setup: (game) => {
    if (!isTractorWatchGame(game)) throw new Error('updateTractorWatch needs the big vehicles, the girls and the seed');
    return new TractorRemarks(game);
  },
  tuning: (host) => [tuningGroup(TUNE.girlsDo, 'Tractor remarks', host.watch.p, TRACTOR_WATCH_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt),
});
