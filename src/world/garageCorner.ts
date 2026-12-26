// The garage's corner of the village (#1520), where the lane meets the street: the one flat level its floor, its MOT bay and the whole forecourt stand on,
// the ramps in off the lane and out onto the street, the walls that hold the land up beside the slab, and the footway from the lane's bridge round the
// corner to the street's own pavement. Pure: no Three.js, no DOM. village.ts asks it for the ground and the hard standing; garageCornerProps.ts draws it.

import type { Bounds } from './polygons.ts';
import type { RoadSample } from './roads.ts';
import type { WallSide } from './wallLay.ts';

type GroundAt = (x: number, z: number) => number;
type Pt = [number, number];

/** A ramp between the forecourt and a road: the rectangle it runs over, from the road's edge to the slab, and how far its dropped `kerb` runs along the road. */
export interface Ramp extends Bounds { kerb: Bounds }

/** What the garage's corner is laid from (`layout.village.garage`, layout.ts `VILLAGE_PLAN`). */
export interface CornerGarage {
  halfX: number; halfZ: number; x: number; z: number;
  forecourt: Bounds;
  level: { x: number, z: number };
  wayIn: Ramp;
  wayOut: Ramp;
  footway: Bounds;
}

/** The street the footway turns into, as far as its mouth: its samples, half its width, its pavement's, and how much wider its tarmac is at sample `i`. */
export interface CornerStreet { road: readonly RoadSample[]; half: number; pavement: number; flareAt(i: number): number; from: number }

/** A place along the footway: its kerb's foot by the road, its back edge, and how far its top stands over the ground (dropped where it meets a road or a ramp). */
export interface FootwayStation { kerb: Pt; back: Pt; lift: number }

/** m: how the level eases into the land round it. West, and south as far as the way out, it is a step a wall stands in; east and north a bank of grass, done by the car park and the brook. */
const EASE = { west: 0.7, south: 1, east: 4.5, north: 4.2, southEast: 4 }; // (`southEast`: past the way out, where no wall holds it)
/** m the level runs past the slab: 0.4 west and 0.6 south to the metre the wall stands in, 1.4 east, under the garage's gully; and how far inside the garage's back wall the bank starts, so its walls go down to it. */
const PAST = { west: 0.4, south: 0.6, east: 1.4, back: 0.8 };
const RAMP_EASE = { in: 1.5, out: 1 }; // m a ramp's sides take to run out into the ground beside it
const OUT_SPLAY = 0.1; // m the way out runs past the slab's side by at the pavement, towards the A-road
const CORNER = 1.2; // m the footway's kerb is cut back from the corner of the lane and the street
/** m: how high the footway stands over the ground, with its kerb and dropped, and how long it takes to drop at the bridge. */
export const FOOTWAY = { lift: 0.16, dropped: 0.08, drop: 1.6 };
/** The walls beside the slab (#1533 carries them on all round): how thick, how far they stand over the footway's side, and how far down past it, to the slab's own ground. */
export const CORNER_WALL = { thick: 0.5, high: 0.5, sink: 1.15, piece: 2.6 };

const smooth = (t: number): number => t * t * (3 - 2 * t);
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const outside = (r: Bounds, x: number, z: number): number => Math.hypot(Math.max(r.minX - x, 0, x - r.maxX), Math.max(r.minZ - z, 0, z - r.maxZ));

/** A garage with everything its corner is laid from, or null: a farm's garage without a forecourt of its own has none of it. */
export function cornerOf(g: Partial<CornerGarage> & Pick<CornerGarage, 'x' | 'z' | 'halfX' | 'halfZ'>): CornerGarage | null {
  const { forecourt, level, wayIn, wayOut, footway, x, z, halfX, halfZ } = g;
  return forecourt && level && wayIn && wayOut && footway ? { x, z, halfX, halfZ, forecourt, level, wayIn, wayOut, footway } : null;
}

export interface GarageCorner {
  /** The level's rectangle, and the box that holds all the ground it changes. */
  flat: Bounds;
  box: Bounds;
  levelOf(ground: GroundAt): number;
  /** The ground at (x, z), `h` before the garage was laid out there (`ground` is the land's own lie). */
  laid(x: number, z: number, h: number, ground: GroundAt): number;
  /** The footway in three runs: from the bridge to the way in, from there round the corner to the way out, and from that to the street's pavement. */
  footway: FootwayStation[][];
  footwayBox: Bounds;
  /** m from (x, z) to the footway, 0 on it. */
  footwayAway(x: number, z: number): number;
  /** The tarmac between the street's square corner and the footway's rounded one: a fan from the corner. */
  cornerTarmac: { corner: Pt, round: Pt[] };
  /** The way in's concrete from the lane's edge to the slab, and the way out's from the slab to the street's. */
  apronIn: Bounds;
  apronOut: Bounds;
  /** The two walls the step beside the slab needs, how high each stands over the footway, and the footway's back edge (`foot`) beside a place along it. */
  walls: Array<{ sides: WallSide[], high: number, foot(x: number, z: number): Pt }>;
  /** The way out's concrete at `z`: from x to x, splayed towards the A-road up to the pavement, which stands aside for it no further than its own dropped kerb. */
  outAcross(z: number): Pt;
  /** The z of that pavement's back edge there. */
  pavedZ: number;
}

/** The garage's corner, from the layout's `garage` and the `street` it stands on. */
export function garageCorner(g: CornerGarage, street: CornerStreet): GarageCorner {
  const fc = g.forecourt;
  const flat: Bounds = { minX: fc.minX - PAST.west, maxX: fc.maxX + PAST.east, minZ: g.z - g.halfZ + PAST.back, maxZ: fc.maxZ + PAST.south };
  const { wayIn, wayOut } = g;
  const box: Bounds = { minX: wayIn.minX, maxX: flat.maxX + EASE.east, minZ: flat.minZ - EASE.north, maxZ: wayOut.maxZ };
  const levelOf = (ground: GroundAt): number => ground(g.level.x, g.level.z);

  /**
   * The ground at (x, z), `h` before the garage was laid out there: level under it and its forecourt, banked or stepped into the land round it, with a
   * ramp up to the lane and one up to the street. `ground` is the land's own lie.
   */
  function laid(x: number, z: number, h: number, ground: GroundAt): number {
    if (x <= box.minX || x >= box.maxX || z <= box.minZ || z >= box.maxZ) return h;
    const L = levelOf(ground);
    const dx = x < flat.minX ? (flat.minX - x) / EASE.west : Math.max(0, x - flat.maxX) / EASE.east;
    const dz = z < flat.minZ ? (flat.minZ - z) / EASE.north : Math.max(0, z - flat.maxZ) / mix(EASE.south, EASE.southEast, clamp01((x - wayOut.minX) / (fc.maxX - wayOut.minX)));
    let y = mix(h, L, 1 - smooth(clamp01(Math.hypot(dx, dz))));
    if (x < wayIn.maxX) {
      const w = 1 - smooth(clamp01(Math.max(wayIn.minZ - z, 0, z - wayIn.maxZ) / RAMP_EASE.in));
      if (w > 0) y = mix(y, mix(L, ground(wayIn.minX, z), (wayIn.maxX - x) / (wayIn.maxX - wayIn.minX)), w);
    }
    if (z > wayOut.minZ) {
      const t = (z - wayOut.minZ) / (wayOut.maxZ - wayOut.minZ);
      const [from, to] = [mix(wayOut.minX, wayOut.kerb.minX, t), mix(fc.maxX, wayOut.kerb.maxX, t)];
      const w = 1 - smooth(clamp01(Math.max(from - x, 0, x - to) / RAMP_EASE.out));
      if (w > 0) y = mix(y, mix(L, ground(x, wayOut.maxZ), t), w);
    }
    return y;
  }

  // The kerb: down the lane's edge, round the corner and along the edge of the street's tarmac, which is laid straight between its samples.
  const edge = street.road.map((p, i): Pt => { const o = street.half + street.flareAt(i); return [p.x + p.tz * o, p.z - p.tx * o]; });
  const back = street.road.map((p, i): Pt => { const o = street.half + street.flareAt(i) + street.pavement; return [p.x + p.tz * o, p.z - p.tx * o]; });
  /** The z of a line of points at `x`. */
  const lineAt = (line: readonly Pt[], x: number): number => {
    const i = Math.max(1, line.findIndex((p) => p[0] >= x));
    const [a, b] = [line[i - 1], line[i]];
    return mix(a[1], b[1], (x - a[0]) / (b[0] - a[0]));
  };
  const laneX = g.footway.minX;
  const backX = g.footway.maxX;
  const cornerZ = lineAt(edge, laneX);
  const inner: Pt = [backX, lineAt(back, backX)]; // where its back edge turns the corner
  const onLane = (z: number, lift: number): FootwayStation => ({ kerb: [laneX, z], back: [backX, Math.min(z, inner[1])], lift });
  const onStreet = (x: number, lift: number): FootwayStation => ({ kerb: [x, lineAt(edge, x)], back: x < backX ? inner : [x, Math.max(inner[1], lineAt(back, x))], lift });
  const steps = (a: number, b: number): number[] => Array.from({ length: Math.max(1, Math.round(b - a)) + 1 }, (_, i, all = Math.max(1, Math.round(b - a))) => mix(a, b, i / all));
  const { lift, dropped, drop } = FOOTWAY;
  /** Down (or up) from `a` to `b`: the dropped kerb's slope in quarters. */
  const slope = (a: number, b: number, from: number, to: number): Array<[number, number]> => [0, 0.25, 0.5, 0.75, 1].map((t) => [mix(a, b, t), mix(from, to, smooth(t))]);
  const bend: FootwayStation[] = Array.from({ length: 7 }, (_, i) => {
    const t = i / 6;
    const end: Pt = [laneX + CORNER, lineAt(edge, laneX + CORNER)];
    const at = (k: 0 | 1): number => (1 - t) ** 2 * [laneX, cornerZ - CORNER][k] + 2 * t * (1 - t) * [laneX, cornerZ][k] + t * t * end[k];
    return { kerb: [at(0), at(1)], back: inner, lift };
  });
  const [inK, outK] = [wayIn.kerb, wayOut.kerb];
  const joinX = street.road[street.from].x;
  /** The footway in three runs: from the bridge to the way in, from there round the corner to the way out, and from that to the street's pavement. */
  const footway: FootwayStation[][] = [
    [...slope(g.footway.minZ, g.footway.minZ + drop, dropped, lift).map(([z, l]) => onLane(z, l)), ...steps(g.footway.minZ + drop, inK.minZ).slice(1).map((z) => onLane(z, lift)),
      ...slope(inK.minZ, wayIn.minZ, lift, dropped).slice(1).map(([z, l]) => onLane(z, l))],
    [...slope(wayIn.maxZ, inK.maxZ, dropped, lift).map(([z, l]) => onLane(z, l)), ...steps(inK.maxZ, cornerZ - CORNER).slice(1, -1).map((z) => onLane(z, lift)), ...bend,
      ...steps(laneX + CORNER, outK.minX).slice(1).map((x) => onStreet(x, lift)), ...slope(outK.minX, wayOut.minX, lift, dropped).slice(1).map(([x, l]) => onStreet(x, l))],
    [...slope(wayOut.maxX, outK.maxX, dropped, lift).map(([x, l]) => onStreet(x, l)), ...steps(outK.maxX, joinX).slice(1, -1).map((x) => onStreet(x, lift)), { kerb: edge[street.from], back: back[street.from], lift }],
  ];
  /** The tarmac between the street's square corner and the footway's rounded one: a fan from the corner. */
  const cornerTarmac: GarageCorner['cornerTarmac'] = { corner: [laneX, cornerZ], round: bend.map((s) => s.kerb) };
  const quads = footway.flatMap((run) => run.slice(1).map((s, i): Pt[] => [run[i].kerb, run[i].back, s.back, s.kerb]));
  const footwayBox: Bounds = { minX: laneX, maxX: joinX, minZ: g.footway.minZ, maxZ: Math.max(...quads.flat().map((p) => p[1])) };

  // The way in's concrete from the lane's edge to the slab, and the way out's from the slab to the street's.
  const apronIn: Bounds = { minX: wayIn.minX, maxX: fc.minX, minZ: wayIn.minZ, maxZ: wayIn.maxZ };
  const apronOut: Bounds = { minX: wayOut.minX, maxX: wayOut.maxX, minZ: fc.maxZ, maxZ: wayOut.maxZ };

  // The two walls the step needs: beside the way in's slab to the corner, and along the south to the way out's bank, each in the metre the ground falls in.
  const wallX = flat.minX - 0.32;
  const wallZ = flat.maxZ + 0.34;
  const walls: GarageCorner['walls'] = [
    { sides: [{ from: [wallX, wayIn.kerb.maxZ + 0.1], to: [wallX, wallZ + CORNER_WALL.thick / 2 + 0.02] }], high: CORNER_WALL.high, foot: (_x, z) => [backX, Math.min(z, inner[1])] },
    { sides: [{ from: [wallX, wallZ], to: [wayOut.kerb.minX + 0.2, wallZ] }], high: CORNER_WALL.high - 0.02, foot: (x) => [Math.max(x, backX), lineAt(back, Math.max(x, backX))] }, // 2 cm lower, so the copings never lie in one plane at the corner
  ];

  /** m from (x, z) to the footway, 0 on it. */
  function footwayAway(x: number, z: number): number {
    if (outside(footwayBox, x, z) > 2) return Infinity;
    let best = Infinity;
    for (const q of quads) best = Math.min(best, awayFrom(q, x, z));
    return best;
  }

  return {
    flat, box, levelOf, laid, footway, footwayBox, footwayAway, cornerTarmac, apronIn, apronOut, walls,
    outAcross: (z: number): Pt => {
      const paved = lineAt(back, wayOut.maxX);
      return [wayOut.minX, z > paved ? wayOut.maxX : fc.maxX + OUT_SPLAY * clamp01((z - fc.maxZ) / (paved - fc.maxZ))];
    },
    pavedZ: lineAt(back, wayOut.maxX),
  };
}

/** m from (x, z) to a convex shape given by its corners, 0 inside it. */
function awayFrom(q: readonly Pt[], x: number, z: number): number {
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
