// The wood through the north gate (layout.woods) and its circuit, the Hollow Run: the lie of the ground, the track's bed and berms, the humps,
// the pond, the mud, and where the trees, logs and bogs go. Pure: used by the terrain, the fields, the props, the map and the girls.
// Nothing here is drawn; the meshes are in woodsProps.ts.

import { Track } from './track.ts';
import type { RoadDef } from './roads.ts';
import { polygonEdges, pointInPolygon, outsidePolygon, polygonBounds, outsideBounds, type Bounds, type PtIn } from './polygons.ts';

/** The Fern Trail in the layout: the two-wheelers' narrow loop between the circuit's rows. */
export interface WoodsTrailData {
  name: string;
  halfWidth: number;
  depth: number;
  points: number[][];
  entrance: { x: number, z: number };
  postEvery: number;
  hop?: { at: number, len: number, r: number } | null;
  dips?: Array<{ at: number, len: number, depth: number }> | null;
  roots?: { from: number, spacing: number, count: number, rise: number } | null;
}

/** Hollow Wood in the layout (`layout.woods`): see `woodsLayout` in layout.ts. */
export interface WoodsData {
  name: string;
  minX: number; maxX: number; minZ: number; maxZ: number;
  outline?: number[][] | null;
  south?: number[][] | null;
  gate: { x: number, z?: number | null };
  circuit: { name: string, halfWidth: number, depth: number, points: number[][] };
  leadIn: number[][];
  pond?: { x: number, z: number, rx: number, rz: number, depth: number, water: number } | null;
  hump?: { x: number, z: number, r: number, rise: number } | null;
  whoops?: { count: number, from: number, spacing: number, r: number, rise: number } | null;
  bogs?: Array<{ at: number, radius: number }> | null;
  logs?: Array<{ at: number, side: number, len: number }> | null;
  deadwood?: number[][] | null;
  trail?: WoodsTrailData | null;
  oak?: { x: number, z: number, clear: number } | null;
}

/** What the wood reads of the layout: the wood, and the grass tracks that run through it. */
export interface WoodsLayout {
  woods?: WoodsData | null;
  roads?: RoadDef[] | null;
}

/** The nearest part of a loop: its distance, the segment, and which side of the way on the point is (+1 or -1). */
export interface LoopNear { d: number; i: number; side: number }

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const inRect = (r: Bounds, x: number, z: number, margin = 0): boolean => x >= r.minX + margin && x <= r.maxX - margin && z >= r.minZ + margin && z <= r.maxZ - margin;
const outside = (r: Bounds, x: number, z: number): number => Math.hypot(Math.max(r.minX - x, 0, x - r.maxX), Math.max(r.minZ - z, 0, z - r.maxZ));

const CELL = 6; // metres: the grid that finds the nearest bit of track without looking at all of it
const BERM_REACH = 4.5; // metres past the track's edge that a berm (or the nearest-track search) reaches
const BEND_RADIUS = [7, 17]; // metres: a bend this tight has a full berm, this wide none

/** Null when the layout has no wood. */
export function createWoods(layout: WoodsLayout): Woods | null {
  const w = layout.woods;
  if (!w) return null;
  return buildWoods(layout, w);
}

/** The wood's answers: see `createWoods`. */
export type Woods = ReturnType<typeof buildWoods>;

/** The wood's oaks before the props deal them each load (woodsProps.ts `buildTrees`), for the map: none yet. */
const notDealtYet = (): { x: number, z: number, s: number }[] | null => null;

function buildWoods(layout: WoodsLayout, w: WoodsData) {
  const rect = { minX: w.minX, maxX: w.maxX, minZ: w.minZ, maxZ: w.maxZ };
  const c = w.circuit;
  const half = c.halfWidth;
  const track = new Track(c.points, 30);
  const pts = track.points;
  const n = pts.length;
  const pond = w.pond ?? null;
  // The new farm's wood is the shape of its field (`outline`, game metres), cut by the farm's outline at one corner, with its gate part way along a south
  // side that is not quite level (`south`, its two ends): the rectangle is then only its bounds. Today's wood is its rectangle, with the gate in its south side.
  const outline = w.outline ?? null;
  const outlineEdges = outline ? polygonEdges(outline) : undefined;
  const outlineBox = outline ? polygonBounds(outline) : null; // 40 m past it the wood's weight is nothing, without walking the outline (#1107)
  const southZ = (x: number): number => {
    if (!w.south) return rect.maxZ;
    const [[x0, z0], [x1, z1]] = w.south;
    return z0 + ((z1 - z0) * clamp((x - x0) / (x1 - x0 || 1), 0, 1));
  };
  const gateZ = w.gate.z ?? rect.maxZ;

  /** The point `metres` round the circuit from its first control point (the junction with the lead-in). */
  const at = (metres: number): { x: number, z: number, tx: number, tz: number } => track.sample(metres / track.totalLength);

  // How tight the circuit bends at each sample, and which way (+1 or -1, as the sign of the cross product of the way on and the way after).
  const bend = new Float32Array(n);
  const turn = new Int8Array(n);
  for (let i = 0; i < n; i++) {
    const a = pts[(i - 5 + n) % n];
    const b = pts[i];
    const d = pts[(i + 5) % n];
    const ab = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const bd = Math.hypot(d[0] - b[0], d[1] - b[1]);
    const ad = Math.hypot(d[0] - a[0], d[1] - a[1]);
    const cross = (b[0] - a[0]) * (d[1] - b[1]) - (b[1] - a[1]) * (d[0] - b[0]);
    const radius = Math.abs(cross) < 1e-9 ? Infinity : (ab * bd * ad) / (2 * Math.abs(cross));
    bend[i] = 1 - smoothstep(BEND_RADIUS[0], BEND_RADIUS[1], radius);
    turn[i] = cross > 0 ? 1 : -1;
  }

  /**
   * A grid of a loop's segments, so a query looks at the few near it. Returns a function: the nearest part of the loop within `reach` of
   * (x, z), as its distance, the segment, and which side of the way on the point is (+1 or -1).
   */
  const nearestOf = (loop: ReadonlyArray<readonly number[]>, reach: number): (x: number, z: number) => LoopNear => {
    const m = loop.length;
    const grid = new Map<number, number[]>();
    const key = (ix: number, iz: number): number => ix * 4096 + iz;
    for (let i = 0; i < m; i++) {
      const a = loop[i];
      const b = loop[(i + 1) % m];
      const x0 = Math.floor((Math.min(a[0], b[0]) - reach) / CELL);
      const x1 = Math.floor((Math.max(a[0], b[0]) + reach) / CELL);
      const z0 = Math.floor((Math.min(a[1], b[1]) - reach) / CELL);
      const z1 = Math.floor((Math.max(a[1], b[1]) + reach) / CELL);
      for (let ix = x0; ix <= x1; ix++) {
        for (let iz = z0; iz <= z1; iz++) {
          const k = key(ix + 2048, iz + 2048);
          const list = grid.get(k);
          if (list) list.push(i);
          else grid.set(k, [i]);
        }
      }
    }
    return (x: number, z: number): LoopNear => {
      const list = grid.get(key(Math.floor(x / CELL) + 2048, Math.floor(z / CELL) + 2048));
      if (!list) return NONE;
      let best = Infinity;
      let bi = -1;
      let side = 0;
      for (const i of list) {
        const a = loop[i];
        const b = loop[(i + 1) % m];
        const abx = b[0] - a[0];
        const abz = b[1] - a[1];
        const len2 = abx * abx + abz * abz;
        const t = clamp(len2 > 0 ? ((x - a[0]) * abx + (z - a[1]) * abz) / len2 : 0, 0, 1);
        const dx = x - (a[0] + abx * t);
        const dz = z - (a[1] + abz * t);
        const d2 = dx * dx + dz * dz;
        if (d2 < best) {
          best = d2;
          bi = i;
          side = abx * dz - abz * dx > 0 ? 1 : -1;
        }
      }
      return { d: Math.sqrt(best), i: bi, side };
    };
  };
  const NONE: LoopNear = { d: Infinity, i: -1, side: 0 };
  /** The nearest part of the circuit within reach of (x, z): its distance, the segment, and which side of the way on the point is (+1 or -1). */
  const nearest = nearestOf(pts, half + BERM_REACH);

  /** Metres from (x, z) to the nearest point of a line through `list` ([x, z] pairs). */
  const lineDistance = (list: readonly PtIn[], x: number, z: number): number => {
    let best = Infinity;
    for (let i = 0; i < list.length - 1; i++) {
      const [ax, az] = list[i];
      const dx = list[i + 1][0] - ax;
      const dz = list[i + 1][1] - az;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      best = Math.min(best, Math.hypot(x - (ax + dx * t), z - (az + dz * t)));
    }
    return best;
  };
  /** Metres to the circuit or the lead-in, whichever is nearer (Infinity when neither is within reach). */
  const trackDistance = (x: number, z: number): number => Math.min(nearest(x, z).d, lineDistance(w.leadIn, x, z));

  const pondR = (x: number, z: number): number => (pond ? Math.hypot((x - pond.x) / pond.rx, (z - pond.z) / pond.rz) : Infinity);
  const pondCut = (x: number, z: number): number => {
    const r = pondR(x, z);
    return r >= 1 || !pond ? 0 : pond.depth * (1 - smoothstep(0.3, 1, r));
  };

  // The whoops: small humps across the track, one after another, as [x, z, tx, tz].
  const wh = w.whoops;
  const whoops: Array<{ x: number, z: number, tx: number, tz: number }> = [];
  for (let k = 0; wh && k < wh.count; k++) {
    const p = at(wh.from + k * wh.spacing);
    whoops.push(p);
  }

  // Bogs and logs, placed by how far round the circuit they are.
  const bogs = (w.bogs ?? []).map((b) => {
    const p = at(b.at);
    return { x: p.x, z: p.z, radius: b.radius };
  });
  const logs = (w.logs ?? []).map((l) => {
    const p = at(l.at);
    const nx = -p.tz; // across the track
    const nz = p.tx;
    const lat = l.side * (half + 0.35 - l.len / 2);
    return { x: p.x + nx * lat, z: p.z + nz * lat, yaw: Math.atan2(-nz, nx), len: l.len, r: 0.28 };
  });
  const deadwood = (w.deadwood ?? []).map(([x, z, yaw, len]: PtIn) => ({ x, z, yaw, len, r: 0.24 }));

  // The Fern Trail: a narrow loop for the two-wheelers between the circuit's rows (null when the layout has none).
  const tr = w.trail ?? null;
  const trailHalf = tr ? tr.halfWidth : 0;
  const trailTrack = tr ? new Track(tr.points, 30) : null;
  const trailNearest = trailTrack ? nearestOf(trailTrack.points, trailHalf + 2.6) : null;
  /** The track of the trail, which a wood without one has none of. */
  const trailOf = (): Track => {
    if (!trailTrack) throw new TypeError('the wood has no trail'); // reading its length threw
    return trailTrack;
  };
  /** The point `metres` round the trail from its first control point (by the lead-in). */
  const trailAt = (metres: number): { x: number, z: number, tx: number, tz: number } => {
    const trailTrack = trailOf();
    return trailTrack.sample((((metres % trailTrack.totalLength) + trailTrack.totalLength) % trailTrack.totalLength) / trailTrack.totalLength);
  };
  /** Metres round the trail of its segment `i`. */
  const trailMetres = (i: number): number => trailOf().lengths[i];
  /** The thing laid across the trail `metres` round: where it is, its yaw (its long side across the way) and `len` m of it. */
  const across = <E extends object>(metres: number, len: number, extra: E): { x: number, z: number, yaw: number, len: number, at: number } & E => {
    const p = trailAt(metres);
    return { x: p.x, z: p.z, yaw: Math.atan2(-p.tx, -p.tz), len, at: metres, ...extra };
  };
  const hop = tr?.hop ? across(tr.hop.at, tr.hop.len, { r: tr.hop.r }) : null;
  const dips = tr ? (tr.dips ?? []).map((d) => ({ ...d, ...trailAt(d.at) })) : [];
  // Clusters of roots across the trail, three to a cluster at slightly different angles, none where it crosses the circuit or by the log or a dip.
  const trailDistanceToCircuit = (m: number): number => {
    const p = trailAt(m);
    return nearest(p.x, p.z).d;
  };
  const roots: Array<ReturnType<typeof across<{ r: number, k: number }>>> = [];
  if (tr?.roots && trailTrack) {
    const ro = tr.roots;
    for (let m = ro.from, k = 0; m < trailTrack.totalLength - 6; m += ro.spacing, k++) {
      if (trailDistanceToCircuit(m) < half + trailHalf + 2.5) continue;
      if (hop && Math.abs(m - hop.at) < 8) continue;
      if (dips.some((d) => Math.abs(m - d.at) < d.len / 2 + 3)) continue;
      for (let j = 0; j < ro.count; j++) {
        const jitter = Math.sin((k * 7 + j * 3) * 1.7); // -1..1, the same every load
        roots.push(across(m + j * 0.9 - 0.9 + jitter * 0.3, 2 * trailHalf + 1.1 + (jitter + 1) * 0.3, { r: ro.rise + 0.02 * (jitter + 1) / 2, k }));
        roots[roots.length - 1].yaw += jitter * 0.35;
      }
    }
  }
  // Way-marker posts every `postEvery` m on the right of the way on, just off the edge, none on a crossing.
  const posts: Array<{ x: number, z: number, yaw: number, at: number }> = [];
  if (tr && trailTrack) {
    for (let m = tr.postEvery * 0.5; m < trailTrack.totalLength - 4; m += tr.postEvery) {
      const p = trailAt(m);
      if (nearest(p.x, p.z).d < half + trailHalf + 2.5) continue;
      posts.push({ x: p.x - p.tz * (trailHalf + 0.7), z: p.z + p.tx * (trailHalf + 0.7), yaw: Math.atan2(-p.tx, -p.tz), at: m }); // facing back along the way on
    }
  }

  /**
   * The wood's ground at (x, z), relative to the farm's gentle rolling (terrainHeight.ts adds it to baseHeight): a little roll, the swell
   * between the rows, the pond's bowl, then the circuit's bed, the berms on the outside of its tight bends, and the whoops. It runs in
   * over the first 14 m from the wood's hedge, so there is no step at the gate.
   */
  function profile(x: number, z: number): number {
    const edge = smoothstep(0, 14, southZ(x) - z);
    if (edge <= 0) return 0;
    let h = 0.4 * Math.sin(x * 0.21 + 1.3) * Math.sin(z * 0.17 + 0.4) + 0.25 * Math.sin(x * 0.11 - z * 0.13 + 2);
    const hump = w.hump;
    if (hump) h += hump.rise * (1 - smoothstep(0, 1, Math.hypot(x - hump.x, z - hump.z) / hump.r));
    if (pond) h -= 0.9 * (1 - smoothstep(0, 1, Math.hypot(x - pond.x, z - pond.z) / 26));
    h -= pondCut(x, z);
    const near = nearest(x, z);
    if (near.i >= 0) {
      const d = near.d;
      h -= c.depth * (1 - smoothstep(half * 0.75, half + 0.5, d));
      // A berm on the outside of a tight bend, from the track's edge out.
      if (near.side !== turn[near.i]) {
        h += 0.5 * bend[near.i] * smoothstep(half * 0.9, half + 0.9, d) * (1 - smoothstep(half + 1.2, half + 1.2 + BERM_REACH - 1.2, d));
      }
    }
    if (wh) for (const p of whoops) {
      const vx = x - p.x;
      const vz = z - p.z;
      const along = vx * p.tx + vz * p.tz;
      const across = vx * p.tz - vz * p.tx;
      if (Math.abs(along) < wh.r && Math.abs(across) < half + 2.5) {
        h += wh.rise * (1 - smoothstep(0, wh.r, Math.abs(along))) * (1 - smoothstep(half + 0.5, half + 2.5, Math.abs(across)));
      }
    }
    if (tr && trailNearest) {
      const t = trailNearest(x, z);
      if (t.i >= 0) {
        h -= tr.depth * (1 - smoothstep(trailHalf * 0.7, trailHalf + 0.5, t.d));
        for (const dip of dips) {
          const along = Math.abs(trailMetres(t.i) - dip.at);
          if (along < dip.len / 2) h -= dip.depth * (1 - smoothstep(0, 1, along / (dip.len / 2))) * (1 - smoothstep(trailHalf + 0.4, trailHalf + 2.4, t.d));
        }
      }
    }
    // The lead-in from the gate is bedded like the circuit.
    h -= c.depth * (1 - smoothstep(half * 0.75, half + 0.5, lineDistance(w.leadIn, x, z)));
    return h * edge;
  }

  /** 0..1 how much of the ground at (x, z) is the wood's own rather than the farmland round it, fading out over 40 m beyond its hedges. */
  function weight(x: number, z: number): number {
    if (outline && outlineBox && outsideBounds(outlineBox, x, z) >= 40) return 0;
    return 1 - smoothstep(0, 40, outline ? outsidePolygon(outline, x, z, outlineEdges) : outside(rect, x, z));
  }

  /** 0..1 how much water stands at (x, z): the pond, where it is cut deeper than the water stands. */
  function waterAt(x: number, z: number): number {
    if (!pond || pondR(x, z) >= 1) return 0;
    const dry = pond.depth - pond.water;
    return clamp((pondCut(x, z) - dry) / (pond.water * 0.5), 0, 1);
  }

  /** 0..1 mud: churned along the circuit and the lead-in, and round the pond's shore. */
  function mudAt(x: number, z: number): number {
    if (!inWoods(x, z, -3)) return 0;
    let m = 0.85 * (1 - smoothstep(half * 0.7, half + 0.6, nearest(x, z).d));
    m = Math.max(m, 0.7 * (1 - smoothstep(half * 0.7, half + 0.6, lineDistance(w.leadIn, x, z))));
    if (pond) m = Math.max(m, 0.8 * (1 - smoothstep(1, 1.3, pondR(x, z))));
    if (tr && trailNearest) {
      // The trail is packed earth, damp only in the dips.
      const t = trailNearest(x, z);
      if (t.i >= 0) {
        const on = 1 - smoothstep(trailHalf * 0.7, trailHalf + 0.5, t.d);
        const wet = dips.some((dip) => Math.abs(trailMetres(t.i) - dip.at) < dip.len / 2) ? 0.55 : 0;
        m = Math.max(m, on * (0.12 + wet));
      }
    }
    return m;
  }

  const inWoods = (x: number, z: number, margin = 0): boolean => (outline ? pointInPolygon(outline, x, z, margin, outlineEdges) : inRect(rect, x, z, margin));
  /** Whether (x, z) is some way in from the gate: where a girl following you stops short and waits (`waitSpot`) rather than driving in among the trees. */
  const pastGate = (x: number, z: number): boolean => inWoods(x, z) && z < gateZ - 8;
  const waitSpot = { x: w.gate.x + 3, z: gateZ - 3.5 };

  // The grass boundary track (#689) goes through the wood along its edge: no trunk or bush stands in it, nor within a verge of it. Only the pieces of a road
  // in the wood's own reach are kept, each a pair of its points, so the stretch that leaves the wood and comes back is not joined across it.
  const tracks: Array<{ half: number, pts: PtIn[] }> = [];
  for (const r of layout.roads ?? []) {
    if (r.surface !== 'grass') continue;
    for (let i = 0; i + 1 < r.points.length; i++) {
      if (inWoods(r.points[i][0], r.points[i][1], -25) || inWoods(r.points[i + 1][0], r.points[i + 1][1], -25)) tracks.push({ half: r.halfWidth, pts: [r.points[i], r.points[i + 1]] });
    }
  }

  /** Whether a trunk may stand at (x, z): inside the hedges, clear of the track, the pond, the bogs and the logs. `clear` is the room left beside the track. */
  function treeOk(x: number, z: number, clear = 2.6): boolean {
    if (!inWoods(x, z, 3.5)) return false;
    if (trackDistance(x, z) < half + clear) return false;
    if (trailNearest && trailNearest(x, z).d < trailHalf + (clear > 2 ? 1.1 : 0.5)) return false; // close enough to steer round, not to block it
    if (pondR(x, z) < 1.5) return false;
    for (const t of tracks) if (lineDistance(t.pts, x, z) < t.half + clear) return false;
    if (w.oak && Math.hypot(x - w.oak.x, z - w.oak.z) < w.oak.clear) return false; // the veteran oak's glade
    for (const b of bogs) if (Math.hypot(x - b.x, z - b.z) < b.radius + 1.5) return false;
    for (const l of [...logs, ...deadwood]) if (Math.hypot(x - l.x, z - l.z) < 2.5 + l.len / 2) return false;
    if (hop && Math.hypot(x - hop.x, z - hop.z) < 2.5) return false;
    if (tr && Math.hypot(x - tr.entrance.x, z - tr.entrance.z) < 2.5) return false; // the sign
    return true;
  }

  return {
    oaks: notDealtYet(), rect, name: w.name, circuitName: c.name, trailName: tr?.name ?? null, trailTrack, trailHalf, trailDepth: tr?.depth ?? 0, track, leadIn: w.leadIn, halfWidth: half, pond, bogs, logs, deadwood, whoops, gate: w.gate, waitSpot,
    trail: tr ? { name: tr.name, entrance: tr.entrance, hop, dips, roots, posts } : null, trailAt, trailNearest, trailMetres,
    at, nearest, trackDistance, lineDistance, profile, weight, waterAt, pondCut, mudAt, inWoods, pastGate, treeOk,
    outline, outside: (x: number, z: number): number => (outline ? outsidePolygon(outline, x, z, outlineEdges) : outside(rect, x, z)),
  };
}

/**
 * Where the oaks and the bushes go in the wood: random spots, thinned into clearings by a slow patchy pattern, no two oaks closer than 6 m,
 * none on the track or in the pond. `random` is a function giving 0..1. Returns { trees: [[x, z, scale]], bushes: [[x, z]] }.
 */
export function woodsPlants(woods: Woods, layout: { woods?: { trees: number, bushes: number } | null }, random: () => number): { trees: number[][], bushes: number[][] } {
  const w = layout.woods;
  if (!w) throw new TypeError('the layout has no wood'); // reading its trees threw
  const r = woods.rect;
  const patch = (x: number, z: number): number => 0.5 + 0.25 * Math.sin(x * 0.06 + z * 0.045 + 0.7) + 0.25 * Math.sin(z * 0.09 - x * 0.04 + 2.1);
  const trees: number[][] = [];
  for (let tries = 0; trees.length < w.trees && tries < 40000; tries++) {
    const x = r.minX + 3.5 + random() * (r.maxX - r.minX - 7);
    const z = r.minZ + 3.5 + random() * (r.maxZ - r.minZ - 7);
    if (random() > 0.2 + 0.8 * patch(x, z)) continue;
    if (!woods.treeOk(x, z)) continue;
    if (trees.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < 6)) continue;
    trees.push([x, z, 0.9 + random() * 0.9]);
  }
  const bushes: number[][] = [];
  for (let tries = 0; bushes.length < w.bushes && tries < 20000; tries++) {
    const x = r.minX + 2.5 + random() * (r.maxX - r.minX - 5);
    const z = r.minZ + 2.5 + random() * (r.maxZ - r.minZ - 5);
    if (!woods.treeOk(x, z, 1.6)) continue;
    bushes.push([x, z]);
  }
  return { trees, bushes };
}
