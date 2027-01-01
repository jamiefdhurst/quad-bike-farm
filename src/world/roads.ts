// One road network (#664). Pure: no Three.js, no DOM.
//
// Every road on the map (the public lane, the farm road, the village street, and later Back Lane, the drive and the A-road) is one entry in
// `layout.roads`: a centreline through points (smoothed), a width, a surface, markings, verges, and whether hedges line it. A road that
// ends on another is joined to it end to side (`junction`). This module answers what the rest of the world asks of a road: how far it is,
// whether (x, z) is hard standing and of what surface, how to level the ground across it, the points along it for traffic and the map,
// and where the passing places are on single track. world/roadMesh.ts draws them, one builder for all.
//
// A road is:
//   id, name           what to call it
//   surface            'tarmac' | 'stone' | 'grass' (a grass track is not hard standing for the tyres: it is the wear and the girls' routes that read it, see trackAt)
//   points             [[x, z], ...] the centreline, smoothed through a Catmull-Rom curve
//   halfWidth          m from the middle to the edge of the carriageway
//   pavement           m of hard standing beyond that each side (the village's pavements): hard, but not carriageway
//   markings           { centre: 'dashed' | 'solid' | 'none', edge: bool, giveWay: bool | 'start' | 'end', giveWayAt: m, dashFrom: m, warning: n } ('none' for single track), see MARKINGS;
//                      `giveWayAt` is in from the road's end, or out from the main road's edge for a road whose bellmouth has a `radius`, and `warning` that many
//                      longer dashes back from it, the road's own counted from `dashFrom` m along
//   verge, hedged      m of grass between the edge and the hedges, and whether hedges line it
//   junction           { end: 'start' | 'end', onto: <road id> }: that end meets the side of the other road; a loop that leaves a road and rejoins it
//                      gives a list of two (Back Lane, #686)
//   level              null, or { shoulder, lead: [start, end], blend, mouth, natural }: (`natural`: laid to the ground with the hill's shape, not the lie alone) laid level across (see levelAt); `camber` is the crown's height
//   pads               [{ x, z, radius }] round hard standing along it (the farm road's hardstanding)
//   fillets            [{ x, z, ux, uz, vx, vz, r }] a bellmouth's two corners where a side road meets another (#816): the point `x, z` where the side road's edge meets the
//                      other road's, `u` the way along the side road away from it, `v` the way out from the side road's middle, and `r` the radius the corner is rounded
//                      with. Hard standing between the two edges and the arc, so the corner is not square.
//   bellmouth          { width, length, radius } a mouth wider than the road where it meets another: `width` m each side, easing out over `length` m. With a `radius` it
//                      stops at the other road's edge on two corners of that radius instead (roadMouth.ts, #1531), and `width` is what stands beside it keeps clear of
//   passing            { spacing, length, bay } for single track: a widening every `spacing` m (see passingPlaces)
//   cuttings           [{ from, to }] stretches (m along) where the road may run in a cutting deeper than MAX_CUT
//   ditch              { centre, half, depth }: a ditch cut along the low side of a road that runs across the land's fall (see ditchAt), `centre` m from its edge
//   gates              [{ id, farm: [x, z] }] gates in the road's hedge, each across from the farm's point: the ditch is piped under them (laneHedges.js places them)
//   draw               'mesh' (laid over the ground) or 'ground' (painted into the ground, so mud and wet and snow lie on it)

import { mouthOf, mouthOver, besideKerb, mouthDistance, mouthWiden, mouthLift, mouthCrown, type RoadMouth } from './roadMouth.ts';

export const MAX_CUT = 1.5; // m a levelled road may sink into a bank before the cutting has to be flagged on the road
export const EDGE = 0.15; // m: the soft edge of hard standing, a hand's width across
export const KEEP_LEFT = 0.48; // of a road's half width: where a vehicle drives, to the left of its way
export const GATE_HALF = 2.2; // m either side of the middle of a gate in a road's hedge that is open (the leaf's length and a post each side, laneHedges.js), and the ditch is piped under
type Ground = (x: number, z: number) => number;
type Bounds = { minX: number; maxX: number; minZ: number; maxZ: number };

/** A point on a road's middle and the unit way it runs. */
export interface RoadPoint { x: number; z: number; tx: number; tz: number }
/** A sample of a road's middle, `s` m along it. */
export interface RoadSample extends RoadPoint { s: number }
/** A straight piece of a road's middle. */
export interface RoadSeg { a: RoadSample; b: RoadSample; len: number; tx: number; tz: number }
/** Round hard standing along a road. */
export interface RoadPad { x: number; z: number; radius: number }
/** A bellmouth's rounded corner (see the head of this file). */
export interface Fillet { x: number; z: number; ux: number; uz: number; vx: number; vz: number; r: number }
/** A passing place on single track. */
export interface PassingBay { s: number; x: number; z: number; tx: number; tz: number; side: number; length: number; bay: number }
/** Where a road's end meets the side of another. */
export interface RoadJunction { end: string; onto: string }
/** How a road is laid level across (see `levelAt`). */
export interface RoadLevel { shoulder?: number; lead?: number[] | null; blend?: number; mouth?: number; natural?: boolean }
/** A road as `layout.roads` writes it (see the head of this file). */
export interface RoadDef {
  id: string;
  name?: string;
  number?: string; // what its signs call it (the A-road's, #1532)
  surface: string;
  points: number[][];
  halfWidth: number;
  pavement?: number;
  markings?: { centre?: string; edge?: boolean; giveWay?: boolean | string; giveWayAt?: number; giveWayDash?: number[]; triangle?: boolean; dashFrom?: number; warning?: number };
  verge?: number;
  hedged?: boolean;
  junction?: RoadJunction | RoadJunction[] | null;
  level?: RoadLevel | null;
  pads?: RoadPad[];
  fillets?: Fillet[];
  passing?: { spacing: number; length: number; bay: number } | null;
  cuttings?: Array<{ from: number; to: number }>;
  ditch?: { centre: number; half: number; depth: number } | null;
  gates?: Array<{ id: string; farm: number[] }>;
  draw?: string;
  map?: boolean;
  camber?: number;
  dash?: number[]; // m of its centre line's dashes, and of the gaps between them
  lineWidth?: number; // m across that line
  eyes?: number; // m between the cat's eyes down the middle (the A-road)
  lift?: number;
  bellmouth?: { width: number; length: number; radius?: number; fit?: number } | null;
  hairpins?: number[][];
  ford?: { at: number[]; reach: number } | null;
  texture?: { patches?: number; bands?: number; crumble?: number } | null; // how its own tarmac is drawn (roadMesh.ts `roadTexture`)
  strip?: { half: number; rects: number[][] } | null; // the grass down its middle (roadMesh.ts)
  footpath?: { at: number[]; to: number[] } | null;
  moor?: { grids: Array<{ id: string; near: number[] }> } | null;
}
/** A road's index of its segments, pads and bays (`buildGrid`). */
export interface RoadGrid { cell: number; minX: number; minZ: number; nx: number; nz: number; cells: Array<number[] | null>; pads: Array<number[] | null>; bays: Array<number[] | null> }
/** A road as built: its definition with what is worked out from it. */
export interface Road extends Omit<RoadDef, 'pavement' | 'pads' | 'fillets' | 'markings' | 'camber'> {
  pavement: number;
  hard: number;
  pads: RoadPad[];
  fillets: Fillet[];
  markings: { centre: string; edge: boolean; giveWay: boolean | string; giveWayAt?: number; giveWayDash?: number[]; triangle?: boolean; dashFrom?: number; warning?: number };
  camber: number;
  junctions: RoadJunction[];
  samples: RoadSample[];
  length: number;
  segs: RoadSeg[];
  bays: PassingBay[];
  mouth?: RoadMouth | null; // where it stops at the edge of the road it meets, for a bellmouth with a radius
  farMouth?: RoadMouth | null; // and the same at its other end, for a road that joins another at both (Back Lane, #1756)
  gateAt: Array<{ s: number; side: number }>;
  bounds: Bounds;
  mark: Int32Array;
  stamp: number;
  grid: RoadGrid;
}
/** The nearest point on a road's middle (`nearestOn`). */
export interface RoadHit { d: number; s: number; raw: number; depth: number; across: number; at: RoadPoint; seg: RoadSeg }
/** The nearest road (`nearest`). */
export interface NearRoad { road: Road; d: number; s: number; across: number; at: RoadPoint }
/** A stretch where a levelled road runs in a cutting (`cuttings`). */
export interface Cutting { road: string; from: number; to: number; depth: number; flagged?: boolean }
/** The road network: every road and what the world asks of them (`createRoads`). */
export interface RoadNetwork {
  roads: Road[];
  road(id: string): Road | null;
  onRoad(id: string, x: number, z: number): boolean;
  tarmacAt(x: number, z: number): number;
  hardBoxes(surface?: string): Bounds[];
  stoneAt(x: number, z: number): number;
  grassTrackAt(x: number, z: number): number;
  trackAt(x: number, z: number): number;
  surfaceAt(x: number, z: number): { surface: string; t: number; road: string } | null;
  nearest(x: number, z: number, within?: number): NearRoad | null;
  onCarriageway(x: number, z: number): Road | null;
  pointsAlong(id: string, opts?: { step?: number; offset?: number; from?: number; to?: number | null; dir?: number }): Array<RoadSample>;
  lanePath(id: string, dir: number, lead?: number | number[]): Array<{ x: number; z: number }>;
  passingPlaces(id: string): PassingBay[];
  levelAt(x: number, z: number, lie: Ground, natural?: Ground): { k: number; level: number } | null;
  ditchAt(x: number, z: number): number;
  cuttings(lie: Ground, every?: number, natural?: Ground): Cutting[];
  boundsOf(id: string, margin?: number, clip?: Partial<Bounds> | null): Bounds;
  drawnLiftAt(x: number, z: number, reach?: number): { on: number; near: number };
  drawnBoxes(reach?: number, step?: number): Bounds[];
  placeOn(id: string, x: number, z: number, reach?: number): RoadHit | null;
  pointAt(id: string, s: number): RoadPoint;
}

const DITCH_EASE = 2; // m past a gateway's opening that the ditch takes to come back to its full depth (#1016)
/** The common is on Back Lane's west side as it runs south, which is side -1 (laneHedges.ts `sideOf`). */
export const MOOR_SIDE = -1;
/** m in from each end of a passing place that its tarmac takes to widen from the road's edge to the bay's full width (#1744). */
export const BAY_TAPER = 3;
/** m before each end of a passing place that the ground laid level for it, the hedge and the ditch at the hedge's foot start to swing out, all at their full width where the tarmac starts to (#1751). */
export const BAY_SWING = 5;

export const SURFACES: string[] = ['tarmac', 'stone', 'grass'];
export const MARKINGS: string[] = ['dashed', 'solid', 'none'];

const smoothstep = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Where the dashes of a broken line go: `on` m long every `on + off` m from `from` to `to` m along, `width` m wide: [{ s, len, a, b }] (s the middle of each). `whole`: every dash is full length, even the last, which then runs past `to`. */
export function dashes({ on, off, from = 0, to, width = 0.14, whole = false }: { on: number; off: number; from?: number; to: number; width?: number; whole?: boolean }): Array<{ s: number; len: number; a: number; b: number }> {
  const out: Array<{ s: number; len: number; a: number; b: number }> = [];
  for (let start = from; start < to; start += on + off) {
    const len = whole ? on : Math.min(on, to - start);
    if (len > 0.05) out.push({ s: start + len / 2, len, a: -width / 2, b: width / 2 });
  }
  return out;
}

/** A Catmull-Rom curve through `points` ([x, z]), sampled about every `step` m: [{ x, z, tx, tz }] with (tx, tz) the unit direction of travel. */
export function smoothRoad(points: number[][], step = 1): RoadPoint[] {
  const p = [points[0], ...points, points[points.length - 1]];
  const out: RoadPoint[] = [];
  for (let i = 1; i < p.length - 2; i++) {
    const [p0, p1, p2, p3] = [p[i - 1], p[i], p[i + 1], p[i + 2]];
    const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const c = (a: number, b: number, c2: number, d: number): number => 0.5 * (2 * b + (-a + c2) * t + (2 * a - 5 * b + 4 * c2 - d) * t * t + (-a + 3 * b - 3 * c2 + d) * t * t * t);
      out.push({ x: c(p0[0], p1[0], p2[0], p3[0]), z: c(p0[1], p1[1], p2[1], p3[1]), tx: 0, tz: 0 }); // the way it runs is set below
    }
  }
  const last = points[points.length - 1];
  out.push({ x: last[0], z: last[1], tx: 0, tz: 0 });
  for (let i = 0; i < out.length; i++) {
    const a = out[Math.max(0, i - 1)];
    const b = out[Math.min(out.length - 1, i + 1)];
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    out[i].tx = (b.x - a.x) / len;
    out[i].tz = (b.z - a.z) / len;
  }
  return out;
}

/** The straight pieces a run of samples makes: interior samples that sit on the chord between their neighbours are dropped, with their `s` kept. */
function simplify(samples: RoadSample[]): RoadSample[] {
  const keep = [samples[0]];
  for (let i = 1; i < samples.length - 1; i++) {
    const a = keep[keep.length - 1];
    const b = samples[i + 1];
    const c = samples[i];
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    if (Math.abs(((c.x - a.x) * (b.z - a.z) - (c.z - a.z) * (b.x - a.x)) / len) > 1e-6) keep.push(c);
  }
  keep.push(samples[samples.length - 1]);
  return keep;
}

/** Where a gate across from the farm's point [x, z] is on a road: { s, side }, the nearest sample's distance along and the side (1 or -1) the point is on (`laneGates` reads it). */
function gateOn(samples: RoadSample[], [x, z]: number[]): { s: number; side: number } {
  let p = samples[0];
  for (const q of samples) if (Math.hypot(q.x - x, q.z - z) < Math.hypot(p.x - x, p.z - z)) p = q;
  return { s: p.s, side: (x - p.x) * p.tz - (z - p.z) * p.tx >= 0 ? 1 : -1 };
}

/**
 * The one curve everything round a passing place follows (#1744): how far out, 0 to 1 of the bay's depth, at `s` m along, rising smoothly from nothing
 * `before` m before each end over `over` m. The tarmac takes it inside the bay's length (`bayWidening`), the ground, the hedge and the ditch ahead of it (`bayPush`).
 */
export function bayCurve(b: Pick<PassingBay, 's' | 'length'>, s: number, before: number, over: number): number {
  return smoothstep(0, over, b.length / 2 + before - Math.abs(s - b.s));
}

/** How far out, in m, the deepest passing place on `side` of `road` is at `s` m along, on the curve `before` and `over` give. */
function bayReach(road: Pick<Road, 'bays'>, s: number, side: number, before: number, over: number): number {
  let out = 0;
  for (const b of road.bays) if (b.side === side) out = Math.max(out, b.bay * bayCurve(b, s, before, over));
  return out;
}

/** m a passing place's tarmac widens `road` by on `side` at `s` m along: nothing at the bay's two ends, its full width BAY_TAPER m in from them. */
export function bayWidening(road: Pick<Road, 'bays'>, s: number, side: number): number {
  return bayReach(road, s, side, 0, BAY_TAPER);
}

/** m the ground laid level with the road, the hedge on `side` of it and the ditch at the hedge's foot are all pushed out by a passing place at `s` m along: full along the bay's whole length, easing out over the BAY_SWING m before it. */
export function bayPush(road: Pick<Road, 'bays'>, s: number, side: number): number {
  return bayReach(road, s, side, BAY_SWING, BAY_SWING);
}

function buildRoad(def: RoadDef, step: number, cell: number): Road {
  if (!SURFACES.includes(def.surface)) throw new Error(`road '${def.id}': surface '${def.surface}' is not one of ${SURFACES.join(', ')}`);
  if (!def.points || def.points.length < 2) throw new Error(`road '${def.id}': needs at least two points`);
  const samples: RoadSample[] = smoothRoad(def.points, step).map((p) => ({ ...p, s: 0 }));
  let s = 0;
  samples.forEach((p, i) => {
    if (i > 0) s += Math.hypot(p.x - samples[i - 1].x, p.z - samples[i - 1].z);
    p.s = s;
  });
  const pts = simplify(samples);
  const segs: RoadSeg[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len > 0) segs.push({ a, b, len, tx: (b.x - a.x) / len, tz: (b.z - a.z) / len });
  }
  const pavement = def.pavement ?? 0;
  const hard = def.halfWidth + pavement;
  const pads = (def.pads ?? []).map((q) => ({ ...q }));
  const fillets = (def.fillets ?? []).map((f) => ({ ...f }));
  const bays: PassingBay[] = [];
  // Where it can be, for a quick no.
  const reach = hard + EDGE + (def.passing ? def.passing.bay : 0);
  const xs = samples.map((p) => p.x);
  const zs = samples.map((p) => p.z);
  const bounds = { minX: Math.min(...xs) - reach, maxX: Math.max(...xs) + reach, minZ: Math.min(...zs) - reach, maxZ: Math.max(...zs) + reach };
  for (const q of pads) {
    bounds.minX = Math.min(bounds.minX, q.x - q.radius - EDGE);
    bounds.maxX = Math.max(bounds.maxX, q.x + q.radius + EDGE);
    bounds.minZ = Math.min(bounds.minZ, q.z - q.radius - EDGE);
    bounds.maxZ = Math.max(bounds.maxZ, q.z + q.radius + EDGE);
  }
  for (const f of fillets) {
    for (const [x, z] of [[f.x, f.z], [f.x + f.ux * f.r + f.vx * f.r, f.z + f.uz * f.r + f.vz * f.r]]) {
      bounds.minX = Math.min(bounds.minX, x - EDGE);
      bounds.maxX = Math.max(bounds.maxX, x + EDGE);
      bounds.minZ = Math.min(bounds.minZ, z - EDGE);
      bounds.maxZ = Math.max(bounds.maxZ, z + EDGE);
    }
  }
  const junctions: RoadJunction[] = [];
  return {
    ...def,
    pavement,
    hard,
    pads,
    fillets,
    markings: { centre: 'none', edge: false, giveWay: false, ...(def.markings ?? {}) },
    camber: def.camber ?? 0,
    junctions: junctions.concat(def.junction ?? []),
    samples,
    length: s,
    segs,
    bays,
    gateAt: (def.gates ?? []).map((g) => gateOn(samples, g.farm)), // the gates in its hedge, so its ditch is piped under each (#1016)
    bounds,
    mark: new Int32Array(segs.length),
    stamp: 0,
    grid: buildGrid(bounds, segs, cell),
  };
}

export const GRID_CELL = 16; // m: the side of one cell of a road's index (#664)

/** Counts for the tests: how many segments `nearestOn` has looked at, so a return to walking every one fails on any machine. */
export const counts = { segments: 0 };

/**
 * An index of a road's segments, built once: a uniform grid over its bounds, each cell listing the segments that pass through it (in order), so a
 * lookup looks only at the cells near the point. Pads and passing bays are put in the cells they reach by `indexAids`, once the bays are known.
 */
function buildGrid(b: Bounds, segs: RoadSeg[], cell: number): RoadGrid {
  const nx = Math.max(1, Math.ceil((b.maxX - b.minX) / cell) + 1);
  const nz = Math.max(1, Math.ceil((b.maxZ - b.minZ) / cell) + 1);
  const cells: Array<number[] | null> = new Array(nx * nz).fill(null);
  const half = cell * Math.SQRT1_2 + 1e-9;
  segs.forEach((g, i) => {
    const x0 = Math.floor((Math.min(g.a.x, g.b.x) - b.minX) / cell);
    const x1 = Math.floor((Math.max(g.a.x, g.b.x) - b.minX) / cell);
    const z0 = Math.floor((Math.min(g.a.z, g.b.z) - b.minZ) / cell);
    const z1 = Math.floor((Math.max(g.a.z, g.b.z) - b.minZ) / cell);
    for (let cz = Math.max(0, z0 - 1); cz <= Math.min(nz - 1, z1 + 1); cz++) {
      for (let cx = Math.max(0, x0 - 1); cx <= Math.min(nx - 1, x1 + 1); cx++) {
        // A segment is in a cell if it comes within the cell's half diagonal of its middle: every cell it touches, and a few it only nears.
        const mx = b.minX + (cx + 0.5) * cell;
        const mz = b.minZ + (cz + 0.5) * cell;
        const t = Math.min(g.len, Math.max(0, (mx - g.a.x) * g.tx + (mz - g.a.z) * g.tz));
        if (Math.hypot(mx - (g.a.x + g.tx * t), mz - (g.a.z + g.tz * t)) > half) continue;
        (cells[cz * nx + cx] ??= []).push(i);
      }
    }
  });
  return { cell, minX: b.minX, minZ: b.minZ, nx, nz, cells, pads: new Array(nx * nz).fill(null), bays: new Array(nx * nz).fill(null) };
}

/**
 * How far (x, z) is outside a fillet (negative inside): the corner between a side road's edge and the road it meets, rounded off with an arc of radius `r`.
 * In the fillet's own axes, `a` along the side road from its corner and `b` out from the side road, it is the square [0, r] by [0, r] less the disc of radius `r`
 * about (r, r). `grow` m more of it reaches back under the two roads it joins (a < 0, b < 0), so its soft edges there lie under their hard standing.
 */
export function filletDistance(f: Fillet, x: number, z: number, grow = 0): number {
  const dx = x - f.x;
  const dz = z - f.z;
  const a = dx * f.ux + dz * f.uz;
  const b = dx * f.vx + dz * f.vz;
  return Math.max(-a - grow, -b - grow, a - f.r, b - f.r, f.r - Math.hypot(f.r - a, f.r - b));
}

/** The points round a fillet's edge ([x, z] each, in order), for painting it: the corner, along the side road to where the arc starts, round the arc, and back. */
export function filletOutline(f: Fillet, steps = 14): number[][] {
  const at = (a: number, b: number): number[] => [f.x + f.ux * a + f.vx * b, f.z + f.uz * a + f.vz * b];
  const out = [at(0, 0), at(f.r, 0)];
  // The arc runs from (r, 0), straight down the disc's middle from (r, r), round to (0, r): a quarter turn.
  for (let i = 1; i < steps; i++) {
    const t = (i / steps) * (Math.PI / 2);
    out.push(at(f.r - f.r * Math.sin(t), f.r - f.r * Math.cos(t)));
  }
  out.push(at(0, f.r));
  return out;
}

/** Put a road's pads and passing bays in the grid cells they reach, so a lookup checks only those near it. */
function indexAids(road: Road): void {
  const { grid } = road;
  const put = (lists: Array<number[] | null>, i: number, x: number, z: number, reach: number): void => {
    const x0 = Math.max(0, Math.floor((x - reach - grid.minX) / grid.cell));
    const x1 = Math.min(grid.nx - 1, Math.floor((x + reach - grid.minX) / grid.cell));
    const z0 = Math.max(0, Math.floor((z - reach - grid.minZ) / grid.cell));
    const z1 = Math.min(grid.nz - 1, Math.floor((z + reach - grid.minZ) / grid.cell));
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) (lists[cz * grid.nx + cx] ??= []).push(i);
  };
  road.pads.forEach((q, i) => put(grid.pads, i, q.x, q.z, q.radius + EDGE));
  // A bay counts out to 2 EDGE from its rectangle, so a circle round its middle that holds the rectangle and that margin holds it all.
  road.bays.forEach((p, i) => put(grid.bays, i, p.x, p.z, Math.hypot(p.length / 2 + EDGE * 2, road.halfWidth + p.bay + EDGE * 2) + 0.01));
}

/** The road at (x, z) in a line, for the debug panel and the console: which one, its surface, how far from its middle and how much of the ground is hard. */
export function describeRoad(net: Pick<RoadNetwork, 'nearest' | 'surfaceAt'>, x: number, z: number): string {
  const n = net.nearest(x, z, 12);
  if (!n) return 'no road within 12 m';
  const r = n.road;
  const hard = net.surfaceAt(x, z);
  const where = n.d <= r.halfWidth ? 'on the carriageway' : hard ? 'on the pavement or a pad' : 'on the verge';
  return `${r.name} (${hard ? `${hard.surface}, ${Math.round(hard.t * 100)}%` : `${r.surface}, none under you`}), ${where}, ${n.d.toFixed(1)} m from its middle (${n.s.toFixed(0)} m along)`;
}

type XZ = { x: number; z: number };
/** What `describeRoadUnder` reads of the game. */
export interface RoadUnderGame { riddenUnit?: { quad: { position: XZ } } | null; player: { position: XZ }; world: { roads: Pick<RoadNetwork, 'nearest' | 'surfaceAt'> } }

/** The road under you, or under the quad you ride, for the panel and the console (`game` is the Game). */
export function describeRoadUnder(game: RoadUnderGame): string {
  const p = game.riddenUnit?.quad.position ?? game.player.position;
  return describeRoad(game.world.roads, p.x, p.z);
}

/** The point `s` m along a road (one of the network's `roads`): { x, z, tx, tz }. Clamped to its ends. */
export function pointAt(road: Pick<Road, 'samples' | 'length'>, s: number): RoadPoint {
  const S = road.samples;
  if (s <= 0) return { ...S[0] };
  if (s >= road.length) return { ...S[S.length - 1] };
  let lo = 0;
  let hi = S.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (S[mid].s <= s) lo = mid;
    else hi = mid;
  }
  const a = S[lo];
  const b = S[hi];
  const f = (s - a.s) / ((b.s - a.s) || 1);
  const tx = a.tx + (b.tx - a.tx) * f;
  const tz = a.tz + (b.tz - a.tz) * f;
  const len = Math.hypot(tx, tz) || 1;
  return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, tx: tx / len, tz: tz / len };
}

// What the last `trySeg` found best, kept here so a lookup makes no objects until it has its answer.
const S = { d: 0, i: -1, t: 0, cx: 0, cz: 0, raw: 0 };

function trySeg(road: Road, i: number, x: number, z: number, lead: number[] | null): void {
  const g = road.segs[i];
  counts.segments++;
  const px = x - g.a.x;
  const pz = z - g.a.z;
  const raw = px * g.tx + pz * g.tz;
  const lo = i === 0 && lead ? -lead[0] : 0;
  const hi = g.len + (i === road.segs.length - 1 && lead ? lead[1] : 0);
  const t = Math.min(hi, Math.max(lo, raw));
  const cx = g.a.x + g.tx * t;
  const cz = g.a.z + g.tz * t;
  const d = Math.hypot(x - cx, z - cz);
  // The lowest segment wins a tie, as when every one was walked in order.
  if (S.i < 0 || d < S.d || (d === S.d && i < S.i)) {
    S.d = d;
    S.i = i;
    S.t = t;
    S.cx = cx;
    S.cz = cz;
    S.raw = raw;
  }
}

function scanCell(road: Road, list: number[] | null, x: number, z: number, lead: number[] | null, stamp: number): void {
  if (!list) return;
  const { mark } = road;
  for (let n = 0; n < list.length; n++) {
    const i = list[n];
    if (mark[i] === stamp) continue;
    mark[i] = stamp;
    trySeg(road, i, x, z, lead);
  }
}

/**
 * The nearest point on the road's middle line to (x, z): `d` the distance, `s` the metres along from its start, `across` signed (positive on
 * the left of the way it runs), `at` the point and its heading. A road that joins another is cut square at that end; the others end in a round cap.
 * `lead` is how far past each end [start, end] the line is taken to run on, straight on, for levelling.
 * `reach` is as far as the caller cares: past it the answer may be any segment, or none, so it only has to be asked about things that far off
 * to be told "not here". With none, the true nearest is found from anywhere, widening ring by ring through the road's grid until no closer segment can exist.
 */
function nearestOn(road: Road, x: number, z: number, lead: number[] | null = null, reach = Infinity): RoadHit | null {
  const last = road.segs.length - 1;
  // A road that ends on another is cut square there (a plane across it at that end), not rounded off, so its width never spills over the far side.
  let depth = Infinity; // how far in from the nearest square end
  for (const { end: j } of road.junctions) {
    const g = j === 'start' ? road.segs[0] : road.segs[last];
    const e = j === 'start' ? g.a : g.b;
    const sign = j === 'start' ? 1 : -1;
    const d = ((x - e.x) * g.tx + (z - e.z) * g.tz) * sign;
    if (d < 0) return null;
    depth = Math.min(depth, d);
  }
  S.i = -1;
  const stamp = ++road.stamp;
  const { mark, grid } = road;
  // A lead runs the end segments on past their ends, so they can be nearest from further off than their cells say: always look at them.
  if (lead) {
    mark[0] = mark[last] = stamp;
    trySeg(road, 0, x, z, lead);
    if (last > 0) trySeg(road, last, x, z, lead);
  }
  const { cell, nx, nz, cells } = grid;
  const cx0 = Math.floor((x - grid.minX) / cell);
  const cz0 = Math.floor((z - grid.minZ) / cell);
  // Start at the first ring that reaches the grid, and end at the last ring that has any cell in it.
  let k = Math.max(cx0 < 0 ? -cx0 : cx0 >= nx ? cx0 - nx + 1 : 0, cz0 < 0 ? -cz0 : cz0 >= nz ? cz0 - nz + 1 : 0);
  const kLast = Math.max(Math.abs(cx0), Math.abs(cx0 - (nx - 1)), Math.abs(cz0), Math.abs(cz0 - (nz - 1)));
  for (; k <= kLast; k++) {
    // Anything in ring k or beyond is at least (k - 1) cells off.
    const near = (k - 1) * cell;
    if (near > reach || (S.i >= 0 && S.d < near)) break;
    const zlo = cz0 - k;
    const zhi = cz0 + k;
    const xlo = cx0 - k;
    const xhi = cx0 + k;
    for (let cz = Math.max(zlo, 0); cz <= Math.min(zhi, nz - 1); cz++) {
      if (cz === zlo || cz === zhi) {
        for (let cx = Math.max(xlo, 0); cx <= Math.min(xhi, nx - 1); cx++) scanCell(road, cells[cz * nx + cx], x, z, lead, stamp);
      } else {
        if (xlo >= 0) scanCell(road, cells[cz * nx + xlo], x, z, lead, stamp);
        if (xhi < nx) scanCell(road, cells[cz * nx + xhi], x, z, lead, stamp);
      }
    }
  }
  if (S.i < 0) return null;
  const g = road.segs[S.i];
  const across = (x - S.cx) * g.tz - (z - S.cz) * g.tx; // left of travel: for heading (0, 1) (south) the left is east, +x
  return { d: S.d, s: g.a.s + S.t, raw: g.a.s + S.raw, depth, across: across === 0 ? 0 : across, at: { x: S.cx, z: S.cz, tx: g.tx, tz: g.tz }, seg: g };
}

/**
 * The network from the layout (`layout.roads`), or a quiet one on a layout without roads. The roads are built once and shared.
 */
const cache = new WeakMap<object, RoadNetwork>();
export function roadNetwork(layout: { roads?: RoadDef[] | null }): RoadNetwork {
  const had = cache.get(layout);
  if (had) return had;
  const net = createRoads(layout.roads ?? []);
  cache.set(layout, net);
  return net;
}

/** `cell`: the side of a cell of each road's index. A cell bigger than the map makes one cell of the lot, which is a plain walk of every segment: what the tests compare the index with. */
export function createRoads(defs: RoadDef[], { step = 1, cell = GRID_CELL }: { step?: number; cell?: number } = {}): RoadNetwork {
  const roads = defs.map((d) => buildRoad(d, step, cell));
  const byId = new Map(roads.map((r) => [r.id, r]));
  if (byId.size !== roads.length) throw new Error('roads: two roads share an id');
  for (const r of roads) {
    for (const j of r.junctions) {
      if (!byId.has(j.onto)) throw new Error(`road '${r.id}': joins '${j.onto}', which is not a road`);
      if (!['start', 'end'].includes(j.end)) throw new Error(`road '${r.id}': a junction is at its 'start' or 'end'`);
    }
  }

  const road = (id: string): Road | null => byId.get(id) ?? null;
  // A road by id, where reading one that isn't there threw before.
  const got = (id: string): Road => {
    const r = byId.get(id);
    if (!r) throw new TypeError(`roads: no road '${id}'`);
    return r;
  };

  /** A road's mouth onto the one it meets at junction `j`, for a bellmouth with a `radius` (roadMouth.ts); null for any other. */
  function mouthOnto(r: Road, j: RoadJunction | undefined): RoadMouth | null {
    const radius = r.bellmouth?.radius;
    if (!radius || !j) return null;
    const main = got(j.onto);
    const end = r.samples[j.end === 'start' ? 0 : r.samples.length - 1];
    const s = nearestOn(main, end.x, end.z)?.s ?? 0;
    const sign = j.end === 'start' ? 1 : -1;
    // Where its line meets the main road's middle, which the village street starts 2 m short of.
    const mid = pointAt(main, s);
    const short = ((end.x - mid.x) * mid.tz - (end.z - mid.z) * mid.tx) / (end.tx * mid.tz - end.tz * mid.tx);
    const at = { x: end.x - end.tx * short, z: end.z - end.tz * short };
    const fit = r.bellmouth?.fit ?? 7; // m each way that the curve of the main road's edge is taken from
    return mouthOf(at, pointAt(main, s - fit), pointAt(main, s + fit), { ax: end.tx * sign, az: end.tz * sign }, { half: main.halfWidth, edge: main.lift ?? 0.07, halfWidth: r.halfWidth, radius });
  }

  /** Single-track passing places: [{ s, x, z, tx, tz, side, length, bay }], alternating sides and clear of the ends and junctions. */
  function passingPlaces(r: Road): PassingBay[] {
    if (!r.passing) return [];
    const { spacing, length, bay } = r.passing;
    const out: PassingBay[] = [];
    const clear = Math.max(length, 12);
    let side = 1;
    for (let s = spacing / 2; s < r.length - clear; s += spacing) {
      if (s < clear) continue;
      const p = pointAt(r, s);
      out.push({ s, x: p.x, z: p.z, tx: p.tx, tz: p.tz, side, length, bay });
      side = -side;
    }
    return out;
  }
  for (const r of roads) {
    const places = passingPlaces(r);
    for (const p of places) r.bays.push(p);
    indexAids(r);
    r.mouth = mouthOnto(r, r.junctions[0]);
    r.farMouth = mouthOnto(r, r.junctions[1]);
  }

  /** 0..1 how much of (x, z) is hard standing from road `r`, of any surface: carriageway, pavements, pads and passing bays, with a soft edge. */
  function coverOf(r: Road, x: number, z: number): number {
    const b = r.bounds;
    // A mouth's rounded corners are its tarmac too (#1531), and reach past the road's own bounds.
    let t = 0;
    for (const m of mouthsOf(r)) t = Math.max(t, 1 - smoothstep(-EDGE, EDGE, mouthOver(m, x, z)));
    if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) return t;
    const hard = mouthsOf(r).some((m) => besideKerb(m, x, z)) ? r.halfWidth : r.hard; // no pavement there yet, only the kerb and the verge behind it (#2299)
    const n = nearestOn(r, x, z, null, hard + EDGE);
    if (n) t = Math.max(t, 1 - smoothstep(hard - EDGE, hard + EDGE, n.d));
    const g = r.grid;
    const ci = Math.min(g.nz - 1, Math.max(0, Math.floor((z - g.minZ) / g.cell))) * g.nx + Math.min(g.nx - 1, Math.max(0, Math.floor((x - g.minX) / g.cell)));
    const pads = g.pads[ci];
    if (t < 1 && pads) {
      for (const i of pads) {
        const q = r.pads[i];
        t = Math.max(t, 1 - smoothstep(q.radius - EDGE, q.radius + EDGE, Math.hypot(x - q.x, z - q.z)));
      }
    }
    // A bellmouth's corner reaches under the side road's edge and the road it meets (#1475): where its soft edge met theirs, the two halves made a
    // seam of grass down each edge of the drive's mouth and along the lane's edge across it.
    for (const f of r.fillets ?? []) t = Math.max(t, 1 - smoothstep(-EDGE, EDGE, filletDistance(f, x, z, 2 * EDGE)));
    const bays = g.bays[ci];
    if (t < 1 && bays) {
      for (const bi of bays) {
        const p = r.bays[bi];
        const at = nearestOn(r, x, z, null, r.halfWidth + p.bay + 2 * EDGE);
        if (!at || (at.across >= 0 ? 1 : -1) !== p.side) continue; // the other side is the road's own
        const k = bayCurve(p, at.s, 0, BAY_TAPER);
        if (k <= 0) continue;
        // Its soft edge runs out from the road's own at the bay's ends to all outside the tarmac where the bay is at its full width.
        const edge = r.halfWidth + p.bay * k - EDGE * (1 - k);
        t = Math.max(t, 1 - smoothstep(edge, edge + 2 * EDGE, at.d));
      }
    }
    return t;
  }

  /** 0..1 how much of (x, z) is tarmac. */
  function tarmacAt(x: number, z: number): number {
    let t = 0;
    for (const r of roads) {
      if (r.surface !== 'tarmac') continue;
      const c = coverOf(r, x, z);
      if (c > t) {
        t = c;
        if (t >= 1) return 1;
      }
    }
    return t;
  }

  /** The surface under (x, z) with how much of it: { surface: 'tarmac' | 'stone', t, road } for the strongest hard standing, or null for none. */
  function surfaceAt(x: number, z: number): { surface: string; t: number; road: string } | null {
    let best: { surface: string; t: number; road: string } | null = null;
    for (const r of roads) {
      const c = coverOf(r, x, z);
      if (c > 0.001 && (!best || c > best.t)) best = { surface: r.surface, t: c, road: r.id };
    }
    return best;
  }

  /** The stone (or any non-tarmac) hard standing at (x, z), 0..1. */
  const stoneAt = (x: number, z: number): number => {
    let t = 0;
    for (const r of roads) if (r.surface === 'stone') t = Math.max(t, coverOf(r, x, z));
    return t;
  };

  /** 0..1 how much of (x, z) is a grass track (the boundary track): ground that ruts like the green lane, and that the girls' routes prefer. */
  const grassTrackAt = (x: number, z: number): number => {
    let t = 0;
    for (const r of roads) if (r.surface === 'grass') t = Math.max(t, coverOf(r, x, z));
    return t;
  };

  /** 0..1 how much of (x, z) is any of the farm's own tracks, stone or grass: what the girls' routes prefer. */
  const trackAt = (x: number, z: number): number => Math.max(stoneAt(x, z), grassTrackAt(x, z));

  /** The nearest road to (x, z) within `within` m of its middle: { road, d, s, across, at } or null. */
  function nearest(x: number, z: number, within = Infinity): NearRoad | null {
    let best: NearRoad | null = null;
    for (const r of roads) {
      const n = nearestOn(r, x, z, null, within);
      if (n && n.d <= within && (!best || n.d < best.d)) best = { road: r, d: n.d, s: n.s, across: n.across, at: n.at };
    }
    return best;
  }

  /** Whether (x, z) is on road `id`'s own carriageway (not its verge, pavement or a pad), between its two ends. */
  function onRoad(id: string, x: number, z: number): boolean {
    const r = byId.get(id);
    if (!r) return false;
    const n = nearestOn(r, x, z, [0, 0], r.halfWidth);
    return !!n && n.d <= r.halfWidth && n.raw >= 0 && n.raw <= r.length;
  }

  /** Whether (x, z) is within the carriageway (not the pavement) of any road, and which. */
  function onCarriageway(x: number, z: number): Road | null {
    for (const r of roads) {
      const n = nearestOn(r, x, z, null, r.halfWidth);
      if (n && n.d <= r.halfWidth) return r;
    }
    return null;
  }

  /**
   * Points along road `id` for a route or the map: every `step` m (and its last point), `offset` m to the left of the way you travel, from `from`
   * to `to` m along. `dir` -1 runs it the other way, where "left" turns round with you. [{ x, z, tx, tz, s }] in the order of travel.
   */
  function pointsAlong(id: string, { step: every = 4, offset = 0, from = 0, to = null, dir = 1 }: { step?: number; offset?: number; from?: number; to?: number | null; dir?: number } = {}): RoadSample[] {
    const r = got(id);
    const end = Math.min(to ?? r.length, r.length);
    const out: RoadSample[] = [];
    const at = (s: number): RoadSample => {
      const p = pointAt(r, s);
      const tx = p.tx * dir;
      const tz = p.tz * dir;
      return { x: p.x + tz * offset, z: p.z - tx * offset, tx, tz, s };
    };
    for (let s = from; s < end; s += every) out.push(at(s));
    out.push(at(end));
    return dir < 0 ? out.reverse() : out;
  }

  /**
   * Where a vehicle driving road `id` the way `dir` (+1 with its points, -1 against) keeps to: from `lead[0]` m before the start of that way to
   * `lead[1]` m past its end (one number is both), `KEEP_LEFT` of the half width to the left of its middle. [{ x, z }, { x, z }] for a straight road.
   */
  function lanePath(id: string, dir: number, lead: number | number[] = 0): Array<{ x: number; z: number }> {
    const r = got(id);
    const [before, after] = Array.isArray(lead) ? lead : [lead, lead];
    const off = r.halfWidth * KEEP_LEFT;
    const [a, b] = [pointAt(r, 0), pointAt(r, r.length)];
    const ends = dir > 0 ? [a, b] : [b, a];
    const at = (p: RoadPoint, along: number): { x: number; z: number } => ({ x: p.x + p.tx * dir * along + p.tz * dir * off, z: p.z + p.tz * dir * along - p.tx * dir * off });
    return [at(ends[0], -before), at(ends[1], after)];
  }

  /** The metres of ground a levelled road's centre sits at `s` m along, from `ground(x, z)`; the ends that join another road take that road's level there. */
  function centreLevel(r: Road, s: number, ground: Ground, depth = 0): number {
    const p = pointAt(r, s);
    let level = ground(p.x, p.z);
    if (depth < 4) {
      for (const j of r.junctions) {
        const blend = r.level?.blend ?? 8;
        const dEnd = j.end === 'start' ? s : r.length - s;
        const w = 1 - smoothstep(0, blend, dEnd);
        if (w > 0) {
          const parent = got(j.onto);
          const hit = nearestOn(parent, p.x, p.z);
          if (!hit) throw new TypeError(`roads: '${r.id}' finds no point on '${parent.id}'`);
          const join = parent.level ? centreLevel(parent, hit.s, ground, depth + 1) : ground(hit.at.x, hit.at.z);
          level += (join - level) * w;
        }
      }
    }
    return level;
  }

  /**
   * How to lay the ground across a levelled road at (x, z): { k, level } or null where no road reaches. `k` is 0..1 how far the ground is pulled
   * to `level` (full on the carriageway and pads, easing out over `shoulder` m), `level` the height there: the ground along the road's own middle
   * (`ground(x, z)`, the land's lie), plus a camber that crowns the middle by `camber` m. A pad is flat, at the ground's height at its middle.
   * Where roads overlap their levels are mixed by how far each reaches, so there is no step between them, and at a junction they agree (centreLevel).
   */
  function levelAt(x: number, z: number, lie: Ground, natural: Ground = lie): { k: number; level: number } | null {
    let sumK = 0;
    let sumKL = 0;
    let none = 1;
    for (const r of roads) {
      if (!r.level) continue;
      const ground = r.level.natural ? natural : lie; // Back Lane lies on the hill's own shape too (#686), the farm road on the land's lie alone
      const shoulder = r.level.shoulder ?? 3;
      const b = r.bounds;
      const m = shoulder + (r.level.lead ? Math.max(...r.level.lead) : 0);
      if (x < b.minX - m || x > b.maxX + m || z < b.minZ - m || z > b.maxZ + m) continue;
      // The pads first: away from every one, past the shoulder the road lays nothing, so there is no need to find which part of it is nearest.
      // Most of the ground is nowhere near a road, so what is laid is worked out only where it is laid (the levels are costly; #1107).
      let kPad = 0;
      let padK = 0;
      let pad: RoadPad | null = null;
      for (const q of r.pads) {
        const dp = Math.hypot(x - q.x, z - q.z) - q.radius;
        const kp = 1 - smoothstep(0, shoulder, dp);
        if (kp > kPad) kPad = kp;
        const pk = 1 - smoothstep(-4, 2, dp);
        if (pk > padK) {
          padK = pk;
          pad = q;
        }
      }
      const n = nearestOn(r, x, z, r.level.lead ?? null, kPad > 0 ? Infinity : r.halfWidth + shoulder + (r.passing ? r.passing.bay : 0));
      // A passing place is laid level with the road across its width, so its outer edge is not tipped up the bank or down into the ditch (#1016).
      const wide = n && n.d > r.halfWidth && r.bays.length ? bayPush(r, n.s, n.across >= 0 ? 1 : -1) : 0;
      let k = n ? 1 - smoothstep(0, shoulder, n.d - r.halfWidth - wide) : 0;
      if (kPad > k) k = kPad;
      if (k <= 0) continue;
      // A road that joins another fades in from its square end over `mouth` m, so the main road is all there is at the join and its levels meet.
      if (n && r.junctions.length) k *= smoothstep(0, r.level.mouth ?? 4, n.depth);
      if (k <= 0) continue;
      const padLevel = pad ? ground(pad.x, pad.z) : 0;
      let level: number | null = null;
      let across = 0;
      if (n) {
        level = centreLevel(r, Math.min(r.length, Math.max(0, n.s)), ground);
        // Before the start the lead runs straight on, at the ground's height along that line (not clamped to where the curve of its cap ends).
        if (r.level.lead && n.s <= 0) {
          const end = pointAt(r, 0);
          level = ground(end.x + end.tx * Math.min(0, n.raw), end.z + end.tz * Math.min(0, n.raw));
        }
        across = n.d;
      }
      let lv = level ?? padLevel;
      if (level !== null && padK > 0) lv = level * (1 - padK) + padLevel * padK;
      if (r.camber && n && across < r.halfWidth) lv += r.camber * (1 - (across / r.halfWidth) ** 2) * (1 - padK);
      sumK += k;
      sumKL += k * lv;
      none *= 1 - k;
    }
    return sumK > 0 ? { k: 1 - none, level: sumKL / sumK } : null;
  }

  /**
   * Metres a roadside ditch is cut into the ground at (x, z): along the side of a road with a `ditch` that the land falls towards. The land falls east
   * (layout.landform), so on a road running north to south it is the east side, and where the road turns east to west there is no low side and no ditch,
   * fading out between a quarter and a half turn. It is piped under each gateway on its side (none across the gate's opening, `GATE_HALF` either side
   * of its middle, back to its full depth over DITCH_EASE m beyond), and pushed out by a passing place's width round the bay, staying at the hedge's foot
   * as the hedge swings out and as far from the level ground, which swings out with them (`bayPush`), so neither a gateway, a bay nor the hedge is cut (#1016, #1751).
   */
  function ditchAt(x: number, z: number): number {
    let cut = 0;
    for (const r of roads) {
      if (!r.ditch) continue;
      const reach = r.halfWidth + r.ditch.centre + r.ditch.half + 0.1 + (r.passing ? r.passing.bay : 0);
      const b = r.bounds;
      if (x < b.minX - reach || x > b.maxX + reach || z < b.minZ - reach || z > b.maxZ + reach) continue;
      const n = nearestOn(r, x, z, null, reach);
      if (!n) continue;
      const p = pointAt(r, n.s);
      const side = (x - p.x) * p.tz - (z - p.z) * p.tx >= 0 ? 1 : -1; // (tz, -tx) is the side's normal, as laneHedges.js has it
      const across = Math.abs(p.tz); // how far the road runs north to south: 1 is the land's fall straight across it
      if (side * Math.sign(p.tz) < 0) continue; // the low side is the one whose normal points east (+x)
      const lowness = smoothstep(0.35, 0.7, across);
      if (lowness <= 0) continue;
      const centre = r.halfWidth + r.ditch.centre + bayPush(r, n.s, side);
      const k = 1 - smoothstep(0, r.ditch.half, Math.abs(n.d - centre));
      if (k <= 0) continue;
      let open = 1;
      for (const g of r.gateAt) if (g.side === side) open = Math.min(open, smoothstep(GATE_HALF, GATE_HALF + DITCH_EASE, Math.abs(n.s - g.s)));
      cut = Math.max(cut, r.ditch.depth * k * lowness * open);
    }
    return cut;
  }

  /**
   * Where a levelled road runs in a cutting: stretches where the land at the edge of the road stands more than MAX_CUT above the road's level,
   * checked every `every` m along: [{ road, from, to, depth }]. A cutting the road lists in `cuttings` is flagged (`flagged: true`) and fine.
   */
  function cuttings(lie: Ground, every = 2, natural: Ground = lie): Cutting[] {
    const found: Cutting[] = [];
    for (const r of roads) {
      if (!r.level) continue;
      const ground = r.level.natural ? natural : lie;
      let run: Cutting | null = null;
      for (let s = 0; s <= r.length + 1e-9; s += every) {
        const c = pointAt(r, Math.min(s, r.length));
        const level = centreLevel(r, Math.min(s, r.length), ground);
        let depth = 0;
        for (const side of [-1, 1]) {
          const e = r.halfWidth + (r.verge ?? 0);
          depth = Math.max(depth, ground(c.x + c.tz * side * e, c.z - c.tx * side * e) - level);
        }
        if (depth > MAX_CUT) {
          if (!run) run = { road: r.id, from: s, to: s, depth };
          run.to = s;
          run.depth = Math.max(run.depth, depth);
        } else if (run) {
          found.push(run);
          run = null;
        }
      }
      if (run) found.push(run);
    }
    for (const c of found) c.flagged = (got(c.road).cuttings ?? []).some((f) => c.from >= f.from - 1e-6 && c.to <= f.to + 1e-6);
    return found;
  }

  /**
   * Metres the drawn tarmac of a road laid over the ground (`draw: 'mesh'`) stands over the ground at (x, z), as roadMesh.ts draws it: its `lift`
   * and the crown of its camber, across its carriageway, a bellmouth's flare and a passing place. { on, near }: `on` where (x, z) is on one, and
   * `near` the lift at the edge of one within `reach` m of it (the physics ground eases up to the drawn road there, so a tyre at the edge isn't on a
   * slope down to the grass); 0 for none.
   */
  function drawnLiftAt(x: number, z: number, reach = 0): { on: number; near: number } {
    let on = 0;
    let near = 0;
    for (const r of roads) {
      if (r.draw !== 'mesh') continue;
      const bell = r.bellmouth;
      const mouth = mouthNear(r, x, z);
      const wide = r.halfWidth + reach + Math.max(r.passing ? r.passing.bay : 0, bell ? bell.width : 0, mouth ? mouth.radius : 0);
      const b = r.bounds;
      if (x < b.minX - wide || x > b.maxX + wide || z < b.minZ - wide || z > b.maxZ + wide) continue;
      const n = nearestOn(r, x, z, null, wide);
      if (!n) continue;
      const out = mouth ? mouthDistance(mouth, x, z) : Infinity; // m out from the edge of the road it stops at
      if (out < -0.1) continue; // over that road's tarmac, which is its own
      const flare = mouth ? mouthWiden(mouth, out) : bell ? bell.width * (1 - smoothstep(0, bell.length, n.depth)) : 0;
      const edge = r.halfWidth + Math.max(flare, bayWidening(r, n.s, n.across >= 0 ? 1 : -1));
      if (n.d > edge + reach) continue;
      const crown = r.camber && n.d < r.halfWidth ? r.camber * (1 - (n.d / r.halfWidth) ** 2) * (mouth ? mouthCrown(mouth, out) : 1) : 0;
      const lift = (mouth ? mouthLift(mouth, r.lift ?? 0.07, out) : r.lift ?? 0.07) + crown;
      if (n.d <= edge) on = Math.max(on, lift);
      else near = Math.max(near, lift);
    }
    return { on, near };
  }

  /** A box round road `id`'s hard standing (and pads), grown by `margin`; optionally clipped to { minX, maxX, minZ, maxZ }. */
  function boundsOf(id: string, margin = 0, clip: Partial<Bounds> | null = null): Bounds {
    const b = got(id).bounds;
    const out = { minX: b.minX - margin, maxX: b.maxX + margin, minZ: b.minZ - margin, maxZ: b.maxZ + margin };
    if (clip) {
      out.minX = Math.max(out.minX, clip.minX ?? -Infinity);
      out.maxX = Math.min(out.maxX, clip.maxX ?? Infinity);
      out.minZ = Math.max(out.minZ, clip.minZ ?? -Infinity);
      out.maxZ = Math.min(out.maxZ, clip.maxZ ?? Infinity);
    }
    return out;
  }

  /**
   * Boxes that hold every place the `surface` hard standing could be, one for each cell of each road's index that a segment, a pad or a bay
   * reaches, grown by how far that road's hard standing reaches beyond them (they overlap). `tarmacAt` is only worth asking inside them, so a mask
   * of the tarmac over a big ground costs by the length of the road and not by the size of the ground.
   */
  function hardBoxes(surface = 'tarmac'): Bounds[] {
    const out: Bounds[] = [];
    for (const r of roads) {
      if (r.surface !== surface) continue;
      const g = r.grid;
      const reach = r.hard + EDGE + (r.passing ? r.passing.bay : 0);
      for (const m of mouthsOf(r)) {
        const w = m.half + m.halfWidth + 2 * m.radius;
        out.push({ minX: m.x - w, maxX: m.x + w, minZ: m.z - w, maxZ: m.z + w });
      }
      for (let cz = 0; cz < g.nz; cz++) {
        for (let cx = 0; cx < g.nx; cx++) {
          const i = cz * g.nx + cx;
          if (!g.cells[i] && !g.pads[i] && !g.bays[i]) continue;
          const x = g.minX + cx * g.cell;
          const z = g.minZ + cz * g.cell;
          out.push({ minX: x - reach, maxX: x + g.cell + reach, minZ: z - reach, maxZ: z + g.cell + reach });
        }
      }
    }
    return out;
  }

  /**
   * Boxes that hold every place `drawnLiftAt(x, z, reach)` can be more than 0: one round each of a drawn road's points every `step` m, as wide as it
   * can reach, so they hug the road (the index's cells are tens of metres; the ground's grid under them is asked at every metre).
   */
  function drawnBoxes(reach = 0, step = 2): Bounds[] {
    const out: Bounds[] = [];
    for (const r of roads) {
      if (r.draw !== 'mesh') continue;
      const w = r.halfWidth + reach + Math.max(r.passing ? r.passing.bay : 0, r.bellmouth ? r.bellmouth.width : 0, r.mouth ? r.mouth.radius : 0) + step / 2;
      for (let s = 0; s <= r.length + step; s += step) {
        const p = pointAt(r, Math.min(s, r.length));
        out.push({ minX: p.x - w, maxX: p.x + w, minZ: p.z - w, maxZ: p.z + w });
      }
    }
    return out;
  }

  return { roads, road, onRoad, tarmacAt, hardBoxes, stoneAt, grassTrackAt, trackAt, surfaceAt, nearest, onCarriageway, pointsAlong, lanePath, passingPlaces: (id: string): PassingBay[] => got(id).bays, levelAt, ditchAt, cuttings, boundsOf, drawnLiftAt, drawnBoxes, placeOn: (id: string, x: number, z: number, reach = Infinity): RoadHit | null => { const r = byId.get(id); return r ? nearestOn(r, x, z, null, reach) : null; }, pointAt: (id: string, s: number): RoadPoint => pointAt(got(id), s) };
}

/** A road's mouths, where it stops at the edge of another: none, one, or one at each end. */
export function mouthsOf(r: Pick<Road, 'mouth' | 'farMouth'>): RoadMouth[] {
  const out: RoadMouth[] = [];
  if (r.mouth) out.push(r.mouth);
  if (r.farMouth) out.push(r.farMouth);
  return out;
}

const MOUTH_NEAR = 30; // m from a mouth that a road with two is laid by it: past there the edge it stops at says nothing of the road

/** The mouth that says how (x, z) lies on a road: its one, or of two the nearer, where either is near. */
function mouthNear(r: Pick<Road, 'mouth' | 'farMouth'>, x: number, z: number): RoadMouth | null {
  if (!r.farMouth) return r.mouth ?? null;
  return mouthsOf(r).find((m) => Math.hypot(x - m.x, z - m.z) < MOUTH_NEAR) ?? null;
}

/**
 * Where `road` runs off the yard's concrete `slab` at either end (#1447), as distances along it: [0, its length] where neither end starts on it.
 * A stone track's hardcore comes in from here rather than under the concrete.
 */
export function offSlab(road: Pick<Road, 'samples' | 'length'>, slab?: { minX: number, minZ: number, maxX: number, maxZ: number } | null): [number, number] {
  const S = road.samples;
  const on = (p: RoadSample): boolean => !!slab && p.x > slab.minX && p.x < slab.maxX && p.z > slab.minZ && p.z < slab.maxZ;
  let i = 0;
  while (i < S.length - 1 && on(S[i])) i++;
  let j = S.length - 1;
  while (j > i && on(S[j])) j--;
  return [i ? S[i].s : 0, j < S.length - 1 ? S[j].s : road.length];
}
