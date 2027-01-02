// Where props.ts stands the farm's own oaks and the distant tree clumps, as numbers (#1187): pure, so the farm's list of placed things
// (farmPlacement.js) sees the trees the game draws. Each takes the builder's own random stream and draws from it in the order the builder always has.

import { patchAt, patchLine, PATCH_CELL } from './patchwork.ts';
import { createLandform } from './landform.ts';
import { FAR_ROADS, FAR_RIVER } from './farLand.ts';
import { nearNeighbourYard } from './neighbourFarm.ts';
import { landFieldAt, landGateways, type LandGatewayLayout, type NeighbourLand } from './neighbourLand.ts';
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
/** m in each of the two sorts of oak's own x and z at a scale of 1 (`FIELD_OAKS`' `foot`, kits/oak.ts): the middle of its trunk's lowest 2.5 m from its origin, so the trunk and not the origin stands on a hedge's line (#1448). */
export const OAK_LEAN: ReadonlyArray<readonly [number, number]> = [[0.03, 0.16], [0.07, 0.13]];

/** What the oaks read of the layout besides what the placement rules do: the Home Loop and the hill's own oaks. */
export type OakLayout = PlacementLayout & { trackPoints?: number[][] | null, hill?: { hedgeOaks?: number[][] | null } | null };

/** What the far clumps read of the layout: how far the land runs, the ground's edge, and what they keep out of. */
export type ClumpLayout = Parameters<typeof nearNeighbourYard>[0] & Parameters<typeof inVillage>[0] & Parameters<typeof inLaneFittings>[0] & {
  ground: { minX: number, maxX: number, minZ: number, maxZ: number }, outerMargin: number, landform: number[][],
  moor?: { bounds: { minX: number, maxX: number, minZ: number, maxZ: number } } | null, neighbourLand?: Pick<NeighbourLand, 'fields'> | null, upperThornby?: { at: number[] } | null,
};

/**
 * The oaks `buildTrees` stands (props.ts) along the new farm's hedges (`fields.hedges`), each with a trunk collider, as `laneTrees` stands Back Lane's:
 * [{ x, z, v (which of the two lists `dealOaks` deals into shapes), s (scale), yaw }]. A spot is drawn for and then left out if it is by a gateway or an end of its line, by the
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
 * The hedgerow trees near enough to be looked at, by species and shape (#1490): one set for the farm, stood by hedgeTrees.ts. The two oaks are the farm's
 * own, each dealt into two shapes by place (`dealOaks`), and the two ashes the nature kit's, all drawn out in proportion (`wide` across, `tall` up), so eight sorts of tree
 * cost six models' draws. `share` is how often each is dealt, `scale` its size (an oak model is 7 m high, an ash 15 m) and `trunk` its trunk's radius at a scale of 1.
 */
export const HEDGE_TREES: ReadonlyArray<{ name: string, model: 'oakA' | 'oakB' | 'ashA' | 'ashB', wide: number, tall: number, scale: readonly [number, number], trunk: number, share: number }> = [
  { name: 'a spreading oak', model: 'oakA', wide: 1.18, tall: 0.9, scale: [1.5, 1.9], trunk: OAK_TRUNK, share: 3 },
  { name: 'an upright oak', model: 'oakA', wide: 0.92, tall: 1.12, scale: [1.4, 1.75], trunk: OAK_TRUNK, share: 2 },
  { name: 'a round-headed oak', model: 'oakB', wide: 1.1, tall: 0.95, scale: [1.5, 1.85], trunk: OAK_TRUNK, share: 3 },
  { name: 'a young oak', model: 'oakB', wide: 0.95, tall: 1, scale: [1, 1.25], trunk: OAK_TRUNK, share: 2 },
  { name: 'a tall ash', model: 'ashA', wide: 0.95, tall: 1.08, scale: [0.85, 1], trunk: 0.34, share: 2 },
  { name: 'an open-crowned ash', model: 'ashA', wide: 1.15, tall: 0.9, scale: [0.8, 0.95], trunk: 0.34, share: 2 },
  { name: 'a broad ash', model: 'ashB', wide: 1.2, tall: 0.92, scale: [0.75, 0.95], trunk: 0.34, share: 2 },
  { name: 'a young ash', model: 'ashB', wide: 0.95, tall: 1, scale: [0.55, 0.7], trunk: 0.34, share: 2 },
];

/** How many of the set are oaks: they come first in it. */
const OAK_SORTS = HEDGE_TREES.filter((t) => t.model.startsWith('oak')).length;

/** A hedgerow tree of the set: where its trunk stands, which sort (an index into `HEDGE_TREES`), its size and its turn. */
export interface HedgeTreeSpot { x: number, z: number, sort: number, s: number, yaw: number }

/** A sort of tree from the set, dealt by its share. */
function dealSort(r: number): number {
  let left = r * HEDGE_TREES.reduce((n, t) => n + t.share, 0);
  return Math.max(0, HEDGE_TREES.findIndex((t) => (left -= t.share) < 0));
}

/** The neighbour's hedgerow trees (#1490): how far apart along her hedges, and what they keep clear of. */
export const LAND_TREES = {
  first: [10, 30], // m along a hedge to its first tree
  gap: [26, 52], // m between trees along a hedge
  gatewayClear: 6, // m beyond a gap's edge kept clear, so a crown doesn't hang over the gate
  endClear: 6, // m kept from each end of a hedge
  gardenClear: 6, // m from the lane's cottages' and houses' gardens
};

/** What her hedges' trees read of the layout besides what the placement rules do. */
export type LandTreeLayout = PlacementLayout & Parameters<typeof nearApproach>[0] & Parameters<typeof inLaneFittings>[0] & LandGatewayLayout;

/**
 * The trees that stand in the neighbour's hedges (#1490), each trunk on its hedge's line: her hedges had none, only the far clumps in her fields. Dealt
 * along every line but the one beside the A-road, whose own hedge trees stand there; every draw is taken whatever is kept, as `hedgeOakSpots` does.
 */
export function landTreeSpots(layout: LandTreeLayout, random: () => number, ctx: PlacementContext = placementContext(layout)): HedgeTreeSpot[] {
  const land = layout.neighbourLand;
  if (!land) return [];
  const P = LAND_TREES;
  const between = ([a, b]: readonly number[]): number => a + random() * (b - a);
  const gateways = landGateways(layout);
  const aRoadSide = Math.max(...land.lines.filter((l) => l.axis === 'x').map((l) => l.at));
  const out: HedgeTreeSpot[] = [];
  for (const line of land.lines) {
    if (line.own) continue; // the young hedge where the lane's houses stood (#1520): none, as the lane by them is near its triangles
    for (let at = line.from + between(P.first); at < line.to - P.endClear; at += between(P.gap)) {
      const sort = dealSort(random());
      const tree = HEDGE_TREES[sort];
      const s = between(tree.scale);
      const yaw = random() * Math.PI * 2;
      const [x, z] = line.axis === 'x' ? [line.at, at] : [at, line.at];
      if (line.axis === 'x' && line.at === aRoadSide) continue;
      if (at < line.from + P.endClear || gateways.some((g) => Math.hypot(g.x - x, g.z - z) < g.width / 2 + P.gatewayClear)) continue;
      if (nearApproach(layout, x, z, P.gardenClear) || inLaneFittings(layout, x, z, P.gardenClear)) continue;
      const r = tree.trunk * tree.wide * s;
      if (placementBreaks({ kind: 'tree', name: tree.name, x, z, corners: circleCorners(x, z, r), solid: true }, layout, ctx).length) continue;
      out.push({ x, z, sort, s, yaw });
    }
  }
  return out;
}

/** The trees along the hedge lines of the fields beside the lane (#1515): how near the lane, how far apart along a line, and what they keep clear of. */
export const LANE_FIELD_TREES = {
  within: 90, // m from the lane: a field and its far hedge, short of where the far clumps begin (`CLUMP_CLEAR`)
  first: [8, 30], // m along a line to its first tree
  gap: [36, 64], // m between trees along a line
  roadClear: 8, // m from the lane's middle, off its verge and its passing places
  farmClear: 20, // m outside the farm's own hedges, which have their oaks
  landClear: 12, // m from the neighbour's fields, whose hedges have trees of their own
  placeClear: 10, // m from the village, the lane's houses, their gardens and the small farm's yard
  apart: 14, // m from any other tree of these: two lines cross at every field's corner
  oaksFrom: 200, // z, m: south of here, by the village, only the oaks: a few ashes put the street over its triangles, as their far version costs three times an oak's and a tile of them all cast shadows
};

/** What the lane's field trees read of the layout besides what the placement rules do. */
export type LaneFieldLayout = PlacementLayout & Parameters<typeof inVillage>[0] & Parameters<typeof inLaneFittings>[0];

/**
 * The trees that stand along the hedge lines of the fields beside the lane (#1515), where the far clumps stood until they were kept 150 m off it: north of
 * the lane by the A-road, between the neighbour's last hedge and the village, and south of the village to where the lane ends. Those fields are the
 * patchwork's (`patchwork.ts`), with no hedge built, so each trunk stands on one of its painted hedge lines. Every draw along a line is taken whatever is kept.
 */
export function laneFieldTreeSpots(
  layout: LaneFieldLayout, fields: Pick<Fields, 'outside'>, roads: Pick<RoadNetwork, 'nearest' | 'road'>, random: () => number, ctx: PlacementContext = placementContext(layout),
): HedgeTreeSpot[] {
  const lane = roads.road('lane');
  if (!lane) return [];
  const P = LANE_FIELD_TREES;
  const between = ([a, b]: readonly number[]): number => a + random() * (b - a);
  const [minX, maxX] = [Math.min(...lane.samples.map((p) => p.x)) - P.within, Math.max(...lane.samples.map((p) => p.x)) + P.within];
  const [minZ, maxZ] = [Math.min(...lane.samples.map((p) => p.z)) - P.within, Math.max(...lane.samples.map((p) => p.z)) + P.within];
  const hers: ReadonlyArray<{ minX: number, maxX: number, minZ: number, maxZ: number }> = layout.neighbourLand?.fields ?? [];
  const inHerLand = (x: number, z: number): boolean => hers.some((f) => x > f.minX - P.landClear && x < f.maxX + P.landClear && z > f.minZ - P.landClear && z < f.maxZ + P.landClear);
  const out: HedgeTreeSpot[] = [];
  for (const axis of ['x', 'z'] as const) {
    const [lo, hi, from, to] = axis === 'x' ? [minX, maxX, minZ, maxZ] : [minZ, maxZ, minX, maxX];
    for (let k = Math.floor(lo / PATCH_CELL); k <= Math.ceil(hi / PATCH_CELL); k++) {
      for (let at = from + between(P.first); at < to; at += between(P.gap)) {
        const dealt = dealSort(random());
        const [x, z] = axis === 'x' ? [patchLine(k, at), at] : [at, patchLine(k, at, 'z')];
        const sort = z > P.oaksFrom ? dealt % OAK_SORTS : dealt;
        const tree = HEDGE_TREES[sort];
        const s = between(tree.scale);
        const yaw = random() * Math.PI * 2;
        if (fields.outside(x, z) < P.farmClear || inHerLand(x, z)) continue;
        const near = roads.nearest(x, z, P.within);
        if (near?.road.id !== 'lane' || near.d < P.roadClear || near.s <= 0 || near.s >= lane.length) continue; // beside the lane, not past its ends or nearer another road
        if (inVillage(layout, x, z, P.placeClear) || nearApproach(layout, x, z, P.placeClear) || inLaneFittings(layout, x, z, P.placeClear)) continue;
        if (out.some((t) => Math.hypot(t.x - x, t.z - z) < P.apart)) continue;
        const r = tree.trunk * tree.wide * s;
        if (placementBreaks({ kind: 'tree', name: tree.name, x, z, corners: circleCorners(x, z, r), solid: true }, layout, ctx).length) continue;
        out.push({ x, z, sort, s, yaw });
      }
    }
  }
  return out;
}

/**
 * m from a road within which a far clump is seen for what it is, a ball on a stick: measured by shooting the same clumps from 100 to 350 m (#1515). At 150
 * and 200 m its flat faces show, at 250 m they no longer do from the saddle. Nearer than that, the hedges have trees of the set above.
 */
export const CLUMP_CLEAR = 250;
/** The rest of what the far clumps keep off, now they stand in the land beyond the ground's edge (#1515). */
export const CLUMP_LAND = {
  edge: 20, // m kept inside the outer edge of the land round the ground (`outerMargin`), where the far landscape's own painted trees begin
  moorFrom: 85, // m up from the valley floor: from here the land is open moor (farLand.ts paints it so), with no hedges to have trees
  wayClear: 16, // m from the roads and the river running on past the map
  hamletClear: 60, // m from Upper Thornby's middle
};
/** Whether (x, z) is within `m` metres of the line through `points`. */
const nearLine = (points: readonly number[][], x: number, z: number, m: number): boolean => points.some(([bx, bz], i) => {
  if (!i) return false;
  const [ax, az] = points[i - 1];
  const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
  return Math.hypot(ax + t * (bx - ax) - x, az + t * (bz - az) - z) < m;
});

/**
 * The low-poly clumps `buildDistantTrees` stands along the far hedgerows (props.ts), no colliders: [{ x, z, s (trunk scale), crown: [yaw, sx, sy, sz] }].
 * None is within `CLUMP_CLEAR` of a road, so they are dealt over the ground and the land round it out to where the far landscape begins (#1515): nearly all
 * the ground is within that of one. `fields` and `roads` are the farm's (createFields, roadNetwork). The crowns' colours are drawn after, by the builder.
 */
export function distantTreeSpots(layout: ClumpLayout, fields: Pick<Fields, 'outside' | 'farm'>, roads: Pick<RoadNetwork, 'nearest'>, random: () => number): Array<{ x: number, z: number, s: number, crown: number[] }> {
  const out: Array<{ x: number, z: number, s: number, crown: number[] }> = [];
  const g = layout.ground;
  const margin = layout.outerMargin - CLUMP_LAND.edge;
  const landAt = createLandform(layout.landform);
  const floor = Math.min(...layout.landform.map(([, h]) => h));
  const moor = layout.moor?.bounds;
  const hamlet = layout.upperThornby?.at;
  let tries = 0;
  while (out.length < 520 && tries++ < 90000) {
    const x = g.minX - margin + random() * (g.maxX - g.minX + 2 * margin);
    const z = g.minZ - margin + random() * (g.maxZ - g.minZ + 2 * margin);
    // Well clear of the farm's hedges, and none on the ground through the south gate, which is kept for the hill.
    if (fields.outside(x, z) < 40) continue;
    if (x > -100 && x < 100 && z > fields.farm.maxZ && z < layout.ground.maxZ + 10) continue;
    if (patchAt(x, z).border > 4 && random() > 0.04) continue;
    const s = 0.8 + random() * 0.9;
    const crown = [random() * 6, s * (3.2 + random() * 1.2), s * (3 + random()), s * (3.2 + random() * 1.2)];
    if (landAt(x) - floor > CLUMP_LAND.moorFrom || (moor && x < moor.maxX + CLUMP_CLEAR && x > moor.minX - CLUMP_CLEAR && z > moor.minZ - CLUMP_CLEAR && z < moor.maxZ + CLUMP_CLEAR)) continue; // nor on open moor, or by the Moor you ride
    if (layout.neighbourLand && landFieldAt(layout.neighbourLand, x, z)) continue; // nor in the neighbour's fields, whose hedges have trees of their own (#1490)
    if (nearNeighbourYard(layout, x, z, 45)) continue; // none stand by her yard or the lane beside it
    if (inVillage(layout, x, z, 14)) continue; // nor in the village
    if (nearApproach(layout, x, z, 14)) continue; // nor in the lane houses' gardens or the small farm's yard (#1085)
    if (roads.nearest(x, z, CLUMP_CLEAR)) continue; // nor where you'd see one close from any road (#1490, #1515)
    if (inLaneFittings(layout, x, z, 14)) continue; // nor in the lane's cottages' gardens (#687)
    if ([...FAR_ROADS, FAR_RIVER].some((r) => nearLine(r.points, x, z, r.halfWidth + CLUMP_LAND.wayClear))) continue; // nor on the roads and the river running on
    if (hamlet && Math.hypot(x - hamlet[0], z - hamlet[1]) < CLUMP_LAND.hamletClear) continue;
    out.push({ x, z, s, crown });
  }
  return out;
}
