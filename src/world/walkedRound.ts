// The buildings a girl walks round rather than into (npc/detour.ts), as boxes on the ground: the barn with its doorway, the field shed, the
// shepherd's hut, and the Dutch barn with its open front as its doorway (#615). Pure, so the walking tests (tests/walkOut.test.js) walk her
// round the same ones as the world does.

import { detourBoxes, type BarnLayout } from './barn.ts';
import { hutShape } from './hut.ts';
import { dutchBarnShape, type DutchBarnShape, type OutbuildingsLayout } from './outbuildings.ts';

/** A building as npc/detour.ts walks her round it: its box on the ground, and its doorway, `out` the way out of it. */
export interface Building {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  door?: { x: number, z: number, halfWidth: number, out?: { x: number, z: number } } | null;
}

/** What the buildings walked round read of the layout. */
export type WalkedRoundLayout = BarnLayout & Pick<OutbuildingsLayout, 'fieldShed' | 'dutchBarn' | 'restSpots'> & Parameters<typeof hutShape>[0];

/** The buildings with walls all round (a doorway at most): the barn, the field shed and the hut. They hide you from a girl as well (npc/sight.ts). */
export function walledBuildings(layout: WalkedRoundLayout): Building[] {
  const sh = layout.fieldShed;
  const hut = hutShape(layout);
  return [
    ...detourBoxes(layout),
    ...(sh ? [{ minX: sh.x - sh.halfX, maxX: sh.x + sh.halfX, minZ: sh.z - sh.halfZ, maxZ: sh.z + sh.halfZ }] : []),
    ...(hut ? [hut.box()] : []),
  ];
}

/**
 * The Dutch barn as a building she walks round: its whole footprint, with its open front (+z) as the doorway, so a walk past it goes round
 * its corners and a walk in under its roof goes round to the front and in. Her probes look a couple of metres ahead and never found the ends
 * of its 15 m back wall: a girl behind it paced up and down the middle of it for good (#615). Its open west end is not used as a way in, as
 * the detour has one doorway a building; the front is all open, so the way round is a few metres at most.
 */
export function dutchBarnWalkedRound(shape: Pick<DutchBarnShape, 'outer'> | null): Building | null {
  if (!shape) return null;
  const o = shape.outer;
  // The doorway stops short of the corner stanchions by a girl's width, or one stood off a corner counted as in front of it and went
  // straight in past the stanchion.
  return { ...o, door: { x: (o.minX + o.maxX) / 2, z: o.maxZ, halfWidth: (o.maxX - o.minX) / 2 - 0.6, out: { x: 0, z: 1 } } };
}

/** The buildings she walks round, from the layout (the inspection pit, which comes and goes, is added by the world while it stands). */
export function buildingsWalkedRound(layout: WalkedRoundLayout): Building[] {
  const dutch = dutchBarnWalkedRound(dutchBarnShape(layout));
  return [...walledBuildings(layout), ...(dutch ? [dutch] : [])];
}
