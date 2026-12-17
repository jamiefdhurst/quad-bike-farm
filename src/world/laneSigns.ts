// Where the signs along Back Lane stand (#686). Pure: no Three.js. Each is { kind, s, side, facing }: `s` m along the road, `side` 1 or -1 the verge it
// stands on (as laneHedges.js's), and `facing` +1 or -1 the way of travel that reads it (+1 is the road's own direction, in increasing s), or 0 for a sign
// that faces across the road and is read from either way. A sign for
// traffic both ways is two entries. roadSigns.js draws them.

import { pointAt, type Road } from './roads.ts';

/** A sign: `s` m along the road, the verge it stands on and the way of travel that reads it. */
export interface LaneSign { kind: string; s: number; side: number; facing: number }

export const SIGN_KINDS: string[] = ['singleTrack', 'nationalLimit', 'passingPlace', 'bends', 'chevron', 'ford', 'gauge', 'fingerpost'];

/** m before a hazard its warning stands, and from the junction the junction's signs. */
export const WARN_BEFORE = 55;
export const JUNCTION_SIGNS = 8;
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

/**
 * Every sign on the road. Keeping left, a driver reads the verge on the left of their way: side 1 in laneHedges.js's terms is the left of travel along
 * +s (its offset is (tz, -tx), north when heading east on the map), so a sign for `facing` +1 stands on side 1 and one for -1 on side -1.
 */
export function laneSigns(road: Road): LaneSign[] {
  const out: LaneSign[] = [];
  const left = (facing: number): number => facing;
  // At each end of the lane: what the entry says, standing on the left of the way in.
  for (const [s, facing] of [[JUNCTION_SIGNS, 1], [road.length - JUNCTION_SIGNS, -1]] satisfies number[][]) {
    for (const kind of ['singleTrack', 'nationalLimit']) out.push({ kind, s: s + (kind === 'nationalLimit' ? -facing * 3 : 0), side: left(facing), facing });
  }
  for (const b of road.bays ?? []) {
    out.push({ kind: 'passingPlace', s: b.s, side: b.side, facing: 1 }, { kind: 'passingPlace', s: b.s, side: b.side, facing: -1 });
  }
  const hairpins = (road.hairpins ?? []).map(([x, z]) => sAlong(road, x, z));
  if (hairpins.length) {
    out.push({ kind: 'bends', s: Math.min(...hairpins) - WARN_BEFORE, side: left(1), facing: 1 }, { kind: 'bends', s: Math.max(...hairpins) + WARN_BEFORE, side: left(-1), facing: -1 });
    for (const s of hairpins) for (const d of [-9, 0, 9]) out.push({ kind: 'chevron', s: s + d, side: outsideOf(road, s + d), facing: 0 }); // across the road, to be read from either way
  }
  if (road.ford) {
    const s = sAlong(road, road.ford.at[0], road.ford.at[1]);
    out.push({ kind: 'ford', s: s - road.ford.reach - 8, side: left(1), facing: 1 }, { kind: 'ford', s: s + road.ford.reach + 8, side: left(-1), facing: -1 });
    out.push({ kind: 'gauge', s: s - 4, side: 1, facing: 0 }); // at the ford's edge, its numbers across the road
  }
  if (road.footpath) out.push({ kind: 'fingerpost', s: sAlong(road, road.footpath.at[0], road.footpath.at[1]) - 3, side: footpathSide(road, road.footpath), facing: 1 });
  return out;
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
