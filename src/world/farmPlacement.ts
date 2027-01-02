// Everything the farm places, as numbers, and the rules a placement must keep (#1187). Pure: no Three.js. `farmPlacements` lists each thing a builder
// stands on the farm (hedges block by block with their solid boxes, walls, fences and rails, gates, buildings, trees, props, landmarks), each from the
// same function or layout entry its builder reads, so the list can't drift from what is drawn. The rules each take one thing and say why it is in the
// wrong place, or null: a builder can ask before it places (`placementBreaks`), and tests/farmPlacement.test.js runs all of them over the whole farm.
// Positions are game metres; `toPlan` turns one into the plan's metres (docs/farm-plan.md) for a message.

import { PLAN_ORIGIN, STOCK_FIELDS } from './layout.ts';
import { tiedOpenSpots, leafRoutes } from './fieldPlan.ts';
import { createFields, type Fields, type FieldsLayout } from './fields.ts';
import { roadNetwork, type RoadDef } from './roads.ts';
import { createTerrainHeight, type TerrainLayout } from './terrainHeight.ts';
import { Track } from './track.ts';
import { layHedge, layLaneHedge, endGaps, bypassPostFace, postBoards, BOARD_THICK } from './hedgeLay.ts';
import { farmWaterAt } from './waterAt.ts';
import { HEDGE_SOLID_HALF } from './hedgeSolid.ts';
import { streamFor } from './propStreams.ts';
import { laneHedgeRuns, laneGaps, laneGates, laneStile, sidePoint, hedgeOffset } from './laneHedges.ts';
import { HEADWALL, pipeEnd } from './brookPipe.ts';
import { aRoadGaps, junctionSites, junctionFittings, directionSignsOf, bendBins, layByOf } from './aRoadFittings.ts';
import { neighbourLandShape, landThings, type NeighbourLand } from './neighbourLand.ts';
import { neighbourFarmShape } from './neighbourFarm.ts';
import { yardFootprints } from './neighbourYard.ts';
import { createOutbuildings, type OutbuildingsLayout } from './outbuildings.ts';
import { wallBoxes, type BarnLayout } from './barn.ts';
import { hutShape } from './hut.ts';
import { cairnAt, CAIRN } from './hill.ts';
import { homeHedges } from './streetGardens.ts';
import { villageShape, houseToWorld, hedgeCorners, type VillageData } from './village.ts';
import { wallPieces } from './moor.ts';
import { createWoods, woodsPlants, TRUNK_RADIUS } from './woods.ts';
import { BUILT_KINDS, landmarkFittings } from './fieldLandmarks.ts';
import { hedgeOakSpots, distantTreeSpots, landTreeSpots, laneFieldTreeSpots, HEDGE_TREES, OAK_TRUNK } from './treeSpots.ts';
import { polygonBounds, pointInPolygon } from './polygons.ts';
import { createRiver, type RiverLayout } from './river.ts';
import { riversidePlaces, fenceStretches, WILLOW_TRUNK, CRACK_WILLOW_SCALE, type RiversideLayout } from './riverPlaces.ts';
import { laneGateOf, laneReach, entrancePlan, entranceHedges, ENTRANCE } from './pitEntrance.ts';
import { pitGrowth } from './pitGrowth.ts';
import { quarryPlants } from './quarry.ts';
import { pitCover, pitLip, pitTreeLine } from './pitScrub.ts';
import { farmsteadKitThings, type gardenSides, type YardSpots, type KitThing } from './yardPlaces.ts';
import { laneTreeSpots, laneTreeThings, backLaneThings, busStopThing, laneCottageThings, skipDraws, BACK_LANE_DRAWS_BEFORE_TREES } from './lanePlaces.ts';
import { moorThings, type MoorSpots } from './moorPlaces.ts';
import { villageThings } from './villagePlaces.ts';
import { woodThings, type LeanTo } from './woodPlaces.ts';
import { pitRelicThings } from './pitPlaces.ts';
import { hillThings, electricLineThings, type HillPlacesLayout } from './hillPlaces.ts';
import { createElectricFence, type FencePlan } from './electricFence.ts';
import { climbGates, climbMarker, MARKER_REACH, type ClimbCourse } from './climbCourse.ts';

/** m: how far two shapes must overlap, or a shape reach into a place, before it counts. Less is a touch, which the rules allow. */
export const PLACE_TOLERANCE = 0.05;
/** m either side of a footpath's or bridleway's line that is kept for it. */
export const ROUTE_HALF = 1;
/** m round a reserved spot (a crossing, a trough, the moor gate, a pole) that is kept for what goes there. */
export const SPOT_RADIUS = 1.5;
/** The kinds that are a boundary: they meet a route where it crosses them (at a crossing), so only what stands on a route is a break. */
const BOUNDARY_KINDS = ['hedge', 'hedgeLeaves', 'wall', 'fence', 'rail'];

/** A place in game metres as the plan's metres, for a message: (x, z) to [x, z] on docs/farm-plan.md. */
export const toPlan = (x: number, z: number): number[] => [Math.round((x + PLAN_ORIGIN[0]) * 10) / 10, Math.round((z + PLAN_ORIGIN[1]) * 10) / 10];

type Pt = number[];
type Spot = { x: number, z: number };
type Turned = Spot & { yaw?: number | null };
/** A rectangle in game metres. */
export interface PlaceRect { minX: number; maxX: number; minZ: number; maxZ: number }

/** The corners of a box `hx` by `hz` either side of (x, z), turned `turn` about the up axis as a collider is (its local x along (cos, -sin)). */
export function boxCorners(x: number, z: number, hx: number, hz: number, turn = 0): Pt[] {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + a * hx * c + b * hz * s, z - a * hx * s + b * hz * c]);
}

/** A circle as an octagon round it (it holds the circle), for the shapes the rules compare. */
export function circleCorners(x: number, z: number, r: number): Pt[] {
  const R = r / Math.cos(Math.PI / 8);
  return Array.from({ length: 8 }, (_, i) => [x + R * Math.cos((i * Math.PI) / 4 + Math.PI / 8), z + R * Math.sin((i * Math.PI) / 4 + Math.PI / 8)]);
}

const boundsOf = (pts: Pt[]): PlaceRect => polygonBounds(pts);
const rectCorners = (r: PlaceRect): Pt[] => [[r.minX, r.minZ], [r.maxX, r.minZ], [r.maxX, r.maxZ], [r.minX, r.maxZ]];

/** What a placed thing may carry beyond its shape: see `farmPlacements`. */
export interface PlacedExtra {
  owner?: string | PlaceRect | null;
  water?: boolean;
  gate?: boolean;
  /** The id of the gateway a gate's leaf hangs in, whose opening it may stand in. */
  hangsIn?: string;
  reserved?: string;
  index?: number;
  house?: string;
  part?: unknown;
}

/** One placed thing: `kind`, `name` (what a message calls it), its middle, its footprint's corners (convex), whether it is solid, and what it may do. */
export interface Placed extends PlacedExtra { kind: string; name: string; x: number; z: number; corners: Pt[]; solid: boolean }

function thing(kind: string, name: string, x: number, z: number, corners: Pt[], solid: boolean, extra: PlacedExtra = {}): Placed {
  return { kind, name, x, z, corners, solid, ...extra };
}
const box = (kind: string, name: string, x: number, z: number, hx: number, hz: number, turn: number, solid: boolean, extra?: PlacedExtra): Placed =>
  thing(kind, name, x, z, boxCorners(x, z, hx, hz, turn), solid, extra);
const disc = (kind: string, name: string, x: number, z: number, r: number, solid: boolean, extra?: PlacedExtra): Placed =>
  thing(kind, name, x, z, circleCorners(x, z, r), solid, extra);
const rect = (kind: string, name: string, r: PlaceRect, solid: boolean, extra?: PlacedExtra): Placed =>
  thing(kind, name, (r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2, rectCorners(r), solid, extra);
/** A thing from a builder's place function (yardPlaces.ts, lanePlaces.ts, moorPlaces.ts, villagePlaces.ts) as the list takes it: a disc, or a turned box. */
function fromKit(k: KitThing): Placed {
  const extra = { ...(k.gate ? { gate: true } : {}), ...(k.water ? { water: true } : {}), ...(k.owner ? { owner: k.owner } : {}), ...(k.house ? { house: k.house } : {}) };
  return k.round ? disc(k.kind, k.name, k.x, k.z, k.hx, k.solid, extra) : box(k.kind, k.name, k.x, k.z, k.hx, k.hz, k.turn, k.solid, extra);
}

/** The farm's layout (layout.js `LAYOUT`) as the placements read it. */
/** The layout's reserved spots as the list reads them (`RESERVED_PLAN`). */
type PlacementReserved = {
  troughs: Array<{ field: string, at: Pt }>, powerLine: { poles: Pt[] }, footpath?: Pt[][] | null, bridleway?: Pt[][] | null,
  crossings?: Array<{ route: string, at: Pt }> | null, moorGate?: { at: Pt } | null,
};

export type PlacementLayout = Omit<FieldsLayout, 'boundaries' | 'gateways' | 'reserved'> & TerrainLayout & BarnLayout & OutbuildingsLayout & RiverLayout & Omit<RiversideLayout, 'boundaries' | 'gateways'> & Parameters<typeof hutShape>[0] & Parameters<typeof aRoadGaps>[2] & {
  hedgeThickness: number,
  hedgeHeight: number,
  outerMargin: number,
  landform: number[][],
  upperThornby?: { at: number[] } | null,
  ground: { minX: number, maxX: number, minZ: number, maxZ: number },
  boundaries: Array<{ kind: string, points: Pt[], between?: string[] | null }>,
  gateways: Array<{ a: string, b: string, boundary: number, at: number, half?: number }>,
  moor: MoorSpots & { wall: Parameters<typeof wallPieces>[0] & { thickness: number }, gate: Spot & { width: number, yaw: number } },
  hill?: {
    paddocks?: {
      east?: { wall?: { from: number, to: number, z: number, gap: { at: number, half: number } } | null, thorns: Pt[] } | null, west?: { trees: Pt[] } | null,
    } | null,
    hedgeOaks?: Pt[] | null, riverside?: { gates?: unknown } | null, viewpoint?: { x: number, z: number, yaw: number } | null,
    wood?: HillPlacesLayout['hill']['wood'] | null, climb?: ClimbCourse | null, fence?: FencePlan | null,
  } | null,
  gate?: (Spot & { side?: string | null, width: number, open?: boolean }) | null,
  quarry?: { gates?: Array<Spot & { id: string, open?: boolean, width: number, inward: Pt }> | null, outline?: unknown } | null,
  roads?: RoadDef[] | null,
  neighbourLand?: NeighbourLand | null,
  road?: { bypass?: (Spot & { width: number }) | null } | null,
  laneFittings?: {
    gateways: Array<Spot & { width: number }>, gritBins: Spot[], postbox: Spot, binStand: Spot, southFingerpost?: Spot | null,
    cottages: { minX: number, maxX: number, minZ: number, maxZ: number, gardenDepth: number },
  } | null,
  junctions: Parameters<typeof junctionSites>[1],
  village?: VillageData | null,
  publicLane?: { x: number, halfWidth: number } | null,
  farmBridge?: (Turned & { width: number, length: number }) | null,
  harrows?: Turned | null,
  trailer?: Turned | null,
  tipTrailer?: Turned | null,
  sprayer?: Turned | null,
  cars?: Record<string, Turned> | null,
  dieselBowser?: Spot | null,
  fuelTank?: Spot | null,
  generator?: Spot | null,
  bonfire?: Spot | null,
  jumpRamp?: (Spot & { width: number, length: number, yaw: number }) | null,
  strawBaleSpots?: Pt[] | null,
  brushwood?: Pt[] | null,
  logYard?: { scenery?: { leanTo: LeanTo, block: Spot } | null } | null,
  jerryCanSpots?: Array<Spot & { where?: string | null }> | null,
  farmAnimals?: { pen: PlaceRect, sty: PlaceRect } | null,
  farmstead?: {
    orchard?: PlaceRect | null, keptClear?: Array<PlaceRect & { name: string, by: string }> | null,
    garden?: Parameters<typeof gardenSides>[0] | null, yard?: YardSpots | null,
  } | null,
  silage?: Pt | Spot | null,
  fieldLandmarks: Array<{ kind: string, field: string, at?: Pt, rx?: number, rz?: number, trees?: Pt[] | null, willows?: Pt[] | null, yaw?: number, gap?: number }>,
  reserved: PlacementReserved,
  trackPoints: Pt[],
};

type Roads = ReturnType<typeof roadNetwork>;
type Road = NonNullable<ReturnType<Roads['road']>>;
/** What has grown in the pit (pitGrowth.js), as its sizes are read: each kind has one of them (a missing one reads as NaN, as it did). */
type Grown = Spot & { s?: number, h?: number, size?: number };

/** A list the JavaScript read without asking whether it was there, so its absence throws as it did. */
function need<T>(v: T | undefined, what: string): T {
  if (v === undefined) throw new TypeError(`no ${what}`);
  return v;
}

/** The lines of a boundary `kind` (rail, fence) as solid boxes between its gateways, as buildHomeRails and buildPitBoundary lay them (`layout.boundaries`, `layout.gateways`). */
function boundaryLines(layout: Pick<PlacementLayout, 'boundaries' | 'gateways'>, kind: string, half: number): Placed[] {
  const out: Placed[] = [];
  layout.boundaries.forEach((b, index) => {
    if (b.kind !== kind) return;
    const gaps = layout.gateways.filter((g) => g.boundary === index && g.half).map((g) => [g.at - (g.half ?? NaN), g.at + (g.half ?? NaN)]); // (`half` is there: filtered on it)
    let s0 = 0;
    for (let i = 0; i + 1 < b.points.length; i++) {
      const [x0, z0] = b.points[i];
      const [x1, z1] = b.points[i + 1];
      const len = Math.hypot(x1 - x0, z1 - z0);
      const ux = (x1 - x0) / len;
      const uz = (z1 - z0) / len;
      // The stretches of this side between its gaps.
      let from = 0;
      const cuts = gaps.map(([a, e]) => [a - s0, e - s0]).filter(([a, e]) => e > 0 && a < len).sort((p, q) => p[0] - q[0]);
      for (const [a, e] of [...cuts, [len, len]]) {
        const to = Math.min(len, Math.max(0, a));
        if (to - from > 0.1) {
          const m = (from + to) / 2;
          out.push(box(kind, `${kind} ${b.between?.join('|') ?? index}`, x0 + ux * m, z0 + uz * m, (to - from) / 2, half, Math.atan2(-uz, ux), true));
        }
        from = Math.max(from, e);
      }
      s0 += len;
    }
  });
  return out;
}

/**
 * The farm's buildings, each as its footprint (kind 'building', solid): the barn's walls (its inside is open for what stands in it), the Dutch barn, the
 * field shed, the shepherd's hut, the neighbour's house and its wing and lean-to, her barn, parlour, tank room and slurry store, and the village's
 * buildings. `farmPlacements` lists them and the building rule keeps everything else solid out of them (#1217).
 */
export function buildingThings(layout: PlacementLayout): Placed[] {
  const out: Placed[] = [];
  for (const w of wallBoxes(layout)) out.push(box('building', `the barn's ${w.id ?? 'wall'}`, w.x, w.z, w.hx, w.hz, 0, true, { owner: 'farmstead' }));
  const ob = createOutbuildings(layout);
  if (ob.barn) out.push(rect('building', 'the Dutch barn', ob.barn.outer, true, { owner: 'farmstead' }));
  if (ob.shed) out.push(rect('building', 'the field shed', ob.shed.outer, true));
  const hut = hutShape(layout);
  if (hut) out.push(rect('building', "the shepherd's hut", hut.box(), true, { owner: 'hill' }));
  const nf = neighbourFarmShape(layout);
  if (nf) {
    const parts: Array<[string, { outer?: Parameters<typeof rect>[2] } | null | undefined]> = [['house', nf.house], ['wing', nf.house?.wing], ['lean-to', nf.house?.leanTo], ['barn', nf.barn], ['parlour', nf.parlour], ['tank room', nf.tankRoom]];
    for (const [name, d] of parts) {
      if (d?.outer) out.push(rect('building', `the neighbour's ${name}`, d.outer, true, { owner: nf.yard }));
    }
    if (nf.slurry) out.push(disc('building', "the neighbour's slurry store", nf.slurry.x, nf.slurry.z, nf.slurry.r, true, { owner: nf.yard }));
  }
  // The lane's two cottages (lanePlaces.ts, #1228), each by its collider.
  if (layout.laneFittings) for (const k of laneCottageThings(layout.laneFittings.cottages).filter((t) => t.kind === 'building')) out.push(fromKit(k));
  const village = villageShape(layout);
  if (village) {
    village.footprints.forEach((f: PlaceRect, i: number) => out.push(rect('building', `a village building at plan ${toPlan((f.minX + f.maxX) / 2, (f.minZ + f.maxZ) / 2)}`, f, true, { index: i })));
  }
  return out;
}

/**
 * Everything the farm places, from `layout` (the new farm's, `LAYOUT`): [{ kind, name, x, z, corners, solid, owner?, water?, gate?, reserved? }], game metres.
 * `owner` is the field (a key of `fields.polygons`) or the rectangle it belongs inside; `water` true for what stands in water on purpose (a bridge,
 * a pond); `gate` for a gate, which fills its gateway; `reserved` for the thing a reserved spot is kept for. `reach` is the hedge model's
 * leaf reach (hedgeSolid.js `leafReach`: `{ block }`), which only the game's models know; without it a block's leaves are taken to reach its
 * solid half-thickness. `fields` and `roads` may be passed in when the caller has them.
 */
export function farmPlacements(
  layout: PlacementLayout,
  { fields = createFields(layout), roads = roadNetwork(layout), reach = null }: { fields?: Fields, roads?: Roads, reach?: { block?: number } | null } = {},
): Placed[] {
  const out: Placed[] = [];
  const add = (...things: Placed[]): number => out.push(...things);
  const T = layout.hedgeThickness;
  const flat = () => 0; // the rules are on the plan: no height is asked of what is laid
  const blockReach = reach?.block ?? HEDGE_SOLID_HALF / 1.5;

  // The farm's hedges (props.ts `buildHedges`): every block's leaves and every solid box, from the builder's own stream (no bushes, #1124).
  {
    const random = streamFor('buildHedges');
    const { waterAt } = placementContext(layout, { fields, roads }); // the hedges stop at the water's edge (#1216)
    for (const h of fields.hedges) {
      const between = h.between; // (a list of the two fields' names, or not there)
      const name = `hedge ${Array.isArray(between) ? between.join('|') : ''}`.trim();
      const lay = layHedge(h, { T, H: typeof h.height === 'number' ? h.height : layout.hedgeHeight, heightAt: flat, random, blockReach, waterAt, ends: endGaps(h, fields.hedges) });
      for (const b of lay.blocks) add(disc('hedgeLeaves', name, b.x, b.z, blockReach * b.width, false));
      for (const k of lay.colliders) add(box('hedge', name, k.x, k.z, k.hx, k.hz, k.turn, true));
    }
  }
  // Back Lane's and the A-road's hedges (backLaneProps.ts `layHedges`), each from its builder's stream, whose first draws they are.
  const laneHedges: Array<[string, string, (r: Road) => Parameters<typeof laneHedgeRuns>[1]]> = [['backLane', 'buildBackLaneProps', (r) => laneGaps(r)], ['aRoad', 'buildARoadProps', (r) => aRoadGaps(roads, r, layout)]];
  for (const [id, stream, gapsOf] of laneHedges) {
    const road = roads.road(id);
    if (!road) continue;
    const random = streamFor(stream);
    const name = id === 'backLane' ? "Back Lane's hedge" : "the A-road's hedge";
    for (const run of laneHedgeRuns(road, gapsOf(road))) {
      const lay = layLaneHedge(road, run, { T, H: 2, heightAt: flat, random, blockReach });
      for (const b of lay.blocks) add(disc('hedgeLeaves', name, b.x, b.z, blockReach * b.width, false));
      for (const k of lay.colliders) add(box('hedge', name, k.x, k.z, k.hx, k.hz, k.turn, true));
    }
    // Its hedgerow trees (lanePlaces.ts `laneTreeSpots`, #1228), dealt from the same stream after the hedges: on Back Lane, after the numbers its gates',
    // signs' and ford's textures take as well.
    if (id === 'backLane') skipDraws(random, BACK_LANE_DRAWS_BEFORE_TREES);
    add(...laneTreeThings(laneTreeSpots(road, random, gapsOf(road)), id === 'backLane' ? "Back Lane's hedgerow tree" : "the A-road's hedgerow tree").map(fromKit));
  }
  // Back Lane's gateposts, signs, fingerpost and drains, and the A-road's bus stop flag (lanePlaces.ts, #1228).
  const backLaneRoad = roads.road('backLane');
  if (backLaneRoad) add(...backLaneThings(backLaneRoad, placementContext(layout, { fields, roads }).heights.heightAt).map(fromKit));
  const aRoad = roads.road('aRoad');
  const layBy = aRoad && layout.aRoadFittings ? layByOf(aRoad, layout.aRoadFittings.layBy) : null;
  if (layBy) add(fromKit(busStopThing(layBy.flag)));
  // The Moor's stile, trig pillar, cairn, grids with their wings, bridle gates, rails and signs, and its rocks (moorPlaces.ts, #1228).
  add(...moorThings(layout.moor, backLaneRoad, placementContext(layout, { fields, roads }).heights.moor).map(fromKit));
  // The lane's cottages' garden hedges and front wall (lanePlaces.ts, #1228); the cottages themselves are `buildingThings`.
  if (layout.laneFittings) add(...laneCottageThings(layout.laneFittings.cottages).filter((t) => t.kind !== 'building').map(fromKit));
  // Her hedges across the lane (neighbourLand.js `hedgeStretches`, which neighbourLandProps.ts makes solid) and her north field gate.
  const land = neighbourLandShape(layout);
  if (land) {
    for (const s of land.stretches) add(box('hedge', "the neighbour's hedge", s.x, s.z, s.hx, s.hz, 0, true));
    if (land.gate) add(box('gate', "the neighbour's field gate", land.gate.x, land.gate.z, 0.1, land.gate.width / 2, 0, true, { gate: true }));
    add(...landThings(layout).map(fromKit)); // the field gates in her other gaps, her troughs and her ring feeders (landDressing.ts, #1490)
  }
  // The rails along Home Ground and the pit's post and wire (farmsteadProps.ts `buildHomeRails`, quarryProps.ts `buildPitBoundary`).
  add(...boundaryLines(layout, 'rail', 0.07), ...boundaryLines(layout, 'fence', 0.07));
  // The Moor's ridge wall (moor.js `wallPieces`, which moorProps.ts makes solid) and the sheep field's paddock wall (hillProps.ts `buildWall`).
  for (const p of wallPieces(layout.moor.wall)) add(box('wall', 'the ridge wall', p.x, p.z, p.len / 2 + 0.05, layout.moor.wall.thickness / 2, p.yaw, true));
  const pw = layout.hill?.paddocks?.east?.wall;
  if (pw) {
    for (const [a, b] of [[pw.from, pw.gap.at - pw.gap.half], [pw.gap.at + pw.gap.half, pw.to]]) add(box('wall', 'the paddock wall', (a + b) / 2, pw.z, (b - a) / 2, 0.25, 0, true));
  }

  // The gates (props.ts): each fills its own gateway, solid while it is shut.
  if (layout.gate) add(box('gate', `the ${layout.gate.side ?? ''} field gate`.replace('  ', ' '), layout.gate.x, layout.gate.z, layout.gate.width / 2 + 0.2, 0.2, 0, !layout.gate.open, { gate: true }));
  // The field gates tied open where stock graze (props.ts `buildFieldGates`, #1448): a leaf across each gap, swung back, so not solid.
  // Each leaf swung open stands solid beside its gap, so it keeps off the routes like anything else; only its own opening is its to stand in.
  for (const g of tiedOpenSpots(fields.gateways, STOCK_FIELDS, leafRoutes(layout.reserved))) {
    add(box('gate', 'a field gate, tied open', g.x, g.z, g.width / 2, 0.2, g.yaw, false, { gate: true }));
    add(box('gate', 'a field gate\'s leaf, swung open', g.leaf.x, g.leaf.z, g.leaf.half, 0.08, g.leaf.turn, true, { hangsIn: g.id }));
  }
  for (const g of layout.quarry?.gates ?? []) {
    add(box('gate', `the pit's ${g.open ? 'farm' : 'lane'} gate`, g.x, g.z, g.width / 2, 0.2, Math.atan2(-g.inward[0], -g.inward[1]), !g.open, { gate: true })); // across the fence, square to the way in
  }
  // The pit's lane entrance (props.ts `buildPitLaneGate`, quarryProps.ts `buildPitEntrance`, #1002): from the same plan the builder draws.
  const pitLane = laneGateOf(layout.quarry?.gates);
  if (pitLane && roads.road('lane')) {
    const plan = entrancePlan(pitLane, laneReach(pitLane, (x: number, z: number) => roads.onRoad('lane', x, z)));
    const signPosts: unknown = Reflect.get(plan.sign, 'posts'); // (set on the sign after it is made, so not in its inferred shape)
    if (!Array.isArray(signPosts)) throw new TypeError('the works sign has no posts');
    const yaw = plan.frame.yaw;
    for (const p of plan.posts) add(box('gate', 'a post of the pit\'s lane gate', p.x, p.z, ENTRANCE.postW / 2, ENTRANCE.postW / 2, yaw, true, { gate: true }));
    for (const b of plan.blocks) add(box('prop', 'a concrete block at the pit\'s lane gate', b.x, b.z, ENTRANCE.block.l / 2, ENTRANCE.block.w / 2, yaw + b.turn, true));
    for (const p of plan.barrier.posts) add(box('prop', 'a post of the height barrier at the pit\'s lane gate', p.x, p.z, ENTRANCE.barrier.post / 2 + 0.01, ENTRANCE.barrier.post / 2 + 0.01, yaw, true));
    for (const p of signPosts) add(box('prop', 'a post of the works sign at the pit\'s lane gate', p.x, p.z, 0.04, 0.04, yaw, true));
    for (const b of plan.buddleia) add(disc('plant', 'a buddleia at the pit\'s lane gate', b.x, b.z, b.h * 0.4, false));
    for (const lay of entranceHedges(plan, { T, H: layout.hedgeHeight, heightAt: flat, blockReach })) {
      for (const b of lay.blocks) add(disc('hedgeLeaves', 'the hedge at the pit\'s lane gate', b.x, b.z, blockReach * b.width, false));
      for (const k of lay.colliders) add(box('hedge', 'the hedge at the pit\'s lane gate', k.x, k.z, k.hx, k.hz, k.turn, true));
    }
  }
  if (layout.road?.bypass) add(box('gate', 'the bypass gate', layout.road.bypass.x, layout.road.bypass.z, 0.2, layout.road.bypass.width / 2 + 0.3, 0, true, { gate: true }));
  const post = layout.road ? bypassPostFace(layout.road, flat) : null;
  // The boards from its far post into the hedge's end (#1476). The leaf block over them is left off: a disc of its reach overstates it along the
  // line, into the gateway, where its tips stop 0.09 m into the post (tests/bypassGate.test.js holds them there).
  if (post) for (const p of postBoards(post.face, post.into)) add(box('prop', 'a board at the bypass gate\'s far post', p.x, p.z, BOARD_THICK / 2, p.run / 2, 0, false));
  add(box('gate', 'the moor gate', layout.moor.gate.x, layout.moor.gate.z, 0.2, layout.moor.gate.width / 2 + 0.3, layout.moor.gate.yaw, true, { gate: true }));
  const backLane = roads.road('backLane');
  if (backLane) {
    for (const g of laneGates(backLane)) {
      const mid = sidePoint(backLane, g.s, g.side, hedgeOffset(backLane, g.s, g.side));
      add(box('gate', `Back Lane's ${g.id} gate`, mid.x, mid.z, 2, 0.12, Math.atan2(-mid.tz, mid.tx), true, { gate: true }));
    }
    // The footpath's stile, solid (#1017): its gap's own, as a gate is its gateway's. None where the footpath leaves on the common (#1241).
    const stile = laneStile(backLane);
    if (stile) add(box('gate', "Back Lane's stile", stile.x, stile.z, stile.box.hx, stile.box.hz, stile.yaw, true, { gate: true }));
  }
  // The lane's fittings (aRoadProps.ts, laneFittingsProps.ts): the gateways' posts and leaves (gates that start shut, #1492), the grit bins, the postbox, the bin stand, the fingerposts and signs.
  const F = layout.laneFittings;
  if (F) {
    for (const g of F.gateways) add(box('gate', `the lane's gateway at plan z ${toPlan(g.x, g.z)[1]}`, g.x, g.z, 0.12, g.width / 2 + 0.12, 0, true, { gate: true })); // its shut leaf and its two posts
    const lane = roads.road('lane');
    if (lane) for (const b of bendBins(lane, F.gritBins.map((p) => [p.x, p.z]))) add(box('prop', 'a grit bin by the lane', b.x, b.z, 0.5, 0.32, b.yaw, true));
    add(disc('prop', 'the postbox', F.postbox.x, F.postbox.z, 0.15, true), box('prop', 'the bin stand', F.binStand.x, F.binStand.z, 0.4, 0.9, 0, true));
    if (F.southFingerpost) add(disc('prop', 'the south fingerpost', F.southFingerpost.x, F.southFingerpost.z, 0.12, true));
  }
  for (const f of junctionFittings(junctionSites(roads, layout.junctions))) {
    const name = `the ${f.site} junction's ${f.kind}`;
    add(f.kind === 'gritBin' ? box('prop', name, f.x, f.z, 0.5, 0.32, f.yaw, true) : disc('prop', name, f.x, f.z, f.kind === 'gritHeap' ? 0.55 : 0.1, f.kind !== 'gritHeap')); // a bin by its turned collider (#1228)
  }
  for (const d of directionSignsOf(roads, layout)) for (const p of d.posts) add(disc('prop', `the ${d.site} junction's ${d.kind} sign's post`, p.x, p.z, 0.1, true)); // (#1532)

  // Buildings (`buildingThings`: the barn's walls, the Dutch barn, the field shed, the shepherd's hut, the neighbour's and the village's), then the muck
  // heap, the neighbour's yard walls and furniture, and the village's walls and garden hedges.
  add(...buildingThings(layout));
  const ob = createOutbuildings(layout);
  if (ob.heap) add(rect('prop', 'the muck heap', ob.heap, true, { owner: 'farmstead' }));
  const nf = neighbourFarmShape(layout);
  if (nf) {
    const yard = nf.yard;
    for (const w of nf.walls) add(box('wall', "the neighbour's yard wall", w.x, w.z, w.hx, w.hz, 0, true));
    for (const p of yardFootprints(nf.furniture)) add(rect('prop', `the neighbour's ${p.kind}`, p.outer, true, { owner: yard }));
  }
  const v = villageShape(layout);
  if (v) {
    for (const w of v.walls ?? []) add(box('wall', 'a village wall', w.x, w.z, w.hx, w.hz, 0, true));
    // The houses' garden hedges (`homeHedges`, which streetGardenProps.ts and villageHouses.ts draw and make solid), on the street and the lane (#1084, #1528).
    for (const b of [...v.buildings.filter((h: { kind: string }) => h.kind === 'cottage'), ...v.laneBuildings.filter((h: { kind: string }) => h.kind !== 'barn')]) {
      for (const p of homeHedges(v, b)) {
        const c = houseToWorld(b, p.x, p.z);
        add(thing('hedge', `${b.id}'s garden hedge`, c.x, c.z, hedgeCorners(b, p), true, { house: b.id, part: p.part }));
      }
    }
    // Its street furniture, its buildings' things outside their walls, the car park's hedge and bays, and the small farm (villagePlaces.ts, #1228).
    add(...villageThings(v).map(fromKit));
  }
  if (layout.farmBridge) {
    const b = layout.farmBridge;
    add(box('bridge', 'the farm bridge', b.x, b.z, b.width / 2, b.length / 2, b.yaw ?? 0, false, { water: true }));
  }

  // The farmstead's and Home Ground's things (layout.js `FARMSTEAD_PLAN`), each where its builder stands it.
  const at = (o: Pt | Spot): Spot => (Array.isArray(o) ? { x: o[0], z: o[1] } : o);
  if (layout.harrows) add(box('prop', 'the chain harrows', layout.harrows.x, layout.harrows.z, 1.6, 1.4, layout.harrows.yaw ?? 0, true));
  for (const k of ['trailer', 'tipTrailer', 'sprayer'] as const) {
    const v = layout[k];
    if (v) add(box('vehicle', `the ${k}`, v.x, v.z, 1.1, 2, v.yaw ?? 0, true));
  }
  for (const [k, car] of Object.entries(layout.cars ?? {})) add(box('vehicle', `the ${k}`, car.x, car.z, 0.95, 2.3, car.yaw ?? 0, true));
  for (const k of ['dieselBowser', 'fuelTank', 'generator'] as const) {
    const v = layout[k];
    if (v) add(disc('prop', `the ${k}`, v.x, v.z, 1, true, { owner: 'farmstead' }));
  }
  if (layout.bonfire) add(disc('prop', 'the bonfire', layout.bonfire.x, layout.bonfire.z, 1.2, false, { owner: 'home' }));
  if (layout.jumpRamp) add(box('prop', 'the jump ramp', layout.jumpRamp.x, layout.jumpRamp.z, layout.jumpRamp.width / 2, layout.jumpRamp.length / 2, layout.jumpRamp.yaw, true, { owner: 'home' }));
  for (const [x, z] of layout.strawBaleSpots ?? []) add(disc('prop', 'a straw bale', x, z, 0.75, true));
  for (const [x, z] of layout.brushwood ?? []) add(disc('prop', 'a brushwood bundle', x, z, 0.6, false));
  for (const s of layout.jerryCanSpots ?? []) add(disc('prop', `a jerry can ${s.where ?? ''}`.trim(), s.x, s.z, 0.25, false));
  const A = layout.farmAnimals;
  if (A && layout.farmstead?.orchard) {
    for (const [k, r] of [['hen pen', A.pen], ['sty', A.sty]] as const) add(rect('prop', `the ${k}`, r, true, { owner: layout.farmstead.orchard }));
  }
  if (layout.silage) add(disc('prop', 'the silage stack', at(layout.silage).x + 2, at(layout.silage).z + 2, 2.5, true, { owner: 'ley' }));
  // The farmstead's kit (yardPlaces.ts, #1227): the garden's wall, the yard's gates, the barn wall's gear, the heaps and the weeds, the stackyard and the
  // floodlight pole, from the same places its five builders stand them on.
  for (const list of Object.values(farmsteadKitThings(layout))) add(...list.map(fromKit));
  // The wood's fallen logs and branches (woods.ts `createWoods`, which woodsProps.ts `buildLogs` makes solid).
  const woods = createWoods(layout);
  for (const l of [...(woods?.logs ?? []), ...(woods?.deadwood ?? [])]) add(box('prop', 'a log in the wood', l.x, l.z, l.len / 2, l.r, l.yaw, true, { owner: 'wood' }));
  // Its trees (#848): the first deal's oaks and the mix's trees, from the wood's stream and the mix's as woodsProps.ts `buildTrees` deals them, each trunk
  // solid; the hazel and holly at the bush spots at their largest, as their size is drawn in the drawing code.
  const w = layout.woods;
  if (woods && w?.mix && w.trees !== undefined && w.bushes !== undefined) {
    const { trees, bushes, mix } = woodsPlants(woods, { woods: { trees: w.trees, bushes: w.bushes, mix: w.mix } }, streamFor('buildWoods'), streamFor('woodTrees'));
    for (const [x, z, s] of trees) add(disc('tree', 'an oak in the wood', x, z, TRUNK_RADIUS.oak * s, true, { owner: 'wood' }));
    for (const t of mix?.trees ?? []) add(disc('tree', `the wood's ${t.kind}`, t.x, t.z, TRUNK_RADIUS[t.kind] * t.s, true, { owner: 'wood' }));
    bushes.forEach(([x, z], i) => {
      const kind = mix?.bushKinds[i];
      if (kind) add(disc('tree', `the wood's ${kind}`, x, z, TRUNK_RADIUS[kind] * 1.1, true, { owner: 'wood' }));
    });
  }
  // The Fern Trail's roots, log, posts and marker, the woodpile's scenery and the veteran oak (woodPlaces.ts, #1229).
  const block = layout.logYard?.scenery?.block;
  const yardField = block ? Object.keys(fields.polygons).find((id) => id !== 'wood' && pointInPolygon(fields.polygons[id] ?? [], block.x, block.z, 0)) ?? null : null;
  if (woods) for (const k of woodThings(woods, layout.logYard?.scenery, layout.woods?.oak, yardField)) add(fromKit(k));

  // Each field's landmark (layout.js `FIELD_LANDMARKS_PLAN`), solid where it is built; the pond is water on purpose.
  for (const l of layout.fieldLandmarks) {
    const built = BUILT_KINDS.includes(l.kind);
    const owner = l.field === 'moor' ? null : l.field;
    const place = (): Pt => {
      if (!l.at) throw new TypeError(`the ${l.kind} has no place`); // reading its middle threw
      return l.at;
    };
    if (l.kind === 'farPond') add(thing('landmark', 'the far pond', place()[0], place()[1], circleCorners(place()[0], place()[1], Math.min(l.rx ?? NaN, l.rz ?? NaN)), false, { owner, water: true }));
    else if (l.trees) l.trees.forEach(([x, z]) => add(disc('tree', `a tree of the ${l.kind}`, x, z, 0.5, built, { owner })));
    else add(disc('landmark', `the ${l.kind}`, place()[0], place()[1], 0.6, built, { owner, reserved: l.kind === 'powerLine' ? 'pole' : undefined }));
  }
  // What the landmarks stand (landmarkProps.ts `buildFieldLandmarks`, #1229): the old gateposts' posts, the roller and each tree's trunk.
  for (const k of landmarkFittings(layout.fieldLandmarks)) add(fromKit(k));
  // The cairn beside the flask rock (hillProps.ts `buildViewpoint`, #899), solid.
  const viewpoint = layout.hill?.viewpoint;
  if (viewpoint) {
    const c = cairnAt(viewpoint);
    add(disc('landmark', 'the flask rock\'s cairn', c.x, c.z, CAIRN.r, true, { owner: 'hill' }));
  }
  // The troughs and the line's poles held for later items (layout.js `RESERVED_PLAN`).
  const R = layout.reserved;
  for (const t of R.troughs) add(box('trough', `the trough held in ${t.field}`, t.at[0], t.at[1], 1.2, 0.4, 0, false, { owner: t.field, reserved: 'trough' }));
  for (const p of R.powerLine.poles) add(disc('pole', 'a pole of the 11 kV line', p[0], p[1], 0.15, false, { reserved: 'pole' }));
  // The trees: the farm's hedgerow oaks (props.ts `buildTrees`, #1217), solid trunks, and the clumps on the far hedgerows (`buildDistantTrees`), which have none.
  for (const t of hedgeOakSpots(layout, fields, streamFor('buildTrees'), placementContext(layout, { fields, roads }))) add(disc('tree', 'a hedgerow oak', t.x, t.z, OAK_TRUNK * t.s, true));
  for (const t of landTreeSpots(layout, streamFor('neighbourTrees'), placementContext(layout, { fields, roads }))) {
    const sort = HEDGE_TREES[t.sort];
    add(disc('tree', "a tree in the neighbour's hedge", t.x, t.z, sort.trunk * sort.wide * t.s, true)); // (hedgeTrees.ts, #1490)
  }
  for (const t of laneFieldTreeSpots(layout, fields, roads, streamFor('laneFieldTrees'), placementContext(layout, { fields, roads }))) {
    const sort = HEDGE_TREES[t.sort];
    add(disc('tree', 'a tree on a hedge line beside the lane', t.x, t.z, sort.trunk * sort.wide * t.s, true)); // stood with the neighbour's (#1515)
  }
  for (const t of distantTreeSpots(layout, fields, roads, streamFor('buildDistantTrees'))) add(disc('tree', 'a distant tree clump', t.x, t.z, 0.4 * t.s, false));
  for (const [x, z, s] of layout.hill?.hedgeOaks ?? []) add(disc('tree', 'a hedgerow oak on the hill', x, z, 0.32 * s, true));
  // The hill's wood and gorse, the flask rock's seat, the hut's steps, and the oaks and thorns of the meadows (hillPlaces.ts, #1229), from the hill's stream.
  for (const k of electricLineThings(createElectricFence(layout))) add(fromKit(k)); // on the pasture (electricFenceBuild.ts), none of it solid
  if (fields.hill && layout.hill?.wood) for (const k of hillThings({ hill: { ...layout.hill, wood: layout.hill.wood } }, fields.hill, hutShape(layout), streamFor('buildHill'))) add(fromKit(k));
  // The climbs' markers (startLine.ts, #1229): the hill climb's cones and the pit climb's flags, which nothing rides into, so none is solid.
  const climbs = [['cone', 'a cone of the hill climb', layout.hill?.climb], ['flag', 'a flag of the pit climb', fields.quarry?.climb]] as const;
  for (const [kind, name, course] of climbs) {
    for (const g of course ? climbGates(course) : []) for (const side of [-1, 1]) add(disc('prop', name, climbMarker(g, side).x, climbMarker(g, side).z, MARKER_REACH[kind], false));
  }
  // Brook Meadow and the brook past it (hillProps.ts `buildRiverside`, #999), on the ground as the game shapes it: the crossing's posts and the river
  // gates stand in the water on purpose, and so do the reeds and rushes of the shallows and the crossing's stones; the willows, the meadow's grazing and
  // the brook's stock fence don't. The meadow's things belong to Brook Meadow.
  const brook = layout.hill?.riverside?.gates ? placementContext(layout, { fields, roads }).heights.brook : null;
  const river = brook ? createRiver(layout, brook) : null;
  if (river && brook) { // (there is a river only where there is a brook)
    for (const p of river.posts()) add(box('post', 'a post at the river crossing', p.x, p.z, 0.08, 0.08, 0, true, { water: true })); // its square collider (#1229)
    for (const h of river.hurdles(fields.gateways)) add(box('gate', 'a river gate', h.x, h.z, 0.2, h.half, 0, true, { water: true, gate: true }));
    for (const w of river.willows()) add(disc('tree', 'a willow by the river', w.x, w.z, 0.48, true));
    const crack = layout.hill?.riverside?.crackWillow; // beside the farm bridge's place, bigger than the rest (#1229)
    if (crack) add(disc('tree', 'the crack willow by the river', crack[0] ?? NaN, crack[1] ?? NaN, WILLOW_TRUNK * CRACK_WILLOW_SCALE, true));
    for (const r of river.reeds(streamFor('riverReeds'))) add(disc('plant', 'a reed by the river', r.x, r.z, 0.2, false, { water: brook.waterAt(r.x, r.z) > 0.05 }));
    const P = riversidePlaces(layout, brook, { roads });
    if (!P) throw new TypeError('Brook Meadow has no places'); // as reading the places of none always did
    const plants = [['rushes', 'a rush', 0.12], ['sedge', 'a sedge', 0.15], ['bankRushes', 'a rush by the brook past the village', 0.12], ['bankSedge', 'a sedge by the brook past the village', 0.15], ['brookReeds', 'a reed by the brook', 0.2], ['stones', 'a stone at the crossing', 0.1], ['fordStones', 'a stone at the brook\'s ford', 0.1], ['barStones', 'a cobble on a gravel bar', 0.1], ['barTufts', 'a tuft on a gravel bar', 0.18]] as const;
    for (const [key, name, r] of plants) for (const p of P[key]) add(disc(key === 'stones' || key === 'fordStones' || key === 'barStones' ? 'prop' : 'plant', name, p.x, p.z, r * p.s, false, { water: p.water }));
    for (const [key, name] of [['ruts', 'a rut through the crossing'], ['fordRuts', 'a rut through the brook\'s ford']] as const) { // worn into the ground, in the water on purpose
      for (const r of P[key]) add(box('mark', name, r.x, (r.from + r.to) / 2, r.width / 2, (r.to - r.from) / 2, 0, false, { water: true }));
    }
    const meadow = [['tussocks', 'a tussock in Brook Meadow', 0.18], ['thistles', 'a thistle in Brook Meadow', 0.2], ['docks', 'a dock in Brook Meadow', 0.3], ['dung', 'a cowpat in Brook Meadow', 0.22]] as const;
    for (const [key, name, r] of meadow) {
      for (const p of P[key]) add(disc('plant', name, p.x, p.z, r * p.s, false, { owner: 'brook' }));
    }
    for (const [[ax, az], [bx, bz]] of fenceStretches(P.fence)) {
      const len = Math.hypot(bx - ax, bz - az);
      add(box('fence', "the brook's stock fence", (ax + bx) / 2, (az + bz) / 2, len / 2, 0.07, Math.atan2(-(bz - az) / len, (bx - ax) / len), true));
    }
    // The headwall where the brook goes under the A-road (brookPipe.ts, #1534), across its channel on purpose.
    const head = pipeEnd(brook, placementContext(layout, { fields, roads }).heights.naturalAt);
    add(box('wall', "the brook's headwall at the A-road", (head.x + head.back) / 2, head.z, (head.back - head.x) / 2, HEADWALL.half, 0, true, { water: true }));
  }
  // What has grown over the Old Pit's floor (quarryProps.ts `buildPitGrowth`, pitGrowth.js, #1003): the heaps' grass, birch seedlings and buddleia,
  // the reeds, rushes and sedge round the pond (at its edge, not in it), the weeds at the plant's footings and pad, and the lumps off the pad's edge.
  // Nothing in it is solid. What grows round the relics buildSite deals in its drawing code joins the list with them (#1229).
  const pitQuarry = layout.quarry?.outline ? placementContext(layout, { fields, roads }).heights.quarry : null;
  if (pitQuarry) {
    const G: Record<string, Grown[] | undefined> = pitGrowth(pitQuarry);
    const owner = fields.polygons?.pit ? { owner: 'pit' } : {};
    const grown: Array<[string, string, (p: Grown) => number]> = [
      ['tufts', 'grass on a heap in the pit', (p) => 0.2 * Number(p.s)], ['seedlings', 'a birch seedling on a heap in the pit', (p) => 0.25 * Number(p.h)],
      ['buddleia', 'a buddleia on a heap in the pit', (p) => 0.4 * Number(p.h)], ['reeds', "a reed at the pit's pond", (p) => 0.2 * Number(p.s)],
      ['rushes', "a rush at the pit's pond", (p) => 0.12 * Number(p.s)], ['sedge', "a sedge at the pit's pond", (p) => 0.15 * Number(p.s)],
      ['footings', "a weed at a footing of the pit's plant", (p) => 0.2 * Number(p.s)], ['padWeeds', "a weed on the pit plant's pad", (p) => 0.15 * Number(p.s)],
      ['padLumps', "a lump off the pit plant's pad", (p) => Number(p.size) / 2],
    ];
    for (const [key, name, r] of grown) for (const p of need(G[key], key)) add(disc(key === 'padLumps' ? 'prop' : 'plant', name, p.x, p.z, r(p), false, owner));
    // The field gone to scrub (#1004, quarry.js `quarryPlants`, pitScrub.js): the bushes (none solid), the oaks in the rough and the big boulders on
    // the floor (solid), the stones and flints, the rough grass and thistles, the roots at the lip and the scree at the foot, and the tree line, whose
    // ash and oak standards are solid and whose hawthorns are not.
    const P = quarryPlants(pitQuarry);
    const reach: Record<string, number> = { hawthorn: 1.5, gorse: 0.75, bramble: 0.7, birch: 0.4 };
    // What buildSite stands (pitPlaces.ts, #1229): the fence round the lip, the container, the plant and its cabin, the excavator, the drums and tyres
    // by the pond and the dead trees, dealt from the pit's stream with what its materials draw skipped; and round them what has grown (pitGrowth.ts,
    // pitScrub.ts), none of it solid.
    for (const k of pitRelicThings(pitQuarry, placementContext(layout, { fields, roads }).heights, fields.polygons?.pit ? 'pit' : null)) add(fromKit(k));
    // Named for the Old Pit, so they are told apart from #1003's growth on its floor.
    for (const [x, z, s, kind] of P.bushes) add(disc('plant', `a ${kind} in the Old Pit's field`, x, z, reach[String(kind)] * s, false, owner)); // (a missing kind reads as no reach, NaN, as it did)
    for (const [x, z, s] of P.trees) add(disc('tree', "an oak in the Old Pit's field", x, z, 0.32 * s, true, owner));
    for (const [x, z, size] of P.big) add(disc('prop', "a big boulder on the Old Pit's floor", x, z, size * 0.96, true, owner)); // its collider's corners, however it is turned
    for (const [x, z, size] of [...P.boulders, ...P.stones]) add(disc('prop', "a stone in the Old Pit's walls or field", x, z, size * 0.6, false, owner));
    const C = pitCover(pitQuarry);
    for (const p of C.tussocks) add(disc('plant', "rough grass in the Old Pit's field", p.x, p.z, 0.2 * p.s, false, owner));
    for (const p of C.thistles) add(disc('plant', "a thistle in the Old Pit's field", p.x, p.z, 0.2 * p.s, false, owner));
    const L = pitLip(pitQuarry);
    for (const p of L.roots) add(disc('plant', "roots at the Old Pit's lip", p.x, p.z, 0.4 * p.s, false, owner));
    for (const p of L.scree) add(disc('prop', "scree at the foot of the Old Pit's walls", p.x, p.z, p.s, false, owner));
    for (const t of pitTreeLine(pitQuarry, layout.boundaries, fields.kinds)) {
      const standard = t.kind !== 'hawthorn';
      add(disc(standard ? 'tree' : 'plant', `a ${t.kind} in the Old Pit's tree line`, t.x, t.z, (standard ? (t.kind === 'ash' ? 0.38 : 0.35) : 1.6) * t.s, standard, owner));
    }
  }
  return out;
}

/**
 * What `farmPlacements` reads, by builder (props.ts `buildProps`), and the builders it doesn't: the test holds the three to the builders that run.
 * `read` builders are listed by what they place (with `partly` saying what of theirs is not yet: their small fittings are worked out inside their
 * drawing code), `flat` ones place nothing that stands, and `notYet` ones place things the list doesn't have yet, for the same reason.
 */
export const PLACEMENT_SOURCES: { read: string[], partly: Record<string, string>, flat: Record<string, string>, notYet: Record<string, string> } = {
  read: [
    'buildBarn', 'buildHedges', 'gates', 'buildPitLaneGate', 'buildHomeRails', 'buildBales', 'buildOutbuildings', 'buildNeighbourFarm', 'buildBackLaneProps', 'buildMoorProps',
    'buildNeighbourLand', 'buildARoadProps', 'buildLaneFittings', 'buildVillage', 'buildFarmBridge', 'buildTrees', 'buildDistantTrees', 'buildHill', 'buildWoods', 'buildQuarry',
    'buildFieldLandmarks', 'buildJumpRamp', 'buildGardenWall', 'buildYardGates', 'buildYardFurniture', 'buildStackyardKit', 'buildYardLights', 'buildBrookPipe',
    'buildYardLeaves', // the yard's gate leaves, listed with their posts under buildYardGates (yardPlaces.ts `farmsteadKitThings`)
  ],
  partly: {}, // the pit's, the hill's, the wood's and the landmarks' fittings were the last (#1229)
  flat: {
    buildCattleGrid: 'bars in the road, driven over',
    buildReflectorPosts: 'posts on the drive\'s verge with no collider',
    buildDriveVerge: 'the drive\'s verge: grass and its edge',
    buildPublicLane: 'the lane\'s tarmac',
    buildBackLane: 'Back Lane\'s tarmac',
    buildPaddock: 'today\'s farm only: nothing on the new one',
    buildWeatherVane: 'on the barn\'s ridge',
    buildUpperThornby: 'the far hamlet on the hill, beyond the map',
    buildBrookCulvert: 'under the road where the brook crosses it',
    buildHardcoreTracks: 'the stone tracks\' surface, loose stones a few centimetres across and the water in their potholes, with no collider',
    buildTarmacTracks: 'the surface of the drive, her track and the small farm\'s track (farmTrack), laid over the ground with no collider',
    buildPuddles: 'water in the ground',
    buildBogs: 'mud in the ground',
    buildGrass: 'ground cover',
    buildStubble: 'ground cover',
  },
  notYet: {},
};

// The rules ------------------------------------------------------------------

/** A way through a hedge or a boundary, kept clear: its middle, the way along the line, `half` m either side and `across` m through. */
export interface Opening { name: string; x: number; z: number; ux: number; uz: number; half: number; across: number; shut?: boolean }

/** What the rules need of the farm: see `placementContext`. */
export interface PlacementContext {
  layout: PlacementLayout;
  fields: Fields;
  roads: Roads;
  heights: ReturnType<typeof createTerrainHeight>;
  openings: Opening[];
  waterAt: (x: number, z: number) => number;
  routes: Array<{ name: string, pts: Pt[] }>;
  spots: Array<{ name: string, at: Pt, for: string }>;
  keptClear: Array<{ name: string, rect: PlaceRect, for: string | null }>;
  buildings: Array<Placed & { bounds: PlaceRect }>;
}

const cache = new WeakMap<object, PlacementContext>();

/**
 * What the rules need of the farm, worked out once a layout: the gateways' openings, the water, the roads and tracks, the fields' outlines and the
 * reserved places. `{ layout, fields, roads, heights }` may be passed in.
 */
export function placementContext(
  layout: PlacementLayout,
  { fields = createFields(layout), roads = roadNetwork(layout), heights = null }: { fields?: Fields, roads?: Roads, heights?: PlacementContext['heights'] | null } = {},
): PlacementContext {
  const kept = cache.get(layout);
  if (kept) return kept;
  const h = heights ?? createTerrainHeight(layout, new Track(layout.trackPoints));
  // The openings: every gateway of the farm's (`GATEWAYS_PLAN`, through `fields.gateways`), a rectangle `half` m either side of its middle along the line and
  // a hedge's solid half-thickness across, and Back Lane's gaps (its gates, the ford and any stile). A shut one has no way through, but its gate
  // still has to hang and swing in it, so it is kept for the hedge alone (`shut`; #1476, Long Piece's hedge over the field gate by the cattle grid).
  const openings: Opening[] = [];
  for (const g of fields.gateways) {
    if (!g.gap) continue; // a way across with no gap of its own (fieldPlan.js) has no opening to keep clear
    const e = g.via.edge;
    openings.push({ name: `the gateway ${g.a}|${g.b}${g.gap.id ? ` (${g.gap.id})` : ''}`, x: e.x1 + e.dx * g.via.at, z: e.z1 + e.dz * g.via.at, ux: e.dx, uz: e.dz, half: g.gap.half, across: HEDGE_SOLID_HALF, ...(g.gap.shut ? { shut: true } : {}) });
  }
  const backLane = roads.road('backLane');
  if (backLane) {
    const road = backLane;
    for (const g of laneGaps(road)) {
      if (g.kind === 'common' || g.kind === 'grown over') continue; // the common's whole side is open, and hedge has grown where its bridle gates stood (#1760): not gateways
      for (const side of g.side === undefined ? [1, -1] : [g.side]) {
        const p = sidePoint(road, g.s, side, hedgeOffset(road, g.s, side));
        openings.push({ name: `Back Lane's ${g.kind}${g.id ? ` (${g.id})` : ` at plan ${toPlan(p.x, p.z)}`}`, x: p.x, z: p.z, ux: p.tx, uz: p.tz, half: g.half, across: HEDGE_SOLID_HALF });
      }
    }
  }
  const waterAt: (x: number, z: number) => number = farmWaterAt(layout, h);
  const R: PlacementReserved = layout.reserved; // (its own view: the river's narrower ones are in the layout's type too)
  const routes: PlacementContext['routes'] = [...(R.footpath ?? []).map((pts) => ({ name: 'the footpath', pts })), ...(R.bridleway ?? []).map((pts) => ({ name: 'the bridleway', pts }))];
  const spots: PlacementContext['spots'] = [
    ...(R.crossings ?? []).map((c) => ({ name: `the ${c.route}'s crossing`, at: c.at, for: 'crossing' })),
    ...(R.troughs ?? []).map((t) => ({ name: `the trough's place in ${t.field}`, at: t.at, for: 'trough' })),
    ...(R.moorGate ? [{ name: 'the moor gate', at: R.moorGate.at, for: 'gate' }] : []),
    ...(R.powerLine?.poles ?? []).map((p) => ({ name: 'a pole of the 11 kV line', at: p, for: 'pole' })),
  ];
  const keptClear: PlacementContext['keptClear'] = (layout.farmstead?.keptClear ?? []).map((k) => ({ name: `the ${k.name} (${k.by})`, rect: k, for: k.name === '11 kV pole' ? 'pole' : null }));
  const buildings = buildingThings(layout).map((b) => ({ ...b, bounds: boundsOf(b.corners) })); // for the building rule
  const ctx = { layout, fields, roads, heights: h, openings, waterAt, routes, spots, keptClear, buildings };
  cache.set(layout, ctx);
  return ctx;
}


/** How far the convex shapes `a` and `b` overlap along the axis that parts them most (0 or less: they don't). */
export function overlapDepth(a: Pt[], b: Pt[]): number {
  let least = Infinity;
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const [x0, z0] = poly[i];
      const [x1, z1] = poly[(i + 1) % poly.length];
      const nx = z1 - z0;
      const nz = x0 - x1;
      const len = Math.hypot(nx, nz);
      if (len < 1e-9) continue;
      let amin = Infinity;
      let amax = -Infinity;
      let bmin = Infinity;
      let bmax = -Infinity;
      for (const [x, z] of a) {
        const p = (x * nx + z * nz) / len;
        amin = Math.min(amin, p);
        amax = Math.max(amax, p);
      }
      for (const [x, z] of b) {
        const p = (x * nx + z * nz) / len;
        bmin = Math.min(bmin, p);
        bmax = Math.max(bmax, p);
      }
      least = Math.min(least, Math.min(amax, bmax) - Math.max(amin, bmin));
      if (least <= 0) return least;
    }
  }
  return least;
}

/** Points over a shape a `step` apart, and at least `inset` m inside its edges: where a thing is, for the rules that ask of the ground. */
export function pointsIn(corners: Pt[], step = 0.5, inset = PLACE_TOLERANCE): Pt[] {
  const b = boundsOf(corners);
  const pts: Pt[] = [];
  const nx = Math.max(1, Math.ceil((b.maxX - b.minX) / step));
  const nz = Math.max(1, Math.ceil((b.maxZ - b.minZ) / step));
  for (let i = 0; i <= nx; i++) {
    for (let k = 0; k <= nz; k++) {
      const x = b.minX + ((b.maxX - b.minX) * i) / nx;
      const z = b.minZ + ((b.maxZ - b.minZ) * k) / nz;
      if (pointInPolygon(corners, x, z, inset)) pts.push([x, z]);
    }
  }
  if (!pts.length) pts.push([corners.reduce((s, p) => s + p[0], 0) / corners.length, corners.reduce((s, p) => s + p[1], 0) / corners.length]);
  return pts;
}

/** Rule: nothing solid and no hedge in a gateway's opening, and no hedge in a shut one's. A gate is its gateway's own. */
export function gatewayBreak(t: Placed, ctx: Pick<PlacementContext, 'openings'>): string | null {
  if (t.gate || !(t.solid || t.kind === 'hedgeLeaves')) return null;
  const tb = boundsOf(t.corners);
  for (const o of ctx.openings) {
    if (o.shut && t.kind !== 'hedge' && t.kind !== 'hedgeLeaves') continue;
    if (t.hangsIn && o.name.endsWith(`(${t.hangsIn})`)) continue;
    const reach = o.half + o.across;
    if (tb.maxX < o.x - reach || tb.minX > o.x + reach || tb.maxZ < o.z - reach || tb.minZ > o.z + reach) continue;
    const opening = boxCorners(o.x, o.z, o.half, o.across, Math.atan2(-o.uz, o.ux));
    if (overlapDepth(t.corners, opening) > PLACE_TOLERANCE) return `in ${o.name}'s opening`;
  }
  return null;
}

/** Rule: nothing placed in the brook, a ford or a pond (the water of the stream, the river, the wood's and the pit's ponds and the far pond). A bridge is meant to be. */
export function waterBreak(t: Placed, ctx: Pick<PlacementContext, 'waterAt'>): string | null {
  if (t.water) return null;
  for (const [x, z] of pointsIn(t.corners, 0.7)) if (ctx.waterAt(x, z) > 0.05) return `in the water at plan ${toPlan(x, z)}`;
  return null;
}

/** Rule: nothing solid across the drive, a lane or a track (any road of `layout.roads`: the tarmac, the stone tracks, the boundary track). */
export function trackBreak(t: Placed, ctx: Pick<PlacementContext, 'roads'>): string | null {
  if (!t.solid) return null;
  const tb = boundsOf(t.corners);
  const near = ctx.roads.roads.filter((r: { id: string, name?: string }) => {
    const b = ctx.roads.boundsOf(r.id, 0);
    if (t.gate && r.id === 'moorWay') return false; // the two gates the way out to the Moor goes through (#1648)
    return b && !(tb.maxX < b.minX || tb.minX > b.maxX || tb.maxZ < b.minZ || tb.minZ > b.maxZ);
  });
  if (!near.length) return null;
  for (const [x, z] of pointsIn(t.corners, 0.4)) {
    for (const r of near) if (ctx.roads.onRoad(r.id, x, z)) return `across ${r.name ?? r.id} at plan ${toPlan(x, z)}`;
  }
  return null;
}

/** Rule: what belongs to a field or a plot stands inside its outline (`owner`: a field's name, or a rectangle). */
export function plotBreak(t: Placed, ctx: Pick<PlacementContext, 'fields'>): string | null {
  if (!t.owner) return null;
  const poly = typeof t.owner === 'string' ? ctx.fields.polygons[t.owner] : rectCorners(t.owner);
  if (!poly) return `belongs to ${t.owner}, which isn't a field`;
  for (const [x, z] of t.corners) if (!pointInPolygon(poly, x, z, -PLACE_TOLERANCE)) return `out of ${typeof t.owner === 'string' ? t.owner : 'its plot'} at plan ${toPlan(x, z)}`;
  return null;
}

/** The nearest a point comes to a line of points. */
function toLine(pts: Pt[], x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const L2 = dx * dx + dz * dz || 1;
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    best = Math.min(best, Math.hypot(x - ax - k * dx, z - az - k * dz));
  }
  return best;
}

/**
 * Rule: nothing in a reserved place (`RESERVED_PLAN`, and the farmstead's kept-clear rectangles): no solid thing on a footpath's or bridleway's line (a
 * boundary meets it where it crosses), nothing on a crossing, a trough's place, the moor gate or a pole but what it is kept for, nothing in a kept-clear rectangle.
 */
export function reservedBreak(t: Placed, ctx: Pick<PlacementContext, 'routes' | 'spots' | 'keptClear'>): string | null {
  const boundary = BOUNDARY_KINDS.includes(t.kind);
  const tb = boundsOf(t.corners);
  if (t.solid && !boundary && !t.gate) {
    for (const r of ctx.routes) {
      for (const [x, z] of pointsIn(t.corners, 0.5, 0)) if (toLine(r.pts, x, z) < ROUTE_HALF - PLACE_TOLERANCE) return `on ${r.name} at plan ${toPlan(x, z)}`;
    }
  }
  if (!boundary) {
    for (const s of ctx.spots) {
      if (t.reserved === s.for || (s.for === 'gate' && t.gate)) continue;
      const [sx, sz] = s.at;
      if (tb.maxX < sx - SPOT_RADIUS || tb.minX > sx + SPOT_RADIUS || tb.maxZ < sz - SPOT_RADIUS || tb.minZ > sz + SPOT_RADIUS) continue;
      if (overlapDepth(t.corners, circleCorners(sx, sz, SPOT_RADIUS)) > PLACE_TOLERANCE) return `on ${s.name}`;
    }
  }
  for (const k of ctx.keptClear) {
    if (t.reserved && t.reserved === k.for) continue;
    if (overlapDepth(t.corners, rectCorners(k.rect)) > PLACE_TOLERANCE) return `in ${k.name}`;
  }
  return null;
}

/**
 * Rule: nothing solid inside a building's footprint (#1217), which a tree in the Dutch barn broke. A building may meet another (a house's wing on
 * it); the barn is its walls, so what stands in it is left alone.
 */
export function buildingBreak(t: Placed, ctx: Pick<PlacementContext, 'buildings'>): string | null {
  if (!t.solid || t.kind === 'building') return null;
  const tb = boundsOf(t.corners);
  for (const b of ctx.buildings) {
    if (tb.maxX < b.bounds.minX || tb.minX > b.bounds.maxX || tb.maxZ < b.bounds.minZ || tb.minZ > b.bounds.maxZ) continue;
    if (overlapDepth(t.corners, b.corners) > PLACE_TOLERANCE) return `inside ${b.name}`;
  }
  return null;
}

/** The rules by name, in the order a message gives them. */
export const PLACEMENT_RULES: Record<string, (t: Placed, ctx: PlacementContext) => string | null> = {
  gateway: gatewayBreak, water: waterBreak, track: trackBreak, plot: plotBreak, reserved: reservedBreak, building: buildingBreak,
};

/**
 * Every rule `t` breaks on `layout`'s farm: [{ rule, why }], empty if it may stand there. For a builder to ask before it places: make `t` with
 * `boxCorners` or `circleCorners` ({ kind, name, x, z, corners, solid, owner? }).
 */
export function placementBreaks(t: Placed, layout: PlacementLayout, ctx: PlacementContext = placementContext(layout)): Array<{ rule: string, why: string }> {
  const out: Array<{ rule: string, why: string }> = [];
  for (const [rule, fn] of Object.entries(PLACEMENT_RULES)) {
    const why = fn(t, ctx);
    if (why) out.push({ rule, why });
  }
  return out;
}

