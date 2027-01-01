// Where the signs along Back Lane stand (#686). Pure: no Three.js. Each is { kind, s, side, facing }: `s` m along the road, `side` 1 or -1 the verge it
// stands on (as laneHedges.js's), and `facing` +1 or -1 the way of travel that reads it (+1 is the road's own direction, in increasing s), or 0 for one
// with a face each way along the road. Any other sign for traffic both ways is two entries. roadSigns.ts draws them. What the warnings warn of is laneHazards.ts.
// The Moor's signs at its two cattle grids are on the list too (#1752), so each sign knows where the others stand, though the Moor's own builder draws them.

import { pointAt, BAY_SWING, MOOR_SIDE, type Road } from './roads.ts';
import { blindSummits, shareSigns, tightBends } from './laneHazards.ts';

/** A sign: `s` m along the road, the verge it stands on and the way of travel that reads it, and which of the Moor's cattle grids (0 or 1, in the plan's order) for one of its signs. */
export interface LaneSign { kind: string; s: number; side: number; facing: number; grid?: number }

export const SIGN_KINDS: string[] = ['singleTrack', 'giveWay', 'giveWayAhead', 'passingPlace', 'bendLeft', 'bendRight', 'doubleLeft', 'doubleRight', 'summit', 'chevronLeft', 'chevronRight', 'ford', 'gauge', 'fingerpost', 'grid', 'sheep'];
/** The Moor's among them, which its builder stands (moorPlaces.ts `gridSigns`), and how many m out from a cattle grid each stands, or further where something is in the way there. */
export const MOOR_SIGN_AT = { grid: 24, sheep: 40 };
export const MOOR_SIGNS = Object.keys(MOOR_SIGN_AT);
/** The warning triangles among them. */
export const LANE_WARNINGS: string[] = ['bendLeft', 'bendRight', 'doubleLeft', 'doubleRight', 'summit', 'ford'];

/** m before a hazard its warning stands: the Traffic Signs Manual's (chapter 4, table A-1) for traffic up to 30 mph. Further back, up to `WARN_AT_MOST`, where something is in the way there. */
export const WARN_BEFORE = 45;
export const WARN_AT_MOST = 90;
/** m: how far before a tight bend SLOW is painted, between its sign and the bend. */
export const SLOW_BEFORE = 30;
/** m: a run of blind summits longer than this has another sign part way, as by then the first is forgotten. */
const SUMMITS_AT_MOST = 100;
/** m of bend to a chevron board, about. */
const CHEVRON_EVERY = 17;
/** m short of where a passing place starts to swing out that its sign stands, for the traffic coming to it. */
const BAY_SIGN_BEFORE = 1;
/** m: a passing place's sign stands no further back than this from its middle, and one of the Moor's than this from its grid. */
const BAY_SIGN_AT_MOST = 40;
const MOOR_SIGN_AT_MOST = 80;
/** m from the junction the sign for who comes in off it stands. */
export const JUNCTION_SIGNS = 10;
/** m from the lane's middle that the give-way sign stands for who comes out: a car's length back from the line, clear of the mouth's corner. */
const GIVE_WAY_SIGN_AT = 7;
/** m from the lane's middle that its warning stands, and the most: the 100 yards on its plate back from the line, which is 2.7 m out. */
const GIVE_WAY_AHEAD_AT = [94, 97];
/** m along the road of the point nearest (x, z). */
export function sAlong(road: { samples: Array<{ x: number; z: number; s: number }> }, x: number, z: number): number {
  let best = Infinity;
  let at = 0;
  for (const p of road.samples) {
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < best) [best, at] = [d, p.s];
  }
  return at;
}

/** Something a new sign keeps clear of: `half` m along the road either side of `s`, on the verge `side` or both. */
export interface Taken { s: number; half: number; side?: number }

/**
 * Where a sign for traffic going `way` stands on `side`: the nearest place to `first` m before `s`, and no nearer than that, that nothing in `taken` is at. With
 * nowhere clear by `most` m it is the place with the most room, so a crowded road still has its signs (tests/laneSignPlaces.test.js fails one on the farm's own).
 */
export function standAt(s: number, way: number, side: number, [first, most]: readonly number[], taken: readonly Taken[]): number {
  let [best, room] = [s - way * first, -Infinity];
  for (let back = first; back <= most; back++) {
    const at = s - way * back;
    const clear = Math.min(Infinity, ...taken.filter((t) => t.side === undefined || t.side === side).map((t) => Math.abs(at - t.s) - t.half));
    if (clear >= 0) return at;
    if (clear > room) [best, room] = [at, clear];
  }
  return best;
}

/** The two ends of a hazard as each way of travel meets them: [[way, where it starts], ...]. */
const metFrom = (from: number, to: number): Array<[way: 1 | -1, s: number]> => [[1, from], [-1, to]];

/** SLOW on the road: where its foot is, nearest who reads it, and which way they are going. One on each approach to each tight bend, or run of them that shares a sign. */
export function laneSlows(road: Pick<Road, 'samples' | 'length'>): Array<{ s: number, facing: 1 | -1 }> {
  return shareSigns(tightBends(road)).flatMap((run) => metFrom(run[0].from, run[run.length - 1].to).map(([facing, s]) => ({ s: Math.round(s - facing * SLOW_BEFORE), facing })));
}

/** The signs that don't hang on the ground's shape, in the order they are placed: the ends', the bends' chevrons, the gauge and the fingerpost, which stand where they must, then the passing places' and the Moor's. And what the warnings keep clear of with them there. */
function knownSigns(road: Road, taken: readonly Taken[]): { ends: LaneSign[], fixed: LaneSign[], bays: LaneSign[], moor: LaneSign[], inWay: Taken[] } {
  // At each end of the lane, each on its reader's left: what the entry says to who comes in, and for who goes out the give-way sign at the line and its warning (#1756).
  const ends: LaneSign[] = [[JUNCTION_SIGNS, 1], [road.length - JUNCTION_SIGNS, -1]].map(([s, facing]) => ({ kind: 'singleTrack', s, side: facing, facing }));
  for (const [end, out] of [[0, -1], [road.length, 1]]) {
    ends.push({ kind: 'giveWay', s: end - out * GIVE_WAY_SIGN_AT, side: out, facing: out });
    ends.push({ kind: 'giveWayAhead', s: standAt(end, out, out, GIVE_WAY_AHEAD_AT, taken), side: out, facing: out });
  }
  // Chevrons round the outside of each tight bend, a face to each way of traffic, pointing the way the road goes.
  const fixed: LaneSign[] = tightBends(road).flatMap((b) => {
    const n = Math.max(1, Math.round((b.to - b.from) / CHEVRON_EVERY));
    return Array.from({ length: n }, (_, i) => ({ kind: b.turn > 0 ? 'chevronRight' : 'chevronLeft', s: b.from + ((i + 0.5) / n) * (b.to - b.from), side: b.turn, facing: 0 }));
  });
  if (road.ford) fixed.push({ kind: 'gauge', s: sAlong(road, road.ford.at[0], road.ford.at[1]), side: 1, facing: 0 }); // in the stream itself, on the side it runs away to
  if (road.footpath) fixed.push({ kind: 'fingerpost', s: sAlong(road, road.footpath.at[0], road.footpath.at[1]) - 3, side: footpathSide(road, road.footpath), facing: 1 });
  const room = (sg: LaneSign): Taken => ({ s: sg.s, half: SIGNS_APART, side: sg.side });
  const inWay: Taken[] = [...taken, ...ends.map(room), ...fixed.map(room)];
  const stand = (kind: string, s: number, side: number, facing: number, within: readonly number[], more: Partial<LaneSign> = {}): LaneSign => {
    const sg = { kind, s: standAt(s, facing, side, within, inWay), side, facing, ...more };
    inWay.push(room(sg));
    return sg;
  };
  // A passing place's two, both on its own side, each just before it starts for the way it faces (#1745): the regulations' manual gives them no side.
  const bays = (road.bays ?? []).flatMap((b) => [1, -1].map((facing) => stand('passingPlace', b.s, b.side, facing, [b.length / 2 + BAY_SWING + BAY_SIGN_BEFORE, BAY_SIGN_AT_MOST])));
  // The Moor's, each way out from its grids on the verge across from the common.
  const moor = (road.moor?.grids ?? []).flatMap((g, grid) => [1, -1].flatMap((facing) =>
    Object.entries(MOOR_SIGN_AT).map(([kind, away]) => stand(kind, sAlong(road, g.near[0], g.near[1]), -MOOR_SIDE, facing, [away, MOOR_SIGN_AT_MOST], { grid }))));
  return { ends, fixed, bays, moor, inWay };
}

/** The Moor's signs on the lane, as `laneSigns` has them: they need none of the ground's heights. */
export const moorSigns = (road: Road, taken: readonly Taken[] = []): LaneSign[] => knownSigns(road, taken).moor;

/**
 * Every sign on the road, the Moor's too, none within SIGNS_APART m of another on its verge where there is room. Keeping left, a driver reads the verge on the left of their way: side 1 in laneHedges.js's terms is the left of travel along
 * +s (its offset is (tz, -tx), north when heading east on the map), so a sign for `facing` +1 stands on side 1 and one for -1 on side -1. `heightAt` is the
 * ground's, for the blind summits, and `taken` what the warnings keep clear of.
 */
export function laneSigns(road: Road, heightAt: (x: number, z: number) => number, taken: readonly Taken[] = []): LaneSign[] {
  const { ends: entries, fixed, bays, moor, inWay } = knownSigns(road, taken);
  const out: LaneSign[] = [...entries, ...bays, ...moor, ...fixed];
  // The warnings, each 45 m before what it warns of and clear of every sign before it on its verge.
  const warn = (kind: string, s: number, way: 1 | -1): void => {
    const at = standAt(s, way, way, [WARN_BEFORE, WARN_AT_MOST], inWay);
    out.push({ kind, s: at, side: way, facing: way });
    inWay.push({ s: at, half: SIGNS_APART, side: way });
  };
  for (const run of shareSigns(tightBends(road))) {
    const ends = { 1: run[0], [-1]: run[run.length - 1] };
    for (const [way, s] of metFrom(run[0].from, run[run.length - 1].to)) {
      const right = ends[way].turn * way > 0; // which way the first bend they meet turns
      warn(`${run.length > 1 ? 'double' : 'bend'}${right ? 'Right' : 'Left'}`, s, way);
    }
  }
  if (road.ford) {
    const s = sAlong(road, road.ford.at[0], road.ford.at[1]);
    for (const [way, edge] of metFrom(s - FORD_HALF, s + FORD_HALF)) warn('ford', edge, way);
  }
  // Each way's own runs of blind summits, from the first it meets.
  const summits = blindSummits(road, heightAt);
  for (const way of [1, -1] as const) {
    const met = way > 0 ? summits : [...summits].reverse().map((c) => ({ from: -c.to, to: -c.from }));
    for (const run of shareSigns(met, SUMMITS_AT_MOST)) warn('summit', way * run[0].from, way);
  }
  return out;
}
/** m: how close two signs on one verge stand at the nearest, so neither hides the other. */
export const SIGNS_APART = 5;
/** m: half the ford's concrete bed's length along the road. */
export const FORD_HALF = 6;

/** The ford's concrete bed: the metres along the road it lies between, where the road's own surface stops, or null with no ford. */
export function fordBed(road: Pick<Road, 'ford' | 'samples'>): { from: number, to: number } | null {
  if (!road.ford) return null;
  const s = sAlong(road, road.ford.at[0], road.ford.at[1]);
  return { from: Math.floor(s - FORD_HALF), to: Math.ceil(s + FORD_HALF) };
}

/** The side of the road that is on the outside of the bend at `s`: the side the road turns away from. */
export function outsideOf(road: Pick<Road, 'samples' | 'length'>, s: number): number {
  const a = pointAt(road, Math.max(0, s - 6));
  const b = pointAt(road, Math.min(road.length, s + 6));
  const turn = a.tx * b.tz - a.tz * b.tx; // positive: turning one way (towards -side 1 as sidePoint has it)
  return turn > 0 ? 1 : -1;
}

/** The side the footpath leaves on: the one it heads towards (the hill to the west of the road). */
export function footpathSide(road: Road, footpath = footpathOf(road)): number {
  const p = pointAt(road, sAlong(road, footpath.at[0], footpath.at[1]));
  const dx = footpath.to[0] - footpath.at[0];
  const dz = footpath.to[1] - footpath.at[1];
  return dx * p.tz - dz * p.tx >= 0 ? 1 : -1;
}

/** The road's footpath, where reading it threw before. */
function footpathOf(road: Road): { at: number[]; to: number[] } {
  if (!road.footpath) throw new TypeError(`road ${road.id} has no footpath`);
  return road.footpath;
}

/** The road drains: [{ s, side }] one about every 330 m, alternating sides, clear of the ends, the ford and the passing places. */
export function laneGrates(road: Road, every = 330): Array<{ s: number; side: number }> {
  const ford = road.ford ? sAlong(road, road.ford.at[0], road.ford.at[1]) : -1e9;
  const out: Array<{ s: number; side: number }> = [];
  let side = 1;
  for (let s = every / 2; s < road.length - 30; s += every) {
    if (Math.abs(s - ford) < 20 || road.bays.some((b) => Math.abs(s - b.s) < b.length)) continue;
    out.push({ s, side });
    side = -side;
  }
  return out;
}
