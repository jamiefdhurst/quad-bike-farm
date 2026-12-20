// What the girls say at the gravel pit (#1890, from game.ts's updateQuarryWatch): when you come to its lip, and when your engine stops down in
// it (quarryWatch.js). Tested on a stand-in game in tests/talkFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { createRandom } from '../core/random.ts';
import { QuarryWatch, QUARRY_WATCH_PARAM_RANGES } from './quarryWatch.ts';
import { girlOf, type Point, type TalkGirl, type TalkUnit } from './talkGame.ts';

interface Quarry {
  polar(x: number, z: number): { a: number, s: number };
  inQuarry(x: number, z: number): boolean;
  inPit(x: number, z: number): boolean;
  rimAt(a: number): number;
}
interface QuarryGame {
  /** the vehicle you are on, as a rider or a passenger, or null */
  boardUnit: TalkUnit | null;
  camera: { position: Point };
  companions: TalkGirl[];
  seed: number;
  world: { fields: { quarry?: Quarry | null } };
}
const isQuarryGame = (g: object): g is QuarryGame => ['boardUnit', 'camera', 'companions', 'seed', 'world'].every((n) => n in g);

export class QuarryRemarks {
  game: QuarryGame;
  watch: QuarryWatch;

  constructor(game: QuarryGame) {
    this.game = game;
    this.watch = new QuarryWatch(undefined, createRandom(game.seed ^ 0x9a17));
  }

  update(dt: number): void {
    const { world, boardUnit, companions } = this.game;
    const quarry = world.fields.quarry;
    if (!quarry) return;
    const unit = boardUnit;
    const at = unit ? unit.quad.position : this.game.camera.position;
    const { a, s } = quarry.polar(at.x, at.z);
    const girls = companions.map((c) => ({ id: c.character.id, free: c.availability().canRemark, x: c.root.position.x, z: c.root.position.z }));
    const running = !!unit && unit.quad.engine.isRunning;
    const fromLip = quarry.inQuarry(at.x, at.z) ? s - quarry.rimAt(a) : Infinity;
    for (const ev of this.watch.update(dt, { you: { x: at.x, z: at.z }, fromLip, inPit: quarry.inPit(at.x, at.z), running, girls })) {
      girlOf(companions, ev.girl)?.voice.say(ev.type === 'near' ? 'pitNear' : 'pitStall', { urgent: ev.type === 'stall' });
    }
  }
}

// On the feature list (src/features.ts): every frame.
export const quarryWatchFeature = defineFeature({
  name: 'updateQuarryWatch',
  stage: 'farm features: remarks and rides',
  tier: 'tenth',
  why: 'notices',
  needs: ['boardUnit', 'camera', 'companions', 'seed', 'world'],
  setup: (game) => {
    if (!isQuarryGame(game)) throw new Error('updateQuarryWatch needs the world, the girls and the seed');
    return new QuarryRemarks(game);
  },
  tuning: (host) => [tuningGroup(TUNE.world, 'Pit remarks', host.watch.p, QUARRY_WATCH_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt),
});
