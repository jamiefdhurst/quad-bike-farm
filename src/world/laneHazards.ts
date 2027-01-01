// What a lane's warning signs warn of (#1652, #1653), found from the road itself: its tight bends, from how it curves, and its blind summits, from how it
// climbs and falls. Pure: no Three.js. laneSigns.ts stands the signs for them. The sizes are the Traffic Signs Manual's (chapter 4, 2018) for traffic at
// 21 to 30 mph, which is what a single track between hedges lets anything do, whatever its speed limit.

import { pointAt, type Road } from './roads.ts';

type Line = Pick<Road, 'samples' | 'length'>;

/** m: a bend tighter than this is a tight one: what a car at 30 mph takes at 0.3 g, about as hard as anyone corners on purpose. */
export const TIGHT_RADIUS = 60;
/** m either side of a point its curve is measured over, so a kink between two of the road's samples is not a bend. */
const CURVE_OVER = 6;
/** m: two hazards closer than this, from the end of one to the start of the next, share a sign (the manual's table 3-1, up to 30 mph). */
export const SHARE_WITHIN = 100;

/** A tight bend: where along the road it starts and ends, which way it turns for who travels in increasing s (1 right, -1 left), and its tightest radius in metres. */
export interface TightBend { from: number; to: number; turn: 1 | -1; radius: number }

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const heading = (road: Line, s: number): number => {
  const p = pointAt(road, s);
  return Math.atan2(p.tz, p.tx);
};

/** Every tight bend on the road, in order along it. */
export function tightBends(road: Line): TightBend[] {
  const out: TightBend[] = [];
  let open: TightBend | null = null;
  for (let s = CURVE_OVER; s <= road.length - CURVE_OVER; s += 1) {
    const turned = wrap(heading(road, s + CURVE_OVER) - heading(road, s - CURVE_OVER));
    const radius = (2 * CURVE_OVER) / Math.max(1e-9, Math.abs(turned));
    const turn = turned > 0 ? 1 : -1;
    if (radius >= TIGHT_RADIUS) open = null;
    else if (open && open.turn === turn) {
      open.to = s;
      open.radius = Math.min(open.radius, radius);
    } else out.push((open = { from: s, to: s, turn, radius }));
  }
  return out;
}

/** m: the eye of who is driving, over the road. */
export const EYE = 1.2;
/** m ahead the road should be seen: what stopping from 20 mph takes (Manual for Streets, table 7.1). */
export const SEE_AHEAD = 25;
/** m the road there has to lie under the line of sight to count as out of it: the height of the low object the design of a road's summits is worked out for, so a ripple in the ground is not a summit. */
export const LOST_BY = 0.5;

/** A blind summit: the metres along the road between which the crest that hides the road beyond lies. */
export interface BlindSummit { from: number; to: number }

/** Every blind summit on the road, in order along it: each place whose crest hides the road `SEE_AHEAD` m ahead from a driver coming up to it, either way. */
export function blindSummits(road: Line, heightAt: (x: number, z: number) => number): BlindSummit[] {
  const n = Math.floor(road.length);
  const y = Array.from({ length: n + 1 }, (_, s) => {
    const p = pointAt(road, s);
    return heightAt(p.x, p.z);
  });
  const crests = new Set<number>();
  for (const way of [1, -1]) {
    for (let s = 0; s <= n; s++) {
      const there = s + way * SEE_AHEAD;
      if (there < 0 || there > n) continue;
      const eye = y[s] + EYE;
      let [steepest, at] = [-Infinity, s];
      for (let d = 1; d < SEE_AHEAD; d++) {
        const slope = (y[s + way * d] - eye) / d;
        if (slope > steepest) [steepest, at] = [slope, s + way * d];
      }
      if (eye + steepest * SEE_AHEAD - y[there] > LOST_BY) crests.add(at);
    }
  }
  const out: BlindSummit[] = [];
  for (const s of [...crests].sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && s - last.to <= SEE_AHEAD / 2) last.to = s;
    else out.push({ from: s, to: s });
  }
  return out;
}

/** Hazards that share a sign: each run of them in which the next starts within `SHARE_WITHIN` m of the end of the one before, no run longer than `atMost` m. */
export function shareSigns<T extends { from: number, to: number }>(hazards: readonly T[], atMost = Infinity): T[][] {
  const out: T[][] = [];
  for (const h of hazards) {
    const run = out[out.length - 1];
    if (run && h.from - run[run.length - 1].to < SHARE_WITHIN && h.to - run[0].from <= atMost) run.push(h);
    else out.push([h]);
  }
  return out;
}
