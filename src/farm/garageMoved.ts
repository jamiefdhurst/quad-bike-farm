// What you left on the ground where the garage, the lane's houses and the neighbour's new hedge stand now (#1520): all of it was field before they moved there,
// so a save from then can have a bale, a key, a tool or something lost inside their walls or their hedges, or lying at the height the ground was. The brook
// running on to the A-road (#1534) is the same: its last 80 m was field. So is what lay beside the village street before it was bent, and its houses, hedges and oaks with it (#1537), and where the pub's car park has its wall and its shrubs (#1536), and where the pub has its sign's post and its round tables and chairs (#1543). Pure: no Three.js, no DOM.

import { isFiniteNumber, isObjectLike, prop } from '../core/saveData.ts';
import type { Bounds } from '../world/polygons.ts';
import { FORECOURT_LIFT, type VillageShape } from '../world/village.ts';
import { carParkSolids, garageSolids, laneHouseSolids, pubGardenSolids, streetSolids } from '../world/villagePlaces.ts';
import type { Brook } from '../world/brook.ts';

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

/** The brook's channel, as much of it as says where its water and its banks are. */
export type Channel = Pick<Brook, 'maxX' | 'zAt' | 'halfAt' | 'cutAt'>;
/** m of the brook's end that were laid anew when it was carried on to the A-road (#1534), and how far to either side of it: its old end was 11 m south of it. */
const CARRIED_ON = { long: 86, side: 18 };

/** (x, z) if it is out of the brook's new channel, or the place straight up the nearer bank from it that is `clear` of the lip. */
export function outOfChannel(brook: Channel | null | undefined, x: number, z: number, { clear } = SMALL): { x: number, z: number } {
  if (!brook || x < brook.maxX - CARRIED_ON.long || x > brook.maxX || brook.cutAt(x, z) < 0.1) return { x, z };
  const side = z < brook.zAt(x) ? -1 : 1;
  let r = brook.halfAt(x);
  while (r < CARRIED_ON.side && brook.cutAt(x, brook.zAt(x) + side * r) >= 0.1) r += 0.1;
  return { x, z: brook.zAt(x) + side * (r + clear) };
}

/** m either side of the lane's houses, north and south, that their ground was laid anew over: from their old plots to the bridge. */
const LAID_ANEW = 90;

/** m round each of the street's houses and the shop that the ground may lie at another height than it did: how far one moved with the street and its level's reach, and that reach beside it (#1537). */
const STREET_LAID = { along: 4, across: 15 };

/**
 * Brings what `save` has lying inside the garage, the car park's wall, the lane's houses, the street's houses and what stands along it, `hedges` (the neighbour's, where the houses were) or the end of the `brook` out beside it, in the save itself, as `clearFixedPlaces` (spawns.ts) does for a bale on your car's pad, and
 * returns the save: the bales, the lost things, the keys in the grass and the tools on the ground. A tool lying on its corner at a height the ground no
 * longer has is put down on it, there and where `relaid` says the ground was shaped again (the Old Pit's climb, #1591, and where a heap or the plant's pad was moved off it). Anything else stays as it was left.
 */
export function clearMoved<S>(save: S, village: VillageShape | null, heightAt: (x: number, z: number) => number, hedges: readonly Bounds[] = [], brook: Channel | null = null, relaid: (x: number, z: number) => boolean = () => false): S {
  if (!village?.corner || !isObjectLike(save)) return save;
  const street = streetSolids(village);
  const others = [...garageSolids(village), ...carParkSolids(village), ...pubGardenSolids(village), ...laneHouseSolids(village), ...hedges];
  const [solid, solidToBales] = [[...others, ...street.walls], [...others, ...street.whole]];
  const { box } = village.corner;
  const homes = village.laneBuildings.filter((b) => 'approach' in b && b.approach && b.design !== 'farmhouse').map((b) => b.outer);
  const laid: Bounds[] = [box, ...homes.map((r) => ({ minX: r.minX - 15, maxX: r.maxX + 15, minZ: r.minZ - LAID_ANEW, maxZ: r.maxZ + 15 }))];
  for (const { kind, outer: r } of village.buildings) if (kind === 'cottage' || kind === 'shop') laid.push({ minX: r.minX - STREET_LAID.along, maxX: r.maxX + STREET_LAID.along, minZ: r.minZ - STREET_LAID.across, maxZ: r.maxZ + STREET_LAID.across });
  if (brook) laid.push({ minX: brook.maxX - CARRIED_ON.long, maxX: brook.maxX, minZ: brook.zAt(brook.maxX) - CARRIED_ON.side, maxZ: brook.zAt(brook.maxX) + CARRIED_ON.side });
  const bales = prop(save, 'bales');
  if (Array.isArray(bales)) {
    bales.forEach((row: unknown, i) => {
      if (!Array.isArray(row) || !isFiniteNumber(row[1]) || !isFiniteNumber(row[2])) return;
      const dry = outOfChannel(brook, row[1], row[2], BALE);
      const to = outOfSolid(solidToBales, dry.x, dry.z, BALE);
      if (to.x !== row[1] || to.z !== row[2]) bales[i] = [row[0], to.x, to.z, ...row.slice(3)];
    });
  }
  for (const things of [prop(prop(save, 'lostThings'), 'lying'), prop(prop(save, 'keys'), 'keys'), prop(prop(save, 'tools'), 'tools')]) {
    if (!isObjectLike(things)) continue;
    for (const thing of Object.values<unknown>({ ...things })) {
      const x = prop(thing, 'x');
      const z = prop(thing, 'z');
      if (!isObjectLike(thing) || !isFiniteNumber(x) || !isFiniteNumber(z)) continue;
      const dry = outOfChannel(brook, x, z);
      const to = outOfSolid(solid, dry.x, dry.z);
      Object.assign(thing, to);
      const y = prop(thing, 'y');
      const on = relaid(to.x, to.z) || laid.some((r) => to.x > r.minX && to.x < r.maxX && to.z > r.minZ && to.z < r.maxZ);
      const ground = heightAt(to.x, to.z);
      if (on && isFiniteNumber(y) && Math.abs(y - ground) > STALE) Object.assign(thing, { y: village.tarmacAt(to.x, to.z) > 0.5 ? ground + FORECOURT_LIFT : null });
    }
  }
  return save;
}
