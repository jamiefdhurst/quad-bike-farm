// A plastic held with cable ties (#144; moved from game.ts in #1890): Amy says what she thinks of it each time she comes up to the quad
// (bodgeWatch.js), and every quad's cracked or tied plastics are drawn on its model when they change. Tested on a stand-in game in
// tests/faultFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { BodgeWatch, BODGE_PARAM_RANGES } from './bodgeWatch.ts';
import { stream } from '../core/random.ts';

interface BodgeGirl {
  character: { id: string };
  root: { position: { x: number, z: number } };
  availability(): { canRemark: boolean };
  params: { bodgeKeen: number };
  voice: { say(line: string): unknown };
}
interface BodgeGame {
  seed: number;
  units: { id: string, quad: { syncPlastics?: () => void, faults: { kept: { tied?: unknown } }, position: { x: number, z: number } } }[];
  companions: BodgeGirl[];
  girlRide(c: BodgeGirl): unknown;
}
const isBodgeGame = (g: object): g is BodgeGame => ['seed', 'units', 'companions', 'girlRide'].every((n) => n in g);

export class BodgeSighting {
  game: BodgeGame;
  watch = new BodgeWatch();
  /** whether a girl who sees a bodged piece remarks on it */
  random: () => number;

  constructor(game: BodgeGame) {
    this.game = game;
    this.random = stream(game.seed, 'bodgeSeen');
  }

  update(dt: number): void {
    const { units, companions } = this.game;
    for (const u of units) u.quad.syncPlastics?.(); // drawn on the model when they change, parked or not (a key compare; plasticMarks.js)
    const quads = units.filter((u) => u.quad.faults.kept.tied).map((u) => ({ id: u.id, x: u.quad.position.x, z: u.quad.position.z }));
    const girls = companions.map((c) => ({ id: c.character.id, x: c.root.position.x, z: c.root.position.z, free: c.availability().canRemark || !!this.game.girlRide(c), keen: c.params.bodgeKeen }));
    for (const e of this.watch.update(dt, girls, quads, this.random)) companions.find((c) => c.character.id === e.girl)?.voice.say('bodgeSeen');
  }
}

// On the feature list (src/features.ts): the bodged plastics, and Amy seeing them.
export const bodgeWatchFeature = defineFeature({
  name: 'updateBodges',
  stage: 'farm features: faults',
  tier: 'tenth',
  why: 'notices',
  needs: ['companions', 'girlRide', 'seed', 'units'],
  setup: (game) => {
    if (!isBodgeGame(game)) throw new Error('updateBodges needs the units and the girls');
    return new BodgeSighting(game);
  },
  tuning: (host) => [tuningGroup(TUNE.girlsMoving, 'Bodged plastics', host.watch.p, BODGE_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt),
});
