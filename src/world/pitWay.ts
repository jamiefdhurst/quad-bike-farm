// The way up the Old Pit's climb wall (#1591), pure: the ramp from the floor to the lip between the climb's flags, level across, and the haul roads
// finished short of it. The bowl alone leaves a narrow spur there: the buttresses' short walls let the floor in close on both sides of the line, and
// the roads, which end under the climb's foot, cut what was left of it into a step. quarry.ts shapes the ground with this, and only within the way.

type Along = { x: number; z: number; t: number; at: number; a: number; s: number };

export const WAY = {
  flat: 10, // m of level floor from the START flags to the foot of the ramp, the last of the run-up
  foot: 8.5, // m the foot takes to ease from the floor into the steady face
  crest: 4, // m the top takes to ease over
  over: 4, // m past the lip that it ends, short of the FINISH flags: the edge is cut back for it, as a shorter wall is too steep for most of the quads
  verge: 1, // m level beyond the gates' width each side, where the flags stand
  neck: 0.7, // m of that verge it gives up by the lip, to pass between the ends of the fence without moving them
  batter: 1, // m its sides fall (or rise, where it is cut into the bank) for each metre out: loose gravel's slope, a little steep
  soft: 0.8, // m the sides' edges are rounded over
  behind: 6, // m behind the START flags it reaches: floor already, so there is nothing to join there
  roadClear: 2, // m from the foot of its sides that the middle of a haul road finishes
  heapsClear: 4.2, // m a road's end keeps off the foot of a heap
  steepenFrom: 0.5, // how far down (0..1) a road starts to fall faster, to reach the floor by its new end,
  steepenBy: 1.5, // or from higher up where that would make it more than this many times as steep
};

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** The climb's way: how far below the pit's level it is, by the metres from the START flags. */
export interface ClimbWay {
  /** The steady face's angle, in radians. */
  angle: number;
  /** Metres from START to where the top has eased level. */
  end: number;
  /** The way's depth below the pit's level, `d` metres up the line from START. */
  cutAt(d: number): number;
  /** How far the point at `d` and `o` is outside the foot of the way's sides, standing on the floor: less than 0 on them. */
  outside(d: number, o: number): number;
  /** The ground at `d` along the line and `o` across it, given `out`, the ground without the way, and `way`, the way's own height there. */
  join(out: number, way: number, d: number, o: number): number;
}

/**
 * The way up a wall `depth` deep whose lip is `lip` metres up the line from START, between gates `gateHalf` either side: the floor, a foot whose slope
 * grows evenly (so no stretch of it kicks), one steady face, and a crest eased over the lip. The face is as steep as that leaves it, which halving finds.
 */
export function climbWay({ depth, lip, gateHalf }: { depth: number; lip: number; gateHalf: number }): ClimbWay {
  const end = lip + WAY.over;
  const steady = end - WAY.flat - WAY.foot - WAY.crest;
  const eased = (len: number, angle: number, x: number): number => (-len / angle) * Math.log(Math.cos((angle * x) / len)); // the rise of a slope whose angle grows evenly to `angle`, `x` m into its `len`
  let lo = 0.01;
  let hi = 1.5;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (eased(WAY.foot, mid, WAY.foot) + Math.tan(mid) * steady + eased(WAY.crest, mid, WAY.crest) < depth) lo = mid;
    else hi = mid;
  }
  const angle = (lo + hi) / 2;
  const footRise = eased(WAY.foot, angle, WAY.foot);
  const halfAt = (d: number): number => gateHalf + WAY.verge - WAY.neck * clamp01((d - (end - 9)) / 4);
  const cutAt = (d: number): number => {
    if (d <= WAY.flat) return depth;
    if (d >= end) return 0;
    if (d > end - WAY.crest) return eased(WAY.crest, angle, end - d);
    const up = d - WAY.flat;
    return depth - (up < WAY.foot ? eased(WAY.foot, angle, up) : footRise + Math.tan(angle) * (up - WAY.foot));
  };
  return {
    angle,
    end,
    cutAt,
    outside: (d, o) => Math.abs(o) - halfAt(d) - (depth - cutAt(d)) / WAY.batter,
    join(out, way, d, o) {
      if (d < -WAY.behind) return out;
      const beyond = Math.abs(o) - halfAt(d);
      if (beyond <= 0) return way;
      const gap = out - way;
      const side = WAY.batter * beyond;
      // Past the level: whichever is nearer the way, the ground as it lies or the way's own side, the edge where they meet rounded off.
      const k = Math.min(WAY.soft, side);
      const over = Math.abs(gap) - side;
      if (over <= -k) return out;
      const near = over >= k ? side : Math.abs(gap) - (over + k) ** 2 / (4 * k);
      return way + Math.sign(gap) * near;
    },
  };
}

/**
 * A haul road down the wall (`pts`, lip to floor) finished before the climb's way: cut where it comes within `WAY.roadClear` of the foot of the
 * way's sides (`outside` gives a point's metres from it), or a little sooner to be clear of a heap, and its lower half a little steeper to be on the floor by then. It keeps to its
 * line: only its end and its depth change.
 */
export function endShortOfWay<P extends Along>(pts: P[], outside: (p: { x: number; z: number }) => number, heaps: Array<{ x: number; z: number; r: number }>): P[] {
  let i = pts.findIndex((p) => p.t > 0.5 && outside(p) < WAY.roadClear);
  const b = pts[i];
  const a = pts[i - 1];
  if (!a || !b) return pts;
  const k = clamp01((outside(a) - WAY.roadClear) / (outside(a) - outside(b)));
  const mix = (u: number, v: number): number => u + (v - u) * k;
  let last = { ...b, x: mix(a.x, b.x), z: mix(a.z, b.z), t: mix(a.t, b.t), at: mix(a.at, b.at), a: mix(a.a, b.a), s: mix(a.s, b.s) };
  const blocked = (p: P): boolean => heaps.some((h) => Math.hypot(h.x - p.x, h.z - p.z) < h.r + WAY.heapsClear);
  for (let back = pts[i - 1]; back && back.t > 0.6 && blocked(last); back = pts[--i - 1]) last = back;
  const by = WAY.steepenBy;
  const from = Math.max(0, Math.min(WAY.steepenFrom, (by * last.t - 1) / (by - 1)));
  return [...pts.slice(0, i).filter((p) => p !== last), last].map((p) => (p.t <= from ? p : { ...p, t: from + ((p.t - from) * (1 - from)) / (last.t - from) }));
}
