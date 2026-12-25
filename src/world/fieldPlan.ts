// The farm's fields as shapes (#662): each field a polygon with a kind, the lines round and between them (a hedge, a wall, a fence, a rail or
// nothing) with their gateways, and the points a girl walks through to get from one field to the next, from the layout's data (`fields`,
// `boundaries`, `gateways`, layout.js). Pure: fields.js turns this into the questions the game asks (where am I, how far is the hedge, the way round).

import { polygonEdges, edgeBetween, pointInPolygon, pointAlong, clockwise } from './polygons.ts';
import type { Pt } from './polygons.ts';
import { LATCH_GAP } from './gates.ts';

/** What a field is. `kind` on each field in the plan is one of these. */
export const FIELD_KINDS = ['grass', 'arable', 'hay', 'ley', 'wood', 'pasture', 'rough', 'yard', 'lane'];
/** What stands along a boundary. A `none` one is a line you can cross anywhere (two fields that run into each other). */
export const BOUNDARY_KINDS = ['hedge', 'wall', 'fence', 'rail', 'none'];
/**
 * The kinds a builder stands along a line today, which the map draws (#1448): the hedges (props.ts `buildHedges`), Home Ground's rails
 * (farmsteadProps.ts) and the pit's post and wire (quarryProps.ts). A wall joins them when #696 builds the farm's drystone walls; until then a
 * line of kind 'wall' is on neither the ground nor the map.
 */
export const STANDING_KINDS = ['hedge', 'rail', 'fence'];

/** A point on the plan, [x, z]. */
export type PlanPoint = readonly number[];

/** A straight line: its two ends, its length and the unit direction it runs (polygons.js). */
export interface Edge { x1: number; z1: number; x2: number; z2: number; length: number; dx: number; dz: number }

/** A gap in a boundary, `half` m either side of `at` metres along it, and whatever else says what is in it (`gate`, `shut`, `id`, `tied`). */
export interface Gap { at: number; half: number; id?: string; shut?: boolean; climb?: boolean; tied?: boolean; [k: string]: unknown }

/** A boundary's own things beyond its line: a taller `height`, a `coarse` hedge and the like. */
export type BoundaryExtra = Record<string, unknown>;

/** A boundary as the game has it: one straight stretch, see `boundary`. */
export type Boundary = Edge & { alongX: boolean | null; kind: string; gaps: Gap[] } & BoundaryExtra;

/** A field as the game has it: see `field`. */
export interface Field { name: string; kind: string; points: PlanPoint[]; edges: Edge[] }

/** The layout's data a plan is made from: see `fieldPlan`. */
export interface PlanLayout {
  fields: Array<{ name: string, kind: string, points: PlanPoint[] }>;
  boundaries: Array<{ points: PlanPoint[], kind?: string, gaps?: Gap[], [k: string]: unknown }>;
  gateways: Array<{ a: string, b: string, boundary: number, at: number, half?: number, outA?: number, outB?: number, [k: string]: unknown }>;
  wander?: Record<string, PlanPoint[]>;
}

/** A way through from field `a` to field `b`: the points either side, its gap (if it is one) and the edge it crosses. */
export interface Gateway {
  a: string;
  pa: { x: number, z: number };
  b: string;
  pb: { x: number, z: number };
  gap: Gap | null;
  via: { edge: Edge, at: number, outA: number | undefined, outB: number | undefined };
}

/** The farm's fields as shapes: see `fieldPlan`. */
export interface FieldPlan {
  fields: Field[];
  boundaries: Boundary[];
  gateways: Gateway[];
  gates: Record<string, Gap>;
  wander: Record<string, PlanPoint[]>;
}

/**
 * A boundary between points: its two ends, its kind, and gaps `{ at, half }` (`at` metres along from the first end), which a gateway
 * is. `extra` is anything the boundary carries (a taller `height`, a `coarse` hedge, a gap's gate).
 */
export function boundary(x1: number, z1: number, x2: number, z2: number, gaps: Gap[] = [], kind = 'hedge', extra: BoundaryExtra = {}): Boundary {
  const e: Edge = edgeBetween(x1, z1, x2, z2);
  return { ...e, alongX: e.dz === 0 ? true : e.dx === 0 ? false : null, kind, gaps, ...extra };
}

/** A field: its name, its kind (FIELD_KINDS) and its outline, turned clockwise if it was written the other way, with its sides worked out. */
export function field(name: string, kind: string, points: PlanPoint[]): Field {
  if (!FIELD_KINDS.includes(kind)) throw new Error(`field ${name}: unknown kind ${kind}`);
  const pts: PlanPoint[] = clockwise(points);
  return { name, kind, points: pts, edges: polygonEdges(pts) };
}

/** A gap `half` m either side of the point `at` metres along the boundary, with whatever else says what's in it (`gate`, `shut`, `id`). */
export const gap = (at: number, half: number, extra: Record<string, unknown> = {}): Gap => ({ at, half, ...extra });

/**
 * The two points a girl passes either side of a gateway: `at` metres along the edge from its first end, `outA` m out into field `a` and `outB`
 * into field `b`. Each field is its polygon (null for the country outside, which is whichever side the other is not on).
 */
export function gatewayAcross(edge: Edge, at: number, a: PlanPoint[] | null | undefined, b: PlanPoint[] | null | undefined, outA = 2.5, outB = 2.5): {
  pa: { x: number, z: number }, pb: { x: number, z: number },
} {
  const mid = pointAlong(edge, at);
  const nx = -edge.dz;
  const nz = edge.dx;
  let side = 1;
  if (a) side = pointInPolygon(a, mid.x + nx * 0.5, mid.z + nz * 0.5) ? 1 : -1;
  else if (b) side = pointInPolygon(b, mid.x + nx * 0.5, mid.z + nz * 0.5) ? -1 : 1;
  return { pa: { x: mid.x + nx * side * outA, z: mid.z + nz * side * outA }, pb: { x: mid.x - nx * side * outB, z: mid.z - nz * side * outB } };
}

/**
 * A boundary written as a list of points (`layout.boundaries`): one straight `boundary()` per stretch, each with the gaps whose centre falls on it.
 * A gap's `at` is metres along the whole line from its first point, as a gateway's is.
 */
interface Stretch { from: number; to: number; pts: [PlanPoint, PlanPoint]; gaps: Gap[] }

/** The stretch of a bent line that `at` metres along it falls on: the last one for anything past its end. */
function stretchAt(stretches: Stretch[], at: number): Stretch {
  const s = stretches.find((st, k) => at < st.to || k === stretches.length - 1);
  if (!s) throw new TypeError(`fieldPlan: no stretch at ${at}`); // a boundary has a stretch at least, so never
  return s;
}

function bentBoundary(def: PlanLayout['boundaries'][number], i: number): {
  stretches: Stretch[], place: (g: Gap) => Gap, kind: string, gaps: Gap[], extra: BoundaryExtra,
} {
  const pts = def.points;
  if (!Array.isArray(pts) || pts.length < 2) throw new Error(`boundary ${i}: needs two points or more`);
  const { points: _points, kind = 'hedge', gaps = [], ...extra } = def;
  if (!BOUNDARY_KINDS.includes(kind)) throw new Error(`boundary ${i}: unknown kind ${kind}`);
  const stretches: Stretch[] = [];
  let from = 0;
  for (let k = 0; k + 1 < pts.length; k++) {
    const e: Edge = edgeBetween(pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1]);
    stretches.push({ from, to: from + e.length, pts: [pts[k], pts[k + 1]], gaps: [] });
    from += e.length;
  }
  const place = (g: Gap): Gap => {
    const s = stretchAt(stretches, g.at);
    s.gaps.push({ ...g, at: g.at - s.from });
    return s.gaps[s.gaps.length - 1];
  };
  return { stretches, place, kind, gaps, extra };
}

/**
 * The plan for the layout, from its data (`layout.fields`, `layout.boundaries`, `layout.gateways`). Plain data, no functions: `fields` are `{ name, kind, points }`; `boundaries` are
 * `{ points, kind, gaps: [{ at, half, ...extra }], ...extra }` (`at` metres along from the first point); `gateways` are
 * `{ a, b, boundary, at, half, gate, id, shut, outA, outB }`: the way from field `a` to field `b` through the `boundary`-th boundary, `at` metres
 * along it. With a `half` it is a gap in that boundary (the one already there at `at`, if the boundary has it); without, only the way across.
 */
export function fieldPlan(layout: PlanLayout): FieldPlan {
  const fields = layout.fields.map((f) => field(f.name, f.kind, f.points));
  const polygons: Record<string, PlanPoint[]> = Object.fromEntries(fields.map((f) => [f.name, f.points]));
  const defs = layout.boundaries.map(bentBoundary);
  layout.boundaries.forEach((b, i) => {
    for (const g of b.gaps ?? []) defs[i].place({ ...g });
  });
  const gateways: Gateway[] = [];
  for (const [i, w] of layout.gateways.entries()) {
    const def = defs[w.boundary];
    if (!def) throw new Error(`gateway ${i}: no boundary ${w.boundary}`);
    for (const n of [w.a, w.b]) if (n !== 'out' && !polygons[n]) throw new Error(`gateway ${i}: no field ${n}`);
    let gapOf: Gap | null = null;
    if (w.half) {
      const { a: _a, b: _bField, boundary: _b, at, half, outA: _outA, outB: _outB, ...rest } = w;
      const was = def.stretches.flatMap((st) => st.gaps.map((x) => ({ x, st }))).find(({ x, st }) => Math.abs(st.from + x.at - at) < 1e-6);
      gapOf = was ? was.x : def.place({ at, half, ...rest });
      Object.assign(gapOf, { half, ...rest });
    }
    const st = stretchAt(def.stretches, w.at);
    const edge: Edge = edgeBetween(st.pts[0][0], st.pts[0][1], st.pts[1][0], st.pts[1][1]);
    const { pa, pb } = gatewayAcross(edge, w.at - st.from, polygons[w.a], polygons[w.b], w.outA, w.outB);
    gateways.push({ a: w.a, pa, b: w.b, pb, gap: gapOf, via: { edge, at: w.at - st.from, outA: w.outA, outB: w.outB } });
  }
  const boundaries = defs.flatMap((d) => d.stretches.map((st) => boundary(st.pts[0][0], st.pts[0][1], st.pts[1][0], st.pts[1][1], st.gaps, d.kind, d.extra)));
  const gates: Record<string, Gap> = {};
  for (const b of boundaries) for (const g of b.gaps) if (g.id) gates[g.id] = g;
  const wander: Record<string, PlanPoint[]> = Object.fromEntries(Object.entries(layout.wander ?? {}).map(([k, pts]) => [k, clockwise(pts)]));
  return { fields, boundaries, gateways, gates, wander };
}

/**
 * Where a field gate tied open stands (#1448): its gap's middle, the line's turn and the way it swings back, into the field where stock graze, and
 * `leaf`, the leaf as it stands swung open (its middle, its turn and half its length), for the placement rules.
 */
export interface TiedOpenSpot {
  id: string; x: number; z: number; yaw: number; width: number; dir: number; gap: Gap; leaf: { x: number, z: number, turn: number, half: number };
}

type Routes = readonly (readonly Pt[])[] | null | undefined;

/** The lines a tied-open leaf keeps off: the layout's reserved footpath and bridleway (`layout.reserved`). */
export function leafRoutes(reserved: { footpath?: Routes, bridleway?: Routes } | undefined): Array<readonly Pt[]> {
  return [...(reserved?.footpath ?? []), ...(reserved?.bridleway ?? [])];
}

/** m a swung leaf keeps from a footpath's or bridleway's line: the half-width kept for it (farmPlacement.ts `ROUTE_HALF`). */
const LEAF_ROUTE_CLEAR = 0.97; // (a metre until #1492 hung the leaves 2.5 cm further off their posts)

/** How far (x, z) is from the line through `pts`. */
function fromLine(pts: readonly Pt[], x: number, z: number): number {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [ax = 0, az = 0] = pts[i - 1] ?? [], [bx = 0, bz = 0] = pts[i] ?? [];
    const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
    const t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)) : 0;
    best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return best;
}

/** m: how a field gate hangs in props.ts `buildFiveBarGate`: its hinge line in from its hinge post's middle, and its posts' half width. */
export const FIELD_GATE = { hinge: 0.175, post: 0.12 };
/** How long a field gate's leaf is, `width` m between its posts' middles: from its hinge line to `LATCH_GAP` off the shutting post's face (#1492). */
export const fieldLeafLength = (width: number): number => width - FIELD_GATE.hinge - FIELD_GATE.post - LATCH_GAP;

/**
 * The field gates the plan hangs tied open (`tied` on a gateway, layout.ts `stockGates`): one in each such gateway, across its gap, swung back
 * into `stock`'s side (the first of the two fields that is one, else field `a`), or into the other where the leaf would stand on one of `routes`
 * (the footpath and the bridleway, which run inside Wet Meadow's hedges). `yaw` turns a gate built along x to lie along the line; `dir` is
 * 1 to swing it towards the gate's own -z, -1 towards +z (props.ts `buildFiveBarGate`, whose leaf this follows).
 */
export function tiedOpenSpots(gateways: readonly Gateway[], stock: readonly string[], routes: readonly (readonly Pt[])[]): TiedOpenSpot[] {
  const out: TiedOpenSpot[] = [];
  for (const w of gateways) {
    const g = w.gap;
    if (!g?.tied || !g.id) continue;
    const { edge, at } = w.via;
    const mid = pointAlong(edge, at);
    const into = stock.includes(w.a) || !stock.includes(w.b) ? w.pa : w.pb;
    const plusZ = (into.x - mid.x) * -edge.dz + (into.z - mid.z) * edge.dx > 0; // the gate's own +z is (-dz, dx) on the plan
    const yaw = Math.atan2(-edge.dz, edge.dx), width = 2 * g.half - 0.2, leafW = fieldLeafLength(width);
    const leafOf = (dir: number): TiedOpenSpot['leaf'] => {
      const swing = dir * (Math.PI / 2 + 0.08); // swung right open, as the builder hangs it
      const lx = -width / 2 + FIELD_GATE.hinge + (Math.cos(swing) * leafW) / 2, lz = (-Math.sin(swing) * leafW) / 2;
      return { x: mid.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z: mid.z - lx * Math.sin(yaw) + lz * Math.cos(yaw), turn: swing + yaw, half: leafW / 2 };
    };
    const toRoute = (l: TiedOpenSpot['leaf']): number => Math.min(...[-1, -0.5, 0, 0.5, 1].flatMap((k) =>
      routes.map((r) => fromLine(r, l.x + Math.cos(l.turn) * l.half * k, l.z - Math.sin(l.turn) * l.half * k))));
    let dir = plusZ ? -1 : 1;
    if (toRoute(leafOf(dir)) < LEAF_ROUTE_CLEAR && toRoute(leafOf(-dir)) > toRoute(leafOf(dir))) dir = -dir; // the other way only where it is clearer
    out.push({ id: g.id, x: mid.x, z: mid.z, yaw, width, dir, gap: g, leaf: leafOf(dir) });
  }
  return out;
}
