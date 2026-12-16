// How much long grass is over a spot on the farm (#1890, from game.js), for a thing lying in it (items/lostThings.js): none on the yard's
// hard ground, in the barn or in an outbuilding, as the wear leaves them, otherwise what the ground there is. The game keeps `grassCoverAt`,
// as the lost things, the tool board and the key board ask it. Tested on a stand-in world in tests/worldLoadParts.test.js.

import { hasAll } from '../core/lateGame.ts';
import { coverAt, DEFAULT_LOST_PARAMS } from './lostThings.js';

interface CoverGame {
  world: {
    layout: { yard: { x: number; z: number; radius: number } };
    inBarn(x: number, z: number, margin: number): boolean;
    outbuildings: { builtAt(x: number, z: number, margin: number): unknown };
    fields: { areaOf(x: number, z: number): string };
    tarmacAt(x: number, z: number): number;
    stubbleAt(x: number, z: number): number;
  };
  lost: { p: typeof DEFAULT_LOST_PARAMS };
}
const isCoverGame = (g: object): g is CoverGame => hasAll(g, ['world', 'lost']);

/** How much long grass is over (x, z), 0..1. */
export function grassCoverAt(game: object, x: number, z: number): number {
  if (!isCoverGame(game)) throw new Error('the grass\'s cover needs the world and the lost things\' tuning');
  const w = game.world;
  const yard = w.layout.yard;
  if (Math.hypot(x - yard.x, z - yard.z) < yard.radius || w.inBarn(x, z, 1) || w.outbuildings.builtAt(x, z, 0.5)) return 0; // hard ground, as the wear's exemptions
  return coverAt(w.fields.areaOf(x, z), w.tarmacAt(x, z), w.stubbleAt(x, z), game.lost.p);
}
