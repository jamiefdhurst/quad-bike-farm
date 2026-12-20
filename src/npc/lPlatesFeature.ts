// The L plates (#1890, from game.ts's updateLPlates): Jess tapes them to Amy's quad, Amy peels them off, and once she's confident she tapes them
// to the tractor (lPlates.js); the plate itself shown on whichever has them (vehicle/lPlateModel.ts). What the plates need to know and what
// each event means stay on the game (lPlatesContext, handleLPlateEvent), as the girls' chooser asks them too. Tested on a stand-in game in
// tests/carFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { LPlates, LPLATE_PARAM_RANGES, type LPlatesNow } from './lPlates.ts';
import { LPlateSet } from '../vehicle/lPlateModel.ts';
import type { Object3D } from 'three';
import type { CarGirl, CarUnit } from './carGame.ts';

interface Plated { bodyRoot: Object3D }
interface PlateGirl extends CarGirl { claimedSpec?: string | null }
interface LPlatesGame {
  lPlates: LPlates;
  companions: PlateGirl[];
  girlUnits: CarUnit<Plated>[];
  bigs: { unitOf(kind: string): CarUnit<Plated> | null | undefined };
  lPlatesContext(): LPlatesNow | null;
  handleLPlateEvent(ev: object): void;
}
const isLPlatesGame = (g: object): g is LPlatesGame => ['lPlates', 'companions', 'girlUnits', 'bigs', 'lPlatesContext', 'handleLPlateEvent'].every((n) => n in g);

export class LPlateWatch {
  game: LPlatesGame;
  /** the plate, on Amy's quad, the tractor or nothing */
  plateSet = new LPlateSet();

  constructor(game: LPlatesGame) {
    this.game = game;
  }

  update(dt: number): void {
    const g = this.game;
    const ctx = g.lPlatesContext();
    if (!ctx) return;
    for (const ev of g.lPlates.update(dt, ctx)) g.handleLPlateEvent(ev);
    const amy = g.companions.find((c) => c.character.id === 'amy');
    const mine = g.girlUnits.find((u) => u.id === amy?.claimedSpec);
    const where = g.lPlates.where;
    const tractor = where === 'tractor' ? g.bigs.unitOf('tractor') : null;
    if (tractor) this.plateSet.showOn(tractor.quad.bodyRoot, 'tractor');
    else this.plateSet.showOn(where === 'quad' && mine ? mine.quad.bodyRoot : null, 'quad');
  }
}

// On the feature list (src/features.ts): every frame.
export const lPlatesFeature = defineFeature({
  name: 'updateLPlates',
  stage: 'farm features: remarks and rides',
  tier: 'tenth',
  why: 'notices',
  needs: ['bigs', 'companions', 'girlUnits', 'handleLPlateEvent', 'lPlates', 'lPlatesContext'],
  setup: (game) => {
    if (!isLPlatesGame(game)) throw new Error('updateLPlates needs the L plates, the girls and their quads');
    return new LPlateWatch(game);
  },
  tuning: (host) => [tuningGroup(TUNE.girlsMoving, 'L plates', host.game.lPlates.p, LPLATE_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt),
});
