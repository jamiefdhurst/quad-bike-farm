// What the game asks of the fields, worked out from a plan (fieldPlan.js) alone: which field a point is in, how far the nearest hedge is, what
// is ahead, and the way round from one field to another through the gateways. Pure, and it knows nothing of the farm's own layout, so a field
// of any outline can be tried in a test.

import { clockwise, rectPolygon, polygonBounds, polygonEdges, pointInPolygon, outsidePolygon, nearestOnEdge, distanceToEdges, rayHitsEdge, clampIntoPolygon, notchCorners, segmentInside } from './polygons.js';
import type { Boundary, Edge, FieldPlan, PlanPoint } from './fieldPlan.ts';

/** A point on the ground. */
export interface Point { x: number; z: number }

/** A rectangle on the ground. */
export interface Rect { minX: number; maxX: number; minZ: number; maxZ: number }

/** How a way is found: `climb` (metres, on foot only) lets it go over a shut gate at that much more than its length. */
export interface Way { climb?: number }

/** What the game asks of the fields: see `createFieldMap`. */
export interface FieldMap {
  polygons: Record<string, PlanPoint[]>;
  areas: Record<string, Rect>;
  kinds: Record<string, string>;
  hedges: Boundary[];
  areaOf(x: number, z: number): string;
  inGap(h: { gaps: Array<{ at: number, half: number }> }, s: number): boolean;
  hedgeDistance(x: number, z: number): number;
  hedgedAt(x: number, z: number, reach: number): boolean;
  hedgeAhead(x: number, z: number, yaw: number): number;
  route<P extends Point>(from: P, to: P, way?: Way): Point[];
  nextWaypoint<P extends Point>(from: P, to: P, reach?: number, lane?: number, way?: Way): Point;
  inFarm(x: number, z: number, margin?: number): boolean;
  clampToArea(area: string, x: number, z: number, margin?: number): Point;
  outsideFarm(x: number, z: number): number;
}

/** A point on a way: where it is, the field it is in, and for a gateway's point its twin across the gap and what crossing costs. */
interface WayNode { p: Point; area: string; twin?: number; over?: number }

/**
 * `farm` is the farm's outline inside the outer hedges: a rectangle, or a polygon (a list of [x, z] points). `trackAt` (0..1 how much of a point is one of
 * the farm's own tracks, roads.js) makes the way between two gateways that runs along a track cost less, so the girls' routes prefer tracks (#689).
 */
export function createFieldMap(plan: Pick<FieldPlan, 'gateways' | 'boundaries' | 'fields' | 'wander'>, farm: Rect | PlanPoint[], { trackAt = null }: {
  trackAt?: ((x: number, z: number) => number) | null,
} = {}): FieldMap {
  const { gateways } = plan;
  const hedges = plan.boundaries.filter((b) => b.kind === 'hedge');
  // What stops you and what you can't see through: a hedge, a wall, a fence or a rail (not a `none` line between two fields that run together).
  const solid = plan.boundaries.filter((b) => b.kind !== 'none');

  // The fields as polygons (`polygons`), and the rectangle that holds each (`areas`) for what wants a box: the stubble drawn over a field, the map's bounds.
  const polygons: Record<string, PlanPoint[]> = {};
  const shapeEdges: Record<string, Edge[]> = {};
  const areas: Record<string, Rect> = {};
  for (const f of plan.fields) {
    polygons[f.name] = f.points;
    shapeEdges[f.name] = f.edges;
    areas[f.name] = polygonBounds(f.points);
  }
  const kinds: Record<string, string> = Object.fromEntries(plan.fields.map((f) => [f.name, f.kind]));
  const order = plan.fields.map((f) => f.name);
  const farmShape: PlanPoint[] = Array.isArray(farm) ? clockwise(farm) : rectPolygon(farm);
  const farmEdges: Edge[] = polygonEdges(farmShape);

  /** Which field (x, z) is in: 'grass', 'road', 'end', 'north', 'south', 'lane', 'hill', 'meadow' (west of the lane), 'sheep' (east of it), 'riverside' (beyond the pasture's east hedge, where the river runs), 'woods' (through the north gate), 'quarry' (the gravel pit's field, through the barley field's north hedge), or 'out' beyond the hedges. */
  function areaOf(x: number, z: number): string {
    for (const k of order) if (pointInPolygon(polygons[k], x, z, 0, shapeEdges[k])) return k;
    return 'out';
  }

  /** Whether the point `s` along a hedge (metres from its first end) is in one of its gaps. */
  const inGap = (h: { gaps: Array<{ at: number, half: number }> }, s: number): boolean => h.gaps.some((g) => Math.abs(s - g.at) < g.half);

  /** Metres to the nearest hedge line (gaps and all). Each hedge is an edge, so this is distanceToEdges, which makes no objects (#1107). */
  const hedgeDistance = (x: number, z: number): number => distanceToEdges(solid, x, z);

  /** Whether a hedge is within `reach` metres of (x, z) there is no way through: not in a gap, unless its gate is shut. */
  function hedgedAt(x: number, z: number, reach: number): boolean {
    for (const h of solid) {
      const { s, d } = nearestOnEdge(h, x, z);
      if (d < reach && !h.gaps.some((g) => !g.shut && Math.abs(s - g.at) < g.half)) return true;
    }
    return false;
  }

  /** Metres along `yaw` (0 is +z) from (x, z) to the first hedge or shut gate it would hit, not counting the open gaps; Infinity if none. */
  function hedgeAhead(x: number, z: number, yaw: number): number {
    const dx = Math.sin(yaw);
    const dz = Math.cos(yaw);
    let best = Infinity;
    for (const h of solid) {
      const hit = rayHitsEdge(x, z, dx, dz, h);
      if (!hit || hit.t >= best || h.gaps.some((g) => !g.shut && Math.abs(hit.s - g.at) < g.half)) continue;
      best = hit.t;
    }
    return best;
  }


  // A field with a notch in it (a corner that points inwards) has straight lines through it that leave it, so a way across it goes round the
  // notch's corners: they are extra points on the way, in that field.
  const notches: Record<string, Point[]> = {};
  for (const k of Object.keys(polygons)) {
    const corners: Point[] = notchCorners(polygons[k], 0.6, shapeEdges[k]);
    if (corners.length) notches[k] = corners;
  }
  /** Whether a straight line from a to b stays in field `area` (always, unless it has a notch). */
  const clear = (area: string, a: Point, b: Point): boolean => !notches[area] || segmentInside(polygons[area], a, b, shapeEdges[area]);

  /**
   * The way on foot or on a quad from `from` to `to` without going through a hedge: the gateway points to pass (and the corners of a notch to
   * go round), then `to`. Just [to] when they're in the same field and nothing is in the way. Shortest by straight lines between those points
   * (there are only a dozen gateways, so a plain Dijkstra).
   */
  // How much a walk between two gateway points costs less for running along a track: a quarter off at most, for a way that is track all along. Worked out
  // once for each pair of points at a point every 6 m, and kept by the points themselves (the gateways' own, which do not move), not by node numbers: those
  // shift whenever a gate shuts or opens, which changes which gateways are nodes.
  const TRACK_DISCOUNT = 0.25;
  const shares = new WeakMap<Point, Map<Point, number>>();
  const trackCost = (i: number, j: number, nodes: WayNode[], len: number): number => {
    if (!trackAt || i < 2 || j < 2 || len < 1) return len;
    const [a, b] = [nodes[i].p, nodes[j].p];
    let share = shares.get(a)?.get(b) ?? shares.get(b)?.get(a);
    if (share === undefined) {
      const n = Math.max(2, Math.ceil(len / 6));
      let on = 0;
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        if (trackAt(nodes[i].p.x + (nodes[j].p.x - nodes[i].p.x) * t, nodes[i].p.z + (nodes[j].p.z - nodes[i].p.z) * t) > 0.5) on++;
      }
      share = on / (n + 1);
      let fromA = shares.get(a);
      if (!fromA) shares.set(a, (fromA = new Map()));
      fromA.set(b, share);
    }
    return len * (1 - TRACK_DISCOUNT * share);
  };

  // `climb` (metres, on foot only): a shut gate is a way through too, over it, at that much more than its length (npc/gateClimb.ts, #191).
  function route<P extends Point>(from: P, to: P, { climb }: Way = {}): Point[] {
    const start = areaOf(from.x, from.z);
    const goal = areaOf(to.x, to.z);
    if (start === goal && clear(start, from, to)) return [to];
    // Nodes: 0 is `from`, 1 is `to`, then each gateway's two points, then each notch's corners.
    const nodes: WayNode[] = [{ p: from, area: start }, { p: to, area: goal }];
    for (const g of gateways) {
      const over = g.gap?.shut ? (climb !== undefined && g.gap.climb ? climb : null) : 0;
      if (over !== null) nodes.push({ p: g.pa, area: g.a, twin: nodes.length + 1, over }, { p: g.pb, area: g.b, twin: nodes.length, over });
    }
    for (const k of Object.keys(notches)) for (const p of notches[k]) nodes.push({ p, area: k });
    const dist = nodes.map(() => Infinity);
    const prev = nodes.map(() => -1);
    const done = nodes.map(() => false);
    dist[0] = 0;
    for (;;) {
      let u = -1;
      for (let i = 0; i < nodes.length; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
      if (u < 0 || u === 1) break;
      done[u] = true;
      const relax = (v: number, extra = 0): void => {
        const d = dist[u] + extra + trackCost(u, v, nodes, Math.hypot(nodes[v].p.x - nodes[u].p.x, nodes[v].p.z - nodes[u].p.z));
        if (d < dist[v]) {
          dist[v] = d;
          prev[v] = u;
        }
      };
      const { twin } = nodes[u];
      if (twin !== undefined) relax(twin, nodes[u].over);
      for (let v = 1; v < nodes.length; v++) if (v !== u && !done[v] && nodes[v].area === nodes[u].area && clear(nodes[u].area, nodes[u].p, nodes[v].p)) relax(v);
    }
    if (dist[1] === Infinity) return [to];
    const path: Point[] = [];
    for (let v = 1; v > 0; v = prev[v]) path.unshift(nodes[v].p);
    return path;
  }

  /**
   * The next point to head for on the way from `from` to `to`, skipping a point she's already within `reach` metres of, or has already passed:
   * on the far side of it along the way to the next point and (`lane` m) within a lane's width of that line. Without the second rule, a
   * gateway point 2.5 m short of a gap drew her back as she walked on through it, once she was more than `reach` past it, and she stood
   * dithering at the gap (the cattle grid's, mostly).
   */
  function nextWaypoint<P extends Point>(from: P, to: P, reach = 1.5, lane = 1.5, way: Way | undefined = undefined): Point {
    const path = route(from, to, way);
    for (let i = 0; i < path.length; i++) {
      const p = path[i];
      if (Math.hypot(p.x - from.x, p.z - from.z) <= reach) continue;
      const q = path[i + 1];
      if (q) {
        const dx = q.x - p.x;
        const dz = q.z - p.z;
        const len = Math.hypot(dx, dz) || 1;
        const along = ((from.x - p.x) * dx + (from.z - p.z) * dz) / len;
        const across = Math.abs(((from.x - p.x) * dz - (from.z - p.z) * dx) / len);
        if (along > 0 && across <= lane) continue;
      }
      return p;
    }
    return to;
  }

  /** Whether (x, z) is inside the farm's outer hedges, `margin` metres in. */
  function inFarm(x: number, z: number, margin = 0): boolean {
    return pointInPolygon(farmShape, x, z, margin, farmEdges);
  }

  /** (x, z) pulled inside the field `area` (as areaOf names it), `margin` metres in from its edges; in the hill pasture, its bottom. */
  function clampToArea(area: string, x: number, z: number, margin = 0): Point {
    const shapeOf = plan.wander[area] ?? polygons[area];
    return shapeOf ? clampIntoPolygon(shapeOf, x, z, margin) : { x, z };
  }

  /** Metres (x, z) is outside the farm's outer hedges (0 inside). */
  const outsideFarm = (x: number, z: number): number => outsidePolygon(farmShape, x, z, farmEdges);

  return { polygons, areas, kinds, hedges, areaOf, inGap, hedgeDistance, hedgedAt, hedgeAhead, route, nextWaypoint, inFarm, clampToArea, outsideFarm };
}
