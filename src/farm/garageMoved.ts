// What you left on the ground where the garage stands now (#1520): the corner was a field before it moved there, so a save from then can have a bale, a
// key, a tool or something lost inside its walls, its pumps or its canopy's posts, or lying at the height the ground was. Pure: no Three.js, no DOM.

import { isFiniteNumber, isObjectLike, prop } from '../core/saveData.ts';
import type { Bounds } from '../world/polygons.ts';
import { FORECOURT_LIFT, type VillageShape } from '../world/village.ts';
import { garageSolids } from '../world/villagePlaces.ts';

/** m: how near something may lie to what is solid, and how far off it is put when it is nearer. A bale is a metre and more across. */
const SMALL = { near: 0, clear: 0.6 };
const BALE = { near: 0.7, clear: 1.3 };
/** m a thing's kept height may be off the ground there before it is taken for the ground's height as it was. */
const STALE = 0.25;

/** (x, z) if it is more than `near` from everything `solid`, or the nearest place `clear` of one of them that is clear of the rest too. */
export function outOfSolid(solid: readonly Bounds[], x: number, z: number, { near, clear } = SMALL): { x: number, z: number } {
  const inside = (px: number, pz: number, m: number): boolean => solid.some((r) => px > r.minX - m && px < r.maxX + m && pz > r.minZ - m && pz < r.maxZ + m);
  if (!inside(x, z, near)) return { x, z };
  let best = { x, z, d: Infinity };
  for (const r of solid) {
    for (const [px, pz] of [[r.minX - clear, z], [r.maxX + clear, z], [x, r.minZ - clear], [x, r.maxZ + clear]]) {
      const d = Math.hypot(px - x, pz - z);
      if (d < best.d && !inside(px, pz, clear - 0.01)) best = { x: px, z: pz, d };
    }
  }
  return { x: best.x, z: best.z };
}

/**
 * Brings what `save` has lying inside the garage out beside it, in the save itself, as `clearFixedPlaces` (spawns.ts) does for a bale on your car's pad, and
 * returns the save: the bales, the lost things, the keys in the grass and the tools on the ground. A tool lying on its corner at a height the ground no
 * longer has is put down on it. Anything else stays as it was left.
 */
export function clearGarage<S>(save: S, village: VillageShape | null, heightAt: (x: number, z: number) => number): S {
  if (!village?.corner || !isObjectLike(save)) return save;
  const solid = garageSolids(village);
  const { box } = village.corner;
  const bales = prop(save, 'bales');
  if (Array.isArray(bales)) {
    bales.forEach((row: unknown, i) => {
      if (!Array.isArray(row) || !isFiniteNumber(row[1]) || !isFiniteNumber(row[2])) return;
      const to = outOfSolid(solid, row[1], row[2], BALE);
      if (to.x !== row[1] || to.z !== row[2]) bales[i] = [row[0], to.x, to.z, ...row.slice(3)];
    });
  }
  for (const things of [prop(prop(save, 'lostThings'), 'lying'), prop(prop(save, 'keys'), 'keys'), prop(prop(save, 'tools'), 'tools')]) {
    if (!isObjectLike(things)) continue;
    for (const thing of Object.values<unknown>({ ...things })) {
      const x = prop(thing, 'x');
      const z = prop(thing, 'z');
      if (!isObjectLike(thing) || !isFiniteNumber(x) || !isFiniteNumber(z)) continue;
      const to = outOfSolid(solid, x, z);
      Object.assign(thing, to);
      const y = prop(thing, 'y');
      const on = to.x > box.minX && to.x < box.maxX && to.z > box.minZ && to.z < box.maxZ;
      const ground = heightAt(to.x, to.z);
      if (on && isFiniteNumber(y) && Math.abs(y - ground) > STALE) Object.assign(thing, { y: village.tarmacAt(to.x, to.z) > 0.5 ? ground + FORECOURT_LIFT : null });
    }
  }
  return save;
}
