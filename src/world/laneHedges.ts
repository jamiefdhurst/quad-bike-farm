// The hedges along Back Lane (#686). Pure: no Three.js. A hedge runs down each side of the single track at the edge of the verge, closed off at the
// lane's two ends, broken where a gate or the footpath's stile is, and pushed back where a passing place widens the road, so the bay is clear.
// `laneHedgeRuns` says where hedge is and is not, `laneHedgePoint` where it stands at a distance along; props.ts lays blocks along each run.

import { pointAt, bayPush, GATE_HALF, MOOR_SIDE, type Road, type RoadPoint } from './roads.ts';
import { sAlong, footpathSide } from './laneSigns.ts';

export { GATE_HALF, MOOR_SIDE }; // the gate's opening lives with the road, whose ditch is piped under it (#1016), and the common's side with it, for the signs across from it (#1752)

/** m of the road's two ends with no hedge, so the junction with the lane is open. */
export const JUNCTION_OPEN = 9;

/** A break in the hedge: `half` m either side of `s`, on `side` or both. */
export interface HedgeGap { s: number; half: number; side?: number; kind?: string; id?: string; grid?: number }
/** A stretch of hedge on one side, in metres along the road; `posts` says which of its ends is at a gate, whose post it runs into (#1748). */
export interface HedgeRun {
  side: number; from: number; to: number; posts?: { from: boolean; to: boolean };
  /** Hedge grown where there was none (#1760): dealt from a stream of its own, after the numbers the stretch `after` it stands for was dealt are drawn and dropped. */
  grown?: { from: number; to: number };
}
/** The footpath's stile (`laneStile`). */
export interface LaneStile { s: number; side: number; x: number; z: number; yaw: number; hedged: boolean; box: { x: number; y: number; z: number; hx: number; hy: number; hz: number; turn: number } }

/** The point `off` m out from the road's middle on `side` (1 or -1: the side a passing place on that side widens to) at `s` m along. */
export function sidePoint(road: Pick<Road, 'samples' | 'length'>, s: number, side: number, off: number): RoadPoint {
  const p = pointAt(road, s);
  return { x: p.x + p.tz * side * off, z: p.z - p.tx * side * off, tx: p.tx, tz: p.tz };
}

/** How many metres out from the middle the hedge stands on `side` at `s`: the carriageway, the verge, and a passing place's bay where there is one (`bayPush`, which the ditch at its foot follows). */
export function hedgeOffset(road: Pick<Road, 'halfWidth' | 'pavement' | 'verge' | 'bays'>, s: number, side: number): number {
  return road.halfWidth + (road.pavement ?? 0) + (road.verge ?? 0) + bayPush(road, s, side);
}

/**
 * The stretches of hedge down each side: [{ side, from, to }] in metres along the road. `gaps` are { s, half, side? }, a gate or stile `half` m either
 * side of `s` (on one side if `side` is given, else both).
 */
export function laneHedgeRuns(road: Pick<Road, 'length'>, gaps: HedgeGap[] = []): HedgeRun[] {
  const runs: HedgeRun[] = [];
  for (const side of [1, -1]) {
    const cuts = gaps
      .filter((g) => g.side === undefined || g.side === side)
      .map((g) => ({ a: g.s - g.half, b: g.s + g.half, gate: g.kind === 'gate' }))
      .concat([{ a: -1, b: JUNCTION_OPEN, gate: false }, { a: road.length - JUNCTION_OPEN, b: road.length + 1, gate: false }])
      .sort((a, b) => a.a - b.a);
    let at = 0;
    let gate = false; // whether the cut the next run starts from is a gate
    const add = (from: number, to: number, atGate: boolean): void => void runs.push({ side, from, to, ...(gate || atGate ? { posts: { from: gate, to: atGate } } : {}) });
    for (const c of cuts) {
      if (c.a > at) add(at, c.a, c.gate);
      if (c.b > at) [at, gate] = [c.b, c.gate];
    }
    if (at < road.length) add(at, road.length, false);
  }
  for (const g of gaps) if (g.grid && g.side !== undefined) growOver(runs, { s: g.s, half: g.half, side: g.side, grid: g.grid });
  return runs;
}

/**
 * The hedge where a Moor grid's bridle gate used to stand in it (#1760), grown over the old opening from well into the hedge beyond it, and stopped `GRID_HEDGE_BACK` m
 * short of the grid's line (`grid` is which way along the lane that is), so there is room to ride up to the gate in the line. It takes the place of the short stretch there was between
 * the two, whose numbers are still drawn, so every hedge, tree and sign dealt after it stands where it stood.
 */
function growOver(runs: HedgeRun[], g: { s: number; half: number; side: number; grid: number }): void {
  const near = g.s + g.grid * g.half; // the old opening's edge on the grid's side, where the short stretch starts
  const k = runs.findIndex((r) => r.side === g.side && Math.abs((g.grid > 0 ? r.from : r.to) - near) < 1e-6);
  if (k < 0) return;
  const was = runs[k];
  const stop = (g.grid > 0 ? was.to : was.from) - g.grid * GRID_HEDGE_BACK;
  const start = g.s - g.grid * (g.half + GROWN_INTO);
  const atTo = g.grid > 0;
  runs[k] = { side: g.side, from: Math.min(start, stop), to: Math.max(start, stop), posts: { from: !atTo, to: atTo }, grown: { from: was.from, to: was.to } };
}

/** Which side of the road (1 or -1) the point (x, z) is on, near `s` m along it: the sign of its offset across the road there. */
export function sideOf(road: Pick<Road, 'samples' | 'length'>, s: number, x: number, z: number): number {
  const p = pointAt(road, s);
  return (x - p.x) * p.tz - (z - p.z) * p.tx >= 0 ? 1 : -1;
}

/**
 * The hedgerow trees: [{ side, s, scale }] a tree every 35 to 75 m along each side, standing in the hedge, not in a gap, a bay or within `JUNCTION_OPEN` plus
 * 12 m of an end. `random` is a 0..1 source.
 */
export function laneTrees(road: Pick<Road, 'length' | 'bays'>, random: () => number, gaps: HedgeGap[] = []): Array<{ side: number; s: number; scale: number }> {
  const out: Array<{ side: number; s: number; scale: number }> = [];
  for (const side of [1, -1]) {
    for (let s = JUNCTION_OPEN + 12 + random() * 30; s < road.length - JUNCTION_OPEN - 12; s += 35 + random() * 40) {
      if (gaps.some((g) => Math.abs(s - g.s) < g.half + 4 && (g.side === undefined || g.side === side))) continue;
      if (road.bays.some((b) => b.side === side && Math.abs(s - b.s) < b.length / 2 + 3)) continue;
      out.push({ side, s, scale: 1.1 + random() * 0.6 });
    }
  }
  return out;
}

export const FORD_OPEN = 6; // m either side of the ford that the hedges are open, for the stream
export const STILE_HALF = 1.1; // m either side of the stile that the hedge is open
export const STILE_SOLID_HALF = 0.45; // m either side of the hedge line that the stile is solid: its step boards stand out 0.43 m
export const STILE_SOLID_TOP = 1.1; // m above the ground that it is solid to, just over its posts
export const STILE_OWN_HALF = 0.62; // m either side of the stile's middle along the lane that it stands: its posts' outer faces, and a hand (a stile with no hedge beside it; Back Lane has none since #1241)

/**
 * Whether the footpath leaves the lane on the common: on the Moor's side between the cattle grids, where the lane is unfenced. A footpath leaving a road
 * over open-access land has a fingerpost and no stile, as there is no hedge or wall for one to cross (#1241).
 */
function footpathOnCommon(road: Road, footpath: NonNullable<Road['footpath']>): boolean {
  const moor = moorStretch(road);
  const s = sAlong(road, footpath.at[0], footpath.at[1]);
  return !!moor && footpathSide(road, footpath) === MOOR_SIDE && s > moor.from && s < moor.to;
}

/**
 * The footpath's stile (#686), or null with no footpath or where it leaves on the common (`footpathOnCommon`, #1241): where it stands on the hedge line,
 * `yaw` turning its rail (local x) along the lane, whether hedge runs up to it on both sides (`hedged`), and `box`, the one fixed collider that shuts it
 * to anything on wheels (#1017). In a hedge the box spans the whole gap (`STILE_HALF` each way along), so nothing slips by beside the posts; with no
 * hedge beside it it is the stile's own posts and rail (`STILE_OWN_HALF`), so it is no invisible wall. `heightAt` lifts the box from just under the
 * lowest ground beneath it to `STILE_SOLID_TOP` over the highest.
 */
export function laneStile(road: Road, heightAt: (x: number, z: number) => number = () => 0): LaneStile | null {
  if (!road.footpath || footpathOnCommon(road, road.footpath)) return null;
  const s = sAlong(road, road.footpath.at[0], road.footpath.at[1]);
  const side = footpathSide(road, road.footpath);
  const p = sidePoint(road, s, side, hedgeOffset(road, s, side));
  const yaw = Math.atan2(-p.tz, p.tx);
  const runs = laneHedgeRuns(road, laneGaps(road)).filter((r) => r.side === side);
  const hedged = runs.some((r) => Math.abs(r.to - (s - STILE_HALF)) < 0.05) && runs.some((r) => Math.abs(r.from - (s + STILE_HALF)) < 0.05);
  const half = hedged ? STILE_HALF : STILE_OWN_HALF;
  const ys: number[] = [];
  for (const a of [-half, half]) {
    for (const c of [-STILE_SOLID_HALF, STILE_SOLID_HALF]) ys.push(heightAt(p.x + p.tx * a + p.tz * side * c, p.z + p.tz * a - p.tx * side * c));
  }
  const lo = Math.min(...ys) - 0.2;
  const hi = Math.max(...ys) + STILE_SOLID_TOP;
  return { s, side, x: p.x, z: p.z, yaw, hedged, box: { x: p.x, y: (lo + hi) / 2, z: p.z, hx: half, hy: (hi - lo) / 2, hz: STILE_SOLID_HALF, turn: yaw } };
}

/** How far along the road (m) the point (x, z) is nearest: a walk of the samples, run once for each of a few gates. */
function nearestS(road: Pick<Road, 'samples'>, x: number, z: number): number {
  let best = Infinity;
  let at = 0;
  for (const p of road.samples) {
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < best) [best, at] = [d, p.s];
  }
  return at;
}

/** Where the lane's gates are and which side they are on: [{ id, s, side }], from the road's `gates` (the farm's gateway each stands across from), as the road keeps them for its ditch (`gateAt`). */
export function laneGates(road: Pick<Road, 'gates' | 'gateAt'>): Array<{ id: string; s: number; side: number }> {
  return (road.gates ?? []).map((g, i) => ({ id: g.id, s: road.gateAt[i].s, side: road.gateAt[i].side }));
}

export const BRIDLE_GATE_OFFSET = 3.2; // m along the lane from a cattle grid to where its bridle gate stood in the hedge, until it was hung in the grid's line (#1760)
export const BRIDLE_HALF = 0.85; // m either side of that place the hedge was open, now grown over
export const GRID_HEDGE_BACK = 2.2; // m the hedge on the common's side stops short of a grid's line, the room to ride up to the gate in it: a post-and-rail run closes it (moorPlaces.ts)
const GROWN_INTO = 2.6; // m the grown stretch runs on into the hedge beyond the old opening, whose own last leaves stop up to a block short of it

/** Where the lane crosses the common: { from, to } m along it, from the first cattle grid to the second, or null with no grids. */
export function moorStretch(road: Pick<Road, 'moor' | 'samples'>): { from: number; to: number } | null {
  const grids = road.moor?.grids;
  if (!grids || grids.length < 2) return null;
  const [a, b] = grids.map((g) => nearestS(road, g.near[0], g.near[1])).sort((x, y) => x - y);
  return { from: a, to: b };
}

/**
 * The hedge's gaps: the gates, the ford, the footpath's stile where the footpath leaves through a hedge (none where it leaves on the common, #1241), and the
 * common's open side. `kind` names each (gate, ford, stile, common, grown over: where a grid's bridle gate stood in the hedge until #1760, no opening now, but kept as
 * one for the dealing of the hedge and its trees).
 */
export function laneGaps(road: Road): HedgeGap[] {
  const gaps: HedgeGap[] = laneGates(road).map((g) => ({ s: g.s, half: GATE_HALF, side: g.side, kind: 'gate', id: g.id }));
  if (road.ford) gaps.push({ s: sAlong(road, road.ford.at[0], road.ford.at[1]), half: FORD_OPEN, kind: 'ford' }); // the stream runs through the hedge line on both sides
  if (road.footpath && !footpathOnCommon(road, road.footpath)) gaps.push({ s: sAlong(road, road.footpath.at[0], road.footpath.at[1]), half: STILE_HALF, side: footpathSide(road, road.footpath), kind: 'stile' });
  const moor = moorStretch(road);
  if (moor) {
    gaps.push({ s: (moor.from + moor.to) / 2, half: (moor.to - moor.from) / 2, side: MOOR_SIDE, kind: 'common' }); // the common's side is open between the grids (#713)
    for (const [s, grid] of [[moor.from - BRIDLE_GATE_OFFSET, 1], [moor.to + BRIDLE_GATE_OFFSET, -1]]) gaps.push({ s, half: BRIDLE_HALF, side: MOOR_SIDE, kind: 'grown over', grid });
  }
  return gaps;
}
