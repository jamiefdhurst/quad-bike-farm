// Where the lanes' fittings stand, as numbers (#1228): Back Lane's and the A-road's hedgerow trees, Back Lane's gateposts, signs, fingerpost and drains,
// the A-road's bus stop flag, and the lane's two cottages with their garden hedges and front wall. The builders (backLaneProps.ts `buildBackLaneProps`,
// aRoadProps.ts `buildARoadProps`, laneFittingsProps.ts `buildLaneFittings`) stand their things on these, and the farm's list of placed things
// (farmPlacement.ts) lists the same, so the placement rules see them. Pure: no Three.js.
//
// Nothing here draws a random number the builders didn't: the trees are dealt by `laneTrees` from the builder's own stream at the point it always dealt
// them, and the builder draws each tree's model and turn after, as it always did.

import { laneTrees, sidePoint, hedgeOffset, laneGates, laneGaps, GATE_HALF, type HedgeGap } from './laneHedges.ts';
import { laneSigns, moorSigns, laneGrates, sAlong, footpathSide, MOOR_SIGNS, type LaneSign, type Taken } from './laneSigns.ts';
import { CHEVRON_BOARD } from './warningFaces.ts';
import { BAY_SWING, type Road } from './roads.ts';
import type { Random } from '../core/saveData.ts';
import type { KitThing } from './yardPlaces.ts';

const box = (kind: string, name: string, x: number, z: number, hx: number, hz: number, turn: number, solid: boolean, extra: Partial<KitThing> = {}): KitThing =>
  ({ kind, name, x, z, hx, hz, turn, solid, ...extra });

// The hedgerow trees -----------------------------------------------------------------------------------------------------------------------------------------------------

/** m: a lane's hedgerow tree's trunk collider at a scale of 1, its radius and its half height. */
export const LANE_TRUNK = { r: 0.32, hh: 2.5 };

/** A hedgerow tree on the hedge line: where it stands and its scale. */
export interface LaneTreeSpot { s: number; side: number; scale: number; x: number; z: number }

/** The hedgerow trees down a lane's two sides (`laneTrees`), each on its hedge's line, dealt from `random` as the builders always dealt them. */
export function laneTreeSpots(road: Road, random: Random, gaps: HedgeGap[] = []): LaneTreeSpot[] {
  return laneTrees(road, random, gaps).map((t) => {
    const p = sidePoint(road, t.s, t.side, hedgeOffset(road, t.s, t.side));
    return { ...t, x: p.x, z: p.z };
  });
}

/** The trees as the list takes them: each by its trunk's collider, solid. */
export const laneTreeThings = (spots: LaneTreeSpot[], name: string): KitThing[] =>
  spots.map((t) => ({ ...box('tree', name, t.x, t.z, LANE_TRUNK.r * t.scale, LANE_TRUNK.r * t.scale, 0, true), round: true }));

/**
 * How many numbers Back Lane's builder draws between its hedges and its trees: the textures of its gates, its depth gauge, fingerpost and stile (still
 * drawn where the footpath leaves on the common and no stile stands, #1241), and the ford's concrete, stone and kerb. Only drawing them tells how many (a texture's strokes are drawn in loops of random length), so the list deals the trees
 * after skipping these; `tests/lanePlaces.test.js` builds the lane and fails if the count or a tree is out.
 */
export const BACK_LANE_DRAWS_BEFORE_TREES = 15368;

/** Draws `n` numbers from `random` and throws them away. */
export function skipDraws(random: Random, n: number): Random {
  for (let i = 0; i < n; i++) random();
  return random;
}

// Back Lane's gateposts, signs, fingerpost and drains --------------------------------------------------------------------------------------------------------------------

/** m: the half width of a lane sign's post's collider, a fingerpost's and a gatepost's. */
export const LANE_POSTS = { sign: 0.07, fingerpost: 0.1, gate: 0.12 };
/** m: how far in from the hedge a sign stands, and how far out from the tarmac's edge the depth gauge (in the stream, past the ford's kerb), a chevron board's middle and the fingerpost do. */
export const LANE_SIGN_IN = 1.3;
export const GAUGE_OUT = 0.9;
export const CHEVRON_OUT = 0.35 + CHEVRON_BOARD.wide / 2;
export const FINGERPOST_OUT = 0.8;
/** m: a road drain's frame, 0.7 by 0.5 (kits/ground.ts `roadGrate`), and how far in from the tarmac's edge its middle lies. */
export const DRAIN = { hx: 0.35, hz: 0.25, in: 0.3 };

/** A gate's two posts on Back Lane: where each stands and the gate's turn (its leaf along +z, along the road). */
export function laneGatePosts(road: Road, g: { s: number, side: number }): { posts: Array<{ x: number, z: number }>, yaw: number } {
  const mid = sidePoint(road, g.s, g.side, hedgeOffset(road, g.s, g.side));
  const along = (d: number) => ({ x: mid.x + mid.tx * d, z: mid.z + mid.tz * d });
  return { posts: [-GATE_HALF + 0.1, GATE_HALF - 0.1].map(along), yaw: Math.atan2(mid.tx, mid.tz) };
}

/** What a sign on Back Lane's verge keeps clear of besides the other signs: the passing places from where they start to swing out, the gateways and the ford, the drains, and each of the Moor's grids. */
function signsKeepOff(road: Road): Taken[] {
  return [
    ...road.bays.map((b) => ({ s: b.s, half: b.length / 2 + BAY_SWING, side: b.side })),
    ...laneGaps(road).filter((g) => g.kind !== 'common').map((g) => ({ s: g.s, half: g.half + 1.5, side: g.side })),
    ...laneGaps(road).filter((g) => g.kind === 'common').flatMap((g) => [-1, 1].map((end) => ({ s: g.s + end * g.half, half: 5 }))),
    ...laneGrates(road).map((g) => ({ s: g.s, half: 1.5, side: g.side })),
  ];
}

/** A sign and where its post stands. */
export interface LaneSignSpot extends LaneSign { x: number, z: number }

const signSpot = (road: Road, sg: LaneSign): LaneSignSpot => {
  const out = sg.kind === 'gauge' ? GAUGE_OUT : sg.kind.startsWith('chevron') ? CHEVRON_OUT : sg.kind === 'fingerpost' ? FINGERPOST_OUT : null;
  const p = sidePoint(road, sg.s, sg.side, out === null ? hedgeOffset(road, sg.s, sg.side) - LANE_SIGN_IN : road.halfWidth + out);
  return { ...sg, x: p.x, z: p.z };
};

/** Every sign along Back Lane, the fingerpost and the Moor's too (`laneSigns`), where it stands: on the verge in from the hedge, or a chevron board, the gauge or the fingerpost out from the tarmac. `heightAt` is the ground's. */
export const allLaneSignSpots = (road: Road, heightAt: (x: number, z: number) => number): LaneSignSpot[] => laneSigns(road, heightAt, signsKeepOff(road)).map((sg) => signSpot(road, sg));

/** Those Back Lane's own builder makes from its sign makers: all but the fingerpost and the Moor's. */
export const laneSignSpots = (road: Road, heightAt: (x: number, z: number) => number): LaneSignSpot[] => allLaneSignSpots(road, heightAt).filter((sg) => sg.kind !== 'fingerpost' && !MOOR_SIGNS.includes(sg.kind));

/** The Moor's, from the same list, which moorProps.ts stands. */
export const moorSignSpots = (road: Road): LaneSignSpot[] => moorSigns(road, signsKeepOff(road)).map((sg) => signSpot(road, sg));

/** The footpath's fingerpost, 3 m before where the footpath leaves the lane, on its side, or null with no footpath; `s` is the crossing's. */
export function laneFingerpost(road: Road): { s: number, x: number, z: number } | null {
  if (!road.footpath) return null;
  const s = sAlong(road, road.footpath.at[0], road.footpath.at[1]);
  const p = sidePoint(road, s - 3, footpathSide(road), road.halfWidth + FINGERPOST_OUT);
  return { s, x: p.x, z: p.z };
}

/** Each drain's grate (`laneGrates`), in from the tarmac's edge, turned with its slots across the road. */
export function laneDrains(road: Road): Array<{ s: number, side: number, x: number, z: number, yaw: number }> {
  return laneGrates(road).map((g) => {
    const p = sidePoint(road, g.s, g.side, road.halfWidth - DRAIN.in);
    return { s: g.s, side: g.side, x: p.x, z: p.z, yaw: Math.atan2(-p.tz, p.tx) };
  });
}

/** Back Lane's fittings as the list takes them: each gate's posts (its gateway's own), every sign's post, the fingerpost and the drains (flat). */
export function backLaneThings(road: Road, heightAt: (x: number, z: number) => number): KitThing[] {
  const out: KitThing[] = [];
  for (const g of laneGates(road)) {
    const { posts, yaw } = laneGatePosts(road, g);
    for (const p of posts) out.push(box('gate', `Back Lane's ${g.id} gatepost`, p.x, p.z, LANE_POSTS.gate, LANE_POSTS.gate, yaw, true, { gate: true }));
  }
  for (const sg of laneSignSpots(road, heightAt)) out.push(box('prop', `Back Lane's ${sg.kind} sign`, sg.x, sg.z, LANE_POSTS.sign, LANE_POSTS.sign, 0, true, sg.kind === 'gauge' ? { water: true } : {})); // the ford's gauge is meant to stand in it
  const fp = laneFingerpost(road);
  if (fp) out.push(box('prop', "Back Lane's fingerpost", fp.x, fp.z, LANE_POSTS.fingerpost, LANE_POSTS.fingerpost, 0, true));
  for (const d of laneDrains(road)) out.push(box('prop', "Back Lane's drain", d.x, d.z, DRAIN.hx, DRAIN.hz, d.yaw, false));
  return out;
}

// The A-road's bus stop flag ---------------------------------------------------------------------------------------------------------------------------------------------

/** m: the bus stop flag's post's collider, its half width. */
export const FLAG_POST = 0.1;

/** The bus stop flag as the list takes it, by its post's collider (aRoadFittings.ts `layByOf` places it). */
export const busStopThing = (flag: { x: number, z: number }): KitThing => box('prop', "the A-road's bus stop flag", flag.x, flag.z, FLAG_POST, FLAG_POST, 0, true);

// The lane's cottages ----------------------------------------------------------------------------------------------------------------------------------------------------

/** A cottage's plan, as the village's cottage record: where, its size, its walls, its door's colour and any paint. */
export interface CottagePlan {
  id: string; x: number; z: number; yaw: number; halfX: number; halfZ: number; wallHeight: number; ridge: number; wall: string; door: string; paint?: string;
}

/** A collider of a cottage or its garden's hedges: its middle, half sizes and height. */
export interface CottageBox { x: number; z: number; hx: number; hz: number; h: number }

export const COTTAGE_FRONT = -Math.PI / 2; // yaw: the village's buildings face +z, so this one looks west, to the lane

/** The two cottages' plans in game metres: each as the village's cottage record, 10 m apart along the lane (a gap between them for a side path), their garden behind. */
export function cottagePlans(F: { minX: number, minZ: number, maxZ: number }): CottagePlan[] {
  const cx = F.minX + 10.2; // the house's middle, so its front wall is 6.8 m from the plot's front
  const mid = (F.minZ + F.maxZ) / 2;
  const base = { yaw: COTTAGE_FRONT, halfX: 3.5, halfZ: 3.2, wallHeight: 4.6, ridge: 7, x: cx };
  return [
    { ...base, id: 'lane1', z: mid - 5.2, wall: 'stone', door: '#2d4a3a' },
    { ...base, id: 'lane2', z: mid + 5.2, wall: 'render', paint: '#d8cfae', door: '#7a2a22' },
  ];
}

/** The colliders of a cottage turned to face west and its garden's hedges: [{ x, z, hx, hz, h }] (the village's own `solid` is only for a yaw of 0 or a half turn). */
export function cottageBoxes(b: Pick<CottagePlan, 'x' | 'z' | 'halfX' | 'halfZ' | 'wallHeight'>, depth: number): CottageBox[] {
  const out: CottageBox[] = [{ x: b.x, z: b.z, hx: b.halfZ, hz: b.halfX, h: b.wallHeight + 0.6 }];
  for (const sz of [-1, 1]) out.push({ x: b.x + b.halfZ + (depth - 1) / 2, z: b.z + sz * (b.halfX + 0.9), hx: (depth + 1) / 2, hz: 0.4, h: 1.5 });
  out.push({ x: b.x + b.halfZ + depth, z: b.z, hx: 0.4, hz: b.halfX + 1.4, h: 1.5 });
  return out;
}

/** m: the cottages' front wall's line in from the plot's front, its collider's half thickness, and the gap either side of each path through it. */
export const FRONT_WALL = { in: 2.2, half: 0.25, path: 0.7 };

/** The runs of the cottages' front wall along the plot's front, [z0, z1] each: from the plot's south end to its north, broken at each cottage's path. */
export function frontWallRuns(F: { minZ: number, maxZ: number }, plans: Array<Pick<CottagePlan, 'z'>>): Array<[number, number]> {
  const paths = plans.map((b) => b.z);
  let z = F.minZ + 0.5;
  const runs: Array<[number, number]> = [];
  for (const p of [...paths, F.maxZ - 0.5]) {
    const end = p === F.maxZ - 0.5 ? p : p - FRONT_WALL.path;
    if (end - z > 0.5) runs.push([z, end]);
    z = p + FRONT_WALL.path;
  }
  return runs;
}

/** The lane's cottages as the list takes them: each house and its garden's hedges by their colliders, and the front wall's runs. */
export function laneCottageThings(F: { minX: number, minZ: number, maxZ: number, gardenDepth: number }): KitThing[] {
  const out: KitThing[] = [];
  for (const b of cottagePlans(F)) {
    cottageBoxes(b, F.gardenDepth).forEach((q, i) => out.push(box(i ? 'hedge' : 'building', i ? `the lane's cottage ${b.id}'s garden hedge` : `the lane's cottage ${b.id}`, q.x, q.z, q.hx, q.hz, 0, true)));
  }
  const frontX = F.minX + FRONT_WALL.in;
  for (const [z0, z1] of frontWallRuns(F, cottagePlans(F))) out.push(box('wall', "the lane's cottages' front wall", frontX, (z0 + z1) / 2, FRONT_WALL.half, (z1 - z0) / 2, 0, true));
  return out;
}
