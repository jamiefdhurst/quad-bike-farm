// Where props.ts stands the farm's own oaks and the distant tree clumps, as numbers (#1187): pure, so the farm's list of placed things
// (farmPlacement.js) sees the trees the game draws. Each takes the builder's own random stream and draws from it in the order the builder always has.

import { patchAt } from './patchwork.ts';
import { nearNeighbourYard } from './neighbourFarm.ts';
import { inVillage, nearApproach } from './village.ts';
import { inLaneFittings } from './aRoadFittings.ts';
import { pointInPolygon } from './polygons.ts';
import { Track } from './track.ts';
import { placementBreaks, placementContext, circleCorners, type PlacementLayout, type PlacementContext } from './farmPlacement.ts';
import type { Fields } from './fields.ts';
import type { RoadNetwork } from './roads.ts';

/** The farm's hedgerow oaks (#1217): how far apart, and what they keep clear of. */
export const HEDGE_OAKS = {
  first: [15, 60], // m along a line to its first oak
  gap: [35, 55], // m between oaks along a line (#1448: 50 to 100 left most hedges with none once the clear ground was taken out)
  outerGap: [25, 40], // m between them in the farm's outer hedges, the older ones along Back Lane and the lane
  gatewayClear: 6, // m beyond a gateway's half-width kept clear, so a crown doesn't hang over the gap
  endClear: 6, // m kept from each end of a line, where it meets the next hedge at a corner
  farmsteadClear: 10, // m round the farmstead's outline with no oak: the yard, the stackyard, the orchard and the garden have none
  homeLoopClear: 8, // m from the Home Loop's line, which isn't one of `layout.roads`, so the track rule doesn't see it
  oakClear: 25, // m from the hill's own hedgerow oaks (`layout.hill.hedgeOaks`)
  apart: 12, // m at least between two oaks on a line, where one drawn in a gateway's clear ground is stood just past it instead
};
/** The lines that have trees of their own, or none: the wood's and the pit's (their own trees), and the drive's short line with its gates. */
const OWN_TREES = ['wood', 'pit', 'drive'];
const isList = (v: unknown): v is unknown[] => Array.isArray(v);
/** m: an oak's trunk radius at a scale of 1, as its collider. */
export const OAK_TRUNK = 0.32;
/** m in each oak model's own x and z at a scale of 1 (tree-oak-a.glb, tree-oak-b.glb): the middle of its trunk's lowest 2.5 m from its origin, so the trunk and not the origin stands on a hedge's line (#1448). */
export const OAK_LEAN: ReadonlyArray<readonly [number, number]> = [[0.03, 0.16], [0.07, 0.13]];

/** What the oaks read of the layout besides what the placement rules do: the Home Loop and the hill's own oaks. */
export type OakLayout = PlacementLayout & { trackPoints?: number[][] | null, hill?: { hedgeOaks?: number[][] | null } | null };

/** What the far clumps read of the layout: how far the land runs, the ground's edge, and what they keep out of. */
export type ClumpLayout = Parameters<typeof nearNeighbourYard>[0] & Parameters<typeof inVillage>[0] & Parameters<typeof inLaneFittings>[0] & { outerSize: number, ground: { maxZ: number } };

/**
 * The oaks `buildTrees` stands (props.ts) along the new farm's hedges (`fields.hedges`), each with a trunk collider, as `laneTrees` stands Back Lane's:
 * [{ x, z, v (which of the two models), s (scale), yaw }]. A spot is drawn for and then left out if it is by a gateway or an end of its line, by the
 * farmstead, on the Home Loop, by one of the hill's oaks, or breaks a placement rule (farmPlacement.js: a track, water, a reserved place, a building),
 * so every draw is taken whatever is kept and one rule changing moves no other oak. `ctx` is `placementContext`'s.
 */
export function hedgeOakSpots(layout: OakLayout, fields: Fields, random: () => number, ctx: PlacementContext = placementContext(layout, { fields })): Array<{ x: number, z: number, ox: number, oz: number, v: number, s: number, yaw: number }> {
  const P = HEDGE_OAKS;
  const yard = fields.polygons?.farmstead;
  const loop = layout.trackPoints ? new Track(layout.trackPoints) : null;
  const hillOaks = layout.hill?.hedgeOaks ?? [];
  const out: Array<{ x: number, z: number, ox: number, oz: number, v: number, s: number, yaw: number }> = [];
  for (const h of fields.hedges) {
    const between: unknown = h.between ?? []; // the fields a hedge is between, a list on every hedge that has them
    const ownTrees = isList(between) && between.some((b) => OWN_TREES.some((t) => t === b));
    const gap = isList(between) && between.includes('out') ? P.outerGap : P.gap;
    let lastAt = -Infinity; // where the last oak on this line stood
    for (let s = P.first[0] + random() * (P.first[1] - P.first[0]); s < h.length - P.endClear; s += gap[0] + random() * (gap[1] - gap[0])) {
      random(); // was a step either side of the line, still drawn so no later oak moves: each trunk stands on its hedge's line (#1448)
      const v = random() < 0.5 ? 0 : 1;
      const sc = 1.35 + random() * 0.6;
      const yaw = random() * Math.PI * 2;
      if (ownTrees) continue;
      // One drawn by a gateway stands just past its clear ground instead (#1448), so a short hedge with a gate in it still has its oaks.
      const by = h.gaps.find((g) => Math.abs(s - g.at) < g.half + P.gatewayClear);
      const at = by ? by.at + by.half + P.gatewayClear + 0.5 : s;
      if (by && (at > h.length - P.endClear || h.gaps.some((g) => Math.abs(at - g.at) < g.half + P.gatewayClear) || at - lastAt < P.apart)) continue;
      const x = h.x1 + h.dx * at;
      const z = h.z1 + h.dz * at;
      if (yard && pointInPolygon(yard, x, z, -P.farmsteadClear)) continue;
      if (loop && loop.distanceTo(x, z, P.homeLoopClear + 1) < P.homeLoopClear) continue;
      if (hillOaks.some(([ox, oz]) => Math.hypot(x - ox, z - oz) < P.oakClear)) continue;
      const t = { kind: 'tree', name: 'a hedgerow oak', x, z, corners: circleCorners(x, z, OAK_TRUNK * sc), solid: true };
      if (placementBreaks(t, layout, ctx).length) continue;
      lastAt = at;
      // The model's origin, its trunk's lean turned with it (as matrixAt turns it) and taken off, so the trunk is at (x, z).
      const [lx = 0, lz = 0] = OAK_LEAN[v] ?? [];
      out.push({ x, z, ox: x - (lx * Math.cos(yaw) + lz * Math.sin(yaw)) * sc, oz: z - (-lx * Math.sin(yaw) + lz * Math.cos(yaw)) * sc, v, s: sc, yaw });
    }
  }
  return out;
}

/**
 * The low-poly clumps `buildDistantTrees` stands along the far hedgerows (props.ts), no colliders: [{ x, z, s (trunk scale), crown: [yaw, sx, sy, sz] }].
 * `fields` and `roads` are the farm's (createFields, roadNetwork). The crowns' colours are drawn after, by the builder.
 */
export function distantTreeSpots(layout: ClumpLayout, fields: Pick<Fields, 'outside' | 'farm'>, roads: Pick<RoadNetwork, 'nearest'>, random: () => number): Array<{ x: number, z: number, s: number, crown: number[] }> {
  const out: Array<{ x: number, z: number, s: number, crown: number[] }> = [];
  const reach = layout.outerSize / 2 - 20;
  let tries = 0;
  while (out.length < 520 && tries++ < 25000) {
    const x = (random() * 2 - 1) * reach;
    const z = (random() * 2 - 1) * reach;
    // Well clear of the farm's hedges, and none on the ground through the south gate, which is kept for the hill.
    if (fields.outside(x, z) < 40) continue;
    if (x > -100 && x < 100 && z > fields.farm.maxZ && z < layout.ground.maxZ + 10) continue;
    if (patchAt(x, z).border > 4 && random() > 0.04) continue;
    const s = 0.8 + random() * 0.9;
    const crown = [random() * 6, s * (3.2 + random() * 1.2), s * (3 + random()), s * (3.2 + random() * 1.2)];
    if (nearNeighbourYard(layout, x, z, 45)) continue; // none stand by her yard or the lane beside it
    if (inVillage(layout, x, z, 14)) continue; // nor in the village
    if (nearApproach(layout, x, z, 14)) continue; // nor in the lane houses' gardens or the small farm's yard (#1085)
    if (roads.nearest(x, z, 14) || inLaneFittings(layout, x, z, 14)) continue; // nor on a road or its verge, nor in the lane's cottages' gardens (#687)
    out.push({ x, z, s, crown });
  }
  return out;
}
