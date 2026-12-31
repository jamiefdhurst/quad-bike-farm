// The village (layout.village): the shape of it, from the layout. Pure: the side road's curve, the buildings' footprints, the ground levelled
// under them, the walls that shut the village in and the spot the girls ask to be taken to at the pub. world/villageProps.ts draws it.

import { roadNetwork, smoothRoad, dashes, type Road, type RoadDef, type RoadNetwork, type RoadSample } from './roads.ts';
import type { VillageLayout } from './layout.ts';
import type { Bounds } from './polygons.ts';
import type { LimitFace } from './limitDiscs.ts';
import { cornerOf, garageCorner } from './garageCorner.ts';
import { mouthDistance, mouthKerbLine, mouthLift, mouthOver, mouthReach, warningTo, type RoadMouth } from './roadMouth.ts';
import { kerbSlope, laneFootway, type FootwayStation } from './laneFootway.ts';
import { plateYards } from './footwaySignFace.ts';
import { frameRect, frameWorld, quarterTurn, type Framed } from './buildingFrame.ts';
import { FRONT_GARDEN, frontPath, houseToWorld, worldToHouse } from './houseGarden.ts';
import { GARDEN_FLAGS_LIFT, laneGarden } from './laneGardens.ts';
import { benchPadAt, frontPaving, pavementEdgeAt, pavingLiftAt, UNDER_PAVEMENT } from './villageFronts.ts';
import { gardenPaving } from './streetGardens.ts';
import { BENCH_PAD } from './streetCastings.ts';
import { BENCH_FLAGS, greenSpots } from './villageGreen.ts';

export { FRONT_GARDEN, frontDoorX, gardenHedges, hedgeCorners, houseToWorld, laneGardenBox, type GardenHedge, type GardenHouse } from './houseGarden.ts'; // what a house's own frame and gardens are, asked for here by all that draws them

/** The village in the layout (`layout.village`), and the closed gate at its road's end that the first farm's had. */
export type VillageData = VillageLayout['village'] & { end?: { beyond: number[][], back: number, rise: number } | null, flat?: boolean };

/** What the village reads of the layout: the village, the lane it turns off and the roads (its street is one). */
export interface VillageShapeLayout {
  village?: VillageData | null;
  publicLane?: { x: number, halfWidth: number } | null;
  roads?: RoadDef[] | null;
}

/** A point along a road with its unit heading. */
interface Heading { x: number; z: number; tx: number; tz: number }

const inRect = (r: Bounds, x: number, z: number, margin = 0): boolean => x > r.minX - margin && x < r.maxX + margin && z > r.minZ - margin && z < r.maxZ + margin;
export const OAK_CROWN = 10.5; // m a crown spreads from its trunk, a unit of scale (villageOaks in villageGreenProps.ts)
const outside = (r: Bounds, x: number, z: number): number => Math.hypot(Math.max(r.minX - x, 0, x - r.maxX), Math.max(r.minZ - z, 0, z - r.maxZ));
const smooth = (t: number): number => t * t * (3 - 2 * t);
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

// How far over the ground the village's hard standing is drawn (villageProps.ts, villageBuildings.ts), and the physics ground is raised to under it (`drawnLiftAt`).
export const STREET_LIFT = 0.075; // m: the street's tarmac, just over the lane's (0.07), with a polygon offset on top
export const PAVEMENT_LIFT = 0.16; // m: the pavements' top, 8.5 cm proud of the street with a kerb
export const PAVING_LONG = 2; // m (samples) of pavement to a length of its paving, two courses: a flag about as long as it is wide
export const PAVEMENT_FROM = 16; // samples (about metres) along the street from the lane before the pavements start: the mouth is wider
const MOUTH_FLARE = 3.4; // m the kerb round the garage's corner (garageCorner.ts) is further from the street's middle than its own edge where it meets the lane
const MOUTH_FLARE_LENGTH = 11; // samples along the street it comes in over
export const CAR_PARK_LIFT = 0.06; // m: the car park's flat sheet, over the ground at its middle
export const FORECOURT_LIFT = 0.07; // m: the garage's concrete slab
export const APRON_LIFT = 0.07; // m: the car park's way in, as the road
export const YARD_LIFT = 0.05; // m: the small farm's concrete, laid flat over its levelled yard
/** How high the street's terraces, the paving in front of its houses, lie over the ground: what a pot by a door there stands on. */
export const TERRACE_LIFT = 0.09;

/**
 * Which of the street's samples have no pavement on `side` (the sign of an offset across it, positive the right of the way it is drawn: the north side
 * heading west, the south heading east): the car park's mouth (a dropped kerb), and the garage's where its forecourt opens onto the street, with the
 * footway round the corner from the lane on its other side (garageCorner.ts, #1520). A `skip(p, i)` for roadMesh.ts's strips, from the village's shape (`villageShape`).
 */
export function pavementSkip(
  { eastward, v, garage, carPark }: { eastward: boolean, v: { garage: { forecourt?: Bounds | null, wayOut?: { kerb: Bounds } | null } }, garage: { outer: Bounds }, carPark: { entry: { minX: number, maxX: number } } },
  side: number,
): (p: { x: number }, i?: number) => boolean {
  const gap = (x0: number, x1: number) => (p: { x: number }): boolean => p.x > x0 && p.x < x1;
  const northSign = eastward ? -1 : 1;
  const out = v.garage.wayOut?.kerb;
  const by = eastward ? CROSSING.back : 0.5; // (its last metre or so each side is laid apart, dropping: `carParkCrossing`)
  const park = gap(carPark.entry.minX - by, carPark.entry.maxX + by);
  if (side === northSign) return (p) => park(p) || (!!out && p.x > out.minX && p.x < out.maxX);
  return v.garage.forecourt ? () => false : gap(garage.outer.minX - 0.5, garage.outer.maxX + 0.5);
}

/** m: how far short of the car park's way in the street's pavement stops, for its end to be laid on to the way in (#1536): its kerb drops over the last of it, to just over the road. */
export const CROSSING = { back: 1, drop: 0.9, top: 0.088 };

/** One of the pavement's two ends beside the car park's way in: its stations from west to east, which of them meets the pavement and how many samples along the street its last one is. */
export interface CrossingEnd { run: FootwayStation[]; meets: 'first' | 'last'; ends: number }

/** The north pavement carried on each side to the edge of the car park's way in, its kerb and its flags dropping to it (#1536); none on a street that runs west. */
export function carParkCrossing({ road, eastward, roadHalfWidth: half, curb, carPark: { entry } }: { road: readonly Heading[], eastward: boolean, roadHalfWidth: number, curb: number, carPark: { entry: { minX: number, maxX: number } } }): CrossingEnd[] {
  if (!eastward) return [];
  const { back, drop, top } = CROSSING;
  const station = (s: number, lift: number): FootwayStation => {
    const [kerb, far] = [besideRun(road, s, -half), besideRun(road, s, -curb)];
    return { kerb: [kerb.x, kerb.z], back: [far.x, far.z], lift };
  };
  /** The place along the street's samples whose x is `x`. */
  const along = (x: number): number => { const i = road.findIndex((p) => p.x > x) - 1; return i + (x - road[i].x) / (road[i + 1].x - road[i].x); };
  const square = (s: FootwayStation, x: number): FootwayStation => ({ ...s, kerb: [x, s.kerb[1]], back: [x, s.back[1]] }); // its end is the way in's own edge
  const [west, east] = [road.findLastIndex((p) => p.x <= entry.minX - back), road.findIndex((p) => p.x >= entry.maxX + back)];
  if (west < 0 || east < 0) return [];
  const down = kerbSlope(entry.minX - drop, entry.minX, PAVEMENT_LIFT, top).map(([x, lift]) => square(station(along(x), lift), x));
  const up = kerbSlope(entry.maxX, entry.maxX + drop, top, PAVEMENT_LIFT).map(([x, lift]) => square(station(along(x), lift), x));
  return [
    { run: [station(west, PAVEMENT_LIFT), ...down], meets: 'first', ends: along(entry.minX) },
    { run: [...up, station(east, PAVEMENT_LIFT)], meets: 'last', ends: east },
  ];
}

/** How many points across it each metre of the street's pavement is drawn through (villageProps.ts). */
export const PAVEMENT_COLS = 5;

/**
 * A metre of pavement as a solid block: its top's corners, and for the street's, into how many parts across it is drawn, each following the ground, and whether
 * each part's two triangles meet along the line from its start's inner corner (or from its outer). `straight` is an end drawn straight across, not on the ground.
 */
export interface PavementBlock { corners: number[][]; cols?: number; fromInner?: boolean; straight?: 'start' | 'end' }

/**
 * The pavements as solid blocks (#392): one for each metre of each, its top on the drawn paving's four corners there, so a tyre meets the kerb as a
 * step and stands on the paving (the ground's 1 m heightfield could only ramp up across it). [{ corners: [[x, y, z] x4] }] in the order inner start,
 * outer start, inner end, outer end; terrain.ts makes the colliders.
 */
export function pavementBlocks(layout: VillageShapeLayout, heightAt: (x: number, z: number) => number): PavementBlock[] {
  const S = villageShape(layout);
  if (!S) return [];
  const pts = S.road;
  const hw = S.roadHalfWidth;
  const out: PavementBlock[] = [];
  for (const side of [-1, 1]) {
    const skip = pavementSkip(S, side);
    const corner = (p: Heading, o: number): number[] => {
      const x = p.x - p.tz * o;
      const z = p.z + p.tx * o;
      return [x, heightAt(x, z) + PAVEMENT_LIFT, z];
    };
    for (let i = PAVEMENT_FROM; i < pts.length - 1; i++) {
      if (skip(pts[i], i) || skip(pts[i + 1], i + 1) || (S.corner && side === (S.eastward ? -1 : 1) && i < S.corner.joins)) continue; // (the footway is laid as far as there)
      out.push({ corners: [corner(pts[i], side * hw), corner(pts[i], side * S.curb), corner(pts[i + 1], side * hw), corner(pts[i + 1], side * S.curb)], cols: PAVEMENT_COLS - 1, fromInner: side < 0 });
    }
  }
  // Their ends by the A-road, down the dropped kerbs in two blocks each (#1531), after all the rest, whose order is as it was.
  const run = pavementEndRun(layout);
  if (!run) return [...out, ...footwayBlocks(S, heightAt)];
  const rows = pavementEndRows(hw, S.curb);
  const ramp = [0, PAVEMENT_END.drop / 2, PAVEMENT_END.drop].map((s) => rows.find((r) => r.s >= s - 1e-6)).filter((r) => r !== undefined);
  for (const side of [-1, 1]) {
    const corner = ({ s, top }: PavementEndRow, o: number): number[] => {
      const { x, z } = besideRun(run, s, side * o);
      return [x, heightAt(x, z) + top, z];
    };
    for (let i = 1; i < ramp.length; i++) out.push({ corners: [corner(ramp[i - 1], hw), corner(ramp[i - 1], S.curb), corner(ramp[i], hw), corner(ramp[i], S.curb)] });
  }
  return [...out, ...footwayBlocks(S, heightAt)];
}

/** The footway from the lane's bridge round the garage's corner, then the one past the lane's houses, and the pavement's ends by the car park's way in (#1536), as blocks like the pavements' (#1520): one between each two of its stations. */
function footwayBlocks(S: VillageShape, heightAt: (x: number, z: number) => number): PavementBlock[] {
  const top = ([x, z]: readonly number[], lift: number): number[] => [x, heightAt(x, z) + lift, z];
  const blocks = (run: readonly FootwayStation[]): PavementBlock[] => run.slice(1).map((b, i) => {
    const a = run[i];
    return { corners: [top(a.kerb, a.lift), top(a.back, a.lift), top(b.kerb, b.lift), top(b.back, b.lift)] };
  });
  // The dropped ends meet the street's own pavement in a row lying as it does, across the ground, and are straight across from there.
  const ends = S.crossing.map(({ run, meets }) => blocks(run).map((b, i): PavementBlock => {
    if (i !== (meets === 'first' ? 0 : run.length - 2)) return b;
    return { ...b, cols: PAVEMENT_COLS - 1, fromInner: true, straight: meets === 'first' ? 'end' : 'start' };
  }));
  return [...[...(S.corner?.footway ?? []), ...(S.laneWay ? [S.laneWay.run] : [])].flatMap(blocks), ...ends.flat()];
}

/**
 * How each pavement ends past the street's last point, on the way to the A-road (#1531): its kerb drops to the road over `drop` m, then the paving runs on `flat` m
 * more while its outer edge comes in to `tip` m, in a bed of gravel that reaches `beyond` m past the paving's sides and runs out to nothing `bed` m on.
 */
export const PAVEMENT_END = { drop: 1.6, flat: 2.2, tip: 0.3, top: 0.088, bed: 7.5, beyond: 0.55 };

/** The point `s` m along a run of points a metre apart and `o` m across it (positive the right of the way it runs). */
export function besideRun(run: readonly Heading[], s: number, o: number): { x: number, z: number } {
  const i = Math.max(0, Math.min(run.length - 2, Math.floor(s)));
  const [a, b, f] = [run[i], run[i + 1], s - i];
  return { x: a.x + (b.x - a.x) * f - (a.tz + (b.tz - a.tz) * f) * o, z: a.z + (b.z - a.z) * f + (a.tx + (b.tx - a.tx) * f) * o };
}

/** One row across a pavement's end, `s` m past the street's last point: how far out its paving's outer edge is and how high it lies over the ground. */
export interface PavementEndRow { s: number; outer: number; top: number }

/** A pavement's end in rows, for a street `half` m to its edge and `curb` m to its pavement's outer edge: the dropped kerb, then the taper. */
export function pavementEndRows(half: number, curb: number): PavementEndRow[] {
  const { drop, flat, tip, top } = PAVEMENT_END;
  const kerb = [0, 0.2, 0.5, 0.8, 1.1, 1.4, drop].map((s) => ({ s, outer: curb, top: PAVEMENT_LIFT + (top - PAVEMENT_LIFT) * smooth(clamp01((s - 0.1) / (drop - 0.2))) }));
  const taper = Array.from({ length: 10 }, (_, i) => (i + 1) / 10).map((t) => ({ s: drop + flat * t, outer: curb + (half + tip - curb) * smooth(t), top: top - 0.004 * t }));
  return [...kerb, ...taper];
}

/** The street's end by the A-road as a run to lay its pavements' ends along: from the street's last point, facing as it does, down the road that carries it on; null with none. */
export function pavementEndRun(layout: VillageShapeLayout): Heading[] | null {
  const net = roadNetwork(layout);
  const last = net.road('street')?.samples.at(-1);
  if (!last || !net.road('streetEnd')) return null;
  return [last, ...net.pointsAlong('streetEnd', { step: 1, from: 1, to: PAVEMENT_END.bed + 2 })];
}

/** The MOT bay in the garage's own frame: its middle `x` along the front and `front` m out from it, `len` along the wall and `wid` across, in m. */
export const MOT_BAY = { x: -4.4, front: 2.4, len: 5.2, wid: 2.5 };

/** The MOT bay's rectangle in the world, from the garage, whichever way it faces: where the painted bay lies on the forecourt. */
export function motBayRect(garage: Framed & { halfZ: number }): Bounds {
  return frameRect(garage, MOT_BAY.x, garage.halfZ + MOT_BAY.front, MOT_BAY.len / 2, MOT_BAY.wid / 2);
}

/** A bay at a pump, m: how long it is along the island, and how far out from the pumps' line its near and far sides are. */
const PUMP_BAY = { len: 4.8, near: 0.75, far: 3 };

/**
 * What is painted on the forecourt at each pump, in the world: a bay each side of the island (#1520), a pale line down its outer side and one across its far
 * end (away from the garage, where you pull up to), and a drain grating beyond. Each is { x, z, w, d } (a box `w` along x and `d` along z). The row runs down the
 * forecourt along z, away from the garage's middle, and no bay reaches back to the MOT bay.
 */
export function forecourtMarkings(garage: { z: number }, pumps: { spots: ReadonlyArray<{ x: number, z: number }> }): { lines: MarkBox[], drains: MarkBox[] } {
  const t = pumps.spots[0].z > garage.z ? 1 : -1; // the way down the row from the garage
  const out: { lines: MarkBox[], drains: MarkBox[] } = { lines: [], drains: [] };
  const { len, near, far } = PUMP_BAY;
  for (const p of pumps.spots) {
    for (const side of [-1, 1]) {
      const mid = p.x + side * (near + far) / 2;
      const line = 0.1;
      out.lines.push({ x: mid - side * line / 4, z: p.z + t * len / 2, w: far - near - line / 2, d: line }, { x: p.x + side * far, z: p.z + t * line / 4, w: line, d: len + line / 2 }); // meeting at the corner, neither over the other
      out.drains.push({ x: mid, z: p.z + t * (len / 2 + 0.9), w: 1.0, d: 0.26 });
    }
  }
  return out;
}

/** How many pieces the street's mud is laid in along it. One rectangle round all of its bends is mostly gardens: 45,000 cells with the rest, where these are 23,500 (#1537). */
const STREET_MUD_PIECES = 6;

/** The street's mud in pieces along it, each the bounds of its own stretch and `margin` m round it, the next starting at the sample it ends on. */
function streetMud(roads: RoadNetwork, margin: number): Bounds[] {
  const street = roads.road('street');
  if (!street) return [];
  const last = street.samples.length - 1;
  const end = (k: number): number => Math.floor((k * last) / STREET_MUD_PIECES);
  return Array.from({ length: STREET_MUD_PIECES }, (_, k) => {
    const part = street.samples.slice(end(k), end(k + 1) + 1);
    const [xs, zs] = [part.map((p) => p.x), part.map((p) => p.z)];
    return grown({ minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) }, street.halfWidth + margin);
  });
}

/**
 * The rectangles of the village's ground that carry road mud (one grid each, world.ts): the street's in pieces along it, the car park and the forecourt, as the
 * village is a 325 m street with those off it (a grid over the whole 325 by 226 m of it was 294,000 cells looped every frame, almost all grass, #1031). `roads` is the road network.
 */
export function villageMudBounds(layout: VillageShapeLayout, roads: RoadNetwork, margin: number): Bounds[] {
  const v = layout.village;
  if (!v) throw new TypeError('the layout has no village'); // reading its garage threw
  const lane = layout.publicLane;
  const fc = v.garage.forecourt;
  const { wayIn, wayOut } = v.garage;
  if (fc) return [...streetMud(roads, margin), v.pub.carPark, { ...fc, minX: wayIn?.minX ?? fc.minX, maxZ: wayOut?.maxZ ?? fc.maxZ }]; // (with its ways in and out)
  if (!lane) throw new TypeError('the village has no lane to turn off'); // reading its x threw
  return [{ minX: v.area.minX, maxX: lane.x - lane.halfWidth - 1, minZ: v.area.minZ, maxZ: v.area.maxZ }];
}

export { smoothRoad };

/** One of the street's limit signs: where it stands, where its front looks, what each face shows and whether it is a repeater. */
export interface StreetLimitSign { x: number; z: number; yaw: number; front: number; back: LimitFace; repeater?: boolean }

/** The sample of the street its 20s stand by at the lane's end: past the bellmouth, and short enough of the first lamp post that it hides neither back. */
const LANE_END = 15;
/** m past the garage's way out they stand instead, where that is in the way (#1520), and how much further back from the street the one behind that lamp post is, to be seen past it. */
const PAST_WAY_OUT = 1.5;
const PAST_LAMP = 0.6;

/**
 * The speed limit signs at the street's two ends and halfway (#537, #1530), on the new farm's street: each { x, z, yaw, front, back }, `yaw` where its front looks (0 south, +z) and
 * `front`, `back` the mph on each face or 'national' (the national speed limit disc). A pair at each end, one each side, 20 to those coming in: just inside the lane's end, their
 * backs the lane's 30, and at the village's `boundary` by the A-road, their backs the national limit. Then a `repeater` on the left halfway along showing 20 both ways
 * (`limitSignSpots`, villagePlaces.ts, hangs it on a lamp post). The lane's own 30s are `approachSignSpecs`. `S` is the shape.
 */
export function streetLimitSigns(S: VillageShape): StreetLimitSign[] {
  const at = (i: number, side: number, back = 0): { x: number, z: number } => {
    const p = S.road[Math.min(S.road.length - 2, i)];
    const off = side * (S.curb + 0.1 + back);
    return { x: p.x + -p.tz * off, z: p.z + p.tx * off };
  };
  /** The same at an x along it, between two of its samples. */
  const atX = (x: number, side: number, back: number): { x: number, z: number } => {
    const i = S.road.findIndex((p) => p.x > x) - 1;
    const [a, b] = [at(i, side, back), at(i + 1, side, back)];
    const t = (x - a.x) / (b.x - a.x);
    return { x, z: a.z + (b.z - a.z) * t };
  };
  const wayOut = S.v.garage.wayOut?.kerb;
  const laneEnd = (side: number): { x: number, z: number } => (wayOut ? atX(wayOut.maxX + PAST_WAY_OUT, side, side > 0 ? PAST_LAMP : 0) : at(LANE_END, side)); // (the first lamp is on the south, villagePlaces.ts `lampSpots`)
  const east = S.eastward ? Math.PI / 2 : -Math.PI / 2;
  const left = S.eastward ? -1 : 1; // the side of the street on the left of the way in from the lane
  const end = S.v.boundary;
  const half = Math.floor(S.road.length / 2);
  const signs: StreetLimitSign[] = [
    ...[left, -left].map((side) => ({ ...laneEnd(side), yaw: east + Math.PI, front: S.limit, back: S.v.approach.limit })),
    ...[-left, left].map((side): StreetLimitSign => ({ x: end.x, z: end.z + side * (S.curb + 0.1), yaw: east, front: S.limit, back: 'national' })),
    { ...at(half, left), yaw: Math.atan2(S.road[half].tx, S.road[half].tz), front: S.limit, back: S.limit, repeater: true }, // along the street, which is turned from square to the map there (#1537)
  ];
  return signs.filter((p) => !S.builtAt(p.x, p.z, 0.6));
}

/**
 * The signs on the lane's approach (#819), from the layout: each limit post { x, z, yaw, front: 30, back: 'national' } and each village sign { x, z, yaw, village: true }.
 * Empty on a farm without an approach.
 */
export function approachSignSpecs(v: Pick<VillageData, 'approach'>): Array<{ x: number, z: number, yaw: number } & ({ village: true } | { village?: undefined, front: number, back: LimitFace })> {
  const approach = v.approach;
  if (!approach) return [];
  return approach.signs.map((s) => (s.kind === 'village' ? { x: s.x, z: s.z, yaw: s.yaw, village: true } : { x: s.x, z: s.z, yaw: s.yaw, front: approach.limit, back: 'national' }));
}

/** The signs for the stretch without a footway over the lane's bridge (#1520), one on each way up to it, and that stretch as their plates give it, in yards. */
export function noFootwaySigns(S: Pick<VillageShape, 'v' | 'corner' | 'laneWay'>): Array<{ x: number, z: number, yaw: number, yards: number }> {
  const from = S.laneWay?.box.maxZ;
  const to = S.corner?.footwayBox.minZ;
  return from === undefined || to === undefined ? [] : (S.v.approach?.noFootway ?? []).map((s) => ({ ...s, yards: plateYards(to - from) }));
}

const DASHES_FROM = 8; // the sample of the street its dashes are counted from

/** The dashes down the street's middle, from where the longer warning line on the way up to the lane ends (`S.markedTo`): that, the give-way line and the triangle are its mouth's (roadMouth.ts, #2299). */
export function roadMarks(S: VillageShape): Mark[] {
  return dashes({ on: 2, off: 4, from: DASHES_FROM, to: S.road.length - 3, width: 0.1, whole: true }).filter((m) => m.s - m.len / 2 >= S.markedTo);
}

const FARM_INSET = 1.5; // m: more than a square of the ground's grid, so its slope from their floors to the yard is all under them
const grown = (r: Bounds, m: number): Bounds => ({ minX: r.minX - m, maxX: r.maxX + m, minZ: r.minZ - m, maxZ: r.maxZ + m });

/** Where a building's front is: the z of its front wall, and which way the front faces (+1 south, towards +z; -1 north). */
/** The middle of a building's front, and the way along z it faces: 1 south, -1 north, 0 for one turned to face along x. */
export const frontOf = (b: Framed & { halfZ: number }): { x: number, z: number, face: number } => ({ ...frameWorld(b, 0, b.halfZ), face: quarterTurn(b.yaw).cos });

/**
 * The village from the layout, or null on a farm without one: the road's curve, every building with its footprint, the car park, the
 * walls that shut the area in, and what the rest of the world asks (is this built on, how much to level the ground here).
 */
const cache = new WeakMap<object, VillageShape | null>();
export function villageShape(layout: VillageShapeLayout): VillageShape | null {
  let shape = cache.get(layout);
  if (shape === undefined) {
    shape = buildShape(layout);
    cache.set(layout, shape);
  }
  return shape;
}

/** The village's shape and what the world asks of it: see `villageShape`. */
export type VillageShape = NonNullable<ReturnType<typeof buildShape>>;

/** A mark on the road: `len` m from `s` along it, from `a` to `b` across it. */
interface Mark { s: number; len: number; a: number; b: number }

/** A box painted on the forecourt: `w` along x and `d` along z. */
interface MarkBox { x: number; z: number; w: number; d: number }

/** The first of `list` of the kind `kind`, typed as that kind. */
function ofKind<B extends { kind: string }, K extends B['kind']>(list: readonly B[], kind: K): Extract<B, { kind: K }> | undefined {
  return list.find((b): b is Extract<B, { kind: K }> => b.kind === kind);
}

function buildShape(layout: VillageShapeLayout) {
  const village = layout.village;
  if (!village) return null;
  const v: VillageData = village;
  const streetRoad = roadNetwork(layout).road('street'); // the village street: the centreline, width and pavements are in `layout.roads`
  if (!streetRoad) throw new TypeError('the village has no street'); // reading its samples threw
  const street: Road = streetRoad;
  const road = street.samples;
  const curb = street.halfWidth + v.road.pavement;
  const buildings = [
    { id: 'pub', kind: 'pub' as const, ...v.pub },
    { id: 'shop', kind: 'shop' as const, ...v.shop },
    { id: 'garage', kind: 'garage' as const, ...v.garage },
    ...v.cottages.map((c) => ({ kind: 'cottage' as const, ...c })),
  ].map((b) => ({ ...b, outer: frameRect(b, 0, 0, b.halfX, b.halfZ) }));
  // The lane's approach (#819): three houses facing the lane (a quarter turn, so their frontage is along z) and a small farm's house and barn. Apart from `buildings`,
  // which are along the street, but as much a part of what is built on and levelled.
  const laneBuildings = [
    ...(v.approach?.houses ?? []).map((c) => ({ kind: 'cottage' as const, approach: true, ...c })),
    ...(v.approach ? [{ kind: 'farmhouse' as const, approach: true, ...v.approach.farm.house }, { kind: 'barn' as const, approach: true, ...v.approach.farm.barn }] : []),
  ].map((b) => ({ ...b, outer: frameRect({ x: b.x, z: b.z, yaw: b.yaw ?? 0 }, 0, 0, b.halfX, b.halfZ) }));
  const carPark = v.pub.carPark;
  // Where the side road meets the lane: at its edge, the lane's own tarmac being under the rest.
  // A street that runs east from the lane (the new farm's) leaves its east edge instead of its west, and ends on the A-road's side, not at a closed gate.
  const lane = layout.publicLane;
  if (!lane) throw new TypeError('the village has no lane to turn off'); // reading its x threw
  const eastward = road[road.length - 1].x > road[0].x;
  const laneEdge = eastward ? lane.x + lane.halfWidth : lane.x - lane.halfWidth;
  const mouth = Math.max(0, road.findIndex((p) => (eastward ? p.x >= laneEdge : p.x <= laneEdge)));
  const end = v.end ?? null;
  const closed = !!end; // a road shut by a gate, with the village's walls round it
  // The garage's forecourt: from its front to the road's pavement.
  const garageFound = ofKind(buildings, 'garage');
  if (!garageFound) throw new TypeError('the village has no garage'); // reading its yaw threw
  const garage = garageFound;
  const forecourt = v.garage.forecourt ?? { minX: garage.outer.minX, maxX: garage.outer.maxX, minZ: garage.outer.minZ - 9.2, maxZ: garage.outer.minZ };
  // Its corner of the lane and the street (#1520): the level, the ramps, the walls and the footway round it, which the street's pavement carries on from.
  const flareAt = (i: number): number => MOUTH_FLARE * (1 - smooth(clamp01(i / MOUTH_FLARE_LENGTH)));
  const cornerPlan = cornerOf({ ...v.garage });
  const joins = cornerPlan ? road.findIndex((p, i) => i >= PAVEMENT_FROM && p.x >= cornerPlan.wayOut.kerb.maxX) : 0;
  const corner = cornerPlan ? { joins, ...garageCorner(cornerPlan, { road, half: street.halfWidth, pavement: v.road.pavement, flareAt, from: joins }, garage.outer) } : null;
  // Its mouth onto the lane (roadMouth.ts, #2299), the same as its other end's onto the A-road but for the footway's kerb round the garage's corner; and the
  // sample its warning line up to it has ended by, where the raised paint ends and the street's flat lines begin.
  const plain = street.mouth;
  if (!plain) throw new TypeError('the village street has no mouth onto its lane');
  const laneMouth: RoadMouth = corner ? { ...plain, kerb: mouthKerbLine(plain, corner.mouthEdge) } : plain;
  const markedTo = road.findIndex((p) => mouthDistance(laneMouth, p.x, p.z) + laneMouth.half >= warningTo(laneMouth, street.markings.giveWayAt ?? 0, street.markings.warning ?? 0));
  /** The footway past the lane's houses, from the village sign to the bridge (#1520, laneFootway.ts); null on a farm without one. */
  const laneWay = v.approach?.footway ? laneFootway(v.approach.footway) : null;
  const a = v.area;
  const t = 0.3;
  // Drystone walls shutting the village in (north, south and west; the lane's own barrier is the east): boxes { x, z, hx, hz }.
  const walls = closed ? [
    { x: (a.minX + a.maxX) / 2, z: a.minZ, hx: (a.maxX - a.minX) / 2, hz: t },
    { x: (a.minX + a.maxX) / 2, z: a.maxZ, hx: (a.maxX - a.minX) / 2, hz: t },
    { x: a.minX, z: (a.minZ + a.maxZ) / 2, hx: t, hz: (a.maxZ - a.minZ) / 2 },
  ] : [];
  // What is levelled: each building to the ground at its middle, the forecourt likewise, and the car park to the ground at its mouth on the road's
  // side, easing back over longer, so the way in from the road isn't a ramp.
  const pads = [
    // (the small farm's house and barn stand on a yard levelled lower than their floors, so theirs stop `FARM_INSET` inside their walls: the ground's grid is a metre, and
    // stepping down at the wall it sloped out over the yard's concrete, a strip of grass at their feet, #1513)
    // (the garage and its forecourt are a level of their own, with its banks and ramps: garageCorner.ts, #1520)
    ...[...buildings.filter((b) => b.kind !== 'garage' || !corner), ...laneBuildings].map((b) => ({ r: b.kind === 'farmhouse' || b.kind === 'barn' ? grown(b.outer, -FARM_INSET) : b.outer, at: [b.x, b.z], reach: 3.5 })),
    { r: carPark, at: [(carPark.minX + carPark.maxX) / 2, carPark.maxZ + 3], reach: 7 },
  ];
  if (v.approach) {
    // The small farm's yard is levelled to the ground at its middle, easing out over 7 m beyond its wall.
    const yard = v.approach.farm.yard;
    pads.push({ r: yard, at: [(yard.minX + yard.maxX) / 2, (yard.minZ + yard.maxZ) / 2], reach: 7 });
  }
  if (!corner) {
    pads.push({ r: forecourt, at: [(forecourt.minX + forecourt.maxX) / 2, (forecourt.minZ + forecourt.maxZ) / 2], reach: 3.5 });
  }
  // The box every pad's reach is inside: the ground is asked at every metre of the farm, and nearly all of it is nowhere near one (#1107).
  const padBox = {
    minX: Math.min(...pads.map((p) => p.r.minX - p.reach)),
    maxX: Math.max(...pads.map((p) => p.r.maxX + p.reach)),
    minZ: Math.min(...pads.map((p) => p.r.minZ - p.reach)),
    maxZ: Math.max(...pads.map((p) => p.r.maxZ + p.reach)),
  };
  const footprints = [...buildings, ...laneBuildings].map((b) => b.outer);

  /** Distance from (x, z) to the road's middle line, and how far along it that point is (s, in samples, about metres). */
  function roadAt(x: number, z: number): { d: number, s: number, side: number, at: RoadSample } {
    let best = { d: Infinity, i: 0 };
    for (let i = 0; i < road.length; i++) {
      const d = Math.hypot(road[i].x - x, road[i].z - z);
      if (d < best.d) best = { d, i };
    }
    const r = road[best.i];
    return { d: best.d, s: best.i, side: Math.sign((x - r.x) * -r.tz + (z - r.z) * r.tx) || 1, at: r };
  }

  /**
   * How deep a cottage's back garden can run (m, up to 6): its hedge stands a metre inside the village's wall at the most, so it never goes out
   * over the brook beyond.
   */
  const gardenDepth = (b: { yaw?: number | null, z: number, halfZ: number }): number => {
    if (v.gardenDepth !== undefined) return v.gardenDepth;
    const room = b.yaw === 0 ? b.z - b.halfZ - a.minZ : a.maxZ - (b.z + b.halfZ);
    return Math.max(0, Math.min(6, room - 1));
  };

  /** On a building or within `margin` of one (the trees keep off, a girl won't be put there). */
  const builtAt = (x: number, z: number, margin = 0): boolean => footprints.some((r) => inRect(r, x, z, margin));
  /** Under a roof: out of the rain. */
  const covered = (x: number, z: number): boolean => footprints.some((r) => inRect(r, x, z));
  /**
   * The lane's approach as the trees see it (#1085): each lane house with its back garden and its front garden out to the hedge, the small farm's house
   * and barn, and its yard to the outside of the wall, as world boxes. The street's own buildings are inside `a` already.
   */
  const yard = v.approach?.farm.yard;
  const approachBoxes = v.approach ? [
    ...laneBuildings.map((b) => {
      const house = b.kind === 'cottage'; // the farm's house and barn have the yard round them instead of gardens
      const [side, back, front] = house ? [1.3, gardenDepth(b) + 0.4, FRONT_GARDEN.depth + 0.4] : [0, 0, 0];
      const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, k]) => houseToWorld(b, i * (b.halfX + side), k > 0 ? b.halfZ + front : -b.halfZ - back));
      const xs = pts.map((q) => q.x);
      const zs = pts.map((q) => q.z);
      // A front garden runs along the lane to its plot's ends (gardenHedges), which can be wider than the house.
      if ('plot' in b && b.plot) zs.push(b.plot.minZ, b.plot.maxZ);
      return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
    }),
    { minX: yard.minX - v.approach.farm.wall, maxX: yard.maxX + v.approach.farm.wall, minZ: yard.minZ - v.approach.farm.wall, maxZ: yard.maxZ + v.approach.farm.wall },
  ] : [];
  /** Within `margin` m of the lane's approach: its houses and their gardens, the small farm's buildings and yard (#1085). */
  const nearApproach = (x: number, z: number, margin = 0): boolean => approachBoxes.some((r) => inRect(r, x, z, margin));
  /** Within `margin` m of anything in the village (or inside its area). */
  const nearVillage = (x: number, z: number, margin = 0): boolean => inRect(a, x, z, margin);
  /**
   * 0..1 how much to level the ground at (x, z) to a pad's, and the level there from `ground(x, z)` at the pad's middle: flat under each
   * building, the car park and the forecourt, easing back over `reach` m outside it.
   */
  function floorAt(x: number, z: number, ground: (x: number, z: number) => number): { k: number, level: number } | null {
    if (x <= padBox.minX || x >= padBox.maxX || z <= padBox.minZ || z >= padBox.maxZ) return null; // past every pad's reach
    let best: { k: number, level: number } | null = null;
    for (const { r, at, reach } of pads) {
      const d = outside(r, x, z);
      if (d >= reach) continue;
      const k = 1 - smooth(clamp01(d / reach));
      if (!best || k > best.k) best = { k, level: ground(at[0], at[1]) };
    }
    return best;
  }

  /**
   * 0..1 how much the whole village's ground is laid to its own level here: 1 inside the walls, easing out over `ease` m beyond them. The land
   * rises a good way over the village's width, which would put the car park a metre under the road at its mouth; laid to a plane along the road
   * (level across it) the road, the pavements, the doors and the pumps all sit square.
   */
  const AREA_EASE = 9;
  const areaWeight = (x: number, z: number): number => {
    if (v.flat === false) return 0;
    const d = outside(a, x, z);
    return d >= AREA_EASE ? 0 : 1 - smooth(clamp01(d / AREA_EASE));
  };
  /** The level of that plane at x: the natural ground at the lane's end of the road, to the natural ground at the other end, straight between. */
  function planeAt(x: number, natural: (x: number, z: number) => number, z: number): number {
    if (v.flat === false) return natural(x, z); // the land's own lie
    const p0 = street.points[0];
    const p1 = street.points[street.points.length - 1];
    const t = clamp01((p0[0] - x) / (p0[0] - p1[0]));
    return natural(p0[0], p0[1]) * (1 - t) + natural(p1[0], p1[1]) * t;
  }

  /** The small farm's concrete, to the inside of its wall (#1513), and the farm it is of. */
  const farm = v.approach?.farm;
  const yardSlab = farm ? grown(farm.yard, -farm.wall / 2) : null;
  /**
   * 0..1 how much of (x, z) is the village's own hard standing besides the street (which is a road, world/roads.ts): the car park, the
   * garage's forecourt and the small farm's yard, with the same soft edge a hand's width across as the roads'.
   */
  const EDGE = 0.15;
  /** The forecourt's concrete as it is drawn (`forecourtSlab`): along the garage's north side only to the wall that turns in there, and on the east out to the wall over the car park (#1533). */
  const concrete: Bounds[] = corner ? [
    { ...forecourt, minZ: corner.building.minZ }, { ...forecourt, maxX: corner.turnX, maxZ: corner.building.minZ + 1 },
    { minX: forecourt.maxX - 1, maxX: corner.eastX, minZ: corner.building.maxZ, maxZ: forecourt.maxZ },
  ] : [forecourt];
  function tarmacAt(x: number, z: number): number {
    const onRect = (r: Bounds): number => 1 - smooth(clamp01(outside(r, x, z) / (2 * EDGE)));
    if (yardSlab && inRect(yardSlab, x, z, 1)) return onRect(yardSlab);
    const paved = corner && inRect(corner.footwayBox, x, z, 1) ? 1 - smooth(clamp01(corner.footwayAway(x, z) / (2 * EDGE))) : 0; // the footway runs on north out of the area, to the bridge
    if (laneWay && inRect(laneWay.box, x, z, 1)) return Math.max(paved, 1 - smooth(clamp01(laneWay.away(x, z) / (2 * EDGE))));
    if (!inRect(a, x, z, 1)) return paved;
    if (corner && inRect(corner.footwayBox, x, z, 1)) return Math.max(paved, 1 - smooth(clamp01(mouthOver(laneMouth, x, z) / (2 * EDGE))), onRect(corner.apronIn), onRect(corner.apronOut), ...concrete.map(onRect));
    return Math.max(paved, onRect(carPark), ...concrete.map(onRect), ...(corner ? [onRect(corner.apronIn), onRect(corner.apronOut)] : []));
  }

  /**
   * Metres the village's own drawn hard standing stands over `ground` at (x, z): the street's widened mouth, the ground under its pavements (at the
   * street's level: the pavements are blocks of their own), the car park, the garage's forecourt with the car park's way in, the paving before each building,
   * the far bench's pad, the flags under the green's bench and the lane houses' front paths. The kiosk's slab and the bus shelters' are solid boxes of their own, a step as they are drawn.
   * The street's own carriageway is a road's (roads.js `drawnLiftAt`). { on, near } as that gives them: on one, and within `reach` m of one.
   */
  const net = roadNetwork(layout);
  const apron = { minX: carPark.entry.minX, maxX: carPark.entry.maxX, minZ: carPark.maxZ - 0.2, maxZ: net.placeOn('street', (carPark.entry.minX + carPark.entry.maxX) / 2, carPark.maxZ)?.at.z ?? carPark.maxZ }; // to the street's middle, under its tarmac
  const carParkTop = (ground: (x: number, z: number) => number): number => ground((carPark.minX + carPark.maxX) / 2, (carPark.minZ + carPark.maxZ) / 2) + CAR_PARK_LIFT;
  const yardTop = (ground: (x: number, z: number) => number): number => (farm ? ground((farm.yard.minX + farm.yard.maxX) / 2, (farm.yard.minZ + farm.yard.maxZ) / 2) + YARD_LIFT : 0);
  /** The paving before the street's buildings and in their gardens as villageProps.ts lays it, each with the box it is in (#1562). */
  const paving = [...frontPaving({ road, curb, eastward, buildings }), ...gardenPaving({ road, curb, eastward, buildings, gardenDepth })].map((p) => {
    const zs = [p.from, p.to(p.minX), p.to((p.minX + p.maxX) / 2), p.to(p.maxX)];
    return { p, box: { minX: p.minX, maxX: p.maxX, minZ: Math.min(...zs) - 0.1, maxZ: Math.max(...zs) + 0.1 } }; // (its end bows by less than that between them)
  });
  const CLEAR_OF_KERB = 1.05; // m: a grid square and a hand, so what is raised under a pavement never lifts the road by it
  /**
   * The small paving besides, each with the box it is in (#1566): how far a place is outside it, its lift there, and whether the place is under the pavement or footway its end comes up to
   * (the ground stays up there, as the paving's does, given whether it is under the street's pavement).
   */
  const small: Array<{ box: Bounds, at(x: number, z: number, underStreets: boolean): { off: number, lift: number, under?: boolean } }> = [];
  const boxOf = (pts: Array<{ x: number, z: number }>): Bounds => ({ minX: Math.min(...pts.map((p) => p.x)), maxX: Math.max(...pts.map((p) => p.x)), minZ: Math.min(...pts.map((p) => p.z)), maxZ: Math.max(...pts.map((p) => p.z)) });
  const inFrame = (b: { x: number, z: number, yaw?: number | null }, r: Bounds, lift: (z: number) => number, meets: (x: number, z: number) => boolean = () => false): void => {
    small.push({
      box: boxOf([[r.minX, r.minZ], [r.maxX, r.minZ], [r.maxX, r.maxZ], [r.minX, r.maxZ]].map(([x, z]) => houseToWorld(b, x, z))),
      at: (x, z) => { const p = worldToHouse(b, x, z); return { off: outside(r, p.x, p.z), lift: lift(Math.max(r.minZ, Math.min(r.maxZ, p.z))), under: p.z > r.maxZ && meets(x, z) }; },
    });
  };
  if (!closed) {
    const along = { road, curb, eastward };
    const [pad, x] = [BENCH_PAD, v.farBench.x];
    const edges = [x - pad.half, x, x + pad.half].map((px) => pavementEdgeAt(along, px, false));
    small.push({
      box: { minX: x - pad.half, maxX: x + pad.half, minZ: Math.min(...edges) - pad.deep, maxZ: Math.max(...edges) },
      at: (px, pz, underStreets) => {
        const { off, past, lift } = benchPadAt({ ...along, v }, px, pz, TERRACE_LIFT, PAVEMENT_LIFT - UNDER_PAVEMENT.below);
        return { off, lift, under: past > 0 && underStreets };
      },
    });
    inFrame(greenSpots({ ...along, v }).bench, BENCH_FLAGS, () => BENCH_FLAGS.top);
  }
  for (const b of laneBuildings) {
    if (b.kind !== 'cottage') continue; // the farm's house has its yard before it
    const path = frontPath(b, laneWay);
    inFrame(b, { minX: path.x - path.half, maxX: path.x + path.half, minZ: path.from, maxZ: path.to }, path.lift, (x, z) => !!laneWay && inRect(laneWay.box, x, z) && x >= laneWay.box.minX + CLEAR_OF_KERB);
    // Its other flags, as a quad can turn off the path inside the gate (#1567); a level slab is a solid of its own.
    for (const { r, level } of laneGarden(b, gardenDepth(b))?.flags ?? []) if (!level) inFrame(b, r, () => GARDEN_FLAGS_LIFT);
  }
  function drawnLiftAt(x: number, z: number, ground: (x: number, z: number) => number, reach = 0): { on: number, near: number } {
    let on = 0;
    let near = 0;
    const add = (d: number, edge: number, lift: number): void => {
      if (d <= edge) on = Math.max(on, lift);
      else if (d <= edge + reach) near = Math.max(near, lift);
    };
    const dPark = outside(carPark, x, z);
    if (dPark <= reach) add(dPark, 0, Math.max(0, Math.min(0.3, carParkTop(ground) - ground(x, z)))); // its sheet is flat: the ground is asked only near it
    if (yardSlab) {
      const d = outside(yardSlab, x, z);
      if (d <= reach) add(d, 0, Math.max(0, Math.min(YARD_LIFT, yardTop(ground) - ground(x, z)))); // the small farm's concrete, flat to its walls (#1513)
    }
    for (const r of concrete) add(outside(r, x, z), 0, FORECOURT_LIFT);
    if (corner && inRect(corner.box, x, z, reach + 20)) {
      for (const r of [corner.apronIn, corner.apronOut]) add(outside(r, x, z), 0, FORECOURT_LIFT);
      add(corner.footwayAway(x, z), 0, FORECOURT_LIFT); // up to the roads' level under the footway, whose own blocks stand on it
    }
    if (laneWay) add(laneWay.away(x, z), 0, FORECOURT_LIFT);
    add(outside(apron, x, z), 0, APRON_LIFT);
    // The street's mouth is its tarmac, down to the lane's edge.
    const out = mouthDistance(laneMouth, x, z);
    if (out >= -0.1 && out <= mouthReach(laneMouth)) add(Math.max(0, mouthOver(laneMouth, x, z)), 0, mouthLift(laneMouth, STREET_LIFT, out));
    const n = net.placeOn('street', x, z, curb + reach);
    // Under a pavement the ground comes up to the street's level too, and the pavement's own blocks (`pavementBlocks`) stand on it, so the kerb is a step and not a ramp out of the street.
    const { entry } = carPark;
    const byEntry = eastward && z < (n?.at.z ?? z) && ((x <= entry.minX && x > entry.minX - 2 * CROSSING.back) || (x >= entry.maxX && x < entry.maxX + 2 * CROSSING.back)); // the pavement's dropped ends (`crossing`)
    if (n && n.d > street.halfWidth && n.s >= PAVEMENT_FROM && (byEntry || !pavementSkip({ eastward, v, garage, carPark }, n.across > 0 ? -1 : 1)(n.at, 0))) add(n.d, curb, STREET_LIFT);
    // Where the paving comes up to a pavement's back edge the ground stays up under that edge, out of sight in its blocks, or it dropped away before it and left a lip.
    // Not within a grid square of the kerb, where it would lift the street.
    const underStreets = !!n && n.d <= curb && n.d >= street.halfWidth + CLEAR_OF_KERB;
    for (const { p, box } of paving) {
      if (!inRect(box, x, z, reach)) continue;
      const { off, past, lift } = pavingLiftAt(p, x, z, TERRACE_LIFT, PAVEMENT_LIFT - UNDER_PAVEMENT.below);
      const under = p.meets && past > 0 && underStreets;
      add(under && off <= reach ? 0 : off, 0, lift);
    }
    for (const { box, at } of small) {
      if (!inRect(box, x, z, reach)) continue;
      const { off, lift, under } = at(x, z, underStreets);
      add(under && off <= reach ? 0 : off, 0, lift);
    }
    return { on, near };
  }

  const cornerRects = [...(corner ? [corner.apronIn, corner.apronOut, corner.footwayBox] : []), ...(laneWay ? [laneWay.box] : [])];
  /** Boxes that hold every place `drawnLiftAt(x, z, ground, reach)` can be more than 0: along the street's points, and round the car park, forecourt, way in, each piece of paving and the small paving besides. */
  function drawnBoxes(reach = 0): Bounds[] {
    const w = laneMouth.halfWidth + laneMouth.radius + reach + 1;
    return [...road.filter((_, i) => i % 2 === 0 || i === road.length - 1).map((p) => grown({ minX: p.x, maxX: p.x, minZ: p.z, maxZ: p.z }, w)), ...[carPark, ...concrete, apron, ...(yardSlab ? [yardSlab] : []), ...cornerRects, ...paving.map(({ box }) => box), ...small.map(({ box }) => box)].map((r) => grown(r, reach))];
  }

  return {
    v,
    street,
    name: v.name,
    tarmacAt,
    drawnLiftAt,
    drawnBoxes,
    /** Where its own hard standing could be (the car park, the forecourt and the small farm's yard, and the edge's width round them). */
    tarmacBoxes: () => [carPark, ...concrete, ...(yardSlab ? [yardSlab] : []), ...cornerRects].map((r) => ({ minX: r.minX - 2 * EDGE, maxX: r.maxX + 2 * EDGE, minZ: r.minZ - 2 * EDGE, maxZ: r.maxZ + 2 * EDGE })),
    areaWeight,
    planeAt,
    limit: v.limit,
    road,
    laneEdge,
    mouth,
    laneMouth,
    markedTo,
    eastward,
    closed,
    /** The road past its closed gate: a middle line bending away and the metres it rises (none on a street that goes through). */
    beyond: end ? smoothRoad(end.beyond, 1) : [],
    /** The closed gate: `end.back` m before the road's last sample, facing along the road's heading there (the gate runs across it). */
    gate: end ? { x: road[road.length - 1].x - road[road.length - 1].tx * end.back, z: road[road.length - 1].z - road[road.length - 1].tz * end.back, tx: road[road.length - 1].tx, tz: road[road.length - 1].tz } : null,
    beyondRise: end ? end.rise : 0,
    roadHalfWidth: street.halfWidth,
    curb,
    area: a,
    buildings,
    laneBuildings,
    carPark,
    forecourt,
    walls,
    footprints,
    pub: ofKind(buildings, 'pub'),
    shop: ofKind(buildings, 'shop'),
    garage,
    /** Where the girls ask to be taken: pulled up in the pub's car park. */
    pubStop: { ...v.pub.stop },
    roadAt,
    builtAt,
    gardenDepth,
    covered,
    nearVillage,
    nearApproach,
    approachBoxes,
    floorAt,
    /** The garage's corner (#1520, garageCorner.ts): its level, ramps, walls and footway, and `joins`, the street's sample its own pavement starts from; null on a farm without one. */
    corner,
    laneWay,
    /** The pavement's dropped ends either side of the car park's way in (#1536). */
    crossing: carParkCrossing({ road, eastward, roadHalfWidth: street.halfWidth, curb, carPark }),
    /** The gap in the lane's west barrier where the side road turns off: [minZ, maxZ]. */
    laneGap: closed ? [a.minZ + 1, street.points[0][1] + 15] : null,
  };
}

/** The village's walls and the car park as the farm map and the trees see them: whether (x, z) is in the village's own ground. */
export function inVillage(layout: VillageShapeLayout, x: number, z: number, margin = 0): boolean {
  const s = villageShape(layout);
  return !!s && s.nearVillage(x, z, margin);
}

/** Whether (x, z) is within `margin` m of the lane's approach to the village: its houses and gardens, the small farm and its yard (#1085). */
export function nearApproach(layout: VillageShapeLayout, x: number, z: number, margin = 0): boolean {
  const s = villageShape(layout);
  return !!s && s.nearApproach(x, z, margin);
}
