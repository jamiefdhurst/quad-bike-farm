// The footway beside the lane (#1520), as numbers: its stations along the lane's edge, how it drops to the road at an end, and how far a place is from it. The
// length past the lane's houses is one straight run laid here; the one round the garage's corner is made of the same stations (garageCorner.ts). There is no
// room for it over the bridge, so each length ends in a dropped kerb and a little gravel beside the bridge's pier. Pure: no Three.js, no DOM.

import type { Bounds } from './polygons.ts';

type Pt = [number, number];

/** A place along a footway: its kerb's foot by the road, its back edge, and how far its top stands over the ground (dropped where it meets a road or a ramp). */
export interface FootwayStation { kerb: Pt; back: Pt; lift: number }

/** m: how high a footway stands over the ground, with its kerb and dropped, and how long it takes to drop at the bridge. */
export const FOOTWAY = { lift: 0.16, dropped: 0.08, drop: 1.6 };

const smooth = (t: number): number => t * t * (3 - 2 * t);
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** The places from `a` to `b`, about a metre apart, both ends in. */
export const paces = (a: number, b: number): number[] => {
  const all = Math.max(1, Math.round(b - a));
  return Array.from({ length: all + 1 }, (_, i) => mix(a, b, i / all));
};
/** Down (or up) from `a` to `b`: a dropped kerb's slope in quarters, each [place, lift]. */
export const kerbSlope = (a: number, b: number, from: number, to: number): Array<[number, number]> => [0, 0.25, 0.5, 0.75, 1].map((t) => [mix(a, b, t), mix(from, to, smooth(t))]);

/** m from (x, z) to a convex shape given by its corners, 0 inside it. */
export function awayFrom(q: readonly Pt[], x: number, z: number): number {
  let best = Infinity;
  let [pos, neg] = [false, false];
  q.forEach(([ax, az], i) => {
    const [bx, bz] = q[(i + 1) % q.length];
    const [dx, dz] = [bx - ax, bz - az];
    const L2 = dx * dx + dz * dz;
    if (L2 < 1e-9) return;
    const side = dx * (z - az) - dz * (x - ax);
    if (side > 0) pos = true;
    if (side < 0) neg = true;
    const t = clamp01(((x - ax) * dx + (z - az) * dz) / L2);
    best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
  });
  return pos && neg ? best : 0;
}

/** The footway along the lane past its houses: its run from north to south, dropped at both ends, the box it is in, and m from a place to it (0 on it, Infinity well away). */
export interface LaneFootway { run: FootwayStation[]; box: Bounds; away(x: number, z: number): number }

/** The straight footway that fills `r`, its kerb on the rectangle's west side, against the lane. */
export function laneFootway(r: Bounds): LaneFootway {
  const { lift, dropped, drop } = FOOTWAY;
  const at = (z: number, l: number): FootwayStation => ({ kerb: [r.minX, z], back: [r.maxX, z], lift: l });
  const run = [
    ...kerbSlope(r.minZ, r.minZ + drop, dropped, lift).map(([z, l]) => at(z, l)),
    ...paces(r.minZ + drop, r.maxZ - drop).slice(1).map((z) => at(z, lift)),
    ...kerbSlope(r.maxZ - drop, r.maxZ, lift, dropped).slice(1).map(([z, l]) => at(z, l)),
  ];
  const away = (x: number, z: number): number => {
    const d = Math.hypot(Math.max(r.minX - x, 0, x - r.maxX), Math.max(r.minZ - z, 0, z - r.maxZ));
    return d > 2 ? Infinity : d;
  };
  return { run, box: r, away };
}
