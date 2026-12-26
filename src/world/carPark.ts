// The pub's car park (#1536), as numbers: the low wall round it with a planted strip inside it along the road, the way through the wall and down the bank to the
// pub's door, its painted lines and its board by the way in. carParkProps.ts draws it, villagePlaces.ts lists what is solid. The bays themselves are `carParkBays`
// (villagePlaces.ts); the pavement's dropped ends either side of the way in are village.ts's `crossing`. Pure: no Three.js, no DOM.

import type { Bounds } from './polygons.ts';
import type { WallSide } from './wallLay.ts';
import type { Bay } from './villagePlaces.ts';
import { giveWaySlabs, type PaintSlab, type RoadMouth, type XZ } from './roadMouth.ts';
import { streamFor } from './propStreams.ts';

/** The car park's rectangle and its way in on its south side. */
export type CarParkRect = Bounds & { entry: { minX: number, maxX: number } };

/** m: the wall's height with its coping, how thick it is, its square piers and how high they are, and the longest a length of it is (streetGardenProps.ts `copedWall`'s). */
export const CAR_PARK_WALL = { h: 0.72, thick: 0.34, pier: 0.44, tall: 0.86, piece: 1.6 };
/** m: the kerb round the tarmac, and how far the planted strip runs from it to the wall's near face along the road. */
export const CAR_PARK_KERB = { wide: 0.2, up: 0.14 };
const STRIP = 1.38;
/** m: the wall's middle from the tarmac's edge at the sides, its near face just over the back of the kerb, and along the road, past the strip. */
const SIDE = CAR_PARK_KERB.wide + CAR_PARK_WALL.thick / 2 - 0.02;
const ROADSIDE = CAR_PARK_KERB.wide + STRIP + CAR_PARK_WALL.thick / 2;
/** m: how far each side wall runs north of the tarmac, in under the hedge there. */
const INTO_HEDGE = 0.6;

/** m: the way down to the pub: how wide it is, how far the pub's terrace starts from the pub (villageFronts.ts), and how deep each step's tread is at most. */
export const PUB_WAY = { wide: 1.6, terrace: 0.3, tread: 0.46 };
/** m: what each step's tread is over the ground at its middle, and how much of the bank's slope it keeps: the rest is the step down to the next. */
export const PUB_TREAD = { lift: 0.08, slope: 0.75 };

/** m: the board by the way in, its foot's height over the ground and its posts' half gap. */
export const CAR_PARK_BOARD = { wide: 1.2, high: 0.6, foot: 0.78, posts: 0.5, post: 0.09 };

/** A shrub in the strip: where it stands and how tall it is. */
export interface StripShrub { x: number; z: number; h: number }

export interface CarParkEdge {
  /** The wall in straight lengths, each between two piers or a pier and the hedge. */
  walls: WallSide[];
  piers: XZ[];
  /** The two planted strips along the road, either side of the way in, inside their kerbs. */
  beds: Bounds[];
  /** The kerbs' own rectangles: round the tarmac on the west, east and south, and in along each side of the way in to the wall. */
  kerbs: Bounds[];
  shrubs: StripShrub[];
  /** The way down the bank, from the wall's line to the pub's terrace. */
  way: Bounds;
  /** Where each step's tread begins along it, from the top, and its last one's end. */
  treads: number[];
  /** The handrail down its north side: its posts, from the top. */
  rail: XZ[];
  board: XZ;
}

/** m from the way in within which nothing in the strip is over knee height, so who pulls out sees along the pavement. */
const SEEN = 4;

/** The car park's edge, for the rectangle `c` of a pub whose west wall is at `pubX`. `bays` says where the disabled one is, which the way through is beside. */
export function carParkEdge(c: CarParkRect, bays: readonly Bay[], pubX: number): CarParkEdge {
  const [west, east, south] = [c.minX - SIDE, c.maxX + SIDE, c.maxZ + ROADSIDE];
  const top = c.minZ - INTO_HEDGE;
  const { pier } = CAR_PARK_WALL;
  const badge = bays.find((b) => b.disabled);
  if (!badge) throw new TypeError('a car park with no disabled bay');
  // The way through is level with the clear space behind the disabled bay, so you go straight out of it.
  const wayZ = c.minZ + badge.z - BADGE.behind / 2 - 0.35;
  const way = { minX: c.maxX, maxX: pubX - PUB_WAY.terrace, minZ: wayZ - PUB_WAY.wide / 2, maxZ: wayZ + PUB_WAY.wide / 2 };
  const [inWest, inEast] = [c.entry.minX - 0.13 - pier / 2, c.entry.maxX + 0.13 + pier / 2];
  const [north, down] = [way.minZ - pier / 2, way.maxZ + pier / 2];
  const piers = [{ x: west, z: south }, { x: inWest, z: south }, { x: inEast, z: south }, { x: east, z: south }, { x: east, z: down }, { x: east, z: north }];
  const p = pier / 2 - 0.03; // (each length runs a little into the pier it ends on)
  const walls: WallSide[] = [
    { from: [west, top], to: [west, south - p] }, { from: [west + p, south], to: [inWest - p, south] },
    { from: [inEast + p, south], to: [east - p, south] }, { from: [east, south - p], to: [east, down + p] }, { from: [east, north - p], to: [east, top] },
  ];
  const k = CAR_PARK_KERB.wide;
  const near = south - CAR_PARK_WALL.thick / 2;
  const kerbs = [
    { minX: c.minX - k, maxX: c.minX, minZ: c.minZ, maxZ: c.maxZ },
    { minX: c.maxX, maxX: c.maxX + k, minZ: c.minZ, maxZ: way.minZ }, { minX: c.maxX, maxX: c.maxX + k, minZ: way.maxZ, maxZ: c.maxZ },
    { minX: c.minX - k, maxX: c.entry.minX, minZ: c.maxZ, maxZ: c.maxZ + k }, { minX: c.entry.maxX, maxX: c.maxX + k, minZ: c.maxZ, maxZ: c.maxZ + k },
    { minX: c.entry.minX - k, maxX: c.entry.minX, minZ: c.maxZ + k, maxZ: near + 0.02 }, { minX: c.entry.maxX, maxX: c.entry.maxX + k, minZ: c.maxZ + k, maxZ: near + 0.02 },
  ];
  const beds = [
    { minX: c.minX - 0.2, maxX: c.entry.minX - k + 0.02, minZ: c.maxZ + k - 0.02, maxZ: near + 0.05 },
    { minX: c.entry.maxX + k - 0.02, maxX: c.maxX + 0.2, minZ: c.maxZ + k - 0.02, maxZ: near + 0.05 },
  ];
  const n = Math.ceil((way.maxX - way.minX) / PUB_WAY.tread);
  const treads = Array.from({ length: n + 1 }, (_, i) => way.minX + ((way.maxX - way.minX) * i) / n);
  const [railFrom, railTo] = [east + pier / 2 + 0.35, way.maxX - 0.25];
  const rail = [0, 1, 2, 3].map((i) => ({ x: railFrom + ((railTo - railFrom) * i) / 3, z: way.minZ - 0.08 }));
  // On the far side from the traffic that comes along the near half of the street, which who pulls out has to see.
  const board = { x: inEast + 1.35, z: south - CAR_PARK_WALL.thick / 2 - 0.3 };
  return { walls, piers, beds, kerbs, shrubs: stripShrubs(c, beds, board), way, treads, rail, board };
}

/** The strip's shrubs, at uneven places and heights, on numbers of their own; none where the board stands, and low by the way in. */
function stripShrubs(c: CarParkRect, beds: readonly Bounds[], board: XZ): StripShrub[] {
  const random = streamFor('carParkStrip');
  return beds.flatMap((b) => {
    const out: StripShrub[] = [];
    for (let x = b.minX + 0.6; x < b.maxX - 0.4; x += 0.95 + random() * 0.45) {
      const z = (b.minZ + b.maxZ) / 2 + 0.16 + (random() - 0.5) * 0.36;
      const h = 0.58 + random() * 0.22;
      const off = Math.max(c.entry.minX - x, x - c.entry.maxX);
      if (Math.abs(x - board.x) < CAR_PARK_BOARD.wide / 2 + 0.25) continue;
      out.push({ x, z, h: off < SEEN ? Math.min(h, 0.5) : h });
    }
    return out;
  });
}

/** How far down the way to the pub the drawn tread's top is at x, over the ground `at` says: each step keeps `slope` of the bank's fall under it. */
export function treadTop(edge: Pick<CarParkEdge, 'treads'>, i: number, x: number, at: (x: number) => number): number {
  const mid = at((edge.treads[i] + edge.treads[i + 1]) / 2);
  return mid + (at(x) - mid) * PUB_TREAD.slope + PUB_TREAD.lift;
}

// The paint ------------------------------------------------------------------------------------------------------------------------------------------------------------------

/** m: a bay's line and the bar across its end, and the strips of the hatching beside and behind the disabled bay, the gap between them being the same again. */
export const BAY_LINE = { wide: 0.1, bar: 0.6, back: 0.2 };
/** m: the disabled bay's own width of its `BAY.disabledW`, the rest being the hatched zone beside it, and the hatched zone behind it. */
export const BADGE = { wide: 2.4, behind: 1.2 };
const HATCH = { wide: 0.1, every: 0.62 };

const slab = (x0: number, x1: number, z0: number, z1: number): PaintSlab => ({ left: [{ x: x0, z: z0 }, { x: x0, z: z1 }], right: [{ x: x1, z: z0 }, { x: x1, z: z1 }] });

/** Diagonal strips over a rectangle, each cut where the rectangle ends. */
function hatched(r: Bounds): PaintSlab[] {
  const out: PaintSlab[] = [];
  const across = HATCH.wide * Math.SQRT2;
  // A strip is where (x - r.minX) + (z - r.minZ) is between s and s + across; cut into slabs along x where either of its edges leaves the rectangle.
  const [w, d] = [r.maxX - r.minX, r.maxZ - r.minZ];
  for (let s = HATCH.every / 2; s < w + d - 0.1; s += HATCH.every) {
    const edges = [0, w, s, s + across, s - d, s + across - d].filter((v) => v >= 0 && v <= w).sort((a, b) => a - b);
    const line = (from: number) => (x: number): number => Math.max(0, Math.min(d, from - x));
    const [lo, hi] = [line(s), line(s + across)];
    for (let i = 0; i + 1 < edges.length; i++) {
      const [a, b] = [edges[i], edges[i + 1]];
      const mid = (a + b) / 2;
      if (b - a < 1e-3 || hi(mid) - lo(mid) < 1e-3) continue;
      const at = (x: number, f: (x: number) => number): XZ => ({ x: r.minX + x, z: r.minZ + f(x) });
      // (Where a strip comes to a point it is left 2 mm wide: a face with two corners in one place has no way it faces, and is drawn black.)
      const top = (x: number): number => Math.max(hi(x), lo(x) + 0.002);
      out.push({ left: [at(a, lo), at(b, lo)], right: [at(a, top), at(b, top)], ends: false });
    }
  }
  return out;
}

/** The lines of the bays in the world: a divider each side of every bay with a bar across its end in the aisle, all square to it, and the disabled bay's box with its hatching. */
export function bayLines(c: CarParkRect, bays: readonly Bay[]): PaintSlab[] {
  const { wide, bar, back } = BAY_LINE;
  const half = wide / 2;
  const [w, d] = [c.maxX - c.minX, c.maxZ - c.minZ];
  const out: PaintSlab[] = [];
  const at = (x0: number, x1: number, z0: number, z1: number): void => { out.push(slab(c.minX + x0, c.minX + x1, c.minZ + z0, c.minZ + z1)); };
  const badge = bays.find((b) => b.disabled);
  for (const row of ['north', 'south'] as const) {
    const xs = [...new Set(bays.filter((b) => b.row === row && !b.disabled).flatMap((b) => [b.x, b.x + b.w]).map((v) => Math.round(v * 1e4) / 1e4))];
    for (const x of xs) {
      if (row === badge?.row && Math.abs(x - badge.x) < 0.01) continue; // the box's own side
      const mouth = row === 'north' ? back + bays[0].d : d - back - bays[0].d;
      if (row === 'north') at(x - half, x + half, back, mouth - half);
      else at(x - half, x + half, mouth + half, d - back);
      at(Math.max(half, x - bar / 2), Math.min(w - half, x + bar / 2), mouth - half, mouth + half);
    }
  }
  if (badge) {
    const [x0, x1, x2] = [badge.x, badge.x + BADGE.wide, badge.x + badge.w];
    const [z0, z1, z2] = [badge.z - BADGE.behind, badge.z, badge.z + badge.d];
    for (const z of [z0, z1]) at(x0 - half, x2 + half, z - half, z + half);
    for (const x of [x0, x2]) at(x - half, x + half, z0 + half, z1 - half);
    for (const x of [x0, x1, x2]) at(x - half, x + half, z1 + half, z2);
    const inner = (a: number, b: number, e: number, f: number): Bounds => ({ minX: c.minX + a + half, maxX: c.minX + b - half, minZ: c.minZ + e + half, maxZ: c.minZ + f });
    out.push(...hatched(inner(x1, x2, z1, z2)), ...hatched(inner(x0, x2, z0, z1 - half)));
  }
  return out;
}

/** Points round part of a circle, `from` to `to` in turns, right (u) and up (v). */
const arc = (u: number, v: number, r: number, from: number, to: number, n: number): Array<[number, number]> =>
  Array.from({ length: n + 1 }, (_, i) => { const a = (from + ((to - from) * i) / n) * Math.PI * 2; return [u + Math.cos(a) * r, v + Math.sin(a) * r]; });

/** The wheelchair symbol, `tall` m high, in strokes: head, back and seat, leg, arm and the wheel's open arc. Upright to who drives into a bay of the south row. */
export function badgeSymbol(cx: number, cz: number, tall = 1.5): PaintSlab[] {
  // Who comes to it faces south (+z), so up the symbol is +z and its right is -x.
  const put = ([u, v]: readonly [number, number]): XZ => ({ x: cx - u * tall, z: cz + v * tall });
  const stroke = (points: ReadonlyArray<readonly [number, number]>, wide: number): PaintSlab => {
    const sides = points.map(([u, v], i) => {
      const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [nu, nv] = [(-(b[1] - a[1]) / long) * (wide / 2), ((b[0] - a[0]) / long) * (wide / 2)];
      return [put([u + nu, v + nv]), put([u - nu, v - nv])] as const;
    });
    return { left: sides.map((s) => s[0]), right: sides.map((s) => s[1]) };
  };
  const head = arc(-0.1, 0.41, 0.085, 0, 0.5, 8);
  return [
    { left: head.map(put), right: head.map(([u, v]) => put([u, 0.82 - v])), ends: false },
    stroke([[-0.1, 0.3], [-0.085, -0.015]], 0.13), // the back
    stroke([[-0.018, 0.13], [0.17, 0.13]], 0.07), // the arm
    stroke([[-0.15, -0.065], [0.2, -0.065]], 0.1), // the seat
    stroke([[0.175, -0.117], [0.3, -0.39]], 0.1), // the leg
    stroke([[0.35, -0.37], [0.43, -0.33]], 0.08), // the foot
    stroke(arc(-0.1, -0.2, 0.27, 0.36, 0.955, 18), 0.075), // the wheel, open at the front
  ];
}

/** The way out as a mouth onto the street, square to it with no corners of its own (the pavement's kerbs drop to it), for the street's own give-way line to be laid across. */
export function carParkMouth(c: CarParkRect, street: { z: number, tx: number, tz: number }, half: number): RoadMouth {
  return {
    x: (c.entry.minX + c.entry.maxX) / 2, z: street.z, tx: street.tx, tz: street.tz, nx: street.tz, nz: -street.tx,
    half, edge: 0, bend: 0, lean: 0, halfWidth: (c.entry.maxX - c.entry.minX) / 2, radius: 0,
  };
}

/** The double give-way line across the way out at the back of the pavement, which is `pavement` m wide. */
export const carParkGiveWay = (m: RoadMouth, pavement: number): PaintSlab[] => giveWaySlabs(m, pavement + 0.1);
