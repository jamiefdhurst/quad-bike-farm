// What the girls say at the river (#1890, from game.ts's updateRiverWatch): at the crossing, and when its deep water drowns your engine
// (riverWatch.js). Tested on a stand-in game in tests/talkFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { createRandom } from '../core/random.ts';
import { RiverWatch, RIVER_WATCH_PARAM_RANGES, riverListeners } from './riverWatch.ts';
import { girlOf, type Point, type TalkGirl, type TalkUnit } from './talkGame.ts';

interface River {
  cross: { x: number };
  zoneAt(x: number, z: number): string;
}
/** A girl as the river's warnings find her: where she is in the world (her root hangs from a seat when she sits), and her state. */
type RiverGirl = TalkGirl & { root: { getWorldPosition(into: unknown): Point }, tmpV: unknown, state: string };

interface RiverGame {
  /** the vehicle you are on, as a rider or a passenger, or null */
  boardUnit: TalkUnit | null;
  camera: { position: Point };
  companions: RiverGirl[];
  riddenUnit: TalkUnit | null;
  seed: number;
  world: { river?: River | null, heights: { brook: { zAt(x: number): number } } };
}
const isRiverGame = (g: object): g is RiverGame => ['boardUnit', 'camera', 'companions', 'riddenUnit', 'seed', 'world'].every((n) => n in g);

export class RiverRemarks {
  game: RiverGame;
  watch: RiverWatch;

  constructor(game: RiverGame) {
    this.game = game;
    this.watch = new RiverWatch(undefined, createRandom(game.seed ^ 0x61e5));
  }

  update(dt: number): void {
    const { world, boardUnit, riddenUnit, companions } = this.game;
    const river = world.river;
    if (!river) return;
    const at = boardUnit ? boardUnit.quad.position : this.game.camera.position;
    const e = riddenUnit?.quad.engine;
    const drowned = !!e && e.water >= e.params.waterStallAt && river.zoneAt(at.x, at.z) === 'deep';
    const cz = world.heights.brook.zAt(river.cross.x);
    for (const ev of this.watch.update(dt, { you: { x: at.x, z: at.z }, crossing: { x: river.cross.x, z: cz }, drowned, girls: riverListeners(companions) })) {
      const girl = girlOf(companions, ev.girl); // said as it happens; mid-line, it is tried again (riverWatch.js `missed`)
      if (!girl?.voice.say(ev.type === 'near' ? 'riverNear' : 'riverStall', { urgent: true })) this.watch.missed(ev.type);
    }
  }
}

// On the feature list (src/features.ts): every frame.
export const riverWatchFeature = defineFeature({
  name: 'updateRiverWatch',
  stage: 'farm features: remarks and rides',
  tier: 'tenth',
  why: 'notices',
  needs: ['boardUnit', 'camera', 'companions', 'riddenUnit', 'seed', 'world'],
  setup: (game) => {
    if (!isRiverGame(game)) throw new Error('updateRiverWatch needs the world, the girls and the seed');
    return new RiverRemarks(game);
  },
  tuning: (host) => [tuningGroup(TUNE.girlsDo, 'River remarks', host.watch.p, RIVER_WATCH_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt),
});
